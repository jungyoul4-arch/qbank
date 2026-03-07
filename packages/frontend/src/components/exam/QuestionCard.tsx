import type { Question } from "../../api/questions.api";

const typeLabels: Record<string, string> = {
  objective: "객관식",
  subjective: "주관식",
  essay: "서술형",
  blank: "빈칸",
};

type Props = {
  question: Question;
  onClick?: () => void;
  /** Render action button at bottom-right */
  action?: React.ReactNode;
};

export default function QuestionCard({ question, onClick, action }: Props) {
  const stars = Array.from({ length: 5 }, (_, i) => i < question.difficulty_teacher);

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl border border-gray-200 overflow-hidden transition-all ${
        onClick ? "cursor-pointer hover:border-blue-300 hover:shadow-sm" : ""
      }`}
    >
      {/* Thumbnail area */}
      <div className="aspect-[4/3] bg-gray-50 flex items-center justify-center p-3 border-b border-gray-100">
        {question.content_image_key ? (
          <img
            src={`/api/images/${question.content_image_key}`}
            alt="문제 이미지"
            className="max-h-full max-w-full object-contain"
            loading="lazy"
          />
        ) : question.content_text ? (
          <p className="text-xs text-gray-600 line-clamp-6 leading-relaxed">
            {question.content_text}
          </p>
        ) : (
          <span className="text-xs text-gray-300">이미지 없음</span>
        )}
      </div>

      {/* Meta */}
      <div className="px-3 py-2.5 space-y-1.5">
        {/* Difficulty stars */}
        <div className="flex items-center gap-0.5">
          {stars.map((filled, i) => (
            <svg
              key={i}
              className={`w-3.5 h-3.5 ${filled ? "text-yellow-400" : "text-gray-200"}`}
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          ))}
        </div>

        {/* Type + Unit */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex px-1.5 py-0.5 text-[10px] font-medium rounded bg-blue-50 text-blue-700">
            {typeLabels[question.question_type] ?? question.question_type}
          </span>
          {question.unit_name && (
            <span className="text-[11px] text-gray-500 truncate">{question.unit_name}</span>
          )}
        </div>

        {/* Source */}
        {question.workbook_title && (
          <p className="text-[10px] text-gray-400 truncate">{question.workbook_title}</p>
        )}

        {/* Action */}
        {action && <div className="pt-1">{action}</div>}
      </div>
    </div>
  );
}
