import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { fetchQuestions, type Question, type QuestionFilters } from "../../api/questions.api";
import { fetchUnitTree, type UnitTreeNode } from "../../api/units.api";
import { fetchWorkbooks, type Workbook } from "../../api/workbooks.api";
import { fetchTags, type Tag } from "../../api/tags.api";
import QuestionCard from "../../components/exam/QuestionCard";
import QuestionPreviewModal from "../../components/exam/QuestionPreviewModal";

const SUBJECTS = ["전체", "국어", "영어", "수학", "사회", "과학"] as const;
const DIFFICULTIES = [
  { value: 0, label: "전체" },
  { value: 1, label: "★" },
  { value: 2, label: "★★" },
  { value: 3, label: "★★★" },
  { value: 4, label: "★★★★" },
  { value: 5, label: "★★★★★" },
];
const TYPES = [
  { value: "", label: "전체" },
  { value: "objective", label: "객관식" },
  { value: "subjective", label: "주관식" },
  { value: "essay", label: "서술형" },
];

export default function QuestionListPage() {
  const navigate = useNavigate();

  // Filters
  const [subject, setSubject] = useState("전체");
  const [difficulty, setDifficulty] = useState(0);
  const [questionType, setQuestionType] = useState("");
  const [workbookId, setWorkbookId] = useState(0);
  const [unitId, setUnitId] = useState(0);
  const [tag, setTag] = useState("");
  const [keyword, setKeyword] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [page, setPage] = useState(1);

  // Data
  const [questions, setQuestions] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Reference data
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [units, setUnits] = useState<UnitTreeNode[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  // Modal
  const [previewId, setPreviewId] = useState<number | null>(null);

  const LIMIT = 20;

  // Load reference data
  useEffect(() => {
    fetchWorkbooks().then(setWorkbooks).catch(() => {});
    fetchTags().then((t) => setTags(t.filter((tag) => tag.category !== "bookmark"))).catch(() => {});
  }, []);

  // Load units when subject changes
  useEffect(() => {
    if (subject === "전체") {
      setUnits([]);
    } else {
      fetchUnitTree(subject).then(setUnits).catch(() => setUnits([]));
    }
    setUnitId(0);
  }, [subject]);

  // Load questions
  const load = useCallback(async () => {
    setLoading(true);
    const filters: QuestionFilters = { page, limit: LIMIT };
    if (subject !== "전체") filters.subject = subject;
    if (difficulty > 0) filters.difficulty = difficulty;
    if (questionType) filters.type = questionType;
    if (workbookId > 0) filters.workbook_id = workbookId;
    if (unitId > 0) filters.unit_id = unitId;
    if (tag) filters.tag = tag;
    if (keyword) filters.keyword = keyword;

    try {
      const result = await fetchQuestions(filters);
      setQuestions(result.items);
      setTotal(result.total);
    } catch {
      setQuestions([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [subject, difficulty, questionType, workbookId, unitId, tag, keyword, page]);

  useEffect(() => {
    load();
  }, [load]);

  // Reset page on filter change
  useEffect(() => {
    setPage(1);
  }, [subject, difficulty, questionType, workbookId, unitId, tag, keyword]);

  const totalPages = Math.ceil(total / LIMIT);

  // Flatten units for dropdown
  const flatUnits = flattenUnits(units);

  return (
    <div className="max-w-6xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">문제 관리</h1>
        <div className="flex gap-2">
          <button
            onClick={() => navigate("/admin/questions/bulk")}
            className="px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
          >
            일괄 등록
          </button>
          <button
            onClick={() => navigate("/admin/questions/new")}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            + 문제 등록
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
        {/* Subject tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SUBJECTS.map((s) => (
            <button
              key={s}
              onClick={() => setSubject(s)}
              className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap transition-colors ${
                subject === s
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {/* Row 2: Difficulty + Type */}
        <div className="flex flex-wrap gap-3">
          {/* Difficulty */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-gray-500 shrink-0">난이도</label>
            <div className="flex gap-1">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setDifficulty(d.value)}
                  className={`px-2 py-1 text-xs rounded transition-colors ${
                    difficulty === d.value
                      ? "bg-yellow-100 text-yellow-800 font-medium"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Type */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-gray-500 shrink-0">유형</label>
            <div className="flex gap-1">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setQuestionType(t.value)}
                  className={`px-2 py-1 text-xs rounded transition-colors ${
                    questionType === t.value
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Unit + Workbook + Tag + Keyword */}
        <div className="flex flex-wrap gap-3">
          {/* Unit dropdown */}
          {flatUnits.length > 0 && (
            <select
              value={unitId}
              onChange={(e) => setUnitId(Number(e.target.value))}
              className="px-2.5 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={0}>단원 전체</option>
              {flatUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {"  ".repeat(u.level - 1)}{u.name}
                </option>
              ))}
            </select>
          )}

          {/* Workbook dropdown */}
          <select
            value={workbookId}
            onChange={(e) => setWorkbookId(Number(e.target.value))}
            className="px-2.5 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>문제집 전체</option>
            {workbooks
              .filter((wb) => subject === "전체" || wb.subject === subject)
              .map((wb) => (
                <option key={wb.id} value={wb.id}>
                  {wb.title}
                </option>
              ))}
          </select>

          {/* Tag dropdown */}
          {tags.length > 0 && (
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="px-2.5 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">태그 전체</option>
              {tags.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          {/* Keyword search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setKeyword(keywordInput.trim());
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="키워드 검색"
              className="px-2.5 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-40"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              검색
            </button>
          </form>
        </div>
      </div>

      {/* Result count */}
      <p className="text-sm text-gray-500">
        총 <span className="font-semibold text-gray-900">{total}</span>개 문제
      </p>

      {/* Question grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          불러오는 중...
        </div>
      ) : questions.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          조건에 맞는 문제가 없습니다
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {questions.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              onClick={() => setPreviewId(q.id)}
              action={
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/admin/questions/${q.id}/edit`);
                  }}
                  className="w-full px-2 py-1 text-[11px] font-medium text-gray-600 bg-gray-50 rounded hover:bg-gray-100 transition-colors"
                >
                  수정
                </button>
              }
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-30 transition-colors"
          >
            이전
          </button>
          <span className="px-3 py-1.5 text-sm text-gray-600">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-30 transition-colors"
          >
            다음
          </button>
        </div>
      )}

      {/* Preview modal */}
      {previewId !== null && (
        <QuestionPreviewModal
          questionId={previewId}
          onClose={() => setPreviewId(null)}
          actions={
            <button
              onClick={() => {
                navigate(`/admin/questions/${previewId}/edit`);
                setPreviewId(null);
              }}
              className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              수정
            </button>
          }
        />
      )}
    </div>
  );
}

/** Flatten tree for select dropdown */
function flattenUnits(
  nodes: UnitTreeNode[],
  result: { id: number; name: string; level: number }[] = []
): { id: number; name: string; level: number }[] {
  for (const node of nodes) {
    result.push({ id: node.id, name: node.name, level: node.level });
    flattenUnits(node.children, result);
  }
  return result;
}
