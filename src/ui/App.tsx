import { useEffect, useRef, useState } from 'preact/hooks';
import { DemoKeyboard } from '../hid/demo';
import { rememberedKeyboards, requestKeyboard, WebHidTransport, webHidAvailable, type Transport } from '../hid/transport';
import type { Legends } from '../protocol/keycodes';
import { Keyboard, type Knob, type Lighting } from '../protocol/keyboard';
import type { Macro } from '../protocol/macros';
import { applySetup, loadSaved, newSaved, readSetup, storeSaved, type SavedSetup, type Setup } from '../setup';
import { toHex } from './colour';
import { KeysPage } from './KeysPage';
import { LayoutsPage } from './LayoutsPage';
import { LightingPage } from './LightingPage';
import { MacrosPage } from './MacrosPage';

const PAGES = ['Keys', 'Layouts', 'Lighting', 'Macros'] as const;
type Page = (typeof PAGES)[number];
type Status = { kind: 'saved' | 'busy' | 'error' | 'info'; text: string };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function App() {
  const [kb, setKb] = useState<Keyboard | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [saved, setSaved] = useState<SavedSetup[]>(loadSaved);
  const [page, setPage] = useState<Page>('Keys');
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<(() => Promise<Partial<Setup>>)[]>([]);
  const [legends, setLegends] = useState<Legends>(() => (localStorage.getItem('rb40-studio.legends') as Legends) ?? (navigator.language.startsWith('de') ? 'de' : 'us'));
  const lightQueue = useRef<{ next: Lighting | null; running: boolean; saveTimer: number }>({ next: null, running: false, saveTimer: 0 });

  const isDemo = kb?.transport.isDemo ?? false;

  const keepSaved = (list: SavedSetup[]) => {
    setSaved(list);
    if (isDemo) return;
    try {
      storeSaved(list);
    } catch {
      setStatus({ kind: 'error', text: 'This browser has no room left for saved setups. Download them as files instead.' });
    }
  };

  const connect = async (open: () => Promise<Transport | undefined>) => {
    setBusy(true);
    setStatus({ kind: 'busy', text: 'Reading your keyboard…' });
    let transport: Transport | undefined;
    try {
      transport = await open();
      if (!transport) {
        setStatus(null);
        return;
      }
      const keyboard = await Keyboard.connect(transport);
      const current = await readSetup(keyboard);
      transport.onDisconnect(() => {
        clearTimeout(lightQueue.current.saveTimer);
        lightQueue.current = { next: null, running: false, saveTimer: 0 };
        setKb(null);
        setSetup(null);
        setStatus({ kind: 'info', text: 'The keyboard was unplugged. Everything already saved stays on it.' });
      });
      if (transport.isDemo) {
        setSaved([newSaved('Before using this app', current, true)]);
      } else {
        const list = loadSaved();
        // The safety net: taken once, before the first change is possible.
        const next = list.some((s) => s.original) ? list : [newSaved('Before using this app', current, true), ...list];
        storeSaved(next);
        setSaved(next);
      }
      setUndo([]);
      setSetup(current);
      setKb(keyboard);
      setStatus(transport.isDemo ? { kind: 'info', text: 'Demo: nothing here reaches a real keyboard.' } : { kind: 'saved', text: 'Connected' });
    } catch (e) {
      await transport?.close().catch(() => undefined);
      setStatus({ kind: 'error', text: message(e) });
    } finally {
      setBusy(false);
    }
  };

  const connectReal = () =>
    connect(async () => {
      const device = await requestKeyboard();
      return device && WebHidTransport.open(device);
    });

  // Reconnect without asking when permission was given before.
  useEffect(() => {
    if (!webHidAvailable()) return;
    void rememberedKeyboards().then((found) => {
      if (found[0]) void connect(() => WebHidTransport.open(found[0]));
    });
  }, []);

  /** Waits until pending light changes are stored. */
  const settleLighting = async () => {
    while (lightQueue.current.saveTimer) {
      await flushLighting();
      await new Promise((r) => setTimeout(r, 30));
    }
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (busy || lightQueue.current.saveTimer) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const disconnect = async () => {
    await settleLighting();
    await kb?.transport.close();
    setKb(null);
    setSetup(null);
    setStatus(null);
    setSaved(loadSaved());
  };

  /** Runs one change on the keyboard; on failure re-reads it so the screen shows the truth. */
  const run = async (busyText: string, job: () => Promise<Partial<Setup>>, doneText = 'Saved on the keyboard') => {
    if (!kb) return false;
    setBusy(true);
    setStatus({ kind: 'busy', text: busyText });
    try {
      const part = await job();
      setSetup((s) => s && { ...s, ...part });
      setStatus({ kind: 'saved', text: doneText });
      return true;
    } catch (e) {
      const text = message(e);
      try {
        setSetup(await readSetup(kb));
      } catch {
        // Unplugged: the disconnect handler has already taken over.
      }
      setStatus({ kind: 'error', text });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const writeKeyJob = (keymap: number[][], layer: number, index: number, code: number) => async () => {
    await kb!.writeKey(layer, index, code);
    return { keymap: keymap.map((l, n) => (n === layer ? l.map((c, i) => (i === index ? code : c)) : l)) };
  };

  const onKey = async (layer: number, index: number, code: number) => {
    if (!setup) return;
    const before = setup.keymap;
    if (await run('Saving…', writeKeyJob(before, layer, index, code))) {
      setUndo((u) => [...u, async () => {
        await kb!.writeKey(layer, index, before[layer][index]);
        return { keymap: before };
      }]);
    }
  };

  const onKnob = async (layer: number, side: keyof Knob, code: number) => {
    if (!setup) return;
    const before = setup.knob;
    const ok = await run('Saving…', async () => {
      await kb!.writeKnob(layer, side, code);
      return { knob: before.map((k, l) => (l === layer ? { ...k, [side]: code } : k)) };
    });
    if (ok) {
      setUndo((u) => [...u, async () => {
        await kb!.writeKnob(layer, side, before[layer][side]);
        return { knob: before };
      }]);
    }
  };

  const onUndo = async () => {
    const last = undo[undo.length - 1];
    if (last && (await run('Undoing…', last, 'Undone'))) setUndo((u) => u.slice(0, -1));
  };

  const onMacros = (macros: Macro[]) =>
    void run('Saving macros…', async () => {
      await kb!.writeMacros(macros);
      return { macros: await kb!.readMacros() };
    });

  // Sliders fire far faster than the keyboard answers, so only the newest value
  // is sent, and it is stored once the hand has stopped moving.
  const onLighting = (next: Lighting) => {
    const q = lightQueue.current;
    setSetup((s) => s && { ...s, lighting: next });
    q.next = next;
    clearTimeout(q.saveTimer);
    setStatus({ kind: 'busy', text: 'Changing lights…' });
    if (!q.running) void sendLighting();
    q.saveTimer = window.setTimeout(() => void flushLighting(), 600);
  };

  const sendLighting = async () => {
    const q = lightQueue.current;
    if (!kb || q.running) return;
    q.running = true;
    try {
      while (q.next) {
        const next = q.next;
        q.next = null;
        await kb.writeLighting(next);
      }
    } catch (e) {
      q.next = null;
      clearTimeout(q.saveTimer);
      q.saveTimer = 0;
      setStatus({ kind: 'error', text: message(e) });
    } finally {
      q.running = false;
    }
  };

  const flushLighting = async () => {
    const q = lightQueue.current;
    if (!kb || !q.saveTimer) return;
    clearTimeout(q.saveTimer);
    if (q.running || q.next) {
      q.saveTimer = window.setTimeout(() => void flushLighting(), 100);
      return;
    }
    q.saveTimer = 0;
    try {
      await kb.saveLighting();
      const lighting = await kb.readLighting();
      if (!q.next && !q.saveTimer) {
        setSetup((s) => s && { ...s, lighting });
        setStatus({ kind: 'saved', text: 'Saved on the keyboard' });
      }
    } catch (e) {
      setStatus({ kind: 'error', text: message(e) });
    }
  };

  const onApply = async (target: Setup, doneText: string) => {
    await settleLighting();
    const ok = await run(
      'Loading onto the keyboard…',
      () => applySetup(kb!, target, (done, total) => setStatus({ kind: 'busy', text: `Loading onto the keyboard… ${Math.round((done / total) * 100)}%` })),
      doneText,
    );
    if (ok) setUndo([]);
    return ok;
  };

  const pickLegends = (value: Legends) => {
    setLegends(value);
    localStorage.setItem('rb40-studio.legends', value);
  };

  if (!kb || !setup) {
    return <Welcome busy={busy} status={status} onConnect={connectReal} onDemo={() => void connect(async () => new DemoKeyboard())} />;
  }

  const { lighting } = setup;
  return (
    <div class="shell">
      <header class="top">
        <span class="brand">RB40 <em>Studio</em></span>
        <nav aria-label="Pages">
          {PAGES.map((p) => (
            <button type="button" key={p} class={page === p ? 'on' : ''} aria-current={page === p ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>
          ))}
        </nav>
        <label class="legends">Key labels{' '}
          <select value={legends} onChange={(e) => pickLegends(e.currentTarget.value as Legends)}>
            <option value="us">English (QWERTY)</option>
            <option value="de">German (QWERTZ)</option>
          </select>
        </label>
        <button type="button" onClick={() => void disconnect()}>{isDemo ? 'Leave demo' : 'Disconnect'}</button>
      </header>
      <div class={`status ${status?.kind ?? ''}`} role="status">
        {isDemo && <b class="demo-tag">Demo</b>} {status?.text}
      </div>
      <main style={{ '--glow': lighting.effect === 0 ? 'transparent' : toHex(lighting.hue, lighting.sat) }}>
        {page === 'Keys' && (
          <KeysPage setup={setup} legends={legends} macroCount={kb.macroCount} busy={busy} canUndo={undo.length > 0} onUndo={onUndo} onKey={onKey} onKnob={onKnob} />
        )}
        {page === 'Layouts' && (
          <LayoutsPage setup={setup} saved={saved} legends={legends} busy={busy} macroCount={kb.macroCount} macroSize={kb.macroSize} onSaved={keepSaved} onApply={onApply} read={() => readSetup(kb)} onError={(text) => setStatus({ kind: 'error', text })} />
        )}
        {page === 'Lighting' && <LightingPage value={lighting} onChange={onLighting} />}
        {page === 'Macros' && <MacrosPage macros={setup.macros} size={kb.macroSize} legends={legends} busy={busy} onSave={onMacros} />}
      </main>
    </div>
  );
}

function Welcome({ busy, status, onConnect, onDemo }: { busy: boolean; status: Status | null; onConnect: () => void; onDemo: () => void }) {
  const supported = webHidAvailable();
  return (
    <main class="welcome">
      <h1>RB40 <em>Studio</em></h1>
      <p>Change the keys, layouts, lights and macros of your Raven Boy RB40. Everything is saved on the keyboard, so you can close this page when you are done.</p>
      {supported ? (
        <ol>
          <li>Plug the keyboard in with its USB cable. It can't be changed over 2.4G or Bluetooth.</li>
          <li>Close VIA or Vial if either is open.</li>
          <li>Press Connect and choose RB40 in the list.</li>
        </ol>
      ) : (
        <p class="problem" role="alert">This browser can't talk to USB keyboards. Please open this page in Chrome or Edge on a computer.</p>
      )}
      <div class="row">
        <button type="button" class="primary big" disabled={!supported || busy} onClick={onConnect}>Connect</button>
        <button type="button" class="big" disabled={busy} onClick={onDemo}>Try the demo</button>
      </div>
      {status && <p class={status.kind === 'error' ? 'problem' : 'hint'} role="status">{status.text}</p>}
      <details>
        <summary>The RB40 isn't in the list</summary>
        <ul>
          <li>Try another USB-C cable. Some only charge.</li>
          <li>Unplug the 2.4G receiver and plug the cable in again.</li>
          <li>Plug straight into the computer instead of a hub.</li>
        </ul>
      </details>
    </main>
  );
}
