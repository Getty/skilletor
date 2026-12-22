// The probe of `skilletor add` (src/probe.ts) at its time limit (k308): its `git ls-remote` is
// ended with every process it started, and the tarball half still answers. What it asks, and
// the tarball half itself: test/gitenv.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { makeTmpDir, type TmpDir } from "./helpers/tmp.ts";
import { prependPath } from "./helpers/remote-helper.ts";
import { makeProbe } from "../src/probe.ts";
import { endTree } from "../src/sources/git.ts";

const SH_GIT = process.platform === "win32" && "the stand-in git on PATH is a sh script";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Put a `git` that runs `script` first on PATH for the rest of the test. */
function fakeGit(t: { after: (fn: () => void) => void }, tmp: TmpDir, script: string): void {
  const bin = join(tmp.dir, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "git"), `#!/bin/sh\n${script}\n`);
  chmodSync(join(bin, "git"), 0o755);
  t.after(prependPath(bin));
}

/** Is `pid` a running process? A killed one nobody has reaped yet is not. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8"));
  } catch {
    return !existsSync("/proc/self/status"); // no /proc (macOS): the signal's answer; else it is gone
  }
}

// A git:// server that accepts and never answers. Asserts: the probe gives up at its limit with
// nothing found; the server, in this process, was served meanwhile (the probe does not block the
// event loop) and saw one connection, closed once the probe has answered. Linux and macOS run
// git itself, no wrapper: that the real git is gone too, the Windows CI leg shows.
test("k308: a git ls-remote the add probe gives up on is gone, its connection closed", async (t) => {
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
  const T = 1500;
  const started = Date.now();
  assert.deepEqual(await makeProbe(T)(`git://127.0.0.1:${(server.address() as AddressInfo).port}/r`), {});
  const took = Date.now() - started;
  assert.equal(asked, 1, "the server was not served while the probe ran");
  assert.ok(took >= T - 100, `gave up after ${took} ms, before the limit`);
  for (let i = 0; i < 20 && open > 0; i++) await sleep(50); // the close reaches the server
  assert.equal(open, 0, "the timed-out git still holds its connection");
});

// The Windows branch, driven with a tree kill the test provides: a wrapper (sh) with a child, as
// Git for Windows' wrapper runs the real git. Asserts: at the limit the tree kill gets the
// wrapper's pid and both processes are gone; when it fails, the wrapper is killed; either way
// the probe goes on to the tarball, which is there, long before the child would end by itself.
for (const fails of [false, true]) {
  test(`k308: at its limit the add probe ends git's process tree, then asks for the tarball (tree kill ${fails ? "fails" : "works"})`, { skip: SH_GIT }, async (t) => {
    const tmp = makeTmpDir();
    const pidFile = join(tmp.dir, "pids");
    fakeGit(t, tmp, `sleep 30 & echo "$$ $!" > '${pidFile}'; wait`);
    const pids = () => readFileSync(pidFile, "utf8").trim().split(" ").map(Number) as [number, number];
    t.after(() => {
      for (const pid of existsSync(pidFile) ? pids() : []) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
      tmp.cleanup(); // last: it takes the pid file
    });
    const base = join(tmp.dir, "pkg");
    writeFileSync(`${base}.tar.gz`, "");
    const killed: number[] = [];
    const killTree = async (pid: number) => {
      killed.push(pid);
      while (!existsSync(pidFile) || !readFileSync(pidFile, "utf8").endsWith("\n")) await sleep(10); // a busy host
      if (fails) throw new Error("no taskkill");
      // the wrapper first: once its child is gone, its `wait` returns and it may exit 0 by itself
      process.kill(pid, "SIGKILL");
      process.kill(pids()[1], "SIGKILL");
    };

    const started = Date.now();
    const found = await makeProbe(1000, (child) => endTree(child, killTree))(pathToFileURL(base).href);
    assert.deepEqual(found, { tarball: true });
    assert.ok(Date.now() - started < 15_000, "the probe waited for git's child");
    const [wrapper, real] = pids();
    assert.deepEqual(killed, [wrapper]);
    for (let i = 0; i < 20 && running(wrapper); i++) await sleep(50);
    assert.equal(running(wrapper), false, "the wrapper is still running");
    if (fails) return; // its child is out of reach then
    for (let i = 0; i < 20 && running(real); i++) await sleep(50);
    assert.equal(running(real), false, "the wrapper's child is still running");
  });
}

// Asserts: a git that lists more refs than any pipe or execFile buffer holds (4 MB) is found, and
// one that ended in time is not ended again when the limit passes.
test("k308: the add probe takes a remote with very many refs, and ends no git that answered", { skip: SH_GIT }, async (t) => {
  const tmp = makeTmpDir();
  t.after(tmp.cleanup);
  fakeGit(t, tmp, "exec head -c 4000000 /dev/zero");
  let ended = 0;
  const T = 3000;
  assert.deepEqual(await makeProbe(T, () => { ended++; })("https://host.invalid/r"), { git: true });
  await sleep(T + 200);
  assert.equal(ended, 0);
});
