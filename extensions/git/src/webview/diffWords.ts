export interface DiffSegment {
  text: string;
  changed: boolean;
}

interface Token {
  text: string;
}

export function wordDiff(oldText: string, newText: string): { old: DiffSegment[]; new: DiffSegment[] } {
  if (oldText.length > 800 || newText.length > 800) {
    return {
      old: [{ text: oldText, changed: true }],
      new: [{ text: newText, changed: true }],
    };
  }
  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);
  if (oldTokens.length * newTokens.length > 40_000) {
    return {
      old: [{ text: oldText, changed: true }],
      new: [{ text: newText, changed: true }],
    };
  }

  const n = oldTokens.length;
  const m = newTokens.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] =
        oldTokens[i]!.text === newTokens[j]!.text
          ? dp[i + 1]![j + 1]! + 1
          : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }

  const oldChanged = new Set<number>();
  const newChanged = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldTokens[i]!.text === newTokens[j]!.text) {
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      oldChanged.add(i++);
    } else {
      newChanged.add(j++);
    }
  }
  while (i < n) oldChanged.add(i++);
  while (j < m) newChanged.add(j++);

  return {
    old: buildSegments(oldTokens, oldChanged),
    new: buildSegments(newTokens, newChanged),
  };
}

function tokenize(text: string): Token[] {
  const matches = text.match(/[\p{L}\p{N}_]+|\s+|[^\s\p{L}\p{N}_]/gu);
  return (matches ?? []).map((part) => ({ text: part }));
}

function buildSegments(tokens: Token[], changed: Set<number>): DiffSegment[] {
  const segments: DiffSegment[] = [];
  tokens.forEach((token, index) => {
    const isChanged = changed.has(index);
    const last = segments[segments.length - 1];
    if (last && last.changed === isChanged) last.text += token.text;
    else segments.push({ text: token.text, changed: isChanged });
  });
  return segments;
}
