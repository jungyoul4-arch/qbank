import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  fetchWorksheet,
  updateWorksheetApi,
  generatePdf,
  type WorksheetDetail,
  type WorksheetItem,
  type WorksheetItemInput,
} from "../api/worksheets.api";
import { replaceQuestion, type GeneratedItem } from "../api/exam.api";
import { useAuthStore } from "../stores/authStore";

const typeLabels: Record<string, string> = {
  test1: "Test 1",
  test2: "Test 2",
  homework: "과제물",
};

const typeMap: Record<string, string> = {
  objective: "객관식",
  subjective: "주관식",
  essay: "서술형",
  blank: "빈칸",
};

const NOTE_PRESETS_ABOVE = [
  { label: "★ 필출", text: "★ 필출 문제" },
  { label: "⚠️ 주의", text: "⚠️ 실수 주의 유형" },
  { label: "🔥 킬러", text: "🔥 킬러 문제" },
  { label: "📝 서술형", text: "📝 서술형 변환 가능" },
];

const NOTE_PRESETS_BELOW = [
  { label: "🏫 학교예상", text: "🏫 예상문제" },
  { label: "👨‍🏫 쌤Pick", text: "👨‍🏫 쌤 Pick" },
];

export default function WorksheetEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const teacher = useAuthStore((s) => s.teacher);
  const [worksheet, setWorksheet] = useState<WorksheetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [error, setError] = useState("");

  // Replace panel
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [replaceCandidates, setReplaceCandidates] = useState<GeneratedItem[]>([]);
  const [replaceLoading, setReplaceLoading] = useState(false);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  useEffect(() => {
    if (!id) { setLoading(false); return; }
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
      window.open(result.worksheet_url, "_blank");
      window.open(result.solution_url, "_blank");
      window.open(result.answer_key_url, "_blank");
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF 생성 실패");
    } finally {
      setGeneratingPdf(false);
    }
  };

  // DnD handler
  const handleDragEnd = (event: DragEndEvent) => {
    if (!worksheet) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = worksheet.items.findIndex((it) => sortableId(it, worksheet.items.indexOf(it)) === active.id);
    const newIndex = worksheet.items.findIndex((it) => sortableId(it, worksheet.items.indexOf(it)) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    setWorksheet({ ...worksheet, items: arrayMove(worksheet.items, oldIndex, newIndex) });
  };

  const removeItem = (index: number) => {
    if (!worksheet) return;
    setWorksheet({ ...worksheet, items: worksheet.items.filter((_, i) => i !== index) });
    if (replaceIndex === index) { setReplaceIndex(null); setReplaceCandidates([]); }
  };

  const updateItemPoints = (index: number, points: number) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    items[index] = { ...items[index], points };
    setWorksheet({ ...worksheet, items });
  };

  const updateItemNote = (index: number, field: "custom_note_above" | "custom_note_below", value: string) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    items[index] = { ...items[index], [field]: value || null };
    setWorksheet({ ...worksheet, items });
  };

  const appendPreset = (index: number, field: "custom_note_above" | "custom_note_below", presetText: string) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    const current = items[index][field] ?? "";
    const newValue = current ? `${current} ${presetText}` : presetText;
    items[index] = { ...items[index], [field]: newValue };
    setWorksheet({ ...worksheet, items });
  };

  // Replace question
  const handleReplace = async (index: number) => {
    if (!worksheet) return;
    setReplaceIndex(index);
    setReplaceLoading(true);
    setReplaceCandidates([]);
    try {
      const item = worksheet.items[index];
      const result = await replaceQuestion({
        current_question_id: item.question_id,
        worksheet_question_ids: worksheet.items.map((it) => it.question_id),
        subject: worksheet.subject,
        sub_subject: worksheet.sub_subject,
        count: 5,
      });
      setReplaceCandidates(result.candidates);
    } catch {
      setReplaceCandidates([]);
    } finally {
      setReplaceLoading(false);
    }
  };

  const confirmReplace = (index: number, candidate: GeneratedItem) => {
    if (!worksheet) return;
    const items = [...worksheet.items];
    items[index] = {
      ...items[index],
      question_id: candidate.question_id,
      content_text: candidate.content_text,
      content_image_key: candidate.content_image_key,
      answer: candidate.answer,
      solution_text: candidate.solution_text,
      solution_image_key: candidate.solution_image_key,
      difficulty_teacher: candidate.difficulty_teacher,
      question_type: candidate.question_type,
      unit_name: candidate.unit_name,
    };
    setWorksheet({ ...worksheet, items });
    setReplaceIndex(null);
    setReplaceCandidates([]);
  };

  // Summary stats
  const stats = useMemo(() => {
    if (!worksheet) return null;
    const items = worksheet.items;
    const total = items.length;
    const totalPoints = items.reduce((s, it) => s + it.points, 0);

    const diff: Record<string, number> = {};
    const unitDist: Record<string, number> = {};
    for (const item of items) {
      const bucket = item.difficulty_teacher <= 2 ? "쉬움" : item.difficulty_teacher === 3 ? "보통" : "어려움";
      diff[bucket] = (diff[bucket] ?? 0) + 1;
      const uname = item.unit_name || "미분류";
      unitDist[uname] = (unitDist[uname] ?? 0) + 1;
    }
    return { total, totalPoints, diff, unitDist };
  }, [worksheet]);

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-sm text-gray-400">불러오는 중...</div>;
  }
  if (error && !worksheet) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <p className="text-sm text-red-600">{error}</p>
        <button onClick={() => navigate("/worksheets")} className="text-sm text-blue-600 hover:text-blue-800">목록으로 돌아가기</button>
      </div>
    );
  }
  if (!worksheet) {
    return <div className="text-center text-sm text-gray-400 py-16">시험지 데이터가 없습니다</div>;
  }

  const sortableIds = worksheet.items.map((it, i) => sortableId(it, i));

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
            <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700">{worksheet.subject}</span>
            <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600">{typeLabels[worksheet.worksheet_type] ?? worksheet.worksheet_type}</span>
            <span className="text-xs text-gray-500">{stats?.total}문항 · {stats?.totalPoints}점</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleGeneratePdf} disabled={generatingPdf || worksheet.items.length === 0} className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors">
            {generatingPdf ? "생성 중..." : "PDF 제작"}
          </button>
          <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors">
            {saving ? "저장 중..." : "저장"}
          </button>
          <button onClick={() => navigate("/worksheets")} className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors">목록</button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

      {/* Summary bar */}
      {stats && stats.total > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400">난이도:</span>
            {Object.entries(stats.diff).map(([k, v]) => (
              <span key={k} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{k} {v}</span>
            ))}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-gray-400">단원:</span>
            {Object.entries(stats.unitDist).map(([k, v]) => (
              <span key={k} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 truncate max-w-[140px]">{k} {v}</span>
            ))}
          </div>
        </div>
      )}

      {/* Items (DnD) */}
      {worksheet.items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          문제가 없습니다. 출제 화면에서 문제를 추가해주세요.
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-3">
              {worksheet.items.map((item, index) => (
                <SortableItemCard
                  key={sortableIds[index]}
                  id={sortableIds[index]}
                  item={item}
                  index={index}
                  totalItems={worksheet.items.length}
                  onRemove={() => removeItem(index)}
                  onPointsChange={(pts) => updateItemPoints(index, pts)}
                  onNoteChange={(field, val) => updateItemNote(index, field, val)}
                  onPreset={(field, text) => appendPreset(index, field, text)}
                  onReplace={() => handleReplace(index)}
                  teacherName={teacher?.name}
                  isReplacing={replaceIndex === index}
                  replaceLoading={replaceLoading}
                  replaceCandidates={replaceCandidates}
                  onConfirmReplace={(candidate) => confirmReplace(index, candidate)}
                  onCancelReplace={() => { setReplaceIndex(null); setReplaceCandidates([]); }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Add question button */}
      <button
        onClick={() => navigate("/exam/manual")}
        className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-sm text-gray-400 hover:border-blue-400 hover:text-blue-500 transition-colors"
      >
        + 문제 추가
      </button>
    </div>
  );
}

function sortableId(item: WorksheetItem, index: number): string {
  return `${item.id || item.question_id}-${index}`;
}

// --- Sortable Item Card ---

type SortableItemCardProps = {
  id: string;
  item: WorksheetItem;
  index: number;
  totalItems: number;
  onRemove: () => void;
  onPointsChange: (pts: number) => void;
  onNoteChange: (field: "custom_note_above" | "custom_note_below", value: string) => void;
  onPreset: (field: "custom_note_above" | "custom_note_below", text: string) => void;
  onReplace: () => void;
  teacherName?: string;
  isReplacing: boolean;
  replaceLoading: boolean;
  replaceCandidates: GeneratedItem[];
  onConfirmReplace: (candidate: GeneratedItem) => void;
  onCancelReplace: () => void;
};

function SortableItemCard({
  id,
  item,
  index,
  onRemove,
  onPointsChange,
  onNoteChange,
  onPreset,
  onReplace,
  teacherName,
  isReplacing,
  replaceLoading,
  replaceCandidates,
  onConfirmReplace,
  onCancelReplace,
}: SortableItemCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="bg-white rounded-xl border border-gray-200 p-4">
      {/* Item header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Drag handle */}
          <button
            {...attributes}
            {...listeners}
            className="w-7 h-7 flex items-center justify-center rounded-full bg-gray-100 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing shrink-0"
            title="드래그하여 순서 변경"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M7 2a2 2 0 10.001 4.001A2 2 0 007 2zm0 6a2 2 0 10.001 4.001A2 2 0 007 8zm0 6a2 2 0 10.001 4.001A2 2 0 007 14zm6-8a2 2 0 10-.001-4.001A2 2 0 0013 6zm0 2a2 2 0 10.001 4.001A2 2 0 0013 8zm0 6a2 2 0 10.001 4.001A2 2 0 0013 14z" />
            </svg>
          </button>

          <span className="flex items-center justify-center w-7 h-7 bg-blue-50 rounded-full text-xs font-bold text-blue-600 shrink-0">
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
              <span className="text-xs text-yellow-500">{"★".repeat(item.difficulty_teacher)}</span>
              <span className="text-xs text-gray-400">{typeMap[item.question_type] ?? item.question_type}</span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={onReplace} className="px-2 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50 rounded transition-colors" title="교체 추천">교체</button>
          <button onClick={onRemove} className="p-1.5 text-red-400 hover:text-red-600" title="삭제">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Preset buttons + Notes */}
      <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
        {/* Above note */}
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <label className="text-xs text-gray-500">위 주석</label>
            {NOTE_PRESETS_ABOVE.map((p) => (
              <button
                key={p.label}
                onClick={() => onPreset("custom_note_above", p.text)}
                className="px-1.5 py-0.5 text-[10px] rounded bg-gray-50 text-gray-500 hover:bg-yellow-50 hover:text-yellow-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={item.custom_note_above ?? ""}
            onChange={(e) => onNoteChange("custom_note_above", e.target.value)}
            placeholder="프리셋 클릭 또는 직접 입력 (최대 200자)"
            maxLength={200}
            className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Below note */}
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <label className="text-xs text-gray-500">아래 주석</label>
            {NOTE_PRESETS_BELOW.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  let text = p.text;
                  if (p.label === "👨‍🏫 쌤Pick" && teacherName) text = `👨‍🏫 ${teacherName} Pick`;
                  onPreset("custom_note_below", text);
                }}
                className="px-1.5 py-0.5 text-[10px] rounded bg-gray-50 text-gray-500 hover:bg-yellow-50 hover:text-yellow-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={item.custom_note_below ?? ""}
            onChange={(e) => onNoteChange("custom_note_below", e.target.value)}
            placeholder="프리셋 클릭 또는 직접 입력 (최대 200자)"
            maxLength={200}
            className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Points */}
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">배점</label>
          <input
            type="number"
            min={0}
            value={item.points}
            onChange={(e) => onPointsChange(Number(e.target.value))}
            className="w-20 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Replace panel */}
      {isReplacing && (
        <div className="mt-3 pt-3 border-t border-indigo-100 bg-indigo-50/50 -mx-4 -mb-4 px-4 pb-4 rounded-b-xl">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-indigo-700">교체 추천 문제</p>
            <button onClick={onCancelReplace} className="text-xs text-gray-500 hover:text-gray-700">닫기</button>
          </div>

          {replaceLoading ? (
            <p className="text-xs text-gray-400 text-center py-3">추천 문제 검색 중...</p>
          ) : replaceCandidates.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-3">동일 조건의 대체 문제가 없습니다</p>
          ) : (
            <div className="space-y-1.5">
              {replaceCandidates.map((c) => (
                <div key={c.question_id} className="flex items-center gap-3 bg-white rounded-lg px-3 py-2 border border-indigo-200">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">
                      {c.content_text ? c.content_text.slice(0, 60) + "..." : `문제 #${c.question_id}`}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] text-yellow-500">{"★".repeat(c.difficulty_teacher)}</span>
                      <span className="text-[10px] text-gray-400">{c.unit_name}</span>
                      <span className="text-[10px] text-gray-400">{c.workbook_title}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => onConfirmReplace(c)}
                    className="px-2.5 py-1 text-[11px] font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 shrink-0 transition-colors"
                  >
                    선택
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
