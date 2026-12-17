import { CategoryNode, MAX_LEVEL } from '../data-access/models';

/** A visible row of the category tree. */
export interface TreeRow {
  node: CategoryNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  first: boolean;
  last: boolean;
}

/** Every node of the tree, parents before their children, siblings by sequence. */
export function allNodes(nodes: readonly CategoryNode[]): CategoryNode[] {
  const out: CategoryNode[] = [];
  const walk = (list: readonly CategoryNode[]) =>
    [...list]
      .sort((a, b) => a.sequence - b.sequence)
      .forEach((n) => {
        out.push(n);
        walk(n.children);
      });
  walk(nodes);
  return out;
}

/** The rows to show: children of a collapsed node are hidden. */
export function visibleRows(
  nodes: readonly CategoryNode[],
  expanded: ReadonlySet<string>,
): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (list: readonly CategoryNode[], depth: number) => {
    const sorted = [...list].sort((a, b) => a.sequence - b.sequence);
    sorted.forEach((node, i) => {
      const open = expanded.has(node.id);
      rows.push({
        node,
        depth,
        hasChildren: node.children.length > 0,
        expanded: open,
        first: i === 0,
        last: i === sorted.length - 1,
      });
      if (open) walk(node.children, depth + 1);
    });
  };
  walk(nodes, 0);
  return rows;
}

/** Keeps the nodes that match the search (code or either name) and the parents of matches; a match keeps its
 * whole sub-tree. Inactive nodes go unless `showInactive`. */
export function filterTree(
  nodes: readonly CategoryNode[],
  term: string,
  showInactive: boolean,
): CategoryNode[] {
  const q = term.trim().toLowerCase();
  const matches = (n: CategoryNode) =>
    !q ||
    n.code.toLowerCase().includes(q) ||
    n.nameAr.toLowerCase().includes(q) ||
    n.nameEn.toLowerCase().includes(q);
  const walk = (list: readonly CategoryNode[], parentMatched: boolean): CategoryNode[] =>
    list
      .filter((n) => showInactive || n.isActive)
      .map((n) => {
        const self = parentMatched || matches(n);
        const children = walk(n.children, self);
        return self || children.length ? { ...n, children } : null;
      })
      .filter((n): n is CategoryNode => n !== null);
  return walk(nodes, false);
}

/** 1 for a node without children, 2 with children, 3 with grandchildren. */
export function subtreeHeight(node: CategoryNode): number {
  return 1 + Math.max(0, ...node.children.map(subtreeHeight));
}

/** Ids of the node and everything under it. */
export function subtreeIds(node: CategoryNode): Set<string> {
  const ids = new Set<string>([node.id]);
  node.children.forEach((c) => subtreeIds(c).forEach((id) => ids.add(id)));
  return ids;
}

/**
 * Why a node cannot be the new parent of `moving` (frontend.md §3.1): itself or one of its descendants (a cycle),
 * a parent so deep that the moved sub-tree would pass three levels, or an inactive parent. Null when it can.
 */
export function moveBlock(
  target: CategoryNode,
  moving: CategoryNode,
): 'self' | 'tooDeep' | 'inactive' | null {
  if (subtreeIds(moving).has(target.id)) return 'self';
  if (target.level + subtreeHeight(moving) > MAX_LEVEL) return 'tooDeep';
  return target.isActive ? null : 'inactive';
}

/** Finds a node by id anywhere in the tree. */
export function findNode(nodes: readonly CategoryNode[], id: string | null): CategoryNode | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return null;
}

/** The path of names from the top to the node, e.g. "Communication › Speech". */
export function pathOf(
  nodes: readonly CategoryNode[],
  id: string,
  name: (n: CategoryNode) => string,
): string {
  const path: string[] = [];
  const walk = (list: readonly CategoryNode[]): boolean =>
    list.some((n) => {
      path.push(name(n));
      if (n.id === id || walk(n.children)) return true;
      path.pop();
      return false;
    });
  walk(nodes);
  return path.join(' › ');
}
