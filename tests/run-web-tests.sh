#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for f in web/*.js; do node --check "$f"; done
node --test tests/*.test.mjs
