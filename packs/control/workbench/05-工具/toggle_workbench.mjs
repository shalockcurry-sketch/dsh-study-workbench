// toggle_workbench.mjs —— 控制学习工作台插件的命令行开关
//
// 用法（在工作台根目录下）：
//   node 05-工具\toggle_workbench.mjs list              列出全部开关状态
//   node 05-工具\toggle_workbench.mjs on  <id>          打开某个功能
//   node 05-工具\toggle_workbench.mjs off <id>          关闭某个功能
//   node 05-工具\toggle_workbench.mjs master on|off     插件总开关
//   node 05-工具\toggle_workbench.mjs sync              按声明状态校准技能目录与状态文件
//   node 05-工具\toggle_workbench.mjs session list            列出所有会话级覆盖
//   node 05-工具\toggle_workbench.mjs session show <会话id>   查看某个会话的覆盖
//   node 05-工具\toggle_workbench.mjs session reset <会话id>  删除某个会话的覆盖（回到全局）
//
// 开关机制：
//   · 状态源 = 插件自带 cordis.patch.yml（DSH 通过 profile bundles 应用它；改本文件即改插件声明）；
//   · skill 型（coach/theory/tutor/simlab/model/measurement/kaoyan/research）：
//     把技能目录在 $DSH_HOME\skills 与 $DSH_HOME\skills-off 之间搬移（硬开关）；
//   · behavior 型（web/schedule/ask/todo/cockpit/quiz/mindmap）：
//     写入状态文件，由「控制学习教练」人设遵守（软开关）。
//   改动后重启 DSH 生效。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const SKILLS_DIR = path.join(DSH_HOME, 'skills')
const SKILLS_OFF_DIR = path.join(DSH_HOME, 'skills-off')
function pluginDir() {
  const fromEnv = String(process.env.DSH_CONTROL_WORKBENCH_PLUGIN || '').trim()
  if (fromEnv) return path.resolve(fromEnv)
  const installed = path.join(DSH_HOME, 'profiles', 'desktop', 'node_modules', 'dsh-control-workbench')
  if (fs.existsSync(installed)) return installed
  return path.resolve(HERE, '..', '..', 'plugin', 'dsh-control-workbench')
}
const PATCH = path.join(pluginDir(), 'cordis.patch.yml')
const STATE_FILE = path.join(HERE, '插件开关.yaml')
const SESSION_DIR = path.join(HERE, '会话开关')

const HEADER = [
  '# ============================================================================',
  '# dsh-control-workbench —— DSH bundle patch（插件唯一登记入口）',
  '# ============================================================================',
  '# 本插件通过 profile package.json 的 dependencies + dsh.profile.bundles 登记',
  '# （安装：node scripts/install.mjs 或 dsh plugin --profile desktop add link:<插件目录>）。',
  '# DSH 启动时应用本文件：向根 bundle 插入一行插件声明（含 15 个功能开关默认值）。',
  '# 开关由 05-工具\\toggle_workbench.mjs 维护（改 config / disabled 就改本文件），',
  '# 也可在 DSH 设置页直接拨动（volatile 配置，以设置页/最近一次改动为准）。',
  '# ============================================================================',
].join('\n')

const FEATURES = {
  coach:       { label: '学习流程教练',       type: 'skill',    folder: 'control-study-coach' },
  theory:      { label: '概念讲解与解题批改', type: 'skill',    folder: 'auto-control-theory' },
  tutor:       { label: '追问讲解与诊断补强', type: 'skill',    folder: 'control-socratic-tutor' },
  simlab:      { label: '仿真实验',           type: 'skill',    folder: 'control-sim-lab' },
  model:       { label: '三维建模',           type: 'skill',    folder: 'blender-modeling' },
  measurement: { label: '测控基础',           type: 'skill',    folder: 'measurement-signal-foundation' },
  kaoyan:      { label: '考研规划与择校',     type: 'skill',    folder: 'control-kaoyan-roadmap' },
  research:    { label: '科研入门',           type: 'skill',    folder: 'control-research-entry' },
  web:         { label: '联网检索',           type: 'behavior' },
  schedule:    { label: '定时提醒',           type: 'behavior' },
  ask:         { label: '主动提问与追问',     type: 'behavior' },
  todo:        { label: '任务清单',           type: 'behavior' },
  cockpit:     { label: '驾驶舱与诊断脚本',   type: 'behavior' },
  quiz:        { label: '抽测自测',           type: 'behavior' },
  mindmap:     { label: '思维导图',           type: 'behavior' },
}
const IDS = Object.keys(FEATURES)

function fail(msg) {
  console.error('✗ ' + msg)
  process.exit(1)
}

function readState() {
  if (!fs.existsSync(PATCH)) fail('未找到插件声明文件：' + PATCH)
  const t = fs.readFileSync(PATCH, 'utf8')
  const state = { master: /^\s*disabled:\s*true\s*$/m.test(t) ? 'off' : 'on' }
  for (const id of IDS) {
    const m = t.match(new RegExp(`^\\s*${id}:\\s+(true|false)\\s*$`, 'm'))
    state[id] = m ? m[1] === 'true' : true
  }
  return state
}

function writeState(state) {
  const lines = ['- insert:', '    - id: control-workbench', '      name: dsh-control-workbench']
  if (state.master === 'off') lines.push('      disabled: true')
  lines.push('      config:')
  for (const id of IDS) lines.push(`        ${id}: ${state[id]}`)
  fs.writeFileSync(PATCH, HEADER + '\n\n' + lines.join('\n') + '\n', 'utf8')
}

/** 技能目录搬移（硬开关）；只动 FEATURES 里声明的目录。 */
function moveSkill(id, on) {
  const meta = FEATURES[id]
  if (meta.type !== 'skill' || !meta.folder) return null
  const fromDir = on ? SKILLS_OFF_DIR : SKILLS_DIR
  const toDir = on ? SKILLS_DIR : SKILLS_OFF_DIR
  const from = path.join(fromDir, meta.folder)
  const to = path.join(toDir, meta.folder)
  if (!fs.existsSync(from)) return null
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.renameSync(from, to)
  return `${meta.folder}: ${on ? '启用' : '停用'}`
}

function writeStateFile(state) {
  const lines = [
    '# 控制学习工作台 · 功能开关状态',
    '# 由插件 dsh-control-workbench（DSH 启动时同步）与 05-工具\\toggle_workbench.mjs（手动切换时）共同维护。',
    '# 人设规则：先读本文件；off 的功能不使用其技能/工具/脚本；技能开关改动后重启 DSH 生效。',
    'format: control-workbench-switches',
    'version: 1',
    `updated_at: ${new Date().toISOString()}`,
    `workbench_root: ${path.dirname(HERE)}`,
    `master: ${state.master}`,
    'features:',
  ]
  for (const [id, meta] of Object.entries(FEATURES)) {
    lines.push(`  ${id}:`)
    lines.push(`    label: ${meta.label}`)
    lines.push(`    type: ${meta.type}`)
    lines.push(`    on: ${state[id]}`)
  }
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true })
  fs.writeFileSync(STATE_FILE, lines.join('\n') + '\n', 'utf8')
}

function printList(state) {
  console.log(`插件 dsh-control-workbench 总开关：${state.master === 'on' ? '启用' : '停用'}`)
  console.log('功能开关（重启 DSH 后生效）：')
  for (const id of IDS) {
    const meta = FEATURES[id]
    const mark = state[id] ? '● 开' : '○ 关'
    const kind = meta.type === 'skill' ? '技能' : '行为'
    console.log(`  ${mark}  ${id.padEnd(11)} ${meta.label.padEnd(10)} [${kind}]`)
  }
}

/** 会话级覆盖：05-工具\会话开关\<会话id>.yaml（由「控制学习教练」人设在本会话内读写）。 */
function readSessionFile(id) {
  const f = path.join(SESSION_DIR, `${id}.yaml`)
  if (!fs.existsSync(f)) return null
  const t = fs.readFileSync(f, 'utf8')
  const overrides = {}
  let master = null
  for (const line of t.split(/\r?\n/)) {
    const m = line.match(/^\s*(\w+):\s*(on|off|true|false)\s*$/i)
    if (!m) continue
    const k = m[1]
    const v = /^(on|true)$/i.test(m[2])
    if (k === 'master') master = v ? 'on' : 'off'
    else if (IDS.includes(k)) overrides[k] = v
  }
  return { master, overrides }
}

function listSessionFiles() {
  if (!fs.existsSync(SESSION_DIR)) return []
  return fs.readdirSync(SESSION_DIR)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => f.slice(0, -5))
    .sort()
}

function printSessionShow(id) {
  const o = readSessionFile(id)
  if (!o) {
    console.log(`会话 ${id}：无覆盖（跟随全局）`)
    return
  }
  const f = path.join(SESSION_DIR, `${id}.yaml`)
  const autoM = fs.readFileSync(f, 'utf8').match(/^auto:\s*(\w+)\s*$/m)
  const autoText = autoM
    ? { study: '学习工作区（自动启用）', other: '其他工作区（默认全关）', unknown: '工作区未知（按全局）' }[autoM[1]] || autoM[1]
    : '未判定'
  const keys = Object.keys(o.overrides)
  console.log(`会话 ${id}：工作区=${autoText}；总开关=${o.master === 'off' ? '关' : '跟随全局'}`)
  for (const k of keys) console.log(`  ${o.overrides[k] ? '● 开' : '○ 关'}  ${k.padEnd(11)} ${FEATURES[k].label}`)
}

const [cmd, arg] = process.argv.slice(2)

if (!cmd) fail('用法：node toggle_workbench.mjs list | on <id> | off <id> | master on|off | sync | session list|show|reset')

if (cmd === 'list') {
  printList(readState())
} else if (cmd === 'session') {
  if (arg === 'list') {
    const files = listSessionFiles()
    if (!files.length) {
      console.log('暂无会话级覆盖（所有会话都跟随全局）。')
    } else {
      console.log(`会话级覆盖共 ${files.length} 个（目录：05-工具\\会话开关\\）：`)
      for (const id of files) printSessionShow(id)
    }
  } else if (arg === 'show') {
    const id = process.argv[4]
    if (!id) fail('用法：node toggle_workbench.mjs session show <会话id>')
    printSessionShow(id)
  } else if (arg === 'reset') {
    const id = process.argv[4]
    if (!id) fail('用法：node toggle_workbench.mjs session reset <会话id>')
    const f = path.join(SESSION_DIR, `${id}.yaml`)
    if (!fs.existsSync(f)) {
      console.log(`会话 ${id} 没有覆盖文件，无需重置。`)
    } else {
      fs.unlinkSync(f)
      console.log(`✓ 已删除会话 ${id} 的覆盖，回到全局设置。`)
    }
  } else {
    fail('session 子命令只支持 list / show <会话id> / reset <会话id>')
  }
} else if (cmd === 'on' || cmd === 'off') {
  if (!IDS.includes(arg)) fail(`未知功能 id：${arg}（可选：${IDS.join(', ')}）`)
  const on = cmd === 'on'
  const state = readState()
  if (state[arg] === on) {
    console.log(`“${FEATURES[arg].label}”已是${on ? '打开' : '关闭'}状态，无需改动。`)
  } else {
    state[arg] = on
    writeState(state)
    const moved = moveSkill(arg, on)
    writeStateFile(state)
    console.log(`✓ 已${on ? '打开' : '关闭'}「${FEATURES[arg].label}」(${arg})`)
    if (moved) console.log('  ' + moved)
    if (FEATURES[arg].type === 'behavior') console.log('  （软开关：人设遵守，工具行本身由宿主提供）')
    console.log('  重启 DSH 后生效。')
  }
} else if (cmd === 'master') {
  if (!['on', 'off'].includes(arg)) fail('master 只接受 on 或 off')
  const state = readState()
  if (state.master === arg) {
    console.log(`总开关已是 ${arg}，无需改动。`)
  } else {
    state.master = arg
    writeState(state)
    writeStateFile(state)
    console.log(`✓ 插件总开关已设为 ${arg}；重启 DSH 后生效。`)
  }
} else if (cmd === 'sync') {
  const state = readState()
  const moved = []
  for (const id of IDS) {
    const m = moveSkill(id, state[id])
    if (m) moved.push(m)
  }
  writeStateFile(state)
  console.log('✓ 已按声明状态校准技能目录与状态文件。')
  if (moved.length) moved.forEach((m) => console.log('  ' + m))
  else console.log('  （目录状态与开关一致，无需搬移）')
} else {
  fail('未知命令：' + cmd)
}

