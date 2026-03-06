import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware } from "../middleware/auth";
import { listTags, createTag } from "../services/tag.service";

const createSchema = z.object({
  name: z.string().min(1, "태그명은 필수입니다"),
  category: z.string().nullish(),
});

const tags = new Hono<Env>();

tags.use("*", authMiddleware());

// GET /api/tags
tags.get("/", async (c) => {
  const category = c.req.query("category");
  const list = await listTags(c.env.DB, { category });
  return c.json(list);
});

// POST /api/tags
tags.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  try {
    const tag = await createTag(c.env.DB, parsed.data);
    return c.json(tag, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : "태그 생성 실패";
    return c.json({ error: message }, 400);
  }
});

export default tags;
