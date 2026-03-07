import { useEffect, useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../stores/authStore";
import { fetchUnitTree, type UnitTreeNode } from "../api/units.api";
import { fetchWorkbooks, type Workbook } from "../api/workbooks.api";
import { fetchExamStats, type ExamStats } from "../api/exam.api";
import { autoGenerate, type AutoGenerateInput } from "../api/exam.api";
import { createWorksheetApi, type WorksheetInput } from "../api/worksheets.api";
import UnitTreeSelect from "../components/exam/UnitTreeSelect";
import DifficultySlider from "../components/exam/DifficultySlider";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;
const SUB_SUBJECTS: Record<string, string[]> = {
  국어: ["국어", "문학", "독서", "화법과작문", "언어와매체"],
  영어: ["영어", "영어1", "영어2", "영어독해"],
  수학: ["수학", "수학1", "수학2", "미적분", "확률과통계", "기하"],
  사회: ["한국사", "생활과윤리", "사회문화", "한국지리"],
  과학: ["물리학1", "화학1", "생명과학1", "지구과학1"],
};
const TYPES = [
  { value: "test1", label: "Test 1", desc: "1차 시험지", color: "border-blue-500 bg-blue-50 text-blue-700", active: "border-blue-500 ring-2 ring-blue-500" },
  { value: "test2", label: "Test 2", desc: "2차 시험지", color: "border-indigo-500 bg-indigo-50 text-indigo-700", active: "border-indigo-500 ring-2 ring-indigo-500" },
  { value: "homework", label: "과제물", desc: "과제용 시험지", color: "border-violet-500 bg-violet-50 text-violet-700", active: "border-violet-500 ring-2 ring-violet-500" },
];
const QUESTION_TYPES = [
  { value: "objective", label: "객관식" },
  { value: "subjective", label: "주관식" },
  { value: "essay", label: "서술형" },
];
const DEFAULT_COUNTS: Record<string, number> = { test1: 20, test2: 15, homework: 30 };

export default function ExamAutoPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const teacher = useAuthStore((s) => s.teacher);

  // Form state
  const [worksheetType, setWorksheetType] = useState(searchParams.get("type") || "test1");
  const [subject, setSubject] = useState(teacher?.subject ?? "수학");
  const [subSubject, setSubSubject] = useState("");
  const [grade, setGrade] = useState(0);
  const [totalCount, setTotalCount] = useState(DEFAULT_COUNTS[searchParams.get("type") || "test1"] ?? 20);
  const [diffRatio, setDiffRatio] = useState({ easy: 20, normal: 50, hard: 30 });
  const [questionTypes, setQuestionTypes] = useState<string[]>([]);
  const [selectedWorkbookIds, setSelectedWorkbookIds] = useState<number[]>([]);
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<number>>(new Set());
  const [unitCounts, setUnitCounts] = useState<Record<number, number>>({});
  const [excludeDays, setExcludeDays] = useState(0);
  const [excludeEnabled, setExcludeEnabled] = useState(false);

  // Reference data
  const [units, setUnits] = useState<UnitTreeNode[]>([]);
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [stats, setStats] = useState<ExamStats | null>(null);

  // State
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  // Load reference data
  useEffect(() => {
    fetchWorkbooks().then(setWorkbooks).catch(() => {});
  }, []);

  useEffect(() => {
    fetchUnitTree(subject, subSubject || undefined).then(setUnits).catch(() => setUnits([]));
    fetchExamStats(subject).then(setStats).catch(() => setStats(null));
    setSelectedUnitIds(new Set());
    setUnitCounts({});
  }, [subject, subSubject]);

  // Question count map from stats
  const questionCounts = useMemo(() => {
    if (!stats) return new Map<number, number>();
    return new Map(stats.units.map((u) => [u.unit_id, u.question_count]));
  }, [stats]);

  // Filtered workbooks by subject
  const filteredWorkbooks = workbooks.filter((wb) => wb.subject === subject);

  const handleTypeChange = (type: string) => {
    setWorksheetType(type);
    setTotalCount(DEFAULT_COUNTS[type] ?? 20);
  };

  const toggleQuestionType = (type: string) => {
    setQuestionTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const toggleWorkbook = (id: number) => {
    setSelectedWorkbookIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedUnitIds.size === 0) {
      setError("최소 1개 단원을 선택해주세요");
      return;
    }

    setGenerating(true);
    setError("");

    try {
      const input: AutoGenerateInput = {
        subject,
        sub_subject: subSubject || undefined,
        unit_ids: Array.from(selectedUnitIds),
        total_count: totalCount,
        difficulty_ratio: diffRatio,
        question_types: questionTypes.length > 0 ? questionTypes : undefined,
        workbook_ids: selectedWorkbookIds.length > 0 ? selectedWorkbookIds : undefined,
        unit_counts: Object.keys(unitCounts).length > 0
          ? Object.fromEntries(Object.entries(unitCounts).map(([k, v]) => [k, v]))
          : undefined,
      };

      const result = await autoGenerate(input);

      if (result.items.length === 0) {
        setError("조건에 맞는 문제가 부족합니다. 필터를 완화해주세요.");
        return;
      }

      // Create worksheet with the generated items
      const worksheetData: WorksheetInput = {
        title: `${subject} ${worksheetType === "test1" ? "Test 1" : worksheetType === "test2" ? "Test 2" : "과제물"} - ${new Date().toLocaleDateString("ko-KR")}`,
        worksheet_type: worksheetType,
        subject,
        sub_subject: subSubject || undefined,
        grade: grade || undefined,
        total_points: result.items.reduce((sum, item) => sum + item.points, 0),
        items: result.items.map((item, i) => ({
          question_id: item.question_id,
          sort_order: i,
          points: item.points,
        })),
      };

      const worksheet = await createWorksheetApi(worksheetData);
      navigate(`/worksheet/edit/${worksheet.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "출제 실패");
    } finally {
      setGenerating(false);
    }
  };

  // Total available questions for selected units
  const availableCount = Array.from(selectedUnitIds).reduce(
    (sum, id) => sum + (questionCounts.get(id) ?? 0),
    0
  );

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-bold text-gray-900">자동 출제</h1>

      {/* 1. Worksheet type cards */}
      <section>
        <label className="block text-sm font-medium text-gray-700 mb-2">시험지 유형 *</label>
        <div className="grid grid-cols-3 gap-3">
          {TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => handleTypeChange(t.value)}
              className={`border-2 rounded-xl p-4 text-left transition-all ${
                worksheetType === t.value ? t.active : `${t.color} border-transparent`
              }`}
            >
              <h3 className="font-bold text-sm">{t.label}</h3>
              <p className="text-xs opacity-75 mt-0.5">{t.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 2. Subject / Sub-subject / Grade */}
      <section className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">과목 *</label>
          <select
            value={subject}
            onChange={(e) => { setSubject(e.target.value); setSubSubject(""); }}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">세부과목</label>
          <select
            value={subSubject}
            onChange={(e) => setSubSubject(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">전체</option>
            {(SUB_SUBJECTS[subject] ?? []).map((ss) => (
              <option key={ss} value={ss}>{ss}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">학년</label>
          <select
            value={grade}
            onChange={(e) => setGrade(Number(e.target.value))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>전체</option>
            <option value={1}>고1</option>
            <option value={2}>고2</option>
            <option value={3}>고3</option>
          </select>
        </div>
      </section>

      {/* 3. Unit selection */}
      <section>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          단원 범위 * <span className="text-xs text-gray-400 font-normal">(선택한 단원 가용 문항: {availableCount})</span>
        </label>
        <UnitTreeSelect
          nodes={units}
          selectedIds={selectedUnitIds}
          onSelectionChange={setSelectedUnitIds}
          questionCounts={questionCounts}
          unitCountMode
          unitCounts={unitCounts}
          onUnitCountChange={(id, count) =>
            setUnitCounts((prev) => ({ ...prev, [id]: count }))
          }
        />
      </section>

      {/* 4. Total count stepper */}
      <section>
        <label className="block text-sm font-medium text-gray-700 mb-1">총 문제 수 *</label>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTotalCount((c) => Math.max(1, c - 1))}
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 text-lg font-bold"
          >
            -
          </button>
          <input
            type="number"
            min={1}
            max={100}
            value={totalCount}
            onChange={(e) => setTotalCount(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
            className="w-20 text-center px-3 py-2 border border-gray-300 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={() => setTotalCount((c) => Math.min(100, c + 1))}
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 text-lg font-bold"
          >
            +
          </button>
          <span className="text-xs text-gray-400 ml-2">1~100문제</span>
        </div>
      </section>

      {/* 5. Difficulty ratio */}
      <section>
        <label className="block text-sm font-medium text-gray-700 mb-2">난이도 비율 (합계 100%)</label>
        <DifficultySlider value={diffRatio} onChange={setDiffRatio} />
      </section>

      {/* 6. Question types */}
      <section>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          문제 유형 <span className="text-xs text-gray-400 font-normal">(미선택 시 전체)</span>
        </label>
        <div className="flex gap-2">
          {QUESTION_TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => toggleQuestionType(t.value)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                questionTypes.includes(t.value)
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* 7. Workbook filter */}
      {filteredWorkbooks.length > 0 && (
        <section>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            출처 필터 <span className="text-xs text-gray-400 font-normal">(미선택 시 전체 문제집)</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {filteredWorkbooks.map((wb) => (
              <button
                key={wb.id}
                onClick={() => toggleWorkbook(wb.id)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                  selectedWorkbookIds.includes(wb.id)
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {wb.title} ({wb.total_questions})
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. Duplicate prevention */}
      <section>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeEnabled}
              onChange={(e) => setExcludeEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            중복 방지
          </label>
          {excludeEnabled && (
            <div className="flex items-center gap-1.5">
              <span className="text-sm text-gray-500">최근</span>
              <input
                type="number"
                min={1}
                max={365}
                value={excludeDays}
                onChange={(e) => setExcludeDays(Number(e.target.value) || 0)}
                className="w-16 px-2 py-1 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-500">일 내 출제 문제 제외</span>
            </div>
          )}
        </div>
      </section>

      {/* Error */}
      {error && (
        <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
      )}

      {/* Generate button */}
      <div className="pt-2">
        <button
          onClick={handleGenerate}
          disabled={generating || selectedUnitIds.size === 0}
          className="w-full py-3 text-base font-bold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {generating ? "출제 중..." : "자동 출제"}
        </button>
      </div>
    </div>
  );
}
