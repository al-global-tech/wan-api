// Wan 2.6 Flash Image-to-Video: make a video from a picture
//
//   export MARTLLM_API_KEY=...        # make a key at https://martllm.com
//   node node/image_to_video.mjs "Mist drifts across the lake, the water ripples gently and the light slowly brightens" --image photo.png
//
// Node 18+, no packages. Prints the price before anything is charged, starts the
// job, waits for it and saves the video. A job that fails costs nothing.
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';

const API = process.env.MARTLLM_BASE_URL ?? 'https://api.martllm.com/v1';
const MODEL = 'wan/wan-2-6-flash-image-to-video';
const KEY = process.env.MARTLLM_API_KEY;
if (!KEY) throw new Error('Set MARTLLM_API_KEY first (make a key at https://martllm.com).');
const auth = { Authorization: `Bearer ${KEY}` };

async function call(path, init = {}) {
  const r = await fetch(`${API}${path}`, { ...init, headers: { ...auth, ...init.headers } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${body.error?.message ?? r.statusText}`);
  return body;
}
const post = (path, json, headers = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(json), headers: { 'Content-Type': 'application/json', ...headers } });

// A public https link (or a data: URI) is sent as it is. A local file is uploaded
// once to /v1/files (kept 24 hours) and its id is sent instead.
async function picture(image) {
  if (/^(https:\/\/|data:|file_)/.test(image)) return image;
  const form = new FormData();
  form.append('file', new Blob([await readFile(image)]), basename(image));
  return (await call('/files', { method: 'POST', body: form })).id;
}

const options = {
  image: { type: 'string' }, // the picture the video starts from
  seconds: { type: 'string', default: '5' },
  out: { type: 'string', default: 'video.mp4' },
  help: { type: 'boolean', short: 'h' },
};
const { values: a, positionals } = parseArgs({ allowPositionals: true, options });
if (a.help) {
  const flags = Object.entries(options).filter(([k]) => k !== 'help')
    .map(([k, o]) => `  --${k}${o.type === 'string' ? ' <value>' : ''}${o.default !== undefined ? ` (default ${o.default})` : ''}`);
  console.log(`Usage: node node/image_to_video.mjs "<prompt>" [options]\n${flags.join('\n')}`);
  process.exit(0);
}
const prompt = positionals[0];
if (!prompt) throw new Error('Pass the prompt: what should happen in the video.');

const body = { model: MODEL, prompt };
if (!a.image) throw new Error('Pass --image: a public https link or a local file.');
body.image_url = await picture(a.image);
if (a.seconds) body.duration_seconds = Number(a.seconds);

// 1. The price, before anything is charged. The quote id holds that price for the job.
const quote = await post('/quote', body);
console.log(`Price: $${quote.cost_usd.toFixed(4)}`);
body.quote_id = quote.id;

// 2. Start the job. The Idempotency-Key makes a retried POST start it only once.
let job = await post('/video/generations', body, { 'Idempotency-Key': randomUUID() });
console.log(`Job ${job.id} started`);

// 3. Check on it every 5 seconds until it ends.
while (!['succeeded', 'failed', 'canceled'].includes(job.status)) {
  await new Promise((r) => setTimeout(r, 5000));
  job = await call(`/video/generations/${job.id}`);
  console.log(`  ${job.status}`);
}
if (job.status !== 'succeeded') throw new Error(`The job ${job.status} and costs nothing: ${JSON.stringify(job.error)}`);

// 4. Download it with the same key.
const file = await fetch(job.results[0].url, { headers: auth });
if (!file.ok) throw new Error(`Download failed: HTTP ${file.status}`);
await writeFile(a.out, Buffer.from(await file.arrayBuffer()));
const cost = job.usage?.cost_usd;
console.log(`Saved ${a.out}${cost != null ? `, billed $${cost.toFixed(4)}` : ''}`);
