import { useEffect, useState } from "react";
import { fetchQuestion, type Question } from "../../api/questions.api";

const typeLabels: Record<string, string> = {
  objective: "객관식",
  subjective: "주관식",
  essay: "서술형",
  blank: "빈칸",
};

type Props = {
  questionId: number;
  onClose: () => void;
  /** Optional action buttons at bottom */
  actions?: React.ReactNode;
};

export default function QuestionPreviewModal({ questionId, onClose, actions }: Props) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"question" | "solution">("question");

  useEffect(() => {
    setLoading(true);
    fetchQuestion(questionId)
      .then(setQuestion)
      .catch(() => setQuestion(null))
      .finally(() => setLoading(false));
  }, [questionId]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const stars = question
    ? Array.from({ length: 5 }, (_, i) => i < question.difficulty_teacher)
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden mx-4 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-gray-900">문제 상세</h2>
            {question && (
              <span className="text-xs text-gray-400">#{question.id}</span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !question ? (
          <div className="flex-1 flex items-center justify-center py-16 text-sm text-gray-400">
            문제를 불러올 수 없습니다
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => setTab("question")}
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  tab === "question"
                    ? "text-blue-600 border-b-2 border-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                문제
              </button>
              <button
                onClick={() => setTab("solution")}
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  tab === "solution"
                    ? "text-blue-600 border-b-2 border-blue-600"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                해설
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {tab === "question" ? (
                <div className="space-y-4">
                  {/* Meta info */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {stars.map((filled, i) => (
                        <svg
                          key={i}
                          className={`w-4 h-4 ${filled ? "text-yellow-400" : "text-gray-200"}`}
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      ))}
                    </div>
                    <span className="px-2 py-0.5 text-xs font-medium rounded bg-blue-50 text-blue-700">
                      {typeLabels[question.question_type] ?? question.question_type}
                    </span>
                    {question.unit_name && (
                      <span className="text-xs text-gray-500">{question.unit_name}</span>
                    )}
                    {question.workbook_title && (
                      <span className="text-xs text-gray-400">{question.workbook_title}</span>
                    )}
                  </div>

                  {/* Tags */}
                  {question.tags && question.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {question.tags.map((tag) => (
                        <span
                          key={tag.id}
                          className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-600"
                        >
                          {tag.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Image */}
                  {question.content_image_key && (
                    <img
                      src={`/api/images/${question.content_image_key}`}
                      alt="문제 이미지"
                      className="max-w-full rounded-lg border border-gray-200"
                    />
                  )}

                  {/* Text */}
                  {question.content_text && (
                    <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                      {question.content_text}
                    </p>
                  )}

                  {/* Answer */}
                  {question.answer && (
                    <div className="mt-4 px-3 py-2 bg-green-50 rounded-lg">
                      <span className="text-xs font-medium text-green-700">정답: </span>
                      <span className="text-sm text-green-800">{question.answer}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {question.solution_image_key ? (
                    <img
                      src={`/api/images/${question.solution_image_key}`}
                      alt="해설 이미지"
                      className="max-w-full rounded-lg border border-gray-200"
                    />
                  ) : question.solution_text ? (
                    <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                      {question.solution_text}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-400 text-center py-8">
                      해설이 등록되지 않았습니다
                    </p>
                  )}

                  {question.answer && (
                    <div className="px-3 py-2 bg-green-50 rounded-lg">
                      <span className="text-xs font-medium text-green-700">정답: </span>
                      <span className="text-sm text-green-800">{question.answer}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            {actions && (
              <div className="px-5 py-3 border-t border-gray-200 flex justify-end gap-2">
                {actions}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
