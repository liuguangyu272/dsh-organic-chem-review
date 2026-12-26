import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { apply, ACTIVE_VISUAL_PROMPT, probePythonRuntime } from '../index.js';

function createMockHost(config = {}) {
  let route = null;
  let registeredTool = null;
  let registeredCommand = null;
  let registeredSkill = null;
  const sections = new Map();
  const contexts = new Map();
  let promptChangeCount = 0;

  const ctx = {
    emit(event) {
      if (event === 'system-prompt/change') promptChangeCount += 1;
    },
    tools: {
      register(def) {
        registeredTool = def;
        return () => { registeredTool = null; };
      }
    },
    systemPrompt: {
      section(sec) {
        sections.set(sec.name, sec);
        return () => sections.delete(sec.name);
      },
      context(c) {
        contexts.set(c.name, c);
        return () => contexts.delete(c.name);
      }
    },
    connection: {
      fetch: {
        register(r) {
          route = r;
        }
      }
    },
    skills: {
      register(s) {
        registeredSkill = s;
        return () => { registeredSkill = null; };
      }
    },
    commands: {
      register(c) {
        registeredCommand = c;
        return () => { registeredCommand = null; };
      }
    },
    inject(deps, fn) {
      fn(ctx);
    }
  };

  apply(ctx, config);

  return {
    ctx,
    getTool: () => registeredTool,
    getCommand: () => registeredCommand,
    getSkill: () => registeredSkill,
    promptChanges: () => promptChangeCount,
    evalPrompt(sessionId) {
      const promptCtx = sessionId ? { agent: { session: { id: sessionId } } } : {};
      const sec = sections.get('organic-chem-review:policy');
      const dyn = contexts.get('organic-chem-review:toggle');
      return {
        section: typeof sec.text === 'function' ? sec.text(promptCtx) : sec.text,
        context: typeof dyn.text === 'function' ? dyn.text(promptCtx) : dyn.text
      };
    },
    async post(action, payload = {}) {
      const req = new Request('http://localhost/api/organic-chem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload })
      });
      const res = await route.fetch(req);
      return { status: res.status, body: await res.json() };
    },
    async get(query = '') {
      const req = new Request(`http://localhost/api/organic-chem${query ? `?${query}` : ''}`, {
        method: 'GET'
      });
      return await route.fetch(req);
    }
  };
}

test('toggle defaults to OFF (zero prompt injection) and activates per-session when toggled ON', async (t) => {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ocr-test-'));
  t.after(() => fs.rmSync(storageDir, { recursive: true, force: true }));

  const host = createMockHost({ storageDir });
  assert.ok(host.getTool(), 'organic_chem_draw tool registered');
  assert.ok(host.getCommand(), '/chem command registered');
  assert.ok(host.getSkill(), 'organic-chem-review skill registered');

  // Session A starts OFF
  assert.deepEqual(host.evalPrompt('sess-a'), { section: '', context: '' });

  // Toggle Session A ON via chat UI API
  const onRes = await host.post('setSession', { sessionId: 'sess-a', enabled: true });
  assert.equal(onRes.status, 200);
  assert.equal(onRes.body.ok, true);
  assert.equal(onRes.body.value.enabled, true);

  // Session A now injects full visual prompt; Session B remains untouched (OFF)
  const promptA = host.evalPrompt('sess-a');
  assert.equal(promptA.section, ACTIVE_VISUAL_PROMPT);
  assert.match(promptA.context, /开启（ON）/);
  assert.deepEqual(host.evalPrompt('sess-b'), { section: '', context: '' });

  // State persists across plugin reload
  const hostReloaded = createMockHost({ storageDir });
  assert.equal(hostReloaded.evalPrompt('sess-a').section, ACTIVE_VISUAL_PROMPT);
  assert.equal(hostReloaded.evalPrompt('sess-b').section, '');

  // Toggle Session A back OFF via /chem command
  const cmd = hostReloaded.getCommand();
  const cmdOut = cmd.handler({ agent: { session: { id: 'sess-a' } }, rawInput: 'off' });
  assert.equal(cmdOut.kind, 'success');
  assert.equal(hostReloaded.evalPrompt('sess-a').section, '');
});

test('API rejects path traversal figure IDs and invalid session IDs', async (t) => {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ocr-sec-'));
  t.after(() => fs.rmSync(storageDir, { recursive: true, force: true }));

  const host = createMockHost({ storageDir });
  for (const badId of ['../state', '../../etc/passwd', 'a/b', 'short', '']) {
    const res = await host.post('figure', { id: badId });
    assert.equal(res.body.ok, false);
  }
  const badSess = await host.post('setSession', { sessionId: '', enabled: true });
  assert.equal(badSess.body.ok, false);
});

test('client.js registers conversation.input.left toggle and tool.call.toolview card cleanly', () => {
  const code = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  let loaded = null;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(mod) {
          loaded = mod;
        }
      }
    }
  };
  vm.runInNewContext(code, sandbox);
  assert.equal(loaded?.id, 'dsh-organic-chem-review');

  const registeredSlots = [];
  let registeredLocale = null;
  const plugin = loaded.factory((modName) => {
    if (modName === 'react') return { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {}, useCallback: (f) => f };
    if (modName === 'react-dom') return { createPortal: (el) => el };
    if (modName === '@deepseek-ai/dsh-client-ui-primitives') return {};
    throw new Error(`Unexpected import: ${modName}`);
  });

  plugin.apply({
    effect(fn) { fn(); },
    locale: {
      register(ns, dicts) { registeredLocale = { ns, dicts }; }
    },
    slots: {
      inject(_slotName, fn) { fn(); },
      register(spec, component) { registeredSlots.push({ spec, component }); }
    }
  });

  assert.equal(registeredLocale?.ns, 'organicChemReview');
  assert.ok(registeredSlots.some((s) => s.spec.name === 'conversation.input.left' && s.spec.id === 'organic-chem-review'));
  assert.ok(registeredSlots.some((s) => s.spec.name === 'tool.call.toolview' && s.spec.key === 'organic_chem_draw'));
});

test('organic_chem_draw renders built-in example, live RDKit structures, two-row synthesis, step equations, and dual-view mechanism', async (t) => {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ocr-draw-'));
  t.after(() => fs.rmSync(storageDir, { recursive: true, force: true }));

  const host = createMockHost({ storageDir });
  const tool = host.getTool();

  // 1. Built-in example (works even without RDKit)
  const exOut = await tool.execute({ mode: 'example', example: 'reformatsky', title: 'Reformatsky 反应机理' });
  assert.equal(exOut.status, 'ok');
  assert.equal(exOut.figures.length, 2);
  assert.ok(exOut.figures[0].width > 100 && exOut.figures[0].height > 100);

  // Verify figure retrieval via both POST dataUrl and GET binary PNG
  const figPost = await host.post('figure', { id: exOut.figures[0].id });
  assert.equal(figPost.body.ok, true);
  assert.match(figPost.body.value.dataUrl, /^data:image\/png;base64,/);

  const figGet = await host.get(`action=figure&id=${exOut.figures[0].id}`);
  assert.equal(figGet.status, 200);
  assert.equal(figGet.headers.get('Content-Type'), 'image/png');
  const pngBytes = Buffer.from(await figGet.arrayBuffer());
  assert.ok(pngBytes.length > 1000);

  const runtime = await probePythonRuntime({}, storageDir);
  if (!runtime.rdkit || !runtime.pillow) {
    t.diagnostic('RDKit not installed in test environment; skipping live RDKit sub-assertions');
    return;
  }

  // 2. Live 2D structures comparison
  const structOut = await tool.execute({
    mode: 'structures',
    title: 'Phenol vs Phenoxide',
    molecules: [
      { smiles: '[OH:1]c1ccccc1', label: 'Phenol', highlight_atom_maps: [1] },
      { smiles: '[O-:1]c1ccccc1', label: 'Phenoxide', highlight_atom_maps: [1] }
    ],
    columns: 2
  });
  assert.equal(structOut.status, 'ok');
  assert.equal(structOut.figures.length, 1);

  // 3. Live two-row synthesis route (Retrosynthesis + Forward)
  const twoRowOut = await tool.execute({
    mode: 'route',
    title: 'Propanoic acid from bromoethane',
    structures: ['CCBr', 'CCC#N', 'CCC(=O)O'],
    conditions: ['NaCN, EtOH', 'H₃O⁺, Δ'],
    retro: [2, 1, 0],
    hints: ['CO₂H -> CN', 'C-CN']
  });
  assert.equal(twoRowOut.status, 'ok');
  assert.ok(fs.existsSync(twoRowOut.htmlPath));

  // 4. Live per-step equations with byproducts
  const eqOut = await tool.execute({
    mode: 'route',
    title: 'Malonic ester decarboxylation',
    structures: ['CCOC(=O)CC(=O)OCC', 'O=C(O)CC(=O)O', 'CC(=O)O'],
    conditions: ['1. NaOH, H₂O\n2. H₃O⁺', 'Δ'],
    byproducts: [['CCO', 'CCO'], ['O=C=O']],
    per_row: 1
  });
  assert.equal(eqOut.status, 'ok');
  assert.equal(eqOut.figures.length, 1);

  // 5. Live validated MechanismSpec 2.1 dual-view rendering
  const sn2SpecPath = new URL('../skills/organic-chem-review/assets/mechanisms/sn2.json', import.meta.url);
  const sn2Spec = JSON.parse(fs.readFileSync(sn2SpecPath, 'utf8'));
  const mechOut = await tool.execute({
    mode: 'mechanism',
    title: 'SN2 Bimolecular Nucleophilic Substitution',
    spec: sn2Spec,
    steps: [['Concerted backside attack', 'HO⁻ 背面进攻亲电碳，同时 Br⁻ 携带成键电子对离去。', '', 1]]
  });
  assert.equal(mechOut.status, 'ok');
  assert.equal(mechOut.figures.length, 2);
  const meta = tool.output.presentationMeta({}, mechOut);
  assert.equal(meta.figures.length, 2);
});

test('supports DSH 0.1.x webServer exact route and connection.rpc fallback when connection.fetch is absent', async (t) => {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ocr-v01-'));
  t.after(() => fs.rmSync(storageDir, { recursive: true, force: true }));

  let exactRoute = null;
  let rpcChannel = null;
  const ctx = {
    tools: { register() { return () => {}; } },
    systemPrompt: { section() { return () => {}; }, context() { return () => {}; } },
    connection: {
      rpc: {
        handle(channel, handler, options) {
          rpcChannel = { channel, handler, options };
          return () => { rpcChannel = null; };
        }
      }
    },
    webServer: {
      register(route) {
        exactRoute = route;
        return () => { exactRoute = null; };
      }
    },
    effect(fn) { return fn(); },
    inject(deps, fn) { if (deps.every((d) => d in ctx)) fn(ctx); }
  };

  apply(ctx, { storageDir });
  assert.equal(exactRoute?.kind, 'exact');
  assert.equal(exactRoute?.path, '/api/organic-chem');
  assert.equal(rpcChannel?.channel, '/organic-chem');

  // Test RPC channel toggle
  const rpcOut = await rpcChannel.handler('setSession', { sessionId: 'sess-v01', enabled: true });
  assert.equal(rpcOut.ok, true);
  assert.equal(rpcOut.value.enabled, true);

  // Test Node HTTP exact route POST
  const bodyBuf = Buffer.from(JSON.stringify({ action: 'state', payload: { sessionId: 'sess-v01' } }));
  const req = Object.assign(
    (async function* () { yield bodyBuf; })(),
    {
      method: 'POST',
      url: '/api/organic-chem',
      headers: { host: '127.0.0.1:18891', origin: 'http://127.0.0.1:18891', 'content-type': 'application/json' }
    }
  );
  let statusCode = 0;
  let endedBody = Buffer.alloc(0);
  const res = {
    writeHead(code) { statusCode = code; },
    end(buf) { endedBody = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf || '')); }
  };
  await exactRoute.handler(req, res);
  assert.equal(statusCode, 200);
  const parsed = JSON.parse(endedBody.toString('utf8'));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.value.enabled, true);

  // Test cross-site defense on Node HTTP route
  const crossReq = Object.assign((async function* () {})(), {
    method: 'POST',
    url: '/api/organic-chem',
    headers: { host: '127.0.0.1:18891', 'sec-fetch-site': 'cross-site' }
  });
  let crossStatus = 0;
  await exactRoute.handler(crossReq, { writeHead(c) { crossStatus = c; }, end() {} });
  assert.equal(crossStatus, 403);
});
