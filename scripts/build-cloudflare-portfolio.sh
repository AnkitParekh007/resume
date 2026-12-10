#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

python_bin="${PORTFOLIO_PYTHON:-}"
if [[ -z "$python_bin" ]]; then
  venv="$(mktemp -d)"
  trap 'rm -rf "$venv"' EXIT
  python3 -m venv "$venv"
  python_bin="$venv/bin/python"
  "$python_bin" -m pip install --disable-pip-version-check python-docx reportlab
fi

node scripts/check-seo.mjs
node scripts/check-blog.mjs
"$python_bin" scripts/build-fde-resumes.py

mkdir -p _site
cp index.html open-source-projects.html privacy.html robots.txt sitemap.xml AnkitParekh_Resume.pdf AnkitParekh_Resume.docx _site/
cp -R assets css favicons img js blog open-source-projects _site/
node scripts/apply-blog-chrome.mjs _site
node scripts/optimize-blog-seo.mjs _site
node scripts/check-search-appearance.mjs _site
node scripts/stage-analytics.mjs _site
