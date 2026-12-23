// The unified diff `skilletor diff` prints (k309): the format of `diff -u` / `git diff`, three
// lines of context, hunks merged when their context overlaps. Every expectation below is what
// GNU diffutils' `diff -u` prints for the same two files (its header lines aside).
import { test } from "node:test";
import assert from "node:assert/strict";
import { unifiedDiff } from "../src/unidiff.ts";

const lines = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `l${i + from}`).join("\n") + "\n";

test("equal texts: no diff at all", () => {
  assert.equal(unifiedDiff("a\nb\n", "a\nb\n", "a/x", "b/x"), "");
  assert.equal(unifiedDiff("", "", "a/x", "b/x"), "");
});

test("one changed line in the middle: one hunk with three lines of context each side", () => {
  const a = lines(10);
  const b = a.replace("l5\n", "L5\n");
  assert.equal(unifiedDiff(a, b, "a/SKILL.md", "b/SKILL.md"), [
    "--- a/SKILL.md", "+++ b/SKILL.md", "@@ -2,7 +2,7 @@", " l2", " l3", " l4", "-l5", "+L5", " l6", " l7", " l8", "",
  ].join("\n"));
});

test("changes far apart are two hunks; close ones are one", () => {
  const a = lines(20);
  const far = a.replace("l2\n", "X\n").replace("l18\n", "Y\n");
  assert.equal(unifiedDiff(a, far, "a/f", "b/f"), [
    "--- a/f", "+++ b/f",
    "@@ -1,5 +1,5 @@", " l1", "-l2", "+X", " l3", " l4", " l5",
    "@@ -15,6 +15,6 @@", " l15", " l16", " l17", "-l18", "+Y", " l19", " l20", "",
  ].join("\n"));
  const near = a.replace("l5\n", "X\n").replace("l11\n", "Y\n");
  assert.equal(unifiedDiff(a, near, "a/f", "b/f"), [
    "--- a/f", "+++ b/f",
    "@@ -2,13 +2,13 @@", " l2", " l3", " l4", "-l5", "+X", " l6", " l7", " l8", " l9", " l10", "-l11", "+Y", " l12", " l13", " l14", "",
  ].join("\n"));
});

test("a line added at the end, and lines inserted and deleted", () => {
  assert.equal(unifiedDiff("a\nb\n", "a\nb\nc\n", "a/f", "b/f"), ["--- a/f", "+++ b/f", "@@ -1,2 +1,3 @@", " a", " b", "+c", ""].join("\n"));
  assert.equal(unifiedDiff("a\nb\nc\nd\n", "a\nd\n", "a/f", "b/f"), ["--- a/f", "+++ b/f", "@@ -1,4 +1,2 @@", " a", "-b", "-c", " d", ""].join("\n"));
});

test("a file that is new or gone: the empty side is 0,0", () => {
  assert.equal(unifiedDiff("", "x\ny\n", "/dev/null", "b/notes.md"), ["--- /dev/null", "+++ b/notes.md", "@@ -0,0 +1,2 @@", "+x", "+y", ""].join("\n"));
  assert.equal(unifiedDiff("x\n", "", "a/SKILL.md", "/dev/null"), ["--- a/SKILL.md", "+++ /dev/null", "@@ -1 +0,0 @@", "-x", ""].join("\n"));
});

test("a missing newline at the end is marked as diff marks it", () => {
  assert.equal(unifiedDiff("a\nb\n", "a\nb", "a/f", "b/f"), [
    "--- a/f", "+++ b/f", "@@ -1,2 +1,2 @@", " a", "-b", "+b", "\\ No newline at end of file", "",
  ].join("\n"));
  assert.equal(unifiedDiff("a", "b", "a/f", "b/f"), [
    "--- a/f", "+++ b/f", "@@ -1 +1 @@", "-a", "\\ No newline at end of file", "+b", "\\ No newline at end of file", "",
  ].join("\n"));
});

// Both texts end without a newline, and b's last line is a line of a that has one there: it is
// no kept line (found by applying random diffs with patch(1)).
test("a line that ends in a newline on one side only is deleted and inserted", () => {
  const d = unifiedDiff("c\nx", "c", "a/f", "b/f");
  assert.equal(d, ["--- a/f", "+++ b/f", "@@ -1,2 +1 @@", "-c", "-x", "\\ No newline at end of file", "+c", "\\ No newline at end of file", ""].join("\n"));
});

test("CRLF lines are compared and shown as they are", () => {
  assert.equal(unifiedDiff("a\r\nb\r\n", "a\r\nc\r\n", "a/f", "b/f"), ["--- a/f", "+++ b/f", "@@ -1,2 +1,2 @@", " a\r", "-b\r", "+c\r", ""].join("\n"));
});

/** Runs `f` with the bytes its Int32Array.slice copies (the search's saved frontiers) bounded: past
 *  `limit` a copy throws, so a search without bounds fails here instead of eating the memory. */
function bounded<T>(limit: number, f: () => T): T {
  const real = Int32Array.prototype.slice;
  let bytes = 0;
  Int32Array.prototype.slice = function (this: Int32Array, start?: number, end?: number) {
    const copy = real.call(this, start, end);
    if ((bytes += copy.byteLength) > limit) throw new Error(`the search saved more than ${limit} bytes`);
    return copy;
  } as typeof real;
  try {
    return f();
  } finally {
    Int32Array.prototype.slice = real;
  }
}
const MB = 1024 * 1024;

// k322: an added 20,000-line file took 3.2 GB. One side empty needs no search – nor does a pure
// insertion between equal lines – and a run of 200,000 lines is no argument list either.
test("k322: a large file added, gone or inserted into costs no search", () => {
  const n = 200_000;
  const big = lines(n);
  bounded(MB, () => {
    const added = unifiedDiff("", big, "/dev/null", "b/f").split("\n");
    assert.deepEqual([added.length, added[2], added[3], added.at(-2)], [n + 4, `@@ -0,0 +1,${n} @@`, "+l1", `+l${n}`]);
    assert.equal(unifiedDiff(big, "", "a/f", "/dev/null").split("\n")[2], `@@ -1,${n} +0,0 @@`);
    const inserted = unifiedDiff("head\ntail\n", `head\n${big}tail\n`, "a/f", "b/f").split("\n");
    assert.deepEqual([inserted[2], inserted[3], inserted[4], inserted.at(-2)], [`@@ -1,2 +1,${n + 2} @@`, " head", "+l1", " tail"]);
  });
});

// k322: two texts further apart than the search goes: everything between the common first and last
// lines is replaced – a valid diff, the line both share in the middle deleted and inserted too.
test("k322: texts too far apart are replaced between their common ends, in bounded memory", () => {
  const text = (own: string) => `same\n${Array.from({ length: 3000 }, (_, i) => (i === 1500 ? "both" : `${own}${i}`)).join("\n")}\nend\n`;
  const out = bounded(20 * MB, () => unifiedDiff(text("a"), text("b"), "a/f", "b/f")).split("\n");
  assert.deepEqual([out[2], out[3], out.at(-2)], ["@@ -1,3002 +1,3002 @@", " same", " end"]);
  assert.deepEqual([out.filter((l) => l === "-both").length, out.filter((l) => l === "+both").length, out.includes(" both")], [1, 1, false]);
});

// Trimming the common ends and saving less of each step changes no result: against a plain
// longest-common-subsequence table, random texts keep as many lines as can be kept, and the
// script's two sides are the two texts.
test("k322: random texts: the diff's sides are the texts, and as many lines are kept as can be", () => {
  let seed = 322;
  const rand = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 300; round++) {
    const a = Array.from({ length: rand(12) }, () => "abcd"[rand(4)]!);
    const b = Array.from({ length: rand(12) }, () => "abcd"[rand(4)]!);
    const pad = Array.from({ length: 3 }, () => "p");
    const all = (x: string[]) => [...pad, "A", ...x, "Z", ...pad];
    const A = all(a), B = all(b);
    if (A.join() === B.join()) continue;
    const table = Array.from({ length: A.length + 1 }, () => new Array<number>(B.length + 1).fill(0));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
      table[i]![j] = A[i] === B[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
    const body = unifiedDiff(A.join("\n") + "\n", B.join("\n") + "\n", "a", "b").split("\n").slice(2, -1).filter((l) => !l.startsWith("@@"));
    const deleted = body.filter((l) => l[0] === "-").length;
    const added = body.filter((l) => l[0] === "+").length;
    assert.deepEqual([deleted, added], [A.length - table[0]![0]!, B.length - table[0]![0]!], `${a.join("")} -> ${b.join("")}`);
    for (const [side, text] of [["-", A], ["+", B]] as const) {
      const shown = body.filter((l) => l[0] === " " || l[0] === side).map((l) => l.slice(1)).join("");
      assert.ok(text.join("").includes(shown), `${side} ${a.join("")} -> ${b.join("")}`);
    }
  }
});
