import { CategoryNode } from '../data-access/models';
import { allNodes, filterTree, moveBlock, pathOf, subtreeHeight, visibleRows } from './tree';

const node = (
  id: string,
  level: number,
  children: CategoryNode[] = [],
  isActive = true,
): CategoryNode => ({
  id,
  parentId: null,
  level,
  code: id.toUpperCase(),
  nameAr: `ف ${id}`,
  nameEn: `Cat ${id}`,
  sequence: Number(id.replace(/\D/g, '') || 0),
  isActive,
  diagnosisCount: 0,
  children,
  diagnoses: [],
});

// a1 › b1 › c1, a1 › b2, a2 (inactive)
const tree = (): CategoryNode[] => [
  node('a1', 1, [node('b1', 2, [node('c1', 3)]), node('b2', 2)]),
  node('a2', 1, [], false),
];

describe('category tree helpers', () => {
  it('lists every node parents first', () => {
    expect(allNodes(tree()).map((n) => n.id)).toEqual(['a1', 'b1', 'c1', 'b2', 'a2']);
  });

  it('shows the children of expanded nodes only', () => {
    expect(visibleRows(tree(), new Set()).map((r) => r.node.id)).toEqual(['a1', 'a2']);
    const rows = visibleRows(tree(), new Set(['a1']));
    expect(rows.map((r) => [r.node.id, r.depth])).toEqual([
      ['a1', 0],
      ['b1', 1],
      ['b2', 1],
      ['a2', 0],
    ]);
    expect(rows[1].first && !rows[1].last && rows[2].last).toBe(true);
  });

  it('keeps the parents of a match and hides inactive nodes unless asked', () => {
    expect(allNodes(filterTree(tree(), 'c1', true)).map((n) => n.id)).toEqual(['a1', 'b1', 'c1']);
    expect(allNodes(filterTree(tree(), '', false)).map((n) => n.id)).toEqual([
      'a1',
      'b1',
      'c1',
      'b2',
    ]);
    expect(allNodes(filterTree(tree(), 'CAT A1', true)).map((n) => n.id)).toEqual([
      'a1',
      'b1',
      'c1',
      'b2',
    ]);
  });

  it('blocks a move under itself, its sub-tree or too deep', () => {
    const [a1, a2] = tree();
    const [b1, b2] = a1.children;
    expect(subtreeHeight(a1)).toBe(3);
    expect(moveBlock(b1, a1)).toBe('self');
    expect(moveBlock(a2, a1)).toBe('tooDeep');
    expect(moveBlock(a2, b2)).toBe('inactive');
    expect(moveBlock(a1, b2)).toBeNull();
    expect(moveBlock(b2, b1)).toBe('tooDeep');
    expect(moveBlock(b2, b1.children[0])).toBeNull();
  });

  it('names the path from the top', () => {
    expect(pathOf(tree(), 'c1', (n) => n.nameEn)).toBe('Cat a1 › Cat b1 › Cat c1');
  });
});
