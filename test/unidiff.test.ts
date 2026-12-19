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
