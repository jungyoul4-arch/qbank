import { useState, useCallback } from "react";
import type { UnitTreeNode } from "../../api/units.api";

type Props = {
  nodes: UnitTreeNode[];
  /** Currently selected unit IDs */
  selectedIds: Set<number>;
  /** Called when selection changes */
  onSelectionChange: (ids: Set<number>) => void;
  /** Show question count per unit (optional, from exam stats) */
  questionCounts?: Map<number, number>;
  /** Allow per-unit count input (for auto-generate) */
  unitCountMode?: boolean;
  unitCounts?: Record<number, number>;
  onUnitCountChange?: (unitId: number, count: number) => void;
};

export default function UnitTreeSelect({
  nodes,
  selectedIds,
  onSelectionChange,
  questionCounts,
  unitCountMode,
  unitCounts,
  onUnitCountChange,
}: Props) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const toggleCollapse = useCallback((id: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Collect all descendant IDs of a node
  const getDescendantIds = useCallback((node: UnitTreeNode): number[] => {
    const ids: number[] = [node.id];
    for (const child of node.children) {
      ids.push(...getDescendantIds(child));
    }
    return ids;
  }, []);

  const toggleNode = useCallback(
    (node: UnitTreeNode) => {
      const ids = getDescendantIds(node);
      const next = new Set(selectedIds);
      const allSelected = ids.every((id) => next.has(id));

      if (allSelected) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      onSelectionChange(next);
    },
    [selectedIds, onSelectionChange, getDescendantIds]
  );

  const isChecked = useCallback(
    (node: UnitTreeNode): boolean => {
      const ids = getDescendantIds(node);
      return ids.every((id) => selectedIds.has(id));
    },
    [selectedIds, getDescendantIds]
  );

  const isIndeterminate = useCallback(
    (node: UnitTreeNode): boolean => {
      if (node.children.length === 0) return false;
      const ids = getDescendantIds(node);
      const count = ids.filter((id) => selectedIds.has(id)).length;
      return count > 0 && count < ids.length;
    },
    [selectedIds, getDescendantIds]
  );

  return (
    <div className="border border-gray-200 rounded-lg bg-white max-h-80 overflow-y-auto">
      {nodes.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-4">단원 데이터가 없습니다</p>
      ) : (
        <ul className="py-1">
          {nodes.map((node) => (
            <TreeNode
              key={node.id}
              node={node}
              depth={0}
              collapsed={collapsed}
              toggleCollapse={toggleCollapse}
              toggleNode={toggleNode}
              isChecked={isChecked}
              isIndeterminate={isIndeterminate}
              questionCounts={questionCounts}
              unitCountMode={unitCountMode}
              unitCounts={unitCounts}
              onUnitCountChange={onUnitCountChange}
              selectedIds={selectedIds}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type TreeNodeProps = {
  node: UnitTreeNode;
  depth: number;
  collapsed: Set<number>;
  toggleCollapse: (id: number) => void;
  toggleNode: (node: UnitTreeNode) => void;
  isChecked: (node: UnitTreeNode) => boolean;
  isIndeterminate: (node: UnitTreeNode) => boolean;
  questionCounts?: Map<number, number>;
  unitCountMode?: boolean;
  unitCounts?: Record<number, number>;
  onUnitCountChange?: (unitId: number, count: number) => void;
  selectedIds: Set<number>;
};

function TreeNode({
  node,
  depth,
  collapsed,
  toggleCollapse,
  toggleNode,
  isChecked,
  isIndeterminate,
  questionCounts,
  unitCountMode,
  unitCounts,
  onUnitCountChange,
  selectedIds,
}: TreeNodeProps) {
  const hasChildren = node.children.length > 0;
  const isOpen = !collapsed.has(node.id);
  const checked = isChecked(node);
  const indeterminate = isIndeterminate(node);
  const qCount = questionCounts?.get(node.id);

  const levelColors = [
    "font-bold text-gray-900",
    "font-semibold text-gray-700",
    "font-normal text-gray-600",
  ];

  return (
    <li>
      <div
        className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50 transition-colors"
        style={{ paddingLeft: `${depth * 20 + 8}px` }}
      >
        {/* Expand/collapse toggle */}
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

        {/* Checkbox */}
        <input
          type="checkbox"
          checked={checked}
          ref={(el) => {
            if (el) el.indeterminate = indeterminate;
          }}
          onChange={() => toggleNode(node)}
          className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
        />

        {/* Label */}
        <span className={`text-sm ${levelColors[depth] ?? "text-gray-600"} truncate`}>
          {node.name}
        </span>

        {/* Question count badge */}
        {qCount !== undefined && (
          <span className="text-xs text-gray-400 shrink-0 ml-1">({qCount})</span>
        )}

        {/* Per-unit count input (auto-generate mode) */}
        {unitCountMode && selectedIds.has(node.id) && node.children.length === 0 && (
          <input
            type="number"
            min={0}
            value={unitCounts?.[node.id] ?? ""}
            onChange={(e) => onUnitCountChange?.(node.id, Number(e.target.value) || 0)}
            placeholder="문항수"
            className="ml-auto w-16 px-1.5 py-0.5 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 shrink-0"
            onClick={(e) => e.stopPropagation()}
          />
        )}
      </div>

      {/* Children */}
      {hasChildren && isOpen && (
        <ul>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              collapsed={collapsed}
              toggleCollapse={toggleCollapse}
              toggleNode={toggleNode}
              isChecked={isChecked}
              isIndeterminate={isIndeterminate}
              questionCounts={questionCounts}
              unitCountMode={unitCountMode}
              unitCounts={unitCounts}
              onUnitCountChange={onUnitCountChange}
              selectedIds={selectedIds}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
