#!/usr/bin/env bash
set -euo pipefail

# Preserve the IndexedDB origin by promoting each preview to the same dev URL.
alias_host=pangyaxlab-wind-reader-dev.vercel.app
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$repo"
branch=$(git branch --show-current)
if [[ $branch != feature/pangyaxlab-v4-12-dunk-mobile ]]; then
  echo "Run from feature/pangyaxlab-v4-12-dunk-mobile." >&2
  exit 1
fi

project_file=${VERCEL_PREVIEW_PROJECT_FILE:-.vercel/project.json}
vercel=("${VERCEL_BIN:-vercel}")
if [[ -n ${VERCEL_GLOBAL_CONFIG_DIR:-} ]]; then
  vercel+=(--global-config "$VERCEL_GLOBAL_CONFIG_DIR")
fi
node - "$project_file" <<'NODE'
const fs = require('node:fs');
const project = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (project.projectId !== 'prj_kQnldz2HQHQngyaaFuuzJWacR1MH' ||
    project.projectName !== 'pangyaxlab-wind-reader-preview') {
  throw Error('Use the linked PangyaXlab Wind Reader preview project.');
}
NODE

sha=$(git rev-parse HEAD)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
git archive "$sha" wind-reader |
  tar -x -C "$stage" --strip-components=1 --exclude='wind-reader/tests' --exclude='*.md' --exclude='wind-reader/v4/deploy-preview.sh'
git archive "$sha" manual-v1 |
  tar -x -C "$stage" --exclude='manual-v1/tools' --exclude='*.md'
mkdir "$stage/.vercel"
cp "$project_file" "$stage/.vercel/project.json"
printf '{"commit":"%s"}\n' "$sha" > "$stage/v4/build-info.json"

cd "$stage"
deployment=$("${vercel[@]}" deploy --environment preview --yes --meta gitCommitSha="$sha" --meta gitCommitRef="$branch")
url=$(node - "$deployment" <<'NODE'
const value = process.argv[2].trim();
const deployment = value.startsWith('{') ? JSON.parse(value).deployment : {url: value};
const url = new URL(deployment.url);
if (deployment.target === 'production' || url.protocol !== 'https:' ||
    !url.hostname.endsWith('.vercel.app')) {
  throw Error('Expected an HTTPS Vercel preview deployment.');
}
console.log(url.origin);
NODE
)
"${vercel[@]}" alias set "$url" "$alias_host" >&2
printf 'https://%s/v4/\n' "$alias_host"
