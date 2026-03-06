// 출제 엔진 헬퍼 함수 (types만 의존)

import type {
  DifficultyBucket,
  AutoGenerateInput,
  GeneratedWorksheetItem,
  QuestionCandidate,
} from "./types";

/** 난이도 → 버킷 매핑: 1-2=easy, 3=normal, 4-5=hard */
export function toBucket(difficulty: number): DifficultyBucket {
  if (difficulty <= 2) return "easy";
  if (difficulty === 3) return "normal";
  return "hard";
}

/** 난이도 비율 → 버킷별 문항 수 계산 (합계 = total_count) */
export function calculateBucketCounts(
  totalCount: number,
  ratio: { easy: number; normal: number; hard: number }
): Record<DifficultyBucket, number> {
  const sum = ratio.easy + ratio.normal + ratio.hard;
  if (sum === 0) {
    return { easy: 0, normal: totalCount, hard: 0 };
  }

  let easyCount = Math.round((totalCount * ratio.easy) / sum);
  let normalCount = Math.round((totalCount * ratio.normal) / sum);
  let hardCount = totalCount - easyCount - normalCount; // 나머지 보정

  // 음수 방지
  if (hardCount < 0) {
    normalCount += hardCount;
    hardCount = 0;
  }

  return { easy: easyCount, normal: normalCount, hard: hardCount };
}

/** 단원별 목표 문항 수 배분 (unit_counts 미지정 시 균등 배분) */
export function allocateUnitCounts(
  input: AutoGenerateInput
): Record<number, number> {
  if (input.unit_counts && Object.keys(input.unit_counts).length > 0) {
    return { ...input.unit_counts };
  }

  const unitIds = input.unit_ids;
  if (unitIds.length === 0) return {};

  const base = Math.floor(input.total_count / unitIds.length);
  const remainder = input.total_count % unitIds.length;

  const result: Record<number, number> = {};
  unitIds.forEach((uid, i) => {
    result[uid] = base + (i < remainder ? 1 : 0);
  });
  return result;
}

/** 소프트 랜덤 선택: 점수 상위 후보 중 약간의 랜덤성 부여 */
export function pickWithSoftRandom<T extends { score: number }>(
  candidates: T[],
  count: number
): T[] {
  if (candidates.length <= count) return [...candidates];

  // 상위 count*2개 중에서 랜덤 선택 (다양성 확보)
  const pool = candidates.slice(0, Math.min(candidates.length, count * 2));
  const picked: T[] = [];
  const used = new Set<number>();

  while (picked.length < count && used.size < pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(pool[idx]);
    }
  }

  return picked;
}

/** 최종 정렬: 지문/그룹 유지하며 정렬 */
export function sortGeneratedItems(
  items: GeneratedWorksheetItem[]
): GeneratedWorksheetItem[] {
  // 그룹이 있는 문제들은 연속 배치
  const grouped = new Map<number, GeneratedWorksheetItem[]>();
  const ungrouped: GeneratedWorksheetItem[] = [];

  for (const item of items) {
    if (item.question_group_id) {
      const list = grouped.get(item.question_group_id) || [];
      list.push(item);
      grouped.set(item.question_group_id, list);
    } else if (item.passage_id) {
      // 지문이 있지만 그룹이 없는 경우도 함께 묶기
      const key = -item.passage_id; // 음수로 구분
      const list = grouped.get(key) || [];
      list.push(item);
      grouped.set(key, list);
    } else {
      ungrouped.push(item);
    }
  }

  // 난이도 오름차순 정렬
  ungrouped.sort((a, b) => a.difficulty_teacher - b.difficulty_teacher);

  const result: GeneratedWorksheetItem[] = [];

  // 그룹 문제를 먼저 배치 (그룹 내에서는 원래 순서 유지)
  for (const group of grouped.values()) {
    group.sort((a, b) => a.difficulty_teacher - b.difficulty_teacher);
    result.push(...group);
  }

  // 비그룹 문제 추가
  result.push(...ungrouped);

  // sort_order 재배정
  result.forEach((item, i) => {
    item.sort_order = i + 1;
  });

  return result;
}
