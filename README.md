# engineering-workflow-kit

[![setup-ai-workflow installs](https://shieldcn.dev/skills/installs/tarektech/engineering-workflow-kit/setup-ai-workflow.svg?label=setup-ai-workflow)](https://www.skills.sh/tarektech/engineering-workflow-kit/setup-ai-workflow)
[![setup-version-bump installs](https://shieldcn.dev/skills/installs/tarektech/engineering-workflow-kit/setup-version-bump.svg?label=setup-version-bump)](https://www.skills.sh/tarektech/engineering-workflow-kit/setup-version-bump)
[![latest release](https://img.shields.io/github/v/release/tarektech/engineering-workflow-kit)](https://github.com/tarektech/engineering-workflow-kit/releases)

A set of agent skills that set up engineering workflows in your projects. They work the same way in **Claude Code** and **Cursor**. Install them once, then ask your agent to run the one you need.

## Skills in this kit

| Skill | What it sets up |
|---|---|
| [`setup-ai-workflow`](#ai-assisted-workflow) | The four-stage AI workflow: `AGENTS.md`, `docs/` and the five task skills |
| [`setup-version-bump`](#version-bump-enforcement) | Semver bump enforcement for Node projects |

## Install

### With npx skills (recommended)

Install the skills once for your user. The quickest way is the [`skills`](https://skills.sh) CLI (needs Node.js):

```bash
npx skills add tarektech/engineering-workflow-kit -g
```

`-g` installs them for your user. Leave it out to install into the current project only. Add `-a cursor` or `-a claude-code` to choose the agent instead of being asked.

The repository can hold more than one skill (each folder in `skills/` is one). When there are several, `npx skills add` asks which to install. To skip the question:

```bash
npx skills add tarektech/engineering-workflow-kit -g --skill setup-ai-workflow   # only this one
npx skills add tarektech/engineering-workflow-kit -g --skill '*'                 # all of them
npx skills add tarektech/engineering-workflow-kit --list                         # see what is available
```

For example, to install only the version-bump skill:

```bash
npx skills add tarektech/engineering-workflow-kit -g --skill setup-version-bump
```

### From a clone

```bash
git clone https://github.com/tarektech/engineering-workflow-kit.git
```

```bash
cd engineering-workflow-kit && ./install.sh --skill
```

This copies every skill in `skills/` to `~/.claude/skills/`, for example `~/.claude/skills/setup-ai-workflow`. Claude Code reads that folder, and Cursor 2.4 or later also discovers skills there. To install somewhere else, pass `--skill-dir`, for example `./install.sh --skill --skill-dir ~/.cursor/skills`.

To install only some skills, name them, separated by commas. `--list` shows the names:

```bash
./install.sh --list
./install.sh --skill=setup-ai-workflow
./install.sh --skill=setup-version-bump
```

### Without cloning

The installer can download the kit by itself:

```bash
curl -fsSL https://raw.githubusercontent.com/tarektech/engineering-workflow-kit/main/install.sh | bash -s -- --skill
```

This installs every skill. Use `--skill=NAME[,NAME...]` to choose. To install the `setup-ai-workflow` templates into the current directory instead, drop `--skill`. Set `AIWK_REF` to a tag (for example `AIWK_REF=v0.1.0`) to pin a version. As with any piped script, read [`install.sh`](install.sh) first.

### Safe to re-run

The installer never overwrites anything. Files that already exist are listed as skipped. When it installs the `setup-ai-workflow` templates, an existing `.claude/skills` folder is left alone with a warning. If you already have an `AGENTS.md` or `CLAUDE.md`, merge by hand, or let `setup-ai-workflow` propose a merge for you to approve.

### Updating

If you installed with `npx skills`, see what changed, then update:

```bash
npx skills check
```

```bash
npx skills update -g
```

Use `-p` instead of `-g` for a skill installed into the current project. `npx skills` installs from `main`. To stay on a release instead, add a tag, for example `npx skills add tarektech/engineering-workflow-kit@v0.1.1 -g`. See [releases](https://github.com/tarektech/engineering-workflow-kit/releases) for what changed in each version.

If you installed with `./install.sh --skill` or `curl`, the installer skips the existing skill folder, so remove the skill's folder, for example `~/.claude/skills/setup-ai-workflow` (or the folder under your `--skill-dir`), first and install again. With `--link`, `git pull` in your clone is enough.

Updating a skill does not change projects you already set up. The files it installed there, for example `AGENTS.md`, `docs/` and `.agents/skills/`, stay as they are.

## AI-assisted workflow

The `setup-ai-workflow` skill sets up a tool-agnostic, AI-assisted engineering workflow.

You write the rules once, in `AGENTS.md` and `docs/`. Every agent reads the same files and runs the same five task skills: plan → groom → implement → review → finalize. A human approves the plan and reviews the result before anything is merged.

### The four stages

| Stage | What it is | Where it lives |
|---|---|---|
| **01 Planning** | Written project knowledge: architecture, guidelines, conventions, testing, decisions | `docs/` |
| **02 Rules + Skills** | Rules for every agent, plus the task skills | `AGENTS.md`, `.agents/skills/` |
| **03 Daily Work** | A fixed pipeline for every task | `plan-task` → `groom-task` → `implement-task` → `code-review-task` → `finalize-task` |
| **04 Own It** | A human checklist to complete before merging | `docs/review-checklist.md` |

### Set it up

With the skill installed (see [Install](#install)), open any project in Claude Code or Cursor and say:

> set up the AI workflow

The agent detects whether the project is new or existing, confirms what it found with you, installs the templates, fills in `docs/` and `AGENTS.md` from your codebase (marking anything it cannot verify as `TODO: confirm`), and gives you a final report. It does not touch application code.

To copy the templates without the agent, point the installer at your project from a clone:

```bash
./install.sh /path/to/your/project
```

Then replace the `TODO` placeholders in `AGENTS.md` and `docs/` yourself.

### What gets installed in your project

```
AGENTS.md                              rules for all tools (source of truth)
CLAUDE.md                              one line: @AGENTS.md
docs/
  architecture.md                      purpose, stack, modules, boundaries, data flow
  engineering-guidelines.md            errors, logging, dependencies, security
  conventions.md                       naming, structure, commits, PRs, merging
  testing.md                           test/lint commands, what "passing" means
  workflow.md                          the daily pipeline, with an example
  review-checklist.md                  Stage 04: the human sign-off
  decisions/0001-adopt-ai-assisted-workflow.md
.agents/skills/
  plan-task/SKILL.md                   writes plans/<task>.md, then stops for approval
  groom-task/SKILL.md                  splits the plan into small steps with success conditions
  implement-task/SKILL.md              one step at a time, tests and lint after each
  code-review-task/SKILL.md            reviews the diff against plan, docs and rules
  finalize-task/SKILL.md               opens the PR; merges only with explicit approval
.claude/skills -> ../.agents/skills    symlink so Claude Code finds the same skills
```

The installer also adds `CLAUDE.local.md` and `.claude/settings.local.json` to `.gitignore`.

### How it stays tool-agnostic

- **`AGENTS.md` is the single source of truth.** `CLAUDE.md` only imports it with `@AGENTS.md`, so Claude Code and Cursor read identical rules.
- **Skills live in `.agents/skills/`.** `.claude/skills` is a symlink to that folder, so there is one copy to edit. If symlinks are not available (for example on some Windows setups), the installer copies the folder instead and tells you to re-copy after editing.
- **A command table is the fallback.** `AGENTS.md` maps each command (`plan-task`, `groom-task`, ...) to its `SKILL.md`. If a tool does not discover skills, saying "run plan-task" still works, because the agent opens the file listed in the table.

### Daily use

Say the command in chat. Tools that discover skills may also offer them as `/plan-task` and so on.

| # | Command | The agent | You |
|---|---|---|---|
| 1 | `plan-task` | Reads the docs and rules, writes `plans/<task>.md`, stops | **Approve the plan** |
| 2 | `groom-task` | Splits the plan into small steps, each with a success condition | Check the steps |
| 3 | `implement-task` | Builds one step at a time, runs tests and lint | Monitor |
| 4 | `code-review-task` | Reviews the diff against the plan, architecture and rules | Read the findings |
| 5 | *(you)* | Waits | **Complete `docs/review-checklist.md`** |
| 6 | `finalize-task` | Opens the PR, merges only if you say so | Approve |

Example:

```
plan-task: add CSV export to reports
```

### Check that your tool sees the skills

Ask in both Claude Code and Cursor:

> List the workflow skills you can see and the file each one comes from.

If a tool does not list them, use the command table ("run plan-task") and update Cursor to 2.4 or later.

## Version-bump enforcement

The `setup-version-bump` skill makes a Node project follow one rule: if a branch changes releasable files (for example `src/`), the committed `package.json` version must be higher than on the base branch. It also suggests patch, minor or major from your commit messages and the diff.

### How it is enforced

| Layer | What it does | Bypass |
|---|---|---|
| pre-push hook | Fetches the base branch and runs the check. Local feedback only | `SKIP_VERSION_CHECK=1 git push` or `git push --no-verify` |
| CI (`.github/workflows/version-check.yml`) | Runs the check on pull requests against their base branch | PR label `no-version-bump` |
| Branch protection (GitHub settings) | Requires `version-check` to pass. This is the real enforcement | none |

### Set it up

With the skill installed (see [Install](#install)), open a Node project and say "set up version bump enforcement".

The agent detects your base branch, releasable folders, package manager and existing git hooks, copies the scripts, and asks before it changes `package.json`, installs `simple-git-hooks` or touches GitHub.

To copy the files without the agent, run `bash skills/setup-version-bump/scripts/install.sh /path/to/project`, then merge the `package.json` block and customize the base ref and releasable paths by hand, as [`SKILL.md`](skills/setup-version-bump/SKILL.md) describes.

### Daily use

In the project:

```bash
npm run version:show                           # current vs base version, suggested release type
npm run version:bump -- patch                  # or minor, major; updates package.json and package-lock.json
node scripts/bump-version.mjs patch --dry-run  # preview only
npm run version:check                          # the same check CI runs
```

Needs Node.js 18 or later and `package.json` at the repository root.

## Compatibility

| Tool | How it picks up the workflow |
|---|---|
| Claude Code | `CLAUDE.md` → `@AGENTS.md`; skills via `.claude/skills` |
| Cursor 2.4+ | `AGENTS.md`; skills via `.agents/skills` or `.claude/skills`, with the command table as fallback |
| Other agents that read `AGENTS.md` | Rules from `AGENTS.md`; skills via the command table |

The installer needs `bash`. Installing without a clone also needs `curl` and `tar`. It runs on Linux, macOS (including the default bash 3.2) and Git Bash on Windows. Installing with `npx skills add` needs Node.js instead; the skill still runs its bundled `scripts/install.sh` with `bash`. `setup-version-bump` needs Node.js 18 or later in the project it sets up.

## Repository layout

```
install.sh                         installer (templates into a project, or the skills for your user)
skills/                            one folder per installable skill
skills/setup-ai-workflow/
  SKILL.md                         the setup skill your agent follows
  scripts/install.sh               the non-overwriting template copier
  assets/templates/                everything that lands in your project
skills/setup-version-bump/
  SKILL.md                         the version-bump setup skill
  scripts/install.sh               copies the scripts and workflow into a Node project
  assets/templates/                scripts/*.mjs and .github/workflows/version-check.yml
  assets/rules/                    agent rules, merged into AGENTS.md by the skill
tests/smoke.sh                     end-to-end installer tests
tests/version-bump.sh              copier and version-bump script tests
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are tracked in [CHANGELOG.md](CHANGELOG.md).

## Credits

The four-stage structure of this workflow is based on the **"AI for Software Engineers Guide" by Tech Yehia**. Read the original guide for the full reasoning behind it.

This repository is an independent, tool-agnostic implementation. It is not affiliated with or endorsed by Tech Yehia, and it does not include the guide's PDF, text or branding.

## License

[MIT](LICENSE) © tarektech
