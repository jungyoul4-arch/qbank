import { api } from "./client";

export type AutoGenerateInput = {
  subject: string;
  sub_subject?: string | null;
  unit_ids: number[];
  total_count: number;
  difficulty_ratio: { easy: number; normal: number; hard: number };
  question_types?: string[];
  workbook_ids?: number[];
  exclude_question_ids?: number[];
  unit_counts?: Record<string, number>;
};

export type GeneratedItem = {
  question_id: number;
  sort_order: number;
  points: number;
  unit_id: number;
  unit_name: string;
  difficulty_teacher: number;
  question_type: string;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  workbook_title: string;
};

export type AutoGenerateResult = {
  items: GeneratedItem[];
  summary: {
    total: number;
    difficulty_distribution: Record<string, number>;
    unit_distribution: Record<string, number>;
  };
};

export function autoGenerate(input: AutoGenerateInput): Promise<AutoGenerateResult> {
  return api<AutoGenerateResult>("/exam/auto-generate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type ReplaceInput = {
  current_question_id: number;
  worksheet_question_ids: number[];
  subject: string;
  sub_subject?: string | null;
  count?: number;
};

export type ReplaceCandidate = {
  question_id: number;
  unit_id: number;
  difficulty_teacher: number;
  question_type: string;
  content_text: string | null;
  content_image_key: string | null;
  score: number;
};

export function replaceQuestion(input: ReplaceInput): Promise<{ replacements: ReplaceCandidate[] }> {
  return api("/exam/replace-question", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type ExamStats = {
  units: {
    unit_id: number;
    unit_name: string;
    level: number;
    parent_id: number | null;
    question_count: number;
  }[];
  difficulties: {
    difficulty_teacher: number;
    count: number;
  }[];
};

export function fetchExamStats(subject: string): Promise<ExamStats> {
  return api<ExamStats>(`/exam/stats?subject=${encodeURIComponent(subject)}`);
}
