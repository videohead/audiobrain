#!/bin/sh
set -e
echo "=== NPM CI ==="
npm ci 2>&1
echo "=== TYPECHECK ==="
npx tsc -b --pretty false 2>&1
echo "=== LINT ==="
npx eslint . --max-warnings 0 2>&1
echo "=== VITE BUILD ==="
npx vite build 2>&1
echo "=== ALL VALIDATION PASSED ==="
