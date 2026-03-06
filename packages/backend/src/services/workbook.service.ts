type Workbook = {
  id: number;
  title: string;
  subject: string;
  sub_subject: string | null;
  publisher: string | null;
  year: number | null;
  grade: number | null;
  semester: number;
  curriculum: string;
  total_questions: number;
  created_by: number;
  created_at: string;
};

export async function listWorkbooks(
  db: D1Database,
  filters: { subject?: string }
): Promise<Workbook[]> {
  let sql = "SELECT * FROM workbooks";
  const params: string[] = [];

  if (filters.subject) {
    sql += " WHERE subject = ?";
    params.push(filters.subject);
  }

  sql += " ORDER BY created_at DESC";

  const result = await db.prepare(sql).bind(...params).all<Workbook>();
  return result.results;
}

export async function getWorkbook(
  db: D1Database,
  id: number
): Promise<Workbook | null> {
  return db.prepare("SELECT * FROM workbooks WHERE id = ?").bind(id).first<Workbook>();
}

export async function createWorkbook(
  db: D1Database,
  data: {
    title: string;
    subject: string;
    sub_subject?: string | null;
    publisher?: string | null;
    year?: number | null;
    grade?: number | null;
    semester?: number;
    curriculum?: string;
    created_by: number;
  }
): Promise<Workbook> {
  const result = await db
    .prepare(
      `INSERT INTO workbooks (title, subject, sub_subject, publisher, year, grade, semester, curriculum, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.title,
      data.subject,
      data.sub_subject ?? null,
      data.publisher ?? null,
      data.year ?? null,
      data.grade ?? null,
      data.semester ?? 0,
      data.curriculum ?? "2022",
      data.created_by
    )
    .run();

  const id = result.meta.last_row_id;
  return (await getWorkbook(db, id as number))!;
}

export async function updateWorkbook(
  db: D1Database,
  id: number,
  data: {
    title?: string;
    subject?: string;
    sub_subject?: string | null;
    publisher?: string | null;
    year?: number | null;
    grade?: number | null;
    semester?: number;
    curriculum?: string;
  }
): Promise<Workbook | null> {
  const existing = await getWorkbook(db, id);
  if (!existing) return null;

  await db
    .prepare(
      `UPDATE workbooks SET title = ?, subject = ?, sub_subject = ?, publisher = ?, year = ?, grade = ?, semester = ?, curriculum = ?
       WHERE id = ?`
    )
    .bind(
      data.title ?? existing.title,
      data.subject ?? existing.subject,
      data.sub_subject !== undefined ? data.sub_subject : existing.sub_subject,
      data.publisher !== undefined ? data.publisher : existing.publisher,
      data.year !== undefined ? data.year : existing.year,
      data.grade !== undefined ? data.grade : existing.grade,
      data.semester ?? existing.semester,
      data.curriculum ?? existing.curriculum,
      id
    )
    .run();

  return (await getWorkbook(db, id))!;
}

export async function deleteWorkbook(
  db: D1Database,
  id: number
): Promise<boolean> {
  const existing = await getWorkbook(db, id);
  if (!existing) return false;

  await db.prepare("DELETE FROM workbooks WHERE id = ?").bind(id).run();
  return true;
}
