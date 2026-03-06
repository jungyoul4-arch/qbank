import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, requireRole, type JwtPayload } from "../middleware/auth";
import {
  listQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  bulkCreateQuestions,
  type BulkQuestionRow,
} from "../services/question.service";
import { uploadImage } from "../services/r2.service";

const QUESTION_TYPES = ["objective", "subjective", "essay", "blank"] as const;

const createSchema = z.object({
  workbook_id: z.number().int().positive(),
  passage_id: z.number().int().positive().nullish(),
  question_group_id: z.number().int().positive().nullish(),
  unit_id: z.number().int().positive(),
  question_number: z.string().nullish(),
  question_type: z.enum(QUESTION_TYPES).optional().default("objective"),
  difficulty_teacher: z.number().int().min(1).max(5),
  content_text: z.string().nullish(),
  answer: z.string().nullish(),
  solution_text: z.string().nullish(),
  tag_ids: z.array(z.number().int().positive()).optional(),
});

const updateSchema = z.object({
  passage_id: z.number().int().positive().nullish(),
  question_group_id: z.number().int().positive().nullish(),
  unit_id: z.number().int().positive().optional(),
  question_number: z.string().nullish(),
  question_type: z.enum(QUESTION_TYPES).optional(),
  difficulty_teacher: z.number().int().min(1).max(5).optional(),
  content_text: z.string().nullish(),
  answer: z.string().nullish(),
  solution_text: z.string().nullish(),
  is_active: z.number().int().min(0).max(1).optional(),
  tag_ids: z.array(z.number().int().positive()).optional(),
});

const bulkSchema = z.object({
  questions: z.array(
    z.object({
      workbook_id: z.number().int().positive(),
      unit_id: z.number().int().positive(),
      question_number: z.string().optional(),
      question_type: z.enum(QUESTION_TYPES).optional(),
      difficulty_teacher: z.number().int().min(1).max(5),
      content_text: z.string().optional(),
      answer: z.string().optional(),
      solution_text: z.string().optional(),
      passage_id: z.number().int().positive().optional(),
      tag_ids: z.array(z.number().int().positive()).optional(),
    })
  ).min(1, "최소 1개 이상의 문제가 필요합니다"),
});

const questions = new Hono<Env>();

questions.use("*", authMiddleware());

// GET /api/questions
questions.get("/", async (c) => {
  const subject = c.req.query("subject");
  const unit_id = c.req.query("unit_id");
  const difficulty = c.req.query("difficulty");
  const question_type = c.req.query("type");
  const workbook_id = c.req.query("workbook_id");
  const tag = c.req.query("tag");
  const keyword = c.req.query("keyword");
  const passage_id = c.req.query("passage_id");
  const page = c.req.query("page");
  const limit = c.req.query("limit");

  const result = await listQuestions(c.env.DB, {
    subject,
    unit_id: unit_id ? Number(unit_id) : undefined,
    difficulty: difficulty ? Number(difficulty) : undefined,
    question_type,
    workbook_id: workbook_id ? Number(workbook_id) : undefined,
    tag,
    keyword,
    passage_id: passage_id ? Number(passage_id) : undefined,
    page: page ? Number(page) : undefined,
    limit: limit ? Number(limit) : undefined,
  });

  return c.json(result);
});

// POST /api/questions (admin only)
questions.post("/", requireRole("admin"), async (c) => {
  const contentType = c.req.header("content-type") ?? "";

  // Handle multipart form data (with images)
  if (contentType.includes("multipart/form-data")) {
    const formData = await c.req.formData();
    const jsonData = formData.get("data");
    if (!jsonData || typeof jsonData !== "string") {
      return c.json({ error: "data 필드가 필요합니다" }, 400);
    }

    const parsed = createSchema.safeParse(JSON.parse(jsonData));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0].message }, 400);
    }

    const data = parsed.data;
    let content_image_key: string | null = null;
    let answer_image_key: string | null = null;
    let solution_image_key: string | null = null;

    // Upload images to R2
    const contentImage = formData.get("content_image") as File | null;
    if (contentImage) {
      const key = `${data.workbook_id}_q${data.question_number ?? Date.now()}.png`;
      const buf = await contentImage.arrayBuffer();
      content_image_key = await uploadImage(c.env.BUCKET, key, buf, contentImage.type);
    }

    const answerImage = formData.get("answer_image") as File | null;
    if (answerImage) {
      const key = `${data.workbook_id}_a${data.question_number ?? Date.now()}.png`;
      const buf = await answerImage.arrayBuffer();
      answer_image_key = await uploadImage(c.env.BUCKET, key, buf, answerImage.type);
    }

    const solutionImage = formData.get("solution_image") as File | null;
    if (solutionImage) {
      const key = `${data.workbook_id}_s${data.question_number ?? Date.now()}.png`;
      const buf = await solutionImage.arrayBuffer();
      solution_image_key = await uploadImage(c.env.BUCKET, key, buf, solutionImage.type);
    }

    const question = await createQuestion(c.env.DB, {
      ...data,
      content_image_key,
      answer_image_key,
      solution_image_key,
    });

    return c.json(question, 201);
  }

  // Handle JSON (without images)
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const question = await createQuestion(c.env.DB, parsed.data);
  return c.json(question, 201);
});

// POST /api/questions/bulk (admin only)
questions.post("/bulk", requireRole("admin"), async (c) => {
  const body = await c.req.json();
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const result = await bulkCreateQuestions(c.env.DB, parsed.data.questions);
  return c.json(result, 201);
});

// GET /api/questions/:id
questions.get("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const question = await getQuestion(c.env.DB, id);
  if (!question) return c.json({ error: "문제를 찾을 수 없습니다" }, 404);

  return c.json(question);
});

// PUT /api/questions/:id (admin only)
questions.put("/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const body = await c.req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const question = await updateQuestion(c.env.DB, id, parsed.data);
  if (!question) return c.json({ error: "문제를 찾을 수 없습니다" }, 404);

  return c.json(question);
});

// POST /api/questions/:id/bookmark
questions.post("/:id/bookmark", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const payload = c.get("jwtPayload") as JwtPayload;

  // Check if bookmark tag exists, create if not
  let bookmarkTag = await c.env.DB
    .prepare("SELECT id FROM tags WHERE name = ? AND category = ?")
    .bind(`bookmark:${payload.sub}`, "bookmark")
    .first<{ id: number }>();

  if (!bookmarkTag) {
    const result = await c.env.DB
      .prepare("INSERT INTO tags (name, category) VALUES (?, ?)")
      .bind(`bookmark:${payload.sub}`, "bookmark")
      .run();
    bookmarkTag = { id: result.meta.last_row_id as number };
  }

  // Toggle: check if exists
  const existing = await c.env.DB
    .prepare("SELECT 1 FROM question_tags WHERE question_id = ? AND tag_id = ?")
    .bind(id, bookmarkTag.id)
    .first();

  if (existing) {
    await c.env.DB
      .prepare("DELETE FROM question_tags WHERE question_id = ? AND tag_id = ?")
      .bind(id, bookmarkTag.id)
      .run();
    return c.json({ bookmarked: false });
  } else {
    await c.env.DB
      .prepare("INSERT INTO question_tags (question_id, tag_id) VALUES (?, ?)")
      .bind(id, bookmarkTag.id)
      .run();
    return c.json({ bookmarked: true });
  }
});

export default questions;
