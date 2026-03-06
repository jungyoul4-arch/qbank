import { describe, it, expect, beforeAll } from "vitest";
import { Miniflare } from "miniflare";
import { readFileSync } from "fs";
import { resolve } from "path";
import { hash } from "bcryptjs";
import app from "../src/index";

let env: { DB: D1Database; BUCKET: R2Bucket; JWT_SECRET: string };
let adminToken: string;

const ctx = { waitUntil: () => {}, passThroughOnException: () => {} };

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.body) headers["Content-Type"] = "application/json";

  return app.fetch(
    new Request(`http://localhost${path}`, { ...init, headers }),
    env,
    ctx
  );
}

describe("Workbooks API", () => {
  beforeAll(async () => {
    const mf = new Miniflare({
      modules: true,
      script: "export default { fetch() { return new Response('ok'); } }",
      d1Databases: { DB: "test-db" },
      r2Buckets: { BUCKET: "test-bucket" },
      bindings: { JWT_SECRET: "test-secret" },
    });

    const db = await mf.getD1Database("DB");
    const bucket = await mf.getR2Bucket("BUCKET");
    env = { DB: db as unknown as D1Database, BUCKET: bucket as unknown as R2Bucket, JWT_SECRET: "test-secret" };

    // 스키마 적용 — BEGIN/END 트리거 블록 내 세미콜론 보존
    const raw = readFileSync(resolve(__dirname, "../src/db/schema.sql"), "utf-8")
      .replace(/--.*$/gm, "");
    const statements: string[] = [];
    let current = "";
    let inBlock = false;
    for (const line of raw.split("\n")) {
      const trimmed = line.trim().toUpperCase();
      if (trimmed === "BEGIN") inBlock = true;
      current += line + "\n";
      if (trimmed.startsWith("END;") || trimmed === "END") {
        inBlock = false;
        statements.push(current.trim().replace(/;$/, ""));
        current = "";
      } else if (!inBlock && line.includes(";")) {
        statements.push(current.trim().replace(/;$/, ""));
        current = "";
      }
    }
    const valid = statements.map((s) => s.trim()).filter((s) => s.length > 0);
    await db.batch(valid.map((s) => db.prepare(s)));

    // 테스트 admin 유저 생성
    const passwordHash = await hash("test1234", 10);
    await db
      .prepare("INSERT INTO teachers (name, subject, login_id, password_hash, role) VALUES (?, ?, ?, ?, ?)")
      .bind("테스트관리자", "수학", "testadmin", passwordHash, "admin")
      .run();

    // 토큰 발급
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ login_id: "testadmin", password: "test1234" }),
    });
    const data = (await res.json()) as { token: string };
    adminToken = data.token;
  });

  it("문제집 생성 성공", async () => {
    const res = await api(
      "/api/workbooks",
      {
        method: "POST",
        body: JSON.stringify({
          title: "마더텅 수능기출 수학1",
          subject: "수학",
          publisher: "마더텅",
          year: 2025,
          grade: 2,
        }),
      },
      adminToken
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.title).toBe("마더텅 수능기출 수학1");
    expect(body.subject).toBe("수학");
    expect(body.publisher).toBe("마더텅");
    expect(body.id).toBeDefined();
  });

  it("목록 조회 + 과목 필터", async () => {
    // 영어 문제집 추가
    await api(
      "/api/workbooks",
      {
        method: "POST",
        body: JSON.stringify({ title: "EBS 수능특강 영어", subject: "영어" }),
      },
      adminToken
    );

    // 전체 목록
    const allRes = await api("/api/workbooks", {}, adminToken);
    expect(allRes.status).toBe(200);
    const all = (await allRes.json()) as any[];
    expect(all.length).toBe(2);

    // 수학만 필터
    const mathRes = await api("/api/workbooks?subject=수학", {}, adminToken);
    const math = (await mathRes.json()) as any[];
    expect(math.length).toBe(1);
    expect(math[0].subject).toBe("수학");
  });

  it("비인증 요청 시 401", async () => {
    const res = await api("/api/workbooks");
    expect(res.status).toBe(401);
  });
});
