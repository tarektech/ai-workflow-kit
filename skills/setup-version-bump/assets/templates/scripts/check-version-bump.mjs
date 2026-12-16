/**
 * Fail if releasable paths changed since merge-base but package.json version did not increase.
 *
 * Env:
 *   VERSION_BASE_REF — ref to compare against (default: origin/dev)
 *   VERSION_STRICT=1 — require bump even when only lockfile/docs change (default: scoped paths)
 *   SKIP_VERSION_CHECK=1 — bypass locally (ignored in CI)
 *   CI — when set, a missing base is a failure instead of a skip
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  classifyRelease,
  gatherReleaseSignals,
  printReleaseTypeNotice,
} from "./classify-release.mjs";
import {
  bumpSemver,
  compareSemver,
  printVersionNotice,
  SEMVER_LEVELS,
} from "./semver.mjs";

const BASE_REF = process.env.VERSION_BASE_REF ?? "origin/dev";
const STRICT = process.env.VERSION_STRICT === "1";
const IN_CI = Boolean(process.env.CI);

if (process.env.SKIP_VERSION_CHECK === "1" && !IN_CI) {
  console.warn("version:check — SKIPPED (SKIP_VERSION_CHECK=1)");
  process.exit(0);
}

/** Skip locally, fail in CI (a silent pass there would defeat enforcement). */
function skipOrFail(message) {
  if (IN_CI) {
    console.error(`version:check FAILED — ${message}`);
    process.exit(1);
  }
  console.warn(`version:check — skip (${message})`);
  process.exit(0);
}

const RELEASABLE_PREFIXES = [
  "src/",
  "convex/",
  "public/",
  "scripts/run-convex.mjs",
  "scripts/with-extra-ca.mjs",
];

function run(cmd) {
  return execSync(cmd, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function readVersionFromRef(ref) {
  try {
    const raw = run(`git show ${ref}:package.json`);
    return JSON.parse(raw).version;
  } catch {
    return null;
  }
}

function mergeBase(ref) {
  try {
    return run(`git merge-base HEAD ${ref}`);
  } catch {
    return null;
  }
}

function changedFilesSince(baseSha) {
  if (!baseSha) return [];
  const out = run(`git diff --name-only ${baseSha}...HEAD`);
  return out ? out.split("\n").filter(Boolean) : [];
}

function isReleasableChange(files) {
  if (STRICT) {
    return files.some((f) => f !== "package.json" && f !== "package-lock.json");
  }
  return files.some((f) =>
    RELEASABLE_PREFIXES.some((prefix) => f === prefix || f.startsWith(prefix)),
  );
}

function printBumpSuggestions(current, baseVersion, recommendedLevel) {
  console.error(`\nSuggested bumps (recommended: ${recommendedLevel}):\n`);
  for (const level of SEMVER_LEVELS) {
    const next = bumpSemver(current, level);
    const tag =
      level === recommendedLevel ? " ← recommended for this change" : "";
    console.error(`  npm run version:bump -- ${level}`);
    console.error(`    ${current} → ${next}${tag}\n`);
  }
  printVersionNotice(
    JSON.parse(readFileSync("package.json", "utf8")).name,
    baseVersion,
    current,
    "check",
  );
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
// Committed version: an uncommitted bump must not satisfy the check.
const headVersion = readVersionFromRef("HEAD") ?? pkg.version;
const baseSha = mergeBase(BASE_REF);

if (!baseSha) {
  skipOrFail(
    `no merge-base with ${BASE_REF}; fetch full history or set VERSION_BASE_REF`,
  );
}

const changed = changedFilesSince(baseSha);
const signals = gatherReleaseSignals(baseSha);
const releaseType = classifyRelease(
  signals.changedFiles,
  signals.commitSubjects,
);
printReleaseTypeNotice(releaseType.level, releaseType.reasons);

if (!isReleasableChange(changed)) {
  process.exit(0);
}

const baseVersion = readVersionFromRef(baseSha) ?? readVersionFromRef(BASE_REF);
if (!baseVersion) {
  skipOrFail(`no package.json on ${BASE_REF}`);
}

if (compareSemver(headVersion, baseVersion) <= 0) {
  console.error(
    [
      "version:check FAILED — releasable files changed but version was not bumped above base.",
      `  package (HEAD):  ${headVersion}`,
      `  base (${BASE_REF}):  ${baseVersion}`,
      "  If another PR already bumped the base: rebase, then bump again.",
    ].join("\n"),
  );
  printBumpSuggestions(headVersion, baseVersion, releaseType.level);
  process.exit(1);
}

printVersionNotice(pkg.name, baseVersion, headVersion, "check");
console.log("version:check ok\n");
