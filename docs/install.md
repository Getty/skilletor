# Installing skilletor

The lines to type are in the [README](../README.md#install). This page has the rest: what
`install.sh` does and which options it takes, Windows, the retired Perl distribution, what
is released and tested where, and what a machine needs.

## From the command line

Outside a Claude Code session the plugin's `bin/` is not on `PATH`; `install.sh` gives you a
`skilletor` command that is. With `claude` on `PATH` it runs
`claude plugin marketplace add https://github.com/Getty/marketplace.git` (or
`marketplace update getty` when it is known) and `claude plugin install skilletor@getty` in user scope (or `plugin update` when it is
installed), then writes `~/.local/bin/skilletor`: a small script that looks up the plugin's
current user-scope install in Claude Code's `installed_plugins.json` and runs its
getty-bun starter, so plugin updates do not break it. Without Claude Code (Codex or Hermes only),
or with `--no-plugin`, it clones this repository into `~/.local/share/skilletor`
(`$XDG_DATA_HOME/skilletor`) and links the clone's `bin/skilletor` there instead. Run it again
to update either one.

The installer needs neither Node.js nor Bun nor a JSON tool: `sh`, `awk` and `git`. The
`skilletor --version` it ends with runs the getty-bun starter, which installs the pinned Bun
under `~/.getty` (`$GETTY_HOME`) on its first run ([Which engine runs](how-it-works.md#which-engine-runs)).
A `skilletor` script written by an older installer ran Node: run the installer again after an
update.

```bash
curl -fsSL https://raw.githubusercontent.com/Getty/skilletor/main/install.sh | sh -s -- --no-plugin --bin-dir ~/bin
sh install.sh               # in a clone: the same, but the CLI-only path links this clone
```

`--bin-dir DIR` (`SKILLETOR_BIN_DIR`) puts the command elsewhere, `--no-plugin`
(`SKILLETOR_NO_PLUGIN=1`) leaves Claude Code alone, `SKILLETOR_REPO` clones another URL (a
fork, a mirror). The first start of the command downloads Bun with `curl` or `wget`. It
never uses `sudo`, says what it did,
warns when the directory is not on your `PATH`, and replaces no `skilletor` there that it did
not write itself (a symlink excepted). Installing the plugin yourself (`claude plugin install …`
in a dotfiles script, say)? Run the script afterwards for the command; it finds the plugin
installed and only updates it.

## With Perl

The CPAN distribution `Skilletor` is retired. Its last release, 0.009000, ships
its modules as empty stubs, and its `skilletor` command only says where to go instead. Remove it
with `cpanm --uninstall Skilletor` and install skilletor one of the ways the [README](../README.md#install) shows.

## Windows

The script is for Linux and macOS (macOS has run on CI runners only, see
[Status](#status)). On Windows the hooks of Claude Code and Codex and the Hermes adapter run
through the starters in `bootstrap\`; a `skilletor` command for PowerShell or cmd is not
there yet ([Requirements](#requirements)). A command runs there through the starter:
`powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "<plugin
root>\bootstrap\getty-bun.ps1" run dist/skilletor.js sync` (options pass in the forms `-x`,
`--name` and `--name=value`; no skilletor test runs one through the `.ps1` yet).

## Status

What is released, what is switched on, and what is tested where:

- **Released.** The README and these pages describe 0.11.1 (tag `v0.11.1`). Getty's marketplace `getty`
  pins each plugin to its release tag, so Claude Code and Codex install that release, not
  whatever is on `main`. The Hermes plugin is the exception: `hermes plugins install` takes
  `main` ([The plugin under Hermes](hermes.md#the-plugin-under-hermes)).
- **Runtime: Bun through getty-bun.** skilletor runs on the Bun version pinned in
  `package.json` (`gettyBun.bunVersion`, 1.4.5), started by the getty-bun starters in
  `bootstrap/` from [agent-bun-runtime](https://github.com/Getty/agent-bun-runtime) v0.3.0.
  Node.js, the Perl port and the planned release binaries are gone
  ([Which engine runs](how-it-works.md#which-engine-runs)).
- **Run where.** On Linux skilletor has run under all three hosts: Claude Code installed
  from the marketplace on a fresh Debian, Codex with its hooks trusted, and a real Hermes
  Agent. On Windows x64 and macOS, Claude Code sessions with the plugin installed from the
  marketplace ran on CI runners, hooks green; no user's desktop machine has run it there yet.
- **Tested.** On every push, SimpiCI (`.cicd/`) runs in the `oven/bun` image of the pinned
  version: typecheck, the tests, a rebuild of `dist/skilletor.js` compared byte for byte with
  the committed one, and `check-starters`, which renders `getty-bun-install` afresh and
  compares it with `skills/getty-bun-install/` and with the copies in `bootstrap/`. `ci.yml`
  runs the same gates on Ubuntu, Windows and macOS; the workflow's matrix says which legs are
  required. On Windows the tests of the sh scripts (`install.sh`, `bin/skilletor`) skip
  themselves, and the hook lines of Claude Code (through `getty-bun.cmd`, under PowerShell
  and Git Bash) and of Codex and the Hermes adapter (through `getty-bun.ps1`) run against an
  installed Bun. The Hermes support is
  tested against a real Hermes Agent on Linux only, on a machine that has one
  (`test/hermes-real.test.ts`, skipped in CI). Live Claude Code, Codex and Hermes sessions are
  not part of CI.

## Requirements

- `git` and a POSIX `sh`. Bun is not a requirement: the starter installs the pinned version
  per user under `~/.getty` (`$GETTY_HOME`) on the first start, and every later start runs
  it from there without the network.
- Linux (glibc; x64, arm64). The first start downloads Bun with `curl` or `wget` and
  unpacks it with the first of Info-ZIP `unzip`, `bsdtar` or `python3` it finds (a
  `python3` that can import `zipfile`: Debian's `python3-minimal` alone does not count,
  nor does BusyBox's `unzip`); it also needs `sha256sum`, `flock` and `mktemp`, which a
  usual distribution has. A Debian or Ubuntu desktop has `python3`; on a minimal system
  without any of the three, the first start ends with one `getty-bun:` line naming them,
  before it downloads anything — install one (`sudo apt-get install unzip`) and start
  again. Where `/bin/sh` is dash (Debian, Ubuntu), Claude Code's hooks also need `bash`, `xargs` and `/proc`;
  without them each hook ends with one `getty-bun:` line and exit 1.
- macOS 13 or later, Intel and Apple silicon: the first start uses `curl`, `perl` (for its
  lock) and `shasum`, all part of macOS; `git` comes with the Xcode Command Line Tools.
  Run on CI runners, not by a user yet.
- Windows x64: Claude Code's hooks start through `bootstrap\getty-bun.cmd` (Git Bash, or
  PowerShell without it), the Codex hooks (`commandWindows`) and the Hermes adapter run
  `bootstrap\getty-bun.ps1` through `powershell.exe -ExecutionPolicy Bypass -File`. Claude
  Code on Windows has run them on CI runners, not on a user's machine yet; a `skilletor`
  command for PowerShell or cmd is not there yet. Sources are checked out with the
  repository's line endings, whatever `core.autocrlf` says, so a project synced on Windows
  and on Linux gets the same files and lock.
