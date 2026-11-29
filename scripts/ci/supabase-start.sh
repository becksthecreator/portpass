#!/usr/bin/env bash
# Starts the throwaway local Supabase stack in CI (every workflow that needs
# one calls this). Two things have gone wrong on GitHub's runners:
#   1. the default image registry refuses a pull, so we fall back to ghcr.io;
#   2. a start that failed part-way leaves containers holding the stack's
#      ports, and the next start fails with "address already in use"
#      (54322 and 54324 on 29 Nov 2026).
# So: try the default registry once, then ghcr.io up to twice, and before
# every retry stop the stack, remove anything left of it, and wait until
# its ports are free. Never used outside CI; it only touches this runner's
# own Docker containers.
set -uo pipefail

PORTS="54321 54322 54323 54324 54325 54326 54327 54328 54329"

clean_up() {
  supabase stop --no-backup >/dev/null 2>&1 || true
  # Containers from a half-finished start are named supabase_<service>_<project>.
  local left
  left=$(docker ps -aq --filter "name=supabase_" 2>/dev/null || true)
  if [ -n "$left" ]; then
    echo "Removing $(echo "$left" | wc -l | tr -d ' ') leftover Supabase container(s)."
    docker rm -f $left >/dev/null 2>&1 || true
  fi
  docker network prune -f >/dev/null 2>&1 || true
  # Wait (up to 30 s) until nothing listens on the stack's ports.
  for _ in $(seq 1 30); do
    local busy=""
    for port in $PORTS; do
      if (ss -ltn 2>/dev/null || netstat -ltn 2>/dev/null) | grep -qE "[:.]${port}\b"; then busy="$busy $port"; fi
    done
    [ -z "$busy" ] && return 0
    sleep 1
  done
  echo "Ports still busy after cleanup:$busy (continuing; the start will say why if it fails)."
}

if supabase start; then exit 0; fi

for attempt in 1 2; do
  echo "Local Supabase did not start; cleaning up and trying ghcr.io (attempt $attempt of 2)."
  clean_up
  if SUPABASE_INTERNAL_IMAGE_REGISTRY=ghcr.io supabase start; then exit 0; fi
done

echo "Local Supabase could not be started after three tries."
exit 1
