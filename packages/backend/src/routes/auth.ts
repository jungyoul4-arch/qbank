import { Hono } from "hono";
import type { Env } from "../env";
import { authMiddleware, type JwtPayload } from "../middleware/auth";
import { login, getMe } from "../services/auth.service";

const auth = new Hono<Env>();

// POST /api/auth/login
auth.post("/login", async (c) => {
  const body = await c.req.json<{ login_id: string; password: string }>();

  if (!body.login_id || !body.password) {
    return c.json({ error: "login_id와 password는 필수입니다" }, 400);
  }

  try {
    const result = await login(c.env.DB, c.env.JWT_SECRET, body.login_id, body.password);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "로그인 실패";
    return c.json({ error: message }, 401);
  }
});

// GET /api/auth/me
auth.get("/me", authMiddleware(), async (c) => {
  const payload = c.get("jwtPayload") as JwtPayload;
  const teacher = await getMe(c.env.DB, payload.sub);

  if (!teacher) {
    return c.json({ error: "사용자를 찾을 수 없습니다" }, 404);
  }

  return c.json(teacher);
});

export default auth;
