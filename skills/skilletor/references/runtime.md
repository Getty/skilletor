# skilletor's runtime — Bun through the getty-bun starter

## How skilletor starts

Every hook and every CLI call runs the bundle through a starter in `<plugin root>/bootstrap/`:

| Caller | Line |
|---|---|
| the CLI (`bin/skilletor`, `install.sh`'s command), Codex hooks, Hermes | `sh <plugin root>/bootstrap/getty-bun.sh run dist/skilletor.js <args>` |
| Codex hooks (`commandWindows`) and Hermes on Windows | `powershell.exe … -File "<plugin root>\bootstrap\getty-bun.ps1" run dist/skilletor.js <args>` |
| Claude Code hooks, every platform | `. "${CLAUDE_PLUGIN_ROOT}/bootstrap/getty-bun.cmd" run dist/skilletor.js hook <event> claude-code; exit $LASTEXITCODE` |

`getty-bun.cmd` holds no pin: dot-sourced by a POSIX shell it hands the call to the
`getty-bun.sh` beside it (under Git Bash that one forwards to the `.ps1`); PowerShell runs it
through `cmd.exe`, which starts `getty-bun.ps1`. `<plugin root>` is two directories above the
skill's base directory (the one holding its `SKILL.md`, shown when the skill loads):
`…/skilletor/<version>/skills/skilletor` → `…/skilletor/<version>`. The starter installs
the Bun version pinned in it into `<GETTY_HOME>/runtimes/bun/<version>/<target>/` (`GETTY_HOME` defaults to `~/.getty`), one
slot shared by every plugin pinned to that version. Node and any Bun on `PATH` play no
part.

- The first hook after an install or update downloads Bun: a slow first session start is
  that, not a hang (hook timeout 600 s; waiting for another process's install up to
  `GETTY_BUN_LOCK_WAIT`, default 300 s).
- Hook lines are `hook <event> claude-code|codex|hermes`; `--harness <host>` is the
  deprecated spelling, still accepted. An update that changes the hook lines needs Codex
  users to trust them again in `/hooks` — until then Codex runs no skilletor hook.

| Platform | Supported | Limits |
|---|---|---|
| Linux (glibc; x64, arm64), WSL | Claude Code, Codex, Hermes, the CLI | Claude Code hooks where `/bin/sh` is dash (Debian, Ubuntu) also need `bash`, `xargs` and `/proc`: see "got no arguments" below |
| macOS 13 or later (Intel, Apple silicon) | the same lines as Linux; the starters carry its targets | an install needs `perl`: see "`<tool>` not found on PATH" below |
| Windows (x64) | Claude Code hooks (PowerShell or Git Bash as the hook shell); Codex hooks; Hermes hooks from a checkout; the CLI through `getty-bun.ps1` (below) | no `skilletor` command (`bin/skilletor`, `install.sh` are `sh`); Claude Code hooks there not yet verified under Claude Code itself |
| Alpine (musl), Windows on ARM | — | everything: `getty-bun: unsupported target …` |

On Linux these lines ran under Claude Code, Codex and Hermes; on macOS on CI runners only; on
Windows on CI runners and, on 2026-12-23, under Hermes v1.0.7 on Windows 11 (command line, not
Hermes Desktop): the plugin's hooks, held edits, `diff`, `discard`, `detach`, the curator
archive. Report any `getty-bun: ` or `agent-bun-runtime: ` line verbatim.

## A line starting `getty-bun: `

It comes from the starter (exit 1), before skilletor ran — skilletor's own lines start
`skilletor:`. Reproduce, then act on `state`:

```sh
sh <plugin root>/bootstrap/getty-bun.sh status   # one JSON line, installs nothing
sh <plugin root>/bootstrap/getty-bun.sh ensure   # installs the pinned Bun if missing; silent on success
```

Windows: `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File
"<plugin root>\bootstrap\getty-bun.ps1" status` (keep the quotes).

**The CLI on native Windows:** `bin/skilletor` is `sh`; call the `.ps1` starter instead —
`powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File
"<plugin root>\bootstrap\getty-bun.ps1" run dist/skilletor.js sync` (`status`, `check` the
same way). Options pass (`--scope project`, `--json`) — not yet run by skilletor's own tests;
never a lone `-` or an argument beginning `-:`, which PowerShell's `-File` can reject.

| `state` | Meaning | Next step |
|---|---|---|
| `ready` | Bun is installed | The failure is skilletor's: run the hook line or `skilletor sync` by hand. `run` ends with exit 126 (or a crash) and no `getty-bun: ` line: a damaged `bun` in the slot — same repair as `mismatch` |
| `missing` | no slot yet | `ensure`; on failure report its `getty-bun: ` line verbatim |
| `mismatch` | something at the slot path is not this pin's install; every run fails closed | report the `slot` path; removing that directory, then `ensure`, is the repair — other plugins share the slot, so the user decides. Never patch it in place |

Exit 1 instead of JSON: read its `getty-bun: ` line — `GETTY_HOME` or `HOME` not absolute,
`GETTY_BUN_LOCK_WAIT` not a whole number of seconds, under Git Bash/MSYS/Cygwin no `cygpath`,
no `getty-bun.ps1` beside the `.sh` or no PowerShell, `uname not found on PATH` (Git Bash:
start `bin\bash.exe` or `bash -l`, not `usr\bin\bash.exe` without a login shell), or an
unsupported target (table above).

- **`getty-bun.cmd got no arguments …`** (every Claude Code hook, exit 1) — `/bin/sh` is
  dash, which passes no arguments to a dot-sourced file; the starter then re-runs the hook
  line under `bash`; this line means it could not, for lack of `bash`, `xargs` or a mounted
  `/proc` (minimal containers). Install `bash` (and `xargs`: findutils); change no hook line.

- **`download of … failed (<curl|wget> exit N)`** — offline, proxy, GitHub blocked (curl
  exit 6: host not resolved, typical behind a proxy that is not set). See "Proxy, mirror,
  air-gapped" below.
- **`download of … not started: only N s left of the install's time limit (lock wait + 270 s)`**,
  **`download of … stopped after N s at the install's time limit …`** — `getty-bun.sh` ends
  every install by its start plus `GETTY_BUN_LOCK_WAIT` plus 270 s, inside the hook timeout.
  Slow line: `ensure` again until `status` says `ready`; each start resumes the download.
- **`timed out after N s waiting for the install lock`** — another install of the same slot,
  usually right after a plugin install or update: wait and retry. Never delete the lock.
- **`download of … failed: refused the redirect … which is not https`** — an `https` mirror
  redirected to a plain `http` URL; a download from an `https` URL follows only `https`
  redirects. Fix the mirror's redirect target.
- **`checksum mismatch`, `version mismatch`** — a proxy or mirror serves another file. Fix
  the source, never the pin.
- **`<tool> not found on PATH`** — installing needs `curl` or `wget`, `sha256sum` or
  `shasum`, `mktemp` and `flock` (macOS: `perl` in place of `flock`); running a ready slot
  needs none.
- **`no Info-ZIP unzip, bsdtar or python3 found on PATH (BusyBox unzip is not used)…; one is
  needed to install Bun into …; install with: …`** — on Debian and Ubuntu, and not as root on
  Fedora and the RHEL family (`dnf download` needs `dnf-plugins-core`), the starter first
  tried Info-ZIP `unzip` from the distribution's package (signature-checked, no root); the
  `…` says why that failed — `… was not fetched: only N s left …`: `ensure` again. Run the
  command after `install with:` (missing where the distribution is unknown: install one of
  the three), then `ensure`. BusyBox's `unzip` and a `python3` that cannot import `zipfile`
  (Debian's `python3-minimal`) do not count. `neither curl nor wget found on PATH …` ends
  with such a command too.
- **Windows, PowerShell refuses the script** — the hook line already passes
  `-ExecutionPolicy Bypass`; a policy set by Group Policy overrides it, and AppLocker, WDAC
  or antivirus can block it too. `getty-bun: PowerShell runs … in <mode> mode; the starter
  needs FullLanguage …` (inside PowerShell's error block): AppLocker or WDAC script
  enforcement runs it constrained. Report the error text; change no policy or security
  setting.
- **Works by hand, not in the host** — compare `GETTY_HOME` and `HOME` (Windows:
  `%USERPROFILE%`) of your shell and the host. Codex hides a failed start hook's stderr:
  run its hook line by hand to see the line.

## A line starting `agent-bun-runtime: `

`agent-bun-runtime: HOOK_INPUT_INVALID: …` on stderr, exit 0, nothing on stdout: a Claude
Code or Codex hook got a stdin that is not that host's payload for the event in the hook
line (empty, not JSON, no `hook_event_name`, another event's, above 16 MiB), and **the hook
did not run** — no sync, no report. Driving a hook by hand: pipe the host's JSON with
`hook_event_name` (`SessionStart`, `UserPromptSubmit`, `PostToolUse`, `CwdChanged`) and
`cwd`. From a host: report the line verbatim.

Any other code, also exit 0 — `HANDLER_FAILED`, `HOOK_EFFECT_INVALID`,
`HOOK_EFFECT_UNSUPPORTED`, `OUTPUT_FAILED`, `INTERNAL_ERROR`: the hook may already have run
(with `OUTPUT_FAILED` it did, and its answer was lost) — report the line verbatim.

## Proxy, mirror, air-gapped

Network is needed only while a slot is `missing`: the first run after an install, and again
after an update that changes the Bun pin. A `ready` slot never downloads, so **one
successful `ensure` from a shell with the right environment is enough** — the variables
below need not reach the host's hook process. Run it, check `status` says `ready`, restart
the session.

- **Proxy.** The starter downloads with `curl -q` (else `wget --no-config`): `~/.curlrc`
  and wgetrc are ignored, the proxy comes from the environment only — `https_proxy` (curl
  also reads `HTTPS_PROXY`; wget only the lowercase one) and `no_proxy`. Example:
  `https_proxy=http://proxy.corp:3128 sh <plugin root>/bootstrap/getty-bun.sh ensure`
  (credentials go in the URL: `http://user:pass@proxy.corp:3128`). A proxy that re-signs
  TLS needs its CA: curl takes `CURL_CA_BUNDLE` or `SSL_CERT_FILE` from the environment
  (curl exit 60 is that failure); wget has no such variable without its rc file — use the
  mirror.
  Windows: the `.ps1` starter downloads with .NET; getty-bun documents no proxy handling for
  it — use the mirror. Proxies are not tested by getty-bun.
- **Mirror.** `GETTY_BUN_MIRROR` replaces `https://github.com/oven-sh/bun/releases/download`
  in the URL `<base>/bun-v<version>/<archive>`, base without a trailing `/`. `<version>`
  is the `# version` line of the starter's pin block, `<archive>` the second field of its
  `# target <target> <archive> <sha256> <member>` line for the `target` `status` prints
  (`bun-linux-x64-baseline.zip`, …). The archive must be byte-identical to Bun's release:
  the pinned SHA256 decides. From an `https` mirror only `https` redirects are followed
  (see "refused the redirect" above). Schemes: curl `http`, `https`, `file`; wget no `file`.
- **Air-gapped.** Copy the archive in, place it at `<dir>/bun-v<version>/<archive>`, then
  `GETTY_BUN_MIRROR=file://<dir> sh <plugin root>/bootstrap/getty-bun.sh ensure` (needs
  curl). Copying a slot directory from another machine is not a documented getty-bun
  route — use the `file://` mirror; the slot lives at the `slot` path `status` prints.

Slot layout, every variable, the entry's `agent-bun-runtime: ` lines and the repair in full:
skill `getty-bun` (source `Getty/agent-bun-runtime`, `path` `skills`), if installed.
