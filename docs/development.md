# Development

The engine is TypeScript in `src/`, run on Bun. Its bundle, `dist/skilletor.js`, is committed,
so a checkout runs without `bun install`, and every change to `src/` ships with a rebuilt
bundle (CI rebuilds it with the pinned Bun and compares the bytes). The design spec is
[docs/superpowers/specs/2026-09-22-skilletor-design.md](superpowers/specs/2026-09-22-skilletor-design.md);
the release steps are in [docs/release.md](release.md). The Perl port that once lived at
the root (CPAN `Skilletor`, last release 0.009000, a set of stubs) is gone from the tree and
stays in the history.

Build and test, with the Bun version in `package.json` (`gettyBun.bunVersion`):

```bash
bun install --frozen-lockfile
bun run typecheck && bun run test && bun run build && bun run check-dist
bun run check-starters    # bootstrap/ and skills/getty-bun-install/ against a fresh render
```

`bootstrap/getty-bun.sh`, `.ps1` and `.cmd` are never edited by hand: `.claude/skilletor.json`
renders `getty-bun-install@agent-bun-runtime` into `skills/getty-bun-install/` (`"into":
"plugin"`), and `bootstrap/` holds copies of its three files. A Bun bump changes `vars.bun_version` there
and `gettyBun.bunVersion` in `package.json`, then syncs, copies the starters and rebuilds
`dist/` in one commit.

A CLI run from a checkout acts on your real `~/.claude`, Codex home and Hermes home, and on the
project of the current directory (its git top level: in a checkout, the checkout itself). For
a hand test, set a temporary `HOME`, `CODEX_HOME` and `GETTY_HOME`, unset `CLAUDE_CONFIG_DIR` and
`HERMES_HOME`, and run it from a temporary directory, or with `--project-dir` pointing at one.

[`conformance/`](../conformance/README.md) holds cases the engine must pass: configs and source trees, plus the expected
resolution and, for sync cases, the files, lock, check and status they should produce.
`test/conformance.test.ts` runs them, and
`SKILLETOR_CONFORMANCE_UPDATE=1 bun run test` regenerates them from TypeScript, to be reviewed by
hand.
