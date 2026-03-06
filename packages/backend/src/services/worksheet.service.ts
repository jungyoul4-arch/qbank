type Worksheet = {
  id: number;
  title: string;
  worksheet_type: string;
  subject: string;
  sub_subject: string | null;
  grade: number | null;
  unit_scope: string | null;
  teacher_id: number;
  total_points: number;
  is_template: number;
  is_shared: number;
  pdf_key: string | null;
  solution_pdf_key: string | null;
  answer_pdf_key: string | null;
  created_at: string;
  updated_at: string;
};

type WorksheetItem = {
  id: number;
  worksheet_id: number;
  question_id: number;
  sort_order: number;
  points: number;
  custom_note_above: string | null;
  custom_note_below: string | null;
  is_modified: number;
  modified_content: string | null;
};

type WorksheetDetail = Worksheet & {
  items: (WorksheetItem & {
    question_number: string | null;
    question_type: string;
    difficulty_teacher: number;
    content_text: string | null;
    content_image_key: string | null;
    answer: string | null;
    solution_text: string | null;
    solution_image_key: string | null;
    unit_name: string;
  })[];
};

type WorksheetItemInput = {
  question_id: number;
  sort_order: number;
  points?: number;
  custom_note_above?: string | null;
  custom_note_below?: string | null;
};

export async function listWorksheets(
  db: D1Database,
  teacherId: number,
  filters: {
    worksheet_type?: string;
    subject?: string;
    from?: string;
    to?: string;
  }
): Promise<Worksheet[]> {
  const conditions: string[] = ["teacher_id = ?"];
  const params: (string | number)[] = [teacherId];

  if (filters.worksheet_type) {
    conditions.push("worksheet_type = ?");
    params.push(filters.worksheet_type);
  }
  if (filters.subject) {
    conditions.push("subject = ?");
    params.push(filters.subject);
  }
  if (filters.from) {
    conditions.push("created_at >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    conditions.push("created_at <= ?");
    params.push(filters.to);
  }

  const sql = `SELECT * FROM worksheets WHERE ${conditions.join(" AND ")} ORDER BY updated_at DESC`;
  const result = await db.prepare(sql).bind(...params).all<Worksheet>();
  return result.results;
}

export async function getWorksheet(
  db: D1Database,
  id: number
): Promise<Worksheet | null> {
  return db.prepare("SELECT * FROM worksheets WHERE id = ?").bind(id).first<Worksheet>();
}

export async function getWorksheetDetail(
  db: D1Database,
  id: number
): Promise<WorksheetDetail | null> {
  const worksheet = await getWorksheet(db, id);
  if (!worksheet) return null;

  const items = await db
    .prepare(
      `SELECT wi.*, q.question_number, q.question_type, q.difficulty_teacher,
              q.content_text, q.content_image_key, q.answer, q.solution_text,
              q.solution_image_key, u.name AS unit_name
       FROM worksheet_items wi
       JOIN questions q ON wi.question_id = q.id
       JOIN units u ON q.unit_id = u.id
       WHERE wi.worksheet_id = ?
       ORDER BY wi.sort_order ASC`
    )
    .bind(id)
    .all();

  return { ...worksheet, items: items.results as WorksheetDetail["items"] };
}

export async function createWorksheet(
  db: D1Database,
  data: {
    title: string;
    worksheet_type: string;
    subject: string;
    sub_subject?: string | null;
    grade?: number | null;
    unit_scope?: string | null;
    teacher_id: number;
    total_points?: number;
    items: WorksheetItemInput[];
  }
): Promise<WorksheetDetail> {
  const result = await db
    .prepare(
      `INSERT INTO worksheets (title, worksheet_type, subject, sub_subject, grade, unit_scope, teacher_id, total_points)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.title,
      data.worksheet_type,
      data.subject,
      data.sub_subject ?? null,
      data.grade ?? null,
      data.unit_scope ?? null,
      data.teacher_id,
      data.total_points ?? 0
    )
    .run();

  const worksheetId = result.meta.last_row_id as number;

  if (data.items.length > 0) {
    const stmts = data.items.map((item) =>
      db
        .prepare(
          `INSERT INTO worksheet_items (worksheet_id, question_id, sort_order, points, custom_note_above, custom_note_below)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          worksheetId,
          item.question_id,
          item.sort_order,
          item.points ?? 0,
          item.custom_note_above ?? null,
          item.custom_note_below ?? null
        )
    );
    await db.batch(stmts);
  }

  return (await getWorksheetDetail(db, worksheetId))!;
}

export async function updateWorksheet(
  db: D1Database,
  id: number,
  data: {
    title?: string;
    worksheet_type?: string;
    subject?: string;
    sub_subject?: string | null;
    grade?: number | null;
    unit_scope?: string | null;
    total_points?: number;
    items?: WorksheetItemInput[];
  }
): Promise<WorksheetDetail | null> {
  const existing = await getWorksheet(db, id);
  if (!existing) return null;

  await db
    .prepare(
      `UPDATE worksheets SET title = ?, worksheet_type = ?, subject = ?, sub_subject = ?,
       grade = ?, unit_scope = ?, total_points = ? WHERE id = ?`
    )
    .bind(
      data.title ?? existing.title,
      data.worksheet_type ?? existing.worksheet_type,
      data.subject ?? existing.subject,
      data.sub_subject !== undefined ? data.sub_subject : existing.sub_subject,
      data.grade !== undefined ? data.grade : existing.grade,
      data.unit_scope !== undefined ? data.unit_scope : existing.unit_scope,
      data.total_points ?? existing.total_points,
      id
    )
    .run();

  // Replace items if provided
  if (data.items !== undefined) {
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM worksheet_items WHERE worksheet_id = ?").bind(id),
    ];
    for (const item of data.items) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO worksheet_items (worksheet_id, question_id, sort_order, points, custom_note_above, custom_note_below)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(
            id,
            item.question_id,
            item.sort_order,
            item.points ?? 0,
            item.custom_note_above ?? null,
            item.custom_note_below ?? null
          )
      );
    }
    await db.batch(stmts);
  }

  return (await getWorksheetDetail(db, id))!;
}

export async function cloneWorksheet(
  db: D1Database,
  id: number,
  teacherId: number
): Promise<WorksheetDetail | null> {
  const detail = await getWorksheetDetail(db, id);
  if (!detail) return null;

  return createWorksheet(db, {
    title: `${detail.title} (복사본)`,
    worksheet_type: detail.worksheet_type,
    subject: detail.subject,
    sub_subject: detail.sub_subject,
    grade: detail.grade,
    unit_scope: detail.unit_scope,
    teacher_id: teacherId,
    total_points: detail.total_points,
    items: detail.items.map((item) => ({
      question_id: item.question_id,
      sort_order: item.sort_order,
      points: item.points,
      custom_note_above: item.custom_note_above,
      custom_note_below: item.custom_note_below,
    })),
  });
}

export async function deleteWorksheet(
  db: D1Database,
  id: number
): Promise<boolean> {
  const existing = await getWorksheet(db, id);
  if (!existing) return false;

  await db.prepare("DELETE FROM worksheets WHERE id = ?").bind(id).run();
  return true;
}
