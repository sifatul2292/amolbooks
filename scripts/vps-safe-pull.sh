#!/usr/bin/env bash
#
# vps-safe-pull.sh — update code from origin/main on the VPS WITHOUT ever
# touching user-uploaded files (product images, invoices, CSVs).
#
# Why this exists:
#   api/upload/* and api/backup/db/ are gitignored runtime data. A normal
#   `git pull` cannot delete gitignored untracked files — but a panicked
#   `git reset --hard`, `git clean -fd`, or `git stash -u` WILL wipe every
#   product image. This script does NONE of those. It only writes the tracked
#   code files that changed, and snapshots uploads first as a safety net.
#
# Usage (on VPS):   bash scripts/vps-safe-pull.sh
#
set -euo pipefail

BRANCH="${AMOL_DEPLOY_BRANCH:-main}"
REPO_ROOT="${AMOL_REPO_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
DEPLOY_SCOPE="${AMOL_DEPLOY_SCOPE:-all}"
case "$DEPLOY_SCOPE" in
  all|ihdah-import|ai-discovery|offer-landings) ;;
  *) echo "[safe-pull] refusing unknown deployment scope '$DEPLOY_SCOPE'."; exit 1 ;;
esac
DEPLOYED_REF="refs/amolbooks/deployed"
SNAPSHOT_ROOT="${AMOL_SNAPSHOT_ROOT:-/home/amolbooks}"
cd "$REPO_ROOT"

# --- Hard guard: refuse to run anywhere near a destructive flag ---------------
case "${1:-}" in
  ""|--dry-run) ;;
  *) echo "[safe-pull] refusing unknown arg '$1'. This script never force-resets."; exit 1;;
esac

echo "[safe-pull] repo: $REPO_ROOT"
echo "[safe-pull] fetching origin/$BRANCH ..."
git fetch origin "$BRANCH"

TARGET="origin/$BRANCH"

# AI discovery release: merge only guarded integration points into deployed source.
if [ "$DEPLOY_SCOPE" = "ai-discovery" ]; then
  DISCOVERY_DIR="$(mktemp -d)"
  trap 'rm -rf "$DISCOVERY_DIR"' EXIT
  git show "$TARGET:scripts/install-book-discovery.cjs" > "$DISCOVERY_DIR/install.cjs"
  node -e 'require(process.argv[1]).files.forEach(file => console.log(file))' "$DISCOVERY_DIR/install.cjs" > "$DISCOVERY_DIR/files.txt"
  while IFS= read -r FILE_PATH; do
    mkdir -p "$DISCOVERY_DIR/release/$(dirname "$FILE_PATH")"
    git show "$TARGET:$FILE_PATH" > "$DISCOVERY_DIR/release/$FILE_PATH"
  done < "$DISCOVERY_DIR/files.txt"
  node "$DISCOVERY_DIR/install.cjs" "$REPO_ROOT" --check unused "$DISCOVERY_DIR/release"
  if [ "${1:-}" = "--dry-run" ]; then
    echo "[safe-pull] AI discovery dry-run passed; no application files written."
    exit 0
  fi
  DISCOVERY_SNAPSHOT="$SNAPSHOT_ROOT/code-snapshots/ai-discovery-$(date +%Y%m%d-%H%M%S)-$$"
  mkdir -p "$DISCOVERY_SNAPSHOT/runtime"
  if [ -d api/upload ]; then
    cp -al api/upload "$DISCOVERY_SNAPSHOT/runtime/upload" 2>/dev/null || cp -a api/upload "$DISCOVERY_SNAPSHOT/runtime/upload"
  fi
  node "$DISCOVERY_DIR/install.cjs" "$REPO_ROOT" --apply "$DISCOVERY_SNAPSHOT" "$DISCOVERY_DIR/release"
  echo "[safe-pull] AI discovery installed; recovery: $DISCOVERY_SNAPSHOT"
  echo "[safe-pull] Build the API and restart amolbooks-api; full release marker and HEAD preserved."
  exit 0
fi

# Offers-only release: preserve the newer deployed application and its release marker.
if [ "$DEPLOY_SCOPE" = "offer-landings" ]; then
  OFFER_DIR="$(mktemp -d)"
  trap 'rm -rf "$OFFER_DIR"' EXIT
  git show "$TARGET:scripts/install-offer-landings.cjs" > "$OFFER_DIR/install.cjs"
  git show "$TARGET:gtm-snippets/offers-landing-pages.html" > "$OFFER_DIR/snippet.html"
  node "$OFFER_DIR/install.cjs" "$REPO_ROOT" --check
  if [ "${1:-}" = "--dry-run" ]; then
    echo "[safe-pull] offers-only dry-run: snippet and loader entry; no files written."
    exit 0
  fi
  OFFER_SNAPSHOT="$SNAPSHOT_ROOT/code-snapshots/offers-$(date +%Y%m%d-%H%M%S)-$$"
  mkdir -p "$OFFER_SNAPSHOT/gtm-snippets"
  if [ -d api/upload ]; then
    mkdir -p "$OFFER_SNAPSHOT/runtime"
    cp -al api/upload "$OFFER_SNAPSHOT/runtime/upload" 2>/dev/null || cp -a api/upload "$OFFER_SNAPSHOT/runtime/upload"
  fi
  if [ -e gtm-snippets/offers-landing-pages.html ]; then
    cp -a gtm-snippets/offers-landing-pages.html "$OFFER_SNAPSHOT/gtm-snippets/"
  else
    touch "$OFFER_SNAPSHOT/new-snippet"
  fi
  mkdir -p gtm-snippets
  cp "$OFFER_DIR/snippet.html" gtm-snippets/offers-landing-pages.html
  node "$OFFER_DIR/install.cjs" "$REPO_ROOT" --apply "$OFFER_SNAPSHOT"
  echo "[safe-pull] offers-only release installed; recovery: $OFFER_SNAPSHOT"
  echo "[safe-pull] build the API and restart amolbooks-api."
  exit 0
fi
if git rev-parse --verify --quiet "$DEPLOYED_REF" >/dev/null; then
  BASE="$DEPLOYED_REF"
else
  BASE="HEAD"
fi

UPDATES_FILE="$(mktemp)"
DELETIONS_FILE="$(mktemp)"
trap 'rm -f "$UPDATES_FILE" "$DELETIONS_FILE"' EXIT

is_safe_path() {
  if [ "$DEPLOY_SCOPE" = "ihdah-import" ]; then
    case "$1" in
      output/ihdah-import/*|output/pdf/ihdah-samples/*|output/pdf/ihdah-samples-compressed.zip|scripts/import-ihdah-books.cjs|scripts/check-ihdah-import.cjs)
        return 0 ;;
      *) return 1 ;;
    esac
  fi
  case "$1" in
    api/backup/db/*) return 1 ;;
    api/upload/static/*.html|api/upload/static/profit-dashboard-tokens.css) return 0 ;;
    api/upload/*) return 1 ;;
    *) return 0 ;;
  esac
}

while IFS=$'\t' read -r STATUS FILE_PATH; do
  [ -n "$FILE_PATH" ] || continue
  if ! is_safe_path "$FILE_PATH"; then
    echo "[safe-pull] SKIPPING runtime data or files outside scope: $FILE_PATH"
    continue
  fi
  case "$STATUS" in
    D) printf '%s\n' "$FILE_PATH" >> "$DELETIONS_FILE" ;;
    *) printf '%s\n' "$FILE_PATH" >> "$UPDATES_FILE" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" "$TARGET")

echo "[safe-pull] baseline: $BASE ($(git rev-parse --short "$BASE"))"
echo "[safe-pull] target:   $TARGET ($(git rev-parse --short "$TARGET"))"
echo "[safe-pull] files to update:"
sed 's/^/  /' "$UPDATES_FILE"
echo "[safe-pull] files to remove:"
sed 's/^/  /' "$DELETIONS_FILE"

if [ "${1:-}" = "--dry-run" ]; then
  echo "[safe-pull] dry-run: no files written and no snapshots pruned."
  exit 0
fi

# --- Safety net: snapshot upload dirs before changing anything ----------------
# Hardlink copy = near-instant, near-zero disk. Falls back to real copy.
TS="$(date +%Y%m%d-%H%M%S)"
SNAP_DIR="$SNAPSHOT_ROOT/upload-snapshots/$TS"
if [ -d api/upload ]; then
  mkdir -p "$SNAP_DIR"
  cp -al api/upload "$SNAP_DIR/upload" 2>/dev/null || cp -a api/upload "$SNAP_DIR/upload"
  echo "[safe-pull] upload snapshot -> $SNAP_DIR"
  # keep only the 14 most recent snapshots
  ls -1dt "$SNAPSHOT_ROOT"/upload-snapshots/*/ 2>/dev/null | tail -n +15 | xargs -r rm -rf
fi

# --- Write ONLY the safe changed tracked files --------------------------------
# `git checkout <ref> -- <paths>` writes only the listed files. It cannot
# delete untracked uploads. HEAD intentionally NOT moved, so any local VPS
# edits to other tracked files are preserved.
while IFS= read -r FILE_PATH; do
  [ -n "$FILE_PATH" ] || continue
  git checkout "$TARGET" -- "$FILE_PATH"
done < "$UPDATES_FILE"

# Remove only exact application paths deleted by the target release. Runtime
# upload and DB paths were filtered above. Save any existing file first.
CODE_SNAP_DIR="$SNAPSHOT_ROOT/code-snapshots/$TS"
while IFS= read -r FILE_PATH; do
  [ -n "$FILE_PATH" ] || continue
  if [ -e "$FILE_PATH" ]; then
    mkdir -p "$CODE_SNAP_DIR/$(dirname "$FILE_PATH")"
    cp -a "$FILE_PATH" "$CODE_SNAP_DIR/$FILE_PATH"
    rm -f -- "$FILE_PATH"
  fi
done < "$DELETIONS_FILE"

# A catalogue package must not restore application builds or advance the full
# release marker: its other code has deliberately not been deployed.
if [ "$DEPLOY_SCOPE" = "ihdah-import" ]; then
  echo "[safe-pull] done. Ihdah package updated; application code and uploads untouched."
  exit 0
fi

# A failed build can remove compiled files that did not change between releases,
# so the revision diff above will not necessarily restore them during rollback.
# Recover every missing tracked API/storefront build file from the target.
# Existing files are left untouched, and runtime uploads live elsewhere.
STOREFRONT_DIR="ui/dist/angular-ui/browser"
STOREFRONT_INDEX="$STOREFRONT_DIR/index.html"
for BUILD_DIR in api/dist "$STOREFRONT_DIR"; do
  git ls-tree -r --name-only "$TARGET" "$BUILD_DIR" |
    while IFS= read -r TRACKED_BUILD_PATH; do
      [ -n "$TRACKED_BUILD_PATH" ] || continue
      if [ ! -e "$TRACKED_BUILD_PATH" ]; then
        echo "[safe-pull] restoring missing tracked build file: $TRACKED_BUILD_PATH"
        git checkout "$TARGET" -- "$TRACKED_BUILD_PATH"
      fi
    done
done

# Validate the entry files referenced by index.html after recovery. This also
# catches an invalid deployment where index.html points to an untracked bundle.
if [ -f "$STOREFRONT_INDEX" ]; then
  CORE_ASSETS="$(
    {
      grep -oE '(runtime|polyfills|main)\.[^"[:space:]]+\.js' "$STOREFRONT_INDEX" || true
      grep -oE 'styles\.[^"[:space:]]+\.css' "$STOREFRONT_INDEX" || true
      printf '%s\n' 'dl-normalize.js'
    } | sort -u
  )"
  MISSING_CORE=""
  while IFS= read -r ASSET; do
    [ -n "$ASSET" ] || continue
    ASSET_PATH="$STOREFRONT_DIR/$ASSET"
    if [ ! -f "$ASSET_PATH" ]; then
      if git cat-file -e "$TARGET:$ASSET_PATH" 2>/dev/null; then
        echo "[safe-pull] restoring missing storefront asset: $ASSET"
        git checkout "$TARGET" -- "$ASSET_PATH"
      else
        MISSING_CORE="${MISSING_CORE}${ASSET_PATH}\n"
      fi
    fi
  done <<EOF
$CORE_ASSETS
EOF

  if [ -n "$MISSING_CORE" ]; then
    echo "[safe-pull] ERROR: storefront references unavailable core assets:"
    printf '%b' "$MISSING_CORE" | sed 's/^/  /'
    exit 1
  fi
fi

# Record the exact deployed target without moving HEAD or discarding VPS-local
# edits. Future deploys and rollback commits diff from this release marker.
git update-ref "$DEPLOYED_REF" "$(git rev-parse "$TARGET")"

echo "[safe-pull] done. Code updated; uploads untouched."
echo "[safe-pull] If api/ source/dist changed, restart the API:  pm2 restart all   (or your usual restart)."
