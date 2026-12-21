#!/usr/bin/env bash
# Host Bomb Squad from this machine at your own domain via a Cloudflare Tunnel.
# Usage: bash scripts/tunnel.sh [up|down|status|logs]
# One-time Cloudflare setup is in README-tunnel.md.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f docker-compose.yml -f docker-compose.tunnel.yml)
# Voice services (livekit, coturn) are deliberately left out.
SERVICES=(redis postgres server client caddy cloudflared)

case "${1:-up}" in
  up)
    if ! grep -qE '^CLOUDFLARE_TUNNEL_TOKEN=.+' .env 2>/dev/null; then
      echo "CLOUDFLARE_TUNNEL_TOKEN is missing from .env — see README-tunnel.md." >&2
      exit 1
    fi
    # --build so a code change is never served stale; --wait blocks until the
    # health checks pass (the server alone has a 30s start period).
    "${COMPOSE[@]}" up -d --build --wait "${SERVICES[@]}"
    echo
    echo "Stack is up. Tunnel connection status:"
    sleep 3
    "${COMPOSE[@]}" logs --tail 20 cloudflared | grep -iE 'registered tunnel connection|error|unauthorized' || \
      echo "  (no connection line yet — run: bash scripts/tunnel.sh logs)"
    ;;
  down)
    "${COMPOSE[@]}" down
    ;;
  status)
    "${COMPOSE[@]}" ps
    ;;
  logs)
    "${COMPOSE[@]}" logs -f --tail 50 cloudflared server caddy
    ;;
  *)
    echo "Usage: bash scripts/tunnel.sh [up|down|status|logs]" >&2
    exit 1
    ;;
esac
