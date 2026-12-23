// A unified diff of two texts (k309), for `skilletor diff`: the format `diff -u` and `git diff`
// print, three lines of context, a shortest edit script (Myers) for texts not too far apart. No
// dependency: the one diff skilletor prints is of a skill's own files, mostly a few hundred lines.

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

/** Edit steps searched for a shortest script (k322). Each saves its frontier, so the search costs
 *  about 4 * MAX_STEPS² bytes at most; two texts further apart than that share too little for a
 *  shorter script to read better than the whole text replaced. */
const MAX_STEPS = 2000;

/** The edit script from `a` to `b` as a list of kept, deleted and inserted lines: the lines both
 *  begin and end with are kept, the search runs on what is between them. */
function editScript(a: string[], b: string[]): Op[] {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let endA = a.length;
  let endB = b.length;
  while (endA > head && endB > head && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ops: Op[] = [];
  for (let i = 0; i < head; i++) ops.push({ kind: " ", line: a[i]!, a: i, b: i });
  for (const op of search(a.slice(head, endA), b.slice(head, endB))) ops.push({ ...op, a: op.a + head, b: op.b + head });
  for (let i = 0; endA + i < a.length; i++) ops.push({ kind: " ", line: a[endA + i]!, a: endA + i, b: endB + i });
  return ops;
}

/** All of `a` deleted, all of `b` inserted. */
function replaceAll(a: string[], b: string[]): Op[] {
  return [
    ...a.map((line, i): Op => ({ kind: "-", line, a: i, b: 0 })),
    ...b.map((line, i): Op => ({ kind: "+", line, a: a.length, b: i })),
  ];
}

/** A shortest edit script (Myers' greedy algorithm, one saved frontier per step for the walk back),
 *  or everything replaced when one side is empty or it takes more than MAX_STEPS. */
function search(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return replaceAll(a, b);
  const max = Math.min(n + m, MAX_STEPS);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = []; // step d's: the diagonals -d-1 to d+1, all that step reads
  let found = false;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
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
  if (!found) return replaceAll(a, b);
  // Walk back through the saved frontiers.
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
    const t = trace[d]!;
    const mid = d + 1; // diagonal 0 in t
    const k = x - y;
    const prevK = k === -d || (k !== d && t[mid + k - 1]! < t[mid + k + 1]!) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : t[mid + prevK]!;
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
  // (No spread of a run into arguments: a large file's run is longer than a call may take.)
  for (let i = 0; i < script.length;) {
    let j = i;
    while (j < script.length && script[j]!.kind !== " ") j++;
    const run = script.slice(i, j);
    for (const kind of ["-", "+"]) for (const op of run) if (op.kind === kind) script[i++] = op;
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
    const first = hunk.reduce((min, op) => ({ a: Math.min(min.a, op.a), b: Math.min(min.b, op.b) }), { a: Infinity, b: Infinity });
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
