#!/bin/sh
# Builds the site and publishes dist/ as a new commit on the gh-pages branch.
set -eu
cd "$(dirname "$0")/.."
npm run build
touch dist/.nojekyll

git fetch -q origin
parent=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || true)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/index"
git --work-tree=dist add -A -f .
tree=$(git write-tree)
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Deploy $(git rev-parse --short HEAD)")
git push origin "$commit:refs/heads/gh-pages"
