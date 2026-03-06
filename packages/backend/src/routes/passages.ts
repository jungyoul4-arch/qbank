import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, requireRole } from "../middleware/auth";
import { listPassages, createPassage } from "../services/passage.service";

const createSchema = z.object({
  workbook_id: z.number().int().positive("문제집 ID는 필수입니다"),
  title: z.string().nullish(),
  author: z.string().nullish(),
  content_text: z.string().nullish(),
  content_image_key: z.string().nullish(),
  passage_type: z.string().nullish(),
});

const passages = new Hono<Env>();

passages.use("*", authMiddleware());

// GET /api/passages
passages.get("/", async (c) => {
  const title = c.req.query("title");
  const author = c.req.query("author");
  const passage_type = c.req.query("passage_type");
  const workbook_id = c.req.query("workbook_id");

  const list = await listPassages(c.env.DB, {
    title,
    author,
    passage_type,
    workbook_id: workbook_id ? Number(workbook_id) : undefined,
  });
  return c.json(list);
});

// POST /api/passages (admin only)
passages.post("/", requireRole("admin"), async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const passage = await createPassage(c.env.DB, parsed.data);
  return c.json(passage, 201);
});

export default passages;
