// S3 (k310): an edit that lands between apply's check of a kept item (keepLocalEdits) and its
// writes. The check found the item clean; the write loop then finds a file whose bytes are
// neither the lock's nor the render's, and holds the item there instead of overwriting the edit:
// no further file of it written, what landed before owned by the lock with the entry marked
// partial (as after an error mid-item, spec §6.2), the item reported held.
//
// The edit is made deterministically by wrapping fsutil's atomicWrite (apply calls it through a
// named import, which Bun's mock.module patches in place): the write of the first file edits the
// second on disk. In a file of its own, so the mock reaches no other test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeTmpDir } from "./helpers/tmp.ts";
import * as fsutil from "../src/fsutil.ts";
import { apply, type ApplyOptions, type PlanItem } from "../src/apply.ts";
import { readLock } from "../src/lock.ts";

// bun:test has no type declarations here (tsconfig types: node); only its mock.module is used.
const { mock } = (await import("bun:test" as string)) as { mock: { module(path: string, factory: () => object): void } };
const realAtomicWrite = fsutil.atomicWrite;
/** Run before the next atomicWrite, once. */
let beforeWrite: (() => void) | undefined;
mock.module("../src/fsutil.ts", () => ({
  ...fsutil,
  atomicWrite: (...args: Parameters<typeof realAtomicWrite>) => {
    const f = beforeWrite;
    beforeWrite = undefined;
    f?.();
    return realAtomicWrite(...args);
  },
}));

const plan = (files: Record<string, string>): PlanItem[] => [{
  key: "hermes:skills/foo", type: "skill", name: "foo", source: "shared", version: "git:aa",
  output: new Map(Object.entries(files).map(([rel, c]) => [rel, Buffer.from(c)])),
}];
const keeps = (dir: string, force = false): ApplyOptions => ({ targetDir: dir, force, keepLocalEdits: (key) => key.startsWith("hermes:") });
const h = (s: string) => fsutil.hashBuffer(Buffer.from(s));

test("an edit between the check and the writes holds the item in the write loop; --force then overwrites it", () => {
  const tmp = makeTmpDir();
  try {
    const at = (rel: string) => join(tmp.dir, "skills/foo", rel);
    const lockFile = join(tmp.dir, "skilletor.lock.json");
    apply(plan({ "skills/foo/a.md": "a1\n", "skills/foo/b.md": "b1\n", "skills/foo/c.md": "c1\n" }), keeps(tmp.dir));
    const v2 = { "skills/foo/a.md": "a2\n", "skills/foo/b.md": "b2\n", "skills/foo/c.md": "c2\n" };

    beforeWrite = () => writeFileSync(at("b.md"), "mine\n"); // lands while a.md is written
    const res = apply(plan(v2), keeps(tmp.dir));
    assert.equal(beforeWrite, undefined, "the edit was made");
    assert.deepEqual(res.held, [{ key: "hermes:skills/foo", paths: [{ path: "skills/foo/b.md", change: "modified" }], sourceMoved: true }]);
    assert.deepEqual([res.updated, res.overwritten, res.unchanged], [[], [], ["hermes:skills/foo"]]);
    assert.deepEqual(["a.md", "b.md", "c.md"].map((f) => readFileSync(at(f), "utf8")), ["a2\n", "mine\n", "c1\n"]);
    const entry = readLock(lockFile)["hermes:skills/foo"]!;
    assert.deepEqual([entry.partial, entry.files], [true, { "skills/foo/a.md": h("a2\n"), "skills/foo/b.md": h("b1\n"), "skills/foo/c.md": h("c1\n") }]);

    // A target without keepLocalEdits overwrites the same race as before: no hold.
    const plain = apply(plan(v2), { targetDir: tmp.dir, keepLocalEdits: () => false });
    assert.deepEqual([plain.held, plain.overwritten], [[], [{ key: "hermes:skills/foo", path: "skills/foo/b.md" }]]);
    assert.equal(readFileSync(at("b.md"), "utf8"), "b2\n");
  } finally {
    tmp.cleanup();
  }
});

test("--force overwrites an edit made between the check and the writes, as before", () => {
  const tmp = makeTmpDir();
  try {
    const at = (rel: string) => join(tmp.dir, "skills/foo", rel);
    apply(plan({ "skills/foo/a.md": "a1\n", "skills/foo/b.md": "b1\n" }), keeps(tmp.dir));
    beforeWrite = () => writeFileSync(at("b.md"), "mine\n");
    const res = apply(plan({ "skills/foo/a.md": "a2\n", "skills/foo/b.md": "b2\n" }), keeps(tmp.dir, true));
    assert.deepEqual([res.held, res.updated, res.overwritten], [[], ["hermes:skills/foo"], [{ key: "hermes:skills/foo", path: "skills/foo/b.md" }]]);
    assert.equal(readFileSync(at("b.md"), "utf8"), "b2\n");
    assert.equal(readLock(join(tmp.dir, "skilletor.lock.json"))["hermes:skills/foo"]!.partial, undefined);
  } finally {
    tmp.cleanup();
  }
});

// k322: the raced edit outlives the item. The entry that race leaves is partial; the item no longer
// declared (uninstalled, or gone from its source) or rendering empty, the next sync holds the edited
// file instead of deleting it. Undone, nothing is held: the item updates, or goes – the files the
// raced sync wrote, and those it did not reach, are no edits.
test("k322: a raced edit is held when the item is then dropped or renders empty; undone, the item heals or goes", () => {
  const tmp = makeTmpDir();
  try {
    const at = (rel: string) => join(tmp.dir, "skills/foo", rel);
    const entry = () => readLock(join(tmp.dir, "skilletor.lock.json"))["hermes:skills/foo"];
    const v2 = { "skills/foo/a.md": "a2\n", "skills/foo/b.md": "b2\n", "skills/foo/c.md": "c2\n" };
    const race = () => {
      apply(plan({ "skills/foo/a.md": "a1\n", "skills/foo/b.md": "b1\n", "skills/foo/c.md": "c1\n" }), keeps(tmp.dir, true));
      beforeWrite = () => writeFileSync(at("b.md"), "mine\n");
      assert.equal(apply(plan(v2), keeps(tmp.dir)).held.length, 1);
      assert.equal(entry()?.partial, true);
    };
    const mine = [{ path: "skills/foo/b.md", change: "modified" as const }];

    race();
    const gone = apply([], keeps(tmp.dir));
    assert.deepEqual([gone.removed, gone.held], [[], [{ key: "hermes:skills/foo", paths: mine, sourceMoved: false, removal: "undeclared" }]]);
    const empty = apply([{ ...plan({})[0]!, skipped: "renders-empty" }], keeps(tmp.dir));
    assert.deepEqual([empty.removed, empty.held], [[], [{ key: "hermes:skills/foo", paths: mine, sourceMoved: false, removal: "renders-empty" }]]);
    assert.equal(readFileSync(at("b.md"), "utf8"), "mine\n");

    writeFileSync(at("b.md"), "b1\n"); // undone: the raced sync's work is finished
    const healed = apply(plan(v2), keeps(tmp.dir));
    assert.deepEqual([healed.held, healed.updated, entry()?.partial], [[], ["hermes:skills/foo"], undefined]);
    assert.deepEqual(["a.md", "b.md", "c.md"].map((f) => readFileSync(at(f), "utf8")), ["a2\n", "b2\n", "c2\n"]);

    race();
    writeFileSync(at("b.md"), "b1\n");
    assert.deepEqual([apply([], keeps(tmp.dir)).removed, entry()], [["hermes:skills/foo"], undefined]);
  } finally {
    tmp.cleanup();
  }
});
