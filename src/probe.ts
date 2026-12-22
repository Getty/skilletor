// Real probe for generic hosts during `skilletor add` (spec §4.2): try
// `git ls-remote`, then a HEAD on <url>.tar.gz, fetched in this process (k278:
// no child runtime). Asynchronous, so `add` resolves through resolveSpecProbing.
import { spawn, type ChildProcess } from "node:child_process";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gitEnv } from "./gitenv.ts";
import { END_TREE, endTree } from "./sources/git.ts";
import type { AsyncProbe } from "./spec.ts";

/** Ends a git whose time limit ran out; undefined: spawn's own `timeout` does. */
type EndGit = ((child: ChildProcess) => void) | undefined;

/** `endGit` is a parameter so a test can drive the Windows branch elsewhere. */
export function makeProbe(timeoutMs = 5_000, endGit: EndGit = END_TREE ? endTree : undefined): AsyncProbe {
  return async (baseUrl) => {
    try {
      if (await gitAnswers(baseUrl, timeoutMs, endGit)) return { git: true };
    } catch {
      // git cannot be started
    }
    // fall through to the tarball probe
    if (await headOk(`${baseUrl}.tar.gz`, timeoutMs)) return { tarball: true };
    return {};
  };
}

/** Does `git ls-remote` of `url` succeed within the limit? Its output is ignored, never piped: a
 *  remote may list any number of refs. */
function gitAnswers(url: string, timeoutMs: number, endGit: EndGit): Promise<boolean> {
  return new Promise((done, fail) => {
    const child = spawn("git", ["ls-remote", "--", url], { // `--`: never an option (k85)
      stdio: "ignore",
      ...(endGit ? {} : { timeout: timeoutMs }),
      windowsHide: true,
      env: gitEnv(), // never steered by an exported GIT_DIR's config (k91)
    });
    const timer = endGit && setTimeout(() => endGit(child), timeoutMs);
    child.on("error", (err) => { clearTimeout(timer); fail(err); });
    child.on("exit", (code) => { clearTimeout(timer); done(code === 0); });
  });
}

async function headOk(url: string, timeoutMs: number): Promise<boolean> {
  try {
    // A file: URL is a file that exists or not: Bun's fetch answers 200 for a missing one (k278).
    if (url.startsWith("file:")) return statSync(fileURLToPath(url)).isFile();
    const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(timeoutMs) });
    return r.ok;
  } catch {
    return false;
  }
}
