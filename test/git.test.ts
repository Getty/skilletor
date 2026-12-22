// Tests for the git source backend, against local bare repos (no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeTmpDir, type TmpDir } from "./helpers/tmp.ts";
import { prependPath, writeRemoteHelper } from "./helpers/remote-helper.ts";
import { endTree, GitSource } from "../src/sources/git.ts";

const ENV = {
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@e",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@e",
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...ENV } });
}

/** A local bare repo plus a working clone to push commits/tags from. */
function makeRepo(tmp: TmpDir) {
  const bare = join(tmp.dir, "bare.git");
  const work = join(tmp.dir, "work");
  git(tmp.dir, "init", "-q", "-b", "main", "--bare", bare);
  mkdirSync(work);
  git(work, "init", "-q", "-b", "main");
  const url = pathToFileURL(resolvePath(bare)).href;
  const commit = (content: string, msg: string) => {
    writeFileSync(join(work, "file.txt"), content);
    git(work, "add", ".");
    git(work, "commit", "-q", "-m", msg);
    git(work, "push", "-q", url, "main");
    return git(work, "rev-parse", "HEAD").trim();
  };
  const tag = (name: string, annotated = false) => {
    git(work, "tag", ...(annotated ? ["-a", "-m", name] : []), name);
    git(work, "push", "-q", url, name);
  };
  const branch = (name: string) => {
    git(work, "branch", name);
    git(work, "push", "-q", url, name);
  };
  /** Runs git in the bare repo itself, to move refs upstream. */
  const upstream = (...args: string[]) => git(tmp.dir, "--git-dir", bare, ...args);
  return { url, commit, tag, branch, upstream };
}

test("first resolve clones and checks out the source", async () => {
  const tmp = makeTmpDir();
  try {
    const repo = makeRepo(tmp);
    repo.commit("hello", "first");
    const cache = join(tmp.dir, "cache");
    const src = new GitSource({ url: repo.url, cacheRoot: cache });
    const loc = await src.resolve();
    assert.equal(readFileSync(join(loc.dir, "file.txt"), "utf8"), "hello");
    assert.match(loc.version, /^git:[0-9a-f]{7,}/);
    assert.equal(loc.warning, undefined);
  } finally {
    tmp.cleanup();
  }
});

test("resolve updates an existing cache after a new commit", async () => {
  const tmp = makeTmpDir();
  try {
    const repo = makeRepo(tmp);
    repo.commit("v1", "first");
    const src = new GitSource({ url: repo.url, cacheRoot: join(tmp.dir, "cache") });
    const first = await src.resolve();
    repo.commit("v2", "second");
    const second = await src.resolve();
    assert.equal(readFileSync(join(second.dir, "file.txt"), "utf8"), "v2");
    assert.notEqual(first.version, second.version);
  } finally {
    tmp.cleanup();
  }
});

test("a pinned tag stays put when the branch moves on", async () => {
  const tmp = makeTmpDir();
  try {
    const repo = makeRepo(tmp);
    repo.commit("tagged", "first");
    repo.tag("v1");
    repo.commit("moved on", "second");
    const src = new GitSource({ url: repo.url, ref: "v1", cacheRoot: join(tmp.dir, "cache") });
    const loc = await src.resolve();
    assert.equal(readFileSync(join(loc.dir, "file.txt"), "utf8"), "tagged");
  } finally {
    tmp.cleanup();
  }
});

test("check reports false when unchanged and true after a new commit", async () => {
  const tmp = makeTmpDir();
  try {
    const repo = makeRepo(tmp);
    repo.commit("a", "first");
    const src = new GitSource({ url: repo.url, cacheRoot: join(tmp.dir, "cache") });
    const loc = await src.resolve();
    assert.equal(await src.check(loc.version), false);
    repo.commit("b", "second");
    assert.equal(await src.check(loc.version), true);
  } finally {
    tmp.cleanup();
  }
});

test("offline fallback: uses the cache with a warning when the remote is gone", async () => {
  const tmp = makeTmpDir();
  try {
    const repo = makeRepo(tmp);
    repo.commit("cached", "first");
    const src = new GitSource({ url: repo.url, cacheRoot: join(tmp.dir, "cache") });
    const first = await src.resolve();
    // Remove the remote so fetch fails.
    rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
    const second = await src.resolve();
    assert.equal(readFileSync(join(second.dir, "file.txt"), "utf8"), "cached");
    assert.equal(second.version, first.version);
    assert.match(second.warning ?? "", /cache/i);
  } finally {
    tmp.cleanup();
  }
});

test("full SHA pins of the same URL retain independent trees", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const cacheRoot = join(tmp.dir, "cache");
  const first = await new GitSource({ url: repo.url, ref: a, cacheRoot }).resolve();
  const second = await new GitSource({ url: repo.url, ref: b, cacheRoot }).resolve();
  assert.notEqual(first.dir, second.dir, "one pin must not reset another pin's tree");
  assert.equal(readFileSync(join(first.dir, "file.txt"), "utf8"), "A");
  assert.equal(readFileSync(join(second.dir, "file.txt"), "utf8"), "B");
  assert.equal(git(first.dir, "rev-parse", "HEAD").trim(), a);
  assert.equal(git(second.dir, "rev-parse", "HEAD").trim(), b);
});

test("offline pin A after resolving B still returns A, including its version", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const cacheRoot = join(tmp.dir, "cache");
  const first = await new GitSource({ url: repo.url, ref: a, cacheRoot }).resolve();
  const second = await new GitSource({ url: repo.url, ref: b, cacheRoot }).resolve();
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
  const offline = await new GitSource({ url: repo.url, ref: a, cacheRoot }).resolve();
  assert.equal(readFileSync(join(offline.dir, "file.txt"), "utf8"), "A");
  assert.equal(offline.dir, first.dir);
  assert.equal(offline.version, first.version);
  assert.match(offline.warning ?? "", /using cache/);
  assert.equal(readFileSync(join(second.dir, "file.txt"), "utf8"), "B");
});

for (const existing of ["other pin", "legacy unpinned"] as const) {
  test(`offline pin rejects when only a cache for ${existing} exists`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const repo = makeRepo(tmp);
    const a = repo.commit("A", "first");
    const b = repo.commit("B", "second");
    const cacheRoot = join(tmp.dir, "cache");
    const other = await new GitSource({
      url: repo.url, ref: existing === "other pin" ? b : undefined, cacheRoot,
    }).resolve();
    rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
    const missing = new GitSource({ url: repo.url, ref: a, cacheRoot });
    await assert.rejects(() => missing.resolve(), /git source .* failed/);
    assert.equal(readFileSync(join(other.dir, "file.txt"), "utf8"), "B");
  });
}

for (const abbreviated of [false, true]) {
  test(`a mismatched ${abbreviated ? "abbreviated" : "full"} pin cache is refused offline`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const repo = makeRepo(tmp);
    const a = repo.commit("A", "first");
    const b = repo.commit("B", "second");
    const src = new GitSource({ url: repo.url, ref: abbreviated ? a.slice(0, 7) : a, cacheRoot: join(tmp.dir, "cache") });
    const first = await src.resolve();
    // Simulate a stale/misplaced checkout in the expected cache directory.
    git(first.dir, "fetch", "-q", "origin", b);
    git(first.dir, "reset", "--hard", b);
    rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
    await assert.rejects(() => src.resolve(), /does not match requested pin/);
  });
}

test("online full SHA update and rollback each serve the requested commit without fallback", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const cacheRoot = join(tmp.dir, "cache");
  for (const [ref, content] of [[a, "A"], [b, "B"], [a, "A"]]) {
    const loc = await new GitSource({ url: repo.url, ref, cacheRoot }).resolve();
    assert.equal(loc.warning, undefined);
    assert.equal(git(loc.dir, "rev-parse", "HEAD").trim(), ref);
    assert.equal(readFileSync(join(loc.dir, "file.txt"), "utf8"), content);
  }
});

test("branch, tag and default HEAD caches are independent; branch updates and offline fallback work", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  repo.commit("A", "first");
  repo.tag("v1");
  const cacheRoot = join(tmp.dir, "cache");
  const tagged = new GitSource({ url: repo.url, ref: "v1", cacheRoot });
  const branch = new GitSource({ url: repo.url, ref: "main", cacheRoot });
  const unpinned = new GitSource({ url: repo.url, cacheRoot });
  const tagLoc = await tagged.resolve();
  const branchLoc = await branch.resolve();
  const defaultLoc = await unpinned.resolve();
  assert.equal(new Set([tagLoc.dir, branchLoc.dir, defaultLoc.dir]).size, 3);
  repo.commit("B", "second");
  const updated = await branch.resolve();
  assert.equal(updated.dir, branchLoc.dir);
  assert.equal(updated.warning, undefined);
  assert.equal(readFileSync(join(updated.dir, "file.txt"), "utf8"), "B");
  assert.equal(readFileSync(join(tagLoc.dir, "file.txt"), "utf8"), "A");
  assert.equal(readFileSync(join(defaultLoc.dir, "file.txt"), "utf8"), "A");
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
  for (const [src, previous, content] of [[tagged, tagLoc, "A"], [branch, updated, "B"], [unpinned, defaultLoc, "A"]] as const) {
    const offline = await src.resolve();
    assert.equal(offline.dir, previous.dir);
    assert.equal(offline.version, previous.version);
    assert.match(offline.warning ?? "", /using cache/);
    assert.equal(readFileSync(join(offline.dir, "file.txt"), "utf8"), content);
  }
});

test("abbreviated SHA pins resolve online and retain their own offline snapshot", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const cacheRoot = join(tmp.dir, "cache");
  const src = new GitSource({ url: repo.url, ref: a.slice(0, 7), cacheRoot });
  const first = await src.resolve();
  assert.equal(first.warning, undefined);
  assert.equal(git(first.dir, "rev-parse", "HEAD").trim(), a);
  await new GitSource({ url: repo.url, ref: b, cacheRoot }).resolve();
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
  const offline = await src.resolve();
  assert.equal(offline.version, first.version);
  assert.equal(git(offline.dir, "rev-parse", "HEAD").trim(), a);
  assert.match(offline.warning ?? "", /using cache/);
});

test("a full SHA pin cache moved to another commit is refused offline, even without the pinned object", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const src = new GitSource({ url: repo.url, ref: a, cacheRoot: join(tmp.dir, "cache") });
  const first = await src.resolve();
  git(first.dir, "fetch", "-q", "--depth", "1", "origin", b);
  git(first.dir, "reset", "-q", "--hard", b);
  git(first.dir, "reflog", "expire", "--expire=now", "--all");
  git(first.dir, "gc", "-q", "--prune=now");
  assert.throws(() => git(first.dir, "cat-file", "-e", a), "fixture: the pinned object is gone");
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
  await assert.rejects(() => src.resolve(), /does not match requested pin/);
});

for (const kind of ["tag", "branch"] as const) {
  test(`a ${kind} named like a SHA prefix (a date) resolves by name, online and from its cache`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const repo = makeRepo(tmp);
    const named = repo.commit("A", "first");
    repo[kind]("20260926");
    repo.commit("B", "second");
    const src = new GitSource({ url: repo.url, ref: "20260926", cacheRoot: join(tmp.dir, "cache") });
    const online = await src.resolve();
    assert.equal(online.warning, undefined);
    assert.equal(git(online.dir, "rev-parse", "HEAD").trim(), named);
    rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
    const offline = await src.resolve();
    assert.equal(offline.version, online.version);
    assert.match(offline.warning ?? "", /using cache/);
    assert.equal(readFileSync(join(offline.dir, "file.txt"), "utf8"), "A");
  });
}

// k70 (spec §4.4): a SHA pin is compared with the commit the lock holds, never assumed installed.
test("check on a SHA pin: changed with nothing installed or another commit locked, unchanged at the pin without the remote", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const a = repo.commit("A", "first");
  const b = repo.commit("B", "second");
  const cacheRoot = join(tmp.dir, "cache");
  const pinA = new GitSource({ url: repo.url, ref: a, cacheRoot });
  const locked = (await pinA.resolve()).version;
  const lockedB = (await new GitSource({ url: repo.url, ref: b, cacheRoot }).resolve()).version;
  for (const ref of [a, a.slice(0, 7), a.toUpperCase()]) {
    const src = new GitSource({ url: repo.url, ref, cacheRoot });
    assert.equal(await src.check(undefined), true, `${ref}: nothing installed yet`);
    assert.equal(await src.check(lockedB), true, `${ref}: the lock holds another commit`);
    assert.equal(await src.check(locked), false, `${ref}: the lock holds the pin`);
  }
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });
  assert.equal(await pinA.check(locked), false, "a held pin is decided without the remote");
});

test("check on a tag named like a SHA prefix compares by name, like any other ref", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  repo.commit("A", "first");
  repo.tag("20260926");
  const b = repo.commit("B", "second");
  const src = new GitSource({ url: repo.url, ref: "20260926", cacheRoot: join(tmp.dir, "cache") });
  const loc = await src.resolve();
  assert.equal(await src.check(loc.version), false);
  // The tag moves to B: the name now points elsewhere.
  git(tmp.dir, "--git-dir", fileURLToPath(repo.url), "tag", "-f", "20260926", b);
  assert.equal(await src.check(loc.version), true);
});

/** Does a `git:<sha>` version name this full commit SHA? */
const names = (version: string, sha: string) => version.startsWith("git:") && sha.startsWith(version.slice(4));

// k75: upstream, an annotated tag names a tag object; the commit is its peeled `^{}` line.
// Asserts: resolve records the tagged commit, not the tag object; check is false while the
// tag stays put (the branch has moved on), true once it moves; the next resolve takes the
// new commit and check is false again. A lightweight tag behaves the same.
for (const annotated of [true, false]) {
  test(`check on ${annotated ? "an annotated" : "a lightweight"} tag compares the commit it names`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const repo = makeRepo(tmp);
    const a = repo.commit("A", "first");
    repo.tag("v1", annotated);
    const b = repo.commit("B", "second");
    const src = new GitSource({ url: repo.url, ref: "v1", cacheRoot: join(tmp.dir, "cache") });
    const loc = await src.resolve();
    assert.equal(names(loc.version, a), true, `${loc.version} is the tagged commit ${a}`);
    assert.equal(await src.check(loc.version), false, "the tag did not move");
    repo.upstream("tag", "-f", ...(annotated ? ["-a", "-m", "moved"] : []), "v1", b);
    assert.equal(await src.check(loc.version), true, "the tag moved");
    const moved = await src.resolve();
    assert.equal(names(moved.version, b), true, `${moved.version} is the new commit ${b}`);
    assert.equal(readFileSync(join(moved.dir, "file.txt"), "utf8"), "B");
    assert.equal(await src.check(moved.version), false, "the moved tag is held");
  });
}

// k75: `git ls-remote <url> <ref>` lists every ref that ends in `/<ref>`, sorted by name;
// `git fetch` takes the one git's rev-parse rules rank first (exact, refs/, refs/tags/,
// refs/heads/, refs/remotes/, refs/remotes/<ref>/HEAD). Upstream here: main at C, a
// branch feature/main at A (listed before refs/heads/main), a branch x at A, a tag x at B.
// Asserts: resolve installs what fetch picks; check is false for it although a namesake
// names another commit, true once the ref resolve read moves, false after the next resolve.
for (const [ref, own, installs, movesTo] of [
  ["main", "refs/heads/main", "C", "A"],
  ["x", "refs/tags/x", "B", "C"],
  ["refs/heads/x", "refs/heads/x", "A", "C"],
] as const) {
  test(`check on "${ref}" follows ${own}, the ref git fetch picks among its namesakes`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const repo = makeRepo(tmp);
    const sha = { A: repo.commit("A", "first"), B: repo.commit("B", "second"), C: repo.commit("C", "third") };
    repo.upstream("update-ref", "refs/heads/feature/main", sha.A);
    repo.upstream("update-ref", "refs/heads/x", sha.A);
    repo.upstream("tag", "-a", "-m", "x", "x", sha.B);
    const src = new GitSource({ url: repo.url, ref, cacheRoot: join(tmp.dir, "cache") });
    const loc = await src.resolve();
    assert.equal(names(loc.version, sha[installs]), true, `fetch installs ${own} (${installs}), got ${loc.version}`);
    assert.equal(await src.check(loc.version), false, `${own} did not move`);
    if (own.startsWith("refs/tags/")) repo.upstream("tag", "-f", "-a", "-m", "moved", "x", sha[movesTo]);
    else repo.upstream("update-ref", own, sha[movesTo]);
    assert.equal(await src.check(loc.version), true, `${own} moved`);
    const moved = await src.resolve();
    assert.equal(names(moved.version, sha[movesTo]), true, `${moved.version} is ${movesTo}`);
    assert.equal(await src.check(moved.version), false, "the moved ref is held");
  });
}

for (const ref of [undefined, "0123456789abcdef0123456789abcdef01234567"]) {
  test(`without a cache, an unreachable ${ref ? "pinned" : "unpinned"} remote names the fetch error, no cache`, async (t) => {
    const tmp = makeTmpDir();
    t.after(tmp.cleanup);
    const url = pathToFileURL(join(tmp.dir, "does-not-exist.git")).href;
    const src = new GitSource({ url, ref, cacheRoot: join(tmp.dir, "cache") });
    await assert.rejects(() => src.resolve(), (err: Error) => {
      assert.match(err.message, /^git source .* failed: git fetch/);
      assert.doesNotMatch(err.message, /cache rejected|rev-parse/);
      return true;
    });
  });
}

test("no cache and an unreachable remote is an error", async () => {
  const tmp = makeTmpDir();
  try {
    const src = new GitSource({
      url: pathToFileURL(join(tmp.dir, "does-not-exist.git")).href,
      cacheRoot: join(tmp.dir, "cache"),
    });
    await assert.rejects(() => src.resolve());
  } finally {
    tmp.cleanup();
  }
});

// k85, layer 2 on its own: GitSource built directly, no config validation in between. A ref
// is a positional of `git fetch`, which still parses options after the remote name, so
// `--upload-pack=<cmd>` ran <cmd> (here: touch a marker in the temp dir). Asserts: resolve
// fails with the fetch error (no cache), check reports a change, and <cmd> never ran.
test("k85: a ref shaped like an option never runs as one, in resolve or check", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  const sha = repo.commit("v1", "first");
  const marker = join(tmp.dir, "pwned");
  const src = new GitSource({ url: repo.url, ref: `--upload-pack=touch '${marker}'`, cacheRoot: join(tmp.dir, "cache") });
  await assert.rejects(() => src.resolve(), (err: Error) => /^git source .* failed: git fetch/.test(err.message));
  assert.equal(existsSync(marker), false, "the ref ran as --upload-pack in git fetch");
  assert.equal(await src.check(`git:${sha.slice(0, 7)}`), true);
  assert.equal(existsSync(marker), false, "the ref ran as --upload-pack in git ls-remote");
});

// k85, layer 2: the address is a positional too. `git ls-remote <address> <patterns>` read an
// address shaped like an option as one and took the next argument – the ref, here a path to a
// real repository – as the remote, running <cmd> against it. Asserts: check and resolve both
// fail, and <cmd> never ran.
test("k85: an address shaped like an option never runs as one, in check or resolve", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  repo.commit("v1", "first");
  const marker = join(tmp.dir, "pwned");
  const src = new GitSource({ url: `--upload-pack=touch '${marker}'`, ref: repo.url, cacheRoot: join(tmp.dir, "cache") });
  await assert.rejects(() => src.check("git:0123456"));
  assert.equal(existsSync(marker), false, "the address ran as --upload-pack in git ls-remote");
  await assert.rejects(() => src.resolve());
  assert.equal(existsSync(marker), false, "the address ran as --upload-pack in git fetch");
});

// k87: git ends its stderr with a newline, and a failure's message carried it – every git
// warning then ended in a visible "\n" once report text escaped it. Asserts: the fallback
// warning, the error without a cache, and a check's error (ls-remote failing, and racing a 1 ms
// timeout – git's own multi-line error when it exits first, Node's "Command failed: …\n" when
// killed before writing anything; k106) each carry git's words and end in a word, never in
// whitespace.
test("k87: a git failure's message ends in git's last word, not its trailing newline", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const repo = makeRepo(tmp);
  repo.commit("A", "first");
  const cacheRoot = join(tmp.dir, "cache");
  await new GitSource({ url: repo.url, cacheRoot }).resolve();
  rmSync(fileURLToPath(repo.url), { recursive: true, force: true });

  const offline = await new GitSource({ url: repo.url, cacheRoot }).resolve();
  assert.match(offline.warning ?? "", /using cache \(git fetch .*: fatal: [^]*\S\)$/);
  await assert.rejects(new GitSource({ url: repo.url, cacheRoot: join(tmp.dir, "empty") }).resolve(), (err: Error) => {
    assert.match(err.message, /^git source .* failed: git fetch .*: fatal: [^]*\S$/);
    return true;
  });
  await assert.rejects(new GitSource({ url: repo.url, cacheRoot }).check("git:abc"), (err: Error) => {
    assert.match(err.message, /^git ls-remote .*: fatal: [^]*\S$/);
    return true;
  });
  await assert.rejects(new GitSource({ url: repo.url, cacheRoot, timeoutMs: 1 }).check("git:abc"), (err: Error) => {
    assert.match(err.message, /^git ls-remote .*: (?:fatal: |Command failed: )[^]*\S$/);
    return true;
  });
});

// k118: a source in git's remote-helper form `<transport>::<address>` (`codecommit::us-east-1://
// my-repo`) is kept as written, so it must reach git as written: cache naming, `remote add`,
// fetch and ls-remote must not parse or rewrite it. Asserts: through a helper on PATH, resolve
// checks out the repo, check sees the locked commit as unchanged and a new upstream commit as a
// change, and every run of the helper got the address exactly as written.
test("k118: a transport::address source resolves and checks through git's remote helper, as written", async () => {
  const tmp = makeTmpDir("skilletor~transport-");
  const restore = prependPath(join(tmp.dir, "bin"));
  try {
    const repo = makeRepo(tmp);
    repo.commit("hello", "first");
    assert.match(repo.url, /%7E/i, "fixture proves an encoded filesystem URL");
    const address = fileURLToPath(repo.url);
    const log = join(tmp.dir, "helper.log");
    writeRemoteHelper(join(tmp.dir, "bin"), "k118", log);
    const src = new GitSource({ url: `k118::${address}`, cacheRoot: join(tmp.dir, "cache") });
    const loc = await src.resolve();
    assert.equal(loc.warning, undefined);
    assert.equal(readFileSync(join(loc.dir, "file.txt"), "utf8"), "hello");
    assert.equal(await src.check(loc.version), false);
    repo.commit("again", "second");
    assert.equal(await src.check(loc.version), true);
    const calls = readFileSync(log, "utf8").split("\n").filter(Boolean);
    assert.ok(calls.length >= 3, calls.join(" | ")); // fetch, two ls-remote
    assert.deepEqual([...new Set(calls)], [address]);
  } finally {
    restore();
    tmp.cleanup();
  }
});

// k293: a git ended by a stop signal is the process's own stop and raises it – but not the git
// our own time limit ended, which execFile ends with SIGTERM too. Asserts: a fetch that outlives
// `timeoutMs` fails the resolve as before, and this process lives on (a raised SIGTERM would end
// the test run). POSIX: a git wrapper in sh; Windows ends a git without a signal.
test("k293: a fetch our time limit kills fails the resolve and raises no stop", { skip: process.platform === "win32" && "sh wrapper" }, async () => {
  const tmp = makeTmpDir();
  const bin = join(tmp.dir, "bin");
  const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  assert.doesNotMatch(real, /'/);
  mkdirSync(bin);
  writeFileSync(join(bin, "git"), `#!/bin/sh\ncase " $* " in *" fetch "*) exec sleep 10 ;; esac\nexec '${real}' "$@"\n`);
  chmodSync(join(bin, "git"), 0o755);
  const restore = prependPath(bin);
  const stops: string[] = [];
  const onStop = (signal: string) => stops.push(signal);
  process.on("SIGTERM", onStop);
  try {
    const repo = makeRepo(tmp);
    repo.commit("hello", "first");
    await assert.rejects(new GitSource({ url: repo.url, cacheRoot: join(tmp.dir, "cache"), timeoutMs: 300 }).resolve(),
      /^Error: git source .* failed: git fetch /);
    await new Promise((r) => setTimeout(r, 100)); // time for a raised signal to arrive
    assert.deepEqual(stops, [], "no stop raised");
  } finally {
    process.removeListener("SIGTERM", onStop);
    restore();
    tmp.cleanup();
  }
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// k302: a git our time limit ends is gone, its connection with it, when its run fails. On Windows
// the `git` on PATH is Git for Windows' wrapper: ending only the wrapper left the real git running
// and connected (check's cap of 8 then had 12 connections open). A git:// server that accepts and
// never answers. Asserts: the ask fails after the limit, with git's command named; the server saw
// one connection, and it is closed once the ask has failed. Linux and macOS run git itself, no
// wrapper, so there this held before the fix too: the Windows CI leg is what shows the tree kill.
test("k302: a git its time limit ends is gone, its connection closed, once the ask failed", async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const server = createServer();
  let asked = 0, open = 0;
  server.on("connection", (socket) => {
    asked++;
    open++;
    let gone = false;
    const left = () => { if (!gone) open--; gone = true; };
    socket.on("error", () => {});
    socket.on("end", left);
    socket.on("close", left);
    socket.resume();
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  t.after(() => { server.close(); });
  const port = (server.address() as AddressInfo).port;
  const T = 1500;
  const started = Date.now();
  const src = new GitSource({ url: `git://127.0.0.1:${port}/r`, cacheRoot: join(tmp.dir, "cache"), timeoutMs: T });
  await assert.rejects(src.check("git:abc"), (err: Error) => {
    assert.match(err.message, /^git ls-remote -- git:\/\/127\.0\.0\.1:\d+\/r .*: \S[^]*\S$/);
    return true;
  });
  const took = Date.now() - started;
  assert.ok(took >= T - 100, `failed after ${took} ms, before the limit`);
  for (let i = 0; i < 20 && open > 0; i++) await sleep(50); // the close reaches the server
  assert.deepEqual({ asked, open }, { asked: 1, open: 0 }, "the timed-out git still holds its connection");
});

// k302: endTree, with the tree kill a test provides where there is no taskkill: a wrapper (sh)
// whose child holds the output pipes, as the real git under Git for Windows' wrapper does; the
// given kill ends that child and the wrapper. Asserts: the run settles once the whole tree is
// gone – the pipes close, long before the grace – and when the tree kill fails, the root is
// killed and the run still settles, after the grace, though the orphaned child holds the pipes.
test("k302: endTree settles a run once its tree is gone, and after the grace when the tree kill fails", { skip: process.platform === "win32" && "sh wrapper" }, async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  const pids: number[] = [];
  t.after(() => {
    for (const pid of pids) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
  });
  const wrapper = async (name: string) => {
    const pidFile = join(tmp.dir, name);
    let settle!: (err: Error | null) => void;
    const settled = new Promise<Error | null>((done) => { settle = done; });
    const child = execFile("sh", ["-c", `sleep 30 & echo $! > '${pidFile}'; wait`], (err) => settle(err));
    pids.push(child.pid!);
    while (!existsSync(pidFile) || !readFileSync(pidFile, "utf8").endsWith("\n")) await sleep(10);
    const held = Number(readFileSync(pidFile, "utf8"));
    pids.push(held);
    return { child, settled, held };
  };
  const GRACE = 600;

  const ended = await wrapper("ended");
  let start = Date.now();
  endTree(ended.child, async (pid) => {
    // the wrapper first: once its child is gone, its `wait` returns and it may exit 0 by itself
    process.kill(pid, "SIGKILL");
    process.kill(ended.held, "SIGKILL");
  }, 10_000);
  assert.ok(await ended.settled, "a killed run fails");
  assert.ok(Date.now() - start < 5_000, `settled after ${Date.now() - start} ms: the pipes stayed open`);

  const orphaned = await wrapper("orphaned");
  start = Date.now();
  endTree(orphaned.child, async () => { throw new Error("no taskkill"); }, GRACE);
  assert.ok(await orphaned.settled, "a killed run fails");
  const took = Date.now() - start;
  assert.equal(orphaned.child.signalCode, "SIGTERM", "the root was killed");
  assert.ok(took >= GRACE - 50, `settled after ${took} ms, before the grace: the orphan held no pipe`);
});
