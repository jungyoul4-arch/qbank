import { api } from "./client";

export type Workbook = {
  id: number;
  title: string;
  subject: string;
  sub_subject: string | null;
  publisher: string | null;
  year: number | null;
  grade: number | null;
  semester: number;
  curriculum: string;
  total_questions: number;
  created_by: number;
  created_at: string;
};

export type WorkbookInput = {
  title: string;
  subject: string;
  sub_subject?: string | null;
  publisher?: string | null;
  year?: number | null;
  grade?: number | null;
  semester?: number;
  curriculum?: string;
};

export function fetchWorkbooks(subject?: string): Promise<Workbook[]> {
  const params = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  return api<Workbook[]>(`/workbooks${params}`);
}

export function fetchWorkbook(id: number): Promise<Workbook> {
  return api<Workbook>(`/workbooks/${id}`);
}

export function createWorkbook(data: WorkbookInput): Promise<Workbook> {
  return api<Workbook>("/workbooks", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateWorkbook(id: number, data: Partial<WorkbookInput>): Promise<Workbook> {
  return api<Workbook>(`/workbooks/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deleteWorkbook(id: number): Promise<void> {
  return api(`/workbooks/${id}`, { method: "DELETE" });
}
