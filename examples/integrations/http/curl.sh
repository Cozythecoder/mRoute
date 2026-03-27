#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${MROUTE_BASE_URL:-http://127.0.0.1:8787/v1}"

curl -sS "${BASE_URL}/models" | jq '.data[0:5]'

curl -sS "${BASE_URL}/chat/completions" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "google/gemini-2.5-flash",
    "stream": false,
    "messages": [
      { "role": "user", "content": "Say hello from mRoute." }
    ]
  }' | jq
