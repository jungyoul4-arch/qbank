import { Context, Next } from "hono";
import type { Env } from "../env";

export async function errorHandler(c: Context<Env>, next: Next) {
  try {
    await next();
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "서버 오류가 발생했습니다";
    return c.json({ error: message }, 500);
  }
}
