#!/usr/bin/env bash
# Checks for the setup-version-bump skill: its copier, and the template scripts
# run end to end in throwaway git repos. Run from anywhere: bash tests/version-bump.sh
set -euo pipefail
# The scripts change behavior on these (CI=true in GitHub Actions); start clean.
unset CI VERCEL VERSION_BASE_REF VERSION_STRICT SKIP_VERSION_CHECK VERSION_DRY_RUN

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COPIER="$ROOT/skills/setup-version-bump/scripts/install.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass=0
ok()   { pass=$((pass + 1)); echo "ok   $*"; }
fail() { echo "FAIL $*" >&2; exit 1; }
quiet() { "$@" >"$WORK/out.log" 2>&1 || { cat "$WORK/out.log" >&2; fail "command failed: $*"; }; }

command -v node >/dev/null || fail "node is required (>= 18)"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ] || fail "node >= 18 is required"

# 1. Fresh Node project (path with a space) gets all 8 files; package.json untouched
P="$WORK/my project"; mkdir -p "$P"
printf '{\n  "name": "demo",\n  "version": "1.0.0"\n}\n' > "$P/package.json"
cp "$P/package.json" "$WORK/pkg.before"
quiet bash "$COPIER" "$P"
for f in semver classify-release check-version-bump bump-version version-show pre-push-version install-git-hooks; do
  [ -f "$P/scripts/$f.mjs" ] || fail "missing scripts/$f.mjs"
done
[ -f "$P/.github/workflows/version-check.yml" ] || fail "missing workflow"
grep -q "^Created (8)" "$WORK/out.log" || fail "expected 8 created files"
cmp -s "$P/package.json" "$WORK/pkg.before" || fail "copier changed package.json"
[ ! -e "$P/.gitignore" ] || fail "copier created .gitignore"
ok "copier installs 8 files, leaves package.json alone"

# 2. Re-run creates nothing
quiet bash "$COPIER" "$P"
grep -q "^Created (0)" "$WORK/out.log" || fail "second run created files"
grep -q "^Skipped, already exist (8)" "$WORK/out.log" || fail "second run did not skip 8"
ok "copier idempotent"

# 3. Existing files are never overwritten
E="$WORK/existing"; mkdir -p "$E/scripts"
echo '{"name":"e","version":"0.1.0"}' > "$E/package.json"
echo "// mine" > "$E/scripts/semver.mjs"
quiet bash "$COPIER" "$E"
[ "$(cat "$E/scripts/semver.mjs")" = "// mine" ] || fail "semver.mjs was overwritten"
grep -q "= scripts/semver.mjs" "$WORK/out.log" || fail "semver.mjs not reported as skipped"
ok "copier keeps existing files"

# 4. Not a Node project: fails, creates nothing
N="$WORK/not-node"; mkdir -p "$N"
if bash "$COPIER" "$N" >"$WORK/out.log" 2>&1; then fail "copier accepted a dir without package.json"; fi
grep -q "package.json" "$WORK/out.log" || fail "no package.json message"
[ -z "$(ls -A "$N")" ] || fail "copier wrote into a non-Node dir"
if bash "$COPIER" "$WORK/does-not-exist" >/dev/null 2>&1; then fail "missing target accepted"; fi
ok "copier rejects non-Node and missing targets"

# --- The template scripts, run in throwaway git repos (base branch: main, no remote) ---
export VERSION_BASE_REF=main

# new_repo DIR: Node project on main with the scripts committed, then on branch "feature"
new_repo() {
  mkdir -p "$1/src"
  (
    cd "$1"
    git init -q
    git symbolic-ref HEAD refs/heads/main
    git config user.name test; git config user.email test@example.com; git config commit.gpgsign false; git config core.autocrlf false
    printf '{\n  "name": "demo",\n  "version": "1.0.0"\n}\n' > package.json
    echo "export const a = 1;" > src/a.js
    echo "# demo" > README.md
  )
  quiet bash "$COPIER" "$1"
  (cd "$1" && git add -A && git commit -q -m "init" && git checkout -q -b feature)
}
commit_all() { (cd "$1" && git add -A && git commit -q -m "$2"); }
# run_in DIR CMD...: output to $WORK/out.log, exit code to $rc
run_in() { local d="$1"; shift; set +e; (cd "$d" && "$@") >"$WORK/out.log" 2>&1; rc=$?; set -e; }
has() { grep -qF -- "$1" "$WORK/out.log" || { cat "$WORK/out.log" >&2; fail "output lacks: $1"; }; }
lacks() { if grep -qF -- "$1" "$WORK/out.log"; then cat "$WORK/out.log" >&2; fail "output has: $1"; fi; }
rc_is() { [ "$rc" = "$1" ] || { cat "$WORK/out.log" >&2; fail "exit $rc, expected $1 ($2)"; }; }
json() { node -p "const j = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')); $2" "$1"; }

# 5-10, 13-16, 21: one repo walked through the life of a change
R="$WORK/r1"; new_repo "$R"
echo "more" >> "$R/README.md"; commit_all "$R" "docs: readme"
run_in "$R" node scripts/check-version-bump.mjs
rc_is 0 "non-releasable change"; lacks "FAILED"
ok "check passes when only non-releasable files change"

echo "export const b = 2;" >> "$R/src/a.js"; commit_all "$R" "fix: a"
run_in "$R" node scripts/check-version-bump.mjs
rc_is 1 "unbumped src change"; has "version:check FAILED"; has "npm run version:bump -- patch"; has "1.0.0 → 1.0.1"
ok "check fails on an unbumped releasable change, suggests patch"

run_in "$R" node scripts/bump-version.mjs patch --dry-run
rc_is 0 "dry-run"; has "dry-run"
[ "$(json "$R/package.json" j.version)" = "1.0.0" ] || fail "--dry-run changed package.json"
run_in "$R" env VERSION_DRY_RUN=1 node scripts/bump-version.mjs minor
has "1.1.0"
[ "$(json "$R/package.json" j.version)" = "1.0.0" ] || fail "VERSION_DRY_RUN=1 changed package.json"
ok "dry runs leave package.json alone"

run_in "$R" env SKIP_VERSION_CHECK=1 node scripts/check-version-bump.mjs
rc_is 0 "local bypass"; has "SKIPPED"
run_in "$R" env CI=true SKIP_VERSION_CHECK=1 node scripts/check-version-bump.mjs
rc_is 1 "bypass in CI"
ok "SKIP_VERSION_CHECK works locally, is ignored in CI"

run_in "$R" env VERSION_BASE_REF=origin/nope node scripts/check-version-bump.mjs
rc_is 0 "missing base, local"; has "skip"
run_in "$R" env CI=true VERSION_BASE_REF=origin/nope node scripts/check-version-bump.mjs
rc_is 1 "missing base, CI"; has "FAILED"
ok "missing base ref skips locally, fails in CI"

run_in "$R" node scripts/pre-push-version.mjs
rc_is 1 "pre-push unbumped"; has "pre-push blocked"
ok "pre-push hook blocks an unbumped push"

run_in "$R" node scripts/bump-version.mjs patch
rc_is 0 "bump patch"
[ "$(json "$R/package.json" j.version)" = "1.0.1" ] || fail "bump did not write 1.0.1"
run_in "$R" node scripts/check-version-bump.mjs
rc_is 1 "uncommitted bump"
ok "an uncommitted bump does not satisfy the check"

commit_all "$R" "chore: bump to 1.0.1"
run_in "$R" node scripts/check-version-bump.mjs
rc_is 0 "committed bump"; has "version:check ok"
run_in "$R" node scripts/pre-push-version.mjs
rc_is 0 "pre-push after bump"
ok "committed bump passes the check and the pre-push hook"

# 11. package-lock.json is kept in step
R="$WORK/r-lock"; new_repo "$R"
printf '{\n  "name": "demo",\n  "version": "1.0.0",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "demo",\n      "version": "1.0.0"\n    }\n  }\n}\n' > "$R/package-lock.json"
run_in "$R" node scripts/bump-version.mjs minor
rc_is 0 "bump with lockfile"
[ "$(json "$R/package.json" j.version)" = "1.1.0" ] || fail "package.json not 1.1.0"
[ "$(json "$R/package-lock.json" j.version)" = "1.1.0" ] || fail "lockfile version not 1.1.0"
[ "$(json "$R/package-lock.json" "j.packages[''].version")" = "1.1.0" ] || fail "lockfile root package not 1.1.0"
ok "bump updates package-lock.json"

# 17-18. Strict mode; version-show on a feature commit
R="$WORK/r2"; new_repo "$R"
echo "more" >> "$R/README.md"; commit_all "$R" "docs: readme"
run_in "$R" env VERSION_STRICT=1 node scripts/check-version-bump.mjs
rc_is 1 "strict mode, docs-only change"
ok "VERSION_STRICT=1 requires a bump for any change"

echo "export const b = 1;" > "$R/src/b.js"; commit_all "$R" "feat: b"
run_in "$R" node scripts/version-show.mjs
rc_is 0 "version-show"
has "current (package.json):  1.0.0"; has "merge-base(main)"; has "type:    MINOR"; has "npm run version:bump -- minor"
ok "version:show reports base, release type and recommended bump"

# 19-20, 12, 22. Deleted file, bad arguments, no lockfile, hook install in CI
R="$WORK/r3"; new_repo "$R"
(cd "$R" && git rm -q src/a.js); commit_all "$R" "chore: drop a"
run_in "$R" node scripts/version-show.mjs
has "type:    MAJOR"
ok "deleting a releasable file suggests major"

run_in "$R" node scripts/bump-version.mjs
rc_is 1 "bump without level"; has "Usage:"
run_in "$R" node scripts/bump-version.mjs huge
rc_is 1 "bump with bad level"; has "Usage:"
ok "bump rejects a missing or unknown level"

run_in "$R" node scripts/bump-version.mjs patch
rc_is 0 "bump without lockfile"; has "warn"
[ "$(json "$R/package.json" j.version)" = "1.0.1" ] || fail "package.json not 1.0.1"
ok "bump without package-lock.json warns and still bumps"

run_in "$R" env CI=true node scripts/install-git-hooks.mjs
rc_is 0 "hook install in CI"
[ ! -s "$WORK/out.log" ] || { cat "$WORK/out.log" >&2; fail "hook install printed output in CI"; }
ok "hook install is a silent no-op in CI"

# SKILL.md keeps the instructions that prevent data loss and a silently disabled gate
SK="$ROOT/skills/setup-version-bump/SKILL.md"
skill_says() { grep -qF -- "$1" "$SK" || fail "SKILL.md lacks: $1 ($2)"; }
# shellcheck disable=SC2016  # the backticks are literal Markdown
{
  skill_says '`.git/hooks/` that does not end in `.sample`' "detect plain hooks"
  skill_says 'do not run `npx simple-git-hooks`' "it deletes hooks it does not manage"
  skill_says 'git ls-remote --symref origin HEAD' "base branch fallback"
  skill_says 'must not print `skip (`' "verify the gate itself, not version-show"
  skill_says 'git ls-files <prefix>' "releasable prefixes match files"
  skill_says 'Commit the setup first' "scratch branch must not take the package.json merge"
  skill_says 'what was actually installed' "agent rules state only installed facts"
}
ok "SKILL.md keeps its safety instructions"

echo "All $pass checks passed."
