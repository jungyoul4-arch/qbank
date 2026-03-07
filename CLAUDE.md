# ⚠️ 이 플랜은 확정됨. 변경 시 반드시 논의 후 수정할 것.
# 검증 완료: 2026.03.06
# DB 스키마 10개 테이블 검증 OK / API 6개 엔드포인트 검증 OK / 개발 순서 검증 OK
# 총 10건 수정 반영 완료

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**정율사관학원 문제은행 엔진** — 학원 선생님이 과목+단원+난이도+문제수를 설정하면 시험지(문제지+해설지+정답표) 3종을 자동 생성하는 웹 애플리케이션. 사용자는 선생님만 해당(학생/학부모 기능 없음). AI 문제 생성 기능은 범위 외.

전체 명세: `정율사관학원_문제은행엔진_통합명세서_v4.2_Final.md`

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + TypeScript + Vite + Tailwind |
| Backend | Hono (Cloudflare Workers) |
| Database | Cloudflare D1 (SQLite) |
| File Storage | Cloudflare R2 |
| Search | Typesense or Meilisearch |
| Vector Search | Cloudflare Vectorize |
| PDF Generation | Node server + Puppeteer (HTML -> PDF) |

## Architecture

**3-Layer functional structure:**
1. **Question Store** — 문제집/문제/지문/단원/태그 DB + R2 이미지 저장
2. **Exam Engine** — 필터링 API, 자동 조합 알고리즘(점수 기반 선택), 중복 방지
3. **Worksheet Editor** — DnD 순서 편집, 커스텀 주석, PDF 3종 생성

**5-Layer infra:** D1(운영 데이터) → R2(파일) → Typesense(전문검색) → Vectorize(유사문항) → Puppeteer(PDF)

## Core Data Model

```
teachers -> worksheets (1:N) -> worksheet_items (1:N) -> questions (N:1)
teachers -> workbooks (1:N) -> questions (1:N)
questions -> passages (N:1)          # 국어/영어 지문
questions -> units (N:1)             # 3단계 계층: 대단원>중단원>소단원
questions -> question_groups (N:1)   # 공통 지문 문제 묶음
questions <-> tags (M:N via question_tags)
units -> units (self-referencing)
```

Key table: `worksheet_items` — 문제 순서, 배점, 커스텀 주석(위/아래) 저장. 이 프로젝트의 핵심 차별점.

## Exam Engine Algorithm

자동 출제 9단계: 입력검증 → 후보조회 → 난이도 버킷 계산 → 단원별 목표 배분 → 점수화(unit +40, difficulty +30, type +15, tag +15, recency -10, diversity -8, similarity -1000, group +15) → 단원 중심 채우기 → 전체풀 보충 → 정렬(지문/그룹 유지) → 결과 반환.

3가지 출제 모드: Auto(A), Manual(B), Hybrid(C=A+수동교체, 가장 많이 사용될 모드).

## API Structure

REST API base path: `/api/`. Auth token required on all endpoints except login.

Key endpoints:
- `POST /api/exam/auto-generate` — 자동 출제
- `POST /api/exam/replace-question` — 문제 교체 추천
- `GET /api/worksheets/:id/pdf` — PDF 3종 생성
- `POST /api/questions/bulk` — CSV+이미지 일괄 등록

## Key Conventions

- 5축 태깅: 과목/세부과목, 단원(3단계), 난이도(1~5), 문제유형(objective/subjective/essay/blank), 출처/태그
- 난이도 버킷 매핑: 1-2=easy, 3=normal, 4-5=hard
- 국어/영어는 지문(passage) 기반 문제 그룹 유지가 중요
- PDF 출력 시 반드시 문제지+해설지+정답표 3종 동시 생성
- 역할: teacher(출제/조회), admin(문제등록/관리/계정관리)
- 교육과정: 2022 개정 교육과정 기준
- 이미지 파일명 규칙: `{workbook_id}_q{번호}.png` (문제), `{workbook_id}_s{번호}.png` (해설), `{workbook_id}_p{번호}.png` (지문)

---

## 1. 프로젝트 폴더 구조 (Monorepo)

```
qbank/
├── package.json                  # 루트 (workspaces 설정)
├── pnpm-workspace.yaml
├── turbo.json                    # Turborepo 빌드 파이프라인
├── .gitignore
├── CLAUDE.md
├── 정율사관학원_문제은행엔진_통합명세서_v4.2_Final.md
│
├── packages/
│   ├── backend/                  # Hono + Cloudflare Workers
│   │   ├── package.json
│   │   ├── wrangler.toml         # D1, R2 바인딩 설정
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts          # Hono 앱 엔트리 + 미들웨어 등록
│   │   │   ├── env.ts            # Bindings 타입 (D1, R2, Env)
│   │   │   ├── middleware/
│   │   │   │   ├── auth.ts       # JWT 검증 미들웨어
│   │   │   │   └── error.ts      # 글로벌 에러 핸들러
│   │   │   ├── routes/
│   │   │   │   ├── auth.ts       # POST /api/auth/login, GET /api/auth/me
│   │   │   │   ├── workbooks.ts  # CRUD /api/workbooks
│   │   │   │   ├── questions.ts  # CRUD + bulk /api/questions
│   │   │   │   ├── exam.ts       # POST /api/exam/auto-generate, replace-question, stats
│   │   │   │   ├── worksheets.ts # CRUD + clone + pdf /api/worksheets
│   │   │   │   ├── units.ts      # CRUD /api/units
│   │   │   │   ├── tags.ts       # CRUD /api/tags
│   │   │   │   ├── passages.ts   # CRUD /api/passages
│   │   │   │   └── search.ts     # POST /api/search/similar
│   │   │   ├── services/
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── workbook.service.ts
│   │   │   │   ├── question.service.ts
│   │   │   │   ├── exam-engine/              # ★ 자동 출제 알고리즘 (핵심 모듈)
│   │   │   │   │   ├── index.ts              #   모듈 진입점 (autoGenerateWorksheet 등 export)
│   │   │   │   │   ├── auto-generate.ts      #   메인 출제 함수 (9단계 흐름)
│   │   │   │   │   ├── scoring.ts            #   scoreCandidate, ScoreBreakdown 계산
│   │   │   │   │   ├── helpers.ts            #   calculateBucketCounts, allocateUnitCounts, pickWithSoftRandom, sortGeneratedItems
│   │   │   │   │   ├── replace.ts            #   replaceQuestion (문제 교체 추천)
│   │   │   │   │   └── types.ts              #   AutoGenerateInput, QuestionCandidate, GeneratedWorksheetItem 등
│   │   │   │   ├── worksheet.service.ts
│   │   │   │   ├── unit.service.ts
│   │   │   │   ├── passage.service.ts
│   │   │   │   ├── tag.service.ts
│   │   │   │   ├── r2.service.ts             # R2 이미지 업/다운로드
│   │   │   │   └── search.service.ts         # Typesense/Vectorize 연동
│   │   │   ├── db/
│   │   │   │   ├── schema.sql                # D1 CREATE TABLE 전체
│   │   │   │   ├── seed.sql                  # 초기 단원/태그/테스트 데이터
│   │   │   │   └── migrations/               # 스키마 변경 이력
│   │   │   └── types/                        # backend 전용 타입 (Bindings 등)
│   │   │       └── bindings.ts               # D1, R2, Env 바인딩 타입 (= env.ts 통합)
│   │   └── test/
│   │       ├── exam-engine.test.ts
│   │       └── api/
│   │           └── *.test.ts
│   │
│   ├── frontend/                 # React + Vite + Tailwind
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json
│   │   ├── index.html
│   │   ├── public/
│   │   └── src/
│   │       ├── main.tsx          # 앱 엔트리
│   │       ├── App.tsx           # 라우터 설정
│   │       ├── api/
│   │       │   ├── client.ts     # fetch 래퍼 (auth 헤더 자동 삽입)
│   │       │   ├── auth.api.ts
│   │       │   ├── workbooks.api.ts
│   │       │   ├── questions.api.ts
│   │       │   ├── exam.api.ts
│   │       │   ├── worksheets.api.ts
│   │       │   └── units.api.ts
│   │       ├── pages/
│   │       │   ├── LoginPage.tsx
│   │       │   ├── DashboardPage.tsx
│   │       │   ├── ExamAutoPage.tsx          # 모드 A: 자동 출제
│   │       │   ├── ExamManualPage.tsx         # 모드 B: 수동 선택
│   │       │   ├── WorksheetEditorPage.tsx    # 시험지 편집기 (모드 C 포함)
│   │       │   ├── WorksheetListPage.tsx      # 내 시험지 목록
│   │       │   ├── admin/
│   │       │   │   ├── WorkbookListPage.tsx
│   │       │   │   ├── WorkbookFormPage.tsx
│   │       │   │   ├── QuestionListPage.tsx
│   │       │   │   ├── QuestionFormPage.tsx
│   │       │   │   ├── QuestionBulkUploadPage.tsx
│   │       │   │   ├── UnitManagePage.tsx
│   │       │   │   └── TeacherManagePage.tsx
│   │       │   └── NotFoundPage.tsx
│   │       ├── components/
│   │       │   ├── layout/
│   │       │   │   ├── AppShell.tsx           # 사이드바 + 헤더 + 메인 영역
│   │       │   │   ├── Sidebar.tsx
│   │       │   │   └── Header.tsx
│   │       │   ├── exam/
│   │       │   │   ├── DifficultySlider.tsx   # 쉬움/보통/어려움 비율 슬라이더
│   │       │   │   ├── UnitTreeSelect.tsx     # 단원 트리 체크박스 (3단계)
│   │       │   │   ├── QuestionCard.tsx       # 문제 카드 (썸네일 + 메타정보)
│   │       │   │   ├── QuestionPreviewModal.tsx # 문제 확대 모달 (해설 탭)
│   │       │   │   ├── CartPanel.tsx          # 장바구니 (우측 패널)
│   │       │   │   └── ExamSummary.tsx        # 출제 결과 요약 (난이도/단원 분포)
│   │       │   ├── worksheet/
│   │       │   │   ├── WorksheetItemCard.tsx  # 편집기 내 문제 카드 (DnD)
│   │       │   │   ├── CustomNoteEditor.tsx   # 커스텀 주석 입력 (프리셋+자유)
│   │       │   │   ├── NotePresetButtons.tsx  # 주석 프리셋 버튼 (필출/주의/킬러 등)
│   │       │   │   ├── ReplaceQuestionPanel.tsx # 문제 교체 추천 패널
│   │       │   │   └── PdfDownloadButton.tsx  # PDF 3종 다운로드
│   │       │   ├── question/
│   │       │   │   ├── QuestionForm.tsx       # 문제 등록/수정 폼
│   │       │   │   ├── PassageSelect.tsx      # 지문 선택/생성 드롭다운
│   │       │   │   └── ImageUploader.tsx      # 드래그앤드롭 이미지 업로드
│   │       │   └── ui/                        # 공통 UI (버튼, 입력, 모달 등)
│   │       │       ├── Button.tsx
│   │       │       ├── Input.tsx
│   │       │       ├── Modal.tsx
│   │       │       ├── Select.tsx
│   │       │       ├── TagChip.tsx
│   │       │       └── Spinner.tsx
│   │       ├── hooks/
│   │       │   ├── useAuth.ts
│   │       │   ├── useQuestions.ts
│   │       │   └── useExam.ts
│   │       ├── stores/
│   │       │   ├── authStore.ts              # zustand: 로그인 상태
│   │       │   ├── examStore.ts              # zustand: 출제 조건 + 장바구니
│   │       │   └── worksheetStore.ts         # zustand: 편집기 상태
│   │       └── lib/
│   │           ├── constants.ts              # 과목/세부과목 매핑, 프리셋 등
│   │           └── utils.ts
│   │
│   ├── shared/                   # ★ 공유 타입 패키지 (backend + frontend 공통)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts          # 전체 re-export
│   │       ├── models.ts         # DB 모델 타입 (Teacher, Workbook, Question 등)
│   │       ├── api.ts            # API Request/Response 타입
│   │       ├── exam-engine.ts    # AutoGenerateInput, ScoreBreakdown, GeneratedWorksheetItem
│   │       └── constants.ts      # 과목/세부과목 매핑, 난이도 버킷, 문제유형 enum
│   │
│   └── pdf-service/              # Node.js + Puppeteer (별도 서버)
│       ├── package.json
│       ├── Dockerfile
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts          # Express/Fastify 서버 엔트리
│           ├── routes/
│           │   └── pdf.ts        # POST /generate-pdf
│           ├── templates/
│           │   ├── worksheet.html    # 문제지 HTML 템플릿
│           │   ├── solution.html     # 해설지 HTML 템플릿
│           │   └── answer-key.html   # 정답표 HTML 템플릿
│           ├── renderer.ts       # Puppeteer HTML→PDF 렌더링
│           └── styles/
│               └── pdf.css       # PDF 전용 스타일 (인쇄 레이아웃)
│
└── docs/                         # 문서 (명세서 원본 등)
```

---

## 2. DB 스키마 SQL (Cloudflare D1)

파일 위치: `packages/backend/src/db/schema.sql`

```sql
-- ============================================================
-- 정율사관학원 문제은행 엔진 — Cloudflare D1 스키마
-- ============================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 1. teachers (선생님)
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  subject TEXT NOT NULL CHECK(subject IN ('국어','영어','수학','사회','과학')),
  login_id TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'teacher' CHECK(role IN ('teacher','admin')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. workbooks (문제집)
CREATE TABLE IF NOT EXISTS workbooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  subject TEXT NOT NULL CHECK(subject IN ('국어','영어','수학','사회','과학')),
  sub_subject TEXT,
  publisher TEXT,
  year INTEGER,
  grade INTEGER CHECK(grade IN (1,2,3)),
  semester INTEGER NOT NULL DEFAULT 0 CHECK(semester IN (0,1,2)),
  curriculum TEXT NOT NULL DEFAULT '2022',
  total_questions INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL REFERENCES teachers(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_workbooks_subject ON workbooks(subject);
CREATE INDEX idx_workbooks_created_by ON workbooks(created_by);

-- 3. units (단원 — 자기참조 3단계 계층)
CREATE TABLE IF NOT EXISTS units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER REFERENCES units(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK(subject IN ('국어','영어','수학','사회','과학')),
  sub_subject TEXT,
  level INTEGER NOT NULL CHECK(level IN (1,2,3)),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_units_parent ON units(parent_id);
CREATE INDEX idx_units_subject ON units(subject, sub_subject);

-- 4. passages (지문 — 국어/영어 전용)
CREATE TABLE IF NOT EXISTS passages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workbook_id INTEGER NOT NULL REFERENCES workbooks(id) ON DELETE CASCADE,
  title TEXT,
  author TEXT,
  content_text TEXT,
  content_image_key TEXT,
  passage_type TEXT
);

CREATE INDEX idx_passages_workbook ON passages(workbook_id);
CREATE INDEX idx_passages_type ON passages(passage_type);

-- 5. question_groups (문항 그룹 — 공통 지문 문제 묶음)
CREATE TABLE IF NOT EXISTS question_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  passage_id INTEGER REFERENCES passages(id) ON DELETE SET NULL,
  label TEXT,
  sort_hint INTEGER NOT NULL DEFAULT 0
);

-- 6. questions (문제 — 핵심 테이블)
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workbook_id INTEGER NOT NULL REFERENCES workbooks(id) ON DELETE CASCADE,
  passage_id INTEGER REFERENCES passages(id) ON DELETE SET NULL,
  question_group_id INTEGER REFERENCES question_groups(id) ON DELETE SET NULL,
  unit_id INTEGER NOT NULL REFERENCES units(id),
  question_number TEXT,
  question_type TEXT NOT NULL DEFAULT 'objective'
    CHECK(question_type IN ('objective','subjective','essay','blank')),
  difficulty_teacher INTEGER NOT NULL CHECK(difficulty_teacher BETWEEN 1 AND 5),
  difficulty_ai INTEGER CHECK(difficulty_ai BETWEEN 1 AND 5),
  difficulty_usage REAL,
  content_text TEXT,
  content_image_key TEXT,
  answer TEXT,
  answer_image_key TEXT,
  solution_text TEXT,
  solution_image_key TEXT,
  similarity_hash TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_questions_workbook ON questions(workbook_id);
CREATE INDEX idx_questions_unit ON questions(unit_id);
CREATE INDEX idx_questions_passage ON questions(passage_id);
CREATE INDEX idx_questions_group ON questions(question_group_id);
CREATE INDEX idx_questions_type ON questions(question_type);
CREATE INDEX idx_questions_difficulty ON questions(difficulty_teacher);
CREATE INDEX idx_questions_active ON questions(is_active);
-- 복합 인덱스: 출제 엔진의 핵심 쿼리 최적화
-- questions에는 subject 컬럼이 없음 → workbooks.subject를 JOIN으로 필터링
-- workbook_id를 복합 인덱스 선두에 배치하여 JOIN + 필터 최적화
CREATE INDEX idx_questions_exam_filter ON questions(is_active, workbook_id, unit_id, question_type, difficulty_teacher);

-- 7. tags (태그)
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  category TEXT
);

-- 8. question_tags (문제-태그 M:N)
CREATE TABLE IF NOT EXISTS question_tags (
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, tag_id)
);

CREATE INDEX idx_question_tags_tag ON question_tags(tag_id);

-- 9. worksheets (시험지)
CREATE TABLE IF NOT EXISTS worksheets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  worksheet_type TEXT NOT NULL CHECK(worksheet_type IN ('test1','test2','homework')),
  subject TEXT NOT NULL CHECK(subject IN ('국어','영어','수학','사회','과학')),
  sub_subject TEXT,
  grade INTEGER CHECK(grade IN (1,2,3)),
  unit_scope TEXT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id),
  total_points INTEGER NOT NULL DEFAULT 0,
  is_template INTEGER NOT NULL DEFAULT 0 CHECK(is_template IN (0,1)),
  is_shared INTEGER NOT NULL DEFAULT 0 CHECK(is_shared IN (0,1)),
  pdf_key TEXT,
  solution_pdf_key TEXT,
  answer_pdf_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_worksheets_teacher ON worksheets(teacher_id);
CREATE INDEX idx_worksheets_type ON worksheets(worksheet_type);
CREATE INDEX idx_worksheets_subject ON worksheets(subject);

-- 10. worksheet_items (시험지-문제 연결 + 커스텀 주석)
CREATE TABLE IF NOT EXISTS worksheet_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  worksheet_id INTEGER NOT NULL REFERENCES worksheets(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  sort_order INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  custom_note_above TEXT,
  custom_note_below TEXT,
  is_modified INTEGER NOT NULL DEFAULT 0 CHECK(is_modified IN (0,1)),
  modified_content TEXT
);

CREATE INDEX idx_worksheet_items_worksheet ON worksheet_items(worksheet_id);
CREATE INDEX idx_worksheet_items_question ON worksheet_items(question_id);

-- ============================================================
-- 트리거: workbooks.total_questions 자동 갱신
-- ============================================================

CREATE TRIGGER trg_questions_insert AFTER INSERT ON questions
BEGIN
  UPDATE workbooks SET total_questions = (
    SELECT COUNT(*) FROM questions WHERE workbook_id = NEW.workbook_id AND is_active = 1
  ) WHERE id = NEW.workbook_id;
END;

CREATE TRIGGER trg_questions_delete AFTER DELETE ON questions
BEGIN
  UPDATE workbooks SET total_questions = (
    SELECT COUNT(*) FROM questions WHERE workbook_id = OLD.workbook_id AND is_active = 1
  ) WHERE id = OLD.workbook_id;
END;

CREATE TRIGGER trg_questions_update AFTER UPDATE OF is_active, workbook_id ON questions
BEGIN
  UPDATE workbooks SET total_questions = (
    SELECT COUNT(*) FROM questions WHERE workbook_id = NEW.workbook_id AND is_active = 1
  ) WHERE id = NEW.workbook_id;
  UPDATE workbooks SET total_questions = (
    SELECT COUNT(*) FROM questions WHERE workbook_id = OLD.workbook_id AND is_active = 1
  ) WHERE id = OLD.workbook_id AND OLD.workbook_id != NEW.workbook_id;
END;

-- 트리거: worksheets.updated_at 자동 갱신
CREATE TRIGGER trg_worksheets_updated AFTER UPDATE ON worksheets
BEGIN
  UPDATE worksheets SET updated_at = datetime('now') WHERE id = NEW.id;
END;
```

---

## 3. API 라우트 파일 분리 계획

모든 라우트 파일 위치: `packages/backend/src/routes/`

### `auth.ts`
| Method | Path | 설명 |
|--------|------|------|
| POST | /api/auth/login | 로그인 → JWT 발급 |
| GET | /api/auth/me | 현재 사용자 정보 (토큰 기반) |

### `workbooks.ts`
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | /api/workbooks | 문제집 목록 (과목 필터) | all |
| POST | /api/workbooks | 새 문제집 생성 | admin |
| GET | /api/workbooks/:id | 문제집 상세 | all |
| PUT | /api/workbooks/:id | 문제집 수정 | admin |
| DELETE | /api/workbooks/:id | 문제집 삭제 | admin |

### `questions.ts`
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | /api/questions | 문제 검색 (필터: subject, unit_id, difficulty, type, workbook_id, tag, keyword, passage_id) | all |
| POST | /api/questions | 문제 개별 등록 | admin |
| POST | /api/questions/bulk | 문제 일괄 등록 (CSV+이미지) | admin |
| GET | /api/questions/:id | 문제 상세 (이미지 URL + 해설 + 태그) | all |
| PUT | /api/questions/:id | 문제 수정 | admin |
| POST | /api/questions/:id/bookmark | 즐겨찾기 토글 | all |

### `exam.ts`
| Method | Path | 설명 |
|--------|------|------|
| POST | /api/exam/auto-generate | 자동 출제 (조건 기반 문제 추출) |
| POST | /api/exam/replace-question | 문제 교체 추천 (동일 조건 대체 5개) |
| GET | /api/exam/stats | 단원별/난이도별 문제 수 통계 |

### `worksheets.ts`
| Method | Path | 설명 |
|--------|------|------|
| GET | /api/worksheets | 내 시험지 목록 (필터: type, subject, date) |
| POST | /api/worksheets | 시험지 저장 (문제 목록 + 커스텀 주석) |
| GET | /api/worksheets/:id | 시험지 상세 |
| PUT | /api/worksheets/:id | 시험지 수정 |
| POST | /api/worksheets/:id/clone | 시험지 복제 |
| GET | /api/worksheets/:id/pdf | PDF 생성 요청 → pdf-service 호출 → 3종 URL 반환 |
| DELETE | /api/worksheets/:id | 시험지 삭제 |

### `units.ts`
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | /api/units/tree | 단원 트리 (subject 필터) | all |
| POST | /api/units | 단원 생성 | admin |
| PUT | /api/units/:id | 단원 수정 | admin |
| DELETE | /api/units/:id | 단원 삭제 | admin |

### `tags.ts`
| Method | Path | 설명 |
|--------|------|------|
| GET | /api/tags | 태그 목록 |
| POST | /api/tags | 태그 생성 |

### `passages.ts`
| Method | Path | 설명 | 권한 |
|--------|------|------|------|
| GET | /api/passages | 지문 검색 (title, author, type) | all |
| POST | /api/passages | 지문 등록 | admin |

### `search.ts`
| Method | Path | 설명 |
|--------|------|------|
| POST | /api/search/similar | 유사문항 벡터 검색 (top 5) |

### 라우트 등록 (`index.ts`)
```
app.route("/api/auth", authRoutes)
app.route("/api/workbooks", workbookRoutes)
app.route("/api/questions", questionRoutes)
app.route("/api/exam", examRoutes)
app.route("/api/worksheets", worksheetRoutes)
app.route("/api/units", unitRoutes)
app.route("/api/tags", tagRoutes)
app.route("/api/passages", passageRoutes)
app.route("/api/search", searchRoutes)
```

---

## 4. 프론트엔드 페이지 및 컴포넌트 트리

### 페이지 목록 및 라우트

| 라우트 | 페이지 | 설명 |
|--------|--------|------|
| `/login` | LoginPage | 로그인 |
| `/` | DashboardPage | 메인 대시보드 (빠른 출제 + 최근 시험지 + 즐겨찾기) |
| `/exam/auto` | ExamAutoPage | 모드 A: 자동 출제 조건 설정 |
| `/exam/manual` | ExamManualPage | 모드 B: 수동 선택 (검색+장바구니) |
| `/worksheet/edit/:id?` | WorksheetEditorPage | 시험지 편집기 (DnD + 주석 + 배점) |
| `/worksheets` | WorksheetListPage | 내 시험지 목록 |
| `/admin/workbooks` | WorkbookListPage | 문제집 관리 목록 |
| `/admin/workbooks/new` | WorkbookFormPage | 문제집 등록 |
| `/admin/workbooks/:id/edit` | WorkbookFormPage | 문제집 수정 |
| `/admin/questions` | QuestionListPage | 문제 관리 목록 |
| `/admin/questions/new` | QuestionFormPage | 문제 개별 등록 |
| `/admin/questions/:id/edit` | QuestionFormPage | 문제 수정 |
| `/admin/questions/bulk` | QuestionBulkUploadPage | CSV 일괄 등록 |
| `/admin/units` | UnitManagePage | 단원 트리 관리 |
| `/admin/teachers` | TeacherManagePage | 선생님 계정 관리 |

### 컴포넌트 트리 (주요 페이지별)

```
App
├── LoginPage
│   └── (로그인 폼: ID + 비밀번호)
│
├── AppShell (인증 후 모든 페이지의 공통 레이아웃)
│   ├── Sidebar (네비게이션: 대시보드, 출제, 시험지, 관리)
│   ├── Header (사용자 이름, 로그아웃)
│   └── [페이지 콘텐츠]
│
├── DashboardPage
│   ├── 빠른 출제 카드 3개 (Test1 / Test2 / 과제물) → 클릭 시 ExamAutoPage
│   ├── 최근 시험지 리스트 (WorksheetListItem * N)
│   ├── 즐겨찾기 문제 썸네일 그리드
│   └── 문제집 현황 요약
│
├── ExamAutoPage (모드 A: 자동 출제)
│   ├── 시험지 유형 선택 (3개 카드 버튼)
│   ├── 과목/세부과목 Select
│   ├── 학년 Select
│   ├── UnitTreeSelect (단원 트리 체크박스 + 단원별 문항 수 입력)
│   ├── 총 문제 수 스텝퍼
│   ├── DifficultySlider (쉬움/보통/어려움 비율 — 합계 100%)
│   ├── 문제 유형 체크박스
│   ├── 출처(문제집) 다중 선택
│   ├── 중복 방지 토글 + 일수 입력
│   └── [자동 출제 실행] → ExamSummary → WorksheetEditorPage 이동
│
├── ExamManualPage (모드 B: 수동 선택)
│   ├── 좌측 60%: 검색 영역
│   │   ├── 필터 패널 (과목, 단원, 난이도, 유형, 문제집, 태그, 키워드)
│   │   ├── 국어 전용: 작품명/작가명 검색
│   │   └── QuestionCard 그리드 (썸네일 + 메타정보 + 추가 버튼)
│   │       └── QuestionPreviewModal (클릭 시 확대 + 해설 탭)
│   └── 우측 40%: CartPanel (장바구니)
│       ├── 선택된 문제 리스트 (DnD 순서 변경)
│       ├── 현황 요약 (총 문제수, 난이도 분포, 단원 분포)
│       └── [편집기로 이동] 버튼
│
├── WorksheetEditorPage (시험지 편집기 — 모드 C 포함)
│   ├── 시험지 메타 정보 (제목, 유형, 과목 표시)
│   ├── WorksheetItemCard 리스트 (DnD 정렬 가능)
│   │   ├── 문제 이미지 썸네일
│   │   ├── CustomNoteEditor (위: 메모, 아래: 힌트)
│   │   │   └── NotePresetButtons (필출/주의/킬러/서술형/학교예상/쌤Pick)
│   │   ├── 배점 입력
│   │   ├── [교체] → ReplaceQuestionPanel (대체 문제 3~5개 추천)
│   │   ├── [삭제]
│   │   └── [수정] (원본 유지, 수정본 별도)
│   ├── [+ 문제 추가] → ExamManualPage 슬라이드 패널
│   ├── ExamSummary (난이도/단원 분포 요약)
│   └── PdfDownloadButton ([제작하기] → PDF 3종 생성 + DB 저장)
│
├── WorksheetListPage
│   ├── 필터 (날짜, 과목, 유형)
│   └── 시험지 카드 리스트 (클릭→상세, 복제, PDF 다운로드, 삭제)
│
└── admin/
    ├── WorkbookListPage → WorkbookFormPage
    ├── QuestionListPage → QuestionFormPage (QuestionForm + ImageUploader + PassageSelect)
    ├── QuestionBulkUploadPage (CSV 업로드 + 검증 결과 표시)
    ├── UnitManagePage (트리 뷰 + CRUD)
    └── TeacherManagePage (선생님 목록 + 역할/활성 관리)
```

---

## 5. 개발 순서 (Phase별 작업 목록)

### Phase 1: 기반 구축 — DB + 인증 + 데이터 등록

**Step 1-1: 프로젝트 초기화**
- `package.json` (루트 — pnpm workspaces)
- `pnpm-workspace.yaml`
- `turbo.json`
- `.gitignore`
- `packages/backend/package.json` + `wrangler.toml` + `tsconfig.json`
- `packages/frontend/package.json` + `vite.config.ts` + `tailwind.config.ts` + `tsconfig.json`
- `packages/pdf-service/package.json` + `tsconfig.json` + `Dockerfile`

**Step 1-2: DB 스키마 + 공유 타입**
- `packages/backend/src/db/schema.sql` (위의 전체 SQL — ★ 스키마가 모든 타입의 기준)
- `packages/backend/src/db/seed.sql` (초기 단원 데이터 — 수학1 기준, 기본 태그)
- D1 마이그레이션 실행: `wrangler d1 execute`
- `packages/shared/src/constants.ts` (과목/세부과목 매핑, 난이도 버킷, 문제유형 enum)
- `packages/shared/src/models.ts` (Teacher, Workbook, Unit, Question 등 DB 모델 타입 — schema.sql 기반)
- `packages/shared/src/api.ts` (Request/Response 타입 — models.ts 기반)
- `packages/shared/src/index.ts` (re-export)
- `packages/backend/src/types/bindings.ts` (D1, R2 Bindings 타입)

**Step 1-3: 백엔드 앱 뼈대 + 인증**
- `packages/backend/src/index.ts` (Hono 앱 엔트리, CORS, 미들웨어 등록)
- `packages/backend/src/middleware/auth.ts` (JWT 검증)
- `packages/backend/src/middleware/error.ts` (에러 핸들러)
- `packages/backend/src/routes/auth.ts` + `services/auth.service.ts`
- 테스트: 로그인 → JWT 발급 → /me 호출 확인

**Step 1-4: 프론트엔드 뼈대 + 로그인**
- `packages/frontend/src/main.tsx` + `App.tsx` (React Router 설정)
- `packages/frontend/src/api/client.ts` (fetch 래퍼)
- `packages/frontend/src/stores/authStore.ts` (zustand)
- `packages/frontend/src/components/layout/AppShell.tsx`, `Sidebar.tsx`, `Header.tsx`
- `packages/frontend/src/pages/LoginPage.tsx`
- UI 공통 컴포넌트: `Button`, `Input`, `Select`, `Modal`, `Spinner`

**Step 1-5: 문제집 CRUD**
- `packages/backend/src/routes/workbooks.ts` + `services/workbook.service.ts`
- `packages/frontend/src/pages/admin/WorkbookListPage.tsx`
- `packages/frontend/src/pages/admin/WorkbookFormPage.tsx`
- `packages/frontend/src/api/workbooks.api.ts`

**Step 1-6: 단원 관리**
- `packages/backend/src/routes/units.ts` + `services/unit.service.ts`
- `packages/frontend/src/pages/admin/UnitManagePage.tsx`
- `packages/frontend/src/components/exam/UnitTreeSelect.tsx` (재사용 컴포넌트)
- `packages/frontend/src/api/units.api.ts`

**Step 1-7: 태그 + 지문 관리**
- `packages/backend/src/routes/tags.ts` + `services/tag.service.ts`
- `packages/backend/src/routes/passages.ts` + `services/passage.service.ts`

**Step 1-8: 문제 등록 (개별 + 일괄)**
- `packages/backend/src/services/r2.service.ts` (R2 이미지 업/다운로드)
- `packages/backend/src/routes/questions.ts` + `services/question.service.ts`
- `packages/frontend/src/components/question/ImageUploader.tsx`
- `packages/frontend/src/components/question/PassageSelect.tsx`
- `packages/frontend/src/components/question/QuestionForm.tsx`
- `packages/frontend/src/pages/admin/QuestionFormPage.tsx`
- `packages/frontend/src/pages/admin/QuestionListPage.tsx`
- `packages/frontend/src/pages/admin/QuestionBulkUploadPage.tsx` (CSV 파싱 + 검증)
- `packages/frontend/src/api/questions.api.ts`

**Step 1-9: 파일럿 데이터 입력**
- `packages/backend/src/db/seed.sql`에 수학1 200문항 테스트 데이터 추가
- 일괄 업로드 기능으로 실데이터 투입 검증

---

### Phase 2: 출제 엔진 + 편집기 + 대시보드

**Step 2-1: 출제 엔진 핵심 로직**
- `packages/shared/src/exam-engine.ts` (AutoGenerateInput, ScoreBreakdown 등 공유 타입)
- `packages/backend/src/services/exam-engine/` (전용 폴더 — 의존 순서대로 작성)
  - `types.ts` — QuestionCandidate, GeneratedWorksheetItem 등 내부 타입 (의존 없음)
  - `helpers.ts` — calculateBucketCounts, allocateUnitCounts, pickWithSoftRandom, sortGeneratedItems (types만 의존)
  - `scoring.ts` — scoreCandidate, getMostNeededBucket (types, helpers 의존)
  - `auto-generate.ts` — 메인 출제 함수 9단계 (types, helpers, scoring 의존)
  - `replace.ts` — replaceQuestion 문제 교체 추천 (types, scoring 의존)
  - `index.ts` — 모듈 진입점 (autoGenerateWorksheet, replaceQuestion re-export)
- `packages/backend/src/routes/exam.ts` (auto-generate, replace-question, stats)
- `packages/backend/test/exam-engine.test.ts` (단위 테스트)

**Step 2-2: 자동 출제 UI (모드 A)**
- `packages/frontend/src/pages/ExamAutoPage.tsx`
- `packages/frontend/src/components/exam/DifficultySlider.tsx`
- `packages/frontend/src/components/exam/ExamSummary.tsx`
- `packages/frontend/src/stores/examStore.ts`
- `packages/frontend/src/api/exam.api.ts`
- `packages/frontend/src/hooks/useExam.ts`

**Step 2-3: 수동 선택 UI (모드 B)**
- `packages/frontend/src/pages/ExamManualPage.tsx`
- `packages/frontend/src/components/exam/QuestionCard.tsx`
- `packages/frontend/src/components/exam/QuestionPreviewModal.tsx`
- `packages/frontend/src/components/exam/CartPanel.tsx`
- `packages/frontend/src/hooks/useQuestions.ts`

**Step 2-4: 시험지 편집기 (모드 C 포함)**
- `packages/frontend/src/pages/WorksheetEditorPage.tsx`
- `packages/frontend/src/components/worksheet/WorksheetItemCard.tsx` (DnD — @dnd-kit)
- `packages/frontend/src/components/worksheet/CustomNoteEditor.tsx`
- `packages/frontend/src/components/worksheet/NotePresetButtons.tsx`
- `packages/frontend/src/components/worksheet/ReplaceQuestionPanel.tsx`
- `packages/frontend/src/stores/worksheetStore.ts`

**Step 2-5: 시험지 CRUD + 목록**
- `packages/backend/src/routes/worksheets.ts` + `services/worksheet.service.ts`
- `packages/frontend/src/pages/WorksheetListPage.tsx`
- `packages/frontend/src/api/worksheets.api.ts`

**Step 2-6: 대시보드**
- `packages/frontend/src/pages/DashboardPage.tsx`
  - 빠른 출제 카드 3개, 최근 시험지, 즐겨찾기, 문제집 현황

---

### Phase 3: PDF 생성 + 검색 + 안정화

**Step 3-1: PDF 서비스**
- `packages/pdf-service/src/index.ts` (서버 엔트리)
- `packages/pdf-service/src/routes/pdf.ts` (POST /generate-pdf)
- `packages/pdf-service/src/renderer.ts` (Puppeteer 렌더링)
- `packages/pdf-service/src/templates/worksheet.html` (문제지 레이아웃)
- `packages/pdf-service/src/templates/solution.html` (해설지 레이아웃)
- `packages/pdf-service/src/templates/answer-key.html` (정답표 레이아웃)
- `packages/pdf-service/src/styles/pdf.css` (인쇄 전용 CSS)
- `packages/pdf-service/Dockerfile`
- `packages/frontend/src/components/worksheet/PdfDownloadButton.tsx`

**Step 3-2: 검색 연동 (Typesense)**
- `packages/backend/src/services/search.service.ts` (Typesense 인덱싱 + 검색)
- `packages/backend/src/routes/search.ts`
- 문제 등록/수정 시 자동 인덱스 동기화

**Step 3-3: 벡터 검색 (향후)**
- Cloudflare Vectorize 연동
- 유사문항 검색 + 교체 추천 고도화

**Step 3-4: 관리자 기능 마무리**
- `packages/frontend/src/pages/admin/TeacherManagePage.tsx`
- 시험지 공유, 템플릿 저장 기능

**Step 3-5: 파일럿 + 안정화**
- 수학 과목 파일럿 (선생님 2~3명)
- 피드백 반영 + UI/UX 개선
- 영어/국어 데이터 입력 + 지문 기반 기능 검증
- 성능 최적화 (D1 쿼리, R2 이미지 로딩, PDF 생성 속도)

---

## 스킬 활용 지침

프론트엔드 코드 작성 시 반드시 참고할 스킬:

1. vercel-react-best-practices
   - 모든 React 컴포넌트 작성 시 적용
   - hooks 사용 패턴, 상태 관리, 에러 처리 등

2. vercel-composition-patterns
   - 복잡한 페이지(출제 화면, 편집기)의 컴포넌트 분리 시 적용
   - 재사용 가능한 컴포넌트 설계 원칙

3. web-design-guidelines
   - 페이지 완성 후 반드시 검토
   - 반응형(PC/태블릿), 접근성 체크

적용 시점:
- Phase 2 (프론트엔드 개발 시작) 부터 활용
- Phase 1 (백엔드 API) 에서는 불필요

---

## 보리스 5원칙 (작업 규칙 — 모든 세션에서 반드시 준수)

### 원칙 1: Plan 모드 먼저
- 코드 작성 전에 반드시 계획부터 세울 것
- "이거 만들어줘" 금지. "이걸 어떻게 만들지 계획부터 세워줘" 로 시작
- 계획을 세운 후 내가 확인하고 승인하면 그때 코드 작성

### 원칙 2: Self-Verification (자기 확인)
- 코드 작성 후 반드시 스스로 검증할 것
- "이 코드가 정상 동작하는지 직접 확인해봐"
- API 만들면 → 테스트 요청으로 확인
- UI 만들면 → 렌더링 결과 확인
- 검증 없이 "완료"라고 하지 말 것

### 원칙 3: CLAUDE.md 실수 노트 누적
- 실수가 발생하면 CLAUDE.md의 "주의사항" 섹션에 기록
- 형식: "❌ [실수 내용] → ✅ [올바른 방법]"
- 매 세션 시작 시 이 목록을 먼저 읽을 것
- 같은 실수 반복 금지

### 원칙 4: 최고 모델 사용
- 느리더라도 가장 정확한 모델 사용
- 여러 번 수정하는 것보다 한 번에 정확히 끝내는 것이 목표

### 원칙 5: 세션 전환 시 요약 저장
- 컨텍스트가 70% 이상 차면 "지금까지 진행 상황을 CLAUDE.md에 업데이트해줘"
- 반드시 git commit 후 세션 종료
- 다음 세션은 "CLAUDE.md를 먼저 읽어"로 시작

### 원칙 6: 영역별 폴더 분리
- 각 도메인(인증, 문제관리, 출제엔진, PDF)은 독립 폴더
- 한 세션에서 담당하는 영역 외의 파일은 건드리지 않을 것
- 다른 영역 수정이 필요하면 먼저 알리고 승인받을 것

---

## 진행 상황

### 완료된 작업 (PART 1~10)

**Phase 1: 기반 구축 — 전체 완료**
- Step 1-1: 프로젝트 초기화 (monorepo, pnpm, turbo)
- Step 1-2: DB 스키마 (schema.sql 10개 테이블 + 트리거)
- Step 1-3: 백엔드 앱 뼈대 + 인증 (Hono, JWT, bcryptjs)
- Step 1-4: 프론트엔드 뼈대 + 로그인
- Step 1-5: 문제집 CRUD (routes/workbooks, services/workbook.service)
- Step 1-6: 단원 관리 (routes/units, services/unit.service, 3단계 트리)
- Step 1-7: 태그 + 지문 관리
- Step 1-8: 문제 등록 (개별 + 일괄, R2 이미지)

**Phase 2: 출제 엔진 — 백엔드 완료**
- Step 2-1: 출제 엔진 핵심 로직 (services/exam-engine/ 6개 파일)
  - auto-generate: 9단계 자동 출제 알고리즘
  - replace: 문제 교체 추천 (동일 조건 대체)
  - scoring: 8가지 점수 기준 (unit+40, difficulty+30, type+15, tag+15 등)
- Step 2-5: 시험지 CRUD + PDF 엔드포인트

**Phase 3: PDF 서비스 — 완료**
- Step 3-1: pdf-service (Fastify + Puppeteer, 3종 HTML 템플릿)

**PART 9: E2E 테스트 — 전체 통과**
- 시나리오 1: 관리자 로그인 → 문제집 등록 (3/3 통과)
- 시나리오 2: 단원 + 문제 등록 (3/3 통과)
- 시나리오 3: 자동 출제 → 문제 교체 → 시험지 저장 → PDF 3종 (4/4 통과)

**PART 10: 파일럿 시드 데이터 — 완료**
- 10-A: 수학1 단원 트리 (대3 + 중6 + 소16 = 25개, 2022 개정 교육과정)
- 10-B: 문제집 2개(마더텅/EBS) + 문제 198개 + 태그 5종 125건 연결
  - 난이도 1~5 고르게 분포, objective 166 + subjective 32
  - 태그: 필출 30, 킬러 20, 빈출 35, 신경향 15, 기출변형 25
- 10-C: 선생님 계정 4개 (admin 1 + teacher 3: 수학/국어/영어)
- 10-D: seed-all.sh 스크립트 + db:seed, db:reset npm 스크립트
- 시드 파일 위치: `packages/backend/src/db/seed-*.sql`
- 사용법: `pnpm run db:reset` (DB 삭제 → 스키마 → 시드 전체 적용 + 검증)

**Phase 2 프론트엔드 — 전체 완료 (F-1~F-5)**
- F-1: 단원 관리 (UnitTreeSelect 공통 컴포넌트 + UnitManagePage)
- F-2: 문제 관리 (QuestionListPage + QuestionFormPage + BulkUploadPage + QuestionCard + PreviewModal)
- F-3: 자동 출제 UI (ExamAutoPage + DifficultySlider, 스펙 7.2.1 전체)
- F-4: 수동 선택 UI (ExamManualPage + CartPanel, 좌60% 검색 + 우40% 장바구니)
- F-5: 편집기 보강 (@dnd-kit DnD, 교체 추천, 프리셋 주석 6종, 현황 바)
- API 클라이언트: units/questions/exam/tags 4개 추가

### 미완료 작업

**Phase 3 나머지:**
- Step 3-2: 검색 연동 (Typesense)
- Step 3-3: 벡터 검색 (Vectorize)
- Step 3-4: 관리자 기능 마무리 (TeacherManagePage 등)

**공유 타입 패키지 (@qbank/shared):**
- models.ts, api.ts, constants.ts, exam-engine.ts 아직 미작성 (index.ts만 존재)

---

## 주의사항 (실수 노트)
<!-- 실수 발생 시 여기에 누적 기록 -->

- pdf-service renderer.ts의 `waitUntil`을 `networkidle0`으로 설정하면 로컬 환경에서 타임아웃 발생 → `domcontentloaded`로 변경해야 함 (외부 리소스 없는 HTML에서는 networkidle0 불필요)
- exam-engine 모듈(services/exam-engine/)과 routes/exam.ts는 Phase 2에서 별도 구현 필요 — Phase 1 완료만으로는 자동 출제 API 사용 불가
- index.ts에 새 라우트 추가 시 import + app.route() 등록 둘 다 필요 (하나만 하면 404)
- replace-question API는 `replacements` 필드를 반환함 (`candidates` 아님) → 프론트엔드 타입 작성 시 반드시 백엔드 실제 응답 확인 후 작성할 것
