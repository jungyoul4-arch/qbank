import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../env";
import { authMiddleware, type JwtPayload } from "../middleware/auth";
import {
  listWorksheets,
  getWorksheetDetail,
  createWorksheet,
  updateWorksheet,
  cloneWorksheet,
  deleteWorksheet,
} from "../services/worksheet.service";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;
const WORKSHEET_TYPES = ["test1", "test2", "homework"] as const;

const itemSchema = z.object({
  question_id: z.number().int().positive(),
  sort_order: z.number().int().min(0),
  points: z.number().int().min(0).optional().default(0),
  custom_note_above: z.string().nullish(),
  custom_note_below: z.string().nullish(),
});

const createSchema = z.object({
  title: z.string().min(1, "제목은 필수입니다"),
  worksheet_type: z.enum(WORKSHEET_TYPES, { message: "올바른 시험지 유형을 선택하세요" }),
  subject: z.enum(SUBJECTS, { message: "올바른 과목을 선택하세요" }),
  sub_subject: z.string().nullish(),
  grade: z.number().int().min(1).max(3).nullish(),
  unit_scope: z.string().nullish(),
  total_points: z.number().int().min(0).optional().default(0),
  items: z.array(itemSchema).default([]),
});

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  worksheet_type: z.enum(WORKSHEET_TYPES).optional(),
  subject: z.enum(SUBJECTS).optional(),
  sub_subject: z.string().nullish(),
  grade: z.number().int().min(1).max(3).nullish(),
  unit_scope: z.string().nullish(),
  total_points: z.number().int().min(0).optional(),
  items: z.array(itemSchema).optional(),
});

const worksheets = new Hono<Env>();

worksheets.use("*", authMiddleware());

// GET /api/worksheets
worksheets.get("/", async (c) => {
  const payload = c.get("jwtPayload") as JwtPayload;
  const worksheet_type = c.req.query("type");
  const subject = c.req.query("subject");
  const from = c.req.query("from");
  const to = c.req.query("to");

  const list = await listWorksheets(c.env.DB, payload.sub, {
    worksheet_type,
    subject,
    from,
    to,
  });
  return c.json(list);
});

// GET /api/worksheets/:id
worksheets.get("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const detail = await getWorksheetDetail(c.env.DB, id);
  if (!detail) return c.json({ error: "시험지를 찾을 수 없습니다" }, 404);

  // 본인 시험지이거나 공유된 시험지만 조회 가능
  const payload = c.get("jwtPayload") as JwtPayload;
  if (detail.teacher_id !== payload.sub && !detail.is_shared) {
    return c.json({ error: "접근 권한이 없습니다" }, 403);
  }

  return c.json(detail);
});

// POST /api/worksheets
worksheets.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const payload = c.get("jwtPayload") as JwtPayload;
  const worksheet = await createWorksheet(c.env.DB, {
    ...parsed.data,
    teacher_id: payload.sub,
  });

  return c.json(worksheet, 201);
});

// PUT /api/worksheets/:id
worksheets.put("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const payload = c.get("jwtPayload") as JwtPayload;

  // 본인 시험지만 수정 가능
  const existing = await getWorksheetDetail(c.env.DB, id);
  if (!existing) return c.json({ error: "시험지를 찾을 수 없습니다" }, 404);
  if (existing.teacher_id !== payload.sub) {
    return c.json({ error: "본인의 시험지만 수정할 수 있습니다" }, 403);
  }

  const body = await c.req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0].message }, 400);
  }

  const worksheet = await updateWorksheet(c.env.DB, id, parsed.data);
  return c.json(worksheet);
});

// GET /api/worksheets/:id/pdf
worksheets.get("/:id/pdf", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const detail = await getWorksheetDetail(c.env.DB, id);
  if (!detail) return c.json({ error: "시험지를 찾을 수 없습니다" }, 404);

  const payload = c.get("jwtPayload") as JwtPayload;
  if (detail.teacher_id !== payload.sub && !detail.is_shared) {
    return c.json({ error: "접근 권한이 없습니다" }, 403);
  }

  if (detail.items.length === 0) {
    return c.json({ error: "문제가 없는 시험지는 PDF를 생성할 수 없습니다" }, 400);
  }

  const format = (c.req.query("format") ?? "A4") as "A4" | "B4";

  // Call pdf-service
  const pdfServiceUrl = c.env.PDF_SERVICE_URL ?? "http://localhost:3001";
  const res = await fetch(`${pdfServiceUrl}/generate-pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: detail.title,
      worksheet_type: detail.worksheet_type,
      subject: detail.subject,
      sub_subject: detail.sub_subject,
      grade: detail.grade,
      teacher_name: payload.name,
      format,
      image_base_url: c.env.R2_PUBLIC_URL ?? "",
      items: detail.items.map((item) => ({
        question_id: item.question_id,
        sort_order: item.sort_order,
        points: item.points,
        custom_note_above: item.custom_note_above,
        custom_note_below: item.custom_note_below,
        content_text: item.content_text,
        content_image_key: item.content_image_key,
        answer: item.answer,
        solution_text: item.solution_text,
        solution_image_key: item.solution_image_key,
        question_type: item.question_type,
        unit_name: item.unit_name,
      })),
    }),
  });

  if (!res.ok) {
    return c.json({ error: "PDF 생성에 실패했습니다" }, 500);
  }

  const pdfResult = (await res.json()) as {
    worksheet: string;
    solution: string;
    answer_key: string;
  };

  // Upload to R2
  const timestamp = Date.now();
  const wsKey = `pdf/${id}_worksheet_${timestamp}.pdf`;
  const solKey = `pdf/${id}_solution_${timestamp}.pdf`;
  const ansKey = `pdf/${id}_answer_${timestamp}.pdf`;

  await Promise.all([
    c.env.BUCKET.put(wsKey, Uint8Array.from(atob(pdfResult.worksheet), (ch) => ch.charCodeAt(0)), {
      httpMetadata: { contentType: "application/pdf" },
    }),
    c.env.BUCKET.put(solKey, Uint8Array.from(atob(pdfResult.solution), (ch) => ch.charCodeAt(0)), {
      httpMetadata: { contentType: "application/pdf" },
    }),
    c.env.BUCKET.put(ansKey, Uint8Array.from(atob(pdfResult.answer_key), (ch) => ch.charCodeAt(0)), {
      httpMetadata: { contentType: "application/pdf" },
    }),
  ]);

  // Update worksheet with PDF keys
  await c.env.DB
    .prepare("UPDATE worksheets SET pdf_key = ?, solution_pdf_key = ?, answer_pdf_key = ? WHERE id = ?")
    .bind(wsKey, solKey, ansKey, id)
    .run();

  const r2Base = c.env.R2_PUBLIC_URL ?? "";
  return c.json({
    worksheet_url: `${r2Base}/${wsKey}`,
    solution_url: `${r2Base}/${solKey}`,
    answer_key_url: `${r2Base}/${ansKey}`,
  });
});

// POST /api/worksheets/:id/clone
worksheets.post("/:id/clone", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const payload = c.get("jwtPayload") as JwtPayload;
  const worksheet = await cloneWorksheet(c.env.DB, id, payload.sub);
  if (!worksheet) return c.json({ error: "시험지를 찾을 수 없습니다" }, 404);

  return c.json(worksheet, 201);
});

// DELETE /api/worksheets/:id
worksheets.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (isNaN(id)) return c.json({ error: "유효하지 않은 ID입니다" }, 400);

  const payload = c.get("jwtPayload") as JwtPayload;

  const existing = await getWorksheetDetail(c.env.DB, id);
  if (!existing) return c.json({ error: "시험지를 찾을 수 없습니다" }, 404);
  if (existing.teacher_id !== payload.sub) {
    return c.json({ error: "본인의 시험지만 삭제할 수 있습니다" }, 403);
  }

  await deleteWorksheet(c.env.DB, id);
  return c.json({ message: "삭제되었습니다" });
});

export default worksheets;
