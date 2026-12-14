#!/usr/bin/env bash
# Builds the game and publishes dist/ to the gh-pages branch (GitHub Pages "deploy from branch").
# Used until the Actions workflow in ci/deploy.yml is installed (that needs a token with the "workflow" scope).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
tmp=$(mktemp -d)
cp -r dist/. "$tmp/"
touch "$tmp/.nojekyll"
cd "$tmp"
git init -q -b gh-pages
git add -A
git -c user.name="Derek11685" -c user.email="Derek11685@users.noreply.github.com" commit -qm "Deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)"
git push -f "$(cd - >/dev/null; git remote get-url origin)" gh-pages
rm -rf "$tmp"
