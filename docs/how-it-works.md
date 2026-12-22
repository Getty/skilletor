# How it works

skilletor installs the skills, agents and rules your coding agent works with from wherever
they live: a git repository, an HTTPS tarball, a local directory, a Claude plugin repository,
another project's own `.claude/`. You name the items once, in a small `skilletor.json`, for
yourself or for one project. skilletor puts them where Claude Code, Codex and Hermes Agent read
them, renders templates per project, and at every session start brings them up to date and
tells the model what changed. A project's committed `skilletor.json` gives everyone who works
on it the same set, and a source that only a cloned project declares is fetched once you trust
it, never before.

![How skilletor works: sources (git, tarball, local dir) are rendered, diffed against disk and lock, and installed for Claude Code and Codex](../assets/concept.png)

1. **Source** — a git repo, an HTTPS tarball or a local directory is resolved and scanned.
2. **Render** — `.njk` files go through Nunjucks, everything else is copied.
3. **Diff + lock** — the result is diffed against what is on disk and the lock.
4. **Install** — into the user's or the project's directories:

| | user | project |
|---|---|---|
| Claude Code | `~/.claude/{skills,agents,rules}` | `<project>/.claude/{skills,agents,rules}` |
| Codex | `~/.agents/skills`, `$CODEX_HOME/{agents,skilletor-rules.md}` | `<project>/.agents/skills`, `<project>/.codex/{agents,skilletor-rules.md}` |
| Hermes Agent (skills only, opt-in) | `<Hermes home>/skills` | `<project>/.hermes/skills`, not while Codex is a target of that project |

Hooks run it, in every harness the plugin supports:

| | session start | each prompt | the session moves into another checkout |
|---|---|---|---|
| Claude Code | `SessionStart` | `UserPromptSubmit` | after a Bash `cd`: `PostToolUse`, awaited; any other move: `CwdChanged`, not awaited |
| Codex | `SessionStart`, also after `/cd` (a new session) | `UserPromptSubmit` | the next `UserPromptSubmit`, awaited |
| Hermes | `on_session_start` | `pre_llm_call` | the next `pre_llm_call`, awaited |

So a worktree made with plain `git worktree add`, which has the committed config but none of
the gitignored items, can complete itself: the `cd` into it (Claude Code), or the next turn
there (Codex, Hermes), syncs that checkout using its project targets. Commit explicit project
`targets` for a metadata-only checkout on a multi-harness machine; an ambiguous project is
left untouched. Worktrees Claude Code creates itself get the items copied through
[`.worktreeinclude`](usage.md#git--your-own-skills).

- **Session start** — check every source (5s timeout each) and compare the config with what
  is installed; on a change, sync and report. An untrusted project source is named every
  session until you trust it.
- **Each prompt** — when the throttle is due, kick off a detached background sync (no
  console window on Windows) and deliver its result on a later prompt; otherwise return
  instantly and silent. The check covers your user scope and the checkout the session works
  in now: after a move into another checkout of a skilletor project, that one instead of the
  one the session started in, until it moves back.
- **A move into another checkout of a skilletor project** — compare that checkout's lock
  with its config, without asking any source; on a difference, sync its project scope as at
  session start, say so in one line (`skilletor: 17 item(s) updated in <dir>`) and tell the
  model what landed. If it cannot (an untrusted source, a config error), the line names what
  to run there: `skilletor trust <name>` or `skilletor sync`. A move within the same
  checkout, or into a directory without `.claude/skilletor.json`, does nothing. A move is a
  change of the session's directory, not of the directory each command runs in.
  - Claude Code waits for the sync after a Bash `cd`: from the model's next message on,
    every tool call (an agent spawn too) finds the items there; a spawn sent in the same
    message as the `cd` starts in the old directory. A move without a Bash `cd`
    (`EnterWorktree` into an existing worktree, `pushd`) has `CwdChanged` alone, which an
    agent spawned right after it can outrun.
  - Codex and Hermes: a shell `cd` moves no session. A session moves only between turns
    (Codex: an app-server turn with a new `cwd`; Hermes: `/worktree new`, a gateway's
    re-anchor), and the next prompt waits for the sync. Codex also gets that checkout's
    project rules with that prompt. Under Hermes the line also names
    `hermes skills trust <dir>` when skills landed, since Hermes hides a project's skills
    until it trusts that directory.

In Claude Code a new skill becomes usable immediately, an updated one from the next session;
agents and rules activate after `/reload-plugins` or a restart. Codex and Hermes list what a sync wrote from their next
session. The report says so per item. When an update changes the hooks, Codex runs them
only after you trust them again in `/hooks`. The Hermes plugin is updated on its own, with
`hermes plugins update skilletor`.

## The runtime

skilletor is `dist/skilletor.js`, bundled with `bun build`, on the pinned Bun. Every hook calls the
starter itself with `run dist/skilletor.js hook <event> <host>`, the host `claude-code`,
`codex` or `hermes` as a word, never a `--` flag: Claude Code through
`. "${CLAUDE_PLUGIN_ROOT}/bootstrap/getty-bun.cmd" …; exit $LASTEXITCODE`, one line that sh,
Git Bash and PowerShell all read, Codex and Hermes through `sh bootstrap/getty-bun.sh` (on
Windows `getty-bun.ps1`). Claude Code's and Codex's hooks read the host's JSON and write
their answer through the SDK of agent-bun-runtime (`@getty/agent-bun-runtime`, bundled): a
stdin that is not the host's payload — empty, not JSON, another event's, over 16 MiB — runs
nothing and ends with exit 0 and one `agent-bun-runtime: HOOK_INPUT_INVALID:` line on
stderr. `bin/skilletor` — the
command `install.sh` links, the Claude Code plugin puts on `PATH` and the Hermes adapter's
fallback — is a small sh script that does the same with its arguments passed through.

The first start after an install, or after an update that moves the Bun pin, downloads Bun
under a lock, so that hook can take a while: the hooks allow 600 seconds. Offline, with no Bun
installed yet, the starter prints one `getty-bun: …` line and exits 1 before skilletor runs;
once a Bun is installed nothing needs the network. Repairing the runtime: `sh
<plugin>/bootstrap/getty-bun.sh status`, then `ensure` (the bundled skill has the details).
