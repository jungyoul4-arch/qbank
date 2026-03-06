# 정율사관학원 통합형 문제은행 엔진 구축 계획서

## v4.2 Final — Claude Code 개발 명세 통합본

> **3개 문서 통합:** v3.0 기능 명세 + v4.1 기술 명세 + 자동 출제 알고리즘 설계
> 
> **작성일:** 2026년 3월
> 
> **핵심 목표:** 선생님이 과목 + 단원 + 난이도 + 문제 수를 설정하면 **5분 이내** 시험지(문제지+해설지+정답표) 자동 생성

---

## 1. 프로젝트 개요

### 1.1 배경

정율사관학원은 부천 소재 20년 전통의 대입 전문 학원으로, 국어/영어/수학/사회/과학 5개 과목을 운영하며 약 400~500명의 학생을 관리하고 있습니다.

현재 선생님들은 매 수업 종료 후 3종의 시험지를 수작업으로 제작하고 있으며, 1종당 30분~1시간이 소요됩니다.

| 구분 | 명칭 | 내용 | 제작 난이도 |
|------|------|------|-------------|
| Test 1 | 수업 확인 테스트 | 해당 수업에서 지도한 내용에 대한 확인 시험 | 중 |
| Test 2 | 과제 선별 테스트 | 과제에서 핵심 문제를 선별하여 구성한 시험 | 상 |
| 과제물 | 당일 과제 | 그날 수업 내용에 대한 연습 과제 | 중 |

### 1.2 핵심 요구사항 (Non-negotiable)

이 시스템이 **반드시** 해결해야 할 것:

1. 선생님이 학년 + 과목 + 단원 + 난이도 + 문제 수를 설정하면 자동으로 시험지가 생성됨
2. 유형별(객관식/주관식), 국어의 경우 작품별로도 필터링 및 출제가 가능함
3. 문제 위에 커스텀 텍스트 주석 삽입 가능 (예: "지후쌤 pick", "상일고 특예상문제", "★필출")
4. 여러 문제집에서 문제를 교차 선택하여 하나의 시험지로 구성 가능
5. 완성된 시험지(문제+해설+정답 포함)가 DB에 저장되어 재활용 가능
6. 난이도 비율(쉬움/보통/어려움)의 자유 커스텀 조절
7. 단원별 문항 수 개별 지정 기능
8. PDF 출력 시 문제지 + 해설지 + 정답표 3종 동시 생성

### 1.3 필수 제약사항

- 사용자는 오직 **선생님**만 해당. 학생/학부모 기능은 일체 불필요
- PDF/이미지 → 텍스트 변환 기술은 이미 보유 (개발 범위 외)
- **AI 문제 생성 기능은 포함하지 않음** — 문제은행 + 출제엔진만 구현

### 1.4 사용자 프로필

| 항목 | 내용 |
|------|------|
| 사용자 | 학원 소속 선생님 (국어/영어/수학/사회/과학 담당) |
| 역할 구분 | 일반 선생님 (출제/조회) / 관리자 (문제 등록/관리/선생님 계정 관리) |
| 사용 환경 | 학원 내 PC (주), 태블릿/스마트폰 (보조) → **반응형 웹 필수** |
| 사용 빈도 | 매일 수업 후 3종 시험지 제작 |
| 기술 숙련도 | 일반적 수준 → **직관적이고 단순한 UI 필수**, 학습 없이 사용 가능해야 함 |

---

## 2. 기술 스택

| 레이어 | 기술 |
|--------|------|
| Frontend | React + TypeScript + Vite + Tailwind |
| Backend | Hono (Cloudflare Workers) |
| Database | Cloudflare D1 (SQLite) |
| File Storage | Cloudflare R2 |
| Search Engine | Typesense 또는 Meilisearch |
| Vector Search | Cloudflare Vectorize (또는 pgvector) |
| PDF Service | Node 서버 + Puppeteer (HTML → PDF) |

---

## 3. 시스템 아키텍처

### 3.1 5-Layer 구조

```
┌─────────────────────────────────────────────────┐
│  Layer 1: 운영 데이터 저장소 (Cloudflare D1)     │
│  → 문제, 문제집, 단원, 지문, 문항그룹, 시험지,   │
│    선생님, 태그                                   │
├─────────────────────────────────────────────────┤
│  Layer 2: 파일 저장소 (Cloudflare R2)            │
│  → 문제 이미지, 해설 이미지, 지문 이미지, PDF     │
├─────────────────────────────────────────────────┤
│  Layer 3: 검색 엔진 (Typesense / Meilisearch)   │
│  → 문제 텍스트 검색, 필터 검색, 키워드 검색       │
├─────────────────────────────────────────────────┤
│  Layer 4: 벡터 검색 (Cloudflare Vectorize)       │
│  → 유사문항 검색, 문제 교체 추천                  │
├─────────────────────────────────────────────────┤
│  Layer 5: PDF 생성 서버 (Puppeteer)              │
│  → HTML → PDF 렌더링 (지문, 이미지, 페이지 분할)  │
└─────────────────────────────────────────────────┘
```

### 3.2 3-Layer 기능 구조

| 레이어 | 구성 요소 | 역할 |
|--------|-----------|------|
| ① 문제 저장소 (Question Store) | 문제집/문제/지문/단원/태그 DB, 이미지 저장소 | 원본 문제 데이터 관리, 문제집별 분류 및 태깅 |
| ② 출제 엔진 (Exam Engine) | 필터링 API, 자동 조합 알고리즘, 중복 방지 로직 | 조건 기반 자동 출제, 수동 선택 + 장바구니, 교차 문제집 출제 |
| ③ 시험지 편집기 (Worksheet Editor) | 문제 순서 편집(DnD), 커스텀 주석, PDF 생성 | 3종 시험지 제작, 완성본 DB 저장 및 재활용 |

### 3.3 ER Diagram

```
teachers ─┬─ worksheets (1:N) ─── worksheet_items (1:N) ─── questions (N:1)
           └─ workbooks (1:N)

workbooks ─── questions (1:N)

questions ─── passages (N:1)           [국어/영어 지문]
questions ─── units (N:1)              [단원 계층]
questions ─── question_groups (N:1)    [공통 지문 문제 묶음]
questions ─── question_tags (1:N) ─── tags (N:1)

units ─── units (self-referencing)     [대단원>중단원>소단원]
```

---

## 4. 데이터베이스 스키마

### 4.1 teachers (선생님)

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 선생님 고유 ID |
| name | TEXT | NOT NULL | 이름 (예: '김지후') |
| subject | TEXT | NOT NULL | 주 담당 과목 (국어/영어/수학/사회/과학) |
| login_id | TEXT | NOT NULL UNIQUE | 로그인 ID |
| password_hash | TEXT | NOT NULL | 암호화된 비밀번호 |
| role | TEXT | DEFAULT 'teacher' | 'teacher' 또는 'admin' |
| is_active | INTEGER | DEFAULT 1 | 1=활성, 0=비활성 |
| created_at | TEXT | DEFAULT CURRENT_TIMESTAMP | 계정 생성일시 |

### 4.2 workbooks (문제집)

선생님들은 '마더텅 수능기출 수학1', 'EBS 수능특강 영어' 같은 문제집 단위로 문제를 업로드합니다. 출제 시에는 여러 문제집에서 문제를 교차 선택할 수 있습니다.

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 문제집 고유 ID |
| title | TEXT | NOT NULL | 문제집명 (예: '마더텅 수능기출 수학1') |
| subject | TEXT | NOT NULL | 과목 (국어/영어/수학/사회/과학) |
| sub_subject | TEXT | NULL | 세부과목 (수학1/영어1/한국지리 등) |
| publisher | TEXT | NULL | 출판사 |
| year | INTEGER | NULL | 출판연도 |
| grade | INTEGER | NULL | 대상학년 (1/2/3) |
| semester | INTEGER | DEFAULT 0 | 학기 (1/2/0=공통) |
| curriculum | TEXT | DEFAULT '2022' | 교육과정 (2015/2022) |
| total_questions | INTEGER | DEFAULT 0 | 문항 수 캐시 (트리거 갱신) |
| created_by | INTEGER | FK → teachers.id | 등록한 선생님 |
| created_at | TEXT | DEFAULT CURRENT_TIMESTAMP | 등록일시 |

### 4.3 units (단원 — 자기참조 3단계 계층)

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 단원 고유 ID |
| parent_id | INTEGER | FK → units.id, NULL | 상위 단원 (NULL = 대단원) |
| subject | TEXT | NOT NULL | 과목 |
| sub_subject | TEXT | NULL | 세부과목 |
| level | INTEGER | CHECK(level IN (1,2,3)) | 1=대단원, 2=중단원, 3=소단원 |
| name | TEXT | NOT NULL | 단원명 |
| sort_order | INTEGER | DEFAULT 0 | 같은 레벨 내 정렬 순서 |

예시 데이터 (수학1):
```
id=1, parent=NULL, level=1, name='다항식'              ← 대단원
  id=2, parent=1, level=2, name='다항식의 연산'         ← 중단원
    id=3, parent=2, level=3, name='다항식의 덧셈과 뺄셈' ← 소단원
    id=4, parent=2, level=3, name='다항식의 곱셈'        ← 소단원
  id=5, parent=1, level=2, name='항등식과 나머지정리'    ← 중단원
```

### 4.4 passages (지문 — 국어/영어 전용)

국어와 영어는 하나의 지문에 여러 문제가 연결되는 구조입니다 (1:N).

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 지문 고유 ID |
| workbook_id | INTEGER | FK → workbooks.id | 소속 문제집 |
| title | TEXT | NULL | 지문 제목 (작품명/주제/출처) |
| author | TEXT | NULL | 작가명 (국어 문학 작품용) |
| content_text | TEXT | NULL | 지문 텍스트 (전문검색용) |
| content_image_key | TEXT | NULL | 지문 이미지 키 (스캔본) |
| passage_type | TEXT | NULL | 유형: 현대시/고전시가/현대소설/고전소설/독해/영어독해 등 |

**국어 작품별 필터링:** title(작품명), author(작가명), passage_type(장르)를 조합하여 '김소월의 진달래꽃 관련 문제만 출제' 같은 작품별 필터링을 구현합니다.

### 4.5 question_groups (문항 그룹 — 공통 지문 문제 묶음)

하나의 지문에 여러 문제가 붙는 경우를 처리하기 위한 구조입니다.

```
지문
 ├ 문제1
 ├ 문제2
 ├ 문제3
 └ 문제4
```

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 그룹 고유 ID |
| passage_id | INTEGER | FK → passages.id, NULL | 연결 지문 |
| label | TEXT | NULL | 그룹 라벨 (예: '[1~4] 다음 글을 읽고 물음에 답하시오') |
| sort_hint | INTEGER | DEFAULT 0 | 그룹 내 정렬 힌트 |

### 4.6 questions (문제 — 핵심 테이블)

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 문제 고유 ID |
| workbook_id | INTEGER | FK → workbooks.id, NOT NULL | 소속 문제집 |
| passage_id | INTEGER | FK → passages.id, NULL | 연결 지문 (국어/영어용) |
| question_group_id | INTEGER | FK → question_groups.id, NULL | 소속 문항 그룹 |
| unit_id | INTEGER | FK → units.id, NOT NULL | 소속 단원 (소단원 레벨 권장) |
| question_number | TEXT | NULL | 원본 문제집 내 번호 (p.42 #3) |
| question_type | TEXT | DEFAULT 'objective' | objective/subjective/essay/blank |
| difficulty_teacher | INTEGER | CHECK(1~5) | 선생님 판단 난이도 (1=매우쉬움 ~ 5=매우어려움) |
| difficulty_ai | INTEGER | NULL | AI 분석 난이도 (향후 확장) |
| difficulty_usage | REAL | NULL | 사용 데이터 기반 난이도 (향후 확장) |
| content_text | TEXT | NULL | 문제 텍스트 (전문검색용) |
| content_image_key | TEXT | NULL | 문제 이미지 키 |
| answer | TEXT | NULL | 정답 (객관식:'3', 주관식:텍스트) |
| answer_image_key | TEXT | NULL | 정답 이미지 키 (풀이과정 등) |
| solution_text | TEXT | NULL | 해설 텍스트 |
| solution_image_key | TEXT | NULL | 해설 이미지 키 |
| similarity_hash | TEXT | NULL | 유사문항 중복 방지용 해시 |
| is_active | INTEGER | DEFAULT 1 | 1=활성 0=비활성 |
| created_at | TEXT | DEFAULT CURRENT_TIMESTAMP | 등록일시 |

> **필수:** 모든 문제는 answer(정답)와 solution(해설) 중 최소 하나를 포함해야 합니다. PDF 출력 시 '문제지', '해설지', '정답표' 3종이 동시 생성되므로 정답/해설 없이는 출력 불가합니다.

### 4.7 tags + question_tags (태그 — M:N)

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| tags.id | INTEGER | PRIMARY KEY | 태그 ID |
| tags.name | TEXT | NOT NULL UNIQUE | 태그명 (필출/킬러/빈출/신경향 등) |
| tags.category | TEXT | NULL | 태그 분류 (특성/학교/유형 등) |
| question_tags.question_id | INTEGER | FK → questions.id | 문제 ID |
| question_tags.tag_id | INTEGER | FK → tags.id | 태그 ID |

### 4.8 worksheets (시험지)

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 시험지 ID |
| title | TEXT | NOT NULL | 시험지 제목 |
| worksheet_type | TEXT | CHECK(IN ('test1','test2','homework')) | 시험지 유형 |
| subject | TEXT | NOT NULL | 과목 |
| sub_subject | TEXT | NULL | 세부과목 |
| grade | INTEGER | NULL | 대상학년 |
| unit_scope | TEXT | NULL | 출제범위 텍스트 |
| teacher_id | INTEGER | FK → teachers.id | 제작 선생님 |
| total_points | INTEGER | DEFAULT 0 | 총 배점 |
| is_template | INTEGER | DEFAULT 0 | 1=재활용 템플릿 |
| is_shared | INTEGER | DEFAULT 0 | 1=공유됨 |
| pdf_key | TEXT | NULL | 문제지 PDF 키 |
| solution_pdf_key | TEXT | NULL | 해설지 PDF 키 |
| created_at | TEXT | DEFAULT CURRENT_TIMESTAMP | 생성일시 |
| updated_at | TEXT | DEFAULT CURRENT_TIMESTAMP | 수정일시 |

### 4.9 worksheet_items (시험지-문제 연결 + 커스텀 주석)

**이 테이블이 본 프로젝트의 핵심 차별점입니다.** 각 문제의 순서, 배점과 함께 선생님이 삽입하는 커스텀 메모(주석)를 저장합니다.

| 필드명 | 타입 | 제약조건 | 설명 |
|--------|------|----------|------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT | 항목 ID |
| worksheet_id | INTEGER | FK → worksheets.id, NOT NULL | 소속 시험지 |
| question_id | INTEGER | FK → questions.id, NOT NULL | 연결된 문제 |
| sort_order | INTEGER | NOT NULL | 문제 순서 (1, 2, 3...) |
| points | INTEGER | DEFAULT 0 | 배점 (0=미표시) |
| custom_note_above | TEXT | NULL | 문제 위 커스텀 텍스트 |
| custom_note_below | TEXT | NULL | 문제 아래 커스텀 텍스트 |
| is_modified | INTEGER | DEFAULT 0 | 원본 수정 여부 플래그 |
| modified_content | TEXT | NULL | 수정된 문제 내용 |

커스텀 주석 사용 예시:
- `★ 학교에서 반드시 나온다고 찍어준 문제`
- `⚠️ 학생들이 실수를 많이 하는 유형 — 조심!`
- `지후쌤 pick` — 특정 선생님이 선별한 문제 표시
- `상일고 특예상문제` — 특정 학교 시험 대비 표시
- `힌트: 공식 a² + b² = c²를 활용하세요` — 하단 힌트
- PDF 출력 시 문제 바로 위/아래에 강조 박스 형태로 인쇄됨

---

## 5. 태깅 체계 (5축 분류)

2022 개정 교육과정 기준의 5축 태깅 체계입니다.

| 축 | 구분 | 상세 | DB 구현 |
|----|------|------|---------|
| 1. 과목/세부과목 | 국어: 화법작문/언어매체/독서/문학, 영어: 영어1/영어2/독해/작문, 수학: 수학1/수학2/미적분/확통/기하, 사회: 9개 선택과목, 과학: 8개 선택과목 | workbooks.subject, sub_subject | 과목→세부과목 드롭다운 연동 |
| 2. 단원 (3단계) | 대단원 > 중단원 > 소단원, 자기참조 계층 구조 | units (parent_id) | 트리 체크박스 UI |
| 3. 난이도 (5단계) | 1=매우쉬움 ~ 5=매우어려움 | questions.difficulty_teacher | 슬라이더로 비율 조절 |
| 4. 문제유형 | 객관식/주관식/서술형/빈칸 | questions.question_type | 체크박스 필터 |
| 5. 출처/태그 | 문제집 + 자유 태그 | workbooks + tags/question_tags | 다중 선택 필터 |

> **국어 과목 특수 필터:** 5축 외에 추가로 '작품별' 필터링 필요. passages 테이블의 title(작품명), author(작가명), passage_type(장르) 활용. 예: '김소월의 진달래꽃', '윤동주 전체', '현대소설 지문'

---

## 6. 검색 시스템 (3단계)

### 6.1 1단계: 구조화 필터 검색
- 과목, 단원, 난이도, 유형, 태그, 문제집

### 6.2 2단계: 키워드 검색
- 문제 텍스트(content_text), 해설(solution_text), 지문(content_text in passages)
- Typesense 또는 Meilisearch로 전문검색 구현

### 6.3 3단계: 유사문항 검색 (벡터)
- Cloudflare Vectorize로 embedding 기반 검색
- "이 문제와 비슷한 문제" 추천
- 문제 교체 시 활용

---

## 7. 핵심 기능 상세 명세

### 7.1 문제 등록 모듈

#### 7.1.1 문제집 등록 화면

| 입력 필드 | UI 컴포넌트 | 필수 | 예시 |
|-----------|-------------|------|------|
| 문제집명 | 텍스트 입력 | 필수 | 마더텅 수능기출 수학1 |
| 과목 | 드롭다운 (5개) | 필수 | 수학 |
| 세부과목 | 드롭다운 (과목 연동) | 선택 | 수학1 |
| 출판사 | 텍스트 입력 | 선택 | 마더텅 |
| 출판연도 | 숫자 입력 | 선택 | 2025 |
| 학년 | 드롭다운 (1/2/3) | 선택 | 2 |
| 학기 | 드롭다운 (1학기/2학기/공통) | 선택 | 1학기 |

#### 7.1.2 문제 개별 등록 화면

| 입력 필드 | UI 컴포넌트 | 필수 | 설명 |
|-----------|-------------|------|------|
| 문제 이미지 | 파일 업로드 (드래그앤드롭) | 필수 | 문제 본문 이미지 (PNG/JPG) |
| 문제 텍스트 | 텍스트 에리어 | 선택 | 검색용 텍스트 (OCR 결과) |
| 단원 | 3단계 드롭다운 (대→중→소) | 필수 | 상위 선택 시 하위 자동 필터링 |
| 난이도 | 1~5 슬라이더 | 필수 | 시각적으로 ★ 개수로 표시 |
| 문제 유형 | 라디오 버튼 | 필수 | 객관식/주관식/서술형 |
| 정답 | 텍스트 입력 | 강력 권장 | 객관식: 번호, 주관식: 텍스트 |
| 해설 이미지 | 파일 업로드 | 강력 권장 | 해설 이미지 (PNG/JPG) |
| 해설 텍스트 | 텍스트 에리어 | 선택 | 해설 텍스트 버전 |
| 지문 연결 | 드롭다운 또는 '새 지문 추가' | 국어/영어 필수 | 지문이 있는 문제의 경우 |
| 태그 | 태그 칩 선택 + 자유 입력 | 선택 | 필출, 킬러, 빈출 등 |
| 문제번호 | 텍스트 | 선택 | 원본 문제집 내 위치 (p.42 #3) |

#### 7.1.3 문제 일괄 등록 (Bulk Upload)

CSV 메타데이터 + 이미지 파일을 함께 업로드합니다.

**CSV 파일 형식:**
```
workbook_id, question_number, unit_path, difficulty, question_type, answer, tags
1, p.12 #1, 다항식>다항식의연산>덧셈과뺄셈, 3, objective, 3, 빈출
1, p.12 #2, 다항식>다항식의연산>곱셈, 4, objective, 2, 킬러;필출
```

**이미지 파일명 규칙:**
```
문제 이미지: {workbook_id}_q{번호}.png → 예: 1_q001.png
해설 이미지: {workbook_id}_s{번호}.png → 예: 1_s001.png
지문 이미지: {workbook_id}_p{번호}.png → 예: 1_p001.png
```

- 업로드 전 자동 검증: 필수 필드 확인, 단원 경로 존재 여부, 이미지 파일 매칭 확인
- 검증 실패 시 오류 행 번호와 사유를 표시하여 수정 가이드 제공

### 7.2 출제 엔진 (가장 중요한 핵심 모듈)

#### 7.2.1 모드 A: 자동 출제 (Auto Mode)

선생님이 조건만 설정하면 엔진이 자동으로 문제를 추출합니다.

| 설정 항목 | UI 컴포넌트 | 상세 동작 | 기본값 |
|-----------|-------------|-----------|--------|
| 시험지 유형 | 3개 큰 카드형 버튼 | Test1(수업확인) / Test2(과제선별) / 과제물 | 없음 (필수) |
| 과목 | 드롭다운 | 국어/영어/수학/사회/과학 | 선생님 담당과목 |
| 세부과목 | 드롭다운 (과목 연동) | 수학→수학1/수학2/미적분 등 | 없음 |
| 학년 | 드롭다운 | 고1/고2/고3 | 없음 |
| 단원 범위 | 트리 체크박스 (대>중>소 계층) | 다중 선택 가능. 대단원 체크 시 하위 전체 선택. **★단원별 문항 수 개별 설정 가능** | 전체 선택 |
| 총 문제 수 | 숫자 입력 (스텝퍼) | 1~100문제 | Test1=20, Test2=15, 과제물=30 |
| 난이도 비율 | 슬라이더 3개 (합계 100%) | 쉬움(1~2) / 보통(3) / 어려움(4~5). **★비율 자유 커스텀 가능** | 20/50/30 |
| 문제 유형 | 체크박스 (다중) | 객관식 / 주관식 / 서술형 / 전체 | 전체 |
| 출처 필터 | 문제집 다중 선택 | 특정 문제집에서만 출제 또는 제외 | 전체 문제집 |
| 중복 방지 | 토글 + 일수 입력 | 최근 N일 내 출제 문제 제외 | OFF |

#### 7.2.2 모드 B: 수동 선택 (Manual Mode)

선생님이 문제를 직접 검색하고 하나씩 선택하여 시험지를 구성합니다.

**화면 레이아웃:** 좌측(60%) = 문제 검색 + 카드 그리드 / 우측(40%) = 장바구니(출제 목록)

**좌측 — 검색 필터:**
- 과목/세부과목 드롭다운
- 단원 트리 선택 (체크박스)
- 난이도 필터 (1~5 체크박스)
- 문제 유형 필터 (객관식/주관식/서술형)
- 출처(문제집) 필터 (다중 선택)
- 태그 필터 (필출/킬러 등 태그 칩 선택)
- 키워드 텍스트 검색 (content_text 전문검색)
- 국어 전용: 작품명/작가명 검색

**좌측 — 문제 카드 그리드:**
- 카드 형태로 문제 이미지 썸네일 표시
- 카드 하단: 난이도(★), 유형, 단원명, 출처(문제집명) 메타정보
- 카드 클릭 → 문제 이미지 확대 모달 (해설 함께 보기 탭)
- '장바구니에 추가' 버튼 → 우측 출제 목록에 담김
- 국어/영어: 같은 지문 문제를 그룹으로 묶어서 표시

**우측 — 장바구니:**
- 선택한 문제 목록 (순서대로)
- 드래그앤드롭으로 순서 변경
- 개별 문제 제거 버튼
- 현재 선택 현황: 총 문제 수, 난이도 분포, 단원 분포 요약
- 여러 문제집에서 교차 선택 가능

#### 7.2.3 모드 C: 하이브리드 (Auto + Manual)

자동 출제로 초안을 생성한 후, 수동으로 문제를 교체/추가/삭제하여 최종 완성합니다. **실제 사용 시 가장 많이 활용될 모드입니다.**

1. 모드 A(자동 출제)로 시험지 초안 생성
2. 결과를 편집기 화면에서 확인
3. 마음에 들지 않는 문제는 '교체' → 동일 조건의 다른 문제 추천
4. 추가하고 싶은 문제는 모드 B(수동 검색)로 직접 찾아서 추가
5. 최종 확인 후 '제작하기'

### 7.3 시험지 편집기 + 커스텀 주석

| 기능 | UI 구현 | 상세 설명 |
|------|---------|-----------|
| 문제 순서 변경 | 드래그앤드롭 | 문제 카드를 드래그하여 순서 변경. 번호 자동 재부여 |
| 문제 교체 | 카드 내 '교체' 버튼 | 동일 단원/난이도의 대체 문제 3~5개 추천. 선택 시 즉시 교체 |
| 문제 삭제 | 카드 내 'X' 버튼 | 출제 목록에서 제거 (원본 DB 영향 없음) |
| 문제 추가 | 하단 '+ 문제 추가' 버튼 | 모드 B(수동 검색) 패널이 슬라이드로 열림 |
| 배점 설정 | 카드 내 숫자 입력 | 문제별 배점 (선택사항, 0=미표시) |
| 커스텀 주석 (위) | 카드 상단 '+ 메모 추가' | 프리셋 버튼 + 자유 입력. 최대 200자 |
| 커스텀 주석 (아래) | 카드 하단 '+ 힌트 추가' | 문제 아래 힌트/참고사항 |
| 텍스트 수정 | 카드 내 '수정' 버튼 | 원본 유지하면서 수정본 별도 저장 |

**커스텀 주석 프리셋:**

| 프리셋 | 표시 텍스트 | 용도 |
|--------|-------------|------|
| ★ 필출 | ★ 필출 문제 | 학교 시험에 반드시 나올 것으로 예상 |
| ⚠️ 주의 | ⚠️ 실수 주의 유형 | 학생들이 자주 틀리는 유형 |
| 🔥 킬러 | 🔥 킬러 문제 | 고난이도 변별력 문제 |
| 📝 서술형 | 📝 서술형 변환 가능 | 학교 시험 서술형 출제 가능성 |
| 🏫 학교예상 | [학교명] 예상문제 | 특정 학교 시험 대비 (학교명 직접 입력) |
| 👨‍🏫 쌤 Pick | [선생님명] Pick | 선생님 추천 (이름 자동 삽입) |

### 7.4 PDF 생성 (문제지 + 해설지 + 정답표)

'제작하기' 버튼 클릭 시 아래 **3개 PDF가 반드시 동시에 생성**되어야 합니다.

**기술:** HTML → Puppeteer → PDF (Node 서버)

#### 7.4.1 문제지 PDF 레이아웃

| 영역 | 내용 | 상세 |
|------|------|------|
| 헤더 | 학원명 + 시험지 정보 | 정율사관학원 | 수학1 | 다항식 | 2026.03.04 | 김지후 선생님 |
| 유형 표시 | 유형 뱃지 | Test1 / Test2 / 과제물 표시 |
| 커스텀 주석 | 문제 위 강조 박스 | 배경색 박스에 주석 텍스트. 예: [★ 필출] [상일고 특예상문제] |
| 문제 본문 | 이미지 또는 텍스트 | 문제 번호 자동 부여 (1, 2, 3...) |
| 지문 그룹 | 지문 → 문제들 | 국어/영어: 지문 먼저, 관련 문제 연속 |
| 용지 옵션 | A4/B4 선택 | 출력 전 설정 |

#### 7.4.2 해설지 PDF
- 문제 번호별 해설 이미지/텍스트 나열
- 해설 미등록 문제: '해설이 등록되지 않았습니다' 표시
- 정답도 함께 표시: '정답: ③'

#### 7.4.3 정답표 PDF
- 한 페이지에 번호별 정답만 나열 (예: 1.③ 2.④ 3.① 4.x=3 ...)

### 7.5 시험지 DB 저장 및 재활용

| 기능 | 동작 | 용도 |
|------|------|------|
| 자동 저장 | '제작하기' 시 DB 자동 저장 | 모든 시험지가 이력으로 남음 |
| 내 시험지 목록 | 날짜/과목/유형별 조회 | 과거 시험지 빠른 찾기 |
| 복제 후 수정 | 기존 시험지 복제 → 일부 교체 | 유사 시험지 빠르게 제작 |
| 템플릿 저장 | 자주 쓰는 구성을 틀로 저장 | 반복 작업 최소화 |
| 시험지 공유 | 같은 과목 선생님에게 공유 | 동료 선생님과 협업 |

### 7.6 선생님 대시보드 (메인 화면)

| 영역 | 내용 | 위치 |
|------|------|------|
| 빠른 출제 버튼 | Test1 / Test2 / 과제물 3개 큰 카드형 버튼 | 상단 중앙 (가장 눈에 띄는 위치) |
| 최근 시험지 | 최근 제작한 시험지 목록. 클릭 시 재출제/수정/PDF다운로드 | 중앙 |
| 즐겨찾기 문제 | 북마크한 문제 썸네일 | 우측 또는 하단 |
| 문제집 현황 | 등록된 문제집별 문항 수 | 하단 |

---

## 8. 자동 출제 알고리즘 (코드 수준 설계)

### 8.1 핵심 원칙

자동 출제 = **"조건 충족" + "품질 점수 최대화"**

**반드시 만족해야 할 것:**
- 과목 조건 일치, 단원 조건 일치, 문제 유형 일치
- 총 문제 수 충족, 난이도 비율 최대한 근접, 최근 출제 문제 제외

**가능하면 만족해야 할 것:**
- 같은 지문/문항그룹은 묶어서 유지
- 특정 문제집 편중 방지, 너무 비슷한 문제끼리 중복 방지
- 태그 조건 반영, 국어/영어는 passage 흐름 유지
- 문제지 전체 난이도 분포가 자연스럽게 보이도록 정렬

### 8.2 입력 / 출력 타입 정의

```typescript
type DifficultyBucket = "easy" | "normal" | "hard";

// ── 입력 ──
interface AutoGenerateInput {
  worksheetType: "test1" | "test2" | "homework";
  subject: string;
  subSubject?: string | null;
  grade?: number | null;
  unitIds: number[];
  unitCounts?: Record<number, number>;  // 특정 단원별 문항 수 지정
  totalCount: number;
  difficultyRatio: { easy: number; normal: number; hard: number };  // 합계 100
  questionTypes?: Array<"objective" | "subjective" | "essay" | "blank">;
  workbookIds?: number[];
  excludeWorkbookIds?: number[];
  tagIds?: number[];
  excludeRecentDays?: number;
  teacherId: number;
  passageMode?: "keep-group" | "prefer-group" | "ignore-group";
  passageTitleKeyword?: string;   // 국어 전용
  authorKeyword?: string;         // 국어 전용
  lockedQuestionIds?: number[];   // 하이브리드 모드에서 기존 유지
}

// ── 후보 문제 ──
interface QuestionCandidate {
  id: number;
  workbookId: number;
  workbookTitle: string;
  subject: string;
  subSubject?: string | null;
  grade?: number | null;
  unitId: number;
  unitPath: string;
  questionGroupId?: number | null;
  passageId?: number | null;
  questionType: "objective" | "subjective" | "essay" | "blank";
  difficultyTeacher: number;       // 1~5
  difficultyAi?: number | null;
  difficultyUsage?: number | null;
  tagIds: number[];
  contentText?: string | null;
  solutionText?: string | null;
  recentlyUsedCount: number;       // 최근 N일 출제 횟수
  lastUsedAt?: string | null;
  similarityHash?: string | null;
}

// ── 출력 ──
interface GeneratedWorksheetItem {
  questionId: number;
  sortOrder: number;
  questionGroupId?: number | null;
  passageId?: number | null;
  assignedBucket: DifficultyBucket;
  assignedUnitId: number;
  scoreBreakdown: ScoreBreakdown;
}

interface AutoGenerateResult {
  items: GeneratedWorksheetItem[];
  summary: {
    requestedTotalCount: number;
    actualTotalCount: number;
    difficultyDistribution: Record<DifficultyBucket, number>;
    unitDistribution: Record<number, number>;
    workbookDistribution: Record<number, number>;
    warnings: string[];
  };
}
```

### 8.3 알고리즘 전체 흐름 (9단계)

#### STEP 1. 입력 검증
- totalCount > 0
- difficultyRatio 합계 = 100
- unitIds 비어있지 않은지
- questionTypes 비어있으면 전체 허용
- lockedQuestionIds가 있으면 totalCount보다 작거나 같은지

#### STEP 2. 기본 후보군 조회
필수 조건: is_active=1, subject 일치, sub_subject 일치(있으면), grade 조건 일치(있으면), unit_id in selected unitIds, question_type in selected types, workbook 필터, tag 필터, 국어/영어 passage 조건.

제외 조건: 최근 N일 출제 문제 제외, lockedQuestionIds 제외, 비활성 문제 제외.

#### STEP 3. 난이도 버킷 계산

```typescript
function mapDifficultyBucket(level: number): DifficultyBucket {
  if (level <= 2) return "easy";
  if (level === 3) return "normal";
  return "hard";
}

function calculateBucketCounts(
  total: number,
  ratio: { easy: number; normal: number; hard: number }
) {
  const easy = Math.floor(total * ratio.easy / 100);
  const normal = Math.floor(total * ratio.normal / 100);
  const hard = total - easy - normal;  // 마지막 버킷에서 반올림 보정
  return { easy, normal, hard };
}
```

#### STEP 4. 단원별 목표 문항 수 계산

```typescript
function allocateUnitCounts(
  totalCount: number,
  unitIds: number[],
  unitCounts?: Record<number, number>
): Record<number, number> {
  const result: Record<number, number> = {};
  const fixed = unitCounts ?? {};
  let fixedSum = 0;

  for (const unitId of unitIds) {
    if (fixed[unitId]) {
      result[unitId] = fixed[unitId];
      fixedSum += fixed[unitId];
    }
  }

  const remainingUnits = unitIds.filter((id) => !result[id]);
  const remainingCount = totalCount - fixedSum;

  if (remainingCount < 0) {
    throw new Error("단원별 지정 문항 수 합계가 전체 문제 수를 초과했습니다.");
  }
  if (remainingUnits.length === 0) return result;

  const base = Math.floor(remainingCount / remainingUnits.length);
  let rest = remainingCount % remainingUnits.length;

  for (const unitId of remainingUnits) {
    result[unitId] = base + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
  }
  return result;
}
```

#### STEP 5. 후보 문제 점수화 (핵심)

```typescript
interface ScoreBreakdown {
  unitScore: number;
  difficultyScore: number;
  typeScore: number;
  tagScore: number;
  recencyPenalty: number;
  workbookDiversityPenalty: number;
  similarityPenalty: number;
  groupBonus: number;
  totalScore: number;
}
```

**점수 기준:**

| 항목 | 조건 | 점수 |
|------|------|------|
| 단원 일치 | 정확한 단원 일치 | +40 |
| 난이도 일치 | 출제 버킷 목표와 일치 | +30 (인접 버킷: +10) |
| 문제 유형 일치 | 요청 유형과 일치 | +15 |
| 태그 일치 | 요청 태그 포함 시 태그당 +5 | 최대 +15 |
| 최근 출제 패널티 | 최근 30일 1회: -5, 2회 이상: -10 | 0 ~ -10 |
| 문제집 편중 패널티 | 특정 문제집이 전체의 50% 초과 | -8 |
| 유사문항 중복 패널티 | 이미 선택된 문제와 same hash | -1000 (사실상 제외) |
| 그룹 보너스 | question_group 묶음 유지에 도움 | +15 |

```typescript
function scoreCandidate(params: {
  candidate: QuestionCandidate;
  targetBucket: DifficultyBucket;
  requestedTagIds: number[];
  selectedWorkbookCounts: Record<number, number>;
  selectedSimilarityHashes: Set<string>;
  selectedGroupIds: Set<number>;
}): ScoreBreakdown {
  const { candidate, targetBucket, requestedTagIds,
    selectedWorkbookCounts, selectedSimilarityHashes, selectedGroupIds } = params;

  let unitScore = 40;  // 이미 필터 통과한 상태라 기본 부여

  const actualDifficulty = candidate.difficultyUsage
    ? Math.round(candidate.difficultyUsage)
    : (candidate.difficultyAi ?? candidate.difficultyTeacher);
  const actualBucket = mapDifficultyBucket(actualDifficulty);

  let difficultyScore = 0;
  if (actualBucket === targetBucket) difficultyScore = 30;
  else if (
    (targetBucket === "easy" && actualBucket === "normal") ||
    (targetBucket === "normal" && (actualBucket === "easy" || actualBucket === "hard")) ||
    (targetBucket === "hard" && actualBucket === "normal")
  ) { difficultyScore = 10; }

  const typeScore = 15;
  const matchedTags = candidate.tagIds.filter((id) => requestedTagIds.includes(id)).length;
  const tagScore = Math.min(matchedTags * 5, 15);

  const recencyPenalty =
    candidate.recentlyUsedCount >= 2 ? -10 :
    candidate.recentlyUsedCount === 1 ? -5 : 0;

  const workbookUsed = selectedWorkbookCounts[candidate.workbookId] ?? 0;
  const workbookDiversityPenalty = workbookUsed >= 5 ? -8 : 0;

  const similarityPenalty =
    candidate.similarityHash && selectedSimilarityHashes.has(candidate.similarityHash) ? -1000 : 0;

  let groupBonus = 0;
  if (candidate.questionGroupId && selectedGroupIds.has(candidate.questionGroupId)) {
    groupBonus = 15;
  }

  const totalScore = unitScore + difficultyScore + typeScore + tagScore
    + recencyPenalty + workbookDiversityPenalty + similarityPenalty + groupBonus;

  return { unitScore, difficultyScore, typeScore, tagScore,
    recencyPenalty, workbookDiversityPenalty, similarityPenalty, groupBonus, totalScore };
}
```

#### STEP 6~9. 메인 출제 함수

```typescript
async function autoGenerateWorksheet(input: AutoGenerateInput): Promise<AutoGenerateResult> {
  validateInput(input);
  const warnings: string[] = [];
  const bucketCounts = calculateBucketCounts(input.totalCount, input.difficultyRatio);
  const unitTargets = allocateUnitCounts(input.totalCount, input.unitIds, input.unitCounts);
  const candidates = await fetchQuestionCandidates(input);

  if (candidates.length === 0) throw new Error("조건에 맞는 후보 문제가 없습니다.");

  const selected: GeneratedWorksheetItem[] = [];
  const selectedIds = new Set<number>();
  const selectedSimilarityHashes = new Set<string>();
  const selectedGroupIds = new Set<number>();
  const selectedWorkbookCounts: Record<number, number> = {};
  const selectedUnitCounts: Record<number, number> = {};
  const selectedBucketCounts: Record<DifficultyBucket, number> = { easy: 0, normal: 0, hard: 0 };

  // ── 1차: 고정 문제 먼저 반영 (하이브리드 모드) ──
  if (input.lockedQuestionIds?.length) {
    const locked = candidates.filter(c => input.lockedQuestionIds!.includes(c.id));
    for (const q of locked) {
      const bucket = mapDifficultyBucket(
        q.difficultyUsage ? Math.round(q.difficultyUsage) : (q.difficultyAi ?? q.difficultyTeacher));
      selected.push({
        questionId: q.id, sortOrder: 0, questionGroupId: q.questionGroupId ?? null,
        passageId: q.passageId ?? null, assignedBucket: bucket, assignedUnitId: q.unitId,
        scoreBreakdown: { unitScore:0, difficultyScore:0, typeScore:0, tagScore:0,
          recencyPenalty:0, workbookDiversityPenalty:0, similarityPenalty:0, groupBonus:0, totalScore:0 }
      });
      selectedIds.add(q.id);
      if (q.similarityHash) selectedSimilarityHashes.add(q.similarityHash);
      if (q.questionGroupId) selectedGroupIds.add(q.questionGroupId);
      selectedWorkbookCounts[q.workbookId] = (selectedWorkbookCounts[q.workbookId] ?? 0) + 1;
      selectedUnitCounts[q.unitId] = (selectedUnitCounts[q.unitId] ?? 0) + 1;
      selectedBucketCounts[bucket]++;
    }
  }

  // ── 2차: 단원 중심으로 채우기 ──
  for (const [unitIdText, targetCount] of Object.entries(unitTargets)) {
    const unitId = Number(unitIdText);
    while ((selectedUnitCounts[unitId] ?? 0) < targetCount && selected.length < input.totalCount) {
      const neededBucket = getMostNeededBucket(bucketCounts, selectedBucketCounts);
      const pool = candidates.filter(c => !selectedIds.has(c.id) && c.unitId === unitId);
      const scored = pool
        .map(candidate => ({ candidate, score: scoreCandidate({
          candidate, targetBucket: neededBucket, requestedTagIds: input.tagIds ?? [],
          selectedWorkbookCounts, selectedSimilarityHashes, selectedGroupIds }) }))
        .filter(x => x.score.totalScore > -100)
        .sort((a, b) => b.score.totalScore - a.score.totalScore);

      if (scored.length === 0) {
        warnings.push(`단원 ${unitId}에서 조건에 맞는 문제를 충분히 찾지 못했습니다.`);
        break;
      }

      const picked = pickWithSoftRandom(scored.slice(0, 10));
      // ... (selected에 추가, 카운터 업데이트)
      addToSelected(picked, neededBucket);
    }
  }

  // ── 3차: 총 문제 수 부족 시 전체 풀에서 보충 ──
  while (selected.length < input.totalCount) {
    const neededBucket = getMostNeededBucket(bucketCounts, selectedBucketCounts);
    const pool = candidates.filter(c => !selectedIds.has(c.id));
    const scored = pool
      .map(candidate => ({ candidate, score: scoreCandidate({
        candidate, targetBucket: neededBucket, requestedTagIds: input.tagIds ?? [],
        selectedWorkbookCounts, selectedSimilarityHashes, selectedGroupIds }) }))
      .filter(x => x.score.totalScore > -100)
      .sort((a, b) => b.score.totalScore - a.score.totalScore);

    if (scored.length === 0) {
      warnings.push("전체 후보군에서도 추가 문제를 찾지 못해 목표 문항 수를 채우지 못했습니다.");
      break;
    }
    const picked = pickWithSoftRandom(scored.slice(0, 10));
    addToSelected(picked, neededBucket);
  }

  // ── 4차: 정렬 ──
  const sorted = sortGeneratedItems(selected, input.passageMode ?? "prefer-group");
  sorted.forEach((item, index) => { item.sortOrder = index + 1; });

  return {
    items: sorted,
    summary: {
      requestedTotalCount: input.totalCount, actualTotalCount: sorted.length,
      difficultyDistribution: calculateResultBucketDistribution(sorted),
      unitDistribution: calculateUnitDistribution(sorted),
      workbookDistribution: selectedWorkbookCounts, warnings }
  };
}
```

#### 보조 함수들

```typescript
// 가장 필요한 난이도 버킷 찾기
function getMostNeededBucket(
  target: Record<DifficultyBucket, number>,
  current: Record<DifficultyBucket, number>
): DifficultyBucket {
  const deficits = [
    { bucket: "easy" as const, diff: target.easy - current.easy },
    { bucket: "normal" as const, diff: target.normal - current.normal },
    { bucket: "hard" as const, diff: target.hard - current.hard },
  ];
  deficits.sort((a, b) => b.diff - a.diff);
  return deficits[0].bucket;
}

// 상위 후보에서 약간 랜덤하게 선택 (항상 같은 결과 방지)
function pickWithSoftRandom<T extends { score: { totalScore: number } }>(items: T[]): T {
  if (items.length === 1) return items[0];
  const weights = items.map(item => Math.max(item.score.totalScore, 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[0];
}

// 최종 정렬 (국어/영어는 지문/그룹 유지가 중요)
function sortGeneratedItems(
  items: GeneratedWorksheetItem[],
  passageMode: "keep-group" | "prefer-group" | "ignore-group"
): GeneratedWorksheetItem[] {
  if (passageMode === "ignore-group") {
    return [...items].sort((a, b) => a.assignedUnitId - b.assignedUnitId);
  }
  return [...items].sort((a, b) => {
    const aGroup = a.questionGroupId ?? 999999;
    const bGroup = b.questionGroupId ?? 999999;
    if (aGroup !== bGroup) return aGroup - bGroup;
    if ((a.passageId ?? 999999) !== (b.passageId ?? 999999)) {
      return (a.passageId ?? 999999) - (b.passageId ?? 999999);
    }
    return a.assignedUnitId - b.assignedUnitId;
  });
}
```

### 8.4 교체 추천 알고리즘

하이브리드 모드의 핵심입니다. 기존 문제를 교체할 때, 비슷하지만 더 적절한 문제를 추천합니다.

```typescript
interface ReplaceQuestionInput {
  targetQuestionId: number;
  worksheetId?: number;
  preferSameUnit: boolean;
  preferSameDifficulty: boolean;
  preferSameType: boolean;
  preferSameWorkbook?: boolean;
  excludeSelectedQuestionIds: number[];
}

async function replaceQuestion(input: ReplaceQuestionInput) {
  const target = await getQuestionById(input.targetQuestionId);
  const neighbors = await searchSimilarQuestions(target.id, 30);  // 벡터 검색

  const filtered = neighbors.filter(q =>
    !input.excludeSelectedQuestionIds.includes(q.id) && q.id !== target.id);

  const scored = filtered.map(candidate => {
    let score = 0;
    if (candidate.unitId === target.unitId) score += 40;
    if (mapDifficultyBucket(candidate.difficultyTeacher) ===
        mapDifficultyBucket(target.difficultyTeacher)) score += 30;
    if (candidate.questionType === target.questionType) score += 15;
    if (input.preferSameWorkbook && candidate.workbookId === target.workbookId) score += 10;
    score += candidate.vectorSimilarityScore ?? 0;  // 0~40
    return { candidate, score };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 5);
}
```

### 8.5 예외 처리 규칙

| 예외 상황 | 처리 원칙 |
|-----------|-----------|
| 특정 단원에 문제 부족 | 경고 생성 → 인접 단원 허용 여부 확인 → 전체 후보군에서 보충 → summary.warnings에 명시 |
| 난이도 비율 충족 어려움 | 같은 단원 내 인접 난이도로 대체 → unit 제약보다 total count 우선 → 실제 분포 표시 |
| 지문 그룹 유지 불가능 | default: relaxed (가능한 문제만 포함 + 경고). strict 옵션도 제공 |
| 최근 출제 제외로 후보 부족 | 1차: 최근 제외 적용 → 2차: 부족하면 완화 여부 사용자 선택 → 자동 모드에서는 경고와 함께 완화 |

### 8.6 구현 우선순위

**MVP (v1.0):**
- 자동 출제 기본 로직 (필터 + 난이도 비율 + 단원별 문항 수)
- 최근 출제 제외
- passage/group 정렬
- 경고 메시지 반환

**v1.1:**
- 문제집 편중 방지 + soft random
- 교체 추천

**v1.2:**
- 유사문항 벡터 검색 연결
- usage difficulty 반영
- 품질 점수 튜닝

---

## 9. API 엔드포인트 목록

REST API 기반. 모든 요청은 인증 토큰이 필요합니다 (로그인 제외).

### 9.1 인증

| Method | Path | 설명 |
|--------|------|------|
| POST | /api/auth/login | 로그인 |
| GET | /api/auth/me | 현재 사용자 정보 |

### 9.2 문제집

| Method | Path | 설명 |
|--------|------|------|
| GET | /api/workbooks | 문제집 목록 (과목 필터) |
| POST | /api/workbooks | 새 문제집 생성 (admin) |
| GET | /api/workbooks/:id | 문제집 상세 |
| PUT | /api/workbooks/:id | 문제집 수정 (admin) |
| DELETE | /api/workbooks/:id | 문제집 삭제 (admin) |

### 9.3 문제

| Method | Path | 설명 |
|--------|------|------|
| GET | /api/questions | 문제 검색 (필터: subject, unit_id, difficulty, type, workbook_id, tag, keyword, passage_id) |
| POST | /api/questions | 문제 개별 등록 (admin) |
| POST | /api/questions/bulk | 문제 일괄 등록 CSV+이미지 (admin) |
| GET | /api/questions/:id | 문제 상세 (이미지 URL + 해설 + 태그) |
| PUT | /api/questions/:id | 문제 수정 (admin) |
| POST | /api/questions/:id/bookmark | 즐겨찾기 토글 |

### 9.4 출제 엔진

| Method | Path | 설명 |
|--------|------|------|
| POST | /api/exam/auto-generate | 자동 출제 (조건 기반 문제 추출) |
| POST | /api/exam/replace-question | 문제 교체 (동일 조건 대체 추천 5개) |
| GET | /api/exam/stats | 단원별/난이도별 문제 수 통계 |

**POST /api/exam/auto-generate Request Body 예시:**
```json
{
  "worksheet_type": "test1",
  "subject": "수학",
  "sub_subject": "수학1",
  "grade": 2,
  "unit_ids": [2, 5, 8],
  "unit_counts": { "2": 5, "5": 3 },
  "total_count": 20,
  "difficulty_ratio": { "easy": 20, "normal": 50, "hard": 30 },
  "question_types": ["objective", "subjective"],
  "workbook_ids": [1, 3, 7],
  "exclude_recent_days": 30
}
```

### 9.5 시험지

| Method | Path | 설명 |
|--------|------|------|
| GET | /api/worksheets | 내 시험지 목록 (필터: type, subject, date) |
| POST | /api/worksheets | 시험지 저장 (문제 + 커스텀 주석) |
| GET | /api/worksheets/:id | 시험지 상세 |
| PUT | /api/worksheets/:id | 시험지 수정 |
| POST | /api/worksheets/:id/clone | 시험지 복제 |
| GET | /api/worksheets/:id/pdf | PDF 생성 (3종) |
| DELETE | /api/worksheets/:id | 시험지 삭제 |

### 9.6 유사문항 검색

| Method | Path | 설명 |
|--------|------|------|
| POST | /api/search/similar | 유사문항 검색 (top 5) |

### 9.7 단원/태그/지문

| Method | Path | 설명 |
|--------|------|------|
| GET | /api/units/tree | 단원 트리 (subject 필터) |
| POST/PUT/DELETE | /api/units/:id | 단원 CRUD (admin) |
| GET | /api/tags | 태그 목록 |
| POST | /api/tags | 태그 생성 |
| GET | /api/passages | 지문 검색 (title, author, type) |
| POST | /api/passages | 지문 등록 (admin) |

---

## 10. UI/UX 설계 가이드

### 10.1 핵심 UX 원칙

| 원칙 | 구현 | 이유 |
|------|------|------|
| 3클릭 출제 | 대시보드 → 조건설정 → 제작하기 | 바쁜 선생님의 시간 절약이 최우선 |
| 모바일 반응형 | 태블릿/스마트폰 전체 기능 사용 가능 | 교실에서 PC 없이도 즉시 출제 |
| 시각적 미리보기 | 문제를 이미지 카드 썸네일로 표시 | 선생님은 문제를 '보면서' 고름 |
| 맥락 유지 | 마지막 출제 조건 자동 복원 | 유사 조건 반복 출제 패턴 지원 |
| 실수 방지 | 삭제 확인, 저장 전 미리보기 필수 | 시험지를 학생에게 바로 배포하므로 |

### 10.2 화면 흐름

```
로그인 화면 (선생님 ID + 비밀번호)
    │
    ▼
① 대시보드 (메인)
    [Test1] [Test2] [과제물] + 최근 시험지 + 즐겨찾기
    │
    ├─→ 자동 출제 (모드 A)
    ├─→ 수동 선택 (모드 B)
    ├─→ 하이브리드 (모드 C)
    └─→ 관리 (admin): 문제집/문제/단원/태그 관리
         │
         ▼
③ 시험지 편집기
    순서 조정(DnD) + 커스텀 주석 + 배점 + 미리보기
         │
         ▼  '제작하기'
④ 제작 완료 → PDF 다운로드 (문제지+해설지+정답표) + DB 저장
```

---

## 11. 후보 조회 SQL 예시

D1 기준:

```sql
SELECT
  q.id,
  q.workbook_id,
  w.title AS workbook_title,
  w.subject,
  w.sub_subject,
  w.grade,
  q.unit_id,
  q.question_group_id,
  q.passage_id,
  q.question_type,
  q.difficulty_teacher,
  q.difficulty_ai,
  q.difficulty_usage,
  q.content_text,
  q.solution_text,
  q.similarity_hash,
  q.is_active
FROM questions q
JOIN workbooks w ON q.workbook_id = w.id
WHERE q.is_active = 1
  AND w.subject = ?
  AND (? IS NULL OR w.sub_subject = ?)
  AND q.unit_id IN (...)
  AND q.question_type IN (...);
```

실제로는 tags, recent exclude, passages, usage stats JOIN이 추가됩니다.

---

## 12. 개발 로드맵

### Phase 1: 기반 구축 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 1주 | DB 스키마 생성 (전체 테이블), 이미지 저장소 설정, 인증 시스템 (로그인/권한) | DB + 인증 API |
| 2주 | 문제집 CRUD + UI, 문제 개별 등록 + UI, 단원 관리 (계층 트리 UI) | 관리자 등록 화면 |
| 3주 | 지문 관리 (국어/영어), 태그 관리, CSV 일괄 업로드 도구 | 일괄 등록 기능 |
| 4주 | 파일럿 데이터 입력 (수학 200문항), 검수 및 수정 | 파일럿 데이터 완성 |

### Phase 2: 출제 엔진 + 편집기 (6주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 5~6주 | 필터링 API, 자동 출제 알고리즘 (난이도 비율, 단원별 문항수, 점수화), 중복 방지 로직 | 자동 출제 (모드 A) |
| 7주 | 수동 선택 UI (검색 + 카드 그리드 + 장바구니), 문제 미리보기 모달, 국어 작품별 검색 | 수동 출제 (모드 B) |
| 8주 | 시험지 편집기 UI, 드래그앤드롭 순서 조정, 커스텀 주석 (프리셋+자유입력) | 편집기 완성 |
| 9주 | PDF 3종 동시 생성 (문제지+해설지+정답표), 레이아웃, 커스텀 주석 박스, 용지 옵션 (A4/B4) | PDF 출력 기능 |
| 10주 | 시험지 DB 저장/조회/복제/공유, 선생님 대시보드, 하이브리드 모드 (모드 C) | 전체 기능 완성 |

### Phase 3: 파일럿 + 안정화 (4주)

| 주차 | 작업 | 산출물 |
|------|------|--------|
| 11~12주 | 수학 과목 파일럿 운영 (선생님 2~3명), 피드백 수집 + UI/UX 개선 | 파일럿 리포트 |
| 13~14주 | 영어/국어 데이터 입력 시작, 지문 기반 기능 검증, 성능 최적화 + 안정화 | 전과목 확장 시작 |

> **총 개발 기간: 약 14주 (3.5개월)**
> 수학 1과목 MVP를 먼저 완성하고, 검증 후 나머지 과목 확장

---

## 13. 리스크 및 대응

| 리스크 | 영향도 | 확률 | 대응 방안 |
|--------|--------|------|-----------|
| 초기 데이터 입력 지연 | 높음 | 높음 | 수학 파일럿 200문항으로 먼저 MVP 검증. CSV 일괄 업로드 도구로 효율화 |
| 저작권 이슈 | 높음 | 중간 | 문제집 출처 필수 명시. 학원 내부 사용 한정, 외부 배포 불가 |
| 선생님 활용도 저조 | 중간 | 중간 | 파일럿 단계에서 핵심 사용자 참여. 3클릭 UX로 진입장벽 최소화 |
| PDF 품질 이슈 | 중간 | 중간 | Puppeteer 서버사이드로 해결. 긴 지문, 이미지, 페이지 분할 처리 |
| 모바일 UI 복잡도 | 중간 | 중간 | 출제 화면의 필터+카드+장바구니를 모바일에서는 탭/모달로 분리 |
| 출제 알고리즘 품질 | 높음 | 중간 | MVP부터 점진적 고도화. 처음엔 "통제 가능한 규칙 엔진"부터 완성 |

---

## 14. 비전: 문제은행을 넘어 맞춤형 교육 플랫폼으로

```
[Stage 1]                    [Stage 2]                    [Stage 3]
문제은행 엔진            →   맞춤형 과제 매칭          →   온라인 비즈니스
선생님 출제 도구              학생별 AI 과제 배정            B2B SaaS 구독
문제 DB 축적                  오답/취약점 분석               B2C 온라인 학습
태깅 체계 확립                개인화 학습 경로               프랜차이즈 확장
◀━━━━━ 본 프로젝트 ━━━━━▶
```

---

**문서 버전:** v4.2 Final (통합본)
**작성일:** 2026년 3월
