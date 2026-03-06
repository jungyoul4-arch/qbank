import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, requireRole } from "../middleware/auth";
import {
  getUnitTree,
  createUnit,
  updateUnit,
  deleteUnit,
} from "../services/unit.service";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;

const createSchema = z.object({
  parent_id: z.number().int().positive().nullish(),
  subject: z.enum(SUBJECTS, { message: "올바른 과목을 선택하세요" }),
  sub_subject: z.string().nullish(),
  level: z.number().int().min(1).max(3),
  name: z.string().min(1, "단원명은 필수입니다"),
  sort_order: z.number().int().optional().default(0),
});

const updateSchema = createSchema.partial();

const units = new Hono<Env>();

// 모든 라우트에 인증 필요
units.use("*", authMiddleware());

// GET /api/units/tree
units.get("/tree", async (c) => {
  const subject = c.req.query("subject");
  const sub_subject = c.req.query("sub_subject");
  const tree = await getUnitTree(c.env.DB, { subject, sub_subject });
  return c.json(tree);
});

// POST /api/units (admin only)
units.post("/", requireRole("admin"), async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  try {
    const unit = await createUnit(c.env.DB, parsed.data);
    return c.json(unit, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : "단원 생성 실패";
    return c.json({ error: message }, 400);
  }
});

// PUT /api/units/:id (admin only)
units.put("/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const body = await c.req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  try {
    const unit = await updateUnit(c.env.DB, id, parsed.data);
    if (!unit) return c.json({ error: "단원을 찾을 수 없습니다" }, 404);
    return c.json(unit);
  } catch (err) {
    const message = err instanceof Error ? err.message : "단원 수정 실패";
    return c.json({ error: message }, 400);
  }
});

// DELETE /api/units/:id (admin only)
units.delete("/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const deleted = await deleteUnit(c.env.DB, id);
  if (!deleted) return c.json({ error: "단원을 찾을 수 없습니다" }, 404);

  return c.json({ message: "삭제되었습니다" });
});

export default units;
