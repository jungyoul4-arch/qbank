import { useEffect, useState } from "react";
import {
  fetchUnitTree,
  createUnitApi,
  updateUnitApi,
  deleteUnitApi,
  type UnitTreeNode,
} from "../../api/units.api";
import { useAuthStore } from "../../stores/authStore";

const SUBJECTS = ["국어", "영어", "수학", "사회", "과학"] as const;

type EditingUnit = {
  id?: number;
  parent_id: number | null;
  subject: string;
  sub_subject: string | null;
  level: number;
  name: string;
  sort_order: number;
};

export default function UnitManagePage() {
  const teacher = useAuthStore((s) => s.teacher);
  const isAdmin = teacher?.role === "admin";

  const [subject, setSubject] = useState<string>("수학");
  const [tree, setTree] = useState<UnitTreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  // Form state
  const [editing, setEditing] = useState<EditingUnit | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchUnitTree(subject);
      setTree(data);
    } catch {
      setTree([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [subject]);

  const toggleCollapse = (id: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startAdd = (parentNode: UnitTreeNode | null) => {
    setEditing({
      parent_id: parentNode?.id ?? null,
      subject,
      sub_subject: null,
      level: parentNode ? parentNode.level + 1 : 1,
      name: "",
      sort_order: 0,
    });
    setError("");
  };

  const startEdit = (node: UnitTreeNode) => {
    setEditing({
      id: node.id,
      parent_id: node.parent_id,
      subject: node.subject,
      sub_subject: node.sub_subject,
      level: node.level,
      name: node.name,
      sort_order: node.sort_order,
    });
    setError("");
  };

  const handleSave = async () => {
    if (!editing || !editing.name.trim()) {
      setError("단원명을 입력해주세요");
      return;
    }

    setSaving(true);
    setError("");

    try {
      if (editing.id) {
        await updateUnitApi(editing.id, {
          name: editing.name.trim(),
          sort_order: editing.sort_order,
        });
      } else {
        await createUnitApi({
          parent_id: editing.parent_id,
          subject: editing.subject,
          sub_subject: editing.sub_subject,
          level: editing.level,
          name: editing.name.trim(),
          sort_order: editing.sort_order,
        });
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (node: UnitTreeNode) => {
    const childCount = countDescendants(node);
    const msg = childCount > 0
      ? `"${node.name}" 및 하위 ${childCount}개 단원을 삭제하시겠습니까?`
      : `"${node.name}" 단원을 삭제하시겠습니까?`;

    if (!confirm(msg)) return;

    try {
      await deleteUnitApi(node.id);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "삭제 실패");
    }
  };

  const countDescendants = (node: UnitTreeNode): number => {
    let count = node.children.length;
    for (const child of node.children) {
      count += countDescendants(child);
    }
    return count;
  };

  const levelLabels: Record<number, string> = { 1: "대단원", 2: "중단원", 3: "소단원" };

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">단원 관리</h1>
        {isAdmin && (
          <button
            onClick={() => startAdd(null)}
            className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            + 대단원 추가
          </button>
        )}
      </div>

      {/* Subject tabs */}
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

      {/* Inline edit form */}
      {editing && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <p className="text-sm font-semibold text-blue-800">
            {editing.id ? "단원 수정" : `${levelLabels[editing.level] ?? "단원"} 추가`}
            {editing.parent_id && (
              <span className="font-normal text-blue-600 ml-2">
                (상위 ID: {editing.parent_id})
              </span>
            )}
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="단원명"
              autoFocus
              className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSave();
                if (e.key === "Escape") setEditing(null);
              }}
            />
            <input
              type="number"
              value={editing.sort_order}
              onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
              placeholder="순서"
              className="w-20 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {saving ? "저장 중..." : "저장"}
            </button>
            <button
              onClick={() => setEditing(null)}
              className="px-3 py-1.5 text-sm text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              취소
            </button>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      )}

      {/* Tree */}
      {loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          불러오는 중...
        </div>
      ) : tree.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
          등록된 단원이 없습니다
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {tree.map((node) => (
            <UnitNode
              key={node.id}
              node={node}
              depth={0}
              collapsed={collapsed}
              toggleCollapse={toggleCollapse}
              isAdmin={isAdmin}
              onAdd={startAdd}
              onEdit={startEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type UnitNodeProps = {
  node: UnitTreeNode;
  depth: number;
  collapsed: Set<number>;
  toggleCollapse: (id: number) => void;
  isAdmin: boolean;
  onAdd: (parent: UnitTreeNode) => void;
  onEdit: (node: UnitTreeNode) => void;
  onDelete: (node: UnitTreeNode) => void;
};

function UnitNode({
  node,
  depth,
  collapsed,
  toggleCollapse,
  isAdmin,
  onAdd,
  onEdit,
  onDelete,
}: UnitNodeProps) {
  const hasChildren = node.children.length > 0;
  const isOpen = !collapsed.has(node.id);
  const canAddChild = node.level < 3;

  const bgColors = ["bg-gray-50", "bg-white", "bg-white"];
  const textStyles = [
    "text-sm font-bold text-gray-900",
    "text-sm font-semibold text-gray-700",
    "text-sm text-gray-600",
  ];
  const levelBadge = ["bg-blue-100 text-blue-700", "bg-green-100 text-green-700", "bg-gray-100 text-gray-500"];

  return (
    <>
      <div
        className={`flex items-center gap-2 px-3 py-2.5 ${bgColors[depth] ?? "bg-white"} hover:bg-gray-100 transition-colors`}
        style={{ paddingLeft: `${depth * 24 + 12}px` }}
      >
        {/* Expand/collapse */}
        {hasChildren ? (
          <button
            onClick={() => toggleCollapse(node.id)}
            className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 shrink-0"
          >
            <svg
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        {/* Level badge */}
        <span className={`inline-flex px-1.5 py-0.5 text-[10px] font-medium rounded ${levelBadge[depth] ?? "bg-gray-100 text-gray-500"} shrink-0`}>
          L{node.level}
        </span>

        {/* Name */}
        <span className={`${textStyles[depth] ?? "text-sm text-gray-600"} truncate`}>
          {node.name}
        </span>

        {/* Sort order */}
        <span className="text-[10px] text-gray-300 shrink-0">#{node.sort_order}</span>

        {/* Admin actions */}
        {isAdmin && (
          <div className="ml-auto flex items-center gap-1 shrink-0">
            {canAddChild && (
              <button
                onClick={() => onAdd(node)}
                className="px-2 py-0.5 text-[11px] text-blue-600 hover:bg-blue-50 rounded transition-colors"
                title="하위 단원 추가"
              >
                +하위
              </button>
            )}
            <button
              onClick={() => onEdit(node)}
              className="px-2 py-0.5 text-[11px] text-gray-500 hover:bg-gray-100 rounded transition-colors"
            >
              수정
            </button>
            <button
              onClick={() => onDelete(node)}
              className="px-2 py-0.5 text-[11px] text-red-500 hover:bg-red-50 rounded transition-colors"
            >
              삭제
            </button>
          </div>
        )}
      </div>

      {/* Children */}
      {hasChildren && isOpen &&
        node.children.map((child) => (
          <UnitNode
            key={child.id}
            node={child}
            depth={depth + 1}
            collapsed={collapsed}
            toggleCollapse={toggleCollapse}
            isAdmin={isAdmin}
            onAdd={onAdd}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
    </>
  );
}
