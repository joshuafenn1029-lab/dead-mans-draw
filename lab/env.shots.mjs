#!/usr/bin/env node
/**
 * Sheets of the places in motion. node lab/env.shots.mjs <job.mjs> [--w 844] [--h 390] [--dpr 1]
 * The job exports `default async (run, save)`: `run(fn, arg)` runs a function in lab/env.html, where `lab` opens a duel, steps it
 * and keeps tiles; `save(file, columns)` writes what was kept as one picture.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { site } from '../tools/server.mjs';
const { chromium } = createRequire('/')('playwright');
const [job, ...rest] = process.argv.slice(2);
const flag = (name, or) => { const i = rest.indexOf(`--${name}`); return i < 0 ? or : Number(rest[i + 1]); };
const { default: work } = await import(path.resolve(job));
const server = await site();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: flag('w', 844), height: flag('h', 390) }, deviceScaleFactor: flag('dpr', 1) });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => { process.exitCode = 1; console.error('PAGE ERROR', e.stack ?? e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'log') console.log(m.text()); });
  await page.goto(`${server.url}/lab/env.html`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await work((fn, arg) => page.evaluate(fn, arg), async (file, cols) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await page.evaluate((c) => window.lab.sheet(c), cols), 'base64')); console.log('saved', file); });
} finally { await browser.close(); await server.close(); }
