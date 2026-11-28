#!/usr/bin/env bash
# Wan 2.6 Flash Image-to-Video: make a video from a picture
#
#   export MARTLLM_API_KEY=...        # make a key at https://martllm.com
#   bash curl/image_to_video.sh "Mist drifts across the lake, the water ripples gently and the light slowly brightens" photo.png
#
# Needs curl and jq. Prints the price before anything is charged, starts the job,
# waits for it and saves video.mp4. A job that fails costs nothing.
set -euo pipefail
API="${MARTLLM_BASE_URL:-https://api.martllm.com/v1}"
: "${MARTLLM_API_KEY:?Set MARTLLM_API_KEY first (make a key at https://martllm.com)}"
AUTH="Authorization: Bearer $MARTLLM_API_KEY"
PROMPT="${1:?Pass the prompt: what should happen in the video}"
IMAGE="${2:?Pass the picture the video starts from: a public https link or a local file}"
# A local file is uploaded once to /v1/files (kept 24 hours) and its id is sent instead.
if [[ "$IMAGE" != https://* ]]; then
  IMAGE=$(curl -sS "$API/files" -H "$AUTH" -F "file=@$IMAGE" | jq -r '.id')
fi

BODY=$(jq -n --arg prompt "$PROMPT" --arg image "$IMAGE" --argjson seconds 5 \
  '{model: "wan/wan-2-6-flash-image-to-video", prompt: $prompt, image_url: $image, duration_seconds: $seconds}')

# 1. The price, before anything is charged. The quote id holds that price for the job.
QUOTE=$(curl -sS "$API/quote" -H "$AUTH" -H "Content-Type: application/json" -d "$BODY")
echo "Price: \$$(jq -r '.cost_usd // error(.error.message)' <<<"$QUOTE")"
BODY=$(jq --arg q "$(jq -r .id <<<"$QUOTE")" '. + {quote_id: $q}' <<<"$BODY")

# 2. Start the job. The Idempotency-Key makes a retried POST start it only once.
JOB=$(curl -sS "$API/video/generations" -H "$AUTH" -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid)" -d "$BODY")
ID=$(jq -r '.id // error(.error.message)' <<<"$JOB")
echo "Job $ID started"

# 3. Check on it every 5 seconds until it ends.
STATUS=$(jq -r .status <<<"$JOB")
while [[ "$STATUS" != succeeded && "$STATUS" != failed && "$STATUS" != canceled ]]; do
  sleep 5
  JOB=$(curl -sS "$API/video/generations/$ID" -H "$AUTH")
  STATUS=$(jq -r .status <<<"$JOB")
  echo "  $STATUS"
done
[[ "$STATUS" == succeeded ]] || { echo "The job $STATUS and costs nothing: $(jq -c .error <<<"$JOB")"; exit 1; }

# 4. Download it with the same key.
curl -sSL -o video.mp4 -H "$AUTH" "$(jq -r '.results[0].url' <<<"$JOB")"
echo "Saved video.mp4, billed \$$(jq -r '.usage.cost_usd // "pending"' <<<"$JOB")"
