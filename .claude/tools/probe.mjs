#!/usr/bin/env node
// Starts Seoul Crashers in a headless Chromium, waits for boot, runs whatever you
// ask inside the page and reports the result. It's how an agent "plays" the game
// without a screen: without it, the only possible check would be rereading the
// code, which is exactly how the bugs of earlier phases slipped through
// (invisible in the source, obvious on screen).
//
//   node .claude/tools/probe.mjs --seconds 6 --eval "game.loop.fps" --shot /tmp/a.png
//   node .claude/tools/probe.mjs --script .claude/tools/scenes/wanted5.js --seconds 8
//
// Exits with code 1 if the page raised a JS error or logged a console.error:
// good enough as a CI or hook check.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const require = createRequire(import.meta.url);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    // playwright is installed globally in this environment: NODE_PATH isn't set
    // by default, so we resolve it by hand.
    const { execSync } = require('node:child_process');
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    return require(resolve(globalRoot, 'playwright'));
  }
}

function parseArgs(argv) {
  const opts = { seconds: 3, evals: [], scripts: [], size: '1280x720', port: 0, shot: null, quiet: false, boot: 45, menu: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--seconds': case '-s': opts.seconds = parseFloat(next()); break;
      case '--eval': case '-e': opts.evals.push(next()); break;
      case '--script': opts.scripts.push(next()); break;
      case '--shot': opts.shot = next(); break;
      case '--shot-dir': opts.shotDir = next(); break;
      case '--clip': opts.clip = next().split(',').map(Number); break;
      case '--zoom': opts.zoom = parseFloat(next()); break;
      case '--size': opts.size = next(); break;
      case '--port': opts.port = parseInt(next(), 10); break;
      case '--boot-timeout': opts.boot = parseFloat(next()); break;
      case '--menu': opts.menu = true; break;
      case '--procedurale': opts.procedurale = true; break;
      case '--quiet': case '-q': opts.quiet = true; break;
      case '--help': case '-h': opts.help = true; break;
      default: throw new Error(`unknown option: ${a}`);
    }
  }
  return opts;
}

const HELP = `probe.mjs — starts the game headless and queries it

  --seconds N        seconds of play before evaluating (default 3)
  --eval "expr"      expression evaluated in the page (repeatable); "game" is in scope
  --script file.js   file injected as the body of an async function before the --evals
                     (repeatable): used to set up the scene — weapons, stars, teleports
  --shot out.png     screenshot at the end of the run
  --shot-dir DIR     a scene can take shots mid-run: await window.__shot('name') saves
                     DIR/name.png (for following a sequence, see arresto.scene)
  --clip x,y,w,h     crops the screenshot (to look at a corner of the HUD)
  --zoom N           device pixel ratio factor: 2 doubles the pixels of the shot
  --size WxH         viewport (default 1280x720)
  --port N           static server port (default: a free one)
  --boot-timeout N   maximum seconds to wait for boot (default 45)
  --menu             leaves the title menu on screen (default: start on the street)
  --procedurale      ignores the assets in assets/ (comparison with the code drawing)
  --quiet            prints only the results of the --evals
`;

/** A free port chosen by the system: two probes in parallel don't step on each other. */
function freePort() {
  return new Promise((res, rej) => {
    const srv = net.createServer();
    srv.once('error', rej);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => res(port));
    });
  });
}

async function waitForServer(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/index.html`);
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('the static server did not start');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { process.stdout.write(HELP); return 0; }

  const port = opts.port || (await freePort());
  const [vw, vh] = opts.size.split('x').map((n) => parseInt(n, 10));
  const log = (...a) => { if (!opts.quiet) console.error(...a); };

  // Static server: ES modules don't load from file://
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT], {
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const stopServer = () => { try { server.kill('SIGTERM'); } catch { /* already dead */ } };
  process.on('exit', stopServer);

  const { chromium } = loadPlaywright();
  let browser;
  const problems = [];
  try {
    await waitForServer(port);
    // `--autoplay-policy` is what makes audio measurable: without it, the context
    // stays suspended (it needs a user gesture) and `game.audio` never plays in
    // headless. `--mute-audio` keeps the graph running but sends nothing to the
    // sound card, which a container doesn't have.
    browser = await chromium.launch({
      args: [
        '--no-sandbox', '--disable-dev-shm-usage',
        '--autoplay-policy=no-user-gesture-required', '--mute-audio',
      ],
    });
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: opts.zoom || 1 });

    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
      else if (!opts.quiet && msg.type() === 'warning') log(`[warn] ${msg.text()}`);
    });

    // No cache: it's the project's number-one trap (see HANDOFF §1).
    await page.route('**/*', (route) => route.continue());
    // `?autostart` skips the title menu: a test scene must find the game on the
    // street, with the player responding to input. With `--menu` it stays on the
    // title, which is the only way to photograph it.
    // `--procedurale` switches off the assets in assets/: the before/after comparison of the rework.
    const params = [opts.menu ? '' : 'autostart=1', opts.procedurale ? 'procedurale' : ''].filter(Boolean);
    const qs = params.length ? `?${params.join('&')}` : '';
    await page.goto(`http://127.0.0.1:${port}/index.html${qs}`, { waitUntil: 'load' });

    // Shots on the scene's request: the script runs *inside* the page and can't
    // photograph itself from there, so it borrows the probe's `page`.
    if (opts.shotDir) {
      mkdirSync(resolve(process.cwd(), opts.shotDir), { recursive: true });
      await page.exposeFunction('__shot', async (name) => {
        await page.screenshot({ path: resolve(process.cwd(), opts.shotDir, `${name}.png`) });
        return true;
      });
    }

    log(`[probe] boot… (port ${port})`);
    await page.waitForFunction(() => window.game && window.game.loop && window.game.city, null,
      { timeout: opts.boot * 1000 });
    log('[probe] boot ok');

    if (opts.seconds > 0) await page.waitForTimeout(opts.seconds * 1000);

    for (const file of opts.scripts) {
      const src = readFileSync(resolve(process.cwd(), file), 'utf8');
      const out = await page.evaluate(
        // eslint-disable-next-line no-new-func
        async (code) => {
          const game = window.game;
          const fn = new Function('game', `return (async () => { ${code} })();`);
          const r = await fn(game);
          return r === undefined ? null : r;
        },
        src
      );
      if (out !== null) console.log(JSON.stringify(out, null, 2));
      log(`[probe] script ${file} done`);
    }

    for (const expr of opts.evals) {
      const out = await page.evaluate(
        async (code) => {
          const game = window.game;
          const fn = new Function('game', `return (async () => (${code}))();`);
          const value = await fn(game);
          // Set and Map don't survive JSON.stringify: we make them readable.
          return JSON.parse(JSON.stringify(value, (k, v) => {
            if (v instanceof Set) return [...v];
            if (v instanceof Map) return Object.fromEntries(v);
            return v === Infinity ? '∞' : v;
          }));
        },
        expr
      );
      console.log(JSON.stringify(out));
    }

    if (opts.shot) {
      const clip = opts.clip
        ? { x: opts.clip[0], y: opts.clip[1], width: opts.clip[2], height: opts.clip[3] }
        : undefined;
      await page.screenshot({ path: resolve(process.cwd(), opts.shot), clip });
      log(`[probe] screenshot in ${opts.shot}`);
    }
  } finally {
    if (browser) await browser.close();
    stopServer();
  }

  if (problems.length) {
    console.error(`\n[probe] ${problems.length} errors in the page:`);
    for (const p of problems.slice(0, 20)) console.error(`  - ${p}`);
    return 1;
  }
  log('[probe] no errors in the console');
  return 0;
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(`[probe] failed: ${err.stack || err.message}`);
  process.exit(2);
});
