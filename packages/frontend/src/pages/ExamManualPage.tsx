import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/authStore";
import { fetchQuestions, type Question, type QuestionFilters } from "../api/questions.api";
import { fetchUnitTree, type UnitTreeNode } from "../api/units.api";
import { fetchWorkbooks, type Workbook } from "../api/workbooks.api";
import { fetchTags, type Tag } from "../api/tags.api";
import { createWorksheetApi } from "../api/worksheets.api";
import QuestionCard from "../components/exam/QuestionCard";
import QuestionPreviewModal from "../components/exam/QuestionPreviewModal";
import CartPanel from "../components/exam/CartPanel";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;
const DIFFICULTIES = [
  { value: 0, label: "전체" },
  { value: 1, label: "1" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
];
const TYPES = [
  { value: "", label: "전체" },
  { value: "objective", label: "객관식" },
  { value: "subjective", label: "주관식" },
  { value: "essay", label: "서술형" },
];

export default function ExamManualPage() {
  const navigate = useNavigate();
  const teacher = useAuthStore((s) => s.teacher);

  // Filters
  const [subject, setSubject] = useState(teacher?.subject ?? "수학");
  const [difficulty, setDifficulty] = useState(0);
  const [questionType, setQuestionType] = useState("");
  const [workbookId, setWorkbookId] = useState(0);
  const [unitId, setUnitId] = useState(0);
  const [tag, setTag] = useState("");
  const [keyword, setKeyword] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [page, setPage] = useState(1);
  const LIMIT = 12;

  // Data
  const [questions, setQuestions] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Reference
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [units, setUnits] = useState<UnitTreeNode[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  // Cart
  const [cart, setCart] = useState<Question[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Modal
  const [previewId, setPreviewId] = useState<number | null>(null);

  // Load reference
  useEffect(() => {
    fetchWorkbooks().then(setWorkbooks).catch(() => {});
    fetchTags().then((t) => setTags(t.filter((tag) => tag.category !== "bookmark"))).catch(() => {});
  }, []);

  useEffect(() => {
    fetchUnitTree(subject).then(setUnits).catch(() => setUnits([]));
    setUnitId(0);
  }, [subject]);

  // Load questions
  const load = useCallback(async () => {
    setLoading(true);
    const filters: QuestionFilters = { page, limit: LIMIT };
    if (subject) filters.subject = subject;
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

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [subject, difficulty, questionType, workbookId, unitId, tag, keyword]);

  const totalPages = Math.ceil(total / LIMIT);
  const cartIds = new Set(cart.map((q) => q.id));

  // Cart actions
  const addToCart = (q: Question) => {
    if (cartIds.has(q.id)) return;
    setCart((prev) => [...prev, q]);
  };

  const removeFromCart = (id: number) => {
    setCart((prev) => prev.filter((q) => q.id !== id));
  };

  const moveCartItem = (index: number, direction: -1 | 1) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= cart.length) return;
    setCart((prev) => {
      const next = [...prev];
      [next[index], next[newIndex]] = [next[newIndex], next[index]];
      return next;
    });
  };

  const handleSubmit = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);

    try {
      const worksheet = await createWorksheetApi({
        title: `${subject} 수동 선택 - ${new Date().toLocaleDateString("ko-KR")}`,
        worksheet_type: "test1",
        subject,
        items: cart.map((q, i) => ({
          question_id: q.id,
          sort_order: i,
          points: 0,
        })),
      });
      navigate(`/worksheet/edit/${worksheet.id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "시험지 생성 실패");
    } finally {
      setSubmitting(false);
    }
  };

  const flatUnits = flattenUnits(units);
  const filteredWorkbooks = workbooks.filter((wb) => wb.subject === subject);

  return (
    <div className="flex gap-4 h-[calc(100vh-8rem)]">
      {/* Left: Search (60%) */}
      <div className="flex-[3] flex flex-col min-w-0">
        <h1 className="text-xl font-bold text-gray-900 mb-3">수동 선택</h1>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-2 mb-3 shrink-0">
          {/* Subject */}
          <div className="flex gap-1.5 overflow-x-auto">
            {SUBJECTS.map((s) => (
              <button
                key={s}
                onClick={() => setSubject(s)}
                className={`px-2.5 py-1 text-xs rounded-lg whitespace-nowrap transition-colors ${
                  subject === s
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Row 2 */}
          <div className="flex flex-wrap gap-2">
            {/* Difficulty */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-gray-400">난이도</span>
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setDifficulty(d.value)}
                  className={`px-1.5 py-0.5 text-[11px] rounded transition-colors ${
                    difficulty === d.value
                      ? "bg-yellow-100 text-yellow-800 font-medium"
                      : "text-gray-500 hover:bg-gray-100"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Type */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-gray-400">유형</span>
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setQuestionType(t.value)}
                  className={`px-1.5 py-0.5 text-[11px] rounded transition-colors ${
                    questionType === t.value
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "text-gray-500 hover:bg-gray-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3 */}
          <div className="flex flex-wrap gap-2">
            {flatUnits.length > 0 && (
              <select
                value={unitId}
                onChange={(e) => setUnitId(Number(e.target.value))}
                className="px-2 py-1 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value={0}>단원 전체</option>
                {flatUnits.map((u) => (
                  <option key={u.id} value={u.id}>{"  ".repeat(u.level - 1)}{u.name}</option>
                ))}
              </select>
            )}

            {filteredWorkbooks.length > 0 && (
              <select
                value={workbookId}
                onChange={(e) => setWorkbookId(Number(e.target.value))}
                className="px-2 py-1 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value={0}>문제집 전체</option>
                {filteredWorkbooks.map((wb) => (
                  <option key={wb.id} value={wb.id}>{wb.title}</option>
                ))}
              </select>
            )}

            {tags.length > 0 && (
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="px-2 py-1 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">태그 전체</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            )}

            <form
              onSubmit={(e) => { e.preventDefault(); setKeyword(keywordInput.trim()); }}
              className="flex gap-1"
            >
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="키워드"
                className="px-2 py-1 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 w-28"
              />
              <button type="submit" className="px-2 py-1 text-xs bg-gray-100 rounded-lg hover:bg-gray-200">
                검색
              </button>
            </form>
          </div>
        </div>

        {/* Result count */}
        <p className="text-xs text-gray-500 mb-2 shrink-0">
          총 <span className="font-semibold text-gray-900">{total}</span>개
        </p>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-32 text-sm text-gray-400">
              불러오는 중...
            </div>
          ) : questions.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-sm text-gray-400">
              조건에 맞는 문제가 없습니다
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {questions.map((q) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  onClick={() => setPreviewId(q.id)}
                  action={
                    cartIds.has(q.id) ? (
                      <button
                        onClick={(e) => { e.stopPropagation(); removeFromCart(q.id); }}
                        className="w-full px-2 py-1 text-[11px] font-medium text-red-600 bg-red-50 rounded hover:bg-red-100 transition-colors"
                      >
                        선택 해제
                      </button>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); addToCart(q); }}
                        className="w-full px-2 py-1 text-[11px] font-medium text-blue-600 bg-blue-50 rounded hover:bg-blue-100 transition-colors"
                      >
                        + 장바구니
                      </button>
                    )
                  }
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 py-3">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-2.5 py-1 text-xs rounded border border-gray-300 hover:bg-gray-50 disabled:opacity-30"
              >
                이전
              </button>
              <span className="px-2 text-xs text-gray-600">{page}/{totalPages}</span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-2.5 py-1 text-xs rounded border border-gray-300 hover:bg-gray-50 disabled:opacity-30"
              >
                다음
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart (40%) */}
      <div className="flex-[2] min-w-0">
        <CartPanel
          items={cart}
          onRemove={removeFromCart}
          onMove={moveCartItem}
          onClear={() => setCart([])}
          onSubmit={handleSubmit}
          submitting={submitting}
        />
      </div>

      {/* Preview modal */}
      {previewId !== null && (
        <QuestionPreviewModal
          questionId={previewId}
          onClose={() => setPreviewId(null)}
          actions={
            <>
              {cartIds.has(previewId) ? (
                <button
                  onClick={() => { removeFromCart(previewId); setPreviewId(null); }}
                  className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                >
                  선택 해제
                </button>
              ) : (
                <button
                  onClick={() => {
                    const q = questions.find((q) => q.id === previewId);
                    if (q) addToCart(q);
                    setPreviewId(null);
                  }}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  장바구니에 추가
                </button>
              )}
            </>
          }
        />
      )}
    </div>
  );
}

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
