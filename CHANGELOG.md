# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- README: installs badge, and how to update or pin the skill.
- `install.sh` supports several skills: `--skill` installs every skill in `skills/`, `--skill=NAME[,NAME...]` installs only those, and `--list` shows what is available. README documents picking skills with `npx skills add --skill`.
- `setup-version-bump` skill: adds semver bump enforcement to a Node project: version scripts (`version:show`, `version:bump`, `version:check`), a pre-push hook, a `version-check` GitHub Actions gate and agent rules. Its copier never overwrites and leaves `package.json` to the agent, with your approval.

### Changed
- README: reorganized around the kit's skills: one Install section for every skill, then one section per skill, with an installs badge for each.
- Repository renamed from `tarektech/ai-workflow-kit` to `tarektech/engineering-workflow-kit`. Links, the release badge and install commands in `README.md`, `CONTRIBUTING.md` and `install.sh` use the new name. GitHub redirects the old one.

### Fixed
- README: the installs badges and their skills.sh links point at `tarektech/ai-workflow-kit` again, where skills.sh keeps the install counts. Under the new name they showed "not found".

## [0.1.1] - 2026-12-16

### Added
- Release workflow: pushing a `vX.Y.Z` tag runs the checks and publishes a GitHub release with that version's notes from this changelog.
- README: install the `setup-ai-workflow` skill with `npx skills add tarektech/ai-workflow-kit`.

## [0.1.0] - 2026-10-28

### Added
- `setup-ai-workflow` skill: detects a new or existing project, installs the templates, fills in `docs/` and `AGENTS.md`, verifies, and reports.
- Templates for the four stages: `docs/` (Planning), `AGENTS.md` and `.agents/skills/` (Rules + Skills), the five task skills `plan-task`, `groom-task`, `implement-task`, `code-review-task` and `finalize-task` (Daily Work), and `docs/review-checklist.md` (Own It).
- `CLAUDE.md` that imports `AGENTS.md`, and a `.claude/skills` symlink to `.agents/skills`, with a copy fallback when symlinks are unavailable.
- Command table in `AGENTS.md` as a fallback for tools that do not discover skills.
- Root `install.sh`: installs the templates into a project, or the skill for your user (`--skill`, `--skill-dir`, `--link`), and works when piped from `curl`. It never overwrites existing files.
- Smoke tests (`tests/smoke.sh`) and CI with ShellCheck on Linux and macOS.

### Fixed
- The template installer no longer joins its first `.gitignore` entry onto the last line when the existing `.gitignore` has no trailing newline.

[Unreleased]: https://github.com/tarektech/engineering-workflow-kit/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/tarektech/engineering-workflow-kit/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/tarektech/engineering-workflow-kit/releases/tag/v0.1.0
