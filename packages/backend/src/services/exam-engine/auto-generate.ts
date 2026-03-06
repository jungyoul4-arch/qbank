// 자동 출제 메인 함수 — 9단계 흐름

import type {
  AutoGenerateInput,
  AutoGenerateResult,
  DifficultyBucket,
  GeneratedWorksheetItem,
  QuestionCandidate,
} from "./types";
import {
  toBucket,
  calculateBucketCounts,
  allocateUnitCounts,
  pickWithSoftRandom,
  sortGeneratedItems,
} from "./helpers";
import { scoreCandidate, getMostNeededBucket } from "./scoring";

export async function autoGenerateWorksheet(
  db: D1Database,
  input: AutoGenerateInput
): Promise<AutoGenerateResult> {
  // --- 1단계: 입력 검증 ---
  if (input.total_count < 1 || input.total_count > 100) {
    throw new Error("총 문항 수는 1~100 사이여야 합니다");
  }
  if (input.unit_ids.length === 0) {
    throw new Error("최소 1개 단원을 선택해야 합니다");
  }
  const ratioSum =
    input.difficulty_ratio.easy +
    input.difficulty_ratio.normal +
    input.difficulty_ratio.hard;
  if (ratioSum === 0) {
    throw new Error("난이도 비율의 합이 0일 수 없습니다");
  }

  // --- 2단계: 후보 조회 ---
  const candidates = await fetchCandidates(db, input);
  if (candidates.length === 0) {
    throw new Error("조건에 맞는 문제가 없습니다");
  }

  // --- 3단계: 난이도 버킷 계산 ---
  const bucketCounts = calculateBucketCounts(
    input.total_count,
    input.difficulty_ratio
  );

  // --- 4단계: 단원별 목표 배분 ---
  const unitCounts = allocateUnitCounts(input);

  // --- 5~7단계: 점수화 + 단원 중심 채우기 + 전체풀 보충 ---
  const selected = selectQuestions(
    candidates,
    input,
    bucketCounts,
    unitCounts
  );

  // --- 8단계: 정렬 ---
  const sorted = sortGeneratedItems(selected);

  // --- 9단계: 결과 반환 ---
  const summary = buildSummary(sorted);

  return { items: sorted, summary };
}

async function fetchCandidates(
  db: D1Database,
  input: AutoGenerateInput
): Promise<QuestionCandidate[]> {
  const conditions: string[] = ["q.is_active = 1"];
  const params: (string | number)[] = [];

  // 과목 필터 (workbooks JOIN)
  conditions.push("w.subject = ?");
  params.push(input.subject);

  if (input.sub_subject) {
    conditions.push("w.sub_subject = ?");
    params.push(input.sub_subject);
  }

  // 단원 필터: 지정된 단원 + 하위 단원 포함
  const placeholders = input.unit_ids.map(() => "?").join(",");
  conditions.push(
    `(q.unit_id IN (${placeholders}) OR q.unit_id IN (SELECT id FROM units WHERE parent_id IN (${placeholders})))`
  );
  params.push(...input.unit_ids, ...input.unit_ids);

  // 문제 유형 필터
  if (input.question_types && input.question_types.length > 0) {
    const tp = input.question_types.map(() => "?").join(",");
    conditions.push(`q.question_type IN (${tp})`);
    params.push(...input.question_types);
  }

  // 문제집 필터
  if (input.workbook_ids && input.workbook_ids.length > 0) {
    const wp = input.workbook_ids.map(() => "?").join(",");
    conditions.push(`q.workbook_id IN (${wp})`);
    params.push(...input.workbook_ids);
  }

  // 제외 문제
  if (input.exclude_question_ids && input.exclude_question_ids.length > 0) {
    const ep = input.exclude_question_ids.map(() => "?").join(",");
    conditions.push(`q.id NOT IN (${ep})`);
    params.push(...input.exclude_question_ids);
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
    .bind(...params)
    .all<QuestionCandidate>();

  return result.results;
}

function selectQuestions(
  candidates: QuestionCandidate[],
  input: AutoGenerateInput,
  bucketCounts: Record<DifficultyBucket, number>,
  unitCounts: Record<number, number>
): GeneratedWorksheetItem[] {
  const selected: GeneratedWorksheetItem[] = [];
  const selectedIds = new Set<number>();
  const selectedGroupIds = new Set<number>();
  const selectedPassageIds = new Set<number>();
  const selectedSimilarityHashes = new Set<string>();
  const excludeIds = new Set(input.exclude_question_ids ?? []);

  const filledBuckets: Record<DifficultyBucket, number> = {
    easy: 0,
    normal: 0,
    hard: 0,
  };
  const filledUnits: Record<number, number> = {};

  const targetTypes =
    input.question_types && input.question_types.length > 0
      ? new Set(input.question_types)
      : null;

  // --- 6단계: 단원 중심 채우기 ---
  for (const unitId of Object.keys(unitCounts).map(Number)) {
    const target = unitCounts[unitId];
    let filled = 0;

    while (filled < target && selected.length < input.total_count) {
      const neededBucket = getMostNeededBucket(bucketCounts, filledBuckets);

      const scoredCandidates = candidates
        .filter((c) => !selectedIds.has(c.id) && !excludeIds.has(c.id))
        .filter((c) => c.unit_id === unitId || isChildUnit(c.unit_id, unitId, input.unit_ids))
        .map((c) => {
          const breakdown = scoreCandidate(c, {
            targetUnitIds: new Set([unitId]),
            targetBucket: neededBucket,
            targetTypes,
            excludeIds,
            selectedIds,
            selectedGroupIds,
            selectedPassageIds,
            selectedSimilarityHashes,
          });
          return { candidate: c, score: breakdown.total, breakdown };
        })
        .sort((a, b) => b.score - a.score);

      if (scoredCandidates.length === 0) break;

      const picks = pickWithSoftRandom(scoredCandidates, 1);
      if (picks.length === 0) break;

      const pick = picks[0];
      addToSelected(
        pick.candidate,
        pick.breakdown,
        selected,
        selectedIds,
        selectedGroupIds,
        selectedPassageIds,
        selectedSimilarityHashes,
        filledBuckets,
        filledUnits
      );
      filled++;
    }
  }

  // --- 7단계: 전체풀 보충 (부족분 채우기) ---
  while (selected.length < input.total_count) {
    const neededBucket = getMostNeededBucket(bucketCounts, filledBuckets);

    const scoredCandidates = candidates
      .filter((c) => !selectedIds.has(c.id) && !excludeIds.has(c.id))
      .map((c) => {
        const breakdown = scoreCandidate(c, {
          targetUnitIds: new Set(input.unit_ids),
          targetBucket: neededBucket,
          targetTypes,
          excludeIds,
          selectedIds,
          selectedGroupIds,
          selectedPassageIds,
          selectedSimilarityHashes,
        });
        return { candidate: c, score: breakdown.total, breakdown };
      })
      .sort((a, b) => b.score - a.score);

    if (scoredCandidates.length === 0) break;

    const picks = pickWithSoftRandom(scoredCandidates, 1);
    if (picks.length === 0) break;

    const pick = picks[0];
    addToSelected(
      pick.candidate,
      pick.breakdown,
      selected,
      selectedIds,
      selectedGroupIds,
      selectedPassageIds,
      selectedSimilarityHashes,
      filledBuckets,
      filledUnits
    );
  }

  return selected;
}

function addToSelected(
  candidate: QuestionCandidate,
  breakdown: ReturnType<typeof scoreCandidate>,
  selected: GeneratedWorksheetItem[],
  selectedIds: Set<number>,
  selectedGroupIds: Set<number>,
  selectedPassageIds: Set<number>,
  selectedSimilarityHashes: Set<string>,
  filledBuckets: Record<DifficultyBucket, number>,
  filledUnits: Record<number, number>
) {
  selectedIds.add(candidate.id);
  if (candidate.question_group_id)
    selectedGroupIds.add(candidate.question_group_id);
  if (candidate.passage_id) selectedPassageIds.add(candidate.passage_id);
  if (candidate.similarity_hash)
    selectedSimilarityHashes.add(candidate.similarity_hash);

  const bucket = toBucket(candidate.difficulty_teacher);
  filledBuckets[bucket]++;
  filledUnits[candidate.unit_id] =
    (filledUnits[candidate.unit_id] || 0) + 1;

  selected.push({
    question_id: candidate.id,
    sort_order: selected.length + 1,
    points: 0, // 배점은 편집기에서 설정
    unit_id: candidate.unit_id,
    difficulty_teacher: candidate.difficulty_teacher,
    question_type: candidate.question_type,
    passage_id: candidate.passage_id,
    question_group_id: candidate.question_group_id,
    score_breakdown: breakdown,
  });
}

/** 하위 단원 여부 확인 (간단 버전: unit_ids에 포함되면 허용) */
function isChildUnit(
  candidateUnitId: number,
  parentUnitId: number,
  allUnitIds: number[]
): boolean {
  return allUnitIds.includes(candidateUnitId);
}

function buildSummary(items: GeneratedWorksheetItem[]): AutoGenerateResult["summary"] {
  const difficulty_distribution: Record<DifficultyBucket, number> = {
    easy: 0,
    normal: 0,
    hard: 0,
  };
  const unit_distribution: Record<number, number> = {};
  const type_distribution: Record<string, number> = {};

  for (const item of items) {
    const bucket = toBucket(item.difficulty_teacher);
    difficulty_distribution[bucket]++;
    unit_distribution[item.unit_id] =
      (unit_distribution[item.unit_id] || 0) + 1;
    type_distribution[item.question_type] =
      (type_distribution[item.question_type] || 0) + 1;
  }

  return {
    total: items.length,
    difficulty_distribution,
    unit_distribution,
    type_distribution,
  };
}
