/** npm `prepare`: install git hooks locally; no-op in CI/Vercel or outside a git checkout. */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

if (process.env.CI || process.env.VERCEL || !existsSync(".git")) {
  process.exit(0);
}

const result = spawnSync("npx", ["simple-git-hooks"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (result.status !== 0) {
  console.warn(
    "warn — simple-git-hooks failed; run `npx simple-git-hooks` manually",
  );
}
