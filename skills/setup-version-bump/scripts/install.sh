#!/usr/bin/env bash
# Copies the version-bump scripts and CI workflow into a Node project without overwriting anything.
# Does not touch package.json: the agent merges that with the user's approval (see SKILL.md).
# Usage: bash install.sh [target-dir]   (default: current directory)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES="$SCRIPT_DIR/../assets/templates"
TARGET="${1:-$PWD}"

[ -d "$TEMPLATES" ] || { echo "Templates not found at $TEMPLATES" >&2; exit 1; }
[ -d "$TARGET" ]    || { echo "Target directory not found: $TARGET" >&2; exit 1; }
TARGET="$(cd "$TARGET" && pwd)"
[ -f "$TARGET/package.json" ] || { echo "No package.json in $TARGET. Run this from the root of a Node project." >&2; exit 1; }

created=(); skipped=()

while IFS= read -r -d '' src; do
  rel="${src#"$TEMPLATES"/}"
  dest="$TARGET/$rel"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    skipped+=("$rel")
  else
    mkdir -p "$(dirname "$dest")"
    cp "$src" "$dest"
    created+=("$rel")
  fi
done < <(find "$TEMPLATES" -type f -print0 | sort -z)

echo "Created (${#created[@]}):"
for f in "${created[@]:-}"; do [ -n "$f" ] && echo "  + $f"; done
echo "Skipped, already exist (${#skipped[@]}):"
for f in "${skipped[@]:-}"; do [ -n "$f" ] && echo "  = $f"; done
echo "Next: merge the package.json block and customize the base ref and releasable paths (see SKILL.md)."
