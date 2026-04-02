#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${MROUTE_BASE_URL:-http://127.0.0.1:8787/v1}"

response="$(curl -sS "${BASE_URL}/responses" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "google/gemini-2.5-flash",
    "stream": false,
    "instructions": "Answer briefly.",
    "input": "Say hello from the mRoute responses endpoint."
  }')"

echo "${response}" | jq

response_id="$(echo "${response}" | jq -r '.id')"

curl -sS "${BASE_URL}/responses/${response_id}" | jq
curl -sS "${BASE_URL}/responses/${response_id}/input_items" | jq
