# Wan 2.6 API examples: Python, Node.js and curl

Bring a still picture to life with Wan 2.6 Flash: 5, 10 or 15 seconds, starting from your picture.

| Starting picture | Video |
| --- | --- |
| <img src="samples/text_to_image.jpg" width="260"> | [<img src="samples/image_to_video.gif" width="260">](samples/image_to_video.mp4) |

*Made with `image_to_video` below (Wan 2.6 Flash Image-to-Video). Click for the MP4.*

Every script calls the model through the [MartLLM](https://martllm.com/?ref=github:wan-api) API: one key and one balance for picture, video, music and text models. Python needs only `requests`; the Node.js scripts use Node 18+ with no packages; the curl scripts need `jq`.

## Quick start

1. Make a key at [martllm.com](https://martllm.com/?ref=github:wan-api) and add credit.
2. `export MARTLLM_API_KEY=...`
3. Run a script:

```sh
pip install -r requirements.txt
python python/image_to_video.py "Mist drifts across the lake, the water ripples gently and the light slowly brightens" --image samples/text_to_image.png --seconds 5
node node/image_to_video.mjs "Mist drifts across the lake, the water ripples gently and the light slowly brightens" --image samples/text_to_image.png --seconds 5
bash curl/image_to_video.sh "Mist drifts across the lake, the water ripples gently and the light slowly brightens" samples/text_to_image.png
```

## What the video script does

1. Asks `POST /v1/quote` for the price of your exact settings. Nothing is charged.
2. Starts the job on `POST /v1/video/generations` with that `quote_id` (the job is billed the quoted price) and an `Idempotency-Key` (a retried request starts it only once).
3. Checks `GET /v1/video/generations/{id}` every 5 seconds until it ends.
4. Downloads the MP4 with the same key. A job that fails costs nothing.

## Parameters: `wan/wan-2-6-flash-image-to-video`

| Field | Values | What it does |
| --- | --- | --- |
| `prompt` | text | what should happen in the video |
| `duration_seconds` | `5`, `10`, `15` | Length in seconds. Left out: the model's shortest |
| `image_url` | string | The first frame: an https:// link or a data: URI |

The live list: `curl https://api.martllm.com/v1/models/wan/wan-2-6-flash-image-to-video`. Model page: [Wan 2.6 Flash Image-to-Video](https://martllm.com/models/wan/wan-2-6-flash-image-to-video?ref=github:wan-api).

## Price

Prices change with the settings and over time, so none is written here. Each model page shows the live price, and the quote call returns the exact price of your request without charging:

```sh
curl https://api.martllm.com/v1/quote \
  -H "Authorization: Bearer $MARTLLM_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "wan/wan-2-6-flash-image-to-video", "prompt": "...", "duration_seconds": 5}'
```

## Tips

- Describe motion, not the scene: the picture already shows the scene.
- Lengths are 5, 10 or 15 seconds.
- The starting picture in `samples/` was made with the [flux-api](https://github.com/al-global-tech/flux-api) script.

## More model examples

Same layout, other models:

- [Nano Banana Pro API](https://github.com/al-global-tech/nano-banana-api)
- [GPT Image 2 API](https://github.com/al-global-tech/gpt-image-api)
- [FLUX.2 API](https://github.com/al-global-tech/flux-api)
- [Seedream API](https://github.com/al-global-tech/seedream-api)
- [Grok Imagine API](https://github.com/al-global-tech/grok-imagine-api)
- [Seedance 2.5 API](https://github.com/al-global-tech/seedance-2-5-api)
- [Kling V3 API](https://github.com/al-global-tech/kling-api)
- [Veo 3.1 API](https://github.com/al-global-tech/veo-3-1-api)
- [Hailuo 2.3 API](https://github.com/al-global-tech/hailuo-api)

API docs: [martllm.com/docs/media](https://martllm.com/docs/media?ref=github:wan-api).

## License

MIT
