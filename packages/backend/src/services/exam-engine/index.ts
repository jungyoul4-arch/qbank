// 출제 엔진 모듈 진입점

export { autoGenerateWorksheet } from "./auto-generate";
export { replaceQuestion } from "./replace";
export type {
  AutoGenerateInput,
  AutoGenerateResult,
  GeneratedWorksheetItem,
  QuestionCandidate,
  ScoreBreakdown,
  DifficultyBucket,
} from "./types";
export type { ReplaceResult } from "./replace";
