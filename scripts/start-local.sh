#!/usr/bin/env bash
# Starts MongoDB, the API and the Vite dev server, then opens the desktop app.
# Closing the desktop window (or Ctrl+C) stops the API and web server.
#   --web-only     start only the Vite dev server
#   --no-desktop   start MongoDB, API and web, but do not open the desktop app
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

web_only=false
desktop=true
for arg in "$@"; do
  case "$arg" in
    --web-only) web_only=true; desktop=false ;;
    --no-desktop) desktop=false ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

log_dir="$project_root/logs"
mkdir -p "$log_dir"
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

wait_for() {  # wait_for <port> <name>
  for _ in $(seq 1 120); do
    if (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; then echo "$2 is up on 127.0.0.1:$1"; return 0; fi
    sleep 0.5
  done
  echo "$2 did not start on 127.0.0.1:$1; see $log_dir" >&2
  return 1
}

if ! $web_only; then
  "$project_root/scripts/start-mongodb.sh"
  pnpm dev:api >"$log_dir/api.log" 2>&1 &
  pids+=($!)
fi
pnpm dev:web >"$log_dir/web.log" 2>&1 &
pids+=($!)

$web_only || wait_for 3001 "API"
wait_for 5173 "Web dev server"

if $desktop; then
  pnpm dev:desktop
else
  echo "Running. Logs are in $log_dir. Press Ctrl+C to stop."
  wait
fi
