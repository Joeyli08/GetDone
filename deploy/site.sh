#!/usr/bin/env bash
# Publishes the website (docs/deploy.md#官网): builds apps/site and pushes what it builds, under GetDone/,
# to the joeyli08.github.io repository, which GitHub Pages serves at joeyli08.github.io/GetDone. The root
# is the personal home page (deploy/pages-index.html), with GetLog's page under GetLog/ (deploy/getlog).
# With `--app`, as a release publishes it, the app page under GetDone/app/ is built anew
# (docs/local/web.md#更新); otherwise the one published last stays as it is.
set -euo pipefail

app=false
[[ ${1-} == --app ]] && app=true

cd "$(dirname "$0")/.."
# Untracked files count whatever git is set to show; git failing stops this.
changes=$(git status --porcelain --untracked-files=normal)
if [[ -n $changes ]]; then
  echo "工作区有未提交的改动，先提交再发布" >&2
  exit 1
fi
pnpm --filter @getdone/site build
dist=apps/site/.vitepress/dist
if $app; then
  # The browser build of the server is kept in the working tree; build it only when it is missing.
  [[ -f apps/web/src/browser/wasm/getdone_web_bg.wasm ]] || apps/web/scripts/wasm.sh
  (cd apps/web && GETDONE_VERSION=$(<../../deploy/version) pnpm exec vite build --mode app)
  rm -rf "$dist/app"
  cp -R apps/web/dist-app "$dist/app"
fi

pages=${GETDONE_PAGES_REPO:-https://github.com/Joeyli08/joeyli08.github.io.git}
git fetch --quiet "$pages" main || true
parent=$(git rev-parse --quiet --verify FETCH_HEAD || true)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
root=$tmp/root
mkdir -p "$root/GetDone"
cp -R "$dist/." "$root/GetDone/"
cp -R deploy/getlog "$root/GetLog"
cp deploy/pages-index.html "$root/index.html"
# Served as it is, not through Jekyll.
touch "$root/.nojekyll"
# Files at the repository's root other than index.html (README.md, say) belong to the repository, not to a build:
# carry them over, so a publish replaces only what it builds.
if [[ -n $parent ]]; then
  while IFS= read -r entry; do
    [[ $entry == index.html || $entry == GetDone ]] && continue
    [[ $(git cat-file -t "$parent:$entry" 2>/dev/null) == blob ]] || continue
    git show "$parent:$entry" > "$root/$entry"
  done < <(git ls-tree --name-only "$parent")
fi
index=$tmp/index
GIT_INDEX_FILE=$index GIT_WORK_TREE=$root git add --all
# The app page of the last publish stays when not built anew.
if ! $app && [[ -n $parent ]] && git cat-file -e "$parent:GetDone/app" 2>/dev/null; then
  GIT_INDEX_FILE=$index git read-tree --prefix=GetDone/app/ "$parent:GetDone/app"
fi
tree=$(GIT_INDEX_FILE=$index git write-tree)
if [[ -n $parent && $tree == $(git rev-parse "$parent^{tree}") ]]; then
  echo "官网没有变化"
  exit 0
fi
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "发布官网（$(git rev-parse --short HEAD)）")
git push "$pages" "$commit:refs/heads/main"
echo "已发布官网"
