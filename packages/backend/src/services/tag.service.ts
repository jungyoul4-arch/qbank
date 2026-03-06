type Tag = {
  id: number;
  name: string;
  category: string | null;
};

export async function listTags(
  db: D1Database,
  filters: { category?: string }
): Promise<Tag[]> {
  let sql = "SELECT * FROM tags";
  const params: string[] = [];

  if (filters.category) {
    sql += " WHERE category = ?";
    params.push(filters.category);
  }

  sql += " ORDER BY name ASC";

  const result = await db.prepare(sql).bind(...params).all<Tag>();
  return result.results;
}

export async function createTag(
  db: D1Database,
  data: { name: string; category?: string | null }
): Promise<Tag> {
  const existing = await db
    .prepare("SELECT id FROM tags WHERE name = ?")
    .bind(data.name)
    .first();

  if (existing) throw new Error("이미 존재하는 태그입니다");

  const result = await db
    .prepare("INSERT INTO tags (name, category) VALUES (?, ?)")
    .bind(data.name, data.category ?? null)
    .run();

  const id = result.meta.last_row_id;
  return (await db.prepare("SELECT * FROM tags WHERE id = ?").bind(id).first<Tag>())!;
}
