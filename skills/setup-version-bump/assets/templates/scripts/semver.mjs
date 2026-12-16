/** @typedef {'major' | 'minor' | 'patch'} SemverLevel */

/**
 * @param {string} version
 */
export function parseSemver(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-.+)?$/.exec(version);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/**
 * @param {{ major: number; minor: number; patch: number }} parts
 */
export function formatSemver(parts) {
  return `${parts.major}.${parts.minor}.${parts.patch}`;
}

/**
 * @param {string} version
 * @param {SemverLevel} level
 */
export function bumpSemver(version, level) {
  const parts = parseSemver(version);
  if (!parts) {
    throw new Error(`Invalid semver: ${version}`);
  }
  switch (level) {
    case "major":
      return formatSemver({ major: parts.major + 1, minor: 0, patch: 0 });
    case "minor":
      return formatSemver({
        major: parts.major,
        minor: parts.minor + 1,
        patch: 0,
      });
    case "patch":
      return formatSemver({
        major: parts.major,
        minor: parts.minor,
        patch: parts.patch + 1,
      });
    default:
      throw new Error(`Unknown level: ${level}`);
  }
}

/**
 * @returns {-1 | 0 | 1}
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  return 0;
}

/**
 * @param {string} before
 * @param {string} after
 */
export function describeVersionChange(before, after) {
  const b = parseSemver(before);
  const a = parseSemver(after);
  if (!b || !a) return "unknown";

  if (a.major !== b.major) {
    return `major ${b.major}.${b.minor}.${b.patch} → ${a.major}.${a.minor}.${a.patch} (major +1, minor/patch reset)`;
  }
  if (a.minor !== b.minor) {
    return `minor ${b.major}.${b.minor}.${b.patch} → ${a.major}.${a.minor}.${a.patch} (minor +1, patch reset)`;
  }
  if (a.patch !== b.patch) {
    return `patch ${b.major}.${b.minor}.${b.patch} → ${a.major}.${a.minor}.${a.patch} (patch +1)`;
  }
  return "unchanged";
}

/** @type {SemverLevel[]} */
export const SEMVER_LEVELS = ["major", "minor", "patch"];

/**
 * @param {string} name
 * @param {string} before
 * @param {string} after
 * @param {SemverLevel | 'check' | 'preview'} context
 */
export function printVersionNotice(name, before, after, context) {
  const title =
    context === "check"
      ? "version check"
      : context === "preview"
        ? "version preview"
        : `version bump (${context})`;

  const lines = [
    "",
    `══ ${name} — ${title} ══`,
    `  before:  ${before}`,
    `  after:   ${after}`,
    `  change:  ${describeVersionChange(before, after)}`,
    "════════════════════════════════════",
    "",
  ];
  console.log(lines.join("\n"));
}
