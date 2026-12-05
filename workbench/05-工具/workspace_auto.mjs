// workspace_auto.mjs —— 按「会话所在工作区」自动套用 15 个功能开关
//
// 语义：
//   · 会话工作区在 $env:STUDY_WORKBENCH_ROOT之下 → 学习工作区：15 项自动启用（尊重全局关掉的项），人设主动使用；
//   · 其他工作区 → 默认 15 项全关，只当普通助教，不读工作台文件、不引用导图/驾驶舱/题库；
//   · 用户在本会话里显式说「本会话关掉/打开 X」→ 记为 manual 覆盖，跨自动检测保留。
//
// 用法（在会话工作区里执行，脚本自己取当前目录）：
//   node workspace_auto.mjs            自动检测并写入本会话覆盖，打印结果
//   node workspace_auto.mjs show       只查看，不写
//   node workspace_auto.mjs set <id> on|off   本会话显式开/关某一项（记入 manual）
//   node workspace_auto.mjs reset      清掉本会话的 manual 覆盖（回到自动判定）
//   node workspace_auto.mjs --cwd <path>      手动指定工作区（默认 process.cwd()）
//
// 会话标识来自 DSH 注入的 $env:DSH_SESSION_ID；拿不到时只打印判定结果、不落盘。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SESSION_DIR = path.join(HERE, '会话开关')
const STATE_FILE = path.join(HERE, '插件开关.yaml')
const DSH_HOME = process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')
function configuredRoot() {
  const fromEnv = String(process.env.STUDY_WORKBENCH_ROOT || process.env.CONTROL_WORKBENCH_ROOT || '').trim()
  if (fromEnv) return path.resolve(fromEnv)
  for (const name of ['study-workbench-root.txt', 'control-workbench-root.txt']) {
    try {
      const fromFile = fs.readFileSync(path.join(DSH_HOME, name), 'utf8').trim()
      if (fromFile) return path.resolve(fromFile)
    } catch { /* 继续找下一个 */ }
  }
  return path.dirname(HERE)
}
const WORKBENCH_ROOT = configuredRoot()
const PATCH = path.join(WORKBENCH_ROOT, '..', 'plugin', 'dsh-control-workbench', 'cordis.patch.yml')
const STUDY_ROOTS = [WORKBENCH_ROOT].filter(Boolean)

const FEATURES = {
  coach: { label: '学习流程教练', type: 'skill' },
  theory: { label: '概念讲解与解题批改', type: 'skill' },
  tutor: { label: '追问讲解与诊断补强', type: 'skill' },
  simlab: { label: '仿真实验', type: 'skill' },
  model: { label: '三维建模', type: 'skill' },
  pack: { label: '专业包构建', type: 'skill' },
  kaoyan: { label: '考试规划与择校', type: 'skill' },
  research: { label: '科研入门', type: 'skill' },
  web: { label: '联网检索', type: 'behavior' },
  schedule: { label: '定时提醒', type: 'behavior' },
  ask: { label: '主动提问与追问', type: 'behavior' },
  todo: { label: '任务清单', type: 'behavior' },
  cockpit: { label: '驾驶舱与诊断脚本', type: 'behavior' },
  quiz: { label: '抽测自测', type: 'behavior' },
  mindmap: { label: '思维导图', type: 'behavior' },
}
const IDS = Object.keys(FEATURES)

function fail(msg) {
  console.error('✗ ' + msg)
  process.exit(1)
}

function normPath(p) {
  return String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
}

/** 系统/临时/DSH 自身目录不算“用户工作区”，判为 unknown，按全局处理。 */
function looksNonWorkspace(cwd) {
  const home = (process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')).toLowerCase()
  const c = normPath(cwd)
  const prefixes = [
    'c:\\windows', 'c:\\program files', 'c:\\program files (x86)', 'c:\\programdata',
    normPath(home), normPath(path.join(process.env.USERPROFILE || '', 'AppData')),
  ].filter(Boolean)
  if (prefixes.some((p) => c === p || c.startsWith(p + '\\'))) return true
  return /\\temp(\\|$)/.test(c) || /\\tmp(\\|$)/.test(c)
}

/** 当前工作区是否属于学习工作区（$env:CONTROL_WORKBENCH_ROOT）。 */
function classify(cwd) {
  const c = normPath(cwd)
  if (!c) return 'unknown'
  for (const root of STUDY_ROOTS) {
    const r = normPath(root)
    if (c === r || c.startsWith(r + '\\')) return 'study'
  }
  if (looksNonWorkspace(cwd)) return 'unknown'
  return 'other'
}

/** 全局开关：优先状态文件，其次插件声明，最后默认全开。 */
function readGlobal() {
  const state = { master: 'on' }
  for (const id of IDS) state[id] = true
  if (fs.existsSync(STATE_FILE)) {
    const t = fs.readFileSync(STATE_FILE, 'utf8')
    const m = t.match(/^master:\s*(on|off)\s*$/m)
    if (m) state.master = m[1]
    for (const id of IDS) {
      const mm = t.match(new RegExp(`^  ${id}:\\s*\\n(?:.*\\n)*?    on:\\s*(true|false)\\s*$`, 'm'))
      if (mm) state[id] = mm[1] === 'true'
    }
    return state
  }
  if (fs.existsSync(PATCH)) {
    const t = fs.readFileSync(PATCH, 'utf8')
    state.master = /^\s*disabled:\s*true\s*$/m.test(t) ? 'off' : 'on'
    for (const id of IDS) {
      const m = t.match(new RegExp(`^\\s*${id}:\\s+(true|false)\\s*$`, 'm'))
      if (m) state[id] = m[1] === 'true'
    }
  }
  return state
}

function sessionFile(id) {
  return path.join(SESSION_DIR, `${id}.yaml`)
}

/** 读已有会话文件里的 manual 覆盖（跨自动检测保留）。 */
function readManual(id) {
  const f = sessionFile(id)
  const manual = {}
  if (!fs.existsSync(f)) return manual
  const t = fs.readFileSync(f, 'utf8')
  const seg = t.split(/^manual:\s*$/m)[1]
  if (!seg) return manual
  for (const line of seg.split(/\r?\n/)) {
    const m = line.match(/^\s+(\w+):\s*(on|off)\s*$/i)
    if (!m) continue
    if (m[1] === 'master') manual.master = m[2].toLowerCase()
    else if (IDS.includes(m[1])) manual[m[1]] = m[2].toLowerCase()
  }
  return manual
}

/** 计算生效值：manual 覆盖 > 工作区自动默认（other=全关，study/unknown=跟随全局）。 */
function compute(mode, global, manual) {
  const effective = {}
  for (const id of IDS) {
    if (manual[id]) effective[id] = manual[id]
    else if (mode === 'other') effective[id] = 'off'
    else effective[id] = global[id] ? 'on' : 'off'
  }
  const master = manual.master || (mode === 'other' ? 'on' : global.master)
  return { effective, master }
}

/** 计算并写入本会话覆盖；返回结果对象。 */
function apply({ cwd, sessionId, dryRun }) {
  const mode = classify(cwd)
  const global = readGlobal()
  const manual = sessionId ? readManual(sessionId) : {}
  const { effective, master } = compute(mode, global, manual)

  const result = { mode, cwd, sessionId, master, effective, manual, global }
  if (dryRun || !sessionId) return result
  writeSession({ sessionId, mode, cwd, master, effective, manual })
  return result
}

function writeSession({ sessionId, mode, cwd, master, effective, manual }) {
  const lines = [
    '# 本文件由 05-工具\\workspace_auto.mjs 按会话工作区自动生成，手改会被下次检测覆盖。',
    '# 显式改动请用：node workspace_auto.mjs set <id> on|off',
    'format: control-workbench-session-overrides',
    `session_id: ${sessionId}`,
    `auto: ${mode}`,
    `cwd: ${cwd}`,
    `updated_at: ${new Date().toISOString()}`,
    `master: ${master}`,
    'overrides:',
  ]
  for (const id of IDS) lines.push(`  ${id}: ${effective[id]}`)
  lines.push('manual:')
  const mk = Object.keys(manual)
  if (!mk.length) lines.push('  {}')
  else for (const k of mk) lines.push(`  ${k}: ${manual[k]}`)

  fs.mkdirSync(SESSION_DIR, { recursive: true })
  fs.writeFileSync(sessionFile(sessionId), lines.join('\n') + '\n', 'utf8')
}

function report(r) {
  const modeText = r.mode === 'study'
    ? '学习工作区 → 功能自动启用'
    : r.mode === 'other'
      ? '其他工作区 → 功能默认全关'
      : '工作区未知（临时/系统目录）→ 按全局开关'
  console.log(`模式：${modeText}`)
  console.log(`工作区：${r.cwd}`)
  console.log(`会话：${r.sessionId || '（未拿到 DSH_SESSION_ID，本次不落盘）'}`)
  const off = IDS.filter((id) => r.effective[id] === 'off')
  console.log(`总开关：${r.master === 'on' ? '启用' : '停用（退化为普通助教）'}`)
  if (!off.length) console.log('生效：15 项全开')
  else {
    console.log(`生效：开 ${IDS.length - off.length} 项，关 ${off.length} 项`)
    for (const id of off) console.log(`  ○ 关  ${id.padEnd(11)} ${FEATURES[id].label}`)
  }
  const mk = Object.keys(r.manual)
  if (mk.length) console.log(`本会话手动覆盖：${mk.map((k) => `${k}=${r.manual[k]}`).join(', ')}`)
}

// ── 命令行 ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const cwdArgIdx = argv.indexOf('--cwd')
const cwd = cwdArgIdx >= 0 ? argv[cwdArgIdx + 1] : (process.env.DSH_WORKSPACE || process.cwd())
const sessionId = process.env.DSH_SESSION_ID || ''
const cmd = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'auto'

if (cmd === 'show') {
  report(apply({ cwd, sessionId, dryRun: true }))
} else if (cmd === 'set') {
  const id = argv[1]
  const val = (argv[2] || '').toLowerCase()
  if (!IDS.includes(id)) fail(`未知功能 id：${id}（可选：${IDS.join(', ')}）`)
  if (!['on', 'off'].includes(val)) fail('用法：node workspace_auto.mjs set <id> on|off')
  if (!sessionId) fail('拿不到 DSH_SESSION_ID，无法定位本会话覆盖文件')
  const r0 = apply({ cwd, sessionId, dryRun: true })
  const manual = { ...r0.manual, [id]: val }
  const { effective, master } = compute(r0.mode, r0.global, manual)
  writeSession({ sessionId, mode: r0.mode, cwd, master, effective, manual })
  console.log(`✓ 本会话已${val === 'on' ? '打开' : '关闭'}「${FEATURES[id].label}」(${id})，即时生效。`)
  const off = IDS.filter((fid) => effective[fid] === 'off')
  console.log(off.length ? `当前仍关：${off.join(', ')}` : '当前 15 项全开。')
} else if (cmd === 'reset') {
  if (!sessionId) fail('拿不到 DSH_SESSION_ID，无法定位本会话覆盖文件')
  const f = sessionFile(sessionId)
  if (fs.existsSync(f)) fs.unlinkSync(f)
  console.log('✓ 已清除本会话的手动覆盖，按工作区自动判定。')
  report(apply({ cwd, sessionId }))
} else if (cmd === 'auto' || cmd === '') {
  report(apply({ cwd, sessionId }))
} else {
  fail('用法：node workspace_auto.mjs [auto|show|set <id> on|off|reset] [--cwd <path>]')
}


