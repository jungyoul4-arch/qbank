import { api } from "./client";

export type WorksheetItem = {
  id: number;
  worksheet_id: number;
  question_id: number;
  sort_order: number;
  points: number;
  custom_note_above: string | null;
  custom_note_below: string | null;
  is_modified: number;
  modified_content: string | null;
  question_number: string | null;
  question_type: string;
  difficulty_teacher: number;
  content_text: string | null;
  content_image_key: string | null;
  answer: string | null;
  solution_text: string | null;
  solution_image_key: string | null;
  unit_name: string;
};

export type Worksheet = {
  id: number;
  title: string;
  worksheet_type: string;
  subject: string;
  sub_subject: string | null;
  grade: number | null;
  unit_scope: string | null;
  teacher_id: number;
  total_points: number;
  is_template: number;
  is_shared: number;
  pdf_key: string | null;
  solution_pdf_key: string | null;
  answer_pdf_key: string | null;
  created_at: string;
  updated_at: string;
};

export type WorksheetDetail = Worksheet & {
  items: WorksheetItem[];
};

export type WorksheetItemInput = {
  question_id: number;
  sort_order: number;
  points?: number;
  custom_note_above?: string | null;
  custom_note_below?: string | null;
};

export type WorksheetInput = {
  title: string;
  worksheet_type: string;
  subject: string;
  sub_subject?: string | null;
  grade?: number | null;
  unit_scope?: string | null;
  total_points?: number;
  items: WorksheetItemInput[];
};

export function fetchWorksheets(filters?: {
  type?: string;
  subject?: string;
  from?: string;
  to?: string;
}): Promise<Worksheet[]> {
  const params = new URLSearchParams();
  if (filters?.type) params.set("type", filters.type);
  if (filters?.subject) params.set("subject", filters.subject);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  const qs = params.toString();
  return api<Worksheet[]>(`/worksheets${qs ? `?${qs}` : ""}`);
}

export function fetchWorksheet(id: number): Promise<WorksheetDetail> {
  return api<WorksheetDetail>(`/worksheets/${id}`);
}

export function createWorksheetApi(data: WorksheetInput): Promise<WorksheetDetail> {
  return api<WorksheetDetail>("/worksheets", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateWorksheetApi(
  id: number,
  data: Partial<WorksheetInput>
): Promise<WorksheetDetail> {
  return api<WorksheetDetail>(`/worksheets/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function cloneWorksheet(id: number): Promise<WorksheetDetail> {
  return api<WorksheetDetail>(`/worksheets/${id}/clone`, { method: "POST" });
}

export function deleteWorksheetApi(id: number): Promise<void> {
  return api(`/worksheets/${id}`, { method: "DELETE" });
}

export type PdfResult = {
  worksheet_url: string;
  solution_url: string;
  answer_key_url: string;
};

export function generatePdf(id: number, format: "A4" | "B4" = "A4"): Promise<PdfResult> {
  return api<PdfResult>(`/worksheets/${id}/pdf?format=${format}`);
}
