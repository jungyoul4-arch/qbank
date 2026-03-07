import { api } from "./client";

export type Question = {
  id: number;
  workbook_id: number;
  passage_id: number | null;
  question_group_id: number | null;
  unit_id: number;
  question_number: string | null;
  question_type: string;
  difficulty_teacher: number;
  difficulty_ai: number | null;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  answer_image_key: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  is_active: number;
  created_at: string;
  // joined fields
  workbook_title?: string;
  unit_name?: string;
  tags?: { id: number; name: string; category: string | null }[];
};

export type QuestionListResult = {
  items: Question[];
  total: number;
};

export type QuestionFilters = {
  subject?: string;
  unit_id?: number;
  difficulty?: number;
  type?: string;
  workbook_id?: number;
  tag?: string;
  keyword?: string;
  passage_id?: number;
  page?: number;
  limit?: number;
};

export function fetchQuestions(filters: QuestionFilters = {}): Promise<QuestionListResult> {
  const params = new URLSearchParams();
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.unit_id) params.set("unit_id", String(filters.unit_id));
  if (filters.difficulty) params.set("difficulty", String(filters.difficulty));
  if (filters.type) params.set("type", filters.type);
  if (filters.workbook_id) params.set("workbook_id", String(filters.workbook_id));
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.passage_id) params.set("passage_id", String(filters.passage_id));
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();
  return api<QuestionListResult>(`/questions${qs ? `?${qs}` : ""}`);
}

export function fetchQuestion(id: number): Promise<Question> {
  return api<Question>(`/questions/${id}`);
}

export function createQuestionApi(formData: FormData): Promise<Question> {
  return api<Question>("/questions", {
    method: "POST",
    body: formData,
  });
}

export function createQuestionJson(data: Record<string, unknown>): Promise<Question> {
  return api<Question>("/questions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateQuestionApi(id: number, data: Record<string, unknown>): Promise<Question> {
  return api<Question>(`/questions/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function bulkCreateQuestions(
  questions: Record<string, unknown>[]
): Promise<{ created: number; errors: string[] }> {
  return api("/questions/bulk", {
    method: "POST",
    body: JSON.stringify({ questions }),
  });
}

export function toggleBookmark(id: number): Promise<{ bookmarked: boolean }> {
  return api(`/questions/${id}/bookmark`, { method: "POST" });
}
