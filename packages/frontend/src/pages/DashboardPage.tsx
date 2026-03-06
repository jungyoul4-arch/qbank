import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/authStore";
import { api } from "../api/client";

type Workbook = {
  id: number;
  title: string;
  subject: string;
  total_questions: number;
};

type Worksheet = {
  id: number;
  title: string;
  worksheet_type: string;
  subject: string;
  created_at: string;
};

const examCards = [
  {
    type: "test1",
    label: "Test 1",
    desc: "1차 시험지 출제",
    color: "bg-blue-600 hover:bg-blue-700",
  },
  {
    type: "test2",
    label: "Test 2",
    desc: "2차 시험지 출제",
    color: "bg-indigo-600 hover:bg-indigo-700",
  },
  {
    type: "homework",
    label: "과제물",
    desc: "과제용 시험지 출제",
    color: "bg-violet-600 hover:bg-violet-700",
  },
];

const typeLabels: Record<string, string> = {
  test1: "Test 1",
  test2: "Test 2",
  homework: "과제물",
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const teacher = useAuthStore((s) => s.teacher);
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [worksheets, setWorksheets] = useState<Worksheet[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<Workbook[]>("/workbooks").catch(() => []),
      api<Worksheet[]>("/worksheets").catch(() => []),
    ]).then(([wb, ws]) => {
      setWorkbooks(wb);
      setWorksheets(Array.isArray(ws) ? ws.slice(0, 5) : []);
      setLoading(false);
    });
  }, []);

  const totalQuestions = workbooks.reduce((sum, wb) => sum + wb.total_questions, 0);

  // Group workbooks by subject
  const subjectCounts = workbooks.reduce<Record<string, { books: number; questions: number }>>(
    (acc, wb) => {
      if (!acc[wb.subject]) acc[wb.subject] = { books: 0, questions: 0 };
      acc[wb.subject].books++;
      acc[wb.subject].questions += wb.total_questions;
      return acc;
    },
    {}
  );

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Greeting */}
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          {teacher?.name} 선생님, 안녕하세요
        </h1>
        <p className="text-sm text-gray-500 mt-1">어떤 시험지를 만들까요?</p>
      </div>

      {/* Quick Exam Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {examCards.map((card) => (
          <button
            key={card.type}
            onClick={() => navigate(`/exam/auto?type=${card.type}`)}
            className={`${card.color} text-white rounded-xl p-6 text-left transition-colors`}
          >
            <h2 className="text-lg font-bold">{card.label}</h2>
            <p className="text-sm text-white/80 mt-1">{card.desc}</p>
          </button>
        ))}
      </div>

      {/* Recent Worksheets */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-900">최근 시험지</h2>
          <button
            onClick={() => navigate("/worksheets")}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            전체 보기
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
            불러오는 중...
          </div>
        ) : worksheets.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
            아직 만든 시험지가 없습니다
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {worksheets.map((ws) => (
              <div
                key={ws.id}
                onClick={() => navigate(`/worksheet/edit/${ws.id}`)}
                className="flex items-center justify-between px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{ws.title}</p>
                  <p className="text-xs text-gray-500">
                    {ws.subject} · {typeLabels[ws.worksheet_type] ?? ws.worksheet_type}
                  </p>
                </div>
                <span className="text-xs text-gray-400 shrink-0 ml-4">
                  {new Date(ws.created_at).toLocaleDateString("ko-KR")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Workbook Summary */}
      <section>
        <h2 className="text-base font-semibold text-gray-900 mb-3">문제집 현황</h2>

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
            불러오는 중...
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Total */}
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">전체 문제집</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{workbooks.length}</p>
              <p className="text-xs text-gray-400 mt-1">총 {totalQuestions}문항</p>
            </div>

            {/* By subject */}
            {Object.entries(subjectCounts).map(([subject, counts]) => (
              <div key={subject} className="bg-white rounded-xl border border-gray-200 p-4">
                <p className="text-xs text-gray-500">{subject}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{counts.books}</p>
                <p className="text-xs text-gray-400 mt-1">{counts.questions}문항</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
