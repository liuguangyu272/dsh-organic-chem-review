import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

export const name = 'dsh-organic-chem-review';
export const inject = ['tools', 'systemPrompt'];

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.join(PLUGIN_ROOT, 'skills', 'organic-chem-review');
const SCRIPTS_DIR = path.join(SKILL_DIR, 'scripts');
const SKILL_MD_PATH = path.join(SKILL_DIR, 'SKILL.md');

const FIGURE_ID_RE = /^[a-zA-Z0-9_-]{6,80}$/;
const SESSION_ID_MAX = 160;
const MAX_STORED_SESSIONS = 500;

const BUILTIN_EXAMPLES = [
  'reformatsky',
  'grignard',
  'sn2',
  'cyanohydrin',
  'saponification',
  'epoxide',
  'malonate',
  'acetoacetate',
  'rosenmund',
  'sandmeyer',
  'nitrile'
];

export const ACTIVE_VISUAL_PROMPT = [
  '# 有机化学配图讲解模式（已开启）',
  '',
  '当前会话已在聊天界面开启「有机配图」开关。请严格遵循以下教学与主动配图规范：',
  '',
  '1. **尽量每次都生成图片来解释问题（主动配图铁律）**：',
  '   - 除非用户明确要求“只用纯文字”或仅在确认学习进度，凡涉及有机分子结构、命名、酸碱与共振比较、构象与立体化学、反应产物预测、“为什么”追问、分步机理、有机合成路线、错题订正或出题自测，**本轮都必须先调用 `organic_chem_draw` 工具生成实际结构图、分步弯箭机理图或合成路线图，再紧接图面用中文展开因果解析**——绝不等用户主动说“画图”，也不要只用文字公式代替图形。',
  '',
  '2. **按问题类型选择 `organic_chem_draw` 的绘图模式**：',
  '   - `mode: "structures"`：画单个分子或并列对比结构（底物与产物、酸与共轭碱、共振/互变异构体、立体/构造异构体、自测题面底物）。传入 `molecules` 数组（含 `smiles`、简洁英文/化学式 `label`，以及可选的 `highlight_atom_maps`、`highlight_bonds` 高亮关键反应位点或新成键；注：RDKit 结构图底部 `label` 请使用英文或化学式以免缺字，详细中文解释写在正文中）。',
  '   - `mode: "mechanism"`：画经电子记账校验的**完整机理图 + 分步机理图**双视图（黑色骨架、红色电子流弯箭、青绿色进攻试剂、中文步骤说明）。传入 `MechanismSpec 2.1` 格式的 `spec` 与 `steps`（`[[步骤英文/短标题, 中文图注, 条件, 高亮反应物序号], ...]`）。',
  '     *边界处理*：校验器支持主族局域双电子转移与成对均裂；若涉及过渡金属氧化插入（如 Zn/Mg 插入、Pd 催化循环）或不支持的芳香离域重排，切勿伪造弯箭——若恰好匹配内置经典反应可调 `mode: "example"`，否则用 `mode: "structures"` 或 `mode: "route"` 画出可靠的底物、关键中间体与产物结构，再用文字补足电子流向。',
  '   - `mode: "route"`：画**有机合成路线**。',
  '     *双排逆合成+正向总览*：同时提供 `structures`、`conditions`、`retro`（从目标物倒推回原料的 0 基下标数组）与 `hints`（每步逆推断键提示），自动生成上排双线逆合成箭头 `⇒` + 下排正向条件的双排图。',
  '     *分步反应方程式*：提供 `structures`、`conditions` 及可选 `byproducts`（每步脱去的小分子副产物 SMILES 数组，如 `[["CCO"]]`、`[["O=C=O"]]`）并设 `per_row: 1`，自动生成逐行分步合成方程式。不要把出现不同中间体的皂化、酸化与受热脱羧硬压在同一根箭头上而漏掉关键 β-酮酸/二元酸结构。',
  '   - `mode: "example"`：11 个内置高精度校验示例（`reformatsky`, `grignard`, `sn2`, `cyanohydrin`, `saponification`, `epoxide`, `malonate`, `acetoacetate`, `rosenmund`, `sandmeyer`, `nitrile`），当用户未指定特殊底物、恰好询问上述经典反应时可直接调用。',
  '',
  '3. **本科有机化学讲解规范**：',
  '   - 默认中文讲解，自然穿插准确的英文专业术语并在首次出现时给出清晰中文解释（同一上下文已解释过的术语不再重复赘述）。',
  '   - 先用一句话点出核心切入点，随后紧贴图中的具体位置（如“左侧酮羰基碳”“双羰基之间的 α-H”）说明电子从哪来、到哪去、哪根键生成或断裂、什么因素拉动平衡。',
  '   - **结构克制、严禁重复**：核心原理一次讲透，严禁在后文换用“总结”“易错点”“记忆口诀”等分类把同一内容重讲一遍。',
  '   - **主动回忆与出题隔离**：出题或自测阶段，只调用 `mode: "structures"` 绘制题面已知结构，绝不在图片或标签中提前生成或泄露答案产物；等用户作答或明确要求解析后再绘制答案结构。'
].join('\n');

function resolveDefaultStorageDir(config) {
  if (typeof config.storageDir === 'string' && config.storageDir.trim()) {
    return path.resolve(config.storageDir.trim());
  }
  const dshHome = process.env.DSH_HOME
    ? path.resolve(process.env.DSH_HOME)
    : path.join(os.homedir(), '.dsh');
  return path.join(dshHome, 'storages', 'organic-chem-review');
}

function readPngDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return { width: 0, height: 0 };
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (buffer[i] !== sig[i]) return { width: 0, height: 0 };
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

function candidatePythonPaths(config, storageDir) {
  const list = [];
  const add = (p) => {
    if (typeof p === 'string' && p.trim() && !list.includes(p.trim())) {
      list.push(p.trim());
    }
  };
  add(config.pythonPath);
  add(process.env.ORGANIC_CHEM_PYTHON);

  const isWin = process.platform === 'win32';
  const venvRel = isWin ? path.join('Scripts', 'python.exe') : path.join('bin', 'python');

  add(path.join(storageDir, 'venv', venvRel));
  if (isWin && process.env.LOCALAPPDATA) {
    add(path.join(process.env.LOCALAPPDATA, 'OrganicChemReview', 'venv', venvRel));
  }
  if (!isWin) {
    add(path.join(os.homedir(), '.local', 'share', 'OrganicChemReview', 'venv', venvRel));
    add(path.join(os.homedir(), 'Library', 'Application Support', 'OrganicChemReview', 'venv', venvRel));
  }
  if (process.env.VIRTUAL_ENV) {
    add(path.join(process.env.VIRTUAL_ENV, venvRel));
  }
  if (process.env.CONDA_PREFIX) {
    add(isWin ? path.join(process.env.CONDA_PREFIX, 'python.exe') : path.join(process.env.CONDA_PREFIX, 'bin', 'python'));
  }

  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  add(path.join(dshHome, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', isWin ? 'python.exe' : 'bin/python3'));

  if (!isWin) add('python3');
  add('python');
  return list;
}

export async function probePythonRuntime(config = {}, storageDir = resolveDefaultStorageDir(config)) {
  const candidates = candidatePythonPaths(config, storageDir);
  const probeCode = [
    'import json, sys',
    'info = {"python": sys.executable, "version": sys.version.split()[0], "rdkit": False, "pillow": False, "resvg": False}',
    'for key, mod in [("rdkit", "rdkit"), ("pillow", "PIL"), ("resvg", "resvg_py")]:',
    '    try:',
    '        __import__(mod)',
    '        info[key] = True',
    '    except Exception:',
    '        pass',
    'print(json.dumps(info))'
  ].join('\n');

  let bestFallback = null;
  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) && !fs.existsSync(candidate)) continue;
    try {
      const { stdout } = await execFileAsync(candidate, ['-X', 'utf8', '-c', probeCode], {
        timeout: 8000,
        windowsHide: true
      });
      const parsed = JSON.parse(stdout.trim());
      if (parsed.rdkit && parsed.pillow) {
        return { available: true, tier: 'full', ...parsed };
      }
      if (!bestFallback || (parsed.pillow && !bestFallback.pillow)) {
        bestFallback = { available: true, tier: parsed.pillow ? 'pillow' : 'stdlib', ...parsed };
      }
    } catch {
      // Try next interpreter candidate
    }
  }
  return bestFallback ?? { available: false, tier: 'none', python: null, rdkit: false, pillow: false, resvg: false };
}

function loadStateSync(stateFile, fallbackDefault) {
  try {
    if (fs.existsSync(stateFile)) {
      const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      return {
        defaultEnabled: typeof raw.defaultEnabled === 'boolean' ? raw.defaultEnabled : fallbackDefault,
        sessions: typeof raw.sessions === 'object' && raw.sessions !== null && !Array.isArray(raw.sessions) ? raw.sessions : {}
      };
    }
  } catch {
    // Recover cleanly from malformed state
  }
  return { defaultEnabled: fallbackDefault, sessions: {} };
}

function saveStateSync(stateFile, state) {
  const dir = path.dirname(stateFile);
  fs.mkdirSync(dir, { recursive: true });
  const entries = Object.entries(state.sessions);
  if (entries.length > MAX_STORED_SESSIONS) {
    entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
    state.sessions = Object.fromEntries(entries.slice(0, MAX_STORED_SESSIONS));
  }
  const tmp = `${stateFile}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, stateFile);
}

function validateSessionId(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > SESSION_ID_MAX) {
    throw new Error('会话 ID 无效');
  }
  return sessionId.trim();
}

const TOOL_PARAMETERS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['mode'],
  properties: {
    mode: {
      type: 'string',
      enum: ['structures', 'mechanism', 'route', 'example', 'scheme'],
      description: 'Drawing mode: "structures" for 2D molecules/comparisons, "mechanism" for electron-pushing MechanismSpec 2.1 dual-view diagrams, "route" for two-row retrosynthesis/forward synthesis or step-by-step equations, "example" for built-in verified reaction figures, "scheme" for text-arrow fallback.'
    },
    title: {
      type: 'string',
      description: 'Short figure title shown in the chat figure card.'
    },
    molecules: {
      type: 'array',
      description: 'For mode="structures": 1-12 molecules to render side-by-side. Keep label in concise English/formula so RDKit built-in font renders every character cleanly.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['smiles'],
        properties: {
          smiles: { type: 'string', description: 'SMILES string (may include positive atom maps like [CH2:1] for highlighting).' },
          label: { type: 'string', description: 'Concise ASCII/English legend under the molecule (<= 60 chars).' },
          highlight_atom_maps: { type: 'array', items: { type: 'integer' }, description: 'Positive atom-map numbers to highlight.' },
          highlight_bonds: {
            type: 'array',
            items: { type: 'array', items: { type: 'integer' } },
            description: 'Pairs of positive atom-map numbers [a, b] whose bond should be highlighted.'
          }
        }
      }
    },
    columns: {
      type: 'integer',
      description: 'For mode="structures": number of columns (1 to 4, default 3).'
    },
    spec: {
      description: 'For mode="mechanism": explicit MechanismSpec 2.1 JSON object with mapped atoms, arrows, lone_pairs, and graph_edits.'
    },
    steps: {
      type: 'array',
      description: 'For mode="mechanism": one entry per panel as [stepTitle, chineseNote, shortCondition, highlightMoleculeIndex1BasedOr0].',
      items: {
        type: 'array',
        items: {
          oneOf: [{ type: 'string' }, { type: 'integer' }]
        }
      }
    },
    join: {
      type: 'boolean',
      description: 'For mode="mechanism": whether adjacent steps share common intermediates in the full horizontal view (default true).'
    },
    structures: {
      type: 'array',
      items: { type: 'string' },
      description: 'For mode="route": ordered forward synthesis SMILES from starting material to final target.'
    },
    conditions: {
      type: 'array',
      items: { type: 'string' },
      description: 'For mode="route": reagent/condition string for each forward arrow (1-2 lines separated by \\n).'
    },
    retro: {
      type: 'array',
      items: { type: 'integer' },
      description: 'For mode="route" (two-row overview): 0-based indices into structures running backward from target (last index) to starting material (0).'
    },
    hints: {
      type: 'array',
      items: { type: 'string' },
      description: 'For mode="route" (two-row overview): short single-line disconnection hint for each retrosynthetic arrow.'
    },
    byproducts: {
      type: 'array',
      items: { type: 'array', items: { type: 'string' } },
      description: 'For mode="route" (step-by-step equations): array of leaving byproduct SMILES per step (e.g. [["CCO"], ["O=C=O"]]).'
    },
    per_row: {
      type: 'integer',
      enum: [1, 2],
      description: 'For mode="route" without retro: steps per row (use 1 for stacked per-step equations).'
    },
    example: {
      type: 'string',
      enum: BUILTIN_EXAMPLES,
      description: 'For mode="example": built-in verified reaction name.'
    },
    scheme: {
      type: 'array',
      items: { type: 'array', items: { type: 'string' } },
      description: 'For mode="scheme": array of [leftFormula, condition, rightFormula] ASCII triples.'
    }
  }
};

const TOOL_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'mode', 'title', 'tier', 'figures'],
  properties: {
    status: { type: 'string' },
    mode: { type: 'string' },
    title: { type: 'string' },
    tier: { type: 'string' },
    htmlPath: { type: 'string' },
    notice: { type: 'string' },
    figures: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'width', 'height', 'filePath'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          width: { type: 'integer' },
          height: { type: 'integer' },
          filePath: { type: 'string' }
        }
      }
    }
  }
};

export function apply(ctx, config = {}) {
  const storageDir = resolveDefaultStorageDir(config);
  const figuresDir = path.join(storageDir, 'figures');
  const workRootDir = path.join(storageDir, 'work');
  const stateFile = path.join(storageDir, 'state.json');
  const initialDefault = config.defaultEnabled === true;

  fs.mkdirSync(figuresDir, { recursive: true });
  fs.mkdirSync(workRootDir, { recursive: true });

  const state = loadStateSync(stateFile, initialDefault);
  let runtimeCache = null;

  async function getRuntime(forceRefresh = false) {
    if (!runtimeCache || forceRefresh) {
      runtimeCache = await probePythonRuntime(config, storageDir);
    }
    return runtimeCache;
  }

  function isSessionEnabled(sessionId) {
    if (typeof sessionId === 'string' && Object.hasOwn(state.sessions, sessionId)) {
      return Boolean(state.sessions[sessionId]?.enabled);
    }
    return Boolean(state.defaultEnabled);
  }

  function setSessionEnabled(sessionId, enabled) {
    const id = validateSessionId(sessionId);
    const next = Boolean(enabled);
    state.sessions[id] = { enabled: next, updatedAt: Date.now() };
    saveStateSync(stateFile, state);
    ctx.emit?.('system-prompt/change');
    return next;
  }

  function setDefaultEnabled(enabled) {
    state.defaultEnabled = Boolean(enabled);
    saveStateSync(stateFile, state);
    ctx.emit?.('system-prompt/change');
    return state.defaultEnabled;
  }

  async function registerFigureFile(srcPngPath, label) {
    const bytes = await fsp.readFile(srcPngPath);
    const dims = readPngDimensions(bytes);
    if (dims.width <= 0 || dims.height <= 0) {
      throw new Error(`生成的图片无效或为空: ${path.basename(srcPngPath)}`);
    }
    const id = `fig_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
    const destPng = path.join(figuresDir, `${id}.png`);
    const destMeta = path.join(figuresDir, `${id}.json`);
    await fsp.writeFile(destPng, bytes);
    const meta = {
      id,
      label,
      width: dims.width,
      height: dims.height,
      mimeType: 'image/png',
      filePath: destPng,
      createdAt: Date.now()
    };
    await fsp.writeFile(destMeta, JSON.stringify(meta, null, 2) + '\n', 'utf8');
    return meta;
  }

  async function readFigureRecord(id) {
    if (typeof id !== 'string' || !FIGURE_ID_RE.test(id)) {
      throw new Error('图片 ID 格式无效');
    }
    const pngPath = path.join(figuresDir, `${id}.png`);
    const metaPath = path.join(figuresDir, `${id}.json`);
    if (!fs.existsSync(pngPath)) {
      throw new Error('图片不存在或已被清理');
    }
    const bytes = await fsp.readFile(pngPath);
    let meta = { id, label: '化学图示', ...readPngDimensions(bytes), mimeType: 'image/png', filePath: pngPath };
    if (fs.existsSync(metaPath)) {
      try {
        meta = { ...meta, ...JSON.parse(await fsp.readFile(metaPath, 'utf8')) };
      } catch {
        // Keep header-derived fallback metadata
      }
    }
    return { meta, bytes };
  }

  async function runPythonScript(pythonExe, scriptName, scriptArgs, cwd) {
    const scriptPath = path.join(SCRIPTS_DIR, scriptName);
    try {
      const { stdout, stderr } = await execFileAsync(
        pythonExe,
        ['-X', 'utf8', scriptPath, ...scriptArgs],
        { cwd, timeout: 60000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
      );
      return { stdout: stdout.trim(), stderr: stderr.trim() };
    } catch (err) {
      const detail = [err.stdout, err.stderr, err.message].filter(Boolean).join('\n').trim();
      throw new Error(detail || `执行绘图脚本 ${scriptName} 失败`);
    }
  }

  async function executeDraw(rawArgs) {
    const args = typeof rawArgs === 'object' && rawArgs !== null ? rawArgs : {};
    const mode = args.mode;
    const runtime = await getRuntime();
    const jobDir = await fsp.mkdtemp(path.join(workRootDir, 'job-'));

    try {
      if (mode === 'example') {
        const ex = args.example;
        if (!BUILTIN_EXAMPLES.includes(ex)) {
          throw new Error(`未知内置示例 "${String(ex)}"，可选值：${BUILTIN_EXAMPLES.join(', ')}`);
        }
        const figAssetsDir = path.join(SKILL_DIR, 'assets', 'figures');
        const indexMap = JSON.parse(await fsp.readFile(path.join(figAssetsDir, 'index.json'), 'utf8'));
        const mainPng = path.join(figAssetsDir, `${ex}.png`);
        const stepsPng = path.join(figAssetsDir, `${ex}-steps.png`);
        const figures = [];
        if (fs.existsSync(stepsPng)) {
          const mSteps = await registerFigureFile(stepsPng, '分步机理');
          const mFull = await registerFigureFile(mainPng, '总反应 / 总图');
          figures.push(mSteps, mFull);
        } else if (fs.existsSync(mainPng)) {
          figures.push(await registerFigureFile(mainPng, indexMap[ex] || ex));
        } else {
          throw new Error(`内置示例图片缺失: ${ex}`);
        }
        return {
          status: 'ok',
          mode,
          title: args.title?.trim() || indexMap[ex] || ex,
          tier: runtime.tier,
          figures: figures.map(({ id, label, width, height, filePath }) => ({ id, label, width, height, filePath }))
        };
      }

      if (mode === 'scheme') {
        if (!runtime.available || !runtime.pillow) {
          throw new Error('当前环境缺少 Pillow，无法绘制简图；请运行 python scripts/setup_python.py 安装绘图依赖。');
        }
        if (!Array.isArray(args.scheme) || args.scheme.length === 0) {
          throw new Error('mode="scheme" 需要提供非空的 scheme 二维数组');
        }
        const schemeFile = path.join(jobDir, 'scheme.json');
        const outPrefix = path.join(jobDir, 'scheme-out');
        await fsp.writeFile(schemeFile, JSON.stringify(args.scheme), 'utf8');
        const { stdout } = await runPythonScript(runtime.python, 'inline_figure.py', ['--scheme', schemeFile, '--output', outPrefix], jobDir);
        const report = JSON.parse(stdout);
        const pngPath = report.files?.[0];
        if (!pngPath || !fs.existsSync(pngPath)) throw new Error('未能生成反应简图 PNG');
        const saved = await registerFigureFile(pngPath, args.title?.trim() || '反应过程简图');
        return {
          status: 'ok',
          mode,
          title: args.title?.trim() || '反应过程示意简图',
          tier: runtime.tier,
          notice: '缩写式示意简图（非 RDKit 电子记账校验图）',
          figures: [{ id: saved.id, label: saved.label, width: saved.width, height: saved.height, filePath: saved.filePath }]
        };
      }

      if (!runtime.available || !runtime.rdkit || !runtime.pillow) {
        throw new Error(
          `当前未检测到可用的 RDKit + Pillow Python 环境（检测状态: tier=${runtime.tier}）。` +
          `请在插件目录运行 \`python "${path.join(PLUGIN_ROOT, 'scripts', 'setup_python.py')}"\` 一键配置独立绘图虚拟环境，或暂用 mode="example" 调用内置校验图。`
        );
      }

      if (mode === 'structures') {
        if (!Array.isArray(args.molecules) || args.molecules.length === 0) {
          throw new Error('mode="structures" 需要提供非空的 molecules 数组');
        }
        const inputPath = path.join(jobDir, 'molecules.json');
        const outPrefix = path.join(jobDir, 'structures');
        const cols = Math.min(4, Math.max(1, Number.isInteger(args.columns) ? args.columns : Math.min(3, args.molecules.length)));
        await fsp.writeFile(inputPath, JSON.stringify(args.molecules, null, 2), 'utf8');
        const { stdout } = await runPythonScript(
          runtime.python,
          'render_structures.py',
          ['--input', inputPath, '--columns', String(cols), '--output', outPrefix],
          jobDir
        );
        const report = JSON.parse(stdout);
        const saved = await registerFigureFile(report.png, args.title?.trim() || '分子结构图');
        return {
          status: 'ok',
          mode,
          title: args.title?.trim() || '化学结构式',
          tier: runtime.tier,
          figures: [{ id: saved.id, label: saved.label, width: saved.width, height: saved.height, filePath: saved.filePath }]
        };
      }

      if (mode === 'mechanism') {
        if (typeof args.spec !== 'object' || args.spec === null || Array.isArray(args.spec)) {
          throw new Error('mode="mechanism" 需要提供 MechanismSpec 2.1 对象格式的 spec');
        }
        const panelsList = Array.isArray(args.spec.panels) ? args.spec.panels : [];
        if (panelsList.length === 0) {
          throw new Error('spec.panels 不能为空');
        }
        const steps = Array.isArray(args.steps) && args.steps.length === panelsList.length
          ? args.steps
          : panelsList.map((p, idx) => [p.title || `Step ${idx + 1}`, p.title || `第 ${idx + 1} 步`, '', 0]);

        const specFile = path.join(jobDir, 'spec.json');
        const bookInput = path.join(jobDir, 'book.json');
        const htmlOut = path.join(figuresDir, `study_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}.html`);
        const diagramTitle = args.title?.trim() || args.spec.title || 'Reaction Mechanism';

        await fsp.writeFile(specFile, JSON.stringify(args.spec, null, 2), 'utf8');
        const lesson = [{
          kind: '机理',
          name: diagramTitle.slice(0, 24),
          title: diagramTitle,
          q: diagramTitle,
          intro: diagramTitle,
          body: steps.map((s) => String(s[1] || s[0] || '')),
          spec: 'spec.json',
          steps,
          join: args.join !== false
        }];
        await fsp.writeFile(bookInput, JSON.stringify(lesson, null, 2), 'utf8');

        const { stdout } = await runPythonScript(
          runtime.python,
          'reaction_book.py',
          ['--input', bookInput, '--output', htmlOut],
          jobDir
        );
        const report = JSON.parse(stdout);
        const okPreviews = (report.previews || []).filter((p) => p.status === 'ok' && p.png && fs.existsSync(p.png));
        if (okPreviews.length === 0) {
          throw new Error(`机理 PNG 转换失败: ${JSON.stringify(report.previews)}`);
        }
        const figures = [];
        // Prefer showing step-by-step view first, then full horizontal view
        const stepsPreview = okPreviews.find((p) => p.png.endsWith('-steps.png'));
        const fullPreview = okPreviews.find((p) => p.png.endsWith('-full.png'));
        if (stepsPreview) {
          figures.push(await registerFigureFile(stepsPreview.png, '分步机理'));
          await fsp.unlink(stepsPreview.png).catch(() => {});
        }
        if (fullPreview && fullPreview !== stepsPreview) {
          figures.push(await registerFigureFile(fullPreview.png, '完整总图'));
          await fsp.unlink(fullPreview.png).catch(() => {});
        }
        for (const extra of okPreviews) {
          if (extra !== stepsPreview && extra !== fullPreview) {
            figures.push(await registerFigureFile(extra.png, '机理图示'));
            await fsp.unlink(extra.png).catch(() => {});
          }
        }
        for (const p of report.previews || []) {
          if (p.svg) await fsp.unlink(p.svg).catch(() => {});
        }
        return {
          status: 'ok',
          mode,
          title: diagramTitle,
          tier: runtime.tier,
          htmlPath: htmlOut,
          figures: figures.map(({ id, label, width, height, filePath }) => ({ id, label, width, height, filePath }))
        };
      }

      if (mode === 'route') {
        if (!Array.isArray(args.structures) || args.structures.length < 2 || !Array.isArray(args.conditions) || args.conditions.length !== args.structures.length - 1) {
          throw new Error('mode="route" 需要 structures (至少 2 个 SMILES) 且 conditions 长度等于 structures.length - 1');
        }
        const diagramTitle = args.title?.trim() || 'Synthesis Route';
        const hasRetro = Array.isArray(args.retro) && args.retro.length >= 2 && Array.isArray(args.hints) && args.hints.length === args.retro.length - 1;

        if (hasRetro) {
          const bookInput = path.join(jobDir, 'route-book.json');
          const htmlOut = path.join(figuresDir, `route_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}.html`);
          const lesson = [{
            kind: '合成',
            name: diagramTitle.slice(0, 24),
            title: diagramTitle,
            q: diagramTitle,
            intro: diagramTitle,
            body: args.conditions.map((c, i) => `Step ${i + 1}: ${c.replace(/\n/g, ' / ')}`),
            route: {
              structures: args.structures,
              conditions: args.conditions,
              retro: args.retro,
              hints: args.hints
            }
          }];
          await fsp.writeFile(bookInput, JSON.stringify(lesson, null, 2), 'utf8');
          const { stdout } = await runPythonScript(
            runtime.python,
            'reaction_book.py',
            ['--input', bookInput, '--output', htmlOut],
            jobDir
          );
          const report = JSON.parse(stdout);
          const okPreview = (report.previews || []).find((p) => p.status === 'ok' && p.png && fs.existsSync(p.png));
          if (!okPreview) throw new Error('双排合成路线 PNG 渲染失败');
          const saved = await registerFigureFile(okPreview.png, '逆合成与正向路线');
          await fsp.unlink(okPreview.png).catch(() => {});
          for (const p of report.previews || []) {
            if (p.svg) await fsp.unlink(p.svg).catch(() => {});
          }
          return {
            status: 'ok',
            mode,
            title: diagramTitle,
            tier: runtime.tier,
            htmlPath: htmlOut,
            figures: [{ id: saved.id, label: saved.label, width: saved.width, height: saved.height, filePath: saved.filePath }]
          };
        }

        const routeInput = path.join(jobDir, 'route.json');
        const routePng = path.join(jobDir, 'route.png');
        const perRow = args.per_row === 1 ? 1 : 2;
        const routePayload = {
          structures: args.structures,
          conditions: args.conditions,
          ...(Array.isArray(args.byproducts) ? { byproducts: args.byproducts } : {})
        };
        await fsp.writeFile(routeInput, JSON.stringify(routePayload, null, 2), 'utf8');
        await runPythonScript(
          runtime.python,
          'render_route.py',
          ['--input', routeInput, '--per-row', String(perRow), '--output', routePng],
          jobDir
        );
        const saved = await registerFigureFile(routePng, perRow === 1 ? '分步合成反应方程式' : '正向合成路线');
        return {
          status: 'ok',
          mode,
          title: diagramTitle,
          tier: runtime.tier,
          figures: [{ id: saved.id, label: saved.label, width: saved.width, height: saved.height, filePath: saved.filePath }]
        };
      }

      throw new Error(`不支持的绘图 mode: ${String(mode)}`);
    } finally {
      await fsp.rm(jobDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // 1. Register native organic_chem_draw tool
  ctx.tools.register({
    name: 'organic_chem_draw',
    description: 'Render verified 2D organic chemistry molecular structures, electron-pushing reaction mechanisms (dual-view full + step-by-step), and retrosynthesis/forward synthesis routes inline in the chat.',
    parameters: TOOL_PARAMETERS_SCHEMA,
    output: {
      schema: TOOL_OUTPUT_SCHEMA,
      render(_args, value) {
        const summary = value.figures
          .map((f, idx) => `Figure ${idx + 1} [${f.label}]: ${f.width}x${f.height}px (${f.filePath})`)
          .join('\n');
        return [{
          type: 'text',
          text: `Rendered ${value.figures.length} chemical figure(s) inline in chat for "${value.title}".\n${summary}\nNow explain the chemistry directly below the rendered figure without repeating raw file paths.`
        }];
      },
      presentationMeta(_args, value) {
        return {
          title: value.title,
          mode: value.mode,
          tier: value.tier,
          ...(value.htmlPath ? { htmlPath: value.htmlPath } : {}),
          ...(value.notice ? { notice: value.notice } : {}),
          figures: value.figures
        };
      }
    },
    isConcurrencySafe() {
      return true;
    },
    async execute(args) {
      return await executeDraw(args);
    }
  });

  // 2. Dynamic System Prompt & Runtime Context (ONLY active when session toggle is ON)
  ctx.systemPrompt.section({
    name: 'organic-chem-review:policy',
    order: 65,
    text: (promptCtx) => {
      const sid = promptCtx?.agent?.session?.id;
      if (!sid || !isSessionEnabled(sid)) return '';
      return ACTIVE_VISUAL_PROMPT;
    }
  });

  ctx.systemPrompt.context({
    name: 'organic-chem-review:toggle',
    order: 65,
    text: (promptCtx) => {
      const sid = promptCtx?.agent?.session?.id;
      if (!sid || !isSessionEnabled(sid)) return '';
      return '聊天界面状态：【有机配图】开关当前为 开启（ON）。回答有机化学问题时请优先调用 `organic_chem_draw` 生成结构图、分步弯箭机理图或合成路线图，再紧贴图形进行中文解析。';
    }
  });

  // 3. Register full bundled skill into ctx.skills when present
  ctx.inject?.(['skills'], (skillCtx) => {
    if (!fs.existsSync(SKILL_MD_PATH)) return;
    const rawMd = fs.readFileSync(SKILL_MD_PATH, 'utf8');
    const body = rawMd.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    skillCtx.skills.register({
      name: 'organic-chem-review',
      description: '中文有机化学复习、键线式结构绘图、分步电子流机理、双排合成路线与按课件顺序互动练习。',
      whenToUse: '当用户询问有机化学结构、命名、酸碱比较、立体化学、反应机理、合成设计、课件复习或错题订正时使用。',
      source: 'plugin:dsh-organic-chem-review',
      resourceBase: { kind: 'directory', path: SKILL_DIR },
      content: body
    });
  });

  // 4. Register /chem slash command for quick keyboard/headless toggling
  ctx.inject?.(['commands'], (cmdCtx) => {
    cmdCtx.commands.register({
      name: 'chem',
      description: '开启或关闭当前会话的有机化学自动配图讲解模式（/chem [on|off|default on|default off|status]）',
      input: {
        hint: '[on|off|default on|default off|status]',
        images: false
      },
      handler: ({ agent, rawInput }) => {
        const sid = agent?.session?.id;
        if (!sid) return { kind: 'error', text: '当前无活动会话。' };
        const arg = (rawInput || '').trim().toLowerCase();
        if (arg === 'status') {
          const cur = isSessionEnabled(sid);
          return {
            kind: 'success',
            text: `有机配图当前状态：${cur ? '已开启（ON）' : '已关闭（OFF）'}（新会话默认：${state.defaultEnabled ? '开启' : '关闭'}）。`
          };
        }
        if (arg === 'default on' || arg === 'default off') {
          const nextDef = arg === 'default on';
          setDefaultEnabled(nextDef);
          setSessionEnabled(sid, nextDef);
          return {
            kind: 'success',
            text: `已将新会话默认与当前会话设为：有机配图 ${nextDef ? '开启（ON）' : '关闭（OFF）'}。`
          };
        }
        const current = isSessionEnabled(sid);
        const next = arg === 'on' ? true : arg === 'off' ? false : !current;
        setSessionEnabled(sid, next);
        return {
          kind: 'success',
          text: next
            ? '已开启【有机配图】：后续有机化学问答将尽量每次生成结构、机理或合成图辅助讲解（输入 /chem off 或点击输入框下方按钮可关闭）。'
            : '已关闭【有机配图】：恢复常规纯文本对话模式。'
        };
      }
    });
  });

  // 5. Register Web/Desktop API endpoint (/api/organic-chem) across DSH 0.1.x & 0.2.x
  async function dispatchApiAction(action, payload = {}) {
    if (action === 'state') {
      const sid = typeof payload.sessionId === 'string' && payload.sessionId ? payload.sessionId : '';
      const runtime = payload.checkRuntime
        ? await getRuntime(Boolean(payload.refreshRuntime))
        : (runtimeCache ?? { tier: 'unchecked' });
      return {
        enabled: sid ? isSessionEnabled(sid) : state.defaultEnabled,
        defaultEnabled: state.defaultEnabled,
        runtime
      };
    }

    if (action === 'setSession') {
      const enabled = setSessionEnabled(payload.sessionId, payload.enabled);
      if (payload.updateDefault === true) {
        setDefaultEnabled(enabled);
      }
      return { enabled, defaultEnabled: state.defaultEnabled };
    }

    if (action === 'setDefault') {
      const defaultEnabled = setDefaultEnabled(payload.defaultEnabled);
      return { defaultEnabled };
    }

    if (action === 'figure') {
      const { meta, bytes } = await readFigureRecord(payload.id);
      return {
        id: meta.id,
        label: meta.label,
        width: meta.width,
        height: meta.height,
        mimeType: meta.mimeType || 'image/png',
        dataUrl: `data:${meta.mimeType || 'image/png'};base64,${bytes.toString('base64')}`
      };
    }

    throw new Error(`未知操作: ${String(action)}`);
  }

  async function handleHttpFetch(request) {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (request.method === 'GET') {
        const action = url.searchParams.get('action') || 'state';
        if (action === 'figure') {
          const id = url.searchParams.get('id') || '';
          const { meta, bytes } = await readFigureRecord(id);
          return new Response(bytes, {
            status: 200,
            headers: {
              'Content-Type': meta.mimeType || 'image/png',
              'Cache-Control': 'private, max-age=86400'
            }
          });
        }
        const sessionId = url.searchParams.get('sessionId') || '';
        const runtime = await getRuntime();
        return Response.json(
          {
            ok: true,
            value: {
              enabled: sessionId ? isSessionEnabled(sessionId) : state.defaultEnabled,
              defaultEnabled: state.defaultEnabled,
              runtime: {
                tier: runtime.tier,
                rdkit: Boolean(runtime.rdkit),
                pillow: Boolean(runtime.pillow),
                resvg: Boolean(runtime.resvg)
              }
            }
          },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (request.method !== 'POST') {
        return Response.json(
          { ok: false, error: `不支持的 HTTP 方法: ${request.method}` },
          { status: 405, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const raw = await request.text();
      if (raw.length > 256 * 1024) throw new Error('请求体过大');
      const { action, payload = {} } = JSON.parse(raw || '{}');
      const value = await dispatchApiAction(action, typeof payload === 'object' && payload !== null ? payload : {});
      const cacheControl = action === 'figure' ? 'private, max-age=86400' : 'no-store';
      return Response.json(
        { ok: true, value },
        { headers: { 'Cache-Control': cacheControl } }
      );
    } catch (err) {
      return Response.json(
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  function isSameOriginNodeRequest(req) {
    const host = req.headers?.host;
    if (typeof host !== 'string' || !host) return false;
    let hostUrl;
    try {
      hostUrl = new URL(`http://${host}`);
    } catch {
      return false;
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return false;
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin) {
      try {
        if (new URL(origin).host !== hostUrl.host) return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  async function handleNodeHttp(req, res) {
    if (!isSameOriginNodeRequest(req)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('forbidden');
      return;
    }
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
      return;
    }
    const maxBytes = 512 * 1024;
    const chunks = [];
    let received = 0;
    if (method === 'POST') {
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        received += buf.byteLength;
        if (received > maxBytes) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: '请求体过大' }));
          return;
        }
        chunks.push(buf);
      }
    }
    const headers = Object.fromEntries(
      Object.entries(req.headers || {}).filter(([, v]) => typeof v === 'string')
    );
    const request = new Request(
      new URL(req.url || '/api/organic-chem', `http://${req.headers.host || '127.0.0.1'}`),
      {
        method,
        headers,
        ...(chunks.length > 0 ? { body: Buffer.concat(chunks) } : {})
      }
    );
    const response = await handleHttpFetch(request);
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    const bodyBuf = Buffer.from(await response.arrayBuffer());
    res.end(bodyBuf);
  }

  const registerConnection = (connCtx) => {
    if (typeof connCtx.connection?.fetch?.register === 'function') {
      connCtx.connection.fetch.register({
        path: '/api/organic-chem',
        methods: ['GET', 'POST'],
        requestBody: 'buffered',
        fetch: handleHttpFetch
      });
      return;
    }

    connCtx.inject?.(['webServer'], (wsCtx) => {
      const registerExactRoute = () =>
        wsCtx.webServer.register({
          kind: 'exact',
          path: '/api/organic-chem',
          handler: handleNodeHttp
        });
      if (typeof wsCtx.effect === 'function') {
        wsCtx.effect(registerExactRoute, 'dsh-organic-chem-review: /api/organic-chem');
      } else {
        registerExactRoute();
      }

      if (typeof wsCtx.connection?.rpc?.handle === 'function') {
        wsCtx.connection.rpc.handle(
          '/organic-chem',
          async (endpoint, payload) => {
            try {
              const safePayload = typeof payload === 'object' && payload !== null ? payload : {};
              return { ok: true, value: await dispatchApiAction(endpoint, safePayload) };
            } catch (err) {
              return {
                ok: false,
                error: {
                  code: 'bad-request',
                  message: err instanceof Error ? err.message : String(err),
                  details: { issues: [] }
                }
              };
            }
          },
          { authority: 'trusted' }
        );
      }
    });
  };

  ctx.inject(['connection'], registerConnection);
}

export default { name, inject, apply };
