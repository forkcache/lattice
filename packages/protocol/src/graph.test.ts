import { describe, expect, it } from 'vitest';
import { layoutGraph } from './graph';

describe('layoutGraph', () => {
  it('keeps a linear history on one lane', () => {
    const { rows, maxLane } = layoutGraph([
      { sha: 'a', parents: ['b'] },
      { sha: 'b', parents: ['c'] },
      { sha: 'c', parents: [] },
    ]);
    expect(maxLane).toBe(0);
    expect(rows.map((r) => r.lane)).toEqual([0, 0, 0]);
    expect(rows[0]!.lanesOut).toEqual(['b']);
    expect(rows[2]!.lanesOut).toEqual([]);
  });

  it('opens a second lane for a merge and collapses it at the fork point', () => {
    const { rows, maxLane } = layoutGraph([
      { sha: 'merge', parents: ['main1', 'feature1'] },
      { sha: 'main1', parents: ['base'] },
      { sha: 'feature1', parents: ['base'] },
      { sha: 'base', parents: [] },
    ]);
    expect(maxLane).toBe(1);
    expect(rows[0]!.isMerge).toBe(true);
    expect(rows[0]!.lane).toBe(0);
    expect(rows[0]!.parents).toEqual([
      { sha: 'main1', lane: 0 },
      { sha: 'feature1', lane: 1 },
    ]);
    expect(rows[1]!.lanesOut).toEqual(['base', 'feature1']);
    expect(rows[2]!.lane).toBe(1);
    expect(rows[2]!.lanesOut).toEqual(['base', 'base']);
    expect(rows[3]!.lane).toBe(0);
    expect(rows[3]!.incomingLanes).toEqual([0, 1]);
  });

  it('handles a commit that is not expected yet (root or filtered log)', () => {
    const { rows } = layoutGraph([{ sha: 'solo', parents: [] }]);
    expect(rows[0]!.lane).toBe(0);
    expect(rows[0]!.lanesIn).toEqual(['solo']);
    expect(rows[0]!.lanesOut).toEqual([]);
  });
});

describe('layoutGraph with parents outside the window', () => {
  it('does not reserve a lane for a parent that is never loaded', () => {
    const commits = Array.from({ length: 40 }, (_, index) => ({
      sha: `commit-${index}`,
      parents: [`missing-parent-${index}`],
    }));
    const layout = layoutGraph(commits);
    expect(layout.maxLane).toBeLessThan(4);
    expect(layout.rows.every((row) => row.parents.length === 1)).toBe(true);
  });
});

describe('layoutGraph at scale', () => {
  it('lays out 20,000 commits with merges inside the interaction budget', () => {
    const sha = (index: number) => (index + 1).toString(16).padStart(40, '0');
    const commits: { sha: string; parents: string[] }[] = [];
    for (let index = 0; index < 20_000; index++) {
      // Newest first: parents are older, so they appear later in the list.
      const parents =
        index + 1 >= 20_000
          ? []
          : index % 50 === 0 && index + 50 < 20_000
            ? [sha(index + 1), sha(index + 50)]
            : [sha(index + 1)];
      commits.push({ sha: sha(index), parents });
    }
    const started = performance.now();
    const layout = layoutGraph(commits);
    const elapsed = performance.now() - started;
    expect(layout.rows).toHaveLength(20_000);
    expect(layout.maxLane).toBeLessThan(12);
    // Generous budget: the regression this guards against took 13-36s.
    expect(elapsed).toBeLessThan(1000);
  });
});
