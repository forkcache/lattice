import { useMemo, useState, type MouseEvent } from 'react';
import { Icon, type IconName } from './Icon';

export interface TreeNode {
  id: string;
  label: string;
  icon?: IconName;
  iconColor?: string;
  children?: TreeNode[];
  meta?: string;
  desc?: string;
  badge?: string;
  title?: string;
}

interface FlatRow {
  node: TreeNode;
  depth: number;
  hasChildren: boolean;
}

export function Tree({
  nodes,
  selectedId,
  onSelect,
  onDoubleClick,
  onContextMenu,
  defaultExpanded = [],
  emptyLabel = 'Nothing here',
}: {
  nodes: TreeNode[];
  selectedId?: string | null;
  onSelect?: (node: TreeNode) => void;
  onDoubleClick?: (node: TreeNode) => void;
  onContextMenu?: (node: TreeNode, event: MouseEvent) => void;
  defaultExpanded?: string[];
  emptyLabel?: string;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpanded));

  const rows = useMemo(() => {
    const out: FlatRow[] = [];
    const walk = (items: TreeNode[], depth: number) => {
      for (const node of items) {
        const hasChildren = !!node.children && node.children.length > 0;
        out.push({ node, depth, hasChildren });
        if (hasChildren && expanded.has(node.id)) walk(node.children!, depth + 1);
      }
    };
    walk(nodes, 0);
    return out;
  }, [nodes, expanded]);

  const toggle = (node: TreeNode) => {
    if (!node.children?.length) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(node.id)) next.delete(node.id);
      else next.add(node.id);
      return next;
    });
  };

  if (nodes.length === 0) {
    return <div className="lat-empty">{emptyLabel}</div>;
  }

  return (
    <div className="lat-tree" role="tree">
      {rows.map(({ node, depth, hasChildren }) => {
        const isExpanded = expanded.has(node.id);
        const selected = node.id === selectedId;
        return (
          <div
            key={node.id}
            role="treeitem"
            aria-selected={selected}
            aria-expanded={hasChildren ? isExpanded : undefined}
            className={`lat-tree-row ${selected ? 'selected' : ''}`}
            style={{ paddingLeft: 5 + depth * 14 }}
            title={node.title ?? node.label}
            onClick={() => onSelect?.(node)}
            onDoubleClick={() => {
              if (hasChildren) toggle(node);
              onDoubleClick?.(node);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              onSelect?.(node);
              onContextMenu?.(node, event);
            }}
          >
            <span
              className="chev"
              onClick={(event) => {
                event.stopPropagation();
                toggle(node);
              }}
            >
              {hasChildren && <Icon name={isExpanded ? 'chevron-down' : 'chevron-right'} size={12} />}
            </span>
            {node.icon && (
              <Icon
                name={node.icon}
                size={14}
                style={node.iconColor ? { color: node.iconColor } : undefined}
              />
            )}
            <span className="label">{node.label}</span>
            {node.desc && <span className="desc">{node.desc}</span>}
            {node.badge && <span className="badge">{node.badge}</span>}
            {node.meta && <span className="meta">{node.meta}</span>}
          </div>
        );
      })}
    </div>
  );
}
