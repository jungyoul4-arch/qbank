import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchWorksheets,
  cloneWorksheet,
  deleteWorksheetApi,
  type Worksheet,
} from "../api/worksheets.api";

const SUBJECTS = ["전체", "국어", "영어", "수학", "사회", "과학"] as const;
const TYPES = [
  { value: "전체", label: "전체" },
  { value: "test1", label: "Test 1" },
  { value: "test2", label: "Test 2" },
  { value: "homework", label: "과제물" },
] as const;

const typeLabels: Record<string, string> = {
  test1: "Test 1",
  test2: "Test 2",
  homework: "과제물",
};

export default function WorksheetListPage() {
  const navigate = useNavigate();
  const [worksheets, setWorksheets] = useState<Worksheet[]>([]);
  const [subject, setSubject] = useState("전체");
  const [type, setType] = useState("전체");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchWorksheets({
        subject: subject === "전체" ? undefined : subject,
        type: type === "전체" ? undefined : type,
      });
      setWorksheets(data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [subject, type]);

  const handleClone = async (id: number) => {
    try {
      const cloned = await cloneWorksheet(id);
      navigate(`/worksheet/edit/${cloned.id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "복제 실패");
    }
  };

  const handleDelete = async (id: number, title: string) => {
    if (!confirm(`"${title}" 시험지를 삭제하시겠습니까?`)) return;
    try {
      await deleteWorksheetApi(id);
      setWorksheets((prev) => prev.filter((ws) => ws.id !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "삭제 실패");
    }
  };

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-xl font-bold text-gray-900">내 시험지</h1>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Subject */}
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

        {/* Type */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => setType(t.value)}
              className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap transition-colors ${
                type === t.value
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          불러오는 중...
        </div>
      ) : worksheets.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          시험지가 없습니다
        </div>
      ) : (
        <div className="space-y-3">
          {worksheets.map((ws) => (
            <div
              key={ws.id}
              className="bg-white rounded-xl border border-gray-200 p-4 hover:border-gray-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-4">
                <div
                  className="min-w-0 flex-1 cursor-pointer"
                  onClick={() => navigate(`/worksheet/edit/${ws.id}`)}
                >
                  <h3 className="text-sm font-medium text-gray-900 truncate">
                    {ws.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700">
                      {ws.subject}
                    </span>
                    <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600">
                      {typeLabels[ws.worksheet_type] ?? ws.worksheet_type}
                    </span>
                    {ws.grade && (
                      <span className="text-xs text-gray-500">{ws.grade}학년</span>
                    )}
                    <span className="text-xs text-gray-400">
                      {ws.total_points > 0 ? `${ws.total_points}점` : ""}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">
                    {new Date(ws.updated_at).toLocaleDateString("ko-KR", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                    {" 수정"}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigate(`/worksheet/edit/${ws.id}`)}
                    className="px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                  >
                    편집
                  </button>
                  <button
                    onClick={() => handleClone(ws.id)}
                    className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    복제
                  </button>
                  <button
                    onClick={() => handleDelete(ws.id, ws.title)}
                    className="px-3 py-1.5 text-xs font-medium text-red-500 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    삭제
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
