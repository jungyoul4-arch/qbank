import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  fetchWorksheet,
  updateWorksheetApi,
  generatePdf,
  type WorksheetDetail,
  type WorksheetItemInput,
} from "../api/worksheets.api";

const typeLabels: Record<string, string> = {
  test1: "Test 1",
  test2: "Test 2",
  homework: "과제물",
};

const difficultyLabels: Record<number, string> = {
  1: "매우 쉬움",
  2: "쉬움",
  3: "보통",
  4: "어려움",
  5: "매우 어려움",
};

export default function WorksheetEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [worksheet, setWorksheet] = useState<WorksheetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    fetchWorksheet(Number(id))
      .then(setWorksheet)
      .catch(() => setError("시험지를 불러올 수 없습니다"))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSave = async () => {
    if (!worksheet) return;
    setSaving(true);
    setError("");

    try {
      const items: WorksheetItemInput[] = worksheet.items.map((item, i) => ({
        question_id: item.question_id,
        sort_order: i,
        points: item.points,
        custom_note_above: item.custom_note_above,
        custom_note_below: item.custom_note_below,
      }));

      const updated = await updateWorksheetApi(worksheet.id, {
        title: worksheet.title,
        total_points: items.reduce((sum, it) => sum + (it.points ?? 0), 0),
        items,
      });
      setWorksheet(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!worksheet) return;
    setGeneratingPdf(true);
    setError("");

    try {
      const result = await generatePdf(worksheet.id);
      // Open PDFs in new tabs
      window.open(result.worksheet_url, "_blank");
      window.open(result.solution_url, "_blank");
      window.open(result.answer_key_url, "_blank");
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF 생성 실패");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    if (!worksheet) return;
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= worksheet.items.length) return;

    const items = [...worksheet.items];
    [items[index], items[newIndex]] = [items[newIndex], items[index]];
    setWorksheet({ ...worksheet, items });
  };

  const removeItem = (index: number) => {
    if (!worksheet) return;
    setWorksheet({
      ...worksheet,
      items: worksheet.items.filter((_, i) => i !== index),
    });
  };

  const updateItemPoints = (index: number, points: number) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    items[index] = { ...items[index], points };
    setWorksheet({ ...worksheet, items });
  };

  const updateItemNote = (
    index: number,
    field: "custom_note_above" | "custom_note_below",
    value: string
  ) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    items[index] = { ...items[index], [field]: value || null };
    setWorksheet({ ...worksheet, items });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        불러오는 중...
      </div>
    );
  }

  if (error && !worksheet) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <p className="text-sm text-red-600">{error}</p>
        <button
          onClick={() => navigate("/worksheets")}
          className="text-sm text-blue-600 hover:text-blue-800"
        >
          목록으로 돌아가기
        </button>
      </div>
    );
  }

  if (!worksheet) {
    return (
      <div className="text-center text-sm text-gray-400 py-16">
        시험지 데이터가 없습니다
      </div>
    );
  }

  const totalPoints = worksheet.items.reduce((sum, it) => sum + it.points, 0);

  return (
    <div className="max-w-4xl space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <input
            type="text"
            value={worksheet.title}
            onChange={(e) => setWorksheet({ ...worksheet, title: e.target.value })}
            className="text-xl font-bold text-gray-900 bg-transparent border-none focus:outline-none focus:ring-0 p-0 w-full"
          />
          <div className="flex items-center gap-2 mt-1">
            <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700">
              {worksheet.subject}
            </span>
            <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600">
              {typeLabels[worksheet.worksheet_type] ?? worksheet.worksheet_type}
            </span>
            <span className="text-xs text-gray-500">
              {worksheet.items.length}문항 · {totalPoints}점
            </span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleGeneratePdf}
            disabled={generatingPdf || worksheet.items.length === 0}
            className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            {generatingPdf ? "생성 중..." : "PDF 제작"}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "저장 중..." : "저장"}
          </button>
          <button
            onClick={() => navigate("/worksheets")}
            className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
          >
            목록
          </button>
        </div>
      </div>

      {error && (
        <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
      )}

      {/* Items */}
      {worksheet.items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          문제가 없습니다. 출제 화면에서 문제를 추가해주세요.
        </div>
      ) : (
        <div className="space-y-3">
          {worksheet.items.map((item, index) => (
            <div
              key={item.id || `${item.question_id}-${index}`}
              className="bg-white rounded-xl border border-gray-200 p-4"
            >
              {/* Item header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center justify-center w-7 h-7 bg-gray-100 rounded-full text-xs font-bold text-gray-600 shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {item.content_text
                        ? item.content_text.slice(0, 80) + (item.content_text.length > 80 ? "..." : "")
                        : `문제 #${item.question_id}`}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-500">{item.unit_name}</span>
                      <span className="text-xs text-gray-400">
                        난이도 {difficultyLabels[item.difficulty_teacher] ?? item.difficulty_teacher}
                      </span>
                      <span className="text-xs text-gray-400">{item.question_type}</span>
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => moveItem(index, -1)}
                    disabled={index === 0}
                    className="p-1.5 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                    title="위로"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                    </svg>
                  </button>
                  <button
                    onClick={() => moveItem(index, 1)}
                    disabled={index === worksheet.items.length - 1}
                    className="p-1.5 text-gray-400 hover:text-gray-600 disabled:opacity-30"
                    title="아래로"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <button
                    onClick={() => removeItem(index)}
                    className="p-1.5 text-red-400 hover:text-red-600"
                    title="삭제"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Points + Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 pt-3 border-t border-gray-100">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">배점</label>
                  <input
                    type="number"
                    min={0}
                    value={item.points}
                    onChange={(e) => updateItemPoints(index, Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">위 주석</label>
                  <input
                    type="text"
                    value={item.custom_note_above ?? ""}
                    onChange={(e) => updateItemNote(index, "custom_note_above", e.target.value)}
                    placeholder="예: 필출, 킬러"
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">아래 주석</label>
                  <input
                    type="text"
                    value={item.custom_note_below ?? ""}
                    onChange={(e) => updateItemNote(index, "custom_note_below", e.target.value)}
                    placeholder="예: 힌트, 주의"
                    className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
