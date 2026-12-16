#!/usr/bin/env bash
# engineering-workflow-kit installer. Never overwrites existing files.
# Run ./install.sh --help for usage.
set -euo pipefail

REPO="tarektech/engineering-workflow-kit"
REF="${AIWK_REF:-main}"
ARCHIVE_URL="${AIWK_ARCHIVE_URL:-https://github.com/$REPO/archive/$REF.tar.gz}"
SETUP_SKILL="setup-ai-workflow"   # holds the project templates

usage() {
  cat <<USAGE
Usage:
  install.sh [target-dir]             Add the workflow files to a project (default: current directory)
  install.sh --skill [options]        Install every skill in skills/ for your user
  install.sh --skill=NAME[,NAME...]   Install only the named skills
  install.sh --list                   List the skills you can install

Skill options:
  --skill-dir DIR   Where to install skills (default: ~/.claude/skills)
  --link            Symlink to this clone instead of copying (for contributors)

Existing files are never overwritten; they are listed as skipped.

From GitHub without cloning (downloads $REPO@$REF to a temp dir first):
  curl -fsSL https://raw.githubusercontent.com/$REPO/main/install.sh | bash -s -- --skill
USAGE
}

die() { echo "Error: $*" >&2; exit 1; }

mode="project"; target=""; link=0; skill_dir="$HOME/.claude/skills"; only=""
while [ $# -gt 0 ]; do
  case "$1" in
    --skill)       mode="skill" ;;
    --skill=*)     mode="skill"; only="${1#*=}"; [ -n "$only" ] || die "--skill= needs a skill name" ;;
    --list)        mode="list" ;;
    --link)        link=1 ;;
    --skill-dir)   [ $# -ge 2 ] || die "--skill-dir needs a value"; skill_dir="$2"; shift ;;
    --skill-dir=*) skill_dir="${1#*=}" ;;
    -h|--help)     usage; exit 0 ;;
    -*)            usage >&2; die "unknown option: $1" ;;
    *)             [ -z "$target" ] || die "only one target directory allowed"; target="$1" ;;
  esac
  shift
done

if [ "$mode" = "skill" ]; then
  [ -z "$target" ] || die "--skill takes no target directory (use --skill-dir)"
elif [ "$link" = 1 ]; then
  die "--link only applies to --skill"
fi

# Use the kit next to this script, or download it when piped from curl
kit=""
src="${BASH_SOURCE[0]:-}"
if [ -n "$src" ] && [ -f "$src" ]; then
  dir="$(cd "$(dirname "$src")" && pwd)"
  [ -f "$dir/skills/$SETUP_SKILL/SKILL.md" ] && kit="$dir"
fi
if [ -z "$kit" ]; then
  [ "$link" = 0 ] || die "--link needs a local clone of $REPO"
  command -v curl >/dev/null || die "curl is required"
  command -v tar  >/dev/null || die "tar is required"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  echo "Downloading $REPO@$REF ..."
  curl -fsSL "$ARCHIVE_URL" | tar -xzf - -C "$tmp" --strip-components=1 \
    || die "download failed: $ARCHIVE_URL"
  [ -f "$tmp/skills/$SETUP_SKILL/SKILL.md" ] || die "downloaded archive has no skills/$SETUP_SKILL"
  kit="$tmp"
fi

# Every folder in skills/ with a SKILL.md is an installable skill
available=""
for f in "$kit"/skills/*/SKILL.md; do
  [ -f "$f" ] || continue
  available="$available $(basename "$(dirname "$f")")"
done
available="${available# }"

if [ "$mode" = "list" ]; then
  echo "Skills in $REPO:"
  for name in $available; do
    desc="$(sed -n 's/^description:[[:space:]]*//p' "$kit/skills/$name/SKILL.md" | head -n 1)"
    echo "  $name${desc:+  - $desc}"
  done
  echo
  echo "Install all with --skill, or some with --skill=NAME[,NAME...]."
  exit 0
fi

if [ "$mode" = "project" ]; then
  bash "$kit/skills/$SETUP_SKILL/scripts/install.sh" "${target:-$PWD}"
  cat <<EOF

Next: replace the TODOs in AGENTS.md and docs/ with your project's facts.
Or install the skill (install.sh --skill) and ask your agent to
"set up the AI workflow" so it fills them in from your codebase.
EOF
  exit 0
fi

# Pick the skills to install: all of them, or the ones named in --skill=
selected="$available"
if [ -n "$only" ]; then
  selected=""
  for name in $(echo "$only" | tr ',' ' '); do
    case " $available " in
      *" $name "*) case " $selected " in *" $name "*) ;; *) selected="$selected $name" ;; esac ;;
      *) die "unknown skill: $name (available: $available)" ;;
    esac
  done
  selected="${selected# }"
  [ -n "$selected" ] || die "--skill= needs a skill name"
fi

mkdir -p "$skill_dir"
for name in $selected; do
  from="$kit/skills/$name"
  dest="$skill_dir/$name"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    echo "Skipped: $dest already exists. To upgrade, remove it and run this again."
  elif [ "$link" = 1 ]; then
    ln -s "$from" "$dest"
    echo "Linked $dest -> $from"
  else
    cp -R "$from" "$dest"
    echo "Installed $dest"
  fi
done

case " $selected " in
  *" $SETUP_SKILL "*)
    echo
    echo "Next: open a project in Claude Code or Cursor and say \"set up the AI workflow\"." ;;
esac
case " $selected " in
  *" setup-version-bump "*)
    echo
    echo "Next: open a Node project in Claude Code or Cursor and say \"set up version bump enforcement\"." ;;
esac
