export interface GraphParentEdge {
  sha: string;
  lane: number;
}

export interface GraphRow {
  sha: string;
  lane: number;
  lanesIn: (string | null)[];
  lanesOut: (string | null)[];
  parents: GraphParentEdge[];
  /** Lanes that were waiting for this commit and therefore converge into its dot. */
  incomingLanes: number[];
  isMerge: boolean;
}

export interface GraphLayout {
  rows: GraphRow[];
  maxLane: number;
}

/**
 * Assigns graph lanes to commits ordered newest-first (topological order, parents after
 * children). This is intentionally a pure function: the webview layout and the tests use
 * exactly the same lane assignment.
 */
export function layoutGraph(commits: { sha: string; parents: string[] }[]): GraphLayout {
  const lanes: (string | null)[] = [];
  const rows: GraphRow[] = [];
  let maxLane = 0;
  // Parents outside the loaded window (shallow clones, filtered views) never
  // arrive to clear their lane; reserving one for them would grow the graph
  // without bound and make layout quadratic on large histories.
  const known = new Set(commits.map((commit) => commit.sha));

  for (const commit of commits) {
    const incomingLanes: number[] = [];
    for (let i = 0; i < lanes.length; i++) if (lanes[i] === commit.sha) incomingLanes.push(i);

    let lane = incomingLanes[0];
    if (lane === undefined) {
      const free = lanes.indexOf(null);
      if (free === -1) {
        lane = lanes.length;
        lanes.push(commit.sha);
      } else {
        lane = free;
        lanes[free] = commit.sha;
      }
    }

    const lanesIn = [...lanes];

    for (const i of incomingLanes) lanes[i] = null;
    lanes[lane] = null;

    const parents: GraphParentEdge[] = [];

    commit.parents.forEach((sha, index) => {
      const present = known.has(sha);
      let target = lanes.indexOf(sha);
      if (index === 0) {
        // The first parent keeps the commit's own lane so straight histories stay straight.
        target = lane;
        if (present) lanes[lane] = sha;
      } else if (target === -1) {
        if (present) {
          const free = lanes.indexOf(null);
          if (free === -1) {
            target = lanes.length;
            lanes.push(sha);
          } else {
            target = free;
            lanes[free] = sha;
          }
        } else {
          // Draw the stub edge without reserving a lane for a commit we do not have.
          target = lane;
        }
      }
      parents.push({ sha, lane: target });
    });

    if (commit.parents.length === 0) lanes[lane] = null;

    // Trim trailing null lanes so the drawing does not grow forever on wide histories.
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop();

    const rowLane = Math.max(lane, ...incomingLanes.filter((i) => i !== lane));
    maxLane = Math.max(maxLane, rowLane, ...parents.map((p) => p.lane), lanes.length - 1);

    rows.push({
      sha: commit.sha,
      lane,
      lanesIn,
      lanesOut: [...lanes],
      parents,
      incomingLanes,
      isMerge: commit.parents.length > 1,
    });
  }

  return { rows, maxLane: Math.max(0, maxLane) };
}
