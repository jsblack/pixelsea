#!/bin/sh
# Stamp js/version.js for the commit about to be made: its build number (what
# the commit count will be once it's made), today's date (UTC) and a short label.
# Run it from the repo root just before committing, and commit js/version.js too:
#   tools/stamp-build.sh "what this build adds"
set -e
n=$(( $(git rev-list --count HEAD) + 1 ))
d=$(date -u +%Y-%m-%d)
label=$(printf '%s' "$1" | sed "s/\\\\/\\\\\\\\/g; s/'/\\\\'/g")
cat > js/version.js <<JS
'use strict';
// This build, shown in the dev panel and logged to the browser console at load.
// Stamped by tools/stamp-build.sh just before each commit; n is the commit count.
const BUILD = { n: $n, date: '$d', label: '$label' };
console.info(\`Pixel Sea build \${BUILD.n} (\${BUILD.date}): \${BUILD.label}\`);
JS
echo "stamped build $n ($d): $1"
