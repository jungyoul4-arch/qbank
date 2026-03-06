-- ============================================================
-- 정율사관학원 문제은행 엔진 — Cloudflare D1 스키마
-- ============================================================

-- D1은 WAL 모드 기본 + foreign_keys는 D1에서 자동 활성화
-- PRAGMA 제거 (D1 로컬 환경에서 SQLITE_AUTH 오류 발생)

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
