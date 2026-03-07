import { api } from "./client";

export type Tag = {
  id: number;
  name: string;
  category: string | null;
};

export function fetchTags(category?: string): Promise<Tag[]> {
  const params = category ? `?category=${encodeURIComponent(category)}` : "";
  return api<Tag[]>(`/tags${params}`);
}

export function createTagApi(data: { name: string; category?: string | null }): Promise<Tag> {
  return api<Tag>("/tags", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
