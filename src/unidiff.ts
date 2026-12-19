// A unified diff of two texts (k309), for `skilletor diff`: the format `diff -u` and `git diff`
// print, three lines of context, a shortest edit script (Myers). No dependency: the one diff
// skilletor prints is of a skill's own files, a few hundred lines at most.

/** Lines kept around each change. */
const CONTEXT = 3;

type Op = { kind: " " | "-" | "+"; line: string; a: number; b: number };

/** The texts as lines, each without its `\n`; `last` false when the text does not end in one. */
function split(text: string): { lines: string[]; last: boolean } {
  if (text === "") return { lines: [], last: true };
  const lines = text.split("\n");
  const last = lines.at(-1) === "";
  if (last) lines.pop();
  return { lines, last };
}

/** The edit script from `a` to `b` as a list of kept, deleted and inserted lines (Myers' greedy
 *  algorithm, linear space for the frontier, one saved frontier per step for the walk back). */
function editScript(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = n === 0 && m === 0;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!) ? v[offset + k + 1]! : v[offset + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }
  // Walk back through the saved frontiers.
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
    const t = trace[d]!;
    const k = x - y;
    const prevK = k === -d || (k !== d && t[offset + k - 1]! < t[offset + k + 1]!) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : t[offset + prevK]!;
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      ops.push({ kind: " ", line: a[x]!, a: x, b: y });
    }
    if (d === 0) break;
    if (x === prevX) ops.push({ kind: "+", line: b[--y]!, a: x, b: y });
    else ops.push({ kind: "-", line: a[--x]!, a: x, b: y });
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    ops.push({ kind: " ", line: a[x]!, a: x, b: y });
  }
  return ops.reverse();
}

/** A hunk header's range: `start,count`, `start` alone for one line, `start-1,0` for none. */
function range(start: number, count: number): string {
  if (count === 0) return `${start},0`;
  return count === 1 ? `${start + 1}` : `${start + 1},${count}`;
}

/**
 * The unified diff from `a` to `b` under the header names `from` and `to` (`a/SKILL.md`,
 * `/dev/null`), ending in a newline; "" when the texts are equal. A text that does not end in a
 * newline gets diff's `\ No newline at end of file` after its last line.
 */
export function unifiedDiff(a: string, b: string, from: string, to: string): string {
  if (a === b) return "";
  const A = split(a);
  const B = split(b);
  const ops = editScript(A.lines, B.lines);
  // A last line without its newline differs from the same line with one: a kept line that ends
  // in one on one side only is deleted and inserted.
  const lastA = A.lines.length - 1;
  const lastB = B.lines.length - 1;
  const script: Op[] = [];
  for (const op of ops) {
    if (op.kind === " " && (op.a !== lastA || A.last) !== (op.b !== lastB || B.last)) {
      script.push({ ...op, kind: "-" }, { ...op, kind: "+" });
    } else {
      script.push(op);
    }
  }
  // In each run of changes the deleted lines come first, as diff prints them.
  for (let i = 0; i < script.length;) {
    let j = i;
    while (j < script.length && script[j]!.kind !== " ") j++;
    if (j > i) {
      const run = script.slice(i, j);
      script.splice(i, j - i, ...run.filter((op) => op.kind === "-"), ...run.filter((op) => op.kind === "+"));
    }
    i = j + 1;
  }
  const out = [`--- ${from}`, `+++ ${to}`];
  let i = 0;
  while (i < script.length) {
    if (script[i]!.kind === " ") {
      i++;
      continue;
    }
    // A hunk: from CONTEXT lines before this change to CONTEXT after the last change that is
    // at most 2 * CONTEXT kept lines from the one before it.
    let start = i;
    while (start > 0 && i - start < CONTEXT && script[start - 1]!.kind === " ") start--;
    let end = i;
    for (;;) {
      while (end < script.length && script[end]!.kind !== " ") end++;
      let kept = 0;
      while (end + kept < script.length && script[end + kept]!.kind === " ") kept++;
      if (end + kept < script.length && kept <= 2 * CONTEXT) {
        end += kept;
        continue;
      }
      end += Math.min(kept, CONTEXT);
      break;
    }
    const hunk = script.slice(start, end);
    // Where the hunk starts on each side: its lowest line (a reordered run may begin with a
    // deletion that was recorded after an insertion).
    const first = { a: Math.min(...hunk.map((op) => op.a)), b: Math.min(...hunk.map((op) => op.b)) };
    const aCount = hunk.filter((op) => op.kind !== "+").length;
    const bCount = hunk.filter((op) => op.kind !== "-").length;
    // An empty side's start is the line before the hunk (0,0 for a new file), as diff writes it.
    out.push(`@@ -${range(first.a, aCount)} +${range(first.b, bCount)} @@`);
    for (const op of hunk) {
      out.push(op.kind + op.line);
      const noNewline = (op.kind !== "+" && !A.last && op.a === lastA) || (op.kind !== "-" && !B.last && op.b === lastB);
      if (noNewline) out.push("\\ No newline at end of file");
    }
    i = end;
  }
  return out.join("\n") + "\n";
}
