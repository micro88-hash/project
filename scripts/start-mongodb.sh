#!/usr/bin/env bash
# Starts a local mongod for Lola Speak (Linux counterpart of start-mongodb.ps1).
# Override with MONGOD_PATH, MONGODB_DATA, MONGODB_LOG_DIR, MONGODB_PORT.
set -euo pipefail

mongod_path="${MONGOD_PATH:-$(command -v mongod || true)}"
data_path="${MONGODB_DATA:-$HOME/.lolaspeak/mongodb/data}"
log_dir="${MONGODB_LOG_DIR:-$HOME/.lolaspeak/mongodb/log}"
port="${MONGODB_PORT:-3000}"

if [ -z "$mongod_path" ] || [ ! -x "$mongod_path" ]; then
  echo "MongoDB executable not found. Run ./scripts/setup-ubuntu.sh or set MONGOD_PATH." >&2
  exit 1
fi

port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; }

if port_open; then
  echo "A service is already listening on 127.0.0.1:$port."
  exit 0
fi

mkdir -p "$data_path" "$log_dir"
log_file="$log_dir/mongod.log"
"$mongod_path" --dbpath "$data_path" --port "$port" --bind_ip 127.0.0.1 \
  --logpath "$log_file" --logappend --fork >/dev/null

for _ in $(seq 1 20); do
  if port_open; then
    echo "MongoDB started on 127.0.0.1:$port (data: $data_path)."
    exit 0
  fi
  sleep 0.5
done

echo "MongoDB did not start listening on 127.0.0.1:$port. Check its log: $log_file" >&2
exit 1
