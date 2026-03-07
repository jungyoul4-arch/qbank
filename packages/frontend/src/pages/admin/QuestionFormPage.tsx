import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  fetchQuestion,
  createQuestionApi,
  updateQuestionApi,
  type Question,
} from "../../api/questions.api";
import { fetchWorkbooks, type Workbook } from "../../api/workbooks.api";
import { fetchUnitTree, type UnitTreeNode } from "../../api/units.api";
import { fetchTags, type Tag } from "../../api/tags.api";

const QUESTION_TYPES = [
  { value: "objective", label: "객관식" },
  { value: "subjective", label: "주관식" },
  { value: "essay", label: "서술형" },
  { value: "blank", label: "빈칸" },
];

export default function QuestionFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();

  // Form fields
  const [workbookId, setWorkbookId] = useState(0);
  const [unitId, setUnitId] = useState(0);
  const [questionType, setQuestionType] = useState("objective");
  const [difficulty, setDifficulty] = useState(3);
  const [questionNumber, setQuestionNumber] = useState("");
  const [contentText, setContentText] = useState("");
  const [answer, setAnswer] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);

  // Images
  const [contentImage, setContentImage] = useState<File | null>(null);
  const [solutionImage, setSolutionImage] = useState<File | null>(null);
  const [contentImagePreview, setContentImagePreview] = useState<string | null>(null);
  const [solutionImagePreview, setSolutionImagePreview] = useState<string | null>(null);

  // Reference data
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [units, setUnits] = useState<UnitTreeNode[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("");

  // State
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Load reference data
  useEffect(() => {
    fetchWorkbooks().then(setWorkbooks).catch(() => {});
    fetchTags().then((t) => setTags(t.filter((tag) => tag.category !== "bookmark"))).catch(() => {});
  }, []);

  // Load units when subject changes
  useEffect(() => {
    if (selectedSubject) {
      fetchUnitTree(selectedSubject).then(setUnits).catch(() => setUnits([]));
    } else {
      setUnits([]);
    }
  }, [selectedSubject]);

  // Derive subject from workbook
  useEffect(() => {
    if (workbookId > 0) {
      const wb = workbooks.find((w) => w.id === workbookId);
      if (wb) setSelectedSubject(wb.subject);
    }
  }, [workbookId, workbooks]);

  // Load existing question for edit
  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    fetchQuestion(Number(id))
      .then((q) => {
        setWorkbookId(q.workbook_id);
        setUnitId(q.unit_id);
        setQuestionType(q.question_type);
        setDifficulty(q.difficulty_teacher);
        setQuestionNumber(q.question_number ?? "");
        setContentText(q.content_text ?? "");
        setAnswer(q.answer ?? "");
        setSolutionText(q.solution_text ?? "");
        if (q.tags) setSelectedTagIds(q.tags.map((t) => t.id));
        if (q.content_image_key) {
          setContentImagePreview(`/api/images/${q.content_image_key}`);
        }
        if (q.solution_image_key) {
          setSolutionImagePreview(`/api/images/${q.solution_image_key}`);
        }
      })
      .catch(() => setError("문제를 불러올 수 없습니다"))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const handleImageChange = (
    file: File | null,
    setFile: (f: File | null) => void,
    setPreview: (url: string | null) => void
  ) => {
    setFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setPreview(url);
    } else {
      setPreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (workbookId === 0) { setError("문제집을 선택해주세요"); return; }
    if (unitId === 0) { setError("단원을 선택해주세요"); return; }

    setSaving(true);
    setError("");

    try {
      if (isEdit) {
        // JSON update (image update not supported in edit for now)
        await updateQuestionApi(Number(id), {
          unit_id: unitId,
          question_type: questionType,
          difficulty_teacher: difficulty,
          question_number: questionNumber || null,
          content_text: contentText || null,
          answer: answer || null,
          solution_text: solutionText || null,
          tag_ids: selectedTagIds,
        });
      } else {
        // FormData for new (supports images)
        const formData = new FormData();
        formData.append(
          "data",
          JSON.stringify({
            workbook_id: workbookId,
            unit_id: unitId,
            question_type: questionType,
            difficulty_teacher: difficulty,
            question_number: questionNumber || null,
            content_text: contentText || null,
            answer: answer || null,
            solution_text: solutionText || null,
            tag_ids: selectedTagIds,
          })
        );
        if (contentImage) formData.append("content_image", contentImage);
        if (solutionImage) formData.append("solution_image", solutionImage);

        await createQuestionApi(formData);
      }

      navigate("/admin/questions");
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  const flatUnits = flattenUnits(units);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        불러오는 중...
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold text-gray-900 mb-4">
        {isEdit ? "문제 수정" : "문제 등록"}
      </h1>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Workbook */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">문제집 *</label>
          <select
            value={workbookId}
            onChange={(e) => setWorkbookId(Number(e.target.value))}
            disabled={isEdit}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
          >
            <option value={0}>선택하세요</option>
            {workbooks.map((wb) => (
              <option key={wb.id} value={wb.id}>
                {wb.title} ({wb.subject})
              </option>
            ))}
          </select>
        </div>

        {/* Unit */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">단원 *</label>
          <select
            value={unitId}
            onChange={(e) => setUnitId(Number(e.target.value))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>선택하세요</option>
            {flatUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {"  ".repeat(u.level - 1)}{u.name}
              </option>
            ))}
          </select>
        </div>

        {/* Type + Difficulty row */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">문제 유형 *</label>
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setQuestionType(t.value)}
                  className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                    questionType === t.value
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              난이도 * <span className="text-yellow-500">{"★".repeat(difficulty)}</span>
            </label>
            <input
              type="range"
              min={1}
              max={5}
              value={difficulty}
              onChange={(e) => setDifficulty(Number(e.target.value))}
              className="w-full accent-yellow-400"
            />
            <div className="flex justify-between text-[10px] text-gray-400 px-0.5">
              <span>매우 쉬움</span>
              <span>보통</span>
              <span>매우 어려움</span>
            </div>
          </div>
        </div>

        {/* Question number */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">문제번호</label>
          <input
            type="text"
            value={questionNumber}
            onChange={(e) => setQuestionNumber(e.target.value)}
            placeholder="예: p.42 #3"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Content image upload */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">문제 이미지</label>
          <ImageDropzone
            preview={contentImagePreview}
            onFile={(f) => handleImageChange(f, setContentImage, setContentImagePreview)}
          />
        </div>

        {/* Content text */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">문제 텍스트 (검색용)</label>
          <textarea
            value={contentText}
            onChange={(e) => setContentText(e.target.value)}
            rows={3}
            placeholder="OCR 텍스트 또는 문제 내용"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>

        {/* Answer */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">정답</label>
          <input
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="객관식: 번호, 주관식: 텍스트"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Solution image */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">해설 이미지</label>
          <ImageDropzone
            preview={solutionImagePreview}
            onFile={(f) => handleImageChange(f, setSolutionImage, setSolutionImagePreview)}
          />
        </div>

        {/* Solution text */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">해설 텍스트</label>
          <textarea
            value={solutionText}
            onChange={(e) => setSolutionText(e.target.value)}
            rows={3}
            placeholder="해설 내용"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">태그</label>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setSelectedTagIds((prev) =>
                      prev.includes(t.id)
                        ? prev.filter((id) => id !== t.id)
                        : [...prev, t.id]
                    )
                  }
                  className={`px-2.5 py-1 text-xs rounded-full transition-colors ${
                    selectedTagIds.includes(t.id)
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "저장 중..." : isEdit ? "수정" : "등록"}
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/questions")}
            className="px-6 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
          >
            취소
          </button>
        </div>
      </form>
    </div>
  );
}

/** Simple drag-and-drop image upload area */
function ImageDropzone({
  preview,
  onFile,
}: {
  preview: string | null;
  onFile: (file: File | null) => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`relative border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
        dragOver ? "border-blue-400 bg-blue-50" : "border-gray-300 bg-gray-50"
      }`}
    >
      {preview ? (
        <div className="relative">
          <img src={preview} alt="미리보기" className="max-h-48 mx-auto rounded" />
          <button
            type="button"
            onClick={() => onFile(null)}
            className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-600"
          >
            X
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-400">이미지를 드래그하거나 클릭하여 업로드</p>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </>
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
