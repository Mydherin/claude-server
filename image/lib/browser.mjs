// browser: drive a Chromium over CDP with playwright-core: this session's headless one, or the
// visible one of service claude-browser (BROWSER_MODE=visible).
// Every call connects, does one thing and disconnects. Usage and commands: `browser help`.
// The wrapper /claude-server/bin/browser installs, starts and stops the headless one.
import { createRequire } from 'node:module';
import { promises as fs } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const HOME = process.env.HOME;
const require = createRequire(path.join(HOME, '.local/share/claude-server/playwright/'));
const playwright = require('playwright-core');
const { chromium } = playwright;

const SHOTS = path.join(HOME, 'rc/screenshots');
const STATE_DIR = path.join(HOME, '.cache/claude-server/browser');
const VISIBLE = process.env.BROWSER_MODE === 'visible';
// One state per Claude session and browser: its current tab and the tabs it opened.
const STATE = path.join(STATE_DIR, `${VISIBLE ? '' : 'headless-'}${process.env.CLAUDE_CODE_SESSION_ID || 'shell'}.json`);
const TIMEOUT = Number(process.env.BROWSER_TIMEOUT || 15000);

const HELP = `browser [--visible] <command>
  (default)    headless Chromium of this session alone: starts by itself, empty profile, sees
               this container's localhost and file://. Closing its last tab, or 10 min unused,
               shuts it down and discards its logins.
  --visible    the screen of claude-browser, shared with the user. Only if the user asks for it
               or has to do something on a page (sign in, captcha, 2FA, payment, choose…).
Each call connects, acts and exits. Commands act on this session's current tab.
  open [url]               new tab (becomes current; with --visible, never reuse the user's)
  goto <url>               navigate the current tab
  back | reload            history back / reload
  tabs                     all tabs: id, title, url (* current, + opened by this session)
  use <id>                 make a tab current (id prefix is enough)
  close [id]               close a tab opened by this session (default: current)
  snapshot [--depth N]     accessibility tree with refs [ref=eN] (prefer it over shots)
  click <target>           target: a ref from snapshot (e12) or a Playwright selector
  hover <target>
  fill <target> <text>     replace the value of an input
  select <target> <value>  pick an <option>
  type <text>              type into the focused element
  press <key>              e.g. Enter, Tab, Control+a
  wait <selector|ms>       wait for a selector to be visible, or some milliseconds
  eval <expression>        evaluate JS in the page and print the result
  js <file.mjs>            run code with page, context, browser, playwright in scope
                           (await allowed); prints what it returns
  shot [file] [--full]     screenshot (default ~/rc/screenshots/<time>.png)
Env: BROWSER_TIMEOUT (ms, default 15000), BROWSER_IDLE (s, default 600), BROWSER_CDP (another browser).`;

function die(msg) { console.error(`browser: ${msg}`); process.exit(1); }

function cdpUrl() {
  if (process.env.BROWSER_CDP) return process.env.BROWSER_CDP;
  // By IP: Chromium rejects other Host headers and builds its websocket URL from it.
  let ip = '';
  try { ip = execFileSync('getent', ['hosts', 'claude-browser-internal']).toString().split(/\s+/)[0]; } catch {}
  if (!ip) die('claude-browser not reachable: check `docker ps --filter name=claude-browser`');
  return `http://${ip}:9223`;
}

async function loadState() {
  try { return JSON.parse(await fs.readFile(STATE, 'utf8')); } catch { return { current: null, own: [] }; }
}
async function saveState(s) {
  await fs.mkdir(STATE_DIR, { recursive: true });
  await fs.writeFile(STATE, JSON.stringify(s));
}

function viewerUrl() {
  try {
    return execFileSync('docker', ['inspect', 'claude-browser', '--format', '{{index .Config.Labels "claude-server.browser-url"}}'],
      { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch { return ''; }
}

async function targetId(context, page) {
  const s = await context.newCDPSession(page);
  try { return (await s.send('Target.getTargetInfo')).targetInfo.targetId; } finally { await s.detach().catch(() => {}); }
}

async function allTabs(browser) {
  const tabs = [];
  for (const context of browser.contexts())
    for (const page of context.pages()) tabs.push({ id: await targetId(context, page), page, context });
  return tabs;
}

function byId(tabs, id) {
  const hits = tabs.filter(t => t.id.startsWith(id.toUpperCase()));
  if (hits.length !== 1) die(hits.length ? `ambiguous tab id ${id}` : `no tab ${id} (see: browser tabs)`);
  return hits[0];
}

// `create` (headless only): open a blank tab if there is none.
async function currentTab(browser, state, create = false) {
  const tabs = await allTabs(browser);
  let t = state.current && tabs.find(x => x.id === state.current);
  if (!t && create && !VISIBLE) {
    const context = browser.contexts()[0];
    const page = await context.newPage();
    t = { id: await targetId(context, page), page, context };
    state.current = t.id; state.own = [...new Set([...state.own, t.id])];
  }
  if (!t) die(VISIBLE ? 'no current tab: `browser --visible open <url>` or `browser --visible use <id>`'
    : 'no current tab: `browser open <url>` or `browser use <id>`');
  t.page.setDefaultTimeout(TIMEOUT);
  return t;
}

// Refs only live in the page's last snapshot of the same connection: take one first.
async function locate(page, target) {
  if (/^e\d+$/.test(target)) { await page.ariaSnapshot({ mode: 'ai' }); return page.locator(`aria-ref=${target}`); }
  return page.locator(target);
}

const summary = async page => `${await page.title().catch(() => '')} · ${page.url()}`;
const short = id => id.slice(0, 8);

const [cmd = 'help', ...args] = process.argv.slice(2);
if (['help', '-h', '--help'].includes(cmd)) { console.log(HELP); process.exit(0); }

const browser = await chromium.connectOverCDP(cdpUrl(), { timeout: TIMEOUT });
const state = await loadState();
try {
  switch (cmd) {
    case 'open': {
      const context = browser.contexts()[0] || await browser.newContext();
      const page = await context.newPage();
      page.setDefaultTimeout(TIMEOUT);
      const id = await targetId(context, page);
      state.current = id; state.own = [...new Set([...state.own, id])];
      if (args[0]) await page.goto(args[0]);
      console.log(`${short(id)} ${await summary(page)}`);
      const url = VISIBLE && viewerUrl();
      if (url) console.log(`viewer for the user: ${url}`);
      break;
    }
    case 'goto': {
      if (!args[0]) die('goto <url>');
      const { page } = await currentTab(browser, state, true);
      await page.goto(args[0]);
      console.log(await summary(page));
      break;
    }
    case 'back': case 'reload': {
      const { page } = await currentTab(browser, state);
      await (cmd === 'back' ? page.goBack() : page.reload());
      console.log(await summary(page));
      break;
    }
    case 'tabs': {
      const tabs = await allTabs(browser);
      state.own = state.own.filter(id => tabs.some(t => t.id === id));
      for (const t of tabs)
        console.log(`${t.id === state.current ? '*' : ' '}${state.own.includes(t.id) ? '+' : ' '} ${short(t.id)} ${await summary(t.page)}`);
      break;
    }
    case 'use': {
      if (!args[0]) die('use <id>');
      const t = byId(await allTabs(browser), args[0]);
      state.current = t.id;
      await t.page.bringToFront();
      console.log(`${short(t.id)} ${await summary(t.page)}`);
      break;
    }
    case 'close': {
      const tabs = await allTabs(browser);
      const t = args[0] ? byId(tabs, args[0]) : tabs.find(x => x.id === state.current);
      if (!t) die('no tab to close');
      if (VISIBLE && !state.own.includes(t.id)) die(`tab ${short(t.id)} was not opened by this session: not closing it`);
      await t.page.close();
      state.own = state.own.filter(id => id !== t.id);
      if (state.current === t.id) state.current = null;
      console.log(`closed ${short(t.id)}`);
      if (!VISIBLE && tabs.length === 1)
        await (await browser.newBrowserCDPSession()).send('Browser.close').catch(() => {});
      break;
    }
    case 'snapshot': {
      const { page } = await currentTab(browser, state);
      const i = args.indexOf('--depth');
      console.log(await summary(page));
      console.log(await page.ariaSnapshot({ mode: 'ai', ...(i >= 0 ? { depth: Number(args[i + 1]) } : {}) }));
      break;
    }
    case 'click': case 'hover': case 'fill': case 'select': {
      if (!args[0] || (['fill', 'select'].includes(cmd) && args[1] === undefined)) die(`${cmd} <target>${cmd === 'fill' ? ' <text>' : cmd === 'select' ? ' <value>' : ''}`);
      const { page } = await currentTab(browser, state);
      const loc = await locate(page, args[0]);
      if (cmd === 'click') await loc.click();
      if (cmd === 'hover') await loc.hover();
      if (cmd === 'fill') await loc.fill(args[1]);
      if (cmd === 'select') await loc.selectOption(args[1]);
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      console.log(await summary(page));
      break;
    }
    case 'type': case 'press': {
      if (args[0] === undefined) die(`${cmd} <${cmd === 'type' ? 'text' : 'key'}>`);
      const { page } = await currentTab(browser, state);
      await (cmd === 'type' ? page.keyboard.type(args[0]) : page.keyboard.press(args[0]));
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      console.log(await summary(page));
      break;
    }
    case 'wait': {
      if (!args[0]) die('wait <selector|ms>');
      const { page } = await currentTab(browser, state);
      if (/^\d+$/.test(args[0])) await page.waitForTimeout(Number(args[0]));
      else await page.locator(args[0]).first().waitFor({ state: 'visible' });
      console.log(await summary(page));
      break;
    }
    case 'eval': {
      if (!args[0]) die('eval <expression>');
      const { page } = await currentTab(browser, state);
      const r = await page.evaluate(args.join(' '));
      console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 2));
      break;
    }
    case 'js': {
      if (!args[0]) die('js <file.mjs>');
      const { page, context } = await currentTab(browser, state, true);
      const code = await fs.readFile(args[0], 'utf8');
      const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
      const r = await new AsyncFunction('page', 'context', 'browser', 'playwright', code)(page, context, browser, playwright);
      if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 2));
      break;
    }
    case 'shot': {
      const { page } = await currentTab(browser, state);
      const file = args.find(a => !a.startsWith('--')) || path.join(SHOTS, `${new Date().toISOString().replace(/[:.]/g, '-')}.png`);
      await fs.mkdir(path.dirname(path.resolve(file)), { recursive: true });
      await page.screenshot({ path: file, fullPage: args.includes('--full') });
      console.log(path.resolve(file));
      break;
    }
    default:
      die(`unknown command ${cmd} (see: browser help)`);
  }
} catch (e) {
  console.error(`browser: ${e.message.split('\n')[0]}`);
  process.exitCode = 1;
} finally {
  await saveState(state);
  await browser.close(); // over CDP this only disconnects: the browser and its tabs stay
}
