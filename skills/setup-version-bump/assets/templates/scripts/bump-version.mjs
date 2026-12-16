import { readFileSync, writeFileSync } from "node:fs";
import {
  classifySinceBaseRef,
  RELEASE_TYPE_LABELS,
} from "./classify-release.mjs";
import { bumpSemver, printVersionNotice, SEMVER_LEVELS } from "./semver.mjs";

const BASE_REF = process.env.VERSION_BASE_REF ?? "origin/dev";

const PKG = "package.json";
const LOCK = "package-lock.json";

const args = process.argv.slice(2).filter((a) => a !== "--");
const levelArg = args.find((a) => !a.startsWith("-"));
const dryRun =
  args.includes("--dry-run") || process.env.VERSION_DRY_RUN === "1";

if (
  !levelArg ||
  !SEMVER_LEVELS.includes(
    /** @type {import('./semver.mjs').SemverLevel} */ (levelArg),
  )
) {
  console.error(
    [
      "Usage: node scripts/bump-version.mjs <major|minor|patch> [--dry-run]",
      "",
      "  major — x+1.0.0   (breaking changes)",
      "  minor — x.y+1.0   (new features)",
      "  patch — x.y.z+1   (fixes)",
    ].join("\n"),
  );
  process.exit(1);
}

/** @type {import('./semver.mjs').SemverLevel} */
const level = levelArg;

const pkg = JSON.parse(readFileSync(PKG, "utf8"));
const before = pkg.version;
const after = bumpSemver(before, level);

printVersionNotice(pkg.name, before, after, level);

const classification = classifySinceBaseRef(BASE_REF);
if (classification && classification.releasableCount > 0) {
  console.log(
    `Release type you chose:     ${level.toUpperCase()} — ${RELEASE_TYPE_LABELS[level]}`,
  );
  console.log(
    `Release type for this diff:   ${classification.level.toUpperCase()} — ${classification.label}`,
  );
  if (classification.level !== level) {
    console.warn(
      `\nwarn — bump level "${level}" differs from suggested "${classification.level}" for current diff.`,
    );
    for (const r of classification.reasons) {
      console.warn(`  • ${r}`);
    }
    console.warn("");
  } else {
    console.log("Match: bump level aligns with suggested release type.\n");
  }
}

if (dryRun) {
  console.log("(dry-run — package.json not modified)\n");
  process.exit(0);
}

pkg.version = after;
writeFileSync(PKG, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

try {
  const lock = JSON.parse(readFileSync(LOCK, "utf8"));
  lock.version = after;
  if (lock.packages?.[""]) {
    lock.packages[""].version = after;
  }
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
} catch {
  console.warn(`warn — could not update ${LOCK}; run npm install if needed`);
}

console.log(`Updated ${PKG} and ${LOCK}.\n`);
