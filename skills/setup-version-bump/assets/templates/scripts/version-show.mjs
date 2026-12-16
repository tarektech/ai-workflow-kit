import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  classifySinceBaseRef,
  printReleaseTypeNotice,
} from "./classify-release.mjs";
import {
  bumpSemver,
  compareSemver,
  printVersionNotice,
  SEMVER_LEVELS,
} from "./semver.mjs";

const BASE_REF = process.env.VERSION_BASE_REF ?? "origin/dev";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const current = pkg.version;

function run(cmd) {
  return execSync(cmd, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function versionOnRef(ref) {
  try {
    return JSON.parse(run(`git show ${ref}:package.json`)).version;
  } catch {
    return null;
  }
}

let baseLabel = BASE_REF;
let baseVersion = versionOnRef(BASE_REF);

try {
  const merge = run(`git merge-base HEAD ${BASE_REF}`);
  const atMerge = versionOnRef(merge);
  if (atMerge) {
    baseVersion = atMerge;
    baseLabel = `merge-base(${BASE_REF})`;
  }
} catch {
  // use ref directly or null
}

console.log(`\n══ ${pkg.name} — version state ══`);
console.log(`  current (package.json):  ${current}`);
console.log(
  `  base (${baseLabel}):  ${baseVersion ?? "(unavailable — fetch origin or set VERSION_BASE_REF)"}`,
);

const classification = classifySinceBaseRef(BASE_REF);
if (classification) {
  console.log(`  diff:      ${classification.diffSummary}`);
  printReleaseTypeNotice(classification.level, classification.reasons);
  const recommended = bumpSemver(current, classification.level);
  console.log(
    `Recommended bump: npm run version:bump -- ${classification.level}`,
  );
  console.log(`  ${current} → ${recommended}\n`);
}

if (baseVersion) {
  const cmp = compareSemver(current, baseVersion);
  if (cmp > 0) {
    printVersionNotice(pkg.name, baseVersion, current, "check");
    console.log("Status: version is ahead of base ✓\n");
  } else if (cmp === 0) {
    console.log(
      "Status: version matches base — bump required if shipping releasable changes.\n",
    );
  } else {
    console.log("Status: current version is BEHIND base (unexpected).\n");
  }
}

console.log("All bump options from current:");
for (const level of SEMVER_LEVELS) {
  const next = bumpSemver(current, level);
  console.log(`  ${level.padEnd(6)} → ${next}`);
}
console.log("");
