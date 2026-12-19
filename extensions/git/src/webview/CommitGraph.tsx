import { memo, type ReactElement } from 'react';
import type { GraphRow } from '@lattice/protocol';

const LANE_COLORS = [
  'var(--lat-lane-1)',
  'var(--lat-lane-2)',
  'var(--lat-lane-3)',
  'var(--lat-lane-4)',
  'var(--lat-lane-5)',
  'var(--lat-lane-6)',
  'var(--lat-lane-7)',
  'var(--lat-lane-8)',
];

const GAP = 17;
const LEFT = 13;

function laneColor(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length]!;
}

/** Width the lane strip needs; the log row reserves the same space for it. */
export function graphWidth(maxLane: number): number {
  return Math.max(64, (maxLane + 1) * GAP + 16);
}

/**
 * One row of the commit graph. Lanes are drawn as round-capped strokes through
 * the row; merges curve into the node, and the checked-out commit gets a halo
 * so the eye lands on it immediately.
 */
export const CommitGraph = memo(function CommitGraph({
  row,
  maxLane,
  height = 30,
  current = false,
}: {
  row: GraphRow;
  maxLane: number;
  height?: number;
  current?: boolean;
}) {
  const width = graphWidth(maxLane);
  const x = (lane: number) => LEFT + lane * GAP;
  const center = height / 2;
  const dotX = x(row.lane);
  const dotColor = laneColor(row.lane);

  const lines: ReactElement[] = [];
  const seen = new Set<string>();

  for (let lane = 0; lane < row.lanesIn.length; lane++) {
    const sha = row.lanesIn[lane];
    if (!sha) continue;
    const lx = x(lane);
    const color = laneColor(lane);
    const isIncoming = row.incomingLanes.includes(lane);

    if (isIncoming) {
      lines.push(<path key={`in-${lane}`} d={`M ${lx} 0 V ${center}`} stroke={color} />);
      if (lane !== row.lane) {
        const bend = lx < dotX ? 4 : -4;
        lines.push(
          <path
            key={`join-${lane}`}
            d={`M ${lx} ${center - 4} Q ${lx} ${center}, ${lx + bend} ${center} H ${dotX}`}
            stroke={color}
            opacity={0.85}
          />,
        );
      }
      continue;
    }

    if (row.lanesOut[lane] === sha && !seen.has(`${lane}-${sha}`)) {
      seen.add(`${lane}-${sha}`);
      lines.push(<path key={`through-${lane}`} d={`M ${lx} 0 V ${height}`} stroke={color} opacity={0.85} />);
    }
  }

  for (const parent of row.parents) {
    const px = x(parent.lane);
    const color = laneColor(parent.lane);
    if (parent.lane === row.lane) {
      lines.push(<path key={`p-${parent.sha}`} d={`M ${dotX} ${center} V ${height}`} stroke={color} />);
    } else {
      const dir = px > dotX ? 1 : -1;
      lines.push(
        <path
          key={`p-${parent.sha}`}
          d={`M ${dotX} ${center} C ${dotX} ${center + height * 0.28}, ${px} ${height * 0.72}, ${px} ${height}`}
          stroke={color}
        />,
      );
      // A short horizontal stub keeps the lane visually connected to the node.
      lines.push(
        <path
          key={`stub-${parent.sha}`}
          d={`M ${dotX} ${center} h ${dir * 4}`}
          stroke={color}
          opacity={0.6}
        />,
      );
    }
  }

  return (
    <svg
      className="git-graph-svg"
      width={width}
      height="100%"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMinYMid meet"
      aria-hidden="true"
    >
      <g fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {lines}
      </g>
      {current && (
        <circle
          cx={dotX}
          cy={center}
          r={7.4}
          fill="var(--lat-accent-soft)"
          stroke="var(--lat-accent-line)"
          strokeWidth={1}
        />
      )}
      <circle
        cx={dotX}
        cy={center}
        r={row.isMerge ? 4.6 : 3.7}
        fill={row.isMerge ? 'var(--lat-graph-node-bg)' : dotColor}
        stroke={dotColor}
        strokeWidth={row.isMerge ? 2 : 0}
      />
      {current && (
        <circle cx={dotX} cy={center} r={5.8} fill="none" stroke="var(--lat-accent)" strokeWidth={1.8} />
      )}
      {row.isMerge && <circle cx={dotX} cy={center} r={1.4} fill={dotColor} />}
    </svg>
  );
});
