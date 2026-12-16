/**
 * Suggest semver level (patch | minor | major) from commits + diff since a git base.
 */
import { execSync } from "node:child_process";

/** @typedef {'major' | 'minor' | 'patch'} SemverLevel */

/** @type {Record<SemverLevel, string>} */
export const RELEASE_TYPE_LABELS = {
  patch: "Patch — bug fix, regression, or internal maintenance",
  minor: "Minor — new feature or capability (backward compatible)",
  major:
    "Major — breaking change (API, auth, data model, or user-facing contract)",
};

const RELEASABLE_PREFIXES = ["src/", "convex/", "public/"];

function run(cmd) {
  return execSync(cmd, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/**
 * @param {string} output
 */
function parseNameStatus(output) {
  return output
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("\t");
      const status = parts[0];
      const file = parts[parts.length - 1];
      return { status: status.charAt(0), file };
    });
}

/** @param {{ status: string; file: string }[]} files */
function mergeFileLists(files) {
  const byPath = new Map();
  for (const f of files) {
    byPath.set(f.file, f);
  }
  return [...byPath.values()];
}

export function gatherReleaseSignals(baseSha) {
  if (!baseSha) {
    return { changedFiles: [], commitSubjects: [], diffSummary: "" };
  }

  const committed = parseNameStatus(
    run(`git diff --name-status ${baseSha}...HEAD`),
  );

  const worktree = mergeFileLists([
    ...parseNameStatus(run("git diff --name-status HEAD")),
    ...parseNameStatus(run("git diff --cached --name-status HEAD")),
    ...run("git ls-files --others --exclude-standard")
      .split("\n")
      .filter(Boolean)
      .map((file) => ({ status: "A", file })),
  ]);
  const allChanged = mergeFileLists([...committed, ...worktree]);

  const commitSubjects = run(`git log --format=%s ${baseSha}..HEAD`)
    .split("\n")
    .filter(Boolean);

  let diffSummary = "";
  try {
    const stat = run(`git diff --shortstat ${baseSha}...HEAD`);
    diffSummary = stat || "no committed diff";
    if (worktree.length > 0) {
      diffSummary += `; +${worktree.length} uncommitted file(s)`;
    }
  } catch {
    diffSummary =
      worktree.length > 0
        ? `${worktree.length} uncommitted file(s)`
        : "unavailable";
  }

  return {
    changedFiles: allChanged,
    commitSubjects,
    diffSummary,
    worktreeCount: worktree.length,
  };
}

/**
 * @param {string} subject
 * @returns {SemverLevel | null}
 */
function levelFromCommitSubject(subject) {
  const s = subject.toLowerCase();
  if (
    /(^|\s)(breaking|break)!?:/.test(s) ||
    s.includes("breaking change") ||
    /!\s*:/.test(subject) ||
    /^[^:]+!:/.test(subject)
  ) {
    return "major";
  }
  if (/(^|\s)(feat|feature|add)(\(|:)/.test(s) || /(^|\s)new\s+/.test(s)) {
    return "minor";
  }
  if (/(^|\s)(fix|bug|hotfix|patch)(\(|:)/.test(s) || /(^|\s)fix\s+/.test(s)) {
    return "patch";
  }
  return null;
}

/**
 * @param {{ status: string; file: string }[]} changedFiles
 * @param {string[]} commitSubjects
 */
export function classifyRelease(changedFiles, commitSubjects) {
  /** @type {string[]} */
  const reasons = [];
  /** @type {SemverLevel} */
  let level = "patch";

  const releasable = changedFiles.filter((f) =>
    RELEASABLE_PREFIXES.some((p) => f.file === p || f.file.startsWith(p)),
  );

  if (releasable.length === 0) {
    return {
      level: "patch",
      label: RELEASE_TYPE_LABELS.patch,
      reasons: [
        "No releasable paths changed — version bump optional unless VERSION_STRICT=1",
      ],
      releasableCount: 0,
    };
  }

  for (const subject of commitSubjects) {
    const fromCommit = levelFromCommitSubject(subject);
    if (fromCommit === "major") {
      level = "major";
      reasons.push(`Commit message indicates breaking change: "${subject}"`);
      break;
    }
    if (fromCommit === "minor" && level !== "major") {
      level = "minor";
      reasons.push(`Commit message indicates feature: "${subject}"`);
    }
    if (fromCommit === "patch" && level === "patch" && reasons.length === 0) {
      reasons.push(`Commit message indicates fix: "${subject}"`);
    }
  }

  const deleted = releasable.filter((f) => f.status === "D");
  if (deleted.length > 0) {
    level = "major";
    reasons.push(
      `Deleted releasable files (${deleted.length}) — confirm breaking vs cleanup: ${deleted
        .slice(0, 3)
        .map((f) => f.file)
        .join(", ")}${deleted.length > 3 ? ", …" : ""}`,
    );
  }

  const added = releasable.filter((f) => f.status === "A" || f.status === "?");
  const newRoutes = added.filter(
    (f) =>
      f.file.includes("/app/") &&
      (f.file.endsWith("page.tsx") || f.file.endsWith("route.ts")),
  );
  if (newRoutes.length > 0 && level !== "major") {
    level = "minor";
    reasons.push(
      `New route/page (${newRoutes.length}): ${newRoutes
        .slice(0, 2)
        .map((f) => f.file)
        .join(", ")}${newRoutes.length > 2 ? ", …" : ""}`,
    );
  }

  const newConvex = added.filter(
    (f) => f.file.startsWith("convex/") && f.file.endsWith(".ts"),
  );
  if (newConvex.length > 0 && level === "patch") {
    level = "minor";
    reasons.push(
      `New Convex module(s): ${newConvex
        .slice(0, 2)
        .map((f) => f.file)
        .join(", ")}`,
    );
  }

  if (releasable.some((f) => f.file === "convex/schema.ts")) {
    if (level !== "major") {
      level = "minor";
      reasons.push(
        "convex/schema.ts changed — use major if existing clients/data break",
      );
    }
  }

  const oauthOrAuth = releasable.filter(
    (f) =>
      f.file.includes("/oauth/") ||
      f.file.includes("clerk") ||
      f.file.includes("/api/mcp"),
  );
  if (oauthOrAuth.length > 0 && level === "patch" && deleted.length > 0) {
    level = "major";
    reasons.push(
      "Auth/OAuth/MCP surface changed with deletions — treat as breaking unless verified",
    );
  }

  if (reasons.length === 0) {
    reasons.push(
      "Modified existing releasable files only — defaulting to patch (bug fix / tweak)",
    );
  }

  return {
    level,
    label: RELEASE_TYPE_LABELS[level],
    reasons,
    releasableCount: releasable.length,
  };
}

/**
 * @param {SemverLevel} level
 * @param {string[]} reasons
 */
export function printReleaseTypeNotice(level, reasons) {
  const lines = [
    "",
    "── Release type (this change set) ──",
    `  type:    ${level.toUpperCase()}`,
    `  meaning: ${RELEASE_TYPE_LABELS[level]}`,
    "  because:",
    ...reasons.map((r) => `    • ${r}`),
    "────────────────────────────────────",
    "",
  ];
  console.log(lines.join("\n"));
}

/**
 * @param {string} baseRef
 */
export function classifySinceBaseRef(baseRef) {
  let baseSha = null;
  try {
    baseSha = run(`git merge-base HEAD ${baseRef}`);
  } catch {
    return null;
  }
  const signals = gatherReleaseSignals(baseSha);
  const result = classifyRelease(signals.changedFiles, signals.commitSubjects);
  return { ...result, baseSha, diffSummary: signals.diffSummary };
}
