// Serves the viewer and saves screenshots of the test block.
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res): Promise<ServerResponse | void> => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url!, 'http://x').pathname)));
  if (!path.startsWith(root)) return res.writeHead(403).end();
  let body;
  try {
    body = await readFile(path);
  } catch {
    return res.writeHead(404).end();
  }
  res.writeHead(200, { 'content-type': types[extname(path) as keyof typeof types] ?? 'application/octet-stream' }).end(body);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const port = (server.address() as AddressInfo).port;
const executablePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
try {
  for (const [view, state] of [['iso', ''], ['stopper', ''], ['slot', ''], ['side', ''], ['axle', ''], ['under', ''], ['print', '']]) {
    await page.goto('http://127.0.0.1:' + port + '/gadgets/dyno/viewer.html?view=' + view + '&state=' + state);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
    await page.screenshot({ path: fileURLToPath(new URL('./' + view + '.png', import.meta.url)) });
  }
  console.log('errors', JSON.stringify(errors));
} finally {
  await browser.close();
  server.close();
}
