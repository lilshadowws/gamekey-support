// Drives the built page in Chromium against a fake USB RB40 behind navigator.hid.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = createRequire('/opt/')('playwright'); }
const page_url = pathToFileURL(fileURLToPath(new URL('../dist/index.html', import.meta.url))).href;
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const browser = await playwright.chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const problems = [];
page.on('pageerror', (e) => problems.push(String(e)));
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('dialog', (d) => d.accept());

const checks = [];
const check = async (name, fn) => {
  await fn();
  checks.push(name);
  console.log('ok  ', name);
};
const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });

await check('WebHID exists when the file is opened directly', async () => {
  await page.goto(page_url);
  assert.equal(await page.evaluate(() => 'hid' in navigator), true);
});

// The fake keyboard: same memory layout as the real one, replies as HID input reports, some of them late.
await context.addInitScript(() => {
  const L0 = [0x29,0x14,0x1a,8,0x15,0x17,0x1c,0x18,0xc,0x12,0x13,0x39,4,0x16,7,9,0xa,0xb,0xd,0xe,0xf,0x28,0xe1,0x1d,0x1b,6,0x19,0x10,0x11,5,0xe5,0x52,0,0xe0,0xe3,0xe2,0,0x2c,0x412c,0,0x2a,0x50,0x51,0x4f];
  const L1 = [0x235,0x1e,0x1f,0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x2b,0x7821,0x7822,0x7823,0x7824,0x7825,0x7826,0x7827,0x7828,0x7829,0x782a,0xe1,0x7e01,0x7e04,0x7e05,0x7e02,0x7820,0x7e08,0x7e00,0xe5,0,0,0,0,0,0,0x5222,0,0,0x4c,0,0,0];
  const kb = (window.__kb = { map: [...L0, ...L1, ...Array(176).fill(0)], macros: new Uint8Array(2220), knob: {}, light: { 1: [132], 2: [13], 3: [127], 4: [32, 191] }, stored: null, down: [], dropped: 0, n: 0, battery: 75, connection: 0, seen: 0, mute: false, writes: 0 });
  const target = new EventTarget();
  const device = {
    vendorId: 0x28e9, productId: 0xcb6f, productName: 'RB40', opened: false,
    collections: [{ usagePage: 0xff60, usage: 0x61, outputReports: [{ reportId: 0, items: [{ reportSize: 8, reportCount: 32 }] }] }],
    addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target),
    async open() { this.opened = true; }, async close() { this.opened = false; },
    async sendReport(_id, data) {
      const p = new Uint8Array(data); const off = (p[1] << 8) | p[2]; const at = (p[1] * 4 + p[2]) * 11 + p[3];
      if (p.length !== 32) throw new Error('bad packet size');
      switch (p[0]) {
        case 1: p.set([0, 12], 1); break; case 0x11: p[1] = 6; break; case 0xc: p[1] = 16; break; case 0xd: p.set([8, 0xac], 1); break;
        case 4: p.set([kb.map[at] >> 8, kb.map[at] & 255], 4); break;
        case 5: kb.map[at] = (p[4] << 8) | p[5]; kb.writes++; break;
        case 0x12: for (let i = 0; i < p[3]; i++) { const c = kb.map[(off + i) >> 1] ?? 0; p[4 + i] = (off + i) & 1 ? c & 255 : c >> 8; } break;
        case 0xe: p.set(kb.macros.slice(off, off + p[3]), 4); break; case 0xf: kb.macros.set(p.slice(4, 4 + p[3]), off); break;
        case 0x14: { const c = kb.knob[`${p[1]},${p[3]}`] ?? 0; p.set([c >> 8, c & 255], 4); break; }
        case 0x15: kb.knob[`${p[1]},${p[3]}`] = (p[4] << 8) | p[5]; break;
        case 7: if (p[1] === 3 && kb.light[p[2]]) kb.light[p[2]] = [...p.slice(3, 3 + kb.light[p[2]].length)]; else p[0] = 255; break;
        case 8: if (p[1] === 3 && kb.light[p[2]]) p.set(kb.light[p[2]], 3); else if (p[1] === 0) p[3] = p[2] === 5 ? kb.battery : p[2] === 1 ? kb.connection : 0; else p[0] = 255; break;
        case 2: if (p[1] === 3 && !kb.mute) for (const i of kb.down) { const r = Math.floor(i / 11), c = i % 11; p[3 + r * 2 + (c < 8 ? 1 : 0)] |= 1 << (c & 7); } else p[0] = 255; break;
        case 9: kb.stored = structuredClone(kb.light); break;
        default: p[0] = 255;
      }
      // Now and then a reply gets lost, as on a real cable.
      if (++kb.n % 97 === 0) { kb.dropped++; return; }
      if (p[0] === 2 && kb.down.length) kb.seen++;
      setTimeout(() => target.dispatchEvent(Object.assign(new Event('inputreport'), { data: new DataView(p.buffer), device })), 1);
    },
  };
  const hid = new EventTarget();
  let allowed = false;
  hid.requestDevice = async (o) => { window.__filters = o.filters; allowed = true; return [device]; };
  hid.getDevices = async () => (allowed || sessionStorage.allowed ? [device] : []);
  window.__unplug = () => hid.dispatchEvent(Object.assign(new Event('disconnect'), { device }));
  Object.defineProperty(navigator, 'hid', { value: hid });
});

const status = (text) => page.locator('.status', { hasText: text }).waitFor({ timeout: 15000 });
const key = (i) => page.locator(`button[data-key="${i}"]`);
const live = (i, cls) => page.locator(`.tester [data-key="${i}"].${cls}`).waitFor({ timeout: 3000 });

await check('connects and shows the real keymap', async () => {
  await page.goto(page_url);
  await shot('1-welcome');
  await page.getByRole('button', { name: 'Connect' }).click();
  await status('Connected');
  assert.equal(await page.locator('.editor .cap').count(), 42);
  assert.equal(await key(38).innerText(), 'Space\nFn');
  assert.equal(await page.evaluate(() => __kb.writes), 0);
});

await check('gives the dead key a function and undoes it', async () => {
  await key(32).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).or(page.locator('.code', { hasText: /^Del$/ })).first().click();
  await status('Saved');
  assert.equal(await page.evaluate(() => __kb.map[32]), 0x4c);
  await shot('2-keys');
  await page.getByRole('button', { name: 'Undo' }).click();
  await status('Undone');
  assert.equal(await page.evaluate(() => __kb.map[32]), 0);
});

await check('builds shortcut and tap-hold keys, and searches', async () => {
  await key(32).click();
  await page.getByRole('button', { name: 'Combos' }).click();
  await page.getByRole('button', { name: 'Use Ctrl+C' }).click();
  await status('Saved');
  assert.equal(await page.evaluate(() => __kb.map[32]), 0x0106);
  await page.getByRole('button', { name: 'Tap key, hold layer' }).click();
  await page.getByRole('button', { name: /^Use C/ }).click();
  await page.waitForFunction(() => __kb.map[32] === 0x4106);
  await page.getByRole('searchbox').fill('volume up');
  await page.locator('.codes:not(.fn) .code').first().click();
  await page.waitForFunction(() => __kb.map[32] === 0xa9);
});

await check('turns keys into Fn keys', async () => {
  const fn = page.getByRole('group', { name: 'Fn key', exact: true });
  await key(32).click();
  await fn.getByRole('button', { name: 'Fn', exact: true }).click();
  await page.waitForFunction(() => __kb.map[32] === 0x5221);
  await shot('2c-fn');
  await key(11).click(); // Caps keeps its tap
  await fn.getByRole('button', { name: 'Caps, hold for Fn', exact: true }).click();
  await page.waitForFunction(() => __kb.map[11] === 0x4139);
  await fn.getByRole('button', { name: 'Caps, hold for Fn 2', exact: true }).click();
  await page.waitForFunction(() => __kb.map[11] === 0x4239);
  for (const want of [0x4139, 0x39]) {
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForFunction((w) => __kb.map[11] === w, want);
  }
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => __kb.map[32] === 0xa9);
  await page.getByRole('group', { name: 'Layer', exact: true }).getByRole('button', { name: 'Fn', exact: true }).click();
  assert.deepEqual(await fn.getByRole('button', { name: /^Fn/ }).allInnerTexts(), ['Fn 2']);
  await page.getByRole('group', { name: 'Layer', exact: true }).getByRole('button', { name: 'Main', exact: true }).click();
});

await check('flashes keys beside the editor, without changing anything', async () => {
  const writes = await page.evaluate(() => __kb.writes);
  await key(5).click();
  await page.locator('.editor h2', { hasText: 'T' }).waitFor();
  await page.keyboard.down('KeyB');
  await live(29, 'lit');
  await page.locator('.lcd', { hasText: 'B' }).waitFor();
  await shot('2b-live');
  await page.keyboard.up('KeyB');
  await live(29, 'tested');
  await page.waitForFunction(() => !document.querySelector('.tester .lit'));
  await page.keyboard.press('Digit1'); // Fn + Q
  await live(1, 'tested');
  for (const k of ['Space', 'Enter', 'Tab']) await page.keyboard.press(k);
  assert.equal(await page.evaluate(() => __kb.writes), writes);
  assert.equal(await key(5).getAttribute('aria-pressed'), 'true');
});

await check('selects a key when it is pressed', async () => {
  await page.getByLabel('Pick keys by pressing them').check();
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyB');
  await page.locator('button[data-key="29"][aria-pressed="true"]').waitFor({ timeout: 2000 });
  await page.getByLabel('Pick keys by pressing them').uncheck();
});

await check('test page counts keys, and uses the switch report once it proves true', async () => {
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyQ');
  await page.getByText('1/42 tested').waitFor();
  await page.evaluate(() => { __kb.down = [12]; });
  await page.keyboard.down('KeyA');
  // A lost reply can hold the report back for 600 ms.
  await page.waitForFunction(() => __kb.seen >= 2);
  await page.keyboard.up('KeyA');
  await page.evaluate(() => { __kb.down = [38]; }); // right Space alone, which the PC can't tell from the left one
  await live(38, 'lit');
  await page.waitForFunction(() => document.querySelectorAll('.tester .lit').length === 1);
  await page.evaluate(() => { __kb.down = [32]; }); // a key that sends nothing
  await live(32, 'lit');
  await shot('7-test');
  await page.evaluate(() => { __kb.down = []; });
  await page.waitForFunction(() => !document.querySelector('.tester .lit'));
  await page.evaluate(() => { __kb.mute = true; }); // the report stops: fall back to what the PC sees
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyW');
  await live(2, 'tested');
});

await check('sets one colour, and stores it', async () => {
  await page.getByRole('button', { name: 'Lights' }).first().click();
  await page.getByRole('button', { name: 'Blue', exact: true }).click();
  await page.locator('input[type=range]').first().fill('200');
  await status('Saved');
  assert.deepEqual(await page.evaluate(() => __kb.stored), { 1: [200], 2: [1], 3: [127], 4: [165, 255] });
  await shot('3-lighting');
});

const lights = (want) => page.waitForFunction((w) => JSON.stringify(__kb.light) === w, JSON.stringify(want));
const blue = { 1: [200], 2: [1], 3: [127], 4: [165, 255] };
await check('shows the battery on the lights, and never stores that', async () => {
  const toggle = page.getByLabel('Show it on the keyboard while plugged in');
  await page.getByRole('heading', { name: 'Battery 75%' }).waitFor();
  assert.ok((await page.locator('.battery .cap.filled').count()) > 28);
  await toggle.check();
  await lights({ ...blue, 4: [64, 255] });
  await shot('3b-battery');
  await toggle.uncheck();
  await lights(blue);
  // Closing the page halfway: the next visit puts the lights back first, so no setup ever picks the colour up.
  await toggle.check();
  await lights({ ...blue, 4: [64, 255] });
  await page.waitForFunction(() => localStorage['rb40-studio.battery-lights']);
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await lights(blue);
  await page.getByRole('button', { name: 'Connect' }).click();
  await lights({ ...blue, 4: [64, 255] });
  await page.getByRole('button', { name: 'Lights' }).first().click();
  assert.equal(await page.getByRole('button', { name: 'Blue', exact: true }).getAttribute('class'), 'swatch on');
  await page.getByRole('button', { name: 'Red', exact: true }).click(); // picking a colour ends it
  await status('Saved');
  assert.equal(await toggle.isChecked(), false);
  assert.deepEqual(await page.evaluate(() => __kb.stored[4]), [0, 255]);
  await page.getByRole('button', { name: 'Blue', exact: true }).click();
  await page.waitForFunction(() => __kb.stored[4][0] === 165);
});

await check('saves a macro in VIA format', async () => {
  await page.getByRole('button', { name: 'Macros' }).first().click();
  await page.getByRole('button', { name: '+ Type text' }).click();
  await page.getByPlaceholder('Text to type').fill('hi');
  await page.getByRole('button', { name: '+ Pause' }).click();
  await page.getByRole('button', { name: '+ Shortcut' }).click();
  await shot('4-macros');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // Waits for the bytes, since an earlier "Saved" can still be showing.
  await page.waitForFunction(() => __kb.macros[16] === 0xe0).catch(() => undefined);
  await status('Saved');
  assert.deepEqual(await page.evaluate(() => [...__kb.macros.slice(0, 18)]), [104, 105, 1, 4, 49, 48, 48, 124, 1, 2, 0xe0, 1, 1, 6, 1, 3, 0xe0, 0]);
});

await check('creates layout 2 with a switch key', async () => {
  await page.getByRole('button', { name: 'Layouts' }).first().click();
  await page.getByRole('button', { name: 'Create layout 2' }).click();
  await key(31).click();
  await shot('5-layout2');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await status('Layout 2 is on the keyboard');
  const map = await page.evaluate(() => __kb.map);
  assert.equal(map[44 + 31], 0x5203);
  assert.equal(map[4 * 44 + 31], 0x5200);
  assert.equal(map[3 * 44 + 38], 0x442c);
});

await check('saves a setup, restores the original, and switches back', async () => {
  await page.getByLabel('Setup name').fill('Gaming');
  await page.getByRole('button', { name: 'Save current' }).click();
  const row = (name) => page.locator('.setups:not(.presets) li', { hasText: name });
  await row('Gaming').getByText('On the keyboard').waitFor();
  await shot('6-setups');
  await row('Before using this app').getByRole('button', { name: 'Load', exact: true }).click();
  await status('“Before using this app” is on the keyboard');
  let s = await page.evaluate(() => ({ dead: __kb.map[32], l2: __kb.map.slice(132).some(Boolean), light: __kb.stored, m: __kb.macros.some(Boolean) }));
  assert.deepEqual(s, { dead: 0, l2: false, light: { 1: [132], 2: [13], 3: [127], 4: [32, 191] }, m: false });
  await row('Gaming').getByRole('button', { name: 'Load', exact: true }).click();
  await status('“Gaming” is on the keyboard');
  s = await page.evaluate(() => [__kb.map[32], __kb.macros[0], __kb.stored[2][0]]);
  assert.deepEqual(s, [0xa9, 104, 1]);
});

await check('loads the built-in presets', async () => {
  const preset = (name) => page.locator('.presets li').filter({ has: page.locator('b').getByText(name, { exact: true }) });
  assert.equal(await page.locator('.presets li').count(), 3);
  await preset('Gaming').getByRole('button', { name: 'Load' }).click();
  await status('“Gaming” is on the keyboard');
  assert.deepEqual(await page.evaluate(() => [__kb.map[1], __kb.map[12], __kb.stored[4]]), [0x1e, 0x14, [190, 255]]);
  await preset('Gaming').getByText('On the keyboard').waitFor();
  await preset('Standard').getByRole('button', { name: 'Load' }).click();
  await status('“Standard” is on the keyboard');
  assert.deepEqual(await page.evaluate(() => [__kb.map[1], __kb.map[43], __kb.map[2 * 44]]), [0x14, 0x5221, 0x3a]);
  await preset('Standard + Gaming').getByRole('button', { name: 'Load' }).click();
  await status('“Standard + Gaming” is on the keyboard');
  assert.deepEqual(await page.evaluate(() => [__kb.map[44 + 31], __kb.map[4 * 44 + 31], __kb.map[3 * 44 + 12], __kb.map[3 * 44 + 41]]), [0x5203, 0x5200, 0x14, 0x5224]);
  await page.getByText('Press Fn + AltGr to switch, and Fn + AltGr to go back.').waitFor();
  await shot('8-presets');
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await page.getByRole('button', { name: 'Layout 2' }).click();
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyQ');
  await live(12, 'tested');
  await shot('9-test2');
  await page.getByRole('button', { name: 'Layouts' }).first().click();
});

await check('downloads a setup and opens it again', async () => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.setups:not(.presets) li', { hasText: 'Gaming' }).getByRole('button', { name: 'Download' }).click()]);
  const path = await file.path();
  assert.equal(file.suggestedFilename(), 'rb40-gaming.json');
  const { readFileSync } = await import('node:fs');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: readFileSync(path) });
  await page.waitForFunction(() => document.querySelectorAll('.setups:not(.presets) li').length === 3);
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await status('not a setup saved by this app');
});

await check('handles unplugging, and lost replies were retried', async () => {
  await page.evaluate(() => __unplug());
  await page.getByText('The keyboard was unplugged').waitFor();
  assert.ok((await page.evaluate(() => __kb.dropped)) > 0);
});

await check('the demo works, and leaves real backups alone', async () => {
  await page.getByRole('button', { name: 'Try the demo' }).click();
  await status('Nothing here reaches a real keyboard');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage['rb40-studio.setups']).length), 3);
});

await page.setViewportSize({ width: 420, height: 800 });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scrolling on a narrow window');
assert.deepEqual(problems, []);
console.log(`${checks.length} browser checks passed`);
await browser.close();
