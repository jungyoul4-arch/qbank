import { compare } from "bcryptjs";
import { sign } from "hono/jwt";
import type { JwtPayload } from "../middleware/auth";

type Teacher = {
  id: number;
  name: string;
  subject: string;
  login_id: string;
  password_hash: string;
  role: "teacher" | "admin";
  is_active: number;
};

export async function login(
  db: D1Database,
  jwtSecret: string,
  loginId: string,
  password: string
): Promise<{ token: string; teacher: Omit<Teacher, "password_hash" | "is_active"> }> {
  const teacher = await db
    .prepare("SELECT * FROM teachers WHERE login_id = ? AND is_active = 1")
    .bind(loginId)
    .first<Teacher>();

  if (!teacher) {
    throw new Error("아이디 또는 비밀번호가 올바르지 않습니다");
  }

  const valid = await compare(password, teacher.password_hash);
  if (!valid) {
    throw new Error("아이디 또는 비밀번호가 올바르지 않습니다");
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: teacher.id,
    name: teacher.name,
    subject: teacher.subject,
    role: teacher.role,
    exp: now + 60 * 60 * 24, // 24시간
  };

  const token = await sign(payload, jwtSecret);

  return {
    token,
    teacher: {
      id: teacher.id,
      name: teacher.name,
      subject: teacher.subject,
      login_id: teacher.login_id,
      role: teacher.role,
    },
  };
}

export async function getMe(
  db: D1Database,
  teacherId: number
): Promise<Omit<Teacher, "password_hash"> | null> {
  return db
    .prepare("SELECT id, name, subject, login_id, role, is_active, created_at FROM teachers WHERE id = ?")
    .bind(teacherId)
    .first();
}
