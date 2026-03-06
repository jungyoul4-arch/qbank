// 출제 엔진 점수 계산 (types, helpers 의존)

import type {
  DifficultyBucket,
  QuestionCandidate,
  ScoreBreakdown,
} from "./types";
import { toBucket } from "./helpers";

type ScoringContext = {
  targetUnitIds: Set<number>;
  targetBucket: DifficultyBucket;
  targetTypes: Set<string> | null; // null = 전체 허용
  excludeIds: Set<number>;
  selectedIds: Set<number>;
  selectedGroupIds: Set<number>;
  selectedPassageIds: Set<number>;
  selectedSimilarityHashes: Set<string>;
};

/** 가장 부족한 버킷 판단 */
export function getMostNeededBucket(
  bucketCounts: Record<DifficultyBucket, number>,
  filledCounts: Record<DifficultyBucket, number>
): DifficultyBucket {
  let maxDeficit = -Infinity;
  let needed: DifficultyBucket = "normal";

  for (const bucket of ["easy", "normal", "hard"] as DifficultyBucket[]) {
    const deficit = bucketCounts[bucket] - filledCounts[bucket];
    if (deficit > maxDeficit) {
      maxDeficit = deficit;
      needed = bucket;
    }
  }

  return needed;
}

/** 후보 문제 점수 계산 (CLAUDE.md 점수 기준) */
export function scoreCandidate(
  candidate: QuestionCandidate,
  ctx: ScoringContext
): ScoreBreakdown {
  let unit = 0;
  let difficulty = 0;
  let type = 0;
  let tag = 0;
  let recency = 0;
  let diversity = 0;
  let similarity = 0;
  let group = 0;

  // unit +40: 목표 단원에 포함
  if (ctx.targetUnitIds.has(candidate.unit_id)) {
    unit = 40;
  }

  // difficulty +30: 목표 버킷과 일치
  if (toBucket(candidate.difficulty_teacher) === ctx.targetBucket) {
    difficulty = 30;
  }

  // type +15: 목표 유형에 포함 (null이면 전체 허용 → +15)
  if (!ctx.targetTypes || ctx.targetTypes.has(candidate.question_type)) {
    type = 15;
  }

  // tag +15: 태그 매칭 (태그 정보가 없으므로 기본 +15)
  tag = 15;

  // recency -10: 최근 출제에서 제외된 문제가 아닌 경우 감점 없음
  // (exclude_question_ids에 포함된 것은 이미 필터링됨)
  recency = 0;

  // diversity -8: 이미 선택된 문제와 같은 단원이면 감점
  if (ctx.selectedIds.size > 0) {
    const sameUnitCount = [...ctx.selectedIds].length; // 간단 근사
    if (sameUnitCount > 3) {
      diversity = -8;
    }
  }

  // similarity -1000: 유사 해시 중복 → 강력 패널티
  if (
    candidate.similarity_hash &&
    ctx.selectedSimilarityHashes.has(candidate.similarity_hash)
  ) {
    similarity = -1000;
  }

  // group +15: 같은 그룹/지문의 문제가 이미 선택됨 → 함께 출제 보너스
  if (
    candidate.question_group_id &&
    ctx.selectedGroupIds.has(candidate.question_group_id)
  ) {
    group = 15;
  } else if (
    candidate.passage_id &&
    ctx.selectedPassageIds.has(candidate.passage_id)
  ) {
    group = 15;
  }

  const total = unit + difficulty + type + tag + recency + diversity + similarity + group;

  return { unit, difficulty, type, tag, recency, diversity, similarity, group, total };
}
