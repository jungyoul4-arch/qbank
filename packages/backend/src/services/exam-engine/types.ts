// 출제 엔진 내부 타입 (의존 없음)

export type DifficultyBucket = "easy" | "normal" | "hard";

export type AutoGenerateInput = {
  subject: string;
  sub_subject?: string;
  unit_ids: number[];
  total_count: number;
  difficulty_ratio: { easy: number; normal: number; hard: number }; // 합계 100
  question_types?: string[]; // 미지정 시 전체
  workbook_ids?: number[]; // 미지정 시 전체
  exclude_question_ids?: number[]; // 중복 방지
  unit_counts?: Record<number, number>; // 단원별 목표 문항 수
};

export type QuestionCandidate = {
  id: number;
  workbook_id: number;
  passage_id: number | null;
  question_group_id: number | null;
  unit_id: number;
  question_type: string;
  difficulty_teacher: number;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  similarity_hash: string | null;
  created_at: string;
};

export type ScoreBreakdown = {
  unit: number;
  difficulty: number;
  type: number;
  tag: number;
  recency: number;
  diversity: number;
  similarity: number;
  group: number;
  total: number;
};

export type GeneratedWorksheetItem = {
  question_id: number;
  sort_order: number;
  points: number;
  unit_id: number;
  difficulty_teacher: number;
  question_type: string;
  passage_id: number | null;
  question_group_id: number | null;
  score_breakdown: ScoreBreakdown;
};

export type AutoGenerateResult = {
  items: GeneratedWorksheetItem[];
  summary: {
    total: number;
    difficulty_distribution: Record<DifficultyBucket, number>;
    unit_distribution: Record<number, number>;
    type_distribution: Record<string, number>;
  };
};
