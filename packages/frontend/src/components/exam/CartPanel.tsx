import type { Question } from "../../api/questions.api";

type CartItem = Question;

type Props = {
  items: CartItem[];
  onRemove: (questionId: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onClear: () => void;
  onSubmit: () => void;
  submitting?: boolean;
};

const typeLabels: Record<string, string> = {
  objective: "객관식",
  subjective: "주관식",
  essay: "서술형",
  blank: "빈칸",
};

export default function CartPanel({
  items,
  onRemove,
  onMove,
  onClear,
  onSubmit,
  submitting,
}: Props) {
  // Difficulty distribution
  const diffDist = items.reduce<Record<string, number>>((acc, q) => {
    const bucket =
      q.difficulty_teacher <= 2 ? "쉬움" : q.difficulty_teacher === 3 ? "보통" : "어려움";
    acc[bucket] = (acc[bucket] ?? 0) + 1;
    return acc;
  }, {});

  // Unit distribution
  const unitDist = items.reduce<Record<string, number>>((acc, q) => {
    const name = q.unit_name ?? "미분류";
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full bg-white rounded-xl border border-gray-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
        <h2 className="text-sm font-bold text-gray-900">
          장바구니 <span className="text-blue-600">({items.length})</span>
        </h2>
        {items.length > 0 && (
          <button
            onClick={onClear}
            className="text-xs text-red-500 hover:text-red-700 transition-colors"
          >
            전체 삭제
          </button>
        )}
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
        {items.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">
            문제를 선택해주세요
          </p>
        ) : (
          items.map((item, index) => (
            <div key={item.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50">
              {/* Order number */}
              <span className="w-6 h-6 flex items-center justify-center rounded-full bg-gray-100 text-[10px] font-bold text-gray-500 shrink-0">
                {index + 1}
              </span>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-800 truncate">
                  {item.content_text
                    ? item.content_text.slice(0, 40) + (item.content_text.length > 40 ? "..." : "")
                    : `문제 #${item.id}`}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] text-gray-400">
                    {"★".repeat(item.difficulty_teacher)}
                  </span>
                  <span className="text-[10px] text-gray-400">
                    {typeLabels[item.question_type] ?? item.question_type}
                  </span>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => onMove(index, -1)}
                  disabled={index === 0}
                  className="p-1 text-gray-300 hover:text-gray-500 disabled:opacity-30"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                  </svg>
                </button>
                <button
                  onClick={() => onMove(index, 1)}
                  disabled={index === items.length - 1}
                  className="p-1 text-gray-300 hover:text-gray-500 disabled:opacity-30"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <button
                  onClick={() => onRemove(item.id)}
                  className="p-1 text-red-300 hover:text-red-500"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Summary + Submit */}
      {items.length > 0 && (
        <div className="border-t border-gray-200 px-4 py-3 space-y-2">
          {/* Difficulty distribution */}
          <div className="flex items-center gap-2 text-[10px]">
            <span className="text-gray-400">난이도:</span>
            {Object.entries(diffDist).map(([bucket, count]) => (
              <span key={bucket} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                {bucket} {count}
              </span>
            ))}
          </div>

          {/* Unit distribution */}
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="text-gray-400 shrink-0">단원:</span>
            {Object.entries(unitDist).map(([name, count]) => (
              <span key={name} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 truncate max-w-[120px]">
                {name} {count}
              </span>
            ))}
          </div>

          <button
            onClick={onSubmit}
            disabled={submitting}
            className="w-full py-2.5 text-sm font-bold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {submitting ? "생성 중..." : "편집기로 이동"}
          </button>
        </div>
      )}
    </div>
  );
}
