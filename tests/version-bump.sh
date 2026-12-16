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

echo "All $pass checks passed."
