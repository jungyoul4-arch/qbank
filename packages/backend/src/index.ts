import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./env";
import { errorHandler } from "./middleware/error";
import authRoutes from "./routes/auth";
import workbookRoutes from "./routes/workbooks";
import unitRoutes from "./routes/units";
import tagRoutes from "./routes/tags";
import passageRoutes from "./routes/passages";
import questionRoutes from "./routes/questions";
import worksheetRoutes from "./routes/worksheets";
import examRoutes from "./routes/exam";

const app = new Hono<Env>();

// 글로벌 미들웨어
app.use("*", cors());
app.use("*", errorHandler);

// 라우트 등록
app.route("/api/auth", authRoutes);
app.route("/api/workbooks", workbookRoutes);
app.route("/api/units", unitRoutes);
app.route("/api/tags", tagRoutes);
app.route("/api/passages", passageRoutes);
app.route("/api/questions", questionRoutes);
app.route("/api/exam", examRoutes);
app.route("/api/worksheets", worksheetRoutes);

// 헬스 체크
app.get("/api/health", (c) => c.json({ status: "ok" }));

export default app;
