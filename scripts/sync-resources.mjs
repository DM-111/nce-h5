#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const SOURCE_REPO = process.env.NCE_SOURCE_REPO || 'wychl/nce';
const SOURCE_BRANCH = process.env.NCE_SOURCE_BRANCH || 'main';
const SOURCE_BASE = `https://raw.githubusercontent.com/${SOURCE_REPO}/${SOURCE_BRANCH}/`;
const BOOKS = ['NCE1', 'NCE2', 'NCE3', 'NCE4'];
const ACCENTS = ['uk', 'us'];

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

function localTarget(remotePath, extension) {
  const relative = remotePath.replace(/\.(mp3|lrc)$/i, '');
  const filename = `${relative}${extension}`;
  return { url: `${SOURCE_BASE}${filename}`, path: path.join(ASSETS, relative) };
}

async function downloadJob(job, filename) {
  await mkdir(job.path, { recursive: true });
  const response = await fetch(job.url);
  if (!response.ok) throw new Error(`Failed: ${response.status} ${job.url}`);
  const body = Buffer.from(await response.arrayBuffer());
  await writeFile(path.join(job.path, filename), body);
  console.log(`${job.kind === 'lrc' ? 'LRC' : 'MP3'} ${path.relative(ROOT, path.join(job.path, filename))}`);
}

async function main() {
  const catalog = JSON.parse(await (await fetch(`${SOURCE_BASE}data.json`)).text());
  const jobs = [];
  const seen = new Set();

  for (const accent of ACCENTS) {
    for (const book of BOOKS) {
      const units = catalog[`${accent}_books`]?.find((item) => item.bookName === book)?.units || [];
      for (const unit of units) {
        const lrc = localTarget(unit.lrc, '.txt');
        const mp3 = localTarget(unit.audio, '.mp3');
        for (const job of [lrc, mp3]) {
          if (seen.has(job.path)) continue;
          seen.add(job.path);
          jobs.push(job);
        }
      }
    }
  }

  console.log(`Downloading ${jobs.length} resources into ${path.relative(ROOT, ASSETS)}…`);

  const concurrency = Math.max(1, Number(process.env.NCE_CONCURRENCY || 6));
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      await downloadJob(job, job.kind === 'lrc' ? 'subtitles.txt' : 'audio.mp3');
    }
  });
  await Promise.all(workers);

  console.log('Done. Switch the site audio source to 本地 /assets.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
