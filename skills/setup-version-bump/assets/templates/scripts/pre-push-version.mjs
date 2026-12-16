/**
 * git pre-push hook: refresh the base ref (best effort), then run version:check.
 * Local feedback only — CI + branch protection are the real enforcement.
 * Bypass: SKIP_VERSION_CHECK=1 git push   (or git push --no-verify)
 */
import { execSync, spawnSync } from "node:child_process";

const BASE_REF = process.env.VERSION_BASE_REF ?? "origin/dev";
const [remote, branch] = BASE_REF.includes("/")
  ? [
      BASE_REF.slice(0, BASE_REF.indexOf("/")),
      BASE_REF.slice(BASE_REF.indexOf("/") + 1),
    ]
  : ["origin", BASE_REF];

try {
  execSync(`git fetch --quiet ${remote} ${branch}`, {
    stdio: "ignore",
    timeout: 15_000,
  });
} catch {
  console.warn(
    `pre-push: could not fetch ${BASE_REF} (offline?) — using local copy`,
  );
}

const result = spawnSync(process.execPath, ["scripts/check-version-bump.mjs"], {
  stdio: "inherit",
});
if (result.status !== 0) {
  console.error(
    "\npre-push blocked by version:check. Bump with `npm run version:bump -- <patch|minor|major>`, commit, push again.",
  );
}
process.exit(result.status ?? 1);
