import { api } from "./client";

export type Unit = {
  id: number;
  parent_id: number | null;
  subject: string;
  sub_subject: string | null;
  level: number;
  name: string;
  sort_order: number;
};

export type UnitTreeNode = Unit & {
  children: UnitTreeNode[];
};

export type UnitInput = {
  parent_id?: number | null;
  subject: string;
  sub_subject?: string | null;
  level: number;
  name: string;
  sort_order?: number;
};

export function fetchUnitTree(subject?: string, sub_subject?: string): Promise<UnitTreeNode[]> {
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  if (sub_subject) params.set("sub_subject", sub_subject);
  const qs = params.toString();
  return api<UnitTreeNode[]>(`/units/tree${qs ? `?${qs}` : ""}`);
}

export function createUnitApi(data: UnitInput): Promise<Unit> {
  return api<Unit>("/units", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateUnitApi(id: number, data: Partial<UnitInput>): Promise<Unit> {
  return api<Unit>(`/units/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deleteUnitApi(id: number): Promise<void> {
  return api(`/units/${id}`, { method: "DELETE" });
}
