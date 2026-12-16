---
name: setup-version-bump
description: Set up semver version-bump enforcement in a Node project - scripts that fail when releasable files change without a package.json version bump, a pre-push hook, a GitHub Actions gate and agent rules. Use this whenever the user says "set up version bump enforcement", "enforce version bumps", "require a version bump on PRs", "add a version check", or wants package.json versions bumped (patch/minor/major) on every release-relevant change, even if they don't name the skill.
---

# Setup Version Bump

Rule it installs: if a branch changes releasable files (for example `src/`), the committed `package.json` version must be greater than the version at the merge-base with the base branch. It also suggests patch, minor or major from commit subjects and the diff.

Three layers:

| Layer | Role | Bypass |
|---|---|---|
| pre-push hook | local feedback only | `SKIP_VERSION_CHECK=1 git push`, `git push --no-verify` |
| CI job `version-check` | the gate on PRs | PR label `no-version-bump` |
| branch protection | real enforcement: requires `version-check` | none |

Files installed in the target project:

```
scripts/semver.mjs  classify-release.mjs  check-version-bump.mjs  bump-version.mjs
scripts/version-show.mjs  pre-push-version.mjs  install-git-hooks.mjs
.github/workflows/version-check.yml
```

`$SKILL_DIR` below means the folder that contains this SKILL.md.

## Ground rules
1. Never overwrite. The install script skips existing files; merge by hand only after the user approves.
2. Ask before editing `package.json`, installing a dependency, or changing anything on GitHub.
3. Do not modify application code. Change the installed scripts only as step 3 says.
4. Never write secrets into any file.
5. Anything you cannot verify: write `TODO: confirm` and list it in the final report.

## Steps

### 1. Detect and confirm
Inspect the repo and report what you found, then wait for the user's go-ahead:
- `package.json` at the root? If not, stop. Monorepo (workspaces or several `package.json`)? Stop and ask: the scripts assume the root `package.json` and the root as working directory.
- `version` is a valid `x.y.z`? If not, propose one and ask.
- Base branch: `origin/dev` if it exists, otherwise the remote's default branch (`git symbolic-ref refs/remotes/origin/HEAD`; if that fails, `git ls-remote --symref origin HEAD`). No remote, or still unclear: ask.
- Package manager, from the lockfile: npm, pnpm, yarn or bun.
- Hooks already in use: `.husky/`, `lefthook.yml`, `git config core.hooksPath`, a `simple-git-hooks` block, or any file in `.git/hooks/` that does not end in `.sample` (git-lfs, the pre-commit framework, hand-written hooks).
- Existing `prepare` script, existing `version:*` scripts, and any of the 7 script names already in `scripts/`.
- Releasable paths: the top-level folders that ship.
- Stack: Next.js app router? Convex? Clerk, OAuth or MCP routes?
- Hosted on GitHub? If not, skip the workflow and step 6, and say so.
- Agent rules in use: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`.

### 2. Install the files
From the target repo root:

```bash
bash "$SKILL_DIR/scripts/install.sh" .
```

Read its output. For skipped files, propose a diff and wait for approval.

### 3. Customize
The scripts ship with the defaults of the project they came from. Change:
- Base ref: the `VERSION_BASE_REF` default (`origin/dev`) in `check-version-bump.mjs`, `bump-version.mjs`, `version-show.mjs` and `pre-push-version.mjs`.
- PR branches: `on.pull_request.branches` in `version-check.yml`.
- Releasable paths: `RELEASABLE_PREFIXES` in both `check-version-bump.mjs` (the gate) and `classify-release.mjs` (the suggestion). Replace `src/`, `convex/`, `public/` with the project's paths. Remove `scripts/run-convex.mjs` and `scripts/with-extra-ca.mjs`.
- Stack heuristics in `classifyRelease()`: keep, adapt or delete the Next.js route, Convex and Clerk/OAuth/MCP blocks. Keep the commit-subject and deleted-files rules.
- Not npm: `bump-version.mjs` only warns about the missing `package-lock.json`; delete the lock block to silence it.
- `node-version` in the workflow, if the project pins another version (scripts need Node 18 or later).

### 4. Merge package.json
Show the diff first; apply after approval.

```json
{
  "scripts": {
    "version:show": "node scripts/version-show.mjs",
    "version:type": "node scripts/version-show.mjs",
    "version:bump": "node scripts/bump-version.mjs",
    "version:check": "node scripts/check-version-bump.mjs",
    "version:prepush": "node scripts/pre-push-version.mjs",
    "prepare": "node scripts/install-git-hooks.mjs"
  },
  "simple-git-hooks": {
    "pre-push": "node scripts/pre-push-version.mjs"
  }
}
```

- Never replace an existing script. On a name clash, ask.
- Existing `prepare`: chain it, `"<existing> && node scripts/install-git-hooks.mjs"`.
- Existing hook manager or existing hooks: add neither the `simple-git-hooks` block nor the `prepare` entry, and do not run `npx simple-git-hooks`: it overwrites and deletes hooks it does not manage, and those are not in Git. Add `node scripts/pre-push-version.mjs` to the existing pre-push hook instead (create one with the same mechanism if there is none).
- Otherwise install the dev dependency with the project's package manager (`npm i -D`, `pnpm add -D`, `yarn add -D` or `bun add -d simple-git-hooks`), then run `npx simple-git-hooks` once.

### 5. Agent rules
Append the bodies of `$SKILL_DIR/assets/rules/version-bump.mdc` and `$SKILL_DIR/assets/rules/release-change-type.mdc`, without their frontmatter, to `AGENTS.md`. Rewrite them to describe what was actually installed: paths, base ref, the hook mechanism, the stack rows, and whether branch protection is set. Leave out layers that were skipped. No `AGENTS.md`: ask whether to create it or use `CLAUDE.md`. If the project uses `.cursor/rules/`, offer to also copy the two `.mdc` files there, never only there.

### 6. GitHub
Ask first. If the user declines, list these as manual steps:
- `gh label create no-version-bump --description "Skip version-check"`
- Branch protection or a ruleset on the base branches: require a PR and the status check `version-check`. Give the user the settings path; change it yourself only if asked.

### 7. Verify
1. `node scripts/check-version-bump.mjs` must not print `skip (`. If it does, the base ref is wrong and the local check is silently off: fix it first. `npm run version:show` must also print a real base version.
2. `grep -n '?? "origin/dev"' scripts/*.mjs` finds nothing, unless `origin/dev` is the chosen base.
3. Each releasable prefix matches files: `git ls-files <prefix>` is not empty. A prefix that matches nothing makes the check pass everywhere, CI included.
4. On GitHub projects, `.github/workflows/version-check.yml` exists.
5. `node scripts/bump-version.mjs patch --dry-run` shows before and after, and `package.json` is unchanged.
6. `.git/hooks/pre-push` exists (or the existing hook manager calls the script).
7. With approval, run a scratch test. Commit the setup first, so the scratch branch cannot take the `package.json` merge with it. Then on a scratch branch: change a releasable file, commit, `npm run version:check` fails; `npm run version:bump -- patch`, commit, it prints `version:check ok`. Switch back and delete the scratch branch.
8. Leave the PR and branch-protection checks to the user.

### 8. Final report
1. Files created or skipped, and the `package.json` changes.
2. Every customization made in step 3.
3. All `TODO: confirm` items and the manual GitHub steps left.
4. Bypasses: `SKIP_VERSION_CHECK=1 git push`, `git push --no-verify`, label `no-version-bump`.
5. Gotchas: only the committed version counts; when two PRs bump to the same version, rebase the second and bump again; in PowerShell `npm run version:bump -- patch --dry-run` does a real bump, so preview with `node scripts/bump-version.mjs patch --dry-run`.

Then stop.
