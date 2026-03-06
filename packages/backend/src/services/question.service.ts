type Question = {
  id: number;
  workbook_id: number;
  passage_id: number | null;
  question_group_id: number | null;
  unit_id: number;
  question_number: string | null;
  question_type: string;
  difficulty_teacher: number;
  difficulty_ai: number | null;
  difficulty_usage: number | null;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  answer_image_key: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  similarity_hash: string | null;
  is_active: number;
  created_at: string;
};

type QuestionDetail = Question & {
  subject: string;
  sub_subject: string | null;
  workbook_title: string;
  unit_name: string;
  passage_title: string | null;
  tags: { id: number; name: string; category: string | null }[];
};

type QuestionListItem = Question & {
  subject: string;
  workbook_title: string;
  unit_name: string;
};

export async function listQuestions(
  db: D1Database,
  filters: {
    subject?: string;
    unit_id?: number;
    difficulty?: number;
    question_type?: string;
    workbook_id?: number;
    tag?: string;
    keyword?: string;
    passage_id?: number;
    page?: number;
    limit?: number;
  }
): Promise<{ items: QuestionListItem[]; total: number }> {
  const conditions: string[] = ["q.is_active = 1"];
  const params: (string | number)[] = [];

  if (filters.subject) {
    conditions.push("w.subject = ?");
    params.push(filters.subject);
  }
  if (filters.unit_id) {
    conditions.push("q.unit_id = ?");
    params.push(filters.unit_id);
  }
  if (filters.difficulty) {
    conditions.push("q.difficulty_teacher = ?");
    params.push(filters.difficulty);
  }
  if (filters.question_type) {
    conditions.push("q.question_type = ?");
    params.push(filters.question_type);
  }
  if (filters.workbook_id) {
    conditions.push("q.workbook_id = ?");
    params.push(filters.workbook_id);
  }
  if (filters.passage_id) {
    conditions.push("q.passage_id = ?");
    params.push(filters.passage_id);
  }
  if (filters.keyword) {
    conditions.push("(q.content_text LIKE ? OR q.answer LIKE ?)");
    params.push(`%${filters.keyword}%`, `%${filters.keyword}%`);
  }
  if (filters.tag) {
    conditions.push(
      "EXISTS (SELECT 1 FROM question_tags qt JOIN tags t ON qt.tag_id = t.id WHERE qt.question_id = q.id AND t.name = ?)"
    );
    params.push(filters.tag);
  }

  const where = conditions.join(" AND ");
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const offset = (page - 1) * limit;

  // Count
  const countSql = `SELECT COUNT(*) as total FROM questions q JOIN workbooks w ON q.workbook_id = w.id WHERE ${where}`;
  const countResult = await db.prepare(countSql).bind(...params).first<{ total: number }>();
  const total = countResult?.total ?? 0;

  // Items
  const sql = `
    SELECT q.*, w.subject, w.title AS workbook_title, u.name AS unit_name
    FROM questions q
    JOIN workbooks w ON q.workbook_id = w.id
    JOIN units u ON q.unit_id = u.id
    WHERE ${where}
    ORDER BY q.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const result = await db
    .prepare(sql)
    .bind(...params, limit, offset)
    .all<QuestionListItem>();

  return { items: result.results, total };
}

export async function getQuestion(
  db: D1Database,
  id: number
): Promise<QuestionDetail | null> {
  const question = await db
    .prepare(
      `SELECT q.*, w.subject, w.sub_subject, w.title AS workbook_title,
              u.name AS unit_name, p.title AS passage_title
       FROM questions q
       JOIN workbooks w ON q.workbook_id = w.id
       JOIN units u ON q.unit_id = u.id
       LEFT JOIN passages p ON q.passage_id = p.id
       WHERE q.id = ?`
    )
    .bind(id)
    .first<Omit<QuestionDetail, "tags">>();

  if (!question) return null;

  const tagsResult = await db
    .prepare(
      `SELECT t.id, t.name, t.category
       FROM question_tags qt
       JOIN tags t ON qt.tag_id = t.id
       WHERE qt.question_id = ?`
    )
    .bind(id)
    .all<{ id: number; name: string; category: string | null }>();

  return { ...question, tags: tagsResult.results };
}

export async function createQuestion(
  db: D1Database,
  data: {
    workbook_id: number;
    passage_id?: number | null;
    question_group_id?: number | null;
    unit_id: number;
    question_number?: string | null;
    question_type?: string;
    difficulty_teacher: number;
    content_text?: string | null;
    content_image_key?: string | null;
    answer?: string | null;
    answer_image_key?: string | null;
    solution_text?: string | null;
    solution_image_key?: string | null;
    tag_ids?: number[];
  }
): Promise<QuestionDetail> {
  const result = await db
    .prepare(
      `INSERT INTO questions (workbook_id, passage_id, question_group_id, unit_id, question_number,
         question_type, difficulty_teacher, content_text, content_image_key,
         answer, answer_image_key, solution_text, solution_image_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.workbook_id,
      data.passage_id ?? null,
      data.question_group_id ?? null,
      data.unit_id,
      data.question_number ?? null,
      data.question_type ?? "objective",
      data.difficulty_teacher,
      data.content_text ?? null,
      data.content_image_key ?? null,
      data.answer ?? null,
      data.answer_image_key ?? null,
      data.solution_text ?? null,
      data.solution_image_key ?? null
    )
    .run();

  const questionId = result.meta.last_row_id as number;

  // Insert tags
  if (data.tag_ids && data.tag_ids.length > 0) {
    const stmts = data.tag_ids.map((tagId) =>
      db
        .prepare("INSERT INTO question_tags (question_id, tag_id) VALUES (?, ?)")
        .bind(questionId, tagId)
    );
    await db.batch(stmts);
  }

  return (await getQuestion(db, questionId))!;
}

export async function updateQuestion(
  db: D1Database,
  id: number,
  data: {
    passage_id?: number | null;
    question_group_id?: number | null;
    unit_id?: number;
    question_number?: string | null;
    question_type?: string;
    difficulty_teacher?: number;
    content_text?: string | null;
    content_image_key?: string | null;
    answer?: string | null;
    answer_image_key?: string | null;
    solution_text?: string | null;
    solution_image_key?: string | null;
    is_active?: number;
    tag_ids?: number[];
  }
): Promise<QuestionDetail | null> {
  const existing = await db
    .prepare("SELECT * FROM questions WHERE id = ?")
    .bind(id)
    .first<Question>();

  if (!existing) return null;

  await db
    .prepare(
      `UPDATE questions SET
         passage_id = ?, question_group_id = ?, unit_id = ?, question_number = ?,
         question_type = ?, difficulty_teacher = ?, content_text = ?, content_image_key = ?,
         answer = ?, answer_image_key = ?, solution_text = ?, solution_image_key = ?, is_active = ?
       WHERE id = ?`
    )
    .bind(
      data.passage_id !== undefined ? data.passage_id : existing.passage_id,
      data.question_group_id !== undefined ? data.question_group_id : existing.question_group_id,
      data.unit_id ?? existing.unit_id,
      data.question_number !== undefined ? data.question_number : existing.question_number,
      data.question_type ?? existing.question_type,
      data.difficulty_teacher ?? existing.difficulty_teacher,
      data.content_text !== undefined ? data.content_text : existing.content_text,
      data.content_image_key !== undefined ? data.content_image_key : existing.content_image_key,
      data.answer !== undefined ? data.answer : existing.answer,
      data.answer_image_key !== undefined ? data.answer_image_key : existing.answer_image_key,
      data.solution_text !== undefined ? data.solution_text : existing.solution_text,
      data.solution_image_key !== undefined ? data.solution_image_key : existing.solution_image_key,
      data.is_active ?? existing.is_active,
      id
    )
    .run();

  // Update tags if provided
  if (data.tag_ids !== undefined) {
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM question_tags WHERE question_id = ?").bind(id),
    ];
    for (const tagId of data.tag_ids) {
      stmts.push(
        db
          .prepare("INSERT INTO question_tags (question_id, tag_id) VALUES (?, ?)")
          .bind(id, tagId)
      );
    }
    await db.batch(stmts);
  }

  return (await getQuestion(db, id))!;
}

export type BulkQuestionRow = {
  workbook_id: number;
  unit_id: number;
  question_number?: string;
  question_type?: string;
  difficulty_teacher: number;
  content_text?: string;
  answer?: string;
  solution_text?: string;
  passage_id?: number;
  tag_ids?: number[];
};

export async function bulkCreateQuestions(
  db: D1Database,
  rows: BulkQuestionRow[]
): Promise<{ created: number; errors: { row: number; message: string }[] }> {
  const errors: { row: number; message: string }[] = [];
  let created = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      await createQuestion(db, {
        workbook_id: row.workbook_id,
        unit_id: row.unit_id,
        question_number: row.question_number,
        question_type: row.question_type,
        difficulty_teacher: row.difficulty_teacher,
        content_text: row.content_text,
        answer: row.answer,
        solution_text: row.solution_text,
        passage_id: row.passage_id,
        tag_ids: row.tag_ids,
      });
      created++;
    } catch (err) {
      const message = err instanceof Error ? err.message : "등록 실패";
      errors.push({ row: i + 1, message });
    }
  }

  return { created, errors };
}
