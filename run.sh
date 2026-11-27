#!/usr/bin/env bash
# Jalankan portfolio di komputer sendiri.
#
#   ./run.sh           → mode lengkap (vercel dev): situs + admin + /api (formulir kontak)
#   ./run.sh static    → mode cepat tanpa /api (cukup Python, tanpa login Vercel)
#   PORT=8080 ./run.sh → ganti port (bawaan 3000)
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-3000}"
MODE="${1:-full}"

if command -v ss >/dev/null 2>&1 && ss -ltn 2>/dev/null | grep -q ":${PORT} "; then
  echo "Port ${PORT} sudah dipakai. Coba: PORT=3001 ./run.sh ${1:-}" >&2
  exit 1
fi

open_hint() {
  echo ""
  echo "  Situs : http://localhost:${PORT}/"
  echo "  Admin : http://localhost:${PORT}/admin/"
  echo "  Berhenti: Ctrl+C"
  echo ""
}

case "$MODE" in
  static)
    command -v python3 >/dev/null || { echo "python3 tidak ditemukan." >&2; exit 1; }
    echo "Mode static: formulir kontak (/api) tidak aktif di mode ini."
    open_hint
    exec python3 -m http.server "$PORT" --bind 127.0.0.1
    ;;
  full)
    command -v node >/dev/null || { echo "Node.js tidak ditemukan. Pasang Node.js, atau pakai: ./run.sh static" >&2; exit 1; }
    if [ ! -d node_modules ]; then
      echo "Memasang dependensi (sekali saja)…"
      npm install --no-audit --no-fund --silent
    fi
    if [ ! -f .vercel/project.json ]; then
      echo "Folder belum terhubung ke Vercel. Menghubungkan ke project portfolio-willy…"
      npx --yes vercel@latest link --yes --project portfolio-willy
    fi
    echo "Mode lengkap (vercel dev). Variabel lingkungan Development diambil dari Vercel."
    echo "Catatan: GMAIL_APP_PASSWORD bertipe Secret sehingga email tidak terkirim saat lokal,"
    echo "         tapi pesan tetap tersimpan di Supabase dan muncul di admin."
    open_hint
    exec npx --yes vercel@latest dev --listen "$PORT"
    ;;
  *)
    echo "Pemakaian: ./run.sh [full|static]" >&2
    exit 1
    ;;
esac
