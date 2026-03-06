import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, type JwtPayload } from "../middleware/auth";
import { autoGenerateWorksheet } from "../services/exam-engine";
import { replaceQuestion } from "../services/exam-engine";

const exam = new Hono<Env>();

exam.use("*", authMiddleware());

const autoGenerateSchema = z.object({
  subject: z.string().min(1),
  sub_subject: z.string().nullish(),
  unit_ids: z.array(z.number().int()).min(1, "최소 1개 단원을 선택하세요"),
  total_count: z.number().int().min(1).max(100),
  difficulty_ratio: z.object({
    easy: z.number().min(0),
    normal: z.number().min(0),
    hard: z.number().min(0),
  }),
  question_types: z.array(z.string()).optional(),
  workbook_ids: z.array(z.number().int()).optional(),
  exclude_question_ids: z.array(z.number().int()).optional(),
  unit_counts: z.record(z.string(), z.number().int()).optional(),
});

// POST /api/exam/auto-generate
exam.post("/auto-generate", async (c) => {
  const body = await c.req.json();
  const parsed = autoGenerateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  // unit_counts의 키를 number로 변환
  let unitCounts: Record<number, number> | undefined;
  if (parsed.data.unit_counts) {
    unitCounts = {};
    for (const [k, v] of Object.entries(parsed.data.unit_counts)) {
      unitCounts[Number(k)] = v;
    }
  }

  try {
    const result = await autoGenerateWorksheet(c.env.DB, {
      ...parsed.data,
      sub_subject: parsed.data.sub_subject ?? undefined,
      unit_counts: unitCounts,
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "출제 실패";
    return c.json({ error: message }, 400);
  }
});

const replaceSchema = z.object({
  current_question_id: z.number().int(),
  worksheet_question_ids: z.array(z.number().int()),
  subject: z.string().min(1),
  sub_subject: z.string().nullish(),
  count: z.number().int().min(1).max(10).optional(),
});

// POST /api/exam/replace-question
exam.post("/replace-question", async (c) => {
  const body = await c.req.json();
  const parsed = replaceSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  try {
    const result = await replaceQuestion(c.env.DB, {
      ...parsed.data,
      sub_subject: parsed.data.sub_subject ?? undefined,
    });
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "교체 추천 실패";
    return c.json({ error: message }, 400);
  }
});

// GET /api/exam/stats
exam.get("/stats", async (c) => {
  const subject = c.req.query("subject");
  if (!subject) {
    return c.json({ error: "subject 파라미터가 필요합니다" }, 400);
  }

  const unitStats = await c.env.DB.prepare(
    `SELECT u.id AS unit_id, u.name AS unit_name, u.level, u.parent_id,
            COUNT(q.id) AS question_count
     FROM units u
     LEFT JOIN questions q ON q.unit_id = u.id AND q.is_active = 1
     WHERE u.subject = ?
     GROUP BY u.id
     ORDER BY u.sort_order`
  )
    .bind(subject)
    .all<{
      unit_id: number;
      unit_name: string;
      level: number;
      parent_id: number | null;
      question_count: number;
    }>();

  const difficultyStats = await c.env.DB.prepare(
    `SELECT q.difficulty_teacher, COUNT(*) AS count
     FROM questions q
     JOIN workbooks w ON q.workbook_id = w.id
     WHERE q.is_active = 1 AND w.subject = ?
     GROUP BY q.difficulty_teacher
     ORDER BY q.difficulty_teacher`
  )
    .bind(subject)
    .all<{ difficulty_teacher: number; count: number }>();

  return c.json({
    units: unitStats.results,
    difficulties: difficultyStats.results,
  });
});

export default exam;
