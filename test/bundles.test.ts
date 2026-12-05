// Bundles (spec §15) and name patterns (spec §3): parsing a bundle file,
// matching patterns, and expanding a bundle against a source's catalog.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeTmpDir } from "./helpers/tmp.ts";
import { BundleError, expandBundle, matchesPattern, parseBundle, sameIdentity } from "../src/bundles.ts";
import { scan, type Catalog } from "../src/catalog.ts";

test("matchesPattern: * matches any run of characters anywhere, everything else literally", () => {
  assert.equal(matchesPattern("*", "anything"), true);
  assert.equal(matchesPattern("perl-*", "perl-moo"), true);
  assert.equal(matchesPattern("perl-*", "perl-"), true);
  assert.equal(matchesPattern("perl-*", "xperl-moo"), false);
  assert.equal(matchesPattern("*-style", "perl-style"), true);
  assert.equal(matchesPattern("a*b*c", "a-x-b-y-c"), true);
  assert.equal(matchesPattern("a.b", "axb"), false); // regex metacharacters are literal
  assert.equal(matchesPattern("exact", "exact"), true);
  assert.equal(matchesPattern("exact", "exactly"), false);
});

test("parseBundle: every key, flow and block lists, vars as plain values", () => {
  const def = parseBundle([
    "description: Everything for Perl projects",
    "skills: [perl-*, testing]",
    "agents:",
    "  - perl-reviewer",
    "rules: [something, \"*-style\"]",
    "bundles: [base]",
    "vars:",
    "  perl_version: \"5.40\"",
    "  kubernetes: false",
    "  ratio: 1.5",
  ].join("\n"));
  assert.equal(def.description, "Everything for Perl projects");
  assert.deepEqual(def.items, [
    { type: "skill", entry: "perl-*" }, { type: "skill", entry: "testing" },
    { type: "agent", entry: "perl-reviewer" },
    { type: "rule", entry: "something" }, { type: "rule", entry: "*-style" },
  ]);
  assert.deepEqual(def.bundles, ["base"]);
  assert.deepEqual(def.vars, { perl_version: "5.40", kubernetes: false, ratio: 1.5 });
});

test("parseBundle: only description is required", () => {
  assert.deepEqual(parseBundle("description: D\n"), { description: "D", items: [], foreign: [], bundles: [], vars: {} });
});

test("parseBundle errors: parse error, unknown key, no description, bad shapes", () => {
  const bad: [string, RegExp][] = [
    ["description: D\nskills: &a [x]\n", /anchors/],
    ["description: D\nhooks: [x]\n", /unknown key "hooks"/],
    ["skills: [x]\n", /description/],
    ["description: [x]\n", /description/],
    ["description: D\nskills: x\n", /skills must be a list/],
    ["description: D\nskills: [1]\n", /skills/],
    ["description: D\nvars: [1]\n", /vars must be a mapping/],
    ["description: D\nbundles: [base@Getty]\n", /bare/],
    ["description: D\nbundles: [\"b*\"]\n", /pattern/],
    ["description: D\nskills: [\"\"]\n", /empty/],
  ];
  for (const [text, re] of bad) assert.throws(() => parseBundle(text), (e: unknown) => e instanceof BundleError && re.test((e as Error).message), text);
});

// The strict rules of @getty/agent-bun-runtime/config keep the refusals of the old subset parser.
test("parseBundle: strict YAML refuses what Bun's parser would take quietly", () => {
  const bad: [string, RegExp][] = [
    ["description: D\ndescription: E\n", /duplicate key "description"/],
    ["description: D\nvars:\n  a: 1\n  a: 2\n", /duplicate key "a"/],
    ["description: D\nskills: &s [x]\nrules: *s\n", /anchors/],
    ["description: D\nvars: {<<: *b}\n", /anchors|alias/],
    ["description: D\nskills: !!seq [x]\n", /tags/],
    ["description: D\n---\ndescription: E\n", /more than one document/],
    ["description: D\n? skills\n: [x]\n", /explicit keys/],
    ["description: D\nskills: [x\n", /./],
    ["- a\n- b\n", /must be a mapping/],
    ["just text\n", /must be a mapping/],
  ];
  for (const [text, re] of bad) assert.throws(() => parseBundle(text), (e: unknown) => e instanceof BundleError && re.test((e as Error).message), text);
});

test("parseBundle: an empty file is a mapping without a description; CRLF and a BOM are read", () => {
  assert.throws(() => parseBundle(""), /description is required/);
  assert.throws(() => parseBundle("# only a comment\n"), /description is required/);
  const def = parseBundle("\ufeffdescription: D\r\nskills:\r\n  - a\r\nvars:\r\n  v: \"5.40\"\r\n  n: 1.0\r\n");
  assert.deepEqual(def.items, [{ type: "skill", entry: "a" }]);
  assert.deepEqual(def.vars, { v: "5.40", n: 1 });
});

test("parseBundle: name@<spec> entries are kept apart; a spec that needs a probe or is local is an error", () => {
  const def = parseBundle("description: D\nskills: [foo@Getty, \"perl-*@gitlab.com/peter\", x@https://h.example/s.tar.gz]\n");
  assert.deepEqual(def.items, []);
  assert.deepEqual(def.foreign.map((f) => [f.type, f.name, f.spec, f.url]), [
    ["skill", "foo", "Getty", "https://github.com/Getty/skills"],
    ["skill", "perl-*", "gitlab.com/peter", "https://gitlab.com/peter/skills"],
    ["skill", "x", "https://h.example/s.tar.gz", "https://h.example/s.tar.gz"],
  ]);
  assert.throws(() => parseBundle("description: D\nskills: [foo@host.example/x]\n"), /https:\/\//);
  assert.throws(() => parseBundle("description: D\nskills: [foo@~/dev/skills]\n"), /local/);
  assert.throws(() => parseBundle("description: D\nskills: [\"@Getty\"]\n"), /empty/);
});

// k115: an entry whose address resolves to a source config load refuses (a `.tar.gz`/`.tgz`
// not on https:// is a `url`, and a url must be https://) was accepted, so sync told the user
// to run `install bundle:`, which refuses it (k110). Asserts: each such address is a
// BundleError quoting the key, the entry and load's own error for the source `add` would
// write; a git address load takes (http://, ssh://, scp-like) still parses, so the rule is
// load's and not a second, stricter one.
test("k115: parseBundle refuses an entry address config load would refuse as a source", () => {
  const bad: [string, string][] = [
    ["x@http://host/x.tar.gz", `sources.host.url "http://host/x.tar.gz" must be an https:// URL`],
    ["x@file:///x.tgz", `sources.source.url "file:///x.tgz" must be an https:// URL`],
    ["x@git@host:x.tar.gz", `sources.x-tar-gz.url "git@host:x.tar.gz" must be an https:// URL`],
  ];
  for (const [entry, problem] of bad) {
    assert.throws(() => parseBundle(`description: D\nrules: [r1, "${entry}"]\n`), (e: unknown) => {
      assert.ok(e instanceof BundleError, String(e));
      assert.equal((e as Error).message, `rules: "${entry}" cannot be added as a source: ${problem}`);
      return true;
    }, entry);
  }
  const def = parseBundle("description: D\nrules: [\"a@http://host/repo\", \"b@ssh://host/repo\", \"c@git@host:o/repo\"]\n");
  assert.deepEqual(def.foreign.map((f) => [f.kind, f.url]), [
    ["git", "http://host/repo"], ["git", "ssh://host/repo"], ["git", "git@host:o/repo"],
  ]);
});

// k118: an entry naming its source in git's remote-helper form (`x@codecommit::…`) was the
// bundle error unknown prefix "codecommit:". Asserts: it parses as a full git address does – no
// probe, kind git, the address as written, the name `add` would derive – a profile's "@" after
// the entry's own included; its identity is the address as written but for a trailing "/" and
// ".git", as any identity: the transport names the program git runs, so its case counts.
test("k118: parseBundle takes a transport::address entry as a full git address", () => {
  const def = parseBundle(
    "description: D\nskills:\n  - x@codecommit::us-east-1://profile@my-repo\nrules: [\"r-*@hg::https://h.example/o/tools\"]\n",
  );
  assert.deepEqual(def.foreign.map((f) => [f.type, f.name, f.spec, f.kind, f.url, f.derivedName]), [
    ["skill", "x", "codecommit::us-east-1://profile@my-repo", "git", "codecommit::us-east-1://profile@my-repo", "my-repo"],
    ["rule", "r-*", "hg::https://h.example/o/tools", "git", "hg::https://h.example/o/tools", "tools"],
  ]);
  assert.equal(sameIdentity("codecommit::us-east-1://my-repo", "codecommit::us-east-1://my-repo/"), true);
  assert.equal(sameIdentity("codecommit::us-east-1://my-repo", "CodeCommit::us-east-1://my-repo"), false);
});

// k119: a bundle entry naming its source by a GitHub tree link was served by whichever source had
// the repo's address, at that source's ref (`x@github.com/o/r/tree/v1`, the ref dropped), or
// named an address no source has (`x@https://github.com/o/r/tree/v1`, verbatim). An entry names a
// source by address alone (§15.6), so it cannot carry a ref – nor, since a link into a
// subdirectory is the repo with a `path` (k126), a path: the serving source's own apply.
// Asserts: a tree link is a BundleError naming the entry, the ref (and the path) and the
// address to write instead; a file link is the bundle error of add's own SpecError; the
// repo's own address in either form still parses, without a ref.
test("k119: parseBundle refuses an entry naming its source by a GitHub tree, file or subdirectory link", () => {
  const tree: [string, string][] = [
    ["x@github.com/Getty/karr/tree/v1", `ref "v1"`], ["r-*@https://github.com/Getty/karr/tree/main/", `ref "main"`],
    ["x@github.com/Getty/karr/tree/main/skills", `ref "main" and path "skills"`],
    ["r-*@https://github.com/Getty/karr/tree/v1/skills/research/", `ref "v1" and path "skills/research"`],
  ];
  for (const [entry, pins] of tree) {
    assert.throws(() => parseBundle(`description: D\nrules: [r1, "${entry}"]\n`), (e: unknown) => {
      assert.ok(e instanceof BundleError, String(e));
      assert.equal((e as Error).message, `rules: "${entry}" pins ${pins}, but an entry names its source by ` +
        `address alone: write ${entry.slice(0, entry.indexOf("@"))}@https://github.com/Getty/karr`);
      return true;
    }, entry);
  }
  for (const entry of ["x@https://github.com/Getty/karr/blob/main/README.md", "x@github.com/Getty/karr/tree/"]) {
    assert.throws(() => parseBundle(`description: D\nskills: ["${entry}"]\n`), (e: unknown) => {
      assert.ok(e instanceof BundleError, String(e));
      assert.ok((e as Error).message.startsWith(`skills: "${entry}": cannot resolve "${entry.slice(2)}": `), (e as Error).message);
      return true;
    }, entry);
  }
  const def = parseBundle("description: D\nskills: [a@github.com/Getty/karr, \"b@https://github.com/Getty/karr\"]\n");
  assert.deepEqual(def.foreign.map((f) => [f.name, f.kind, f.url, f.derivedName]), [
    ["a", "git", "https://github.com/Getty/karr", "karr"], ["b", "git", "https://github.com/Getty/karr", "karr"],
  ]);
});

// ---- catalog scan -------------------------------------------------------------

function source(layout: Record<string, string>): { dir: string; cleanup: () => void } {
  const tmp = makeTmpDir();
  for (const [rel, content] of Object.entries(layout)) {
    mkdirSync(join(tmp.dir, rel, ".."), { recursive: true });
    writeFileSync(join(tmp.dir, rel), content);
  }
  return tmp;
}

const item = (d: string) => `---\ndescription: ${d}\n---\nbody\n`;

test("scan reads bundles/*.yaml and *.yml; a broken bundle carries its error, the scan does not fail", () => {
  const src = source({
    "rules/r1.md": item("r1"),
    "bundles/perl.yaml": "description: Perl\nrules: [r1]\n",
    "bundles/go.yml": "description: Go\n",
    "bundles/broken.yaml": "rules: [r1]\n",
    "bundles/twice.yaml": "description: A\n",
    "bundles/twice.yml": "description: B\n",
    "bundles/README.md": "not a bundle",
  });
  try {
    const cat = scan(src.dir);
    assert.deepEqual(cat.items.map((i) => i.name), ["r1"]);
    const byName = Object.fromEntries(cat.bundles.map((b) => [b.name, b]));
    assert.deepEqual(Object.keys(byName).sort(), ["broken", "go", "perl", "twice"]);
    assert.equal(byName.perl!.def?.description, "Perl");
    assert.equal(byName.perl!.files[0], "bundles/perl.yaml");
    assert.equal(byName.go!.def?.description, "Go");
    assert.match(byName.broken!.error!, /description/);
    assert.match(byName.twice!.error!, /both .*\.yaml and .*\.yml/);
  } finally {
    src.cleanup();
  }
});

// ---- expansion ----------------------------------------------------------------

function catalogOf(layout: Record<string, string>): { cat: Catalog; cleanup: () => void } {
  const src = source(layout);
  return { cat: scan(src.dir), cleanup: src.cleanup };
}

const members = (e: ReturnType<typeof expandBundle>) => e.items.map((i) => `${i.type}:${i.name}`).sort();

test("expandBundle: names and patterns per type, then nested bundles depth first; one item once", () => {
  const { cat, cleanup } = catalogOf({
    "skills/perl-moo/SKILL.md": item("m"),
    "skills/perl-dbi/SKILL.md": item("d"),
    "skills/testing/SKILL.md": item("t"),
    "rules/perl-style.md": item("ps"),
    "rules/go-style.md": item("gs"),
    "agents/perl-reviewer.md": item("r"),
    "bundles/perl.yaml": "description: P\nskills: [perl-*, testing]\nrules: [perl-*, \"*-style\"]\nbundles: [base]\n",
    "bundles/base.yaml": "description: B\nagents: [perl-reviewer]\nskills: [testing]\n",
  });
  try {
    const e = expandBundle(cat, "perl");
    assert.deepEqual(members(e), [
      "agent:perl-reviewer", "rule:go-style", "rule:perl-style", "skill:perl-dbi", "skill:perl-moo", "skill:testing",
    ]);
    assert.deepEqual(e.warnings, []);
    const testing = e.items.find((i) => i.name === "testing")!;
    assert.deepEqual(testing.chains.map((c) => c.path), [["perl"], ["perl", "base"]]);
  } finally {
    cleanup();
  }
});

test("expandBundle: a missing name and a pattern that matches nothing each warn once", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/b.yaml": "description: B\nrules: [r1, ghost, \"zz-*\"]\n",
  });
  try {
    const e = expandBundle(cat, "b");
    assert.deepEqual(members(e), ["rule:r1"]);
    assert.equal(e.warnings.length, 2);
    assert.deepEqual(e.warnings.map((w) => w.bundle), ["b", "b"]);
    assert.match(e.warnings[0]!.message, /ghost/);
    assert.match(e.warnings[1]!.message, /zz-\*/);
  } finally {
    cleanup();
  }
});

test("expandBundle errors: missing bundle, broken nested bundle, cycle named in full", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/a.yaml": "description: A\nbundles: [b]\n",
    "bundles/b.yaml": "description: B\nbundles: [c]\n",
    "bundles/c.yaml": "description: C\nbundles: [a]\n",
    "bundles/outer.yaml": "description: O\nrules: [r1]\nbundles: [broken]\n",
    "bundles/broken.yaml": "nope: 1\n",
    "bundles/dangling.yaml": "description: D\nbundles: [ghost]\n",
  });
  try {
    assert.throws(() => expandBundle(cat, "nope"), (e: unknown) => e instanceof BundleError && /not found/.test((e as Error).message));
    assert.throws(() => expandBundle(cat, "a"), /cycle a → b → c → a/);
    assert.throws(() => expandBundle(cat, "outer"), /broken/);
    assert.throws(() => expandBundle(cat, "dangling"), /ghost/);
  } finally {
    cleanup();
  }
});

test("expandBundle: a diamond is not a cycle", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/top.yaml": "description: T\nbundles: [l, r]\n",
    "bundles/l.yaml": "description: L\nbundles: [d]\n",
    "bundles/r.yaml": "description: R\nbundles: [d]\n",
    "bundles/d.yaml": "description: D\nrules: [r1]\n",
  });
  try {
    const e = expandBundle(cat, "top");
    assert.deepEqual(members(e), ["rule:r1"]);
    assert.deepEqual(e.items[0]!.chains.map((c) => c.path), [["top", "l", "d"], ["top", "r", "d"]]);
  } finally {
    cleanup();
  }
});

test("expandBundle: chain vars, the outer bundle wins over the included one; setters are recorded", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/perl.yaml": "description: P\nbundles: [base]\nvars:\n  v: outer\n",
    "bundles/base.yaml": "description: B\nrules: [r1]\nvars:\n  v: inner\n  w: base-only\n",
  });
  try {
    const chain = expandBundle(cat, "perl").items[0]!.chains[0]!;
    assert.deepEqual(chain.vars, { v: "outer", w: "base-only" });
    assert.deepEqual(chain.setters, { v: "perl", w: "base" });
  } finally {
    cleanup();
  }
});

test("expandBundle: entries of other sources come back with their chain, unexpanded and unwarned", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/b.yaml": "description: B\nrules: [r1]\nbundles: [inner]\nvars:\n  v: outer\n",
    "bundles/inner.yaml": "description: I\nrules: [x@Getty, \"p-*@gitlab.com/peter\"]\nvars:\n  v: inner\n  w: inner\n",
  });
  try {
    const e = expandBundle(cat, "b");
    assert.deepEqual(members(e), ["rule:r1"]);
    assert.deepEqual(e.warnings, []);
    assert.deepEqual(e.foreign.map((f) => [f.type, f.name, f.spec, f.url, f.kind, f.derivedName, f.chain.path]), [
      ["rule", "x", "Getty", "https://github.com/Getty/skills", "git", "getty", ["b", "inner"]],
      ["rule", "p-*", "gitlab.com/peter", "https://gitlab.com/peter/skills", "git", "peter", ["b", "inner"]],
    ]);
    assert.deepEqual(e.foreign[0]!.chain.vars, { v: "outer", w: "inner" });
  } finally {
    cleanup();
  }
});

test("sameIdentity ignores a trailing slash, .git and host case", () => {
  assert.equal(sameIdentity("https://GitHub.com/Getty/skills", "https://github.com/Getty/skills.git/"), true);
  assert.equal(sameIdentity("https://github.com/Getty/skills", "https://github.com/getty/skills"), false);
  assert.equal(sameIdentity("file:///a/b.git", "file:///a/b"), true);
  assert.equal(sameIdentity("https://h/x.tar.gz", "https://h/x.tar.gz"), true);
});

test("expandBundle: a bare * that matches nothing stays silent, as in config (spec §3)", () => {
  const { cat, cleanup } = catalogOf({
    "rules/r1.md": item("r1"),
    "bundles/b.yaml": "description: B\nrules: [r1]\nagents: [\"*\"]\n",
  });
  try {
    assert.deepEqual(expandBundle(cat, "b").warnings, []);
  } finally {
    cleanup();
  }
});
