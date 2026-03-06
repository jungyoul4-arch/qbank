type Passage = {
  id: number;
  workbook_id: number;
  title: string | null;
  author: string | null;
  content_text: string | null;
  content_image_key: string | null;
  passage_type: string | null;
};

export async function listPassages(
  db: D1Database,
  filters: { title?: string; author?: string; passage_type?: string; workbook_id?: number }
): Promise<Passage[]> {
  let sql = "SELECT * FROM passages";
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.workbook_id) {
    conditions.push("workbook_id = ?");
    params.push(filters.workbook_id);
  }
  if (filters.title) {
    conditions.push("title LIKE ?");
    params.push(`%${filters.title}%`);
  }
  if (filters.author) {
    conditions.push("author LIKE ?");
    params.push(`%${filters.author}%`);
  }
  if (filters.passage_type) {
    conditions.push("passage_type = ?");
    params.push(filters.passage_type);
  }

  if (conditions.length > 0) {
    sql += " WHERE " + conditions.join(" AND ");
  }

  sql += " ORDER BY id DESC";

  const result = await db.prepare(sql).bind(...params).all<Passage>();
  return result.results;
}

export async function createPassage(
  db: D1Database,
  data: {
    workbook_id: number;
    title?: string | null;
    author?: string | null;
    content_text?: string | null;
    content_image_key?: string | null;
    passage_type?: string | null;
  }
): Promise<Passage> {
  const result = await db
    .prepare(
      `INSERT INTO passages (workbook_id, title, author, content_text, content_image_key, passage_type)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.workbook_id,
      data.title ?? null,
      data.author ?? null,
      data.content_text ?? null,
      data.content_image_key ?? null,
      data.passage_type ?? null
    )
    .run();

  const id = result.meta.last_row_id;
  return (await db.prepare("SELECT * FROM passages WHERE id = ?").bind(id).first<Passage>())!;
}
