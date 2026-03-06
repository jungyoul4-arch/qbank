import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, requireRole, type JwtPayload } from "../middleware/auth";
import {
  listWorkbooks,
  getWorkbook,
  createWorkbook,
  updateWorkbook,
  deleteWorkbook,
} from "../services/workbook.service";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;

const createSchema = z.object({
  title: z.string().min(1, "제목은 필수입니다"),
  subject: z.enum(SUBJECTS, { message: "올바른 과목을 선택하세요" }),
  sub_subject: z.string().nullish(),
  publisher: z.string().nullish(),
  year: z.number().int().nullish(),
  grade: z.number().int().min(1).max(3).nullish(),
  semester: z.number().int().min(0).max(2).optional().default(0),
  curriculum: z.string().optional().default("2022"),
});

const updateSchema = createSchema.partial();

const workbooks = new Hono<Env>();

// 모든 라우트에 인증 필요
workbooks.use("*", authMiddleware());

// GET /api/workbooks
workbooks.get("/", async (c) => {
  const subject = c.req.query("subject");
  const list = await listWorkbooks(c.env.DB, { subject });
  return c.json(list);
});

// GET /api/workbooks/:id
workbooks.get("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const workbook = await getWorkbook(c.env.DB, id);
  if (!workbook) return c.json({ error: "문제집을 찾을 수 없습니다" }, 404);

  return c.json(workbook);
});

// POST /api/workbooks (admin only)
workbooks.post("/", requireRole("admin"), async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const payload = c.get("jwtPayload") as JwtPayload;
  const workbook = await createWorkbook(c.env.DB, {
    ...parsed.data,
    created_by: payload.sub,
  });

  return c.json(workbook, 201);
});

// PUT /api/workbooks/:id (admin only)
workbooks.put("/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const body = await c.req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const workbook = await updateWorkbook(c.env.DB, id, parsed.data);
  if (!workbook) return c.json({ error: "문제집을 찾을 수 없습니다" }, 404);

  return c.json(workbook);
});

// DELETE /api/workbooks/:id (admin only)
workbooks.delete("/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const deleted = await deleteWorkbook(c.env.DB, id);
  if (!deleted) return c.json({ error: "문제집을 찾을 수 없습니다" }, 404);

  return c.json({ message: "삭제되었습니다" });
});

export default workbooks;
