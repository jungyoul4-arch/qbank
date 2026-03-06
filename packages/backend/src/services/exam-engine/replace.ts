// 문제 교체 추천 (types, scoring 의존)

import type { QuestionCandidate, GeneratedWorksheetItem } from "./types";
import { toBucket } from "./helpers";
import { scoreCandidate } from "./scoring";

export type ReplaceResult = {
  replacements: {
    question_id: number;
    unit_id: number;
    difficulty_teacher: number;
    question_type: string;
    content_text: string | null;
    content_image_key: string | null;
    score: number;
  }[];
};

export async function replaceQuestion(
  db: D1Database,
  params: {
    current_question_id: number;
    worksheet_question_ids: number[]; // 현재 시험지에 포함된 문제 IDs
    subject: string;
    sub_subject?: string;
    count?: number; // 추천 개수 (기본 5)
  }
): Promise<ReplaceResult> {
  const count = params.count ?? 5;

  // 현재 문제 정보 조회
  const current = await db
    .prepare(
      `SELECT q.*, w.subject, w.sub_subject
       FROM questions q JOIN workbooks w ON q.workbook_id = w.id
       WHERE q.id = ?`
    )
    .bind(params.current_question_id)
    .first<QuestionCandidate & { subject: string; sub_subject: string | null }>();

  if (!current) {
    throw new Error("교체할 문제를 찾을 수 없습니다");
  }

  // 동일 조건 후보 조회
  const conditions: string[] = [
    "q.is_active = 1",
    "w.subject = ?",
    "q.unit_id = ?",
  ];
  const bindParams: (string | number)[] = [
    params.subject,
    current.unit_id,
  ];

  // 현재 시험지 문제 제외
  const allExclude = [
    params.current_question_id,
    ...params.worksheet_question_ids,
  ];
  const ep = allExclude.map(() => "?").join(",");
  conditions.push(`q.id NOT IN (${ep})`);
  bindParams.push(...allExclude);

  if (params.sub_subject) {
    conditions.push("w.sub_subject = ?");
    bindParams.push(params.sub_subject);
  }

  const where = conditions.join(" AND ");
  const sql = `
    SELECT q.id, q.workbook_id, q.passage_id, q.question_group_id,
           q.unit_id, q.question_type, q.difficulty_teacher,
           q.content_text, q.content_image_key, q.answer,
           q.solution_text, q.solution_image_key,
           q.similarity_hash, q.created_at
    FROM questions q
    JOIN workbooks w ON q.workbook_id = w.id
    WHERE ${where}
    ORDER BY q.id
  `;

  const result = await db
    .prepare(sql)
    .bind(...bindParams)
    .all<QuestionCandidate>();

  const candidates = result.results;

  // 점수 계산 후 상위 N개 반환
  const targetBucket = toBucket(current.difficulty_teacher);
  const excludeIds = new Set(allExclude);
  const selectedIds = new Set(params.worksheet_question_ids);

  const scored = candidates
    .map((c) => {
      const breakdown = scoreCandidate(c, {
        targetUnitIds: new Set([current.unit_id]),
        targetBucket,
        targetTypes: new Set([current.question_type]),
        excludeIds,
        selectedIds,
        selectedGroupIds: new Set<number>(),
        selectedPassageIds: new Set<number>(),
        selectedSimilarityHashes: new Set<string>(),
      });
      return {
        question_id: c.id,
        unit_id: c.unit_id,
        difficulty_teacher: c.difficulty_teacher,
        question_type: c.question_type,
        content_text: c.content_text,
        content_image_key: c.content_image_key,
        score: breakdown.total,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count);

  return { replacements: scored };
}
