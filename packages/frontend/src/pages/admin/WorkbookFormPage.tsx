import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  fetchWorkbook,
  createWorkbook,
  updateWorkbook,
  type WorkbookInput,
} from "../../api/workbooks.api";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;
const SEMESTERS = [
  { value: 0, label: "해당없음" },
  { value: 1, label: "1학기" },
  { value: 2, label: "2학기" },
];
const GRADES = [
  { value: "", label: "해당없음" },
  { value: 1, label: "1학년" },
  { value: 2, label: "2학년" },
  { value: 3, label: "3학년" },
];

export default function WorkbookFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;

  const [form, setForm] = useState<WorkbookInput>({
    title: "",
    subject: "수학",
    sub_subject: "",
    publisher: "",
    year: new Date().getFullYear(),
    grade: null,
    semester: 0,
    curriculum: "2022",
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    fetchWorkbook(Number(id))
      .then((wb) => {
        setForm({
          title: wb.title,
          subject: wb.subject,
          sub_subject: wb.sub_subject ?? "",
          publisher: wb.publisher ?? "",
          year: wb.year,
          grade: wb.grade,
          semester: wb.semester,
          curriculum: wb.curriculum,
        });
      })
      .catch(() => setError("문제집을 불러올 수 없습니다"))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const data: WorkbookInput = {
        ...form,
        sub_subject: form.sub_subject || null,
        publisher: form.publisher || null,
      };

      if (isEdit) {
        await updateWorkbook(Number(id), data);
      } else {
        await createWorkbook(data);
      }
      navigate("/admin/workbooks");
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        불러오는 중...
      </div>
    );
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-xl font-bold text-gray-900 mb-6">
        {isEdit ? "문제집 수정" : "새 문제집 등록"}
      </h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">제목</label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="예: 수학의 정석 수학1"
          />
        </div>

        {/* Subject */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">과목</label>
          <select
            value={form.subject}
            onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Sub-subject */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            세부과목 <span className="text-gray-400 font-normal">(선택)</span>
          </label>
          <input
            type="text"
            value={form.sub_subject ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, sub_subject: e.target.value }))}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="예: 수학1, 미적분, 영어1"
          />
        </div>

        {/* Publisher + Year row */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              출판사 <span className="text-gray-400 font-normal">(선택)</span>
            </label>
            <input
              type="text"
              value={form.publisher ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, publisher: e.target.value }))}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="예: 성지출판"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              출판년도 <span className="text-gray-400 font-normal">(선택)</span>
            </label>
            <input
              type="number"
              value={form.year ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  year: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="2025"
            />
          </div>
        </div>

        {/* Grade + Semester row */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">학년</label>
            <select
              value={form.grade ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  grade: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {GRADES.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">학기</label>
            <select
              value={form.semester}
              onChange={(e) => setForm((f) => ({ ...f, semester: Number(e.target.value) }))}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {SEMESTERS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Curriculum */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">교육과정</label>
          <input
            type="text"
            value={form.curriculum}
            onChange={(e) => setForm((f) => ({ ...f, curriculum: e.target.value }))}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* Error */}
        {error && (
          <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
        )}

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving || !form.title}
            className="flex-1 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {saving ? "저장 중..." : isEdit ? "수정하기" : "등록하기"}
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/workbooks")}
            className="px-4 py-2.5 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
          >
            취소
          </button>
        </div>
      </form>
    </div>
  );
}
