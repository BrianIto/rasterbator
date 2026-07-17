#!/usr/bin/env bash
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

npm run check:frontend &
frontend_pid=$!
npm run rust:check &
rust_pid=$!

status=0
wait "$frontend_pid" || status=$?
wait "$rust_pid" || status=$?
exit "$status"
