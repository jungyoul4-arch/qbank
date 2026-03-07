import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { bulkCreateQuestions } from "../../api/questions.api";
import { fetchWorkbooks, type Workbook } from "../../api/workbooks.api";
import { fetchUnitTree, type UnitTreeNode } from "../../api/units.api";
import { fetchTags, type Tag } from "../../api/tags.api";

type ParsedRow = {
  row: number;
  workbook_id: number;
  unit_id: number;
  question_number: string;
  question_type: string;
  difficulty_teacher: number;
  answer: string;
  tag_ids: number[];
  errors: string[];
};

export default function QuestionBulkUploadPage() {
  const navigate = useNavigate();

  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [units, setUnits] = useState<UnitTreeNode[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  const [csvText, setCsvText] = useState("");
  const [parsed, setParsed] = useState<ParsedRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ created: number; errors: string[] } | null>(null);

  useEffect(() => {
    fetchWorkbooks().then(setWorkbooks).catch(() => {});
    fetchTags().then(setTags).catch(() => {});
  }, []);

  // Load all units (all subjects)
  useEffect(() => {
    fetchUnitTree().then(setUnits).catch(() => setUnits([]));
  }, []);

  const allUnitsFlat = flattenAllUnits(units);
  const unitByPath = buildUnitPathMap(units);

  const handleParse = () => {
    const lines = csvText.trim().split("\n").filter((l) => l.trim());
    if (lines.length === 0) return;

    // Skip header if it starts with "workbook_id"
    const startIdx = lines[0].toLowerCase().includes("workbook_id") ? 1 : 0;

    const rows: ParsedRow[] = [];
    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const errors: string[] = [];

      const workbook_id = parseInt(cols[0]);
      if (!workbook_id || !workbooks.find((w) => w.id === workbook_id)) {
        errors.push(`문제집 ID '${cols[0]}' 없음`);
      }

      const question_number = cols[1] || "";

      // Unit: try ID first, then path
      let unit_id = 0;
      const unitValue = cols[2] || "";
      if (/^\d+$/.test(unitValue)) {
        unit_id = parseInt(unitValue);
        if (!allUnitsFlat.find((u) => u.id === unit_id)) {
          errors.push(`단원 ID '${unitValue}' 없음`);
        }
      } else if (unitValue.includes(">")) {
        const leafName = unitValue.split(">").pop()?.trim() ?? "";
        const found = unitByPath.get(unitValue) ?? allUnitsFlat.find((u) => u.name === leafName);
        if (found) {
          unit_id = found.id;
        } else {
          errors.push(`단원 경로 '${unitValue}' 없음`);
        }
      } else if (unitValue) {
        const found = allUnitsFlat.find((u) => u.name === unitValue);
        if (found) {
          unit_id = found.id;
        } else {
          errors.push(`단원 '${unitValue}' 없음`);
        }
      } else {
        errors.push("단원 없음");
      }

      const difficulty_teacher = parseInt(cols[3]);
      if (!difficulty_teacher || difficulty_teacher < 1 || difficulty_teacher > 5) {
        errors.push(`난이도 '${cols[3]}' 유효하지 않음 (1~5)`);
      }

      const question_type = cols[4] || "objective";
      if (!["objective", "subjective", "essay", "blank"].includes(question_type)) {
        errors.push(`유형 '${question_type}' 유효하지 않음`);
      }

      const answer = cols[5] || "";

      // Tags: semicolon-separated names
      const tagNames = (cols[6] || "").split(";").map((t) => t.trim()).filter(Boolean);
      const tag_ids: number[] = [];
      for (const name of tagNames) {
        const found = tags.find((t) => t.name === name);
        if (found) {
          tag_ids.push(found.id);
        } else {
          errors.push(`태그 '${name}' 없음`);
        }
      }

      rows.push({
        row: i + 1,
        workbook_id: workbook_id || 0,
        unit_id,
        question_number,
        question_type,
        difficulty_teacher: difficulty_teacher || 3,
        answer,
        tag_ids,
        errors,
      });
    }

    setParsed(rows);
    setResult(null);
  };

  const hasErrors = parsed.some((r) => r.errors.length > 0);
  const validRows = parsed.filter((r) => r.errors.length === 0);

  const handleUpload = async () => {
    if (validRows.length === 0) return;
    setUploading(true);
    setResult(null);

    try {
      const res = await bulkCreateQuestions(
        validRows.map((r) => ({
          workbook_id: r.workbook_id,
          unit_id: r.unit_id,
          question_number: r.question_number || undefined,
          question_type: r.question_type,
          difficulty_teacher: r.difficulty_teacher,
          answer: r.answer || undefined,
          tag_ids: r.tag_ids.length > 0 ? r.tag_ids : undefined,
        }))
      );
      setResult(res);
    } catch (err) {
      setResult({ created: 0, errors: [err instanceof Error ? err.message : "업로드 실패"] });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">문제 일괄 등록</h1>
        <button
          onClick={() => navigate("/admin/questions")}
          className="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          목록으로
        </button>
      </div>

      {/* CSV format guide */}
      <div className="bg-gray-50 rounded-xl border border-gray-200 p-4 text-xs text-gray-600 space-y-1">
        <p className="font-semibold text-gray-800">CSV 형식</p>
        <code className="block bg-white px-2 py-1 rounded border text-[11px]">
          workbook_id, question_number, unit_path, difficulty, question_type, answer, tags
        </code>
        <p>
          예: <code className="bg-white px-1 rounded">1, p.12 #1, 다항식&gt;다항식의연산&gt;덧셈과뺄셈, 3, objective, 3, 빈출;필출</code>
        </p>
        <p>단원: ID 또는 경로(대단원&gt;중단원&gt;소단원), 태그: 세미콜론(;) 구분</p>
      </div>

      {/* CSV input */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">CSV 데이터</label>
        <textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={8}
          placeholder="CSV 데이터를 붙여넣으세요"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
        />
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleParse}
            disabled={!csvText.trim()}
            className="px-4 py-2 text-sm font-medium bg-gray-800 text-white rounded-lg hover:bg-gray-900 disabled:opacity-50 transition-colors"
          >
            검증
          </button>
          <label className="px-4 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 cursor-pointer transition-colors">
            CSV 파일 불러오기
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setCsvText(reader.result as string);
                reader.readAsText(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Validation results */}
      {parsed.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <p className="text-sm font-semibold text-gray-900">
              검증 결과: 총 {parsed.length}행
            </p>
            <span className="text-xs text-green-600">{validRows.length}개 정상</span>
            {hasErrors && (
              <span className="text-xs text-red-600">
                {parsed.length - validRows.length}개 오류
              </span>
            )}
          </div>

          {/* Error rows */}
          {hasErrors && (
            <div className="bg-red-50 rounded-lg border border-red-200 p-3 space-y-1 max-h-40 overflow-y-auto">
              {parsed
                .filter((r) => r.errors.length > 0)
                .map((r) => (
                  <p key={r.row} className="text-xs text-red-700">
                    <span className="font-semibold">행 {r.row}:</span>{" "}
                    {r.errors.join(", ")}
                  </p>
                ))}
            </div>
          )}

          {/* Upload button */}
          <button
            onClick={handleUpload}
            disabled={uploading || validRows.length === 0}
            className="px-6 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {uploading ? "업로드 중..." : `${validRows.length}개 문제 등록`}
          </button>
        </div>
      )}

      {/* Upload result */}
      {result && (
        <div
          className={`rounded-lg border p-4 ${
            result.errors.length === 0
              ? "bg-green-50 border-green-200"
              : "bg-yellow-50 border-yellow-200"
          }`}
        >
          <p className="text-sm font-semibold">
            {result.created}개 등록 완료
            {result.errors.length > 0 && `, ${result.errors.length}개 오류`}
          </p>
          {result.errors.length > 0 && (
            <div className="mt-2 space-y-0.5">
              {result.errors.map((err, i) => (
                <p key={i} className="text-xs text-red-600">{err}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function flattenAllUnits(
  nodes: UnitTreeNode[],
  result: { id: number; name: string; level: number }[] = []
): { id: number; name: string; level: number }[] {
  for (const node of nodes) {
    result.push({ id: node.id, name: node.name, level: node.level });
    flattenAllUnits(node.children, result);
  }
  return result;
}

function buildUnitPathMap(
  nodes: UnitTreeNode[],
  parentPath = "",
  map = new Map<string, { id: number; name: string }>()
): Map<string, { id: number; name: string }> {
  for (const node of nodes) {
    const path = parentPath ? `${parentPath}>${node.name}` : node.name;
    map.set(path, { id: node.id, name: node.name });
    buildUnitPathMap(node.children, path, map);
  }
  return map;
}
