type Unit = {
  id: number;
  parent_id: number | null;
  subject: string;
  sub_subject: string | null;
  level: number;
  name: string;
  sort_order: number;
};

type UnitTreeNode = Unit & {
  children: UnitTreeNode[];
};

export async function getUnitTree(
  db: D1Database,
  filters: { subject?: string; sub_subject?: string }
): Promise<UnitTreeNode[]> {
  let sql = "SELECT * FROM units";
  const conditions: string[] = [];
  const params: string[] = [];

  if (filters.subject) {
    conditions.push("subject = ?");
    params.push(filters.subject);
  }
  if (filters.sub_subject) {
    conditions.push("sub_subject = ?");
    params.push(filters.sub_subject);
  }

  if (conditions.length > 0) {
    sql += " WHERE " + conditions.join(" AND ");
  }

  sql += " ORDER BY sort_order ASC, id ASC";

  const result = await db.prepare(sql).bind(...params).all<Unit>();
  const units = result.results;

  // Build tree from flat list
  const map = new Map<number, UnitTreeNode>();
  const roots: UnitTreeNode[] = [];

  for (const unit of units) {
    map.set(unit.id, { ...unit, children: [] });
  }

  for (const unit of units) {
    const node = map.get(unit.id)!;
    if (unit.parent_id && map.has(unit.parent_id)) {
      map.get(unit.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export async function getUnit(
  db: D1Database,
  id: number
): Promise<Unit | null> {
  return db.prepare("SELECT * FROM units WHERE id = ?").bind(id).first<Unit>();
}

export async function createUnit(
  db: D1Database,
  data: {
    parent_id?: number | null;
    subject: string;
    sub_subject?: string | null;
    level: number;
    name: string;
    sort_order?: number;
  }
): Promise<Unit> {
  // Validate parent exists and level is consistent
  if (data.parent_id) {
    const parent = await getUnit(db, data.parent_id);
    if (!parent) throw new Error("상위 단원을 찾을 수 없습니다");
    if (data.level !== parent.level + 1) {
      throw new Error("단원 레벨은 상위 단원보다 1 높아야 합니다");
    }
    if (data.subject !== parent.subject) {
      throw new Error("상위 단원과 동일한 과목이어야 합니다");
    }
  } else if (data.level !== 1) {
    throw new Error("최상위 단원의 레벨은 1이어야 합니다");
  }

  const result = await db
    .prepare(
      `INSERT INTO units (parent_id, subject, sub_subject, level, name, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.parent_id ?? null,
      data.subject,
      data.sub_subject ?? null,
      data.level,
      data.name,
      data.sort_order ?? 0
    )
    .run();

  const id = result.meta.last_row_id;
  return (await getUnit(db, id as number))!;
}

export async function updateUnit(
  db: D1Database,
  id: number,
  data: {
    parent_id?: number | null;
    subject?: string;
    sub_subject?: string | null;
    level?: number;
    name?: string;
    sort_order?: number;
  }
): Promise<Unit | null> {
  const existing = await getUnit(db, id);
  if (!existing) return null;

  const newParentId = data.parent_id !== undefined ? data.parent_id : existing.parent_id;
  const newLevel = data.level ?? existing.level;
  const newSubject = data.subject ?? existing.subject;

  // Validate parent consistency
  if (newParentId) {
    if (newParentId === id) throw new Error("자기 자신을 상위 단원으로 설정할 수 없습니다");
    const parent = await getUnit(db, newParentId);
    if (!parent) throw new Error("상위 단원을 찾을 수 없습니다");
    if (newLevel !== parent.level + 1) {
      throw new Error("단원 레벨은 상위 단원보다 1 높아야 합니다");
    }
  }

  await db
    .prepare(
      `UPDATE units SET parent_id = ?, subject = ?, sub_subject = ?, level = ?, name = ?, sort_order = ?
       WHERE id = ?`
    )
    .bind(
      newParentId ?? null,
      newSubject,
      data.sub_subject !== undefined ? data.sub_subject : existing.sub_subject,
      newLevel,
      data.name ?? existing.name,
      data.sort_order ?? existing.sort_order,
      id
    )
    .run();

  return (await getUnit(db, id))!;
}

export async function deleteUnit(
  db: D1Database,
  id: number
): Promise<boolean> {
  const existing = await getUnit(db, id);
  if (!existing) return false;

  // CASCADE will handle children deletion
  await db.prepare("DELETE FROM units WHERE id = ?").bind(id).run();
  return true;
}
