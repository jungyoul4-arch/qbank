import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchWorkbooks,
  deleteWorkbook,
  type Workbook,
} from "../../api/workbooks.api";

const SUBJECTS = ["전체", "국어", "영어", "수학", "사회", "과학"] as const;

export default function WorkbookListPage() {
  const navigate = useNavigate();
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [subject, setSubject] = useState("전체");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchWorkbooks(subject === "전체" ? undefined : subject);
      setWorkbooks(data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [subject]);

  const handleDelete = async (id: number, title: string) => {
    if (!confirm(`"${title}" 문제집을 삭제하시겠습니까?`)) return;
    try {
      await deleteWorkbook(id);
      setWorkbooks((prev) => prev.filter((wb) => wb.id !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "삭제 실패");
    }
  };

  return (
    <div className="max-w-5xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">문제집 관리</h1>
        <button
          onClick={() => navigate("/admin/workbooks/new")}
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          + 새 문제집
        </button>
      </div>

      {/* Subject Filter */}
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

      {/* List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          불러오는 중...
        </div>
      ) : workbooks.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          등록된 문제집이 없습니다
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {workbooks.map((wb) => (
            <div
              key={wb.id}
              className="flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <div
                className="min-w-0 flex-1 cursor-pointer"
                onClick={() => navigate(`/admin/workbooks/${wb.id}/edit`)}
              >
                <p className="text-sm font-medium text-gray-900 truncate">{wb.title}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {wb.subject}
                  {wb.sub_subject ? ` · ${wb.sub_subject}` : ""}
                  {wb.publisher ? ` · ${wb.publisher}` : ""}
                  {wb.year ? ` · ${wb.year}년` : ""}
                  {wb.grade ? ` · ${wb.grade}학년` : ""}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0 ml-4">
                <span className="text-xs text-gray-500">{wb.total_questions}문항</span>
                <button
                  onClick={() => navigate(`/admin/workbooks/${wb.id}/edit`)}
                  className="text-xs text-blue-600 hover:text-blue-800"
                >
                  수정
                </button>
                <button
                  onClick={() => handleDelete(wb.id, wb.title)}
                  className="text-xs text-red-500 hover:text-red-700"
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
