import { useCallback } from "react";

type Props = {
  /** { easy, normal, hard } — must sum to 100 */
  value: { easy: number; normal: number; hard: number };
  onChange: (value: { easy: number; normal: number; hard: number }) => void;
};

const LABELS = [
  { key: "easy" as const, label: "쉬움 (1~2)", color: "bg-green-500", track: "accent-green-500" },
  { key: "normal" as const, label: "보통 (3)", color: "bg-yellow-500", track: "accent-yellow-500" },
  { key: "hard" as const, label: "어려움 (4~5)", color: "bg-red-500", track: "accent-red-500" },
];

export default function DifficultySlider({ value, onChange }: Props) {
  const handleChange = useCallback(
    (key: "easy" | "normal" | "hard", newVal: number) => {
      const others = LABELS.filter((l) => l.key !== key).map((l) => l.key);
      const remaining = 100 - newVal;
      const otherSum = value[others[0]] + value[others[1]];

      let a: number, b: number;
      if (otherSum === 0) {
        a = Math.round(remaining / 2);
        b = remaining - a;
      } else {
        a = Math.round((value[others[0]] / otherSum) * remaining);
        b = remaining - a;
      }

      onChange({
        ...value,
        [key]: newVal,
        [others[0]]: Math.max(0, a),
        [others[1]]: Math.max(0, b),
      });
    },
    [value, onChange]
  );

  return (
    <div className="space-y-3">
      {/* Visual bar */}
      <div className="flex h-6 rounded-lg overflow-hidden border border-gray-200">
        {LABELS.map(({ key, color }) =>
          value[key] > 0 ? (
            <div
              key={key}
              className={`${color} flex items-center justify-center text-[10px] font-bold text-white transition-all`}
              style={{ width: `${value[key]}%` }}
            >
              {value[key]}%
            </div>
          ) : null
        )}
      </div>

      {/* Sliders */}
      {LABELS.map(({ key, label, track }) => (
        <div key={key} className="flex items-center gap-3">
          <span className="text-sm text-gray-600 w-24 shrink-0">{label}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value[key]}
            onChange={(e) => handleChange(key, Number(e.target.value))}
            className={`flex-1 ${track}`}
          />
          <span className="text-sm font-semibold text-gray-900 w-12 text-right">
            {value[key]}%
          </span>
        </div>
      ))}
    </div>
  );
}
