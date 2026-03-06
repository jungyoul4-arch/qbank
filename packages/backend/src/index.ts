import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env";
import { errorHandler } from "./middleware/error";
import authRoutes from "./routes/auth";
import workbookRoutes from "./routes/workbooks";

const app = new Hono<Env>();

// 글로벌 미들웨어
app.use("*", cors());
app.use("*", errorHandler);

// 라우트 등록
app.route("/api/auth", authRoutes);
app.route("/api/workbooks", workbookRoutes);

// 헬스 체크
app.get("/api/health", (c) => c.json({ status: "ok" }));

export default app;
