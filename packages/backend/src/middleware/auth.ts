import { Context, Next } from "hono";
import { jwt } from "hono/jwt";
import type { Env } from "../env";

export type JwtPayload = {
  sub: number;
  name: string;
  subject: string;
  role: "teacher" | "admin";
  exp: number;
};

export function authMiddleware() {
  return async (c: Context<Env>, next: Next) => {
    const jwtMiddleware = jwt({ secret: c.env.JWT_SECRET, alg: "HS256" });
    return jwtMiddleware(c, next);
  };
}

export function requireRole(role: "teacher" | "admin") {
  return async (c: Context<Env>, next: Next) => {
    const payload = c.get("jwtPayload") as JwtPayload;
    if (!payload) {
      return c.json({ error: "인증이 필요합니다" }, 401);
    }
    if (role === "admin" && payload.role !== "admin") {
      return c.json({ error: "관리자 권한이 필요합니다" }, 403);
    }
    await next();
  };
}
