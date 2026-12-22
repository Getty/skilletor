// k150 (spec §8): SessionStart and the interval check of UserPromptSubmit work on the checkout
// the session works in now, not only on the one it started in. Black box through runHook, against
// temp dirs: `ctx.projectDir` plays CLAUDE_PROJECT_DIR, which stays where the session started,
// and the input's `cwd` names where it works. What each hook took for its project shows in the
// mark it leaves in last-check.json, in where the items land and in the background sync's project.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { makeTmpDir } from "./helpers/tmp.ts";
import { claudeOnly } from "./helpers/harness.ts";
import { runHook, type HookContext } from "../src/hooks.ts";
import { State } from "../src/state.ts";

const GIT_ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@e", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@e" };
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, env: { ...process.env, ...GIT_ENV }, stdio: "ignore" });

const CONFIG = { install: { skills: ["foo@mine"] } };

/** `main`: a git checkout whose committed config installs `foo@mine`, a local source of the user
 *  config; nothing synced yet. The session started there, as `ctx.projectDir` says. */
function env(user: Record<string, unknown> = {}) {
  const startCwd = process.cwd();
  const tmp = makeTmpDir();
  const dir = realpathSync(tmp.dir);
  const home = join(dir, "home");
  const main = join(dir, "main");
  const src = join(dir, "src");
  const writeJson = (path: string, obj: unknown) => {
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, JSON.stringify(obj, null, 2));
  };
  /** Give `root` a skilletor project. */
  const project = (root: string, config: unknown = CONFIG) => writeJson(join(root, ".claude", "skilletor.json"), config);
  mkdirSync(join(src, "skills", "foo"), { recursive: true });
  writeFileSync(join(src, "skills", "foo", "SKILL.md"), "---\nname: foo\ndescription: foo\n---\nBODY\n");
  writeJson(join(home, ".claude", "skilletor.json"), { sources: { mine: { local: src } }, ...user });
  project(main);
  git(main, "init", "-q", "-b", "main");
  git(main, "add", ".");
  git(main, "commit", "-qm", "config");
  const background: HookContext[] = [];
  const ctx: HookContext = {
    home,
    projectDir: main,
    stateRoot: join(dir, "state"),
    host: { name: "box", os: "linux" },
    user: { name: "user", home },
    markers: claudeOnly(home),
    isGitWorkTree: () => false, // never the real location of the temp dir
    background: (c) => void background.push(c),
  };
  const worktree = (path: string, name: string) => {
    git(main, "worktree", "add", "-q", "-b", name, path);
    return path;
  };
  return {
    dir, home, main, ctx, background, writeJson, project,
    state: new State(ctx.stateRoot),
    /** A plain worktree of main beside it, and one where Claude Code puts its own. */
    outside: () => worktree(join(dir, "wt-outside"), "outside"),
    nested: () => worktree(join(main, ".claude", "worktrees", "nested"), "nested"),
    marks: () => {
      const file = join(ctx.stateRoot, "last-check.json");
      return existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, "utf8"))) : [];
    },
    installed: (root: string) => existsSync(join(root, ".claude", "skills", "foo", "SKILL.md")),
    start: (cwd: string | undefined, c: HookContext = ctx) =>
      runHook("session-start", { hook_event_name: "SessionStart", source: "startup", session_id: "s1", cwd }, c),
    prompt: (cwd: string | undefined, c: HookContext = ctx) =>
      runHook("user-prompt-submit", { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd }, c),
    bashCd: (cwd: string, c: HookContext = ctx) =>
      runHook("post-tool-use", { hook_event_name: "PostToolUse", tool_name: "Bash", session_id: "s1", cwd }, c),
    cleanup: () => {
      process.chdir(startCwd); // a case may have moved into the temp dir, which Windows then cannot delete
      tmp.cleanup();
    },
  };
}

type Env = ReturnType<typeof env>;

interface Case {
  name: string;
  /** Sets the case up; the cwd the session works in, and the project both hooks must take.
   *  `projectDir` where the session started somewhere else than in main. */
  setup: (e: Env) => { cwd: string | undefined; takes: string; projectDir?: string };
  skip?: string | false;
}

const CASES: Case[] = [
  // Followed: another checkout with a skilletor project of its own.
  { name: "a worktree beside the project", setup: (e) => { const wt = e.outside(); return { cwd: wt, takes: wt }; } },
  { name: "a worktree nested in the project", setup: (e) => { const wt = e.nested(); return { cwd: wt, takes: wt }; } },
  {
    name: "a subdirectory of a nested worktree",
    setup: (e) => {
      const wt = e.nested();
      mkdirSync(join(wt, "lib"));
      return { cwd: join(wt, "lib"), takes: wt };
    },
  },
  {
    name: "the main checkout, from a session started in a worktree nested in it",
    setup: (e) => ({ cwd: e.main, takes: e.main, projectDir: e.nested() }),
  },
  // Kept: the session's own checkout, or nothing there to check.
  {
    name: "a subdirectory of the project",
    setup: (e) => {
      mkdirSync(join(e.main, "lib"));
      return { cwd: join(e.main, "lib"), takes: e.main };
    },
  },
  {
    name: "a subdirectory of a project below its git top level",
    setup: (e) => {
      const app = join(e.main, "packages", "app");
      e.project(app);
      mkdirSync(join(app, "lib"));
      return { cwd: join(app, "lib"), takes: app, projectDir: app };
    },
  },
  {
    name: "a sibling directory in the checkout of a project below its git top level",
    setup: (e) => {
      const app = join(e.main, "packages", "app");
      e.project(app);
      mkdirSync(join(e.main, "packages", "lib"));
      return { cwd: join(e.main, "packages", "lib"), takes: app, projectDir: app };
    },
  },
  {
    name: "a checkout without a skilletor config",
    setup: (e) => {
      const foreign = join(e.dir, "foreign");
      mkdirSync(foreign);
      git(foreign, "init", "-q");
      return { cwd: foreign, takes: e.main };
    },
  },
  {
    name: "a directory outside git, even with a skilletor config",
    setup: (e) => {
      const plain = join(e.dir, "plain");
      e.project(plain);
      return { cwd: plain, takes: e.main };
    },
  },
  {
    name: "the home dir, a git checkout",
    setup: (e) => {
      git(e.home, "init", "-q");
      return { cwd: e.home, takes: e.main };
    },
  },
  { name: "no cwd", setup: (e) => ({ cwd: undefined, takes: e.main }) },
  {
    name: "a relative cwd",
    // From inside the temp dir: on Windows it can be on another drive than the checkout, and
    // relative() across drives returns an absolute path. From here the cwd names the worktree.
    setup: (e) => {
      process.chdir(e.dir);
      const cwd = relative(process.cwd(), e.outside());
      assert.equal(isAbsolute(cwd), false, cwd);
      return { cwd, takes: e.main };
    },
  },
  {
    name: "a cwd that is gone",
    setup: (e) => {
      const wt = e.outside();
      rmSync(wt, { recursive: true });
      return { cwd: wt, takes: e.main };
    },
  },
  {
    name: "the project itself, which the environment spells through a link",
    skip: process.platform === "win32" && "needs a directory symlink",
    setup: (e) => {
      const link = join(e.dir, "link");
      symlinkSync(e.main, link);
      return { cwd: e.main, takes: link, projectDir: link };
    },
  },
];

for (const { name, setup, skip } of CASES) {
  // Asserts: SessionStart syncs the expected project – main only when it is that one – and marks
  // exactly it checked.
  test(`k150 session-start: ${name}`, { skip }, async () => {
    const e = env();
    try {
      const { cwd, takes, projectDir = e.main } = setup(e);
      const out = await e.start(cwd, { ...e.ctx, projectDir });
      assert.match(out.systemMessage ?? "", /^skilletor: 1 item\(s\) updated/);
      assert.equal(e.installed(takes), true);
      if (realpathSync(takes) !== e.main) assert.equal(e.installed(e.main), false);
      assert.deepEqual(e.marks(), [takes]);
    } finally {
      e.cleanup();
    }
  });

  // Asserts: a due prompt starts one background sync, for the expected project, and marks exactly
  // it checked; the next prompt there is not due.
  test(`k150 user-prompt-submit: ${name}`, { skip }, async () => {
    const e = env();
    try {
      const { cwd, takes, projectDir = e.main } = setup(e);
      const ctx = { ...e.ctx, projectDir };
      assert.deepEqual(await e.prompt(cwd, ctx), {});
      assert.deepEqual(await e.prompt(cwd, ctx), {});
      assert.deepEqual(e.background.map((c) => c.projectDir), [takes]);
      assert.deepEqual(e.marks(), [takes]);
    } finally {
      e.cleanup();
    }
  });
}

// Asserts: with no git to ask (none on PATH) a prompt in another checkout keeps the session's
// project and says nothing.
test("k150: a git that cannot run keeps the session's project", async () => {
  const e = env();
  const path = process.env.PATH;
  try {
    const wt = e.outside();
    process.env.PATH = join(e.dir, "no-bin");
    assert.deepEqual(await e.prompt(wt), {});
    assert.deepEqual(e.background.map((c) => c.projectDir), [e.main]);
  } finally {
    process.env.PATH = path;
    e.cleanup();
  }
});

// Asserts: the background sync a prompt in the worktree starts syncs the worktree, not main, and
// its report waits for a prompt that works there – not for one back in main. Started with a
// project, a background sync keeps it, whatever cwd its input names.
test("k150: the background sync covers the worktree; its report comes to a prompt there", async () => {
  const e = env();
  try {
    const wt = e.nested();
    await e.prompt(wt);
    assert.equal(e.background.length, 1);
    assert.deepEqual(await runHook("__sync-background", {}, e.background[0]!), {});
    assert.deepEqual([e.installed(wt), e.installed(e.main)], [true, false]);
    assert.deepEqual(await e.prompt(e.main), {});
    assert.match((await e.prompt(wt)).systemMessage ?? "", /^skilletor: 1 item\(s\) updated/);

    await runHook("__sync-background", { cwd: wt }, e.ctx);
    assert.equal(e.installed(e.main), true);
  } finally {
    e.cleanup();
  }
});

// Asserts: a report pending for the session's own project is not handed out in another checkout;
// it stays for the next prompt back in the project.
test("k150: the session project's pending report waits for a prompt that works there", async () => {
  const e = env();
  try {
    const wt = e.nested();
    const report = { systemMessage: "skilletor: 3 item(s) updated" };
    e.state.putPendingReport(e.main, report);
    assert.deepEqual(await e.prompt(wt), {});
    assert.deepEqual(await e.prompt(e.main), report);
    assert.deepEqual(await e.prompt(e.main), {});
  } finally {
    e.cleanup();
  }
});

// `checkInterval` is user-only (spec §3), so a checkout has no interval of its own; what it can
// have is a config that does not load, and then the default throttle holds. Asserts: that is
// decided by the followed checkout's config – the user's 0 turns the check off in main, and in
// a worktree with a sound config, but not in one whose config is broken.
test("k150: the interval comes from the config of the followed checkout", async () => {
  const e = env({ checkInterval: 0 });
  try {
    const sound = e.outside();
    const broken = e.nested();
    e.project(broken, { checkInterval: 5 });
    await e.prompt(e.main);
    await e.prompt(sound);
    assert.equal(e.background.length, 0);
    await e.prompt(broken);
    assert.deepEqual(e.background.map((c) => c.projectDir), [broken]);
  } finally {
    e.cleanup();
  }
});

// Asserts: a move that answered for the worktree – PostToolUse, or CwdChanged alone – is not
// synced again by the next prompt there. Control: a move into a checkout whose lock matches says
// nothing, asks no source, and leaves the interval check to do so.
test("k150: the prompt after a move that answered starts no second sync", async () => {
  for (const event of ["post-tool-use", "cwd-changed"] as const) {
    const e = env();
    try {
      const wt = e.nested();
      const input = event === "cwd-changed" ? { old_cwd: e.main, new_cwd: wt, cwd: wt } : { cwd: wt, session_id: "s1" };
      const out = await runHook(event, input, e.ctx);
      assert.equal(out.systemMessage?.startsWith(`skilletor: 1 item(s) updated in ${wt}`), true, event);
      assert.deepEqual(await e.prompt(wt), {}, event);
      assert.equal(e.background.length, 0, event);

      e.state.clearChecked(wt);
      assert.deepEqual(await runHook(event, { ...input, session_id: "s2" }, e.ctx), {}, event);
      await e.prompt(wt);
      assert.deepEqual(e.background.map((c) => c.projectDir), [wt], event);
    } finally {
      e.cleanup();
    }
  }
});

// Asserts: the same for a move back into the session's own project, which its environment spells
// through a link while git names the real path: one mark, under the spelling the prompt reads.
test("k150: a move back into a project spelled through a link is not synced twice", { skip: process.platform === "win32" && "needs a directory symlink" }, async () => {
  const e = env();
  try {
    const link = join(e.dir, "link");
    symlinkSync(e.main, link);
    const ctx = { ...e.ctx, projectDir: link };
    const out = await e.bashCd(e.main, ctx);
    assert.match(out.systemMessage ?? "", /^skilletor: 1 item\(s\) updated/);
    assert.deepEqual(e.marks(), [link]);
    await e.prompt(e.main, ctx);
    assert.equal(e.background.length, 0);
  } finally {
    e.cleanup();
  }
});
