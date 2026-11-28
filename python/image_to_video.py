#!/usr/bin/env python3
"""Wan 2.6 Flash Image-to-Video: make a video from a picture

    export MARTLLM_API_KEY=...        # make a key at https://martllm.com
    python python/image_to_video.py "Mist drifts across the lake, the water ripples gently and the light slowly brightens" --image photo.png

Prints the price before anything is charged, starts the job, waits for it and
saves the video. A job that fails costs nothing.
"""
import argparse
import os
import sys
import time
import uuid

import requests

API = os.environ.get("MARTLLM_BASE_URL", "https://api.martllm.com/v1")
MODEL = "wan/wan-2-6-flash-image-to-video"


def session():
    key = os.environ.get("MARTLLM_API_KEY")
    if not key:
        sys.exit("Set MARTLLM_API_KEY first (make a key at https://martllm.com).")
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {key}"
    return s


def check(r):
    """The JSON body, or exit with the API's own error message."""
    if r.status_code >= 400:
        try:
            msg = r.json()["error"]["message"]
        except (ValueError, KeyError, TypeError):
            msg = r.text
        sys.exit(f"HTTP {r.status_code}: {msg}")
    return r.json()


def picture(s, image):
    """A public https link (or a data: URI) is sent as it is. A local file is
    uploaded once to /v1/files (kept 24 hours) and its id is sent instead."""
    if image.startswith(("https://", "data:", "file_")):
        return image
    with open(image, "rb") as f:
        return check(s.post(f"{API}/files", files={"file": f}, timeout=120))["id"]


def main():
    p = argparse.ArgumentParser(description="Wan 2.6 Flash Image-to-Video: make a video from a picture")
    p.add_argument("prompt", help="what should happen in the video")
    p.add_argument("--image", required=True, help="the picture the video starts from: a public https link or a local file")
    p.add_argument("--seconds", type=int, default=5, choices=[5, 10, 15], help="length in seconds")
    p.add_argument("--out", default="video.mp4", help="where to save the video")
    a = p.parse_args()
    s = session()

    body = {"model": MODEL, "prompt": a.prompt}
    body["image_url"] = picture(s, a.image)
    if a.seconds is not None:
        body["duration_seconds"] = a.seconds

    # 1. The price, before anything is charged. The quote id holds that price for the job.
    q = check(s.post(f"{API}/quote", json=body, timeout=60))
    print(f"Price: ${q['cost_usd']:.4f}")
    body["quote_id"] = q["id"]

    # 2. Start the job. The Idempotency-Key makes a retried POST start it only once.
    job = check(s.post(f"{API}/video/generations", json=body, timeout=60,
                       headers={"Idempotency-Key": str(uuid.uuid4())}))
    print(f"Job {job['id']} started")

    # 3. Check on it every 5 seconds until it ends.
    while job["status"] not in ("succeeded", "failed", "canceled"):
        time.sleep(5)
        job = check(s.get(f"{API}/video/generations/{job['id']}", timeout=60))
        print(f"  {job['status']}")
    if job["status"] != "succeeded":
        sys.exit(f"The job {job['status']} and costs nothing: {job.get('error')}")

    # 4. Download it with the same key.
    with s.get(job["results"][0]["url"], stream=True, timeout=300) as r:
        r.raise_for_status()
        with open(a.out, "wb") as f:
            for chunk in r.iter_content(1 << 16):
                f.write(chunk)
    cost = (job.get("usage") or {}).get("cost_usd")
    print(f"Saved {a.out}" + (f", billed ${cost:.4f}" if cost is not None else ""))


if __name__ == "__main__":
    main()
