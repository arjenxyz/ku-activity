/**
 * Downloads Turkish + English Tesseract traineddata (gzip) into
 * src/lib/payments/tessdata for offline/serverless OCR.
 *
 * Runs as `postinstall`. A failed download must never break `npm ci`
 * (CI and sandboxes often have no access to the tessdata host), so any
 * error is reported as a warning and the script exits 0. Run
 * `npm run tessdata:ensure` later to fetch the data; OCR needs it.
 */
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, '..', 'src', 'lib', 'payments', 'tessdata');
const BASE = 'https://tessdata.projectnaptha.com/4.0.0';
const LANGS = ['eng', 'tur'];
const MIN_BYTES = 100_000;
const TIMEOUT_MS = 60_000;

async function download(url, dest) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${url}: ${res.status}`);
  }
  // The files are a few MB, so buffering is fine and avoids stream edge
  // cases in Node's fetch when the server closes the connection.
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

async function ensureLang(lang) {
  const dest = path.join(OUT_DIR, `${lang}.traineddata.gz`);
  if (existsSync(dest) && statSync(dest).size >= MIN_BYTES) {
    console.log(`[tessdata] ok ${lang} (${statSync(dest).size} bytes)`);
    return;
  }
  const url = `${BASE}/${lang}.traineddata.gz`;
  // Download to a temp file so an interrupted transfer never leaves a
  // truncated file that a later run would accept as complete.
  const tmp = `${dest}.part`;
  console.log(`[tessdata] downloading ${url}`);
  try {
    await download(url, tmp);
    const size = statSync(tmp).size;
    if (size < MIN_BYTES) {
      throw new Error(`[tessdata] ${lang} download too small (${size} bytes)`);
    }
    renameSync(tmp, dest);
    console.log(`[tessdata] wrote ${lang} (${size} bytes)`);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function bail(err) {
  console.warn(`[tessdata] WARNING: unexpected error: ${err?.message ?? err}`);
  console.warn('[tessdata] WARNING: OCR language data may be missing. Run `npm run tessdata:ensure` later.');
  process.exit(0);
}
// Never let postinstall fail the install, even on errors outside the try blocks.
process.on('uncaughtException', bail);
process.on('unhandledRejection', bail);

let failed = false;
try {
  mkdirSync(OUT_DIR, { recursive: true });
} catch (err) {
  console.warn(`[tessdata] WARNING: cannot create ${OUT_DIR}: ${err?.message ?? err}`);
  failed = true;
}
if (!failed) {
  for (const lang of LANGS) {
    try {
      await ensureLang(lang);
    } catch (err) {
      failed = true;
      console.warn(`[tessdata] WARNING: could not fetch ${lang}: ${err?.message ?? err}`);
    }
  }
}
if (failed) {
  console.warn(
    '[tessdata] WARNING: OCR language data is missing. Receipt OCR will not work until you run `npm run tessdata:ensure` with network access.',
  );
}
process.exit(0);
