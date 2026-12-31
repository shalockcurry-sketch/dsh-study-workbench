// dsh-control-workbench —— 控制学习工作台插件（功能开关中枢）
//
// 职责（全部是文件级副作用，不注入任何 DSH 服务，绝不因出错影响宿主启动）：
//   1. 把 Config 导出成 DSH 设置页里的 15 个功能开关（每个字段 volatile）；
//   2. DSH 启动 / 设置变更时，按开关状态把 7 个自有技能目录在
//      $DSH_HOME/skills（启用）与 $DSH_HOME/skills-off（停用）之间搬移；
//   3. 把当前开关状态写进工作台 `05-工具\插件开关.yaml`，供「控制学习教练」
//      人设读取并遵守（off 的功能不启用）。
//
// 开关分两类：
//   · skill（7 个）—— 硬开关：技能目录搬移，会话的 skill 目录里直接看不到；
//   · behavior（7 个）—— 软开关：写进状态文件，由人设遵守（web/schedule/ask/todo
//     等工具行由宿主提供，插件不动宿主组合，避免影响其他会话）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { execFile } from 'node:child_process'
import { Worker } from 'node:worker_threads'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const SKILLS_DIR = path.join(DSH_HOME, 'skills')
const SKILLS_OFF_DIR = path.join(DSH_HOME, 'skills-off')

/** 工作台根目录解析顺序：新环境变量 → 旧环境变量 → 新/旧 DSH 指针文件 → ~/study-workbench。 */
function resolveWorkbenchRoot() {
  const fromEnv = String(process.env.STUDY_WORKBENCH_ROOT || process.env.CONTROL_WORKBENCH_ROOT || '').trim()
  if (fromEnv) return path.resolve(fromEnv)
  for (const name of ['study-workbench-root.txt', 'control-workbench-root.txt']) {
    try {
      const pointer = path.join(DSH_HOME, name)
      const fromFile = fs.readFileSync(pointer, 'utf8').trim()
      if (fromFile) return path.resolve(fromFile)
    } catch { /* 指针文件不存在时继续找 */ }
  }
  return path.join(os.homedir(), 'study-workbench')
}

// 学习看板：客户端面板从这条精确 Fetch 路由取数；宿主读取工作台台账，并可按面板请求删除错题/复习条目。
const WORKBENCH_ROOT = resolveWorkbenchRoot()
const STATE_FILE = path.join(WORKBENCH_ROOT, '05-工具', '插件开关.yaml')
const TOOLS_DIR = path.join(WORKBENCH_ROOT, '05-工具')
const DASH_SCRIPT = path.join(TOOLS_DIR, '看板数据.py')
const DASH_FILE = path.join(TOOLS_DIR, '看板数据.json')
const DASH_ROUTE = '/api/control-workbench/status'
const MODE_FILE = path.join(TOOLS_DIR, '学习模式.json')
const MODE_ROUTE = '/api/control-workbench/mode'
const SUBJECT_SCRIPT = path.join(TOOLS_DIR, '科目.py')
const SUBJECT_ROUTE = '/api/control-workbench/subjects'
const PLAN_SCRIPT = path.join(TOOLS_DIR, '规划.py')
const PLAN_ROUTE = '/api/control-workbench/plans'
const LEDGER_ROUTE = '/api/control-workbench/ledger'
const WRONG_BOOK_ROUTE = '/api/control-workbench/wrong-book'
const WRONG_BOOK_ID = '01-自动控制原理/错题本.md'
const WRONG_SCRIPT = path.join(TOOLS_DIR, '错题重做.py')
const REVIEW_SCRIPT = path.join(TOOLS_DIR, '复习调度.py')
const NOTES_SCRIPT = path.join(TOOLS_DIR, '笔记.py')
const NOTES_FILE = path.join(TOOLS_DIR, '笔记汇总.json')
const NOTES_ROUTE = '/api/control-workbench/notes'
const NOTE_CONTENT_ROUTE = '/api/control-workbench/note-content'
const IMPORT_ROUTE = '/api/control-workbench/import'
const ASSET_ROUTE = '/api/control-workbench/asset'
const RESOURCES_ROUTE = '/api/control-workbench/resources'
const RESOURCE_ROUTE = '/api/control-workbench/resource'
const PAPERS_ROUTE = '/api/control-workbench/papers'
// v88 学习工具箱：只做短文本 AI 隧道（批改文本 / 变式题 / 字幕翻译 / 复盘点评），不落盘用户输入。
const STUDY_AI_ROUTE = '/api/control-workbench/study-ai'
const STUDY_AI_MAX_BODY = 320000
const STUDY_AI_TIMEOUT_MS = 30000
// 白板导师（受 Grind 开源项目启发，板书结构化 JSON 通道，不落盘学习台账）。
const BOARD_TUTOR_ROUTE = '/api/control-workbench/board-tutor'
const BOARD_TUTOR_MAX_BODY = 512000
const BOARD_TUTOR_TIMEOUT_MS = 80000
const PAPERS_FILE = path.join(TOOLS_DIR, '试卷库.json')
const PAPERS_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '试卷')
const PAPERS_ANALYSIS_DIR = path.join(PAPERS_DIR, '解析')
const EXPLAIN_SCRIPT = path.join(TOOLS_DIR, '详解.py')
const EXPLAIN_ROUTE = '/api/control-workbench/explain'
const EXPLAIN_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '详解')
const EXPLAIN_SOURCE_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '详解源')
const EXPLAIN_SOURCE_FILES = [
  { path: '05-工具/题库.md', title: '自测题库', subject: '自动控制原理' },
  { path: '05-工具/计算题.md', title: '计算题', subject: '自动控制原理' },
]
const NOTES_IMPORT_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '导入')
const IMPORT_ASSET_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '导入资料')
const VIDEO_LIBRARY_FILE = path.join(TOOLS_DIR, '网课库.json')
const VIDEO_HISTORY_FILE = path.join(TOOLS_DIR, '网课历史.json')
const VIDEO_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '网课')
const VIDEO_ROUTE = '/api/control-workbench/videos'
const VIDEO_IMPORT_ROUTE = '/api/control-workbench/video-import'
const VIDEO_STREAM_ROUTE = '/api/control-workbench/video-stream'
const VIDEO_SUBTITLE_ROUTE = '/api/control-workbench/video-subtitle'
const VIDEO_FIND_ROUTE = '/api/control-workbench/video-find'
const VIDEO_EXERCISE_FILE = path.join(TOOLS_DIR, '网课例题.json')
const VIDEO_EXERCISE_ROUTE = '/api/control-workbench/video-exercises'
const VIDEO_SUBTITLE_DIR = path.join(VIDEO_DIR, '字幕')
// 本地字幕生成：任务常驻内存（只读网课库与本地视频，不写台账）；完成后写入 VTT 并挂到视频记录。
const videoSubtitleJobs = new Map()
let videoSubtitleChain = Promise.resolve()
const VIDEO_SUBTITLE_JOB_TTL_MS = 60 * 60 * 1000
const VIDEO_SUBTITLE_MAX_SEGMENT_SECONDS = 9
let videoFfmpegPathCache = ''
const VIBE_DIR = path.join(TOOLS_DIR, '可视化课程')
const VIBE_ROUTE = '/api/control-workbench/vibe-lessons'
const STICKY_NOTES_FILE = path.join(TOOLS_DIR, '工作台便签.json')
const STICKY_NOTES_ROUTE = '/api/control-workbench/sticky-notes'
const STICKY_COLORS = new Set(['amber', 'clay', 'sage', 'blue', 'rose'])
const STICKY_TEXT_MAX = 500
const STICKY_MAX_NOTES = 100
const SCHEDULE_CALENDAR_FILE = path.join(TOOLS_DIR, '课表日历.json')
const SCHEDULE_CALENDAR_ROUTE = '/api/control-workbench/schedule-calendar'
const SCHEDULE_COURSE_MAX = 200
const SCHEDULE_EVENT_MAX = 500
const SCHEDULE_WEEK_MAX = 30
const SCHEDULE_EVENT_TYPES = new Set(['exam', 'todo', 'note', 'event'])
// 自定义事项类型：客户端在本机定义（id 形如 ct_xxx），服务端只校验 id 形态，不改类型语义
const SCHEDULE_CUSTOM_TYPE_RE = /^ct_[a-z0-9]{4,16}$/
function isScheduleEventType(value) {
  const type = String(value || '')
  return SCHEDULE_EVENT_TYPES.has(type) || SCHEDULE_CUSTOM_TYPE_RE.test(type)
}
const SCHEDULE_PARITIES = new Set(['all', 'odd', 'even'])
const SCHEDULE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SCHEDULE_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
// v78：节次时间改为可编辑，按冬季 / 夏季两套作息分别保存到 课表日历.json 的 periods 字段
const SCHEDULE_PERIOD_COUNT = 12
const SCHEDULE_PERIOD_DEFAULTS = {
  winter: [
    ['07:50', '08:35'], ['08:40', '09:25'], ['09:35', '10:20'], ['10:25', '11:10'],
    ['11:15', '12:00'], ['14:00', '14:45'], ['14:50', '15:35'], ['15:45', '16:30'],
    ['16:35', '17:20'], ['18:40', '19:25'], ['19:30', '20:15'], ['20:20', '21:05'],
  ],
  summer: [
    ['07:50', '08:35'], ['08:40', '09:25'], ['09:35', '10:20'], ['10:25', '11:10'],
    ['11:15', '12:00'], ['14:15', '15:00'], ['15:05', '15:50'], ['16:00', '16:45'],
    ['16:50', '17:35'], ['18:40', '19:25'], ['19:30', '20:15'], ['20:20', '21:05'],
  ],
}
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.ogg', '.ogv', '.m4v', '.mov'])
const VIDEO_SUBTITLE_EXTENSIONS = new Set(['.vtt', '.srt'])
const VIDEO_MAX_UPLOAD = 300 * 1024 * 1024
const VIDEO_MAX_SUBTITLE = 5 * 1024 * 1024
// 沉浸学习动态壁纸（v75）：随插件包分发的 assets/immersive/<theme>.mp4（无缝循环）与 <theme>.jpg（海报首帧）。
// 按主题白名单流式提供，支持 Range / 206、ETag 与长缓存；文件缺失时 404，客户端自动回退原 CSS 场景。
const IMMERSIVE_WALLPAPER_ROUTE = '/api/control-workbench/immersive-wallpaper'
// 以 data: URL 加载（逻辑单测会这样导入）时 import.meta.url 不是 file:，fileURLToPath 会抛错；此时置空，壁纸路由按 404 处理。
const IMMERSIVE_WALLPAPER_DIR = (() => {
  try {
    return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'immersive')
  } catch {
    return ''
  }
})()
const IMMERSIVE_WALLPAPER_THEMES = new Set([
  'dusk', 'paper', 'mist', 'forest', 'sakura', 'anime', 'ocean', 'starry',
  'shinkai-sky', 'shinkai-rain', 'ghibli-meadow', 'ghibli-dusk',
  'seaside-town', 'water-train', 'aurora-snow', 'wheat-dusk',
])

export const name = 'control-workbench'
export const inject = []

/** 15 个功能开关的元数据；folder 只出现在 skill 型开关上（对应 $DSH_HOME/skills 里的目录名）。 */
export const FEATURES = {
  coach:       { label: '学习流程教练',       type: 'skill',    folder: 'control-study-coach',        hint: '今日三件事/复习调度/周复盘' },
  theory:      { label: '概念讲解与解题批改', type: 'skill',    folder: 'auto-control-theory',        hint: '自控原理推导与批改' },
  tutor:       { label: '追问讲解与诊断补强', type: 'skill',    folder: 'control-socratic-tutor',     hint: '六段讲解/主动提问/掌握诊断' },
  simlab:      { label: '仿真实验',           type: 'skill',    folder: 'control-sim-lab',            hint: 'python-control 仿真与出图' },
  model:       { label: '三维建模',           type: 'skill',    folder: 'blender-modeling',           hint: 'Blender 白模/曲面/装配/导出' },
  measurement: { label: '测控基础',           type: 'skill',    folder: 'measurement-signal-foundation', hint: '误差/传感器/信号采集' },
  kaoyan:      { label: '考研规划与择校',     type: 'skill',    folder: 'control-kaoyan-roadmap',     hint: '时间轴/择校/真题策略' },
  research:    { label: '科研入门',           type: 'skill',    folder: 'control-research-entry',     hint: '文献/复现/联系导师' },
  web:         { label: '联网检索',           type: 'behavior', hint: 'off 时人设不使用联网检索' },
  schedule:    { label: '定时提醒',           type: 'behavior', hint: 'off 时人设不创建定时任务' },
  ask:         { label: '主动提问与追问',     type: 'behavior', hint: 'off 时不用 ask_user，改为正文轻提问' },
  todo:        { label: '任务清单',           type: 'behavior', hint: 'off 时不用 todo_write' },
  cockpit:     { label: '驾驶舱与诊断脚本',   type: 'behavior', hint: 'off 时不引用驾驶舱/诊断.py/学习档案' },
  quiz:        { label: '抽测自测',           type: 'behavior', hint: 'off 时不主动抽题考问' },
  mindmap:     { label: '思维导图',           type: 'behavior', hint: 'off 时不引用/不重建导图' },
}

/** 拿不到 schemastery 就降级为无设置页（插件本体照常工作）。
 *  ⚠️ 不能裸 `await import('@deepseek-ai/schemastery')`：
 *  桌面版 profile `autoInstallPeers:false` 不装 optional peer，且插件模块在宿主里
 *  是按真实路径装载的，裸 import 从 D:\学习工作台 向上找不到 node_modules，
 *  会静默拿到 null ⇒ Config=undefined ⇒ 条目进不了设置 describe（实测如此）。
 *  正确做法（同 dsh-bili-scroll 的 hostdeps 模式）：按文件 URL 从宿主树解析。 */
async function loadSchemastery() {
  const { existsSync, readFileSync, readdirSync } = await import('node:fs')
  const { join, dirname } = await import('node:path')
  const { homedir } = await import('node:os')
  const { fileURLToPath, pathToFileURL } = await import('node:url')

  const SELF_MODULES = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules')
  const candidates = []
  const push = (p) => { if (p && !candidates.includes(p)) candidates.push(p) }
  const pushScope = (root) => { // 一个 node_modules 根下两种位置都要看（scoped + 顶层 hoist）
    if (!root) return
    push(join(root, '@deepseek-ai', 'schemastery'))
    push(join(root, 'schemastery'))
  }

  // ① 显式环境变量
  pushScope(process.env.DSH_HOST_MODULES)
  // ② npm 全局 / 桌面版应用目录（同 bili-scroll 的做法，不写死机器）
  const appdata = process.env.APPDATA
  if (appdata) {
    const npm = join(appdata, 'npm', 'node_modules')
    pushScope(join(npm, '@deepseek-ai', 'dsh', 'node_modules'))
    pushScope(npm)
    try {
      for (const n of readdirSync(join(npm, '@deepseek-ai'))) pushScope(join(npm, '@deepseek-ai', n, 'node_modules'))
    } catch { /* 没有就算了 */ }
  }
  // ③ DSH 家目录下各 profile 的 node_modules（本机 schemastery 3.19.0 就在这里）
  try {
    const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
    for (const p of readdirSync(join(dshHome, 'profiles'))) pushScope(join(dshHome, 'profiles', p, 'node_modules'))
  } catch { /* 没有就算了 */ }
  // ④ 插件自己那份（依赖装出来的），放最后
  pushScope(SELF_MODULES)

  const entryUrlFor = (dir) => {
    try {
      if (!existsSync(dir)) return null
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      const dot = pkg.exports?.['.']
      const rel = typeof dot === 'string' ? dot : (dot?.import || dot?.default || pkg.module || pkg.main)
      if (!rel) return null
      const file = join(dir, String(rel).replace(/^\.\//, ''))
      return existsSync(file) ? pathToFileURL(file).href : null
    } catch { return null }
  }

  for (const dir of candidates) {
    const url = entryUrlFor(dir)
    if (!url) continue
    try {
      const mod = await import(url)
      const z = mod?.default ?? mod?.z ?? mod
      if (z) return z
    } catch { /* 换下一个候选 */ }
  }
  // ⑤ 兜底：裸 import（本插件按 junction 路径被加载、或本地测试时会命中）
  try {
    const mod = await import('@deepseek-ai/schemastery')
    return mod?.default ?? mod?.z ?? mod ?? null
  } catch {
    return null
  }
}

let z = null
try {
  z = await loadSchemastery()
} catch { /* 设置页降级 */ }

export const Config = z ? z.object(
  Object.fromEntries(Object.entries(FEATURES).map(([id, meta]) => [
    id,
    z.boolean().default(true)
      .description(`${meta.label}：${meta.hint}`)
      .extra('volatile', true),
  ]))
) : undefined

function stateOf(config) {
  const out = {}
  for (const id of Object.keys(FEATURES)) {
    const v = config?.[id]
    out[id] = typeof v === 'boolean' ? v : true
  }
  return out
}

/** 按开关状态搬移自有技能目录；只动 FEATURES 里声明的 8 个目录，绝不碰其他技能。
 *  返回体检信息，写进状态文件供 selfcheck 与人设参考。 */
function syncSkillFolders(state) {
  const moved = []
  const missing = []
  const conflicts = []
  const failed = []
  for (const [id, meta] of Object.entries(FEATURES)) {
    if (meta.type !== 'skill' || !meta.folder) continue
    const on = state[id]
    const fromDir = on ? SKILLS_OFF_DIR : SKILLS_DIR
    const toDir = on ? SKILLS_DIR : SKILLS_OFF_DIR
    const from = path.join(fromDir, meta.folder)
    const to = path.join(toDir, meta.folder)
    const hasFrom = fs.existsSync(from)
    const hasTo = fs.existsSync(to)
    if (hasFrom && hasTo) { conflicts.push(meta.folder); continue } // 两处都在：不删任何一边，留给人工/自检
    if (!hasFrom) {
      if (!hasTo) missing.push(meta.folder) // 两处都没有：技能目录丢了
      continue                            // 已在目标位置，无需搬
    }
    try {
      fs.mkdirSync(toDir, { recursive: true })
      fs.renameSync(from, to)
      moved.push(`${meta.folder}: ${on ? '启用' : '停用'}`)
    } catch (e) {
      failed.push(`${meta.folder}: ${e && e.code ? e.code : 'ERROR'}`)
    }
  }
  return { moved, missing, conflicts, failed }
}

/** 把开关状态写成工作台里的状态文件，供人设读取；内容没变就不重写（避免每次启动都改 mtime）。 */
function writeStateFile(state, health) {
  const lines = [
    '# 控制学习工作台 · 功能开关状态',
    '# 由插件 dsh-control-workbench（DSH 启动时同步）与 05-工具\\toggle_workbench.mjs（手动切换时）共同维护。',
    '# 人设规则：先读本文件；off 的功能不使用其技能/工具/脚本；技能开关改动后重启 DSH 生效。',
    'format: control-workbench-switches',
    'version: 2',
    `updated_at: ${new Date().toISOString()}`,
    `workbench_root: ${WORKBENCH_ROOT}`,
    'master: on',
    'features:',
  ]
  for (const [id, meta] of Object.entries(FEATURES)) {
    lines.push(`  ${id}:`)
    lines.push(`    label: ${meta.label}`)
    lines.push(`    type: ${meta.type}`)
    lines.push(`    on: ${state[id]}`)
  }
  const list = (arr) => (arr.length ? `[${arr.join(', ')}]` : '[]')
  lines.push('health:')
  lines.push(`  moved: ${list(health.moved)}`)
  lines.push(`  missing: ${list(health.missing)}`)
  lines.push(`  conflicts: ${list(health.conflicts)}`)
  lines.push(`  failed: ${list(health.failed)}`)

  const next = lines.join('\n') + '\n'
  try {
    const prev = fs.existsSync(STATE_FILE) ? fs.readFileSync(STATE_FILE, 'utf8') : ''
    // 去掉时间戳后比较，时间戳变化不算内容变化
    const strip = (t) => t.replace(/^updated_at:.*$/m, '')
    if (strip(prev) === strip(next)) return 'unchanged'
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true })
    fs.writeFileSync(STATE_FILE, next, 'utf8')
    return 'written'
  } catch {
    return 'failed'
  }
}

/** ── 学习看板：把台账聚合成面板数据 ─────────────────────────────────────── */

let dashCache = { at: 0, data: null, error: null }
let dashRefresh = null

function readDashFile() {
  try {
    return JSON.parse(fs.readFileSync(DASH_FILE, 'utf8'))
  } catch {
    return null
  }
}

/** 依次试 python / py -3（桌面版宿主不一定继承完整 PATH）；失败返回最后一个错误。 */
async function runDashScript() {
  const baseArgs = [DASH_SCRIPT, '--out', DASH_FILE, '--quiet']
  const attempts = []
  if (process.env.CONTROL_WORKBENCH_PYTHON) {
    attempts.push({ cmd: process.env.CONTROL_WORKBENCH_PYTHON, args: baseArgs })
  }
  attempts.push({ cmd: 'python', args: baseArgs })
  attempts.push({ cmd: 'py', args: ['-3', ...baseArgs] })

  let lastError = null
  for (const attempt of attempts) {
    try {
      await execFileAsync(attempt.cmd, attempt.args, {
        timeout: 20000,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      })
      return null
    } catch (error) {
      lastError = error
    }
  }
  return lastError
}

/** 跑一个工作台 Python 脚本；成功返回 stdout，失败抛出带 stderr 的错误。 */
async function runPythonScript(script, args, maxBuffer = 4 * 1024 * 1024, timeout = 20000) {
  const baseArgs = [script, ...args]
  const attempts = []
  if (process.env.CONTROL_WORKBENCH_PYTHON) {
    attempts.push({ cmd: process.env.CONTROL_WORKBENCH_PYTHON, args: baseArgs })
  }
  attempts.push({ cmd: 'python', args: baseArgs })
  attempts.push({ cmd: 'py', args: ['-3', ...baseArgs] })

  let lastError = null
  for (const attempt of attempts) {
    try {
      const { stdout, stderr } = await execFileAsync(attempt.cmd, attempt.args, {
        timeout,
        windowsHide: true,
        maxBuffer,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      })
      return { stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() }
    } catch (error) {
      lastError = error
    }
  }
  const detail = lastError
    ? String(lastError.stderr || lastError.stdout || lastError.message || lastError).trim()
    : '未知错误'
  throw new Error(detail)
}

/** 跑 科目.py 的管理命令；成功返回 stdout，失败抛出带 stderr 的错误。 */
async function runSubjectScript(args) {
  return runPythonScript(SUBJECT_SCRIPT, args)
}

/** 跑 规划.py 的独立计划管理命令。 */
async function runPlanScript(args) {
  return runPythonScript(PLAN_SCRIPT, args)
}

/** 跑 笔记.py 的 build/add；成功返回 stdout，失败抛出带 stderr 的错误。 */
async function runNotesScript(args) {
  return runPythonScript(NOTES_SCRIPT, args, 8 * 1024 * 1024)
}

/** 30 秒缓存；force=true（面板点刷新）时强制重跑脚本。并发请求共享同一次刷新。 */
async function refreshDash(force) {
  const now = Date.now()
  if (!force && dashCache.data && now - dashCache.at < 30000) return
  if (dashRefresh) {
    await dashRefresh
    return
  }
  dashRefresh = (async () => {
    try {
      const scriptError = await runDashScript()
      const data = readDashFile()
      const errorText = scriptError
        ? `看板脚本运行失败：${scriptError.code || scriptError.message || String(scriptError)}`
        : null
      if (data) {
        dashCache = { at: Date.now(), data, error: errorText }
      } else {
        dashCache = {
          at: Date.now(),
          data: dashCache.data,
          error: errorText || '看板脚本没有生成 看板数据.json',
        }
      }
    } catch (error) {
      dashCache = { at: Date.now(), data: dashCache.data, error: String(error && error.message ? error.message : error) }
    } finally {
      dashRefresh = null
    }
  })()
  await dashRefresh
}

let notesCache = { at: 0, data: null, error: null }
let notesRefresh = null

function readNotesFile() {
  try {
    return JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8'))
  } catch {
    return null
  }
}

/** 笔记索引 30 秒缓存；新增笔记后强制重跑。 */
async function refreshNotes(force) {
  const now = Date.now()
  if (!force && notesCache.data && now - notesCache.at < 30000) return
  if (notesRefresh) {
    await notesRefresh
    return
  }
  notesRefresh = (async () => {
    try {
      await runNotesScript(['build', '--out', NOTES_FILE, '--quiet'])
      const data = readNotesFile()
      const errorText = null
      if (data) {
        notesCache = { at: Date.now(), data, error: errorText }
      } else {
        notesCache = {
          at: Date.now(),
          data: notesCache.data,
          error: errorText || '笔记脚本没有生成 笔记汇总.json',
        }
      }
    } catch (error) {
      notesCache = {
        at: Date.now(),
        data: notesCache.data,
        error: String(error && error.message ? error.message : error),
      }
    } finally {
      notesRefresh = null
    }
  })()
  await notesRefresh
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

const LEARN_MODES = new Set(['plan', 'free'])

/** 学习模式是跨会话状态：plan=按计划排三件事，free=不排计划、自由学。 */
function readLearnMode() {
  try {
    const data = JSON.parse(fs.readFileSync(MODE_FILE, 'utf8'))
    const mode = LEARN_MODES.has(String(data?.mode)) ? String(data.mode) : 'plan'
    return { ok: true, mode, updated_at: data?.updated_at || null, file: MODE_FILE }
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      console.warn('[control-workbench] 读取学习模式失败：', error)
    }
    return {
      ok: true,
      mode: 'plan',
      updated_at: null,
      file: MODE_FILE,
      ...(error && error.code !== 'ENOENT' ? { warning: String(error?.message || error) } : {}),
    }
  }
}

function writeLearnMode(mode) {
  const next = LEARN_MODES.has(String(mode)) ? String(mode) : 'plan'
  const data = {
    format: 'control-workbench-mode',
    version: 1,
    mode: next,
    updated_at: new Date().toISOString(),
  }
  fs.mkdirSync(path.dirname(MODE_FILE), { recursive: true })
  const tmp = `${MODE_FILE}.tmp-${process.pid}`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, MODE_FILE)
  return { ok: true, ...data, file: MODE_FILE }
}

async function handleModeRequest(request) {
  if (request.method === 'GET') return jsonResponse(readLearnMode())
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const mode = String(body?.mode || '').trim()
  if (!LEARN_MODES.has(mode)) {
    return jsonResponse({ ok: false, error: 'mode 只能是 plan 或 free' }, 400)
  }
  try {
    return jsonResponse(writeLearnMode(mode))
  } catch (error) {
    return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
  }
}

function taskBoardIsoDay(value) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || ''))
  return m ? m[1] : ''
}

const TASK_BOARD_CAL_PAST_DAYS = 7
const TASK_BOARD_CAL_FUTURE_DAYS = 21
const TASK_BOARD_CAL_MAX_ITEMS = 12

/**
 * 只读汇总任务看板所需的「近期日历待办 + 考试节点」。
 * 过滤默认示例（demo）事项；窗口 = 今天前 7 天 ~ 后 21 天，另保留最近一场更远的未来考试。
 */
function buildTaskBoardCalendarTodos(todayIso) {
  const today = taskBoardIsoDay(todayIso) || quickSetupTodayIso()
  const schedule = readScheduleCalendarFile()
  if (!schedule.ok) return { ok: false, error: schedule.error, today, items: [] }
  const events = (Array.isArray(schedule.events) ? schedule.events : [])
    .filter((ev) => ev && ev.id && ev.title && ev.date && ev.demo !== true)
  const from = quickSetupAddDays(today, -TASK_BOARD_CAL_PAST_DAYS)
  const to = quickSetupAddDays(today, TASK_BOARD_CAL_FUTURE_DAYS)
  const picked = events.filter((ev) => ev.date >= from && ev.date <= to)
  const nextExam = events
    .filter((ev) => ev.type === 'exam' && ev.done !== true && ev.date > to)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]
  if (nextExam && !picked.some((ev) => ev.id === nextExam.id)) picked.push(nextExam)
  const items = picked
    .map((ev) => ({
      id: String(ev.id),
      title: String(ev.title).slice(0, 60),
      date: ev.date,
      time: ev.time || '',
      type: ev.type || 'todo',
      done: ev.done === true,
      note: String(ev.note || '').slice(0, 160),
      days: quickSetupDaysBetween(today, ev.date),
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')) || a.title.localeCompare(b.title, 'zh'))
    .slice(0, TASK_BOARD_CAL_MAX_ITEMS)
  return { ok: true, today, from, to, items }
}

/** 只读汇总任务看板所需的「进行中计划 + 一键配置目标与阶段 + 日历待办」。 */
function buildTaskBoardPlanCenter() {
  try {
    const warnings = []
    const planFile = readJsonFileStrict(PLAN_CONFIG_FILE, '规划配置')
    if (!planFile.ok) warnings.push(planFile.error)
    const planDocRes = readQuickSetupPlanDoc()
    if (!planDocRes.ok) warnings.push(planDocRes.error)

    const plans = planFile.ok && planFile.value && Array.isArray(planFile.value.plans) ? planFile.value.plans : []
    const activePlans = plans
      .filter((item) => item && item.state === 'active')
      .map((item) => ({
        id: quickSetupText(item.id, 60),
        name: quickSetupText(item.name, 40),
        kind: quickSetupText(item.kind, 24),
        start: taskBoardIsoDay(item.start),
        end: taskBoardIsoDay(item.end),
        exam: taskBoardIsoDay(item.exam),
        weeklyHours: Number(item.weekly_hours) || 0,
        priority: quickSetupText(item.priority, 20),
        subjects: (Array.isArray(item.subjects) ? item.subjects : [])
          .map((sub) => (typeof sub === 'string' ? quickSetupText(sub, 30) : quickSetupText(sub && (sub.name || sub.subject), 30)))
          .filter(Boolean)
          .slice(0, 12),
        note: quickSetupText(item.note, 120),
      }))
      .filter((item) => item.name)

    let quickSetup = { configured: false, goal: '', goalLabel: '', goalName: '', examDate: '', examTime: '', dailyMinutes: 0, weeklyHours: 0, primarySubject: '', subjects: [], phases: [], updatedAt: '', inquiry: null }
    if (planDocRes.doc) {
      const p = planDocRes.doc.profile
      const inquiry = normalizeQuickSetupInquiry(p.inquiry)
      quickSetup = {
        configured: true,
        goal: quickSetupIsGoal(p.goal) ? String(p.goal) : 'kaoyan',
        goalLabel: QUICK_SETUP_GOAL_LABELS[String(p.goal)] || quickSetupText(p.goalLabel, 8) || '',
        goalName: quickSetupText(p.goalName, 24) || '',
        examDate: taskBoardIsoDay(p.examDate),
        examTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.examTime || '')) ? String(p.examTime) : '',
        dailyMinutes: Math.max(0, Number(p.dailyMinutes) || 0),
        weeklyHours: Math.max(0, Number(p.weeklyHours) || 0),
        primarySubject: quickSetupText(p.primarySubject, 20) || '',
        subjects: (Array.isArray(p.subjects) ? p.subjects : [])
          .map((item) => ({ name: quickSetupText(item && item.name, 20), hours: Number(item && item.hours_per_week) || 0 }))
          .filter((item) => item.name)
          .slice(0, 12),
        phases: (Array.isArray(p.phases) ? p.phases : [])
          .map((ph, idx) => ({
            id: quickSetupText(ph && ph.id, 20) || `p${idx + 1}`,
            name: quickSetupText(ph && ph.name, 30),
            weeks: Number(ph && ph.weeks) || 0,
            start: taskBoardIsoDay(ph && ph.start),
            end: taskBoardIsoDay(ph && ph.end),
          }))
          .filter((ph) => ph.name && ph.start && ph.end)
          .slice(0, 8),
        updatedAt: typeof planDocRes.doc.updated_at === 'string'
          ? planDocRes.doc.updated_at
          : (typeof planDocRes.doc.applied_at === 'string' ? planDocRes.doc.applied_at : ''),
        inquiry: {
          coreNeed: inquiry.coreNeed || '',
          outcome: inquiry.outcome || '',
          baseline: inquiry.baseline || '',
          weakSubjects: Array.isArray(inquiry.weakSubjects) ? inquiry.weakSubjects : [],
          timePref: inquiry.timePref || '',
          videoNeed: inquiry.videoNeed || '',
          notes: inquiry.notes || '',
          completed: inquiry.completed === true,
        },
      }
    }

    const calendarTodos = buildTaskBoardCalendarTodos()
    if (!calendarTodos.ok) warnings.push(calendarTodos.error)

    return {
      ok: true,
      source: 'local-readonly',
      active_plans: activePlans,
      quick_setup: quickSetup,
      calendar_todos: calendarTodos,
      ...(warnings.length ? { warnings: warnings.slice(0, 3) } : {}),
    }
  } catch (error) {
    return {
      ok: false,
      error: error && error.message ? error.message : String(error),
      active_plans: [],
      quick_setup: { configured: false, goal: '', goalLabel: '', goalName: '', examDate: '', examTime: '', dailyMinutes: 0, weeklyHours: 0, primarySubject: '', subjects: [], phases: [], updatedAt: '', inquiry: null },
      calendar_todos: { ok: false, items: [] },
    }
  }
}

async function handleDashRequest(request) {
  let force = false
  try {
    force = new URL(request.url).searchParams.get('refresh') === '1'
  } catch { /* 解析失败按非强制 */ }
  await refreshDash(force)
  const data = dashCache.data
  if (!data) {
    return jsonResponse({
      ok: false,
      error: dashCache.error || '还没有看板数据',
      hint: '先在工作台跑 python 05-工具\\看板数据.py --out 05-工具\\看板数据.json；面板点「刷新」也会自动跑。',
    })
  }
  const planCenter = buildTaskBoardPlanCenter()
  return jsonResponse({
    ...data,
    plan_center: planCenter,
    served_at: new Date().toISOString(),
    stale: Boolean(dashCache.error),
    ...(dashCache.error ? { error: dashCache.error } : {}),
  })
}

function pushArg(args, flag, value) {
  if (value === undefined || value === null) return
  const text = String(value).trim()
  if (!text) return
  args.push(flag, text)
}

/** 允许显式传空字符串来清空日期/备注，和 pushArg 的“空即忽略”区分。 */
function pushRawArg(args, flag, value) {
  if (value === undefined) return
  args.push(flag, String(value ?? ''))
}

let subjectWrite = Promise.resolve()

function handleSubjectRequest(request) {
  const task = subjectWrite.then(async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }
    const action = String(body?.action || '')
    const name = String(body?.name || '').trim()
    if (!name) return jsonResponse({ ok: false, error: '科目名不能为空' }, 400)

    const args = []
    try {
      if (action === 'add') {
        const type = String(body.type || '')
        if (type !== 'long' && type !== 'sprint') {
          return jsonResponse({ ok: false, error: '类型只能是 long 或 sprint' }, 400)
        }
        args.push('add', '--type', type, '--name', name)
        if (type === 'long') {
          pushArg(args, '--hours-week', body.hours_week)
        } else {
          pushArg(args, '--from', body.from)
          pushArg(args, '--to', body.to)
          pushArg(args, '--total', body.total)
          pushArg(args, '--unit', body.unit)
          pushArg(args, '--hours-day', body.hours_day)
        }
        pushArg(args, '--note', body.note)
      } else if (action === 'update') {
        const original = String(body.original || '').trim()
        if (!original) return jsonResponse({ ok: false, error: '缺少原科目名' }, 400)
        args.push('edit', original)
        if (name !== original) args.push('--name', name)
        pushArg(args, '--hours-week', body.hours_week)
        pushArg(args, '--from', body.from)
        pushArg(args, '--to', body.to)
        pushArg(args, '--total', body.total)
        pushArg(args, '--unit', body.unit)
        pushArg(args, '--hours-day', body.hours_day)
        if (body.note !== undefined) args.push('--note', String(body.note ?? ''))
      } else if (action === 'remove' || action === 'pause' || action === 'resume') {
        args.push(action, name)
      } else {
        return jsonResponse({ ok: false, error: `不支持的 action：${action}` }, 400)
      }

      const result = await runSubjectScript(args)
      // 配置已变，强制重算一次看板；下次面板刷新拿到新科目。
      dashCache = { at: 0, data: dashCache.data, error: null }
      await refreshDash(true)
      return jsonResponse({
        ok: true,
        message: result.stdout || '已保存',
        ...(result.stderr ? { hint: result.stderr } : {}),
      })
    } catch (error) {
      return jsonResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      }, 400)
    }
  })
  subjectWrite = task.catch(() => {})
  return task
}

let planWrite = Promise.resolve()

/** 独立学习计划：状态变更只写 规划配置.json，不自动改科目暂停。 */
function handlePlanRequest(request) {
  if (request.method === 'GET') {
    return runPlanScript(['list', '--json'])
      .then((result) => {
        try {
          return jsonResponse(JSON.parse(result.stdout || '{}'))
        } catch {
          return jsonResponse({ ok: false, error: '规划.py 返回的不是 JSON' }, 500)
        }
      })
      .catch((error) => jsonResponse({ ok: false, error: error?.message || String(error) }, 500))
  }
  const task = planWrite.then(async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }
    const action = String(body?.action || '')
    const id = String(body?.id || body?.name || '').trim()
    const args = []
    let result = null
    try {
      if (action === 'add') {
        args.push('add', '--name', String(body.name || '').trim())
        pushArg(args, '--kind', body.kind)
        pushArg(args, '--hours', body.hours)
        pushArg(args, '--priority', body.priority)
        pushArg(args, '--start', body.start)
        pushArg(args, '--end', body.end)
        pushArg(args, '--exam', body.exam)
        pushArg(args, '--note', body.note)
      } else if (action === 'update') {
        if (!id) return jsonResponse({ ok: false, error: '缺少计划 id' }, 400)
        args.push('update', id)
        pushRawArg(args, '--name', body.name)
        pushArg(args, '--kind', body.kind)
        pushRawArg(args, '--start', body.start)
        pushRawArg(args, '--end', body.end)
        pushRawArg(args, '--exam', body.exam)
        pushArg(args, '--hours', body.hours)
        pushArg(args, '--priority', body.priority)
        pushRawArg(args, '--note', body.note)
      } else if (action === 'remove') {
        if (!id) return jsonResponse({ ok: false, error: '缺少计划 id' }, 400)
        // 规划.py 保护进行中的计划：界面已做两步确认，服务端先临时暂停再删除；删除失败则恢复 active
        let target = null
        try {
          const listed = await runPlanScript(['list', '--json'])
          const parsed = JSON.parse(listed.stdout || '{}')
          target = (Array.isArray(parsed.plans) ? parsed.plans : []).find((plan) => plan && (String(plan.id || '') === id || String(plan.name || '') === id)) || null
        } catch { /* 查询失败时交给 remove 命令报错 */ }
        const wasActive = Boolean(target && target.state === 'active')
        if (wasActive) await runPlanScript(['pause', id])
        try {
          result = await runPlanScript(['remove', id])
        } catch (removeError) {
          if (wasActive) {
            try { await runPlanScript(['reopen', id]) } catch { /* 回滚失败保留原始删除错误 */ }
          }
          throw removeError
        }
      } else if (['start', 'pause', 'end', 'off', 'reopen'].includes(action)) {
        if (!id) return jsonResponse({ ok: false, error: '缺少计划 id' }, 400)
        args.push(action, id)
      } else if (action === 'auto') {
        args.push('auto', body.enabled === false ? 'off' : 'on')
      } else {
        return jsonResponse({ ok: false, error: `不支持的 action：${action}` }, 400)
      }

      if (!result) result = await runPlanScript(args)
      const listed = await runPlanScript(['list', '--json'])
      let data = {}
      try {
        data = JSON.parse(listed.stdout || '{}')
      } catch {
        data = {}
      }
      return jsonResponse({
        ok: true,
        message: result.stdout || '已保存',
        ...(result.stderr ? { hint: result.stderr } : {}),
        ...data,
      })
    } catch (error) {
      return jsonResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      }, 400)
    }
  })
  planWrite = task.catch(() => {})
  return task
}

/** 详解工坊：列出题库/计算题/详解源，并把 Markdown 排成 HTML。 */
function explainFileTitle(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    const title = text.match(/^\s*title\s*[:：]\s*(.+)$/im)
    if (title) return title[1].trim()
    const heading = text.match(/^#\s+(.+)$/m)
    if (heading) return heading[1].trim()
  } catch { /* 读不到就用文件名 */ }
  return path.basename(file, path.extname(file))
}

function explainFileSubject(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    const subject = text.match(/^\s*subject\s*[:：]\s*(.+)$/im)
    if (subject) return subject[1].trim()
    const quote = text.match(/^>\s*(?:科目|subject)\s*[:：]\s*(.+)$/im)
    if (quote) return quote[1].trim()
  } catch { /* 读不到就留空 */ }
  return ''
}

function listExplainSources() {
  const list = []
  for (const item of EXPLAIN_SOURCE_FILES) {
    const abs = path.join(WORKBENCH_ROOT, item.path)
    if (fs.existsSync(abs)) {
      list.push({ ...item, exists: true, size: fs.statSync(abs).size })
    }
  }
  try {
    if (fs.existsSync(EXPLAIN_SOURCE_DIR)) {
      const files = fs.readdirSync(EXPLAIN_SOURCE_DIR, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.md$/i.test(entry.name))
        .map((entry) => {
          const abs = path.join(EXPLAIN_SOURCE_DIR, entry.name)
          return {
            path: path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/'),
            title: explainFileTitle(abs),
            subject: explainFileSubject(abs),
            size: fs.statSync(abs).size,
          }
        })
        .sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
      list.push(...files)
    }
  } catch (error) {
    console.warn('[control-workbench] 读取详解源失败：', error)
  }
  return list
}

function listExplainOutputs() {
  const outputs = []
  try {
    if (fs.existsSync(EXPLAIN_DIR)) {
      const files = fs.readdirSync(EXPLAIN_DIR, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.html$/i.test(entry.name))
        .map((entry) => {
          const abs = path.join(EXPLAIN_DIR, entry.name)
          const stat = fs.statSync(abs)
          return {
            path: path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/'),
            title: path.basename(entry.name, '.html'),
            size: stat.size,
            mtime: stat.mtimeMs,
          }
        })
        .sort((a, b) => b.mtime - a.mtime)
        .slice(0, 20)
      outputs.push(...files)
    }
  } catch (error) {
    console.warn('[control-workbench] 读取详解输出失败：', error)
  }
  return outputs
}

function explainResourceUrl(rel) {
  // 前端在 dsh-app:// 页面里用相对地址取资源；绝对 http://dsh.internal 在渲染进程里不可达。
  return `${RESOURCE_ROUTE}?path=${encodeURIComponent(rel)}`
}

function isInsideDir(abs, dir) {
  const rel = path.relative(path.resolve(dir), path.resolve(abs))
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function handleExplainRequest(request) {
  if (request.method === 'GET') {
    return jsonResponse({
      ok: true,
      sources: listExplainSources(),
      outputs: listExplainOutputs().map((item) => ({
        ...item,
        url: explainResourceUrl(item.path, request),
      })),
    })
  }

  return (async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }

    const text = String(body?.text || '').trim()
    const title = String(body?.title || '').trim()
    const subject = String(body?.subject || '').trim()
    let sourceAbs = ''
    let sourceRel = ''

    if (String(body?.action || '') === 'delete') {
      const rel = String(body?.path || '').replace(/\\/g, '/').trim()
      const abs = path.resolve(WORKBENCH_ROOT, rel)
      if (!rel || !isInsideDir(abs, EXPLAIN_DIR) || path.dirname(abs) !== path.resolve(EXPLAIN_DIR) || !/\.html$/i.test(abs)) {
        return jsonResponse({ ok: false, error: '只能删除 06-笔记/详解 下生成的详解页' }, 400)
      }
      try {
        if (!fs.existsSync(abs)) return jsonResponse({ ok: false, error: '这个详解页已经不存在' }, 404)
        fs.unlinkSync(abs)
        return jsonResponse({
          ok: true,
          message: '详解页已删除（源 Markdown 保留）',
          path: path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/'),
        })
      } catch (error) {
        return jsonResponse({ ok: false, error: error && error.message ? error.message : String(error) }, 500)
      }
    }

    try {
      if (text) {
        fs.mkdirSync(EXPLAIN_SOURCE_DIR, { recursive: true })
        const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
        let name = `直接输入-${stamp}.md`
        let abs = path.join(EXPLAIN_SOURCE_DIR, name)
        let n = 2
        while (fs.existsSync(abs)) {
          name = `直接输入-${stamp}-${n}.md`
          abs = path.join(EXPLAIN_SOURCE_DIR, name)
          n += 1
        }
        fs.writeFileSync(abs, text, 'utf8')
        sourceAbs = abs
        sourceRel = path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')
      } else {
        sourceRel = String(body?.path || '').replace(/\\/g, '/').trim()
        if (!sourceRel || sourceRel.includes('\0') || sourceRel.startsWith('..')) {
          return jsonResponse({ ok: false, error: '请选择题目来源，或直接粘贴内容' }, 400)
        }
        sourceAbs = path.resolve(WORKBENCH_ROOT, sourceRel)
        const allowed = isInsideDir(sourceAbs, EXPLAIN_SOURCE_DIR) ||
          (isInsideDir(sourceAbs, TOOLS_DIR) && ['题库.md', '计算题.md'].includes(path.basename(sourceAbs)))
        if (!allowed) {
          return jsonResponse({ ok: false, error: '只允许转换题库、计算题或 06-笔记/详解源 下的 Markdown' }, 400)
        }
        if (!fs.existsSync(sourceAbs)) {
          return jsonResponse({ ok: false, error: `找不到来源：${sourceRel}` }, 404)
        }
      }

      fs.mkdirSync(EXPLAIN_DIR, { recursive: true })
      const baseName = path.basename(sourceAbs, path.extname(sourceAbs)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
      const outRel = `06-笔记/详解/${baseName}-详解.html`
      const outAbs = path.join(WORKBENCH_ROOT, outRel)
      const args = [sourceAbs, '--out', outAbs, '--json']
      if (title) args.push('--title', title)
      if (subject) args.push('--subject', subject)

      const result = await runPythonScript(EXPLAIN_SCRIPT, args, 8 * 1024 * 1024, 90000)
      let payload = {}
      try {
        payload = JSON.parse((result.stdout || '').split(/\r?\n/).filter(Boolean).pop() || '{}')
      } catch {
        payload = {}
      }
      if (!fs.existsSync(outAbs)) {
        return jsonResponse({ ok: false, error: result.stderr || '详解.py 没有生成 HTML' }, 500)
      }
      return jsonResponse({
        ok: true,
        message: `已生成 ${payload.questions || ''} 题的详解`,
        output: outRel.replace(/\\/g, '/'),
        url: explainResourceUrl(outRel, request),
        title: payload.title || title || baseName,
        subject: payload.subject || subject,
        questions: payload.questions || null,
        source: sourceRel,
        bytes: fs.statSync(outAbs).size,
      })
    } catch (error) {
      return jsonResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      }, 500)
    }
  })()
}

let ledgerWrite = Promise.resolve()
function handleLedgerRequest(request) {  const task = ledgerWrite.then(async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }
    const kind = String(body?.kind || '')
    try {
      let result
      if (kind === 'wrong') {
        const key = String(body?.key || '').trim()
        if (!key) return jsonResponse({ ok: false, error: '缺少错题 key，请刷新看板后重试' }, 400)
        result = await runPythonScript(WRONG_SCRIPT, ['remove', '--key', key])
      } else if (kind === 'review') {
        const topic = String(body?.topic || '').trim()
        if (!topic) return jsonResponse({ ok: false, error: '缺少复习项名称' }, 400)
        const args = ['remove', topic]
        const mode = String(body?.mode || '')
        if (mode === 'long' || mode === 'sprint') args.push('--mode', mode)
        result = await runPythonScript(REVIEW_SCRIPT, args)
      } else {
        return jsonResponse({ ok: false, error: `不支持的 kind：${kind}` }, 400)
      }
      // 台账已变，强制重算一次看板；下次面板刷新拿到新条目。
      dashCache = { at: 0, data: dashCache.data, error: null }
      await refreshDash(true)
      return jsonResponse({
        ok: true,
        message: result.stdout || '已删除',
        ...(result.stderr ? { hint: result.stderr } : {}),
      })
    } catch (error) {
      return jsonResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      }, 400)
    }
  })
  ledgerWrite = task.catch(() => {})
  return task
}

async function handleNotesGet(request) {
  let force = false
  try {
    force = new URL(request.url).searchParams.get('refresh') === '1'
  } catch { /* 解析失败按非强制 */ }
  await refreshNotes(force)
  const data = notesCache.data
  if (!data) {
    return jsonResponse({
      ok: false,
      error: notesCache.error || '还没有笔记索引',
      hint: '先跑 python 05-工具\\笔记.py build；面板点「刷新」也会自动跑。',
    })
  }
  return jsonResponse({
    ...data,
    served_at: new Date().toISOString(),
    stale: Boolean(notesCache.error),
    ...(notesCache.error ? { error: notesCache.error } : {}),
  })
}

let notesWrite = Promise.resolve()

function stripFrontmatter(text) {
  const source = String(text || '').replace(/\r\n/g, '\n')
  if (!source.startsWith('---\n')) return source
  const end = source.indexOf('\n---\n', 4)
  return end === -1 ? source : source.slice(end + 5).replace(/^\n+/, '')
}

/** 读取笔记 frontmatter 的少量标量字段；导入文件靠这几项找到附件。 */
function readFrontmatter(text) {
  const source = String(text || '').replace(/\r\n/g, '\n')
  if (!source.startsWith('---\n')) return {}
  const end = source.indexOf('\n---\n', 4)
  if (end === -1) return {}
  const data = {}
  for (const line of source.slice(4, end).split('\n')) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!match) continue
    let value = match[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      try { value = JSON.parse(value) } catch { value = value.slice(1, -1) }
    }
    data[match[1]] = value
  }
  return data
}

function stampNow() {
  const d = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

function safeFileName(name) {
  const base = path.basename(String(name || 'file')).normalize('NFKC')
  return (base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim() || 'file').slice(0, 96)
}

function yamlValue(value) {
  return JSON.stringify(String(value ?? '').replace(/\r?\n/g, ' '))
}

function fileMime(name) {
  const ext = path.extname(String(name || '')).toLowerCase()
  return {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
  }[ext] || 'application/octet-stream'
}

function fileResponse(buffer, name) {
  return new Response(buffer, {
    status: 200,
    headers: {
      'content-type': fileMime(name),
      'content-length': String(buffer.length),
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(path.basename(name))}`,
      'cache-control': 'no-store',
    },
  })
}

/* ── 网课：视频库 / 分类 / 历史 / 笔记 ───────────────────────────────── */

function videoMime(name) {
  return {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.ogg': 'video/ogg',
    '.ogv': 'video/ogg',
    '.mov': 'video/quicktime',
  }[path.extname(String(name || '')).toLowerCase()] || 'application/octet-stream'
}

function defaultVideoCategories() {
  const names = ['未分类', '其他']
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(TOOLS_DIR, '科目配置.json'), 'utf8'))
    for (const item of [...(cfg.long || []), ...(cfg.sprint || [])]) {
      if (item && item.name) names.push(String(item.name))
    }
  } catch { /* 科目配置缺失时只用默认分类 */ }
  return [...new Set(names)]
}

function normalizeVideoMarkers(value) {
  const list = Array.isArray(value) ? value : []
  return list.map((item, index) => {
    const time = Number(item && item.time)
    if (!Number.isFinite(time) || time < 0) return null
    const label = String((item && item.label) || '').trim().slice(0, 80)
    return {
      id: String((item && item.id) || `m-${Date.now().toString(36)}-${index}`).trim(),
      time,
      label: label || `节点 ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`,
      created_at: String((item && item.created_at) || ''),
    }
  }).filter(Boolean).sort((a, b) => a.time - b.time)
}

function normalizeVideoRecord(item) {
  if (!item || typeof item !== 'object') return null
  const id = String(item.id || '').trim()
  if (!id) return null
  const source = item.source === 'url' ? 'url' : 'local'
  return {
    id,
    title: String(item.title || '未命名网课').trim() || '未命名网课',
    category: String(item.category || '未分类').trim() || '未分类',
    source,
    path: String(item.path || '').replace(/\\/g, '/'),
    url: String(item.url || '').trim(),
    notes: String(item.notes || ''),
    markers: normalizeVideoMarkers(item.markers),
    subtitle: String(item.subtitle || '').replace(/\\/g, '/'),
    subtitle_name: String(item.subtitle_name || '').trim(),
    duration: Number(item.duration) || 0,
    created_at: String(item.created_at || ''),
    updated_at: String(item.updated_at || ''),
  }
}

function readVideoLibrary() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(VIDEO_LIBRARY_FILE, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.warn('[control-workbench] 读取网课库失败：', error)
  }
  const videos = (Array.isArray(raw.videos) ? raw.videos : [])
    .map(normalizeVideoRecord)
    .filter(Boolean)
  // 分类以库里的 categories 为准；旧库没有这个字段时才用科目配置初始化。
  const stored = Array.isArray(raw.categories)
    ? raw.categories.map((x) => String(x || '').trim()).filter(Boolean)
    : defaultVideoCategories()
  const categories = [...new Set([
    ...stored,
    ...videos.map((item) => item.category),
    '未分类',
  ].filter(Boolean))]
  return { version: 1, updated_at: raw.updated_at || null, categories, videos }
}

function readVideoHistory() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(VIDEO_HISTORY_FILE, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.warn('[control-workbench] 读取网课历史失败：', error)
  }
  const items = raw && typeof raw.items === 'object' && raw.items ? raw.items : {}
  return { version: 1, updated_at: raw.updated_at || null, items }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${Math.random().toString(16).slice(2, 8)}`
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    fs.renameSync(tmp, file)
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }) } catch { /* ignore */ }
    throw error
  }
}

function saveVideoLibrary(lib) {
  const next = {
    version: 1,
    updated_at: new Date().toISOString(),
    categories: [...new Set((lib.categories || []).map((x) => String(x || '').trim()).filter(Boolean))],
    videos: (lib.videos || []).map(normalizeVideoRecord).filter(Boolean),
  }
  writeJsonAtomic(VIDEO_LIBRARY_FILE, next)
  return next
}

function saveVideoHistory(history) {
  const next = {
    version: 1,
    updated_at: new Date().toISOString(),
    items: history.items && typeof history.items === 'object' ? history.items : {},
  }
  writeJsonAtomic(VIDEO_HISTORY_FILE, next)
  return next
}

// ── v0.59.0：一键配置（引导式问答 → 一次写入各模块）
// 2.0（本机迭代）：一键配置不再直接覆盖工作台「基本设置」，而是作为独立方案写入
//   05-工具/一键配置方案.json：
//   · 首次应用前备份 6 个配置文件的原文（baseline）；重跑始终从 baseline 重建，不累积；
//   · POST {action:'clear'} 一键清除：按 baseline 原样写回（原本不存在的删掉），
//     并删除本方案导入时拷贝进网课库的视频与字幕，清理观看历史里失效的记录；
//   · 网课文件夹一键导入：POST {action:'preview-import'} 预检；profile.video.folder 正式导入；
//   · 支持每周课程表 courses 与考试时间 examTime。
const SUBJECT_CONFIG_FILE = path.join(TOOLS_DIR, '科目配置.json')
const PLAN_CONFIG_FILE = path.join(TOOLS_DIR, '规划配置.json')
const QUICK_SETUP_PLAN_FILE = path.join(TOOLS_DIR, '一键配置方案.json')
const QUICK_SETUP_FORMAT = 'control-workbench-quick-setup'
const QUICK_SETUP_ROUTE = '/api/control-workbench/quick-setup'
const QUICK_SETUP_MAX_SUBJECTS = 12
const QUICK_SETUP_VIDEO_SCAN_MAX = 300
const QUICK_SETUP_VIDEO_FOLDER_MAX = 260
const QUICK_SETUP_FOCUS_MIN = 5
const QUICK_SETUP_FOCUS_MAX = 180
// 网课网址导入：单个视频链接最多导入的分 P 数、链接数量上限（客户端草稿 + 本次提交合计）
const QUICK_SETUP_URL_MAX_PARTS = 12
const QUICK_SETUP_URL_MAX = 10
const QUICK_SETUP_URL_FILE_MAX = 240
// AI 找课选入方案的在线 B 站课程上限
const QUICK_SETUP_ONLINE_MAX = 20
const QUICK_SETUP_GOALS = ['kaoyan', 'final', 'cert', 'self']
const QUICK_SETUP_GOAL_LABELS = { kaoyan: '考研', final: '期末', cert: '证书', self: '自学' }
// 自定义学习目标：id 由客户端生成（custom-xxxx），阶段名回退到通用四段
const QUICK_SETUP_CUSTOM_GOAL_RE = /^custom-[a-z0-9]{4,16}$/
const QUICK_SETUP_CUSTOM_PHASE_NAMES = ['基础', '强化', '冲刺', '模考']
function quickSetupIsGoal(value) {
  const goal = String(value || '')
  return QUICK_SETUP_GOALS.includes(goal) || QUICK_SETUP_CUSTOM_GOAL_RE.test(goal)
}
function quickSetupIsPresetGoal(value) {
  return QUICK_SETUP_GOALS.includes(String(value || ''))
}
/** 专注时长：5–180 的整数分钟（默认 45）。 */
function quickSetupFocusMinutes(value, fallback) {
  const n = Number(value)
  if (Number.isInteger(n) && n >= QUICK_SETUP_FOCUS_MIN && n <= QUICK_SETUP_FOCUS_MAX) return n
  return fallback === undefined ? 45 : fallback
}
const QUICK_SETUP_REST_DAYS = ['sunday', 'saturday-sunday', 'none']
// 模块分类：模块步按分类分组展示；分类仅用于界面组织与说明
const QUICK_SETUP_MODULE_CATS = [
  { id: 'core', label: '学习主线', hint: '看板、每日学习与课表日历' },
  { id: 'content', label: '内容与资源', hint: '科目清单、学习资源与网课库' },
  { id: 'habit', label: '效率与习惯', hint: '便签墙与沉浸学习' },
]
const QUICK_SETUP_MODULES = [
  { id: 'dashboard', cat: 'core', label: '学习看板', hint: '考试倒数、阶段进度与今日目标' },
  { id: 'daily', cat: 'core', label: '每日学习', hint: '每日目标分钟、每周容量与学习模式' },
  { id: 'schedule', cat: 'core', label: '课表日历 · 考试与阶段待办', hint: '写入考试日与阶段切换待办；学期课表与已有课程保持不动' },
  { id: 'resources', cat: 'content', label: '学习资源', hint: '科目清单、每周时长与资源面板默认分类' },
  { id: 'course', cat: 'content', label: '网课', hint: '按科目重建分类，可从本机文件夹、B 站等网址导入，或用 AI 找课选入在线课程' },
  { id: 'vibe', cat: 'content', label: 'Vibe 学习', hint: '设置每日微课目标、先复述再完成与自动下一节（进度与偏好保存在本机）' },
  { id: 'sticky', cat: 'habit', label: '便签墙', hint: '生成 3 张起步便签' },
  { id: 'immersive', cat: 'habit', label: '沉浸学习', hint: '默认专注时长与自动轮换' },
]
const QUICK_SETUP_RESOURCE_VIEWS = ['maps', 'sims', 'quiz', 'calc', 'formula', 'tools', 'notes', 'papers']
const QUICK_SETUP_RESOURCE_MODES = ['grid', 'list', 'graph']
const QUICK_SETUP_RESOURCE_SORTS = ['recommended', 'recent', 'title']
const QUICK_SETUP_VIDEO_RATES = [1, 1.25, 1.5, 1.75, 2]
const QUICK_SETUP_SEGMENTS = [2, 3, 4]
const QUICK_SETUP_SUBJECT_PRESETS = [
  '数学一', '英语一', '政治', '专业课', '自动控制原理', '测控基础',
  '信号与系统', '工程力学', '模拟电子技术', '数字电子技术', '大学物理', '线性代数',
  '概率论与数理统计', '数据结构', '计算机网络', '操作系统',
]
const QUICK_SETUP_DAILY_PRESETS = [60, 90, 120, 180, 240, 300]
const QUICK_SETUP_PHASE_NAMES = {
  kaoyan: ['基础', '强化', '冲刺', '模考'],
  final: ['打基础', '强化刷题', '考前冲刺', '模拟'],
  cert: ['入门', '系统学习', '专题突破', '冲刺模考'],
  self: ['入门', '主线', '巩固', '拓展'],
}
const QUICK_SETUP_ID = 'quick-setup'
const QUICK_SETUP_BASELINE_FILES = [
  { key: 'subject', label: '科目配置.json', file: SUBJECT_CONFIG_FILE },
  { key: 'plan', label: '规划配置.json', file: PLAN_CONFIG_FILE },
  { key: 'schedule', label: '课表日历.json', file: SCHEDULE_CALENDAR_FILE },
  { key: 'notes', label: '工作台便签.json', file: STICKY_NOTES_FILE },
  { key: 'video', label: '网课库.json', file: VIDEO_LIBRARY_FILE },
  { key: 'mode', label: '学习模式.json', file: MODE_FILE },
]
const QUICK_SETUP_SKIP_DIRS = new Set(['字幕', 'subtitles', 'subtitle', 'node_modules', '$recycle.bin', 'system volume information'])

function quickSetupText(value, max) {
  const text = String(value === undefined || value === null ? '' : value).replace(/\s+/g, ' ').trim()
  return text.slice(0, max)
}

/** 从 B 站链接 / bvid 里取标准 BV 号；取不到返回空串。 */
function quickSetupBiliBvid(value) {
  const m = String(value === undefined || value === null ? '' : value).match(/BV[0-9A-Za-z]{10}/)
  return m ? m[0] : ''
}

/** 网课条目的去重身份：优先 BV 号，其次规范化后的在线链接。 */
function quickSetupVideoIdentityKey(item) {
  if (!item || typeof item !== 'object') return ''
  const bvid = quickSetupBiliBvid(item.bvid || item.url || '')
  if (bvid) return `bv:${bvid.toLowerCase()}`
  const url = String(item.url || '').trim().replace(/\/+$/, '').toLowerCase()
  return url ? `url:${url}` : ''
}

function quickSetupIsoDate(value) {
  return validScheduleDate(value)
}

function quickSetupTodayIso() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function quickSetupAddDays(iso, days) {
  const base = quickSetupIsoDate(iso)
  if (!base) return ''
  const [y, m, d] = base.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + Math.round(Number(days) || 0))
  const pad = (n) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

function quickSetupDaysBetween(fromIso, toIso) {
  const from = quickSetupIsoDate(fromIso)
  const to = quickSetupIsoDate(toIso)
  if (!from || !to) return 0
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

function quickSetupRestDays(restDay) {
  if (restDay === 'saturday-sunday') return 2
  if (restDay === 'none') return 0
  return 1
}

/** 从考试日倒推阶段窗口；没有考试日时按 segments × 4 周排。纯函数，客户端预览使用同一算法。 */
function quickSetupPhases(options) {
  const opts = options && typeof options === 'object' ? options : {}
  const goal = quickSetupIsGoal(opts.goal) ? String(opts.goal) : 'kaoyan'
  const today = quickSetupIsoDate(opts.today) || quickSetupTodayIso()
  const exam = quickSetupIsoDate(opts.examDate)
  const segments = QUICK_SETUP_SEGMENTS.includes(Number(opts.segments)) ? Number(opts.segments) : 3
  const names = QUICK_SETUP_PHASE_NAMES[goal]
    || (QUICK_SETUP_CUSTOM_GOAL_RE.test(goal) ? QUICK_SETUP_CUSTOM_PHASE_NAMES : QUICK_SETUP_PHASE_NAMES.kaoyan)
  const spanDays = exam ? quickSetupDaysBetween(today, exam) : segments * 28
  const totalWeeks = Math.max(segments, Math.ceil(Math.max(1, spanDays) / 7))
  const baseWeeks = Math.floor(totalWeeks / segments)
  const extra = totalWeeks - baseWeeks * segments
  const out = []
  let cursor = today
  for (let i = 0; i < segments; i += 1) {
    const weeks = baseWeeks + (i >= segments - extra ? 1 : 0)
    const start = cursor
    const end = quickSetupAddDays(start, weeks * 7 - 1)
    out.push({ id: `p${i + 1}`, name: names[i] || `阶段 ${i + 1}`, weeks, start, end })
    cursor = quickSetupAddDays(end, 1)
  }
  if (exam && out.length) {
    const last = out[out.length - 1]
    if (last.start > exam) {
      // 考试日比分段数还近：按天均分，末段正好收在考试日
      const totalDays = Math.max(segments, quickSetupDaysBetween(today, exam))
      const perDay = Math.floor(totalDays / segments)
      const remDays = totalDays - perDay * segments
      let dayCursor = today
      for (let i = 0; i < segments; i += 1) {
        const days = perDay + (i >= segments - remDays ? 1 : 0)
        const start = dayCursor
        const end = quickSetupAddDays(start, days - 1)
        out[i] = { ...out[i], weeks: Math.max(1, Math.round(days / 7)), start, end }
        dayCursor = quickSetupAddDays(end, 1)
      }
      out[out.length - 1].end = exam
    } else if (last.end > exam) {
      last.end = exam
    }
  }
  return out
}

function quickSetupNormalizeSubject(raw, index, fallbackHours) {
  const src = raw && typeof raw === 'object' ? raw : { name: raw }
  const name = quickSetupText(src.name, 20)
  if (!name) return { error: `第 ${index + 1} 门科目名称不能为空` }
  const rawHours = Number(src.hours)
  const hours = Number.isFinite(rawHours)
    ? Math.max(0, Math.min(40, Math.round(rawHours * 2) / 2))
    : fallbackHours
  return { value: { name, hours_per_week: hours } }
}

function quickSetupSlug(name, used) {
  const base = Buffer.from(String(name), 'utf8').toString('hex').slice(0, 8)
  let id = `s-${base}`
  let n = 2
  while (used.has(id)) {
    id = `s-${base}-${n}`
    n += 1
  }
  used.add(id)
  return id
}

/** 每周课程一行：星期 1–7（周一=1）、节次 1–12、周次 1–SCHEDULE_WEEK_MAX。 */
function quickSetupNormalizeCourse(raw, index) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const name = quickSetupText(src.name, 30)
  if (!name) return { error: `第 ${index + 1} 门课的名称不能为空` }
  const weekday = Number(src.weekday)
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return { error: `「${name}」的星期必须是 1–7（1 为周一）` }
  const startPeriod = Number(src.startPeriod !== undefined ? src.startPeriod : src.start_period)
  const endRaw = src.endPeriod !== undefined ? src.endPeriod : src.end_period
  const endPeriod = Number(endRaw === undefined || endRaw === '' ? startPeriod : endRaw)
  if (!Number.isInteger(startPeriod) || !Number.isInteger(endPeriod) || startPeriod < 1 || endPeriod > 12 || startPeriod > endPeriod) {
    return { error: `「${name}」的节次需在 1–12 之间，且开始节次不能晚于结束节次` }
  }
  const weekStartRaw = src.weekStart !== undefined ? src.weekStart : src.week_start
  const weekEndRaw = src.weekEnd !== undefined ? src.weekEnd : src.week_end
  const weekStart = weekStartRaw === undefined || weekStartRaw === '' ? 1 : Number(weekStartRaw)
  const weekEnd = weekEndRaw === undefined || weekEndRaw === '' ? Math.max(weekStart, 16) : Number(weekEndRaw)
  if (!Number.isInteger(weekStart) || !Number.isInteger(weekEnd) || weekStart < 1 || weekEnd > SCHEDULE_WEEK_MAX || weekStart > weekEnd) {
    return { error: `「${name}」的周次需在 1–${SCHEDULE_WEEK_MAX} 之间，且起始周不能晚于结束周` }
  }
  const parityRaw = String(src.weekParity !== undefined ? src.weekParity : (src.week_parity || 'all'))
  return {
    value: {
      id: `qs_c_${index + 1}`,
      name,
      weekday,
      start_period: startPeriod,
      end_period: endPeriod,
      location: quickSetupText(src.location, 30),
      teacher: quickSetupText(src.teacher, 20),
      week_start: weekStart,
      week_end: weekEnd,
      week_parity: SCHEDULE_PARITIES.has(parityRaw) ? parityRaw : 'all',
      note: '',
    },
  }
}

// v0.64：一键配置询问模式的需求画像白名单与清洗（与客户端 quickSetupNormalizeInquiry 保持一致）
const QUICK_SETUP_INQUIRY_IDS = {
  painPoints: ['daily-plan', 'goal-vague', 'time-short', 'weak-foundation', 'messy-materials', 'forget', 'procrastinate', 'exam-pressure'],
  baselines: ['zero', 'read', 'round', 'sprint', 'unknown'],
  timePrefs: ['morning', 'afternoon', 'evening', 'flex'],
  mustHave: ['plan', 'review', 'schedule', 'video', 'resources', 'focus', 'notes'],
  videoNeeds: ['none', 'url', 'folder', 'have'],
  // v0.66：目标任务专属问题答案白名单（与客户端 targets 问题一致）
  targetFields: {
    ky_school: { type: 'text' },
    ky_math: { type: 'single', options: ['just', 'round', 'done', 'no_math'] },
    ky_stage: { type: 'single', options: ['none', 'book', 'round', 'sprint'] },
    ky_weak: { type: 'multi', options: ['math', 'english', 'politics', 'concept', 'calc', 'paper'], max: 3 },
    fn_course: { type: 'single', options: ['1-2', '3-4', '5+'] },
    fn_format: { type: 'single', options: ['closed', 'open', 'project', 'lab'] },
    fn_target: { type: 'single', options: ['pass', 'good', 'high', 'top'] },
    fn_weak: { type: 'multi', options: ['concept', 'calc', 'proof', 'choice', 'lab'], max: 3 },
    ct_name: { type: 'text' },
    ct_level: { type: 'single', options: ['start', 'near', 'pass', 'untested'] },
    ct_weak: { type: 'multi', options: ['basic', 'choice', 'subjective', 'calc', 'case', 'english'], max: 3 },
    ct_mock: { type: 'single', options: ['1', '2-3', '4+', 'chapter'] },
    sf_topic: { type: 'text' },
    sf_motive: { type: 'single', options: ['interest', 'research', 'work', 'foundation'] },
    sf_output: { type: 'single', options: ['solve', 'project', 'notes', 'teach'] },
    sf_pace: { type: 'single', options: ['light', 'normal', 'high', 'flex'] },
    cu_desc: { type: 'text' },
    cu_deadline: { type: 'single', options: ['fixed', 'phase', 'none'] },
    cu_focus: { type: 'multi', options: ['foundation', 'score', 'project', 'habit'], max: 3 },
  },
}
function normalizeQuickSetupInquiry(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const pick = (value, list) => (list.includes(String(value || '')) ? String(value) : '')
  const pickList = (value, list, max) => {
    const out = []
    if (!Array.isArray(value)) return out
    for (const item of value) {
      const id = String(item || '').trim()
      if (!id || !list.includes(id) || out.includes(id)) continue
      out.push(id)
      if (out.length >= max) break
    }
    return out
  }
  const weakSubjects = []
  if (Array.isArray(src.weakSubjects)) {
    for (const item of src.weakSubjects) {
      const name = quickSetupText(item, 20)
      if (name && !weakSubjects.includes(name)) weakSubjects.push(name)
      if (weakSubjects.length >= QUICK_SETUP_MAX_SUBJECTS) break
    }
  }
  // v0.66：清洗目标任务专属问题答案，只保留各目标白名单字段
  const targetAnswers = {}
  const rawTarget = src.targetAnswers && typeof src.targetAnswers === 'object' && !Array.isArray(src.targetAnswers)
    ? src.targetAnswers
    : {}
  for (const id of Object.keys(QUICK_SETUP_INQUIRY_IDS.targetFields)) {
    const spec = QUICK_SETUP_INQUIRY_IDS.targetFields[id]
    const value = rawTarget[id]
    if (spec.type === 'text') {
      const text = quickSetupText(value, 120).replace(/[<>]/g, '')
      if (text) targetAnswers[id] = text
    } else if (spec.type === 'single') {
      const picked = pick(value, spec.options)
      if (picked) targetAnswers[id] = picked
    } else if (spec.type === 'multi') {
      const list = pickList(value, spec.options, spec.max || 3)
      if (list.length) targetAnswers[id] = list
    }
  }
  return {
    coreNeed: quickSetupText(src.coreNeed, 280),
    painPoints: pickList(src.painPoints, QUICK_SETUP_INQUIRY_IDS.painPoints, 8),
    outcome: quickSetupText(src.outcome, 60),
    baseline: pick(src.baseline, QUICK_SETUP_INQUIRY_IDS.baselines),
    weakSubjects,
    timePref: pick(src.timePref, QUICK_SETUP_INQUIRY_IDS.timePrefs),
    mustHave: pickList(src.mustHave, QUICK_SETUP_INQUIRY_IDS.mustHave, 7),
    videoNeed: pick(src.videoNeed, QUICK_SETUP_INQUIRY_IDS.videoNeeds),
    notes: quickSetupText(src.notes, 200),
    examConfirmed: src.examConfirmed === true,
    targetAnswers,
  }
}

/** 归一化向导结果；返回 { error } 或 { value }。 */
function normalizeQuickSetupProfile(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const goalRaw = String(src.goal === undefined || src.goal === null ? '' : src.goal).trim()
  const goal = quickSetupIsGoal(goalRaw) ? goalRaw : 'kaoyan'
  // 自定义目标：沿用客户端传来的目标名（≤8 字）；内置目标用固定名称
  const goalLabel = QUICK_SETUP_GOAL_LABELS[goal]
    || (QUICK_SETUP_CUSTOM_GOAL_RE.test(goal) ? quickSetupText(src.goalLabel, 8).replace(/[<>]/g, '') : '') || '自定义'
  const goalName = quickSetupText(src.goalName, 24) || `${goalLabel}计划`
  // 附加目标（多选）：最多 3 个，去重并排除主目标；自定义目标的显示名随附在 extraGoalLabels
  const extraGoals = []
  const rawExtraGoals = Array.isArray(src.extraGoals) ? src.extraGoals : []
  for (const item of rawExtraGoals) {
    const id = String(item || '').trim()
    if (id && id !== goal && quickSetupIsGoal(id) && !extraGoals.includes(id)) extraGoals.push(id)
    if (extraGoals.length >= 3) break
  }
  const extraGoalLabels = {}
  if (extraGoals.length && src.extraGoalLabels && typeof src.extraGoalLabels === 'object' && !Array.isArray(src.extraGoalLabels)) {
    for (const id of extraGoals) {
      if (QUICK_SETUP_CUSTOM_GOAL_RE.test(id)) {
        const label = quickSetupText(src.extraGoalLabels[id], 8).replace(/[<>]/g, '')
        if (label) extraGoalLabels[id] = label
      }
    }
  }
  const examDate = quickSetupIsoDate(src.examDate)
  const today = quickSetupTodayIso()
  if (src.examDate && !examDate) return { error: '考试日期必须是合法的 YYYY-MM-DD' }
  if (examDate && examDate < today) return { error: '考试日期不能早于今天' }
  const examTimeRaw = String(src.examTime === undefined || src.examTime === null ? '' : src.examTime).trim()
  const examTime = SCHEDULE_TIME_RE.test(examTimeRaw) ? examTimeRaw : '08:30'

  const rawDaily = Number(src.dailyMinutes)
  const dailyMinutes = Number.isFinite(rawDaily) ? Math.max(15, Math.min(720, Math.round(rawDaily / 5) * 5)) : 180
  const restDay = QUICK_SETUP_REST_DAYS.includes(String(src.restDay)) ? String(src.restDay) : 'sunday'
  const segments = QUICK_SETUP_SEGMENTS.includes(Number(src.segments)) ? Number(src.segments) : 3
  const studyDays = 7 - quickSetupRestDays(restDay)
  const weeklyHours = Math.max(1, Math.round((dailyMinutes * studyDays) / 60 * 2) / 2)

  const rawSubjects = Array.isArray(src.subjects) ? src.subjects : []
  if (!rawSubjects.length) return { error: '至少选择或添加 1 门科目' }
  if (rawSubjects.length > QUICK_SETUP_MAX_SUBJECTS) return { error: `科目最多 ${QUICK_SETUP_MAX_SUBJECTS} 门` }
  const fallbackHours = Math.max(1, Math.round((weeklyHours / rawSubjects.length) * 2) / 2)
  const seen = new Set()
  const usedIds = new Set()
  const subjects = []
  for (let i = 0; i < rawSubjects.length; i += 1) {
    const item = quickSetupNormalizeSubject(rawSubjects[i], i, fallbackHours)
    if (item.error) return { error: item.error }
    const key = item.value.name.toLowerCase()
    if (seen.has(key)) return { error: `科目「${item.value.name}」重复了` }
    seen.add(key)
    subjects.push({ id: quickSetupSlug(item.value.name, usedIds), name: item.value.name, hours_per_week: item.value.hours_per_week })
  }

  const primaryRaw = quickSetupText(src.primarySubject, 20)
  const primarySubject = subjects.some((s) => s.name === primaryRaw) ? primaryRaw : subjects[0].name

  // 学期课表不再由一键配置写入：schedule 只追加考试日与阶段待办，semester / courses 保持原样
  const modulesRaw = Array.isArray(src.modules) ? src.modules : QUICK_SETUP_MODULES.map((m) => m.id)
  const moduleIds = QUICK_SETUP_MODULES.map((m) => m.id)
  const modules = []
  for (const id of modulesRaw) {
    const key = String(id || '').trim()
    if (moduleIds.includes(key) && !modules.includes(key)) modules.push(key)
  }
  if (!modules.length) return { error: '至少启用 1 个模块' }

  const mode = src.mode === 'free' ? 'free' : 'plan'
  const autoPlan = src.autoPlan === true
  const focusMinutes = quickSetupFocusMinutes(src.focusMinutes, 45)
  const resourcesSrc = src.resources && typeof src.resources === 'object' ? src.resources : {}
  // 默认资源分类多选：views 为有序数组（首个即默认进入的视图），无效项丢弃；view 与之对齐
  const resourceViews = []
  if (Array.isArray(resourcesSrc.views)) {
    for (const item of resourcesSrc.views) {
      const id = String(item || '')
      if (QUICK_SETUP_RESOURCE_VIEWS.includes(id) && !resourceViews.includes(id)) resourceViews.push(id)
    }
  }
  const resourceViewRaw = String(resourcesSrc.view || '')
  const resourceView = QUICK_SETUP_RESOURCE_VIEWS.includes(resourceViewRaw) ? resourceViewRaw : (resourceViews[0] || 'maps')
  const orderedViews = [resourceView].concat(resourceViews.filter((id) => id !== resourceView))
  resourceViews.length = 0
  resourceViews.push(...orderedViews)
  const resources = {
    view: resourceView,
    views: resourceViews,
    mode: QUICK_SETUP_RESOURCE_MODES.includes(String(resourcesSrc.mode)) ? String(resourcesSrc.mode) : 'grid',
    sort: QUICK_SETUP_RESOURCE_SORTS.includes(String(resourcesSrc.sort)) ? String(resourcesSrc.sort) : 'recommended',
  }
  const videoSrc = src.video && typeof src.video === 'object' ? src.video : {}
  const videoFolderRaw = videoSrc.folder === undefined || videoSrc.folder === null ? '' : videoSrc.folder
  if (typeof videoFolderRaw !== 'string' && typeof videoFolderRaw !== 'number') return { error: '网课位置必须是文本路径' }
  const videoFolder = quickSetupText(videoFolderRaw, QUICK_SETUP_VIDEO_FOLDER_MAX)
  if (String(videoFolderRaw).trim().length > QUICK_SETUP_VIDEO_FOLDER_MAX) return { error: `网课文件夹路径最多 ${QUICK_SETUP_VIDEO_FOLDER_MAX} 个字符` }
  const videoCategory = quickSetupText(videoSrc.category, 20)
  if (videoCategory === '全部') return { error: '网课分类不能命名为「全部」（这是保留字）' }
  // 网课分类的隐藏与重命名（客户端本地对内置分类做可编辑/可删除时的同步）：只收集合法项，忽略「全部」「未分类」
  const videoHiddenCategories = []
  if (Array.isArray(videoSrc.hiddenCategories)) {
    for (const item of videoSrc.hiddenCategories) {
      const name = quickSetupText(item, 20)
      if (name && name !== '全部' && name !== '未分类' && !videoHiddenCategories.includes(name)) videoHiddenCategories.push(name)
      if (videoHiddenCategories.length >= 30) break
    }
  }
  const videoCategoryAliases = {}
  if (videoSrc.categoryAliases && typeof videoSrc.categoryAliases === 'object' && !Array.isArray(videoSrc.categoryAliases)) {
    for (const [fromRaw, toRaw] of Object.entries(videoSrc.categoryAliases).slice(0, 30)) {
      const from = quickSetupText(fromRaw, 20)
      const to = quickSetupText(toRaw, 20)
      if (!from || !to || from === to || from === '全部' || to === '全部' || to === '未分类') continue
      videoCategoryAliases[from] = to
    }
  }
  // 网址导入已落到网课库的文件（相对 WORKBENCH_ROOT），用于 apply 时登记视频记录并在清除时删除
  const videoUrlFiles = []
  if (Array.isArray(videoSrc.urlFiles)) {
    for (const item of videoSrc.urlFiles) {
      if (typeof item !== 'string') continue
      const rel = item.replace(/\\/g, '/').trim()
      if (!rel || rel.length > QUICK_SETUP_URL_FILE_MAX || rel.includes('..') || !/^06-笔记\/网课\/.+\.(mp4|m4v|webm|mov|mkv)$/i.test(rel)) continue
      if (!videoUrlFiles.includes(rel)) videoUrlFiles.push(rel)
      if (videoUrlFiles.length >= 300) break
    }
  }
  // 网址导入中确实由本次下载新建的文件（不含复用到的已有文件）；清除方案时只删除这些归属文件
  const videoUrlOwnedFiles = []
  if (Array.isArray(videoSrc.urlOwnedFiles)) {
    for (const item of videoSrc.urlOwnedFiles) {
      if (typeof item !== 'string') continue
      const rel = item.replace(/\\/g, '/').trim()
      if (!rel || rel.length > QUICK_SETUP_URL_FILE_MAX || rel.includes('..') || !/^06-笔记\/网课\/.+\.(mp4|m4v|webm|mov|mkv)$/i.test(rel)) continue
      if (!videoUrlFiles.includes(rel)) continue
      if (!videoUrlOwnedFiles.includes(rel)) videoUrlOwnedFiles.push(rel)
      if (videoUrlOwnedFiles.length >= 300) break
    }
  }
  // AI 找课选入方案的在线 B 站课程：只接受标准 BV 号，统一成 bilibili 视频链接；不下载本地文件
  const videoOnlineVideos = []
  if (Array.isArray(videoSrc.onlineVideos)) {
    const seenOnline = new Set()
    for (const item of videoSrc.onlineVideos) {
      if (videoOnlineVideos.length >= QUICK_SETUP_ONLINE_MAX) break
      if (!item || typeof item !== 'object') continue
      const bvid = quickSetupBiliBvid(item.bvid || item.url || '')
      if (!bvid) continue
      const key = `bv:${bvid.toLowerCase()}`
      if (seenOnline.has(key)) continue
      seenOnline.add(key)
      const url = `https://www.bilibili.com/video/${bvid}`
      const title = quickSetupText(String(item.title || '').replace(/<[^>]*>/g, ''), 120).replace(/[<>]/g, '') || `B 站网课 ${bvid}`
      const author = quickSetupText(String(item.author || '').replace(/<[^>]*>/g, ''), 60).replace(/[<>]/g, '')
      const onlineCategory = quickSetupText(item.category, 20)
      const durationSeconds = Math.max(0, Math.round(Number(item.duration_seconds) || 0))
      const play = Math.max(0, Math.round(Number(item.play) || 0))
      videoOnlineVideos.push({
        bvid,
        url,
        title,
        author,
        category: onlineCategory === '全部' ? '' : onlineCategory,
        duration_seconds: durationSeconds,
        play,
      })
    }
  }
  const video = {
    rate: QUICK_SETUP_VIDEO_RATES.includes(Number(videoSrc.rate)) ? Number(videoSrc.rate) : 1,
    dailyMinutes: quickSetupVideoGoalMinutes(videoSrc.dailyMinutes, 5, 360, 30),
    weeklyMinutes: quickSetupVideoGoalMinutes(videoSrc.weeklyMinutes, 20, 2520, 180),
    subtitle: videoSrc.subtitle !== false,
    autoplay: videoSrc.autoplay !== false,
    background: videoSrc.background === true,
    folder: videoFolder,
    category: videoCategory,
    hiddenCategories: videoHiddenCategories,
    categoryAliases: videoCategoryAliases,
    urlFiles: videoUrlFiles,
    urlOwnedFiles: videoUrlOwnedFiles,
    onlineVideos: videoOnlineVideos,
  }
  const phases = quickSetupPhases({ goal, today, examDate, segments })
  const inquiry = normalizeQuickSetupInquiry(src.inquiry)

  return {
    value: {
      goal,
      goalLabel,
      goalName,
      extraGoals,
      extraGoalLabels,
      examDate,
      examTime,
      today,
      dailyMinutes,
      restDay,
      segments,
      studyDays,
      weeklyHours,
      subjects,
      primarySubject,
      modules,
      mode,
      autoPlan,
      focusMinutes,
      resources,
      video,
      phases,
      inquiry,
    },
  }
}

function readJsonFileStrict(file, label) {
  let raw
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return { ok: true, exists: false, value: null, raw: null }
    return { ok: false, error: `读取${label}失败：${error && error.message ? error.message : error}` }
  }
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: `${label}结构异常：顶层必须是对象` }
    }
    return { ok: true, exists: true, value, raw }
  } catch (error) {
    return { ok: false, error: `${label}不是合法 JSON：${error && error.message ? error.message : error}` }
  }
}

/** 读一键配置方案文件（不存在 / 格式不符都返回空，不抛错）。 */
function readQuickSetupPlanDoc() {
  const file = readJsonFileStrict(QUICK_SETUP_PLAN_FILE, '一键配置方案')
  if (!file.ok) return { ok: false, error: file.error, exists: file.exists === true, doc: null, raw: file.raw || null }
  const doc = file.exists && file.value && file.value.format === QUICK_SETUP_FORMAT && file.value.profile && typeof file.value.profile === 'object'
    ? file.value
    : null
  return { ok: true, exists: file.exists === true, doc, raw: file.raw || null }
}

function quickSetupSnapshot() {
  const subjectFile = readJsonFileStrict(SUBJECT_CONFIG_FILE, '科目配置')
  if (!subjectFile.ok) return { ok: false, error: subjectFile.error }
  const planFile = readJsonFileStrict(PLAN_CONFIG_FILE, '规划配置')
  if (!planFile.ok) return { ok: false, error: planFile.error }
  const schedule = readScheduleCalendarFile()
  if (!schedule.ok) return { ok: false, error: schedule.error }
  const stickyNotes = readStickyNotesFile()
  if (!stickyNotes.ok) return { ok: false, error: stickyNotes.error }
  const mode = readLearnMode()
  const planFileDoc = readQuickSetupPlanDoc()
  if (!planFileDoc.ok) return { ok: false, error: planFileDoc.error }
  const planDoc = planFileDoc.doc

  const longList = Array.isArray(subjectFile.value?.long) ? subjectFile.value.long : []
  const subjects = longList
    .map((item) => ({ name: quickSetupText(item && item.name, 20), hours: Number(item && item.hours_per_week) || 0 }))
    .filter((item) => item.name)
  const plans = Array.isArray(planFile.value?.plans) ? planFile.value.plans : []
  const quickPlan = plans.find((item) => item && String(item.id || '').startsWith(`${QUICK_SETUP_ID}-`))
    || plans.find((item) => item && item.state === 'active')
    || null
  const goalKind = String((quickPlan && quickPlan.kind) || '')
  const goal = quickSetupIsGoal(goalKind) ? goalKind : ''
  const weeklyCapacity = Number(planFile.value?.settings?.weekly_capacity_hours)
  const dailyMinutes = Number.isFinite(weeklyCapacity) && weeklyCapacity > 0
    ? Math.max(15, Math.min(720, Math.round((weeklyCapacity * 60) / 6 / 5) * 5))
    : 180
  const videoLibrary = readVideoLibrary()
  const videoCategories = (videoLibrary.categories || []).filter((item) => item && item !== '未分类')
  const videoExistingKeys = [...new Set((videoLibrary.videos || []).map(quickSetupVideoIdentityKey).filter(Boolean))]

  let current
  if (planDoc) {
    const p = planDoc.profile
    const imported = planDoc.imported && typeof planDoc.imported === 'object' ? planDoc.imported : null
    current = {
      goal: quickSetupIsGoal(p.goal) ? String(p.goal) : 'kaoyan',
      goalLabel: QUICK_SETUP_GOAL_LABELS[String(p.goal)] || quickSetupText(p.goalLabel, 8) || '',
      goalName: quickSetupText(p.goalName, 24) || '',
      examDate: quickSetupIsoDate(p.examDate) || '',
      examTime: SCHEDULE_TIME_RE.test(String(p.examTime || '')) ? String(p.examTime) : '08:30',
      dailyMinutes: Number(p.dailyMinutes) || 180,
      restDay: QUICK_SETUP_REST_DAYS.includes(String(p.restDay)) ? String(p.restDay) : 'sunday',
      segments: QUICK_SETUP_SEGMENTS.includes(Number(p.segments)) ? Number(p.segments) : 3,
      subjects: (Array.isArray(p.subjects) ? p.subjects : []).map((item) => ({ name: quickSetupText(item && item.name, 20), hours: Number(item && item.hours_per_week) || 0 })).filter((item) => item.name),
      primarySubject: quickSetupText(p.primarySubject, 20) || '',
      extraGoals: (Array.isArray(p.extraGoals) ? p.extraGoals : []).map((g) => String(g || '')).filter((g) => g !== p.goal && quickSetupIsGoal(g)).slice(0, 3),
      extraGoalLabels: p.extraGoalLabels && typeof p.extraGoalLabels === 'object' && !Array.isArray(p.extraGoalLabels) ? p.extraGoalLabels : {},
      mode: p.mode === 'free' ? 'free' : 'plan',
      // 旧方案里没有 autoPlan（v0.59 早期默认写 true）时按默认开启处理
      autoPlan: p.autoPlan !== false,
      focusMinutes: quickSetupFocusMinutes(p.focusMinutes, 45),
      modules: Array.isArray(p.modules) ? p.modules : QUICK_SETUP_MODULES.map((m) => m.id),
      resourceView: QUICK_SETUP_RESOURCE_VIEWS.includes(String(p.resources && p.resources.view)) ? String(p.resources.view) : 'maps',
      resourceViews: (() => {
        const list = []
        const rawList = p.resources && Array.isArray(p.resources.views) ? p.resources.views : []
        for (const item of rawList) {
          const id = String(item || '')
          if (QUICK_SETUP_RESOURCE_VIEWS.includes(id) && !list.includes(id)) list.push(id)
        }
        const primary = QUICK_SETUP_RESOURCE_VIEWS.includes(String(p.resources && p.resources.view)) ? String(p.resources.view) : 'maps'
        return [primary].concat(list.filter((id) => id !== primary))
      })(),
      resourceMode: QUICK_SETUP_RESOURCE_MODES.includes(String(p.resources && p.resources.mode)) ? String(p.resources.mode) : 'grid',
      resourceSort: QUICK_SETUP_RESOURCE_SORTS.includes(String(p.resources && p.resources.sort)) ? String(p.resources.sort) : 'recommended',
      videoRate: QUICK_SETUP_VIDEO_RATES.includes(Number(p.video && p.video.rate)) ? Number(p.video.rate) : 1,
      videoDailyMinutes: quickSetupVideoGoalMinutes(p.video && p.video.dailyMinutes, 5, 360, 30),
      videoWeeklyMinutes: quickSetupVideoGoalMinutes(p.video && p.video.weeklyMinutes, 20, 2520, 180),
      videoSubtitle: !(p.video && p.video.subtitle === false),
      videoAutoplay: !(p.video && p.video.autoplay === false),
      videoBackground: Boolean(p.video && p.video.background === true),
      videoFolder: quickSetupText((imported && imported.folder) || (p.video && p.video.folder) || '', QUICK_SETUP_VIDEO_FOLDER_MAX),
      videoCategory: quickSetupText((imported && imported.category) || (p.video && p.video.category) || '', 20),
      videoHiddenCategories: (p.video && Array.isArray(p.video.hiddenCategories) ? p.video.hiddenCategories : []).map((x) => String(x || '')).filter(Boolean),
      videoCategoryAliases: p.video && p.video.categoryAliases && typeof p.video.categoryAliases === 'object' && !Array.isArray(p.video.categoryAliases) ? p.video.categoryAliases : {},
      videoCategories,
      videoExistingKeys,
      videoOnline: (p.video && Array.isArray(p.video.onlineVideos) ? p.video.onlineVideos : [])
        .map((item) => ({
          bvid: quickSetupBiliBvid(item && item.bvid) || quickSetupBiliBvid(item && item.url),
          url: quickSetupText(item && item.url, 200),
          title: quickSetupText(item && item.title, 120),
          author: quickSetupText(item && item.author, 60),
          category: quickSetupText(item && item.category, 20),
          duration_seconds: Math.max(0, Math.round(Number(item && item.duration_seconds) || 0)),
          play: Math.max(0, Math.round(Number(item && item.play) || 0)),
        }))
        .filter((item) => item.bvid),
      inquiry: normalizeQuickSetupInquiry(p.inquiry),
    }
  } else {
    const examEvent = (schedule.events || []).find((item) => item && item.type === 'exam' && item.demo !== true && String(item.id || '').startsWith('qs_exam_'))
    current = {
      goal: goal || 'kaoyan',
      goalLabel: QUICK_SETUP_GOAL_LABELS[goal] || '',
      goalName: quickSetupText(quickPlan && quickPlan.name, 24) || '',
      examDate: quickSetupIsoDate(quickPlan && quickPlan.exam) || '',
      examTime: examEvent && SCHEDULE_TIME_RE.test(String(examEvent.time || '')) ? String(examEvent.time) : '08:30',
      dailyMinutes,
      restDay: planFile.value?.settings?.weekly_rhythm?.light_day === 'saturday' ? 'saturday-sunday' : 'sunday',
      segments: 3,
      subjects,
      primarySubject: subjects[0] ? subjects[0].name : '',
      extraGoals: [],
      extraGoalLabels: {},
      mode: mode.mode,
      // 规划配置里没写 auto_plan 时按默认开启（true）处理，避免草稿把开关意外关掉
      autoPlan: planFile.value?.auto_plan !== false,
      // 没有独立方案时，不把「本机偏好」写进派生现状：资源视图 / 播放倍速等由客户端沿用本机 localStorage 里的设置
      modules: QUICK_SETUP_MODULES.map((m) => m.id),
      focusMinutes: 45,
      videoFolder: '',
      videoCategory: '',
      videoCategories,
      videoExistingKeys,
      videoOnline: [],
      inquiry: normalizeQuickSetupInquiry(null),
    }
  }

  const importedInfo = planDoc && planDoc.imported && typeof planDoc.imported === 'object' ? planDoc.imported : null
  const planInfo = planDoc ? {
    appliedAt: typeof planDoc.applied_at === 'string' ? planDoc.applied_at : '',
    updatedAt: typeof planDoc.updated_at === 'string' ? planDoc.updated_at : (typeof planDoc.applied_at === 'string' ? planDoc.applied_at : ''),
    goal: planDoc.profile.goal || '',
    goalLabel: QUICK_SETUP_GOAL_LABELS[String(planDoc.profile.goal)] || quickSetupText(planDoc.profile.goalLabel, 8) || '',
    goalName: planDoc.profile.goalName || '',
    examDate: planDoc.profile.examDate || '',
    weeklyHours: Number(planDoc.profile.weeklyHours) || 0,
    subjects: Array.isArray(planDoc.profile.subjects) ? planDoc.profile.subjects.length : 0,
    modules: Array.isArray(planDoc.profile.modules) ? planDoc.profile.modules : [],
    inquiry: normalizeQuickSetupInquiry(planDoc.profile.inquiry),
    applied: Array.isArray(planDoc.applied) ? planDoc.applied : [],
    imported: importedInfo ? {
      folder: importedInfo.folder || '',
      category: importedInfo.category || '',
      found: Number(importedInfo.found) || 0,
      added: Number(importedInfo.added) || 0,
      skipped: Number(importedInfo.skipped) || 0,
      copies: Array.isArray(importedInfo.copies) ? importedInfo.copies.length : 0,
      online: Number(importedInfo.online) || 0,
    } : null,
  } : null

  return {
    ok: true,
    configured: Boolean(planDoc || (quickPlan && goal)),
    independent: Boolean(planDoc),
    canClear: Boolean(planDoc && planDoc.baseline && typeof planDoc.baseline === 'object'),
    plan: planInfo,
    exists: {
      subject: subjectFile.exists,
      plan: planFile.exists,
      schedule: schedule.exists,
      notes: stickyNotes.ok && Array.isArray(stickyNotes.notes) && stickyNotes.notes.length > 0,
      planDoc: planFileDoc.exists,
    },
    current,
    options: {
      goals: QUICK_SETUP_GOALS.map((id) => ({ id, label: QUICK_SETUP_GOAL_LABELS[id] })),
      modules: QUICK_SETUP_MODULES,
      moduleCategories: QUICK_SETUP_MODULE_CATS,
      subjectPresets: QUICK_SETUP_SUBJECT_PRESETS,
      segments: QUICK_SETUP_SEGMENTS,
      resourceViews: QUICK_SETUP_RESOURCE_VIEWS,
      resourceModes: QUICK_SETUP_RESOURCE_MODES,
      resourceSorts: QUICK_SETUP_RESOURCE_SORTS,
      videoRates: QUICK_SETUP_VIDEO_RATES,
      restDays: [
        { id: 'sunday', label: '周日休息', hint: '每周 6 天学习' },
        { id: 'saturday-sunday', label: '周末双休', hint: '每周 5 天学习' },
        { id: 'none', label: '不设休息日', hint: '每天都可以安排' },
      ],
      dailyPresets: QUICK_SETUP_DAILY_PRESETS,
      focusMin: QUICK_SETUP_FOCUS_MIN,
      focusMax: QUICK_SETUP_FOCUS_MAX,
      weekMax: SCHEDULE_WEEK_MAX,
      urlMax: QUICK_SETUP_URL_MAX,
      urlMaxParts: QUICK_SETUP_URL_MAX_PARTS,
      onlineMax: QUICK_SETUP_ONLINE_MAX,
      videoScanMax: QUICK_SETUP_VIDEO_SCAN_MAX,
    },
  }
}

// ── 独立方案层：基线备份 / 还原 ──

function snapshotQuickSetupBaseline() {
  const out = {}
  for (const def of QUICK_SETUP_BASELINE_FILES) {
    try {
      out[def.key] = { existed: true, raw: fs.readFileSync(def.file, 'utf8') }
    } catch (error) {
      if (error && error.code === 'ENOENT') out[def.key] = { existed: false, raw: null }
      else throw error
    }
  }
  return out
}

function quickSetupReadBaselineEntry(baseline, key) {
  const def = QUICK_SETUP_BASELINE_FILES.find((item) => item.key === key)
  const label = def ? def.label : key
  const entry = baseline && typeof baseline === 'object' ? baseline[key] : null
  if (!entry || entry.existed !== true) return { ok: true, existed: false, raw: null, value: null, label }
  if (typeof entry.raw !== 'string') return { ok: false, error: `${label} 的备份基线缺少原文` }
  let value
  try {
    value = JSON.parse(entry.raw)
  } catch (error) {
    return { ok: false, error: `${label} 的备份基线不是合法 JSON：${error && error.message ? error.message : error}` }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: `${label} 的备份基线结构异常：顶层必须是对象` }
  return { ok: true, existed: true, raw: entry.raw, value, label }
}

/** 取某个文件在基线上的「未配置」形态，作为各 build 函数的输入。 */
function quickSetupBaselineInput(baseline, key) {
  const parsed = quickSetupReadBaselineEntry(baseline, key)
  if (!parsed.ok) return parsed
  if (!parsed.existed) {
    if (key === 'schedule') return { ok: true, value: { courses: [], events: [] }, existed: false }
    if (key === 'notes') return { ok: true, value: { notes: [] }, existed: false }
    return { ok: true, value: null, existed: false }
  }
  if (key === 'schedule') {
    if (!Array.isArray(parsed.value.courses) || !Array.isArray(parsed.value.events)) {
      return { ok: false, error: '课表日历.json（基线）结构异常：缺少 courses / events 数组' }
    }
    return { ok: true, value: parsed.value, existed: true }
  }
  if (key === 'notes') {
    if (!Array.isArray(parsed.value.notes)) return { ok: false, error: '工作台便签.json（基线）结构异常：缺少 notes 数组' }
    return { ok: true, value: parsed.value, existed: true }
  }
  return { ok: true, value: parsed.value, existed: true }
}

/** 写之前先检查本次要覆盖的「当前文件」是否完好：损坏就拒绝写入，绝不覆盖。 */
function quickSetupCheckWritableFiles(wants) {
  if (wants.resource) {
    const file = readJsonFileStrict(SUBJECT_CONFIG_FILE, '科目配置')
    if (!file.ok) return { ok: false, error: file.error }
  }
  if (wants.plan) {
    const file = readJsonFileStrict(PLAN_CONFIG_FILE, '规划配置')
    if (!file.ok) return { ok: false, error: file.error }
  }
  if (wants.schedule) {
    const file = readScheduleCalendarFile()
    if (!file.ok) return { ok: false, error: file.error }
  }
  if (wants.sticky) {
    const file = readStickyNotesFile()
    if (!file.ok) return { ok: false, error: file.error }
  }
  if (wants.course) {
    const file = readJsonFileStrict(VIDEO_LIBRARY_FILE, '网课库')
    if (!file.ok) return { ok: false, error: file.error }
  }
  return { ok: true }
}

function quickSetupPlanNote(profile) {
  const parts = [`由一键配置生成（${profile.today}）`]
  parts.push(`每天 ${Math.round(profile.dailyMinutes / 60 * 10) / 10} 小时 × 每周 ${profile.studyDays} 天`)
  if (profile.examDate) parts.push(`考试 ${profile.examDate}`)
  return parts.join(' · ')
}

function buildQuickSetupSubjectConfig(existing, profile) {
  const base = existing && typeof existing === 'object' ? existing : {}
  const sprint = Array.isArray(base.sprint) ? base.sprint : []
  const baseLong = Array.isArray(base.long) ? base.long : []
  const picked = new Set(profile.subjects.map((item) => item.name))
  // 原有科目原样保留（含 paused 状态）；同名的由一键配置接管
  const kept = baseLong.filter((item) => item && item.name && !picked.has(String(item.name)))
  const long = profile.subjects.map((item) => ({
    id: item.id,
    name: item.name,
    hours_per_week: item.hours_per_week,
    note: item.name === profile.primarySubject ? '主科目 · 知识地图与错题本主线' : '一键配置生成',
    paused: false,
  })).concat(kept)
  return {
    version: 1,
    note: `一键配置方案（${profile.today}）：本方案科目 ${profile.subjects.length} 门，每周合计 ${profile.weeklyHours} 小时；原有科目与冲刺计划保留。清除方案可原样恢复配置前状态。`,
    long,
    sprint,
  }
}

function buildQuickSetupPlanConfig(existing, profile) {
  const base = existing && typeof existing === 'object' ? existing : {}
  const settings = base.settings && typeof base.settings === 'object' ? base.settings : {}
  const rhythm = settings.weekly_rhythm && typeof settings.weekly_rhythm === 'object' ? settings.weekly_rhythm : {}
  const maxWeekday = Math.min(8, Math.max(1, Math.round((profile.dailyMinutes / 60) * 12) / 10))
  const maxWeekend = Math.min(10, Math.max(1, Math.round((profile.dailyMinutes / 60) * 15) / 10))
  const lightDay = profile.restDay === 'none' ? 'none' : profile.restDay === 'saturday-sunday' ? 'saturday' : 'sunday'
  const lightMax = Math.max(0.5, Math.round((profile.dailyMinutes * 0.6) / 60 * 2) / 2)
  const plans = Array.isArray(base.plans) ? base.plans.filter((item) => item && String(item.id) !== `${QUICK_SETUP_ID}-${profile.goal}`) : []
  const plan = {
    id: `${QUICK_SETUP_ID}-${profile.goal}`,
    name: profile.goalName,
    kind: profile.goal,
    state: 'active',
    start: profile.today,
    end: profile.examDate || (profile.phases.length ? profile.phases[profile.phases.length - 1].end : quickSetupAddDays(profile.today, 84)),
    exam: profile.examDate,
    weekly_hours: profile.weeklyHours,
    priority: 1,
    subjects: profile.subjects.map((item) => item.name),
    note: quickSetupPlanNote(profile),
    started_at: profile.today,
  }
  return {
    version: 1,
    note: base.note || '自动规划只读取 state=active 且时间窗与本周重叠的计划；暂停/结束互不影响。',
    settings: {
      ...settings,
      weekly_capacity_hours: profile.weeklyHours,
      round_to: 0.5,
      weekly_rhythm: {
        ...rhythm,
        coursework_reserve_hours: Number(rhythm.coursework_reserve_hours) || 4,
        weekend_rest_hours: Number(rhythm.weekend_rest_hours) || 4,
        light_day: lightDay,
        light_day_max_hours: lightMax,
        holiday_factor: Number(rhythm.holiday_factor) || 0.5,
        max_weekday_hours: maxWeekday,
        max_weekend_hours: maxWeekend,
        min_sleep_hours: Number(rhythm.min_sleep_hours) || 7,
      },
    },
    plans: [plan, ...plans],
    updated_at: new Date().toISOString(),
    auto_plan: profile.autoPlan === true,
  }
}

function buildQuickSetupSchedule(existing, profile) {
  // 学期课表改由「课表日历」页面自己维护：一键配置不再写入 semester / courses，只保留原样（从 baseline 读取）
  const base = existing && typeof existing === 'object' ? existing : {}
  const semester = base.semester && typeof base.semester === 'object' ? base.semester : defaultScheduleSemester()
  const baseCourses = (Array.isArray(base.courses) ? base.courses : [])
    .filter((item) => item && !String(item.id || '').startsWith('qs_c_'))
  let courses = []
  for (const item of baseCourses) {
    try {
      const normalized = normalizeScheduleCourse(item)
      if (normalized) courses.push(normalized)
    } catch {
      courses.push(item)
    }
  }
  const events = (Array.isArray(base.events) ? base.events : []).filter((item) => item && !String(item.id || '').startsWith('qs_'))
  const tasks = []
  if (profile.examDate) {
    tasks.push({
      id: `qs_exam_${profile.goal}`,
      title: `${profile.goalName} · 考试`,
      date: profile.examDate,
      time: profile.examTime || '08:30',
      type: 'exam',
      note: `一键配置生成：每天 ${Math.round(profile.dailyMinutes / 60 * 10) / 10} 小时 × 每周 ${profile.studyDays} 天。`,
      done: false,
    })
  }
  profile.phases.forEach((phase, index) => {
    tasks.push({
      id: `qs_phase_${index + 1}`,
      title: index === 0 ? `阶段目标：${phase.name}` : `阶段切换：${phase.name}`,
      date: phase.start,
      time: '',
      type: 'todo',
      note: `${phase.weeks} 周 · ${phase.start} → ${phase.end} · 每周 ${profile.weeklyHours} 小时`,
      done: false,
    })
  })
  return {
    semester,
    periods: normalizeSchedulePeriods(base.periods),
    courses: sortScheduleCourses(courses),
    events: events.concat(tasks).sort((a, b) => (String(a.date) === String(b.date) ? String(a.id).localeCompare(String(b.id)) : String(a.date).localeCompare(String(b.date)))),
  }
}

function buildQuickSetupNotes(existing, profile) {
  const base = existing && Array.isArray(existing.notes) ? existing.notes : []
  const kept = base.filter((note) => note && !String(note.id || '').startsWith('qs_'))
  const now = new Date().toISOString()
  const created = [
    {
      text: `本阶段目标：${profile.goalName}${profile.examDate ? `（${profile.examDate} 考试）` : ''}。每天 ${Math.round(profile.dailyMinutes / 60 * 10) / 10} 小时，先完成计划里的第一件事。`,
      color: 'amber', pinned: true,
    },
    {
      text: `每日节奏：${profile.subjects.slice(0, 3).map((s) => `${s.name} ${s.hours_per_week}h/周`).join(' · ')}${profile.subjects.length > 3 ? ' 等' : ''}。`,
      color: 'sage', pinned: false,
    },
    {
      text: `每周复盘：周日看一下错题与薄弱点，把下周的容量按 ${profile.weeklyHours} 小时重新分配。`,
      color: 'blue', pinned: false,
    },
  ].map((item, index) => ({
    id: `qs_note_${index + 1}`,
    text: item.text.slice(0, STICKY_TEXT_MAX),
    color: item.color,
    pinned: item.pinned,
    done: false,
    created_at: now,
    updated_at: now,
  }))
  return { notes: created.concat(kept).slice(0, STICKY_MAX_NOTES) }
}

function buildQuickSetupVideoLibrary(existing, profile) {
  const base = existing && typeof existing === 'object' ? existing : {}
  const videoCfg = profile.video && typeof profile.video === 'object' ? profile.video : {}
  const aliases = videoCfg.categoryAliases && typeof videoCfg.categoryAliases === 'object' ? videoCfg.categoryAliases : {}
  const hidden = new Set(Array.isArray(videoCfg.hiddenCategories) ? videoCfg.hiddenCategories : [])
  // 分类重命名（内置/自定义皆可）：沿别名链解析，最多 4 跳防环
  const rename = (name) => {
    let cur = String(name || '')
    for (let i = 0; i < 4 && aliases[cur] && aliases[cur] !== cur; i += 1) cur = String(aliases[cur])
    return cur
  }
  const videos = (Array.isArray(base.videos) ? base.videos : []).map(normalizeVideoRecord).filter(Boolean).map((item) => {
    const next = rename(item.category || '')
    item.category = next && next !== '全部' ? next : '未分类'
    return item
  })
  const subjectNames = profile.subjects.map((item) => rename(item.name)).filter((item) => item && !hidden.has(item))
  // 用户自定义的网课归入分类（不属于任何科目时也要保留在分类列表里）
  const chosenRaw = quickSetupSanitizeCategoryName(videoCfg.category)
  const chosenCategory = chosenRaw ? rename(chosenRaw) : ''
  const customCategory = chosenCategory && chosenCategory !== '未分类' && !hidden.has(chosenCategory) && !subjectNames.includes(chosenCategory) ? [chosenCategory] : []
  const extras = (Array.isArray(base.categories) ? base.categories : [])
    .map((item) => rename(String(item || '').trim()))
    .filter((item) => item && item !== '未分类' && item !== '全部' && !hidden.has(item) && !subjectNames.includes(item) && !customCategory.includes(item))
  return {
    version: 1,
    updated_at: new Date().toISOString(),
    // 分类 = 新科目（按顺序）+ 自定义归入分类 + 原有自定义分类 + 未分类兜底；视频与观看进度原样保留
    categories: [...new Set([...subjectNames, ...customCategory, ...extras, '未分类'])],
    videos,
  }
}

/** 把一键配置里「AI 找课」选中的 B 站课程登记为网课库在线条目（不下载文件；清除方案按基线还原时一并移除）。 */
function quickSetupAddOnlineVideos(lib, profile) {
  const cfg = profile && profile.video && typeof profile.video === 'object' ? profile.video : {}
  const list = Array.isArray(cfg.onlineVideos) ? cfg.onlineVideos : []
  if (!list.length) return { added: 0, titles: [], ids: [], categories: [] }
  if (!Array.isArray(lib.videos)) lib.videos = []
  if (!Array.isArray(lib.categories)) lib.categories = []
  const aliases = cfg.categoryAliases && typeof cfg.categoryAliases === 'object' ? cfg.categoryAliases : {}
  const hidden = new Set(Array.isArray(cfg.hiddenCategories) ? cfg.hiddenCategories : [])
  const rename = (name) => {
    let cur = String(name || '')
    for (let i = 0; i < 4 && aliases[cur] && aliases[cur] !== cur; i += 1) cur = String(aliases[cur])
    return cur
  }
  const fallbackRaw = cfg.category || profile.primarySubject || '未分类'
  let fallback = quickSetupSanitizeCategoryName(rename(fallbackRaw)) || '未分类'
  if (fallback === '全部' || hidden.has(fallback)) {
    const subjectFallback = quickSetupSanitizeCategoryName(rename(profile.primarySubject || '')) || ''
    fallback = subjectFallback && subjectFallback !== '全部' && !hidden.has(subjectFallback) ? subjectFallback : '未分类'
  }
  const known = new Set()
  for (const video of lib.videos) {
    const key = quickSetupVideoIdentityKey(video)
    if (key) known.add(key)
  }
  const added = []
  const now = new Date().toISOString()
  for (const raw of list) {
    const bvid = quickSetupBiliBvid(raw && (raw.bvid || raw.url))
    if (!bvid) continue
    const key = `bv:${bvid.toLowerCase()}`
    if (known.has(key)) continue
    known.add(key)
    const url = `https://www.bilibili.com/video/${bvid}`
    let category = quickSetupSanitizeCategoryName(rename(raw.category || '')) || fallback
    if (category === '全部' || hidden.has(category)) category = fallback
    if (!category) category = '未分类'
    const title = quickSetupText(String(raw.title || '').replace(/<[^>]*>/g, ''), 120).replace(/[<>]/g, '') || `B 站网课 ${bvid}`
    const record = normalizeVideoRecord({
      id: newVideoId(),
      title,
      category,
      source: 'url',
      url,
      notes: '',
      created_at: now,
      updated_at: now,
    })
    if (!record) continue
    lib.videos.push(record)
    added.push({ id: record.id, title: record.title, category })
  }
  for (const item of added) {
    if (item.category === '未分类') continue
    if (!lib.categories.includes(item.category)) {
      lib.categories = [...lib.categories.filter((x) => x !== '未分类'), item.category, '未分类']
    }
  }
  return {
    added: added.length,
    titles: added.map((item) => item.title),
    ids: added.map((item) => item.id),
    categories: [...new Set(added.map((item) => item.category))],
  }
}

// ── 网课文件夹导入 ──

function quickSetupSanitizeCategoryName(name) {
  const cleaned = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20)
  return cleaned === '全部' ? '未分类' : cleaned
}

function quickSetupVideoGoalMinutes(value, min, max, fallback) {
  if (value === '' || value === null || value === undefined) return fallback
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

function quickSetupResolveVideoFolder(input) {
  let text = String(input === undefined || input === null ? '' : input).trim()
  text = text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim()
  if (!text) return { ok: false, error: '请填写网课文件夹位置' }
  if (text.length > QUICK_SETUP_VIDEO_FOLDER_MAX) return { ok: false, error: `文件夹路径最多 ${QUICK_SETUP_VIDEO_FOLDER_MAX} 个字符` }
  const expanded = text
    .replace(/%([^%]+)%/g, (whole, name) => (process.env[name] ? process.env[name] : whole))
    .replace(/^~(?=$|[\\/])/, () => (process.env.USERPROFILE || process.env.HOME || '~'))
  const abs = path.isAbsolute(expanded) ? path.resolve(expanded) : path.resolve(WORKBENCH_ROOT, expanded)
  let stat
  try {
    stat = fs.statSync(abs)
  } catch {
    return { ok: false, error: `找不到这个文件夹：${abs}` }
  }
  if (!stat.isDirectory()) return { ok: false, error: `这个位置不是文件夹：${abs}` }
  const libInsideFolder = path.relative(abs, path.resolve(VIDEO_DIR))
  if (libInsideFolder && !libInsideFolder.startsWith('..') && !path.isAbsolute(libInsideFolder)) {
    return { ok: false, error: '这个文件夹包含了网课库（06-笔记\\网课），请改选它下面的具体课程文件夹' }
  }
  return { ok: true, abs }
}

function quickSetupScanFolder(absFolder) {
  const relToLib = path.relative(path.resolve(VIDEO_DIR), path.resolve(absFolder))
  const inside = !relToLib.startsWith('..') && !path.isAbsolute(relToLib)
  const found = []
  const walk = (dir, depth) => {
    if (depth > 8) return
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    for (const entry of entries) {
      if (!entry || !entry.name || entry.name.startsWith('.')) continue
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (QUICK_SETUP_SKIP_DIRS.has(entry.name.toLowerCase())) continue
        walk(abs, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (VIDEO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(abs)
    }
  }
  walk(absFolder, 0)
  return { inside, files: found, rel: relToLib.replace(/\\/g, '/') }
}

function quickSetupSidecarFiles(abs) {
  const out = []
  const base = path.join(path.dirname(abs), path.basename(abs, path.extname(abs)))
  for (const ext of ['.vtt', '.srt']) {
    const candidate = `${base}${ext}`
    if (fs.existsSync(candidate)) out.push(candidate)
  }
  return out
}

function quickSetupPreviewVideoFolder(folderInput) {
  const folder = quickSetupResolveVideoFolder(folderInput)
  if (!folder.ok) return { ok: false, status: 400, error: folder.error }
  const scan = quickSetupScanFolder(folder.abs)
  const truncated = scan.files.length > QUICK_SETUP_VIDEO_SCAN_MAX
  const files = truncated ? scan.files.slice(0, QUICK_SETUP_VIDEO_SCAN_MAX) : scan.files
  let bytes = 0
  for (const abs of files) {
    try { bytes += fs.statSync(abs).size } catch { /* 单个文件读不到不影响整体 */ }
  }
  return {
    ok: true,
    folder: folder.abs,
    insideLibrary: scan.inside,
    count: scan.files.length,
    truncated,
    bytes,
    sample: files.slice(0, 6).map((abs) => path.basename(abs)),
  }
}

/** 把一个网课文件夹里的视频（含字幕 sidecar）登记/拷贝进网课库对象（dryRun 不落盘、不拷贝）。 */
function quickSetupImportVideos(lib, profile, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const dryRun = opts.dryRun === true
  const folderInput = profile && profile.video ? profile.video.folder : ''
  const folder = quickSetupResolveVideoFolder(folderInput)
  if (!folder.ok) return { ok: false, status: 400, error: folder.error }
  const scan = quickSetupScanFolder(folder.abs)
  const truncated = scan.files.length > QUICK_SETUP_VIDEO_SCAN_MAX
  const files = truncated ? scan.files.slice(0, QUICK_SETUP_VIDEO_SCAN_MAX) : scan.files
  let category = quickSetupSanitizeCategoryName(profile.video.category || '')
  if (!category && scan.inside && scan.rel) category = quickSetupSanitizeCategoryName(scan.rel.split('/')[0])
  if (!category) category = quickSetupSanitizeCategoryName(profile.primarySubject || '')
  if (!category) category = '未分类'
  const destRoot = scan.inside ? null : path.join(VIDEO_DIR, category)
  if (!Array.isArray(lib.videos)) lib.videos = []
  if (!Array.isArray(lib.categories)) lib.categories = []
  const known = new Set(lib.videos.map((item) => String((item && item.path) || '')))
  const ownedBefore = new Set((Array.isArray(opts.ownedPaths) ? opts.ownedPaths : []).map((item) => String(item || '').replace(/\\/g, '/')))
  const copies = []
  const paths = []
  const titles = []
  let added = 0
  let skipped = 0
  try {
    for (const abs of files) {
      let destAbs = abs
      if (!scan.inside) {
        const rel = path.relative(folder.abs, abs)
        destAbs = path.join(destRoot, rel)
        if (!isVideoPathSafe(destAbs)) { skipped += 1; continue }
        let needCopy = true
        let destExisted = false
        try {
          const dst = fs.statSync(destAbs)
          destExisted = true
          const src = fs.statSync(abs)
          if (dst.size === src.size) needCopy = false
        } catch { needCopy = true }
        // 目标已有不同内容且不是旧方案自己的拷贝：换一个不冲突的文件名，绝不覆盖用户原有视频
        if (destExisted && needCopy) {
          const relBefore = path.relative(WORKBENCH_ROOT, destAbs).replace(/\\/g, '/')
          if (!ownedBefore.has(relBefore)) {
            const ext = path.extname(destAbs)
            const baseName = path.basename(destAbs, ext)
            let n = 2
            let alt = path.join(path.dirname(destAbs), `${baseName} (${n})${ext}`)
            while (fs.existsSync(alt) && n < 1000) { n += 1; alt = path.join(path.dirname(destAbs), `${baseName} (${n})${ext}`) }
            if (fs.existsSync(alt)) { skipped += 1; continue }
            destAbs = alt
            if (!isVideoPathSafe(destAbs)) { skipped += 1; continue }
          }
        }
        const sidecars = quickSetupSidecarFiles(abs)
        const copiedHere = []
        if (!dryRun) {
          if (needCopy) {
            fs.mkdirSync(path.dirname(destAbs), { recursive: true })
            fs.copyFileSync(abs, destAbs)
            copiedHere.push(destAbs)
          }
          for (const sub of sidecars) {
            const subDest = path.join(path.dirname(destAbs), `${path.basename(destAbs, path.extname(destAbs))}${path.extname(sub).toLowerCase()}`)
            if (!isVideoPathSafe(subDest)) continue
            try {
              fs.copyFileSync(sub, subDest)
              copiedHere.push(subDest)
            } catch { /* 字幕拷贝失败不影响视频导入 */ }
          }
        } else if (needCopy) {
          for (const sub of sidecars) {
            const subDest = path.join(path.dirname(destAbs), `${path.basename(destAbs, path.extname(destAbs))}${path.extname(sub).toLowerCase()}`)
            if (isVideoPathSafe(subDest) && !fs.existsSync(subDest)) copiedHere.push(subDest)
          }
        }
        if (needCopy) copies.push(...copiedHere)
      }
      const libPath = path.relative(WORKBENCH_ROOT, destAbs).replace(/\\/g, '/')
      if (known.has(libPath)) { skipped += 1; continue }
      known.add(libPath)
      paths.push(libPath)
      if (titles.length < 12) titles.push(videoTitleFromName(destAbs))
      if (dryRun) { added += 1; continue }
      const sidecar = findSidecarSubtitle(destAbs)
      let size = 0
      try { size = fs.statSync(destAbs).size } catch { /* ignore */ }
      const now = new Date().toISOString()
      const record = normalizeVideoRecord({
        id: newVideoId(),
        title: videoTitleFromName(destAbs),
        category,
        source: 'local',
        path: libPath,
        notes: '',
        subtitle: sidecar,
        subtitle_name: sidecar ? path.basename(sidecar) : '',
        duration: 0,
        created_at: now,
        updated_at: now,
      })
      if (!record) continue
      record.size = size
      lib.videos.push(record)
      added += 1
    }
  } catch (error) {
    for (const file of copies.slice().reverse()) {
      try { fs.rmSync(file, { force: true }) } catch { /* ignore */ }
    }
    return { ok: false, status: 500, error: `导入网课文件夹失败：${error && error.message ? error.message : error}；已清理本次拷贝` }
  }
  if (added > 0 && !lib.categories.includes(category)) {
    // 新分类排在「未分类」兜底之前
    lib.categories = [...lib.categories.filter((item) => item !== '未分类'), category, '未分类']
  }
  return {
    ok: true,
    dryRun,
    folder: folder.abs,
    insideLibrary: scan.inside,
    category,
    found: scan.files.length,
    truncated,
    added,
    skipped,
    copies: copies.map((abs) => path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')),
    paths,
    titles,
  }
}

function quickSetupPruneEmptyDirs(startDir) {
  const root = path.resolve(VIDEO_DIR)
  let dir = path.resolve(startDir)
  while (dir !== root && dir.startsWith(root + path.sep)) {
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir)
      else break
    } catch { break }
    dir = path.dirname(dir)
  }
}

// ── 网课网址导入（B 站视频 / b23.tv 短链 / 直链 mp4） ──
// 流程：解析网址 → B 站 view 取标题与分 P → 逐 P 取 playurl（html5 单文件 mp4，无需 ffmpeg）
//   → 流式下载到 06-笔记/网课/<分类>/ → 尝试取 CC 字幕转 .srt → 返回落盘文件列表。
// 下载只落文件，不登记网课库；apply 时按 profile.video.urlFiles 统一登记并纳入方案归属（清除方案可删）。

const QUICK_SETUP_URL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const QUICK_SETUP_URL_MAX_BYTES = 900 * 1024 * 1024
const QUICK_SETUP_URL_TIMEOUT_MS = 20000
const QUICK_SETUP_URL_DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000

/** 纯函数：解析用户粘贴的网课网址。返回 { ok:false, error } 或 { ok:true, kind:'bilibili'|'direct', ... }。 */
function quickSetupParseVideoUrl(raw) {
  const text = String(raw === undefined || raw === null ? '' : raw).trim()
  if (!text) return { ok: false, error: '请粘贴网课视频网址（如 B 站视频链接）' }
  if (text.length > 600) return { ok: false, error: '网址太长了，请只粘贴单个视频链接' }
  let candidate = (text.match(/https?:\/\/[^\s<>"'）)】]+/i) || [])[0] || ''
  if (!candidate) {
    const bare = text.match(/^(?:www\.)?(bilibili\.com|b23\.tv|bili2233\.cn)\/\S+/i)
    if (bare) candidate = `https://${bare[0]}`
  }
  if (!candidate) return { ok: false, error: '没有识别到网址：请粘贴以 http(s):// 开头的完整链接' }
  let u
  try {
    u = new URL(candidate)
  } catch {
    return { ok: false, error: '网址格式不正确，请检查后重试' }
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: '只支持 http / https 链接' }
  const host = u.hostname.toLowerCase()
  const isBili = host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv' || host === 'bili2233.cn' || host.endsWith('.bili2233.cn')
  if (isBili) {
    const bv = u.pathname.match(/BV[0-9A-Za-z]{10}/)
    const av = u.pathname.match(/\/av(\d+)/i)
    const pRaw = u.searchParams.get('p')
    const page = pRaw && /^\d+$/.test(pRaw) ? Math.max(1, Math.min(999, parseInt(pRaw, 10))) : 0
    const isShort = host === 'b23.tv' || host === 'bili2233.cn' || host.endsWith('.bili2233.cn')
    if (!bv && !av && !isShort) {
      return { ok: false, error: '这条 B 站链接里没有找到 BV 号或 av 号，请在视频播放页复制链接' }
    }
    return { ok: true, kind: 'bilibili', url: u.toString(), host, bvid: bv ? bv[0] : '', aid: av ? av[1] : '', page }
  }
  const ext = u.pathname.toLowerCase().match(/\.(mp4|m4v|webm|mov)$/)
  if (ext) return { ok: true, kind: 'direct', url: u.toString(), host, ext: ext[1] }
  if (/(^|\.)(youtube\.com|youtu\.be|youku\.com|ixigua\.com|douyin\.com|zhihu\.com|xiaohongshu\.com)$/.test(host)) {
    return { ok: false, error: `暂不支持 ${host} 的网页解析；目前支持 B 站视频链接、b23.tv 短链和 .mp4 等直链视频` }
  }
  return { ok: false, error: '暂不支持这个网址：目前支持 B 站视频链接（含 b23.tv 短链）和 .mp4 / .m4v / .webm / .mov 直链' }
}

function quickSetupSanitizeFileBase(name) {
  let out = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim()
    .slice(0, 70)
  if (!out) out = '网课视频'
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(out)) out = `_${out}`
  return out
}

async function quickSetupFetch(url, options, timeoutMs) {
  const opts = options && typeof options === 'object' ? options : {}
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs || QUICK_SETUP_URL_TIMEOUT_MS)
  try {
    return await fetch(url, { ...opts, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function quickSetupFetchJson(url, referer, timeoutMs) {
  let res
  try {
    res = await quickSetupFetch(url, {
      headers: {
        'User-Agent': QUICK_SETUP_URL_UA,
        'Referer': referer || 'https://www.bilibili.com/',
        'Accept': 'application/json, text/plain, */*',
      },
    }, timeoutMs)
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? '请求超时' : (error && error.message ? error.message : String(error))
    return { ok: false, error: `网络请求失败：${reason}` }
  }
  if (!res.ok) return { ok: false, error: `B站接口返回 HTTP ${res.status}` }
  let json
  try {
    json = await res.json()
  } catch {
    return { ok: false, error: 'B站接口返回的不是合法 JSON' }
  }
  if (json && typeof json.code === 'number' && json.code !== 0) {
    return { ok: false, error: `B站接口报错（${json.code}）：${json.message || '未知原因'}` }
  }
  return { ok: true, data: json && json.data !== undefined ? json.data : json }
}

/** 跟随 b23.tv / bili2233.cn 短链（手动处理 3 层 302）。 */
async function quickSetupFollowShortLink(url) {
  let cur = url
  for (let i = 0; i < 4; i += 1) {
    let res
    try {
      res = await quickSetupFetch(cur, { redirect: 'manual', headers: { 'User-Agent': QUICK_SETUP_URL_UA } })
    } catch (error) {
      return { ok: false, error: `短链解析失败：${error && error.message ? error.message : error}` }
    }
    const status = res.status
    try { if (res.body && typeof res.body.cancel === 'function') await res.body.cancel() } catch { /* ignore */ }
    if (status >= 300 && status < 400) {
      const loc = res.headers.get('location')
      if (!loc) return { ok: false, error: '短链没有返回跳转地址' }
      try { cur = new URL(loc, cur).toString() } catch { return { ok: false, error: '短链跳转地址无法识别' } }
      continue
    }
    return { ok: true, url: cur }
  }
  return { ok: false, error: '短链跳转次数过多' }
}

function quickSetupBiliPad2(n) {
  return String(n).padStart(2, '0')
}

function quickSetupBiliSrtTime(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) * 1000))
  const ms = total % 1000
  const s = Math.floor(total / 1000)
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return `${quickSetupBiliPad2(hh)}:${quickSetupBiliPad2(mm)}:${quickSetupBiliPad2(ss)},${String(ms).padStart(3, '0')}`
}

/** 纯函数：B 站 CC 字幕 JSON（body:[{from,to,content}]）转 SRT 文本；空字幕返回 ''。 */
function quickSetupBiliSubtitleToSrt(json) {
  const body = json && Array.isArray(json.body) ? json.body : []
  const lines = []
  let index = 0
  for (const item of body) {
    const from = Math.max(0, Number(item && item.from) || 0)
    const to = Math.max(from + 0.3, Number(item && item.to) || from + 2)
    const text = String((item && item.content) || '').replace(/\r?\n/g, ' ').trim()
    if (!text) continue
    index += 1
    lines.push(String(index))
    lines.push(`${quickSetupBiliSrtTime(from)} --> ${quickSetupBiliSrtTime(to)}`)
    lines.push(text)
    lines.push('')
  }
  return lines.join('\n')
}

/** 解析 B 站视频元信息与分 P 列表。 */
async function quickSetupBilibiliMeta(parsed) {
  let target = parsed
  if (!target.bvid && !target.aid) {
    const hop = await quickSetupFollowShortLink(parsed.url)
    if (!hop.ok) return hop
    const next = quickSetupParseVideoUrl(hop.url)
    if (!next.ok || next.kind !== 'bilibili' || (!next.bvid && !next.aid)) {
      return { ok: false, error: '短链没有跳转到 B 站视频页' }
    }
    target = { ...next, bvid: next.bvid || parsed.bvid, aid: next.aid || parsed.aid, page: parsed.page || next.page }
  }
  const query = target.bvid ? `bvid=${encodeURIComponent(target.bvid)}` : `aid=${encodeURIComponent(target.aid)}`
  const view = await quickSetupFetchJson(`https://api.bilibili.com/x/web-interface/view?${query}`, 'https://www.bilibili.com/')
  if (!view.ok) return view
  const data = view.data && typeof view.data === 'object' ? view.data : {}
  const title = quickSetupText(data.title, 100) || 'B站网课'
  const bvid = String(data.bvid || target.bvid || '')
  const pagesRaw = Array.isArray(data.pages) && data.pages.length ? data.pages : [{ page: 1, cid: data.cid, part: title, duration: data.duration || 0 }]
  const pages = []
  for (const page of pagesRaw) {
    const cid = Number(page && page.cid)
    if (!Number.isFinite(cid) || cid <= 0) continue
    pages.push({
      page: Number(page.page) || pages.length + 1,
      cid,
      part: quickSetupText(page.part, 80) || `第${Number(page.page) || pages.length + 1}段`,
      duration: Number(page.duration) || 0,
    })
  }
  if (!pages.length) return { ok: false, error: '这个视频没有可播放的分 P' }
  pages.sort((a, b) => a.page - b.page)
  return { ok: true, bvid, aid: Number(data.aid) || 0, title, pages, owner: quickSetupText(data.owner && data.owner.name, 40) }
}

async function quickSetupBilibiliSubtitle(bvid, cid, referer) {
  try {
    const info = await quickSetupFetchJson(`https://api.bilibili.com/x/player/v2?bvid=${encodeURIComponent(bvid)}&cid=${cid}`, referer, 10000)
    if (!info.ok) return ''
    const list = info.data && info.data.subtitle && Array.isArray(info.data.subtitle.subtitles) ? info.data.subtitle.subtitles : []
    for (const sub of list.slice(0, 3)) {
      let subUrl = String((sub && sub.subtitle_url) || '').trim()
      if (!subUrl) continue
      if (subUrl.startsWith('//')) subUrl = `https:${subUrl}`
      const body = await quickSetupFetchJson(subUrl, referer, 12000)
      if (!body.ok) continue
      const srt = quickSetupBiliSubtitleToSrt(body.data)
      if (srt) return srt
    }
  } catch { /* 字幕拿不到不影响视频导入 */ }
  return ''
}

async function quickSetupStreamToFile(url, destAbs, referer, expectedBytes) {
  if (expectedBytes && expectedBytes > QUICK_SETUP_URL_MAX_BYTES) {
    return { ok: false, error: `单个视频约 ${Math.round(expectedBytes / 1048576)}MB，超过 ${Math.round(QUICK_SETUP_URL_MAX_BYTES / 1048576)}MB 上限，已跳过` }
  }
  const tmp = `${destAbs}.part-${process.pid}-${Math.random().toString(16).slice(2, 8)}`
  let res
  try {
    res = await quickSetupFetch(url, {
      headers: {
        'User-Agent': QUICK_SETUP_URL_UA,
        'Referer': referer || 'https://www.bilibili.com/',
        'Origin': 'https://www.bilibili.com',
      },
    }, QUICK_SETUP_URL_DOWNLOAD_TIMEOUT_MS)
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? '下载超时' : (error && error.message ? error.message : String(error))
    return { ok: false, error: `下载失败：${reason}` }
  }
  if (!res.ok || !res.body) {
    try { if (res.body) await res.body.cancel() } catch { /* ignore */ }
    return { ok: false, error: `视频下载返回 HTTP ${res.status}` }
  }
  fs.mkdirSync(path.dirname(destAbs), { recursive: true })
  try {
    const { pipeline } = await import('node:stream/promises')
    const reader = Readable.fromWeb(res.body)
    await pipeline(reader, fs.createWriteStream(tmp))
    const written = fs.statSync(tmp).size
    if (written <= 0) throw new Error('下载到 0 字节')
    if (written > QUICK_SETUP_URL_MAX_BYTES * 1.5) throw new Error('文件超过大小上限')
    fs.renameSync(tmp, destAbs)
    return { ok: true, size: written }
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }) } catch { /* ignore */ }
    return { ok: false, error: `写入视频失败：${error && error.message ? error.message : error}` }
  }
}

/** 把一个网课网址导入到 06-笔记/网课/<分类>/，返回落盘文件（相对 WORKBENCH_ROOT）。 */
async function quickSetupImportVideoUrl(rawUrl, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const parsed = quickSetupParseVideoUrl(rawUrl)
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error }
  const category = quickSetupSanitizeCategoryName(opts.category || '') || '未分类'
  const maxParts = Math.max(1, Math.min(QUICK_SETUP_URL_MAX_PARTS, Math.round(Number(opts.maxParts) || QUICK_SETUP_URL_MAX_PARTS)))
  const destDir = path.join(VIDEO_DIR, category)
  if (!isVideoPathSafe(path.join(destDir, 'x.mp4'))) return { ok: false, status: 400, error: '网课分类名称不合法' }
  const createdAbs = []
  const files = []
  let bytes = 0
  let skipped = 0
  const warnings = []

  const finishPath = (destAbs, referer) => path.relative(WORKBENCH_ROOT, destAbs).replace(/\\/g, '/')

  try {
    if (parsed.kind === 'direct') {
      let ext = parsed.ext || 'mp4'
      let baseName = '网课视频'
      try { baseName = quickSetupSanitizeFileBase(decodeURIComponent(path.posix.basename(new URL(parsed.url).pathname)).replace(/\.(mp4|m4v|webm|mov)$/i, '')) } catch { /* 用默认名 */ }
      const destAbs = path.join(destDir, `${baseName}.${ext}`)
      if (!isVideoPathSafe(destAbs)) return { ok: false, status: 400, error: '保存路径不安全，已取消导入' }
      let reused = false
      let size = 0
      try { size = fs.statSync(destAbs).size; reused = size > 1024 } catch { reused = false }
      if (reused) {
        skipped += 1
      } else {
        const got = await quickSetupStreamToFile(parsed.url, destAbs, parsed.url, 0)
        if (!got.ok) return { ok: false, status: 502, error: got.error }
        createdAbs.push(destAbs)
        size = got.size
      }
      bytes += size
      const rel = finishPath(destAbs)
      return {
        ok: true, kind: 'direct', url: parsed.url, title: path.basename(destAbs, path.extname(destAbs)), category,
        files: [{ path: rel, title: path.basename(destAbs, path.extname(destAbs)), size, part: 0, reused, owned: !reused }],
        ownedFiles: reused ? [] : [rel],
        count: 1, bytes, skipped, warnings,
      }
    }

    const meta = await quickSetupBilibiliMeta(parsed)
    if (!meta.ok) return { ok: false, status: 502, error: meta.error }
    let pages = meta.pages
    if (parsed.page > 0) {
      const picked = pages.find((p) => p.page === parsed.page)
      if (!picked) return { ok: false, status: 400, error: `这个视频没有第 ${parsed.page} P` }
      pages = [picked]
    }
    const truncated = pages.length > maxParts
    if (truncated) pages = pages.slice(0, maxParts)
    const referer = `https://www.bilibili.com/video/${meta.bvid || `av${meta.aid}`}`
    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i]
      const q = `bvid=${encodeURIComponent(meta.bvid)}&cid=${page.cid}&qn=64&fnval=1&platform=html5&high_quality=1`
      if (!meta.bvid) continue
      const play = await quickSetupFetchJson(`https://api.bilibili.com/x/player/playurl?${q}`, referer)
      if (!play.ok) {
        warnings.push(`P${page.page}：${play.error}`)
        skipped += 1
        continue
      }
      const durl = play.data && Array.isArray(play.data.durl) ? play.data.durl[0] : null
      const streamUrl = durl && typeof durl.url === 'string' ? durl.url : ''
      if (!streamUrl) {
        warnings.push(`P${page.page}：B 站没有返回可下载的视频流（可能需要登录或该视频受限）`)
        skipped += 1
        continue
      }
      const multi = meta.pages.length > 1 || parsed.page === 0 && pages.length > 1
      const partLabel = quickSetupSanitizeFileBase(page.part || `第${page.page}段`).slice(0, 30)
      const baseName = multi
        ? quickSetupSanitizeFileBase(`${meta.title}_P${quickSetupBiliPad2(page.page)}_${partLabel}`)
        : quickSetupSanitizeFileBase(meta.title)
      let destAbs = path.join(destDir, `${baseName}.mp4`)
      if (!isVideoPathSafe(destAbs)) {
        warnings.push(`P${page.page}：保存路径不安全，已跳过`)
        skipped += 1
        continue
      }
      let reused = false
      let size = 0
      try { size = fs.statSync(destAbs).size; reused = size > 1024 } catch { reused = false }
      if (reused) {
        skipped += 1
      } else {
        const got = await quickSetupStreamToFile(streamUrl, destAbs, referer, Number(durl.size) || 0)
        if (!got.ok) {
          warnings.push(`P${page.page}：${got.error}`)
          skipped += 1
          continue
        }
        createdAbs.push(destAbs)
        size = got.size
        // CC 字幕：有就写同名 .srt sidecar，没有就跳过
        const srt = await quickSetupBilibiliSubtitle(meta.bvid, page.cid, referer)
        if (srt) {
          const srtAbs = path.join(path.dirname(destAbs), `${path.basename(destAbs, '.mp4')}.srt`)
          try {
            fs.writeFileSync(srtAbs, srt, 'utf8')
            createdAbs.push(srtAbs)
          } catch { /* ignore */ }
        }
      }
      bytes += size
      const rel = finishPath(destAbs)
      files.push({
        path: rel,
        title: multi ? `${meta.title} · P${page.page} ${page.part}` : meta.title,
        size,
        part: page.page,
        reused,
        owned: !reused,
      })
    }
    if (!files.length) {
      for (const abs of createdAbs) { try { fs.rmSync(abs, { force: true }) } catch { /* ignore */ } }
      return { ok: false, status: 502, error: warnings[0] || '没有下载到任何视频，请稍后重试' }
    }
    return {
      ok: true, kind: 'bilibili', url: parsed.url, bvid: meta.bvid, title: meta.title, category,
      files, ownedFiles: createdAbs.map((abs) => finishPath(abs)),
      count: files.length, totalParts: meta.pages.length, truncated, bytes, skipped, warnings,
    }
  } catch (error) {
    for (const abs of createdAbs.slice().reverse()) {
      try { fs.rmSync(abs, { force: true }) } catch { /* ignore */ }
    }
    return { ok: false, status: 500, error: `导入失败：${error && error.message ? error.message : error}` }
  }
}

/** 删除尚未应用的网址导入文件（仅限网课目录内，且仅限视频与同名 .srt/.vtt；已登记进网课库的用户文件绝不删除）。 */
function quickSetupDiscardUrlFiles(files) {
  const removed = []
  const list = Array.isArray(files) ? files.slice(0, 60) : []
  const registered = new Set()
  const registeredStems = new Set()
  try {
    const lib = readVideoLibrary()
    for (const item of (Array.isArray(lib.videos) ? lib.videos : [])) {
      const rel = String((item && item.path) || '').replace(/\\/g, '/').trim()
      if (!rel) continue
      registered.add(rel)
      registeredStems.add(rel.replace(/\.[^.\/]+$/, ''))
    }
  } catch { /* 读不到库时按原逻辑保守处理 */ }
  for (const raw of list) {
    const rel = String(raw || '').replace(/\\/g, '/').trim()
    if (!rel || rel.includes('..') || !/^06-笔记\/网课\/.+\.(mp4|m4v|webm|mov|srt|vtt)$/i.test(rel)) continue
    if (registered.has(rel)) continue
    if (/\.(srt|vtt)$/i.test(rel) && registeredStems.has(rel.replace(/\.(srt|vtt)$/i, ''))) continue
    const abs = path.resolve(WORKBENCH_ROOT, rel)
    if (!isVideoPathSafe(abs)) continue
    try {
      if (fs.existsSync(abs)) {
        fs.rmSync(abs, { force: true })
        removed.push(rel)
        quickSetupPruneEmptyDirs(path.dirname(abs))
      }
    } catch { /* ignore */ }
  }
  return { ok: true, removed }
}

/** 把已下载的网址导入文件登记进网课库（apply 阶段调用）；返回实际登记/已存在的相对路径列表。 */
function quickSetupRegisterVideoFiles(lib, urlFiles, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const dryRun = opts.dryRun === true
  const out = []
  if (!Array.isArray(urlFiles) || !urlFiles.length) return { ok: true, paths: out, added: 0 }
  if (!Array.isArray(lib.videos)) lib.videos = []
  if (!Array.isArray(lib.categories)) lib.categories = []
  const known = new Set(lib.videos.map((item) => String((item && item.path) || '')))
  const root = path.resolve(VIDEO_DIR)
  for (const raw of urlFiles) {
    const rel = String(raw || '').replace(/\\/g, '/').trim()
    if (!rel) continue
    const abs = path.resolve(WORKBENCH_ROOT, rel)
    if (!isVideoPathSafe(abs)) continue
    if (abs !== root && !abs.startsWith(root + path.sep)) continue
    if (!fs.existsSync(abs)) continue
    // 直接放在网课库根目录的文件没有分类目录，归入「未分类」（避免把文件名当成分类）
    const relParts = path.relative(root, abs).split(path.sep).filter(Boolean)
    const category = relParts.length > 1 ? (quickSetupSanitizeCategoryName(relParts[0]) || '未分类') : '未分类'
    out.push(rel)
    if (known.has(rel)) continue
    known.add(rel)
    if (dryRun) continue
    const sidecar = findSidecarSubtitle(abs)
    let size = 0
    try { size = fs.statSync(abs).size } catch { /* ignore */ }
    const now = new Date().toISOString()
    const record = normalizeVideoRecord({
      id: newVideoId(),
      title: videoTitleFromName(abs),
      category,
      source: 'local',
      path: rel,
      notes: '',
      subtitle: sidecar,
      subtitle_name: sidecar ? path.basename(sidecar) : '',
      duration: 0,
      created_at: now,
      updated_at: now,
    })
    if (!record) continue
    record.size = size
    lib.videos.push(record)
    if (category !== '未分类' && !lib.categories.includes(category)) {
      lib.categories = [...lib.categories.filter((item) => item !== '未分类'), category, '未分类']
    }
  }
  return { ok: true, paths: out, added: out.length }
}

function applyQuickSetup(profile, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const dryRun = opts.dryRun === true
  const wants = {
    resource: profile.modules.includes('resources'),
    plan: profile.modules.includes('dashboard') || profile.modules.includes('daily'),
    schedule: profile.modules.includes('schedule'),
    sticky: profile.modules.includes('sticky'),
    course: profile.modules.includes('course'),
  }
  // 只检查本次真的要写的文件：某个模块未选中时，它对应的文件即使损坏也不影响一键配置。
  const checked = quickSetupCheckWritableFiles(wants)
  if (!checked.ok) return { ok: false, status: 500, error: checked.error }

  // 一键配置是独立方案层：首次应用前备份 6 个文件的原文；重跑沿用最初基线重建，不累积。
  const existingPlanFile = readJsonFileStrict(QUICK_SETUP_PLAN_FILE, '一键配置方案')
  if (!existingPlanFile.ok) return { ok: false, status: 500, error: existingPlanFile.error }
  const existingPlan = existingPlanFile.exists && existingPlanFile.value && existingPlanFile.value.format === QUICK_SETUP_FORMAT
    && existingPlanFile.value.baseline && typeof existingPlanFile.value.baseline === 'object'
    ? existingPlanFile.value
    : null
  let baseline
  let baselineAt
  if (existingPlan) {
    baseline = existingPlan.baseline
    baselineAt = typeof existingPlan.baseline_at === 'string' && existingPlan.baseline_at ? existingPlan.baseline_at : new Date().toISOString()
  } else {
    try {
      baseline = snapshotQuickSetupBaseline()
    } catch (error) {
      return { ok: false, status: 500, error: `读取原始配置失败：${error && error.message ? error.message : error}` }
    }
    baselineAt = new Date().toISOString()
  }

  const baseSubject = wants.resource ? quickSetupBaselineInput(baseline, 'subject') : { ok: true, value: null }
  if (!baseSubject.ok) return { ok: false, status: 500, error: baseSubject.error }
  const basePlan = wants.plan ? quickSetupBaselineInput(baseline, 'plan') : { ok: true, value: null }
  if (!basePlan.ok) return { ok: false, status: 500, error: basePlan.error }
  const baseSchedule = wants.schedule ? quickSetupBaselineInput(baseline, 'schedule') : { ok: true, value: null }
  if (!baseSchedule.ok) return { ok: false, status: 500, error: baseSchedule.error }
  const baseNotes = wants.sticky ? quickSetupBaselineInput(baseline, 'notes') : { ok: true, value: null }
  if (!baseNotes.ok) return { ok: false, status: 500, error: baseNotes.error }
  const baseVideo = wants.course ? quickSetupBaselineInput(baseline, 'video') : { ok: true, value: null }
  if (!baseVideo.ok) return { ok: false, status: 500, error: baseVideo.error }

  const subjectConfig = wants.resource ? buildQuickSetupSubjectConfig(baseSubject.value, profile) : null
  const planConfig = wants.plan ? buildQuickSetupPlanConfig(basePlan.value, profile) : null
  const schedule = wants.schedule ? buildQuickSetupSchedule(baseSchedule.value, profile) : null
  const sticky = wants.sticky ? buildQuickSetupNotes(baseNotes.value, profile) : null
  const videoLibrary = wants.course ? buildQuickSetupVideoLibrary(baseVideo.value, profile) : null
  const onlineResult = wants.course && videoLibrary
    ? quickSetupAddOnlineVideos(videoLibrary, profile)
    : { added: 0, titles: [], ids: [], categories: [] }
  const mode = profile.mode

  // 拷贝归属：本方案导入并拷贝进网课库的文件（清除方案时一并删除）；重跑换文件夹时旧拷贝变孤儿，写成功后清掉
  const previousCopies = existingPlan && existingPlan.imported && Array.isArray(existingPlan.imported.copies)
    ? existingPlan.imported.copies.map((item) => String(item || '')).filter(Boolean)
    : []

  // 网课文件夹导入（dryRun 只统计不拷贝）；传入旧方案归属，重跑同名视频时可安全覆盖自己的拷贝
  let importResult = null
  if (wants.course && videoLibrary && profile.video && profile.video.folder) {
    const imported = quickSetupImportVideos(videoLibrary, profile, { dryRun, ownedPaths: previousCopies })
    if (!imported.ok) return { ok: false, status: imported.status || 400, error: imported.error }
    importResult = imported
  }

  let ownedCopies = previousCopies
  let staleCopies = []
  let importedBlock = existingPlan && existingPlan.imported && typeof existingPlan.imported === 'object' ? existingPlan.imported : null
  let urlRegistered = { ok: true, paths: [], added: 0 }
  if (wants.course && videoLibrary) {
    // 网址导入：下载阶段已落盘，这里把文件登记进网课库并纳入方案归属（清除方案时一并删除）
    urlRegistered = quickSetupRegisterVideoFiles(videoLibrary, profile.video && profile.video.urlFiles, { dryRun })
    const urlPaths = urlRegistered.paths
    const registeredPathSet = new Set(urlPaths)
    // 只把本次下载新建的网址文件纳入方案归属；复用到的已有视频绝不归方案所有，清除方案时不能删
    const urlOwnedPaths = (Array.isArray(profile.video && profile.video.urlOwnedFiles) ? profile.video.urlOwnedFiles : [])
      .map((rel) => String(rel || '').replace(/\\/g, '/').trim())
      .filter((rel) => rel && registeredPathSet.has(rel))
    const importedPaths = new Set([
      ...(importResult && Array.isArray(importResult.paths) ? importResult.paths : []),
      ...urlPaths,
    ])
    // 同名字幕 sidecar 跟随视频保留归属；避免重跑时把已重写的字幕误当旧拷贝删掉
    const stemOf = (rel) => String(rel || '').replace(/\.(mp4|m4v|webm|mov|mkv|srt|vtt)$/i, '')
    const importedStems = new Set(Array.from(importedPaths).map(stemOf))
    const keepPrevious = (rel) => importedPaths.has(rel) || (/\.(srt|vtt)$/i.test(rel) && importedStems.has(stemOf(rel)))
    ownedCopies = [...new Set([
      ...previousCopies.filter(keepPrevious),
      ...(importResult ? importResult.copies : []),
      ...urlOwnedPaths,
    ])]
    staleCopies = previousCopies.filter((rel) => !keepPrevious(rel))
    const prevImported = importedBlock && typeof importedBlock === 'object' ? importedBlock : {}
    importedBlock = (importResult || urlPaths.length || onlineResult.added) ? {
      folder: importResult ? importResult.folder : (prevImported.folder || ''),
      inside_library: importResult ? importResult.insideLibrary === true : prevImported.inside_library === true,
      category: importResult ? importResult.category : (prevImported.category || ''),
      found: importResult ? importResult.found : (Number(prevImported.found) || 0),
      truncated: importResult ? importResult.truncated === true : prevImported.truncated === true,
      added: (importResult ? importResult.added : 0) + urlRegistered.added + onlineResult.added,
      skipped: importResult ? importResult.skipped : 0,
      url_files: urlPaths,
      copies: ownedCopies,
      online: onlineResult.added,
      online_ids: onlineResult.ids,
      online_titles: onlineResult.titles,
    } : null
  }

  const preview = {
    subjectConfig,
    planConfig,
    schedule,
    sticky,
    videoLibrary,
    mode,
    resources: profile.resources,
    video: profile.video,
    imported: importResult ? {
      folder: importResult.folder,
      category: importResult.category,
      found: importResult.found,
      added: importResult.added + onlineResult.added,
      skipped: importResult.skipped,
      truncated: importResult.truncated === true,
      urlFiles: urlRegistered.added,
      online: onlineResult.added,
      titles: importResult.titles.concat(onlineResult.titles),
    } : ((urlRegistered.added > 0 || onlineResult.added > 0) ? { folder: '', category: '', found: urlRegistered.added + onlineResult.added, added: urlRegistered.added + onlineResult.added, skipped: 0, truncated: false, urlFiles: urlRegistered.added, online: onlineResult.added, titles: onlineResult.titles } : null),
    urlFiles: urlRegistered.added,
    onlineVideos: onlineResult.added,
  }
  const files = []
  if (wants.resource) files.push({ key: 'subject', file: SUBJECT_CONFIG_FILE, label: '科目配置.json', data: subjectConfig })
  if (wants.plan) files.push({ key: 'plan', file: PLAN_CONFIG_FILE, label: '规划配置.json', data: planConfig })
  if (wants.course) files.push({ key: 'video', file: VIDEO_LIBRARY_FILE, label: '网课库.json', data: videoLibrary })
  if (wants.sticky) files.push({
    key: 'notes',
    file: STICKY_NOTES_FILE,
    label: '工作台便签.json',
    data: { format: 'control-workbench-sticky-notes', version: 1, updated_at: new Date().toISOString(), notes: sticky.notes },
  })
  if (wants.schedule) files.push({
    key: 'schedule',
    file: SCHEDULE_CALENDAR_FILE,
    label: '课表日历.json',
    data: { format: 'control-workbench-schedule-calendar', version: 1, updated_at: new Date().toISOString(), ...schedule },
  })
  if (profile.modules.includes('daily')) files.push({
    key: 'mode',
    file: MODE_FILE,
    label: '学习模式.json',
    data: { format: 'control-workbench-mode', version: 1, mode, updated_at: new Date().toISOString() },
  })

  const summary = {
    goal: profile.goal,
    goalName: profile.goalName,
    examDate: profile.examDate,
    examTime: profile.examTime,
    daysLeft: profile.examDate ? Math.max(0, quickSetupDaysBetween(profile.today, profile.examDate)) : null,
    subjects: profile.subjects.length,
    weeklyHours: profile.weeklyHours,
    dailyMinutes: profile.dailyMinutes,
    studyDays: profile.studyDays,
    phases: profile.phases.length,
    tasks: wants.schedule ? profile.phases.length + (profile.examDate ? 1 : 0) : 0,
    courses: 0,
    notes: wants.sticky ? 3 : 0,
    videoCategories: wants.course && videoLibrary ? videoLibrary.categories.length : 0,
    urlFiles: wants.course ? urlRegistered.added : 0,
    onlineVideos: wants.course ? onlineResult.added : 0,
    imported: importResult ? {
      folder: importResult.folder,
      category: importResult.category,
      found: importResult.found,
      added: importResult.added + onlineResult.added,
      skipped: importResult.skipped,
      truncated: importResult.truncated === true,
      urlFiles: urlRegistered.added,
      online: onlineResult.added,
    } : ((urlRegistered.added > 0 || onlineResult.added > 0) ? { folder: '', category: '', found: urlRegistered.added + onlineResult.added, added: urlRegistered.added + onlineResult.added, skipped: 0, truncated: false, urlFiles: urlRegistered.added, online: onlineResult.added } : null),
    resources: profile.resources,
    video: profile.video,
    modules: profile.modules,
    independent: true,
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      independent: true,
      summary,
      files: files.map((item) => ({ file: item.label, key: item.key })),
      preview,
    }
  }

  const appliedAt = new Date().toISOString()
  const planDoc = {
    format: QUICK_SETUP_FORMAT,
    version: 1,
    note: '独立的一键配置方案：不改动工作台基本设置。清除时按 baseline 原样恢复配置前文件，并移除本方案导入的网课拷贝。',
    applied_at: appliedAt,
    updated_at: appliedAt,
    baseline_at: baselineAt,
    profile,
    baseline,
    applied: files.map((item) => item.key),
    imported: importedBlock ? { ...importedBlock, copies: ownedCopies } : null,
  }
  const writes = files.concat([{ key: 'planDoc', file: QUICK_SETUP_PLAN_FILE, label: '一键配置方案.json', data: planDoc }])
  const backups = []
  try {
    for (const item of writes) {
      const existed = fs.existsSync(item.file)
      const previous = existed ? fs.readFileSync(item.file, 'utf8') : null
      backups.push({ file: item.file, existed, previous })
      writeJsonAtomic(item.file, item.data)
    }
  } catch (error) {
    for (const item of backups.reverse()) {
      try {
        if (item.existed) fs.writeFileSync(item.file, item.previous, 'utf8')
        else fs.rmSync(item.file, { force: true })
      } catch { /* 回滚失败时保留原错误 */ }
    }
    // 本次已拷贝进网课库的文件也一并清掉，不留孤儿
    for (const abs of (importResult && Array.isArray(importResult.copies) ? importResult.copies : []).slice().reverse()) {
      try {
        const target = path.resolve(WORKBENCH_ROOT, abs)
        if (isVideoPathSafe(target)) {
          fs.rmSync(target, { force: true })
          quickSetupPruneEmptyDirs(path.dirname(target))
        }
      } catch { /* ignore */ }
    }
    return { ok: false, status: 500, error: `写入失败，已回滚：${error && error.message ? error.message : error}` }
  }

  // 写成功后再清掉上一次方案留下、本次不再使用的网课拷贝（失败不影响已写入的方案）
  for (const rel of staleCopies) {
    const abs = path.resolve(WORKBENCH_ROOT, rel)
    if (!isVideoPathSafe(abs)) continue
    try {
      fs.rmSync(abs, { force: true })
      quickSetupPruneEmptyDirs(path.dirname(abs))
    } catch { /* ignore */ }
  }

  return {
    ok: true,
    dryRun: false,
    independent: true,
    appliedAt,
    summary,
    files: files.map((item) => ({ file: item.label, key: item.key })),
    planFile: '一键配置方案.json',
    imported: importResult ? {
      folder: importResult.folder,
      category: importResult.category,
      found: importResult.found,
      added: importResult.added + onlineResult.added,
      skipped: importResult.skipped,
      truncated: importResult.truncated === true,
      urlFiles: urlRegistered.added,
      online: onlineResult.added,
    } : ((urlRegistered.added > 0 || onlineResult.added > 0) ? { folder: '', category: '', found: urlRegistered.added + onlineResult.added, added: urlRegistered.added + onlineResult.added, skipped: 0, truncated: false, urlFiles: urlRegistered.added, online: onlineResult.added } : null),
    preview,
  }
}

/** 一键清除独立方案：按基线原样写回，删掉方案导入的网课拷贝，清理观看历史，最后删方案文件。 */
function clearQuickSetup() {
  const planFile = readJsonFileStrict(QUICK_SETUP_PLAN_FILE, '一键配置方案')
  if (!planFile.ok) return { ok: false, status: 500, error: planFile.error }
  if (!planFile.exists) return { ok: true, cleared: false, message: '当前没有一键配置方案，无需清除' }
  const doc = planFile.value
  if (!doc || doc.format !== QUICK_SETUP_FORMAT || !doc.baseline || typeof doc.baseline !== 'object') {
    return { ok: false, status: 422, error: '一键配置方案文件损坏或缺少基线备份，无法自动还原；请先查看 05-工具/_backup' }
  }
  for (const def of QUICK_SETUP_BASELINE_FILES) {
    const parsed = quickSetupReadBaselineEntry(doc.baseline, def.key)
    if (!parsed.ok) return { ok: false, status: 500, error: parsed.error }
  }

  const backups = []
  try {
    for (const def of QUICK_SETUP_BASELINE_FILES) {
      const parsed = quickSetupReadBaselineEntry(doc.baseline, def.key)
      const existed = fs.existsSync(def.file)
      const previous = existed ? fs.readFileSync(def.file, 'utf8') : null
      backups.push({ file: def.file, existed, previous })
      if (parsed.existed) {
        fs.mkdirSync(path.dirname(def.file), { recursive: true })
        const tmp = `${def.file}.tmp-${process.pid}-${Math.random().toString(16).slice(2, 8)}`
        fs.writeFileSync(tmp, parsed.raw, 'utf8')
        fs.renameSync(tmp, def.file)
      } else {
        fs.rmSync(def.file, { force: true })
      }
    }
  } catch (error) {
    for (const item of backups.reverse()) {
      try {
        if (item.existed) fs.writeFileSync(item.file, item.previous, 'utf8')
        else fs.rmSync(item.file, { force: true })
      } catch { /* ignore */ }
    }
    return { ok: false, status: 500, error: `清除失败，已回滚：${error && error.message ? error.message : error}` }
  }

  // 删除本方案导入时拷贝进网课库的视频与字幕（仅限网课目录内）
  const removedFiles = []
  const copies = doc.imported && Array.isArray(doc.imported.copies) ? doc.imported.copies : []
  for (const rel of copies) {
    const abs = path.resolve(WORKBENCH_ROOT, String(rel || ''))
    if (!isVideoPathSafe(abs)) continue
    try {
      fs.rmSync(abs, { force: true })
      removedFiles.push(String(rel))
      // 网址导入会顺带写同名 .srt 字幕 sidecar；视频副本删掉后字幕也不能留下孤儿文件
      if (/\.(mp4|m4v|webm|mov|mkv)$/i.test(abs)) {
        const stem = abs.replace(/\.[^.\\/]+$/, '')
        for (const ext of ['srt', 'vtt']) {
          const side = `${stem}.${ext}`
          if (!isVideoPathSafe(side)) continue
          try {
            if (fs.existsSync(side)) {
              fs.rmSync(side, { force: true })
              removedFiles.push(path.relative(WORKBENCH_ROOT, side).split(path.sep).join('/'))
            }
          } catch { /* ignore */ }
        }
      }
      quickSetupPruneEmptyDirs(path.dirname(abs))
    } catch { /* ignore */ }
  }

  // 清理观看历史里已经不存在的视频记录
  try {
    const videoEntry = quickSetupReadBaselineEntry(doc.baseline, 'video')
    const allowed = new Set((videoEntry.ok && videoEntry.existed && Array.isArray(videoEntry.value.videos) ? videoEntry.value.videos : [])
      .map((item) => String((item && item.id) || ''))
      .filter(Boolean))
    const history = readVideoHistory()
    const items = history.items && typeof history.items === 'object' ? history.items : {}
    const nextItems = {}
    let changed = false
    for (const [id, val] of Object.entries(items)) {
      if (allowed.has(id)) nextItems[id] = val
      else changed = true
    }
    if (changed) saveVideoHistory({ items: nextItems })
  } catch (error) {
    console.warn('[control-workbench] 清理网课观看历史失败：', error)
  }

  try {
    fs.rmSync(QUICK_SETUP_PLAN_FILE, { force: true })
  } catch { /* ignore */ }

  return {
    ok: true,
    cleared: true,
    clearedAt: new Date().toISOString(),
    restored: QUICK_SETUP_BASELINE_FILES.map((def) => def.label),
    removedFiles,
    message: '已清除一键配置方案，工作台已恢复到配置前的基本设置',
  }
}

async function handleQuickSetupRequest(request) {
  if (request.method === 'GET') {
    const snapshot = quickSetupSnapshot()
    return jsonResponse(snapshot, snapshot.ok ? 200 : 500)
  }
  if (request.method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET 或 POST 请求' }, 405)
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: '请求体格式不正确' }, 400)
  const action = String(body.action || '').trim()
  if (action === 'clear') {
    const result = clearQuickSetup()
    return jsonResponse(result, result.ok ? 200 : (result.status || 500))
  }
  if (action === 'preview-import') {
    const preview = quickSetupPreviewVideoFolder(body.folder)
    return jsonResponse(preview, preview.ok ? 200 : (preview.status || 400))
  }
  if (action === 'import-url') {
    if (body.url !== undefined && body.url !== null && typeof body.url !== 'string') {
      return jsonResponse({ ok: false, error: '网址必须是文本' }, 400)
    }
    try {
      const category = quickSetupSanitizeCategoryName(body.category || '')
      const result = await quickSetupImportVideoUrl(body.url || '', { category, maxParts: body.maxParts })
      return jsonResponse(result, result.ok ? 200 : (result.status || 400))
    } catch (error) {
      return jsonResponse({ ok: false, error: `导入失败：${error && error.message ? error.message : error}` }, 500)
    }
  }
  if (action === 'discard-url') {
    // 只清理客户端明确标记为本次新建的归属文件；旧客户端只传字符串 files 或复用到的已有文件一律不删
    const owned = Array.isArray(body.ownedFiles)
      ? body.ownedFiles
      : (Array.isArray(body.files) ? body.files.filter((f) => f && typeof f === 'object' && f.owned === true).map((f) => f.path) : [])
    const result = quickSetupDiscardUrlFiles(owned)
    return jsonResponse(result, 200)
  }
  if (action) return jsonResponse({ ok: false, error: `未知 action：${action}` }, 400)
  const rawProfile = body.profile && typeof body.profile === 'object' ? body.profile : body
  const normalized = normalizeQuickSetupProfile(rawProfile)
  if (normalized.error) return jsonResponse({ ok: false, error: normalized.error }, 400)
  const result = applyQuickSetup(normalized.value, { dryRun: body.dryRun === true })
  return jsonResponse(result, result.ok ? 200 : (result.status || 500))
}
function normalizeStickyNote(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || '').trim()
  const text = String(raw.text || '').trim().slice(0, STICKY_TEXT_MAX)
  if (!id || !text) return null
  const now = new Date().toISOString()
  const created = typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : now
  return {
    id,
    text,
    color: STICKY_COLORS.has(raw.color) ? raw.color : 'amber',
    pinned: raw.pinned === true,
    done: raw.done === true,
    created_at: created,
    updated_at: typeof raw.updated_at === 'string' && raw.updated_at ? raw.updated_at : created,
  }
}

function readStickyNotesFile() {
  let raw
  try {
    raw = fs.readFileSync(STICKY_NOTES_FILE, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { ok: true, format: 'control-workbench-sticky-notes', version: 1, updated_at: null, notes: [] }
    }
    return { ok: false, error: `读取便签失败：${error && error.message ? error.message : error}` }
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    return { ok: false, error: `便签文件不是合法 JSON：${error && error.message ? error.message : error}` }
  }
  if (!parsed || !Array.isArray(parsed.notes)) {
    return { ok: false, error: '便签文件结构异常：缺少 notes 数组' }
  }
  return {
    ok: true,
    format: 'control-workbench-sticky-notes',
    version: 1,
    updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : null,
    notes: parsed.notes.map(normalizeStickyNote).filter(Boolean),
  }
}

function saveStickyNotes(notes) {
  const next = {
    format: 'control-workbench-sticky-notes',
    version: 1,
    updated_at: new Date().toISOString(),
    notes,
  }
  writeJsonAtomic(STICKY_NOTES_FILE, next)
  return { ok: true, ...next }
}

async function handleStickyNotesRequest(request) {
  const current = readStickyNotesFile()
  if (!current.ok) return jsonResponse({ ok: false, error: current.error }, 500)
  if (request.method === 'GET') return jsonResponse({ ok: true, format: current.format, version: 1, updated_at: current.updated_at, notes: current.notes })

  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: '请求体格式不正确' }, 400)
  const action = String(body.action || '').trim()
  const now = new Date().toISOString()
  const notes = current.notes.map((note) => ({ ...note }))

  if (action === 'create') {
    const text = String(body.text || '').trim().slice(0, STICKY_TEXT_MAX)
    if (!text) return jsonResponse({ ok: false, error: '便签内容不能为空' }, 400)
    if (notes.length >= STICKY_MAX_NOTES) return jsonResponse({ ok: false, error: `最多保存 ${STICKY_MAX_NOTES} 条便签` }, 400)
    let id = ''
    do {
      id = `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    } while (notes.some((note) => note.id === id))
    const note = normalizeStickyNote({
      id,
      text,
      color: STICKY_COLORS.has(body.color) ? body.color : 'amber',
      pinned: body.pinned === true,
      done: body.done === true,
      created_at: now,
      updated_at: now,
    })
    notes.unshift(note)
    try {
      return jsonResponse(saveStickyNotes(notes))
    } catch (error) {
      return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
    }
  }

  if (action === 'update') {
    const id = String(body.id || '').trim()
    const index = notes.findIndex((note) => note.id === id)
    if (index < 0) return jsonResponse({ ok: false, error: '便签不存在' }, 404)
    const note = { ...notes[index] }
    if (body.text !== undefined) {
      const text = String(body.text || '').trim().slice(0, STICKY_TEXT_MAX)
      if (!text) return jsonResponse({ ok: false, error: '便签内容不能为空' }, 400)
      note.text = text
    }
    if (body.color !== undefined && STICKY_COLORS.has(body.color)) note.color = body.color
    if (typeof body.pinned === 'boolean') note.pinned = body.pinned
    if (typeof body.done === 'boolean') note.done = body.done
    note.updated_at = now
    notes[index] = note
    try {
      return jsonResponse(saveStickyNotes(notes))
    } catch (error) {
      return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
    }
  }

  if (action === 'delete') {
    const id = String(body.id || '').trim()
    const next = notes.filter((note) => note.id !== id)
    if (next.length === notes.length) return jsonResponse({ ok: false, error: '便签不存在' }, 404)
    try {
      return jsonResponse(saveStickyNotes(next))
    } catch (error) {
      return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
    }
  }

  if (action === 'clear_done') {
    try {
      return jsonResponse(saveStickyNotes(notes.filter((note) => !note.done)))
    } catch (error) {
      return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
    }
  }

  return jsonResponse({ ok: false, error: `不支持的便签操作：${action || '(空)'}` }, 400)
}

function defaultScheduleSemester() {
  return { name: '2026–2027 学年第一学期', start: '2026-09-14', end: '2027-01-31' }
}

function validScheduleDate(value) {
  const text = String(value || '').trim()
  if (!SCHEDULE_DATE_RE.test(text)) return ''
  const [y, m, d] = text.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return ''
  return text
}

function scheduleWeekSpan(startValue, endValue) {
  const start = validScheduleDate(startValue)
  if (!start) return 1
  const endRaw = validScheduleDate(endValue)
  const end = endRaw && endRaw >= start ? endRaw : start
  const [sy, sm, sd] = start.split('-').map(Number)
  const monday = new Date(sy, sm - 1, sd)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const [ey, em, ed] = end.split('-').map(Number)
  const startUtc = Date.UTC(monday.getFullYear(), monday.getMonth(), monday.getDate())
  const endUtc = Date.UTC(ey, em - 1, ed)
  return Math.max(1, Math.ceil(((endUtc - startUtc) / 86400000 + 1) / 7))
}

function scheduleCourseParityFitsRange(weekStart, weekEnd, parity) {
  if (parity === 'odd') return weekStart % 2 === 1 || weekStart < weekEnd
  if (parity === 'even') return weekStart % 2 === 0 || weekStart < weekEnd
  return true
}

function normalizeScheduleSemester(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const fallback = defaultScheduleSemester()
  let name = String(src.name || fallback.name).trim().slice(0, 40)
  if (!name) name = fallback.name
  let start = validScheduleDate(src.start) || fallback.start
  let end = validScheduleDate(src.end) || fallback.end
  if (end < start) end = start
  return { name, start, end }
}

function defaultSchedulePeriods() {
  return {
    winter: SCHEDULE_PERIOD_DEFAULTS.winter.map((slot) => slot.slice()),
    summer: SCHEDULE_PERIOD_DEFAULTS.summer.map((slot) => slot.slice()),
  }
}

/** 容错归一化：已存文件里缺失或损坏的节次回退到默认作息，不影响旧课表读取。 */
function normalizeSchedulePeriods(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const defaults = defaultSchedulePeriods()
  const one = (key) => Array.from({ length: SCHEDULE_PERIOD_COUNT }, (_, index) => {
    const list = Array.isArray(src[key]) ? src[key] : null
    const item = list ? list[index] : null
    const start = String(Array.isArray(item) ? item[0] : '').trim()
    const end = String(Array.isArray(item) ? item[1] : '').trim()
    if (!SCHEDULE_TIME_RE.test(start) || !SCHEDULE_TIME_RE.test(end) || end <= start) {
      return defaults[key][index].slice()
    }
    return [start, end]
  })
  return { winter: one('winter'), summer: one('summer') }
}

/** 写入前严格校验（update_periods 用）：12 节齐全、HH:MM、结束晚于开始。 */
function parseSchedulePeriodsInput(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'periods 必须是包含 winter / summer 的对象' }
  const out = {}
  for (const key of ['winter', 'summer']) {
    const label = key === 'winter' ? '冬季' : '夏季'
    const list = raw[key]
    if (!Array.isArray(list) || list.length !== SCHEDULE_PERIOD_COUNT) {
      return { error: `${label}作息需要提供 12 节课的起止时间` }
    }
    const slots = []
    for (let i = 0; i < SCHEDULE_PERIOD_COUNT; i += 1) {
      const item = list[i]
      const start = String(Array.isArray(item) ? item[0] : '').trim()
      const end = String(Array.isArray(item) ? item[1] : '').trim()
      if (!SCHEDULE_TIME_RE.test(start) || !SCHEDULE_TIME_RE.test(end)) {
        return { error: `${label}第 ${i + 1} 节时间格式应为 HH:MM` }
      }
      if (end <= start) {
        return { error: `${label}第 ${i + 1} 节结束时间必须晚于开始时间` }
      }
      slots.push([start, end])
    }
    out[key] = slots
  }
  return { value: out }
}

function normalizeScheduleCourse(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || '').trim()
  const name = String(raw.name || '').trim().slice(0, 60)
  if (!id || !name) return null
  const weekday = Math.min(7, Math.max(1, Math.round(Number(raw.weekday) || 1)))
  const start = Math.min(12, Math.max(1, Math.round(Number(raw.start_period) || 1)))
  const end = Math.min(12, Math.max(start, Math.round(Number(raw.end_period) || start)))
  const weekStart = Math.min(SCHEDULE_WEEK_MAX, Math.max(1, Math.round(Number(raw.week_start) || 1)))
  const weekEnd = Math.min(SCHEDULE_WEEK_MAX, Math.max(weekStart, Math.round(Number(raw.week_end) || weekStart)))
  const parity = SCHEDULE_PARITIES.has(String(raw.week_parity || '')) ? String(raw.week_parity) : 'all'
  return {
    id,
    name,
    weekday,
    start_period: start,
    end_period: end,
    location: String(raw.location || '').trim().slice(0, 60),
    teacher: String(raw.teacher || '').trim().slice(0, 30),
    week_start: weekStart,
    week_end: weekEnd,
    week_parity: parity,
    note: String(raw.note || '').trim().slice(0, 200),
    demo: raw.demo === true,
  }
}

function normalizeScheduleEvent(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || '').trim()
  const title = String(raw.title || '').trim().slice(0, 60)
  const date = validScheduleDate(raw.date)
  if (!id || !title || !date) return null
  const rawTime = String(raw.time || '').trim()
  const time = SCHEDULE_TIME_RE.test(rawTime) ? rawTime : ''
  const type = isScheduleEventType(raw.type) ? String(raw.type) : 'todo'
  const now = new Date().toISOString()
  const created = typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : now
  return {
    id,
    title,
    date,
    time,
    type,
    note: String(raw.note || '').trim().slice(0, 500),
    done: type === 'todo' && raw.done === true,
    demo: raw.demo === true,
    created_at: created,
    updated_at: typeof raw.updated_at === 'string' && raw.updated_at ? raw.updated_at : created,
  }
}

function sortScheduleCourses(courses) {
  return courses.slice().sort((a, b) => (a.weekday - b.weekday)
    || (a.start_period - b.start_period)
    || (a.end_period - b.end_period)
    || String(a.name).localeCompare(String(b.name), 'zh'))
}

function sortScheduleEvents(events) {
  return events.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))
    || String(a.time || '').localeCompare(String(b.time || ''))
    || String(a.title).localeCompare(String(b.title), 'zh'))
}

function normalizeScheduleCalendar(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const courses = Array.isArray(src.courses) ? src.courses.map(normalizeScheduleCourse).filter(Boolean) : []
  const events = Array.isArray(src.events) ? src.events.map(normalizeScheduleEvent).filter(Boolean) : []
  return {
    semester: normalizeScheduleSemester(src.semester),
    periods: normalizeSchedulePeriods(src.periods),
    courses: sortScheduleCourses(courses),
    events: sortScheduleEvents(events),
  }
}

function defaultScheduleCalendar() {
  const semester = defaultScheduleSemester()
  const courses = [
    { id: 'demo_c1', name: '自动控制原理', weekday: 1, start_period: 1, end_period: 2, location: '教二楼 302', teacher: '张老师', week_start: 1, week_end: 16, week_parity: 'all', note: '第三章 根轨迹 · 提前 10 分钟到教室', demo: true },
    { id: 'demo_c2', name: '高等数学', weekday: 2, start_period: 3, end_period: 4, location: '阶梯教室 101', teacher: '李老师', week_start: 1, week_end: 16, week_parity: 'all', note: '带好习题册与计算器', demo: true },
    { id: 'demo_c3', name: '大学英语', weekday: 3, start_period: 3, end_period: 4, location: '南教 201', teacher: '王老师', week_start: 1, week_end: 16, week_parity: 'all', note: '', demo: true },
    { id: 'demo_c4', name: '模拟电子技术', weekday: 4, start_period: 5, end_period: 6, location: '实验楼 B204', teacher: '陈老师', week_start: 1, week_end: 16, week_parity: 'all', note: '实验课 · 预习共射放大电路', demo: true },
    { id: 'demo_c5', name: '信号与系统', weekday: 5, start_period: 3, end_period: 4, location: '教三楼 105', teacher: '周老师', week_start: 1, week_end: 16, week_parity: 'all', note: '第四章 傅里叶变换', demo: true },
    { id: 'demo_c6', name: '工程力学', weekday: 5, start_period: 7, end_period: 8, location: '教一楼 208', teacher: '赵老师', week_start: 1, week_end: 16, week_parity: 'all', note: '习题课 · 带直尺', demo: true },
  ]
  const events = [
    { id: 'demo_e1', title: '周五复盘：整理信号与系统第 4 章公式', date: '2026-12-18', time: '19:30', type: 'note', note: '把傅里叶变换性质画成一张思维导图，顺手过一遍本周错题。', done: false, demo: true },
    { id: 'demo_e2', title: '交自动控制原理实验报告', date: '2026-12-21', time: '20:00', type: 'todo', note: '整理根轨迹与频域分析两部分，附仿真截图。', done: false, demo: true },
    { id: 'demo_e3', title: '自动控制原理模拟自测', date: '2026-12-24', time: '09:00', type: 'exam', note: '第三章至第五章，限时 2 小时，做完先对答案标记薄弱点。', done: false, demo: true },
    { id: 'demo_e4', title: '期末考试周开始', date: '2027-01-11', time: '09:00', type: 'exam', note: '各科具体安排以教务处通知为准。', done: false, demo: true },
    { id: 'demo_e5', title: '寒假开始', date: '2027-02-01', time: '', type: 'event', note: '2027-02-01 至 2027-02-28。', done: false, demo: true },
    { id: 'demo_e6', title: '第二学期开课', date: '2027-03-01', time: '08:00', type: 'event', note: '2 月 27–28 日报到，3 月 1 日正式上课。', done: false, demo: true },
    { id: 'demo_e7', title: '考研初试', date: '2028-12-23', time: '08:30', type: 'exam', note: '以官方公告为准，按阶段稳步推进。', done: false, demo: true },
  ]
  return { semester, ...normalizeScheduleCalendar({ courses, events }) }
}

function readScheduleCalendarFile() {
  let raw
  try {
    raw = fs.readFileSync(SCHEDULE_CALENDAR_FILE, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { ok: true, exists: false, format: 'control-workbench-schedule-calendar', version: 1, updated_at: null, ...defaultScheduleCalendar() }
    }
    return { ok: false, error: `读取课表日历失败：${error && error.message ? error.message : error}` }
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    return { ok: false, error: `课表日历文件不是合法 JSON：${error && error.message ? error.message : error}` }
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.courses) || !Array.isArray(parsed.events)) {
    return { ok: false, error: '课表日历文件结构异常：缺少 courses / events 数组' }
  }
  return {
    ok: true,
    exists: true,
    format: 'control-workbench-schedule-calendar',
    version: 1,
    updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : null,
    ...normalizeScheduleCalendar(parsed),
  }
}

function saveScheduleCalendar(payload) {
  const norm = normalizeScheduleCalendar(payload)
  const next = {
    format: 'control-workbench-schedule-calendar',
    version: 1,
    updated_at: new Date().toISOString(),
    semester: norm.semester,
    periods: norm.periods,
    courses: norm.courses,
    events: norm.events,
  }
  writeJsonAtomic(SCHEDULE_CALENDAR_FILE, next)
  return { ok: true, exists: true, ...next }
}

function parseScheduleCourseInput(body, base) {
  const src = base ? { ...base, ...body } : body
  const name = String(src.name || '').trim()
  if (!name) return { error: '课程名称不能为空' }
  if (name.length > 60) return { error: '课程名称不能超过 60 个字符' }
  const weekday = Number(src.weekday)
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return { error: '星期必须是 1–7' }
  const start = Number(src.start_period)
  const end = Number(src.end_period === undefined ? start : src.end_period)
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > 12 || start > end) {
    return { error: '节次必须是 1–12，且开始节次不能晚于结束节次' }
  }
  const weekStart = Number(src.week_start === undefined ? 1 : src.week_start)
  const weekEnd = Number(src.week_end === undefined ? weekStart : src.week_end)
  if (!Number.isInteger(weekStart) || !Number.isInteger(weekEnd) || weekStart < 1 || weekEnd > SCHEDULE_WEEK_MAX || weekStart > weekEnd) {
    return { error: `周次必须在 1–${SCHEDULE_WEEK_MAX} 之间，且起始周不能晚于结束周` }
  }
  const parity = String(src.week_parity || 'all')
  if (!SCHEDULE_PARITIES.has(parity)) return { error: '单双周参数不正确' }
  if (!scheduleCourseParityFitsRange(weekStart, weekEnd, parity)) {
    return { error: '单双周与周次范围不匹配：该课程不会出现在任何一周' }
  }
  const location = String(src.location || '').trim().slice(0, 60)
  const teacher = String(src.teacher || '').trim().slice(0, 30)
  const note = String(src.note || '').trim().slice(0, 200)
  return { value: { name, weekday, start_period: start, end_period: end, location, teacher, week_start: weekStart, week_end: weekEnd, week_parity: parity, note } }
}

function parseScheduleEventInput(body, base) {
  const src = base ? { ...base, ...body } : body
  const title = String(src.title || '').trim()
  if (!title) return { error: '事项标题不能为空' }
  if (title.length > 60) return { error: '事项标题不能超过 60 个字符' }
  const date = validScheduleDate(src.date)
  if (!date) return { error: '日期必须是合法的 YYYY-MM-DD' }
  const type = String(src.type || 'todo')
  if (!isScheduleEventType(type)) return { error: '事项类型不正确' }
  const rawTime = String(src.time || '').trim()
  if (rawTime && !SCHEDULE_TIME_RE.test(rawTime)) return { error: '时间必须是 HH:MM' }
  const note = String(src.note || '').trim().slice(0, 500)
  return { value: { title, date, time: rawTime, type, note, done: type === 'todo' && src.done === true } }
}

async function handleScheduleCalendarRequest(request) {
  const current = readScheduleCalendarFile()
  if (!current.ok) return jsonResponse({ ok: false, error: current.error }, 500)
  if (request.method === 'GET') {
    return jsonResponse({
      ok: true,
      exists: current.exists,
      format: 'control-workbench-schedule-calendar',
      version: 1,
      updated_at: current.updated_at,
      semester: current.semester,
      periods: current.periods,
      courses: current.courses,
      events: current.events,
    })
  }

  if (request.method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET 或 POST 请求' }, 405)

  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  if (!body || typeof body !== 'object') return jsonResponse({ ok: false, error: '请求体格式不正确' }, 400)
  const action = String(body.action || '').trim()
  const now = new Date().toISOString()
  const working = {
    semester: { ...current.semester },
    periods: normalizeSchedulePeriods(current.periods),
    courses: current.courses.map((course) => ({ ...course })),
    events: current.events.map((event) => ({ ...event })),
  }
  const saveWorking = () => {
    try {
      return jsonResponse(saveScheduleCalendar(working))
    } catch (error) {
      return jsonResponse({ ok: false, error: error?.message || String(error) }, 500)
    }
  }

  if (action === 'update_semester') {
    const raw = body.semester && typeof body.semester === 'object' ? body.semester : body
    const name = String(raw.name === undefined ? working.semester.name : raw.name).trim()
    if (!name) return jsonResponse({ ok: false, error: '学期名称不能为空' }, 400)
    if (name.length > 40) return jsonResponse({ ok: false, error: '学期名称不能超过 40 个字符' }, 400)
    const start = String(raw.start === undefined ? working.semester.start : raw.start).trim()
    const end = String(raw.end === undefined ? working.semester.end : raw.end).trim()
    if (!validScheduleDate(start) || !validScheduleDate(end)) return jsonResponse({ ok: false, error: '开学日期和结束日期必须是合法的 YYYY-MM-DD' }, 400)
    if (end < start) return jsonResponse({ ok: false, error: '学期结束日期不能早于开学日期' }, 400)
    if (scheduleWeekSpan(start, end) > SCHEDULE_WEEK_MAX) {
      return jsonResponse({ ok: false, error: `学期跨度不能超过 ${SCHEDULE_WEEK_MAX} 周` }, 400)
    }
    working.semester = { name, start, end }
    return saveWorking()
  }

  if (action === 'update_periods') {
    const source = body.periods && typeof body.periods === 'object' ? body.periods : body
    const parsed = parseSchedulePeriodsInput(source)
    if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, 400)
    working.periods = parsed.value
    return saveWorking()
  }

  if (action === 'reset_periods') {
    const term = String(body.term || '').trim()
    if (term !== 'winter' && term !== 'summer') {
      return jsonResponse({ ok: false, error: 'term 只能是 winter 或 summer' }, 400)
    }
    working.periods[term] = defaultSchedulePeriods()[term]
    return saveWorking()
  }

  if (action === 'create_course') {
    if (working.courses.length >= SCHEDULE_COURSE_MAX) return jsonResponse({ ok: false, error: `最多保存 ${SCHEDULE_COURSE_MAX} 门课程` }, 400)
    const parsed = parseScheduleCourseInput(body)
    if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, 400)
    let id = ''
    do {
      id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    } while (working.courses.some((course) => course.id === id))
    working.courses.push({ id, ...parsed.value, demo: false })
    return saveWorking()
  }

  if (action === 'update_course') {
    const id = String(body.id || '').trim()
    const index = working.courses.findIndex((course) => course.id === id)
    if (index < 0) return jsonResponse({ ok: false, error: '课程不存在' }, 404)
    const parsed = parseScheduleCourseInput(body, working.courses[index])
    if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, 400)
    working.courses[index] = { ...parsed.value, id, demo: false }
    return saveWorking()
  }

  if (action === 'delete_course') {
    const id = String(body.id || '').trim()
    const next = working.courses.filter((course) => course.id !== id)
    if (next.length === working.courses.length) return jsonResponse({ ok: false, error: '课程不存在' }, 404)
    working.courses = next
    return saveWorking()
  }

  if (action === 'create_event') {
    if (working.events.length >= SCHEDULE_EVENT_MAX) return jsonResponse({ ok: false, error: `最多保存 ${SCHEDULE_EVENT_MAX} 条日程事项` }, 400)
    const parsed = parseScheduleEventInput(body)
    if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, 400)
    let id = ''
    do {
      id = `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    } while (working.events.some((event) => event.id === id))
    working.events.push({ id, ...parsed.value, demo: false, created_at: now, updated_at: now })
    return saveWorking()
  }

  if (action === 'update_event') {
    const id = String(body.id || '').trim()
    const index = working.events.findIndex((event) => event.id === id)
    if (index < 0) return jsonResponse({ ok: false, error: '日程事项不存在' }, 404)
    const parsed = parseScheduleEventInput(body, working.events[index])
    if (parsed.error) return jsonResponse({ ok: false, error: parsed.error }, 400)
    const prev = working.events[index]
    working.events[index] = {
      ...parsed.value,
      id,
      demo: false,
      created_at: prev.created_at || now,
      updated_at: now,
    }
    return saveWorking()
  }

  if (action === 'delete_event') {
    const id = String(body.id || '').trim()
    const next = working.events.filter((event) => event.id !== id)
    if (next.length === working.events.length) return jsonResponse({ ok: false, error: '日程事项不存在' }, 404)
    working.events = next
    return saveWorking()
  }

  if (action === 'clear_demo') {
    working.courses = working.courses.filter((course) => !course.demo)
    working.events = working.events.filter((event) => !event.demo)
    return saveWorking()
  }

  if (action === 'load_demo') {
    const demo = defaultScheduleCalendar()
    const coursesToAdd = demo.courses.filter((course) => !working.courses.some((item) => item.id === course.id))
    const eventsToAdd = demo.events.filter((event) => !working.events.some((item) => item.id === event.id))
    if (working.courses.length + coursesToAdd.length > SCHEDULE_COURSE_MAX || working.events.length + eventsToAdd.length > SCHEDULE_EVENT_MAX) {
      return jsonResponse({ ok: false, error: '加入示例数据后会超过数量上限' }, 400)
    }
    coursesToAdd.forEach((course) => working.courses.push({ ...course }))
    eventsToAdd.forEach((event) => working.events.push({ ...event }))
    return saveWorking()
  }

  return jsonResponse({ ok: false, error: `不支持的课表日历操作：${action || '(空)'}` }, 400)
}

function videoPublic(record, history) {
  const local = record.source === 'local'
  return {
    ...record,
    play_url: local
      ? `${VIDEO_STREAM_ROUTE}?id=${encodeURIComponent(record.id)}`
      : record.url,
    subtitle_url: record.subtitle
      ? `${VIDEO_SUBTITLE_ROUTE}?id=${encodeURIComponent(record.id)}`
      : '',
    subtitle_job: (() => {
      const job = videoSubtitleActiveJob(record.id)
      return job ? videoSubtitleJobPublic(job) : null
    })(),
    history: history.items[record.id] || null,
  }
}

function videoLibraryPayload() {
  const lib = readVideoLibrary()
  const history = readVideoHistory()
  const videos = lib.videos.map((item) => videoPublic(item, history))
  const watched = videos.filter((item) => item.history && Number(item.history.position) > 0).length
  return {
    ok: true,
    format: 'control-workbench-videos',
    version: 1,
    root: path.relative(WORKBENCH_ROOT, VIDEO_DIR).replace(/\\/g, '/'),
    categories: lib.categories,
    videos,
    stats: {
      total: videos.length,
      categories: lib.categories.length,
      watched,
      notes: videos.filter((item) => String(item.notes || '').trim()).length,
    },
  }
}

function newVideoId() {
  return `v-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`
}

function videoTitleFromName(name) {
  return path.basename(String(name || ''), path.extname(String(name || ''))).trim() || '未命名网课'
}

function isVideoPathSafe(abs) {
  const rel = path.relative(path.resolve(VIDEO_DIR), path.resolve(abs))
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function findSidecarSubtitle(abs) {
  const base = path.join(path.dirname(abs), path.basename(abs, path.extname(abs)))
  for (const ext of ['.vtt', '.srt']) {
    const candidate = `${base}${ext}`
    if (fs.existsSync(candidate)) return path.relative(WORKBENCH_ROOT, candidate).replace(/\\/g, '/')
  }
  return ''
}

function decodeSubtitle(buffer) {
  const utf8 = Buffer.from(buffer).toString('utf8').replace(/^\uFEFF/, '')
  if (!utf8.includes('\uFFFD')) return utf8
  try { return new TextDecoder('gb18030').decode(buffer).replace(/^\uFEFF/, '') } catch { return utf8 }
}

function subtitleToVtt(text) {
  let value = String(text || '').replace(/\r/g, '').replace(/^\uFEFF/, '')
  if (!value.trim()) return ''
  if (!/^\s*WEBVTT\b/i.test(value)) {
    value = value.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    value = `WEBVTT\n\n${value.trim()}\n`
  }
  return value
}

function readVideoSubtitle(record) {
  if (!record || !record.subtitle) return ''
  const abs = path.resolve(WORKBENCH_ROOT, record.subtitle)
  if (!isVideoPathSafe(abs)) return ''
  try { return subtitleToVtt(decodeSubtitle(fs.readFileSync(abs))) } catch { return '' }
}

function removeVideoSubtitleFile(record) {
  if (!record || !record.subtitle) return
  const abs = path.resolve(WORKBENCH_ROOT, record.subtitle)
  const subdir = path.resolve(VIDEO_SUBTITLE_DIR)
  const rel = path.relative(subdir, abs)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return
  try { fs.unlinkSync(abs) } catch { /* 文件已经不在 */ }
}

// 删除本地网课记录时同时清理视频文件与关联字幕（仅限网课目录内的视频文件）。
function removeVideoLocalFile(record) {
  const result = { deleted: false, missing: false, skipped: false, removed: [], warning: '', error: '' }
  if (!record || record.source !== 'local' || !record.path) {
    result.skipped = true
    return result
  }
  const abs = path.resolve(WORKBENCH_ROOT, record.path)
  if (!VIDEO_EXTENSIONS.has(path.extname(abs).toLowerCase())) {
    result.error = '记录路径不是视频文件，已取消删除'
    return result
  }
  if (!isVideoPathSafe(abs)) {
    result.error = '视频文件不在网课目录内，已取消删除'
    return result
  }
  try {
    fs.unlinkSync(abs)
    result.deleted = true
    result.removed.push(path.basename(abs))
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      result.missing = true
      result.removed.push(path.basename(abs))
    } else {
      result.error = `删除视频文件失败：${error && error.message ? error.message : error}`
      return result
    }
  }
  const subtitles = new Set()
  const base = path.join(path.dirname(abs), path.basename(abs, path.extname(abs)))
  for (const ext of ['.vtt', '.srt']) {
    const sidecar = `${base}${ext}`
    if (isVideoPathSafe(sidecar)) subtitles.add(sidecar)
  }
  if (record.subtitle) {
    const subAbs = path.resolve(WORKBENCH_ROOT, record.subtitle)
    const subdir = path.resolve(VIDEO_SUBTITLE_DIR)
    const rel = path.relative(subdir, subAbs)
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) subtitles.add(subAbs)
  }
  for (const file of subtitles) {
    try {
      fs.unlinkSync(file)
      result.removed.push(path.basename(file))
    } catch (error) {
      if (!error || error.code !== 'ENOENT') {
        result.warning = `视频已删除，但字幕文件未删除：${error && error.message ? error.message : error}`
      }
    }
  }
  return result
}

function scanVideoFiles(lib) {
  fs.mkdirSync(VIDEO_DIR, { recursive: true })
  const found = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(abs)
        continue
      }
      if (!entry.isFile() || !VIDEO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue
      found.push(abs)
    }
  }
  walk(VIDEO_DIR)
  const known = new Map(lib.videos.filter((item) => item.path).map((item) => [item.path, item]))
  const added = []
  let updated = 0
  for (const abs of found) {
    const rel = path.relative(VIDEO_DIR, abs).replace(/\\/g, '/')
    const libPath = path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')
    const sidecar = findSidecarSubtitle(abs)
    const existing = known.get(libPath)
    if (existing) {
      // 已入库的视频也可能后来补了同名字幕；扫描时顺手挂上。
      if (sidecar && existing.subtitle !== sidecar) {
        existing.subtitle = sidecar
        existing.subtitle_name = path.basename(sidecar)
        existing.updated_at = new Date().toISOString()
        updated += 1
      }
      continue
    }
    const parts = rel.split('/')
    const category = parts.length > 1 ? parts[0] : '未分类'
    const stat = fs.statSync(abs)
    const now = new Date().toISOString()
    const record = normalizeVideoRecord({
      id: newVideoId(),
      title: videoTitleFromName(abs),
      category,
      source: 'local',
      path: libPath,
      notes: '',
      subtitle: sidecar,
      subtitle_name: sidecar ? path.basename(sidecar) : '',
      duration: 0,
      created_at: now,
      updated_at: now,
    })
    if (record) {
      record.size = stat.size
      lib.videos.push(record)
      if (!lib.categories.includes(category)) lib.categories.push(category)
      added.push(record)
    }
  }
  added.updated = updated
  return added
}

function handleVideoStreamRequest(request) {
  let id = ''
  try { id = new URL(request.url).searchParams.get('id') || '' } catch { /* 空 id */ }
  const lib = readVideoLibrary()
  const record = lib.videos.find((item) => item.id === id && item.source === 'local')
  if (!record || !record.path) return new Response('not found', { status: 404 })
  const abs = path.resolve(WORKBENCH_ROOT, record.path)
  if (!isVideoPathSafe(abs)) return new Response('not found', { status: 404 })
  let stat
  try { stat = fs.statSync(abs) } catch { return new Response('not found', { status: 404 }) }
  const size = stat.size
  const type = videoMime(abs)
  const range = request.headers.get('range')
  if (!range) {
    return new Response(Readable.toWeb(fs.createReadStream(abs)), {
      status: 200,
      headers: {
        'content-type': type,
        'content-length': String(size),
        'accept-ranges': 'bytes',
        'cache-control': 'no-store',
      },
    })
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim())
  if (!match) {
    return new Response('range not satisfiable', {
      status: 416,
      headers: { 'content-range': `bytes */${size}` },
    })
  }
  let start = match[1] ? Number(match[1]) : NaN
  let end = match[2] ? Number(match[2]) : NaN
  if (Number.isNaN(start)) {
    const suffix = Number.isNaN(end) ? 0 : end
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    if (Number.isNaN(end) || end >= size) end = size - 1
  }
  if (!Number.isFinite(start) || start < 0 || start > end || start >= size) {
    return new Response('range not satisfiable', {
      status: 416,
      headers: { 'content-range': `bytes */${size}` },
    })
  }
  return new Response(Readable.toWeb(fs.createReadStream(abs, { start, end })), {
    status: 206,
    headers: {
      'content-type': type,
      'content-length': String(end - start + 1),
      'content-range': `bytes ${start}-${end}/${size}`,
      'accept-ranges': 'bytes',
      'cache-control': 'no-store',
    },
  })
}

function handleImmersiveWallpaperRequest(request) {
  let theme = ''
  let kind = 'video'
  try {
    const url = new URL(request.url)
    theme = url.searchParams.get('theme') || ''
    kind = url.searchParams.get('kind') || 'video'
  } catch { /* 参数异常按未找到处理 */ }
  if (!IMMERSIVE_WALLPAPER_DIR || !IMMERSIVE_WALLPAPER_THEMES.has(theme) || (kind !== 'video' && kind !== 'poster')) {
    return new Response('not found', { status: 404 })
  }
  const abs = path.join(IMMERSIVE_WALLPAPER_DIR, `${theme}.${kind === 'poster' ? 'jpg' : 'mp4'}`)
  let stat
  try { stat = fs.statSync(abs) } catch { return new Response('not found', { status: 404 }) }
  const size = stat.size
  const type = kind === 'poster' ? 'image/jpeg' : 'video/mp4'
  const etag = `"${theme}-${kind}-${size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`
  const cacheHeaders = {
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=86400',
    etag,
  }
  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: cacheHeaders })
  }
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers: { ...cacheHeaders, 'content-type': type, 'content-length': String(size) } })
  }
  const range = request.headers.get('range')
  if (!range) {
    return new Response(Readable.toWeb(fs.createReadStream(abs)), {
      status: 200,
      headers: { ...cacheHeaders, 'content-type': type, 'content-length': String(size) },
    })
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim())
  if (!match) {
    return new Response('range not satisfiable', { status: 416, headers: { 'content-range': `bytes */${size}` } })
  }
  let start = match[1] ? Number(match[1]) : NaN
  let end = match[2] ? Number(match[2]) : NaN
  if (Number.isNaN(start)) {
    const suffix = Number.isNaN(end) ? 0 : end
    start = Math.max(0, size - suffix)
    end = size - 1
  } else if (Number.isNaN(end) || end >= size) {
    end = size - 1
  }
  if (!Number.isFinite(start) || start < 0 || start > end || start >= size) {
    return new Response('range not satisfiable', { status: 416, headers: { 'content-range': `bytes */${size}` } })
  }
  return new Response(Readable.toWeb(fs.createReadStream(abs, { start, end })), {
    status: 206,
    headers: {
      ...cacheHeaders,
      'content-type': type,
      'content-length': String(end - start + 1),
      'content-range': `bytes ${start}-${end}/${size}`,
    },
  })
}

let videoWrite = Promise.resolve()

// ── 网课内例题练习与自动批改（独立文件 05-工具/网课例题.json，不改网课库与学习台账） ──
const VIDEO_EXERCISE_TYPES = new Set(['choice', 'fill', 'judge', 'short'])
const VIDEO_EXERCISE_MAX_PER_VIDEO = 100
const VIDEO_EXERCISE_MAX_ATTEMPTS = 3000
let videoExerciseWrite = Promise.resolve()

function videoExerciseId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`
}

function videoExerciseClean(value, max) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function videoExerciseNorm(value) {
  return String(value === undefined || value === null ? '' : value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/、/g, ',')
    .replace(/\s+/g, '')
    .replace(/[。；;]+$/g, '')
}

function videoExerciseNumber(value) {
  const text = String(value === undefined || value === null ? '' : value).trim().replace(/^\+/, '')
  if (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

function videoExerciseJudge(value) {
  const text = String(value === undefined || value === null ? '' : value).trim().normalize('NFKC').toLowerCase()
  if (['true', 't', '1', '对', '正确', '是', '√', '✓'].includes(text)) return 'true'
  if (['false', 'f', '0', '错', '错误', '否', '×', '✗'].includes(text)) return 'false'
  return ''
}

function videoExerciseSplitList(value, maxItems, maxLen) {
  const raw = Array.isArray(value) ? value : String(value === undefined || value === null ? '' : value).split(/[|\n]+/)
  const out = []
  for (const item of raw) {
    const text = videoExerciseClean(item, maxLen || 180)
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= (maxItems || 12)) break
  }
  return out
}

function videoExerciseKeywords(value) {
  const raw = Array.isArray(value) ? value : String(value === undefined || value === null ? '' : value).split(/[|\n,，;；、]+/)
  const out = []
  for (const item of raw) {
    const text = videoExerciseClean(item, 60)
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= 12) break
  }
  return out
}

function videoExerciseOptionLetter(index) {
  return String.fromCharCode(65 + Math.max(0, Math.min(5, Number(index) || 0)))
}

function videoExerciseAnswerDisplay(question) {
  if (question.type === 'choice') {
    const idx = Math.max(0, question.answer.charCodeAt(0) - 65)
    const opt = question.options[idx] || ''
    return `${question.answer}. ${opt}`.trim()
  }
  if (question.type === 'judge') return question.answer === 'true' ? '正确' : '错误'
  if (question.type === 'fill') return (question.accepted && question.accepted.length ? question.accepted : [question.answer]).join(' / ')
  if (question.keywords && question.keywords.length) {
    return `${question.answer || '（按关键词批改）'} · 关键词：${question.keywords.join('、')}`
  }
  return question.answer || ''
}

function videoExerciseGrade(question, answer) {
  const rawAnswer = String(answer === undefined || answer === null ? '' : answer).trim()
  if (!rawAnswer) return { error: '请先作答再提交批改' }
  const normAnswer = videoExerciseNorm(rawAnswer)
  const base = {
    correct: false,
    score: 0,
    matched_keywords: [],
    total_keywords: 0,
    correct_answer: videoExerciseAnswerDisplay(question),
  }
  if (question.type === 'choice') {
    let picked = rawAnswer.normalize('NFKC').trim().toUpperCase()
    if (/^[1-6]$/.test(picked)) picked = videoExerciseOptionLetter(Number(picked) - 1)
    const letter = /^[A-F]$/.test(picked) ? picked : ''
    const correct = Boolean(letter && letter === question.answer)
    return { ...base, correct, score: correct ? 100 : 0 }
  }
  if (question.type === 'judge') {
    const picked = videoExerciseJudge(rawAnswer)
    const correct = Boolean(picked && picked === question.answer)
    return { ...base, correct, score: correct ? 100 : 0 }
  }
  if (question.type === 'fill') {
    const accepted = Array.isArray(question.accepted) && question.accepted.length ? question.accepted : [question.answer]
    const answerNum = videoExerciseNumber(normAnswer)
    let correct = false
    for (const item of accepted) {
      const needle = videoExerciseNorm(item)
      if (!needle) continue
      if (normAnswer && normAnswer === needle) { correct = true; break }
      const targetNum = videoExerciseNumber(needle)
      if (answerNum !== null && targetNum !== null) {
        const diff = Math.abs(answerNum - targetNum)
        if (diff <= 1e-6 * Math.max(1, Math.abs(answerNum), Math.abs(targetNum))) { correct = true; break }
      }
    }
    return { ...base, correct, score: correct ? 100 : 0 }
  }
  // 简答：有批改关键词时按命中比例给分（≥60% 且至少命中 1 个算正确）；没填关键词则按参考答案精确匹配。
  const keywords = Array.isArray(question.keywords) ? question.keywords.filter(Boolean) : []
  if (keywords.length) {
    const matched = keywords.filter((word) => {
      const needle = videoExerciseNorm(word)
      return needle && normAnswer.includes(needle)
    })
    const ratio = matched.length / keywords.length
    const correct = matched.length > 0 && ratio >= 0.6
    return {
      ...base,
      correct,
      score: Math.round(ratio * 100),
      matched_keywords: matched,
      total_keywords: keywords.length,
    }
  }
  const correct = Boolean(normAnswer && normAnswer === videoExerciseNorm(question.answer))
  return { ...base, correct, score: correct ? 100 : 0 }
}

function normalizeVideoExerciseQuestion(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '例题内容格式不正确' }
  const videoId = videoExerciseClean(raw.video_id, 100)
  if (!videoId) return { ok: false, error: '缺少网课 ID' }
  const type = String(raw.type || '')
  if (!VIDEO_EXERCISE_TYPES.has(type)) return { ok: false, error: '题型只能是单选、填空、判断或简答' }
  const stem = videoExerciseClean(raw.stem, 1000)
  if (!stem) return { ok: false, error: '题干不能为空' }
  const explanation = videoExerciseClean(raw.explanation, 1200)
  const now = new Date().toISOString()
  const existingId = videoExerciseClean(raw.id, 80)
  const base = {
    id: existingId && /^[a-zA-Z0-9_-]{4,80}$/.test(existingId) ? existingId : videoExerciseId('q'),
    video_id: videoId,
    type,
    stem,
    explanation,
    created_at: String(raw.created_at || now),
    updated_at: now,
  }
  if (type === 'choice') {
    const rawOptions = Array.isArray(raw.options) ? raw.options : []
    const options = []
    for (const item of rawOptions.slice(0, 6)) {
      const text = videoExerciseClean(item, 240)
      if (text) options.push(text)
    }
    if (options.length < 2) return { ok: false, error: '单选题至少需要 2 个选项' }
    let letter = String(raw.answer || 'A').trim().normalize('NFKC').toUpperCase()
    if (/^[1-6]$/.test(letter)) letter = videoExerciseOptionLetter(Number(letter) - 1)
    if (!/^[A-F]$/.test(letter)) return { ok: false, error: '请选择单选题的正确答案选项' }
    if (letter.charCodeAt(0) - 65 >= options.length) return { ok: false, error: '正确答案选项超出了选项数量' }
    return { ok: true, value: { ...base, options, answer: letter, accepted: [letter], keywords: [] } }
  }
  if (type === 'judge') {
    const answer = videoExerciseJudge(raw.answer)
    if (!answer) return { ok: false, error: '判断题答案只能选正确或错误' }
    return { ok: true, value: { ...base, options: ['正确', '错误'], answer, accepted: [answer], keywords: [] } }
  }
  if (type === 'fill') {
    const accepted = videoExerciseSplitList(Array.isArray(raw.accepted) ? raw.accepted : raw.answer, 12, 180)
    if (!accepted.length) return { ok: false, error: '填空题至少填写一个正确答案' }
    return { ok: true, value: { ...base, options: [], answer: accepted[0], accepted, keywords: [] } }
  }
  const answer = videoExerciseClean(raw.answer, 1000)
  const keywords = videoExerciseKeywords(raw.keywords)
  if (!answer && !keywords.length) return { ok: false, error: '简答题需要填写参考答案或批改关键词' }
  return { ok: true, value: { ...base, options: [], answer, accepted: answer ? [answer] : [], keywords } }
}

function readVideoExerciseStore() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(VIDEO_EXERCISE_FILE, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.warn('[control-workbench] 读取网课例题失败：', error)
  }
  const questions = []
  const seen = new Set()
  for (const item of Array.isArray(raw.questions) ? raw.questions : []) {
    const checked = normalizeVideoExerciseQuestion(item)
    if (!checked.ok || seen.has(checked.value.id)) continue
    seen.add(checked.value.id)
    questions.push(checked.value)
  }
  const attempts = []
  for (const item of Array.isArray(raw.attempts) ? raw.attempts : []) {
    if (!item || typeof item !== 'object') continue
    const questionId = videoExerciseClean(item.question_id, 80)
    const videoId = videoExerciseClean(item.video_id, 100)
    if (!questionId || !videoId) continue
    attempts.push({
      id: videoExerciseClean(item.id, 80) || videoExerciseId('a'),
      question_id: questionId,
      video_id: videoId,
      answer: String(item.answer === undefined || item.answer === null ? '' : item.answer).slice(0, 1200),
      correct: item.correct === true,
      score: Math.max(0, Math.min(100, Math.round(Number(item.score) || 0))),
      matched_keywords: Array.isArray(item.matched_keywords) ? item.matched_keywords.map((x) => String(x || '')).filter(Boolean).slice(0, 12) : [],
      total_keywords: Math.max(0, Math.round(Number(item.total_keywords) || 0)),
      created_at: String(item.created_at || ''),
    })
  }
  return { version: 1, updated_at: raw.updated_at || null, questions, attempts }
}

function saveVideoExerciseStore(store) {
  const next = {
    version: 1,
    updated_at: new Date().toISOString(),
    questions: Array.isArray(store.questions) ? store.questions : [],
    attempts: Array.isArray(store.attempts) ? store.attempts.slice(-VIDEO_EXERCISE_MAX_ATTEMPTS) : [],
  }
  writeJsonAtomic(VIDEO_EXERCISE_FILE, next)
  return next
}

function videoExercisePayload(store, videoId) {
  const id = String(videoId || '').trim()
  const questions = store.questions.filter((item) => item.video_id === id)
  const questionIds = new Set(questions.map((item) => item.id))
  const attempts = store.attempts
    .filter((item) => item.video_id === id || questionIds.has(item.question_id))
    .slice()
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
  const attempted = new Set(attempts.map((item) => item.question_id))
  const latest = new Map()
  for (const item of attempts) latest.set(item.question_id, item)
  const mastered = questions.filter((q) => {
    const last = latest.get(q.id)
    return Boolean(last && last.correct)
  }).length
  const correctCount = attempts.filter((item) => item.correct).length
  return {
    ok: true,
    video_id: id,
    questions,
    attempts,
    stats: {
      questions: questions.length,
      attempted: attempted.size,
      mastered,
      attempts: attempts.length,
      accuracy: attempts.length ? Math.round((correctCount / attempts.length) * 100) : 0,
    },
  }
}

// ── 网课例题自动识别：只从课程真实字幕 / 章节要点 / 笔记里提取「有明确答案」的例题，不编造题目 ──
function videoExerciseStemKey(value) {
  return String(value || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function videoExerciseSameQuestion(a, b) {
  const stemA = videoExerciseStemKey(a && a.stem)
  const stemB = videoExerciseStemKey(b && b.stem)
  if (!stemA || !stemB) return false
  if (stemA === stemB) return true
  // 同一例题可能同时出现在字幕与章节要点中，摘要会截短题干；只在题型、
  // 答案和完整选项都一致，且题干互为包含关系时去重，避免误删不同题。
  if (String(a && a.type || '') !== String(b && b.type || '')) return false
  const answerA = String(a && (a.answer || (Array.isArray(a.accepted) ? a.accepted[0] : '')) || '').trim().toLowerCase()
  const answerB = String(b && (b.answer || (Array.isArray(b.accepted) ? b.accepted[0] : '')) || '').trim().toLowerCase()
  if (!answerA || answerA !== answerB) return false
  const optionsA = (Array.isArray(a && a.options) ? a.options : []).map(videoExerciseStemKey).filter(Boolean).join('|')
  const optionsB = (Array.isArray(b && b.options) ? b.options : []).map(videoExerciseStemKey).filter(Boolean).join('|')
  if (!optionsA || optionsA !== optionsB || Math.min(stemA.length, stemB.length) < 6) return false
  return stemA.includes(stemB) || stemB.includes(stemA)
}

function videoExerciseOutlineText(outline) {
  if (!outline || typeof outline !== 'object') return '';
  const lines = [];
  if (outline.summary) lines.push(String(outline.summary));
  if (Array.isArray(outline.terms) && outline.terms.length) lines.push(outline.terms.join(' '));
  for (const chapter of Array.isArray(outline.chapters) ? outline.chapters : []) {
    if (!chapter) continue;
    if (chapter.title) lines.push(String(chapter.title));
    if (chapter.summary) lines.push(String(chapter.summary));
    for (const detail of Array.isArray(chapter.details) ? chapter.details : []) {
      if (detail && detail.text) lines.push(String(detail.text));
    }
    for (const point of Array.isArray(chapter.points) ? chapter.points : []) lines.push(String(point));
    for (const key of Array.isArray(chapter.keys) ? chapter.keys : []) lines.push(String(key));
    if (chapter.hint) lines.push(String(chapter.hint));
  }
  return lines.filter(Boolean).join('\n');
}

function videoExerciseParseExamples(rawText) {
  const text = String(rawText || '').replace(/\r/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const result = { candidates: [], skippedNoAnswer: 0, markers: 0 };
  if (!text) return result;
  const markerRe = /(?:【\s*例题?\s*(?:\d+|[一二三四五六七八九十]+)?\s*】|例\s*(?:\d+|[一二三四五六七八九十]+)\s*[：:.、．]|例题\s*(?:\d+|[一二三四五六七八九十]+)?\s*[：:.、．]?)/g;
  const marks = [];
  let hit;
  while ((hit = markerRe.exec(text)) && marks.length < 240) {
    marks.push({ index: hit.index, end: markerRe.lastIndex, marker: hit[0] });
  }
  result.markers = marks.length;
  if (!marks.length) return result;
  const cleanLine = (value, maxLen) => String(value || '').replace(/\s+/g, ' ').replace(/^[\s，,。；;：:、．.]+|[\s，,。；;：:、．.]+$/g, '').trim().slice(0, maxLen);
  const answerIndexRe = /(?:参考\s*答案|正确\s*答案|答案|故选|解析|解\s*[：:])/;
  for (let i = 0; i < marks.length && result.candidates.length < 12; i += 1) {
    const rawBlock = text.slice(marks[i].end, i + 1 < marks.length ? marks[i + 1].index : text.length);
    const block = String(rawBlock || '').replace(/^[\s：:.、．]+/, '').replace(/[ \t]+/g, ' ').trim().slice(0, 2400);
    if (block.length < 10) continue;
    const answerMark = block.match(answerIndexRe);
    const answerStart = answerMark ? answerMark.index : block.length;
    const beforeAnswer = block.slice(0, answerStart);
    // 找出 A/B/C/D 选项位置，要求从 A 开始且连续，避免把公式或英文缩写误认成选项
    const optionRe = /(?:^|(?<=[\s，,。；;：:、]))([A-F])\s*[\.．、:：)）]\s*/g;
    const optionHits = [];
    let om;
    while ((om = optionRe.exec(beforeAnswer))) {
      optionHits.push({ letter: om[1], start: om.index, contentStart: om.index + om[0].length });
    }
    const seq = [];
    let expected = 'A';
    for (const opt of optionHits) {
      if (opt.letter !== expected) continue;
      seq.push(opt);
      expected = String.fromCharCode(expected.charCodeAt(0) + 1);
      if (seq.length >= 4) break;
    }
    const explicitChoice = block.match(/(?:参考\s*答案|正确\s*答案|答案)\s*[：:]?\s*[（(]?\s*([A-F])\s*[）)]?(?![A-Za-z])/) || block.match(/故\s*选\s*[：:]?\s*([A-F])(?![A-Za-z])/);
    if (seq.length >= 2 && seq[0].letter === 'A') {
      const stem = cleanLine(beforeAnswer.slice(0, seq[0].start), 600);
      const options = [];
      for (let oi = 0; oi < seq.length; oi += 1) {
        const end = oi + 1 < seq.length ? seq[oi + 1].start : beforeAnswer.length;
        options.push(cleanLine(beforeAnswer.slice(seq[oi].contentStart, end), 180));
      }
      if (stem.length >= 6 && options.every((item) => item.length >= 1)) {
        const chosen = explicitChoice ? String(explicitChoice[1] || '').toUpperCase() : '';
        if (chosen && chosen.charCodeAt(0) - 65 < options.length) {
          const explanation = answerMark ? cleanLine(block.slice(answerMark.index).replace(/^(?:参考\s*答案|正确\s*答案|答案)\s*[：:]?\s*\(?[A-F]\)?\s*[。；;，,]?\s*/, '').slice(0, 700), 600) : '';
          result.candidates.push({ type: 'choice', stem, options, answer: chosen, explanation });
          continue;
        }
      }
    }
    const answerMatch = block.match(/(?:参考\s*答案|正确\s*答案|答案)\s*[：:]\s*([^\n]{1,220})/);
    if (seq.length >= 2) {
      // 有选项但没有明确答案的题不降级成填空，避免把选项串当答案
      result.skippedNoAnswer += 1;
      continue;
    }
    if (!answerMatch) {
      if (seq.length >= 2 || /例题?/.test(marks[i].marker)) result.skippedNoAnswer += 1;
      continue;
    }
    const answerLine = cleanLine(answerMatch[1], 180);
    const stemOnly = cleanLine(block.slice(0, answerMatch.index), 600);
    if (!answerLine || stemOnly.length < 6) { result.skippedNoAnswer += 1; continue; }
    const judgeValue = answerLine.replace(/[。；;，,\s]/g, '');
    const judgeMap = { '正确': 'true', '对': 'true', '√': 'true', 'T': 'true', 'true': 'true', '错误': 'false', '错': 'false', '×': 'false', 'F': 'false', 'false': 'false' };
    if (Object.prototype.hasOwnProperty.call(judgeMap, judgeValue)) {
      const explanation = cleanLine(block.slice(answerMatch.index + answerMatch[0].length).replace(/^[。；;，,\s]+/, ''), 500);
      result.candidates.push({ type: 'judge', stem: stemOnly, answer: judgeMap[judgeValue], explanation });
      continue;
    }
    // 填空：答案行只接受短答案，过长或包含多句的视为解答题，不自动导入以免误判
    if (answerLine.length <= 60 && !/[。！？!?]/.test(answerLine)) {
      const accepted = answerLine.split(/[；;]|或|\//).map((part) => cleanLine(part, 60)).filter(Boolean).slice(0, 4);
      if (accepted.length) {
        result.candidates.push({ type: 'fill', stem: stemOnly, answer: accepted[0], accepted, explanation: '' });
        continue;
      }
    }
    result.skippedNoAnswer += 1;
  }
  return result;
}

function handleVideoExerciseRequest(request) {
  if (request.method === 'GET') {
    let videoId = ''
    try {
      const url = new URL(request.url || '')
      videoId = String(url.searchParams.get('video_id') || '').trim()
    } catch { /* ignore */ }
    if (!videoId) return jsonResponse({ ok: false, error: '缺少 video_id' }, 400)
    const lib = readVideoLibrary()
    if (!lib.videos.some((item) => item.id === videoId)) return jsonResponse({ ok: false, error: '找不到这节网课' }, 404)
    return jsonResponse(videoExercisePayload(readVideoExerciseStore(), videoId))
  }
  const task = videoExerciseWrite.then(async () => {
    let body
    try { body = await request.json() } catch { return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400) }
    const action = String(body && body.action || '')
    const store = readVideoExerciseStore()
    const lib = readVideoLibrary()
    if (action === 'extract') {
      const videoId = videoExerciseClean(body.video_id, 100)
      const record = lib.videos.find((item) => item.id === videoId)
      if (!record) return jsonResponse({ ok: false, error: '找不到这节网课' }, 404)
      const outlines = readVideoOutlines()
      let outline = outlines.items[videoId] || null
      const subtitleText = record.source === 'local' ? readVideoSubtitle(record) : ''
      let outlineError = ''
      if (!outline && (record.source === 'url' || !subtitleText)) {
        try {
          outline = await videoOutlineBuildForRecord(record)
          outlines.items[videoId] = outline
          saveVideoOutlines(outlines)
        } catch (error) {
          outlineError = error && error.message ? error.message : String(error)
        }
      }
      const cueText = subtitleText ? videoOutlineParseCues(subtitleText).map((cue) => cue.text).join('\n') : ''
      const outlineText = videoExerciseOutlineText(outline)
      const notesText = record.notes ? String(record.notes) : ''
      const markerText = (Array.isArray(record.markers) ? record.markers : []).map((item) => item && item.label ? String(item.label) : '').filter(Boolean).join('\n')
      const text = [cueText, outlineText, notesText, markerText].filter(Boolean).join('\n')
      const sourceLabel = cueText ? '课程字幕' : (outlineText ? '章节要点 / 课程目录' : (notesText ? '重点笔记' : (markerText ? '时间节点' : '')))
      if (!text.trim()) {
        return jsonResponse({
          ...videoExercisePayload(store, videoId),
          extracted: 0, added: 0, skipped_duplicate: 0, skipped_no_answer: 0, source: '',
          message: outlineError ? `读取课程内容失败：${outlineError}` : '这节网课还没有字幕、章节要点或重点笔记，暂时没有可识别的例题来源。先上传字幕 / 生成章节要点后再试。',
        })
      }
      const parsed = videoExerciseParseExamples(text)
      const existingKeys = new Set(store.questions.filter((item) => item.video_id === videoId).map((item) => videoExerciseStemKey(item.stem)))
      const existingCount = store.questions.filter((item) => item.video_id === videoId).length
      let remaining = Math.max(0, VIDEO_EXERCISE_MAX_PER_VIDEO - existingCount)
      const added = []
      let skippedDuplicate = 0
      for (const candidate of parsed.candidates) {
        if (remaining <= 0) break
        const key = videoExerciseStemKey(candidate.stem)
        const nearDuplicate = store.questions.some((item) => item.video_id === videoId && videoExerciseSameQuestion(item, candidate))
        if (!key || existingKeys.has(key) || nearDuplicate) { skippedDuplicate += 1; continue }
        const checked = normalizeVideoExerciseQuestion({ ...candidate, video_id: videoId, id: '', explanation: candidate.explanation || `自动识别来源：${sourceLabel}` })
        if (!checked.ok) continue
        store.questions.push(checked.value)
        existingKeys.add(key)
        added.push(checked.value)
        remaining -= 1
      }
      if (added.length) saveVideoExerciseStore(store)
      const parts = []
      parts.push(added.length ? `已从${sourceLabel || '课程内容'}识别并导入 ${added.length} 道例题` : `已扫描${sourceLabel || '课程内容'}，没有新增例题`)
      if (skippedDuplicate) parts.push(`跳过重复 ${skippedDuplicate} 道`)
      if (parsed.skippedNoAnswer) parts.push(`另有 ${parsed.skippedNoAnswer} 个例题片段缺少明确答案，未自动导入`)
      if (!added.length && !parsed.candidates.length) parts.push('自动识别只导入题干、选项与明确答案都出现的例题，不会编造答案')
      if (outlineError) parts.push(`章节要点读取提示：${outlineError}`)
      return jsonResponse({
        ...videoExercisePayload(store, videoId),
        extracted: parsed.candidates.length,
        added: added.length,
        skipped_duplicate: skippedDuplicate,
        skipped_no_answer: parsed.skippedNoAnswer,
        source: sourceLabel,
        message: `${parts.join('；')}。`,
      })
    }
    if (action === 'create') {
      const videoId = videoExerciseClean(body.video_id, 100)
      if (!lib.videos.some((item) => item.id === videoId)) return jsonResponse({ ok: false, error: '找不到这节网课' }, 404)
      const count = store.questions.filter((item) => item.video_id === videoId).length
      if (count >= VIDEO_EXERCISE_MAX_PER_VIDEO) return jsonResponse({ ok: false, error: `每节网课最多保存 ${VIDEO_EXERCISE_MAX_PER_VIDEO} 道例题` }, 400)
      const checked = normalizeVideoExerciseQuestion({ ...body, video_id: videoId, id: '' })
      if (!checked.ok) return jsonResponse({ ok: false, error: checked.error }, 400)
      store.questions.push(checked.value)
      saveVideoExerciseStore(store)
      return jsonResponse({ ...videoExercisePayload(store, videoId), question: checked.value, message: '例题已保存' })
    }
    if (action === 'delete') {
      const id = videoExerciseClean(body.id, 80)
      const target = store.questions.find((item) => item.id === id)
      if (!target) return jsonResponse({ ok: false, error: '找不到这道例题' }, 404)
      store.questions = store.questions.filter((item) => item.id !== id)
      store.attempts = store.attempts.filter((item) => item.question_id !== id)
      saveVideoExerciseStore(store)
      return jsonResponse({ ...videoExercisePayload(store, target.video_id), message: '例题已删除' })
    }
    if (action === 'attempt') {
      const questionId = videoExerciseClean(body.question_id, 80)
      const question = store.questions.find((item) => item.id === questionId)
      if (!question) return jsonResponse({ ok: false, error: '找不到这道例题' }, 404)
      const answer = String(body.answer === undefined || body.answer === null ? '' : body.answer).slice(0, 1200)
      const result = videoExerciseGrade(question, answer)
      if (result.error) return jsonResponse({ ok: false, error: result.error }, 400)
      const attempt = {
        id: videoExerciseId('a'),
        question_id: question.id,
        video_id: question.video_id,
        answer: answer.slice(0, 1200),
        correct: result.correct === true,
        score: Number(result.score) || 0,
        matched_keywords: Array.isArray(result.matched_keywords) ? result.matched_keywords : [],
        total_keywords: Number(result.total_keywords) || 0,
        created_at: new Date().toISOString(),
      }
      store.attempts.push(attempt)
      saveVideoExerciseStore(store)
      return jsonResponse({ ...videoExercisePayload(store, question.video_id), result, attempt, question })
    }
    return jsonResponse({ ok: false, error: `不支持的例题操作：${action || '空'}` }, 400)
  })
  videoExerciseWrite = task.catch(() => {})
  return task
}

// ── 网课自动分类（本地规则匹配现有分类，只给建议；应用时由客户端逐条确认） ──
const VIDEO_CLASSIFY_RULES = [
  { key: 'auto-control', names: ['自动控制原理', '自动控制', '控制理论', '控制工程', '自控'], keywords: ['自动控制', '自控', '根轨迹', '伯德图', '奈奎斯特', '传递函数', '梅森', '劳斯', '稳态误差', '频域', '时域', '校正', '开环', '闭环', '控制系统'] },
  { key: 'modern-control', names: ['现代控制理论', '现代控制', '状态空间'], keywords: ['状态空间', '能控性', '能观性', '李雅普诺夫', '状态反馈', '状态观测器', '最优控制'] },
  { key: 'calculus', names: ['高等数学', '高数', '微积分'], keywords: ['高等数学', '高数', '微积分', '导数', '微分', '积分', '极限', '级数', '微分方程', '中值定理', '定积分', '不定积分'] },
  { key: 'linear-algebra', names: ['线性代数', '线代'], keywords: ['线性代数', '线代', '矩阵', '行列式', '特征值', '特征向量', '线性方程组', '二次型'] },
  { key: 'probability', names: ['概率论与数理统计', '概率论', '概率统计', '数理统计', '概率'], keywords: ['概率', '随机变量', '分布函数', '数学期望', '方差', '大数定律', '中心极限定理', '参数估计', '假设检验'] },
  { key: 'circuits', names: ['电路原理', '电路分析', '电路基础', '电路'], keywords: ['电路', '电阻', '电容', '电感', '基尔霍夫', 'KCL', 'KVL', '戴维南', '诺顿', '节点电压', '回路电流', '正弦稳态', '三相电路', '一阶电路', '耦合电感'] },
  { key: 'analog-electronics', names: ['模拟电子技术', '模拟电子', '模电'], keywords: ['模拟电子', '模电', '二极管', '三极管', '场效应管', '运算放大器', '运放', '放大电路', '负反馈', '功放'] },
  { key: 'digital-electronics', names: ['数字电子技术', '数字电子', '数电'], keywords: ['数字电子', '数电', '逻辑门', '真值表', '卡诺图', '触发器', '时序逻辑', '组合逻辑', '计数器', '寄存器'] },
  { key: 'signals', names: ['信号与系统', '信号系统', '信号'], keywords: ['信号与系统', '卷积', '傅里叶', '拉普拉斯变换', 'z变换', '采样定理', '冲激响应', '阶跃响应', '频谱'] },
  { key: 'physics', names: ['大学物理', '物理'], keywords: ['大学物理', '物理', '质点', '牛顿定律', '动量', '电磁感应', '麦克斯韦', '热力学', '简谐振动', '波动光学'] },
  { key: 'english', names: ['大学英语', '英语', '四六级', '考研英语'], keywords: ['大学英语', '英语', '四六级', '词汇', '阅读理解', '完形填空', '长难句', '听力', '作文'] },
  { key: 'politics', names: ['思想政治', '政治', '马原', '毛概', '思修', '史纲'], keywords: ['思想政治', '马原', '毛概', '思修', '史纲', '马克思主义', '毛泽东', '思想道德', '中国近现代史'] },
  { key: 'data-structure', names: ['数据结构'], keywords: ['数据结构', '链表', '栈', '队列', '二叉树', '图论', '排序算法', '哈希表', '时间复杂度'] },
  { key: 'computer-organization', names: ['计算机组成原理', '计组'], keywords: ['计算机组成原理', '计组', '指令集', '流水线', '存储器', '总线', 'Cache'] },
  { key: 'operating-system', names: ['操作系统'], keywords: ['操作系统', '进程', '线程', '死锁', '调度算法', '虚拟内存', '文件系统', '页表'] },
  { key: 'computer-network', names: ['计算机网络', '计网'], keywords: ['计算机网络', '计网', 'TCP', 'UDP', 'HTTP', 'IP地址', '子网', '路由', '局域网', 'OSI'] },
]

function videoClassifyRuleFor(category) {
  const cat = videoFindCompact(category)
  if (!cat) return null
  for (const rule of VIDEO_CLASSIFY_RULES) {
    for (const name of rule.names) {
      const short = videoFindCompact(name)
      if (!short) continue
      if (cat.includes(short) || (short.includes(cat) && cat.length >= 2)) return rule
    }
  }
  return null
}

function videoClassifySuggestionFor(video, categories) {
  const title = videoFindCompact(video && video.title)
  const notes = videoFindCompact(video && video.notes)
  if (!title && !notes) return null
  let best = null
  for (const category of categories) {
    const name = String(category || '').trim()
    if (!name || name === '未分类' || name === '全部') continue
    const compact = videoFindCompact(name)
    if (!compact) continue
    let score = 0
    const reasons = []
    let titleDirect = false
    if (title && compact.length >= 2 && title.includes(compact)) {
      score += 8
      titleDirect = true
      reasons.push(`标题命中分类名「${name}」`)
    } else if (notes && compact.length >= 2 && notes.includes(compact)) {
      score += 3
      reasons.push(`笔记命中分类名「${name}」`)
    }
    let short = compact
    for (const suffix of ['原理', '理论', '概论', '基础', '教程', '技术', '分析', '导论', '方法']) {
      if (short.endsWith(suffix) && short.length - suffix.length >= 2) {
        short = short.slice(0, short.length - suffix.length)
        break
      }
    }
    if (short !== compact && short.length >= 2) {
      if (title && title.includes(short)) {
        score += 4
        reasons.push(`标题命中关键词「${short}」`)
      } else if (notes && notes.includes(short)) {
        score += 2
        reasons.push(`笔记命中关键词「${short}」`)
      }
    }
    const rule = videoClassifyRuleFor(name)
    if (rule) {
      const hits = []
      for (const keyword of rule.keywords) {
        const needle = videoFindCompact(keyword)
        if (!needle || needle.length < 2) continue
        if ((title && title.includes(needle)) || (notes && notes.includes(needle))) hits.push(keyword)
      }
      if (hits.length) {
        score += Math.min(8, hits.length * 2)
        reasons.push(`匹配关键词：${hits.slice(0, 3).join('、')}`)
      }
    }
    if (score <= 0) continue
    const confidence = score >= 8 || (titleDirect && score >= 6) ? 'high' : score >= 4 ? 'medium' : 'low'
    const candidate = {
      video_id: video.id,
      title: video.title || '未命名网课',
      current_category: video.category || '未分类',
      suggested_category: name,
      score: Math.min(99, score),
      confidence,
      reasons: reasons.slice(0, 3),
    }
    if (!best || candidate.score > best.score) best = candidate
  }
  if (!best || best.suggested_category === (video.category || '未分类')) return null
  return best
}

function videoClassifySuggestions(lib) {
  const categories = Array.isArray(lib.categories) ? lib.categories : []
  const out = []
  for (const video of Array.isArray(lib.videos) ? lib.videos : []) {
    const hit = videoClassifySuggestionFor(video, categories)
    if (hit) out.push(hit)
  }
  out.sort((a, b) => {
    const au = a.current_category === '未分类' ? 0 : 1
    const bu = b.current_category === '未分类' ? 0 : 1
    if (au !== bu) return au - bu
    if (b.score !== a.score) return b.score - a.score
    return String(a.title).localeCompare(String(b.title), 'zh-CN')
  })
  return out
}

function videoClassifyApply(lib, rawItems) {
  const items = Array.isArray(rawItems) ? rawItems.slice(0, 500) : []
  const validCats = new Set((lib.categories || []).filter((name) => name && name !== '全部'))
  const byId = new Map((lib.videos || []).map((item) => [item.id, item]))
  const updated = []
  const skipped = []
  const now = new Date().toISOString()
  for (const raw of items) {
    const id = String(raw && raw.id || '').trim()
    const category = String(raw && raw.category || '').trim()
    const video = byId.get(id)
    if (!video) { skipped.push({ id, reason: '找不到这节网课' }); continue }
    if (!category || !validCats.has(category)) { skipped.push({ id, reason: `目标分类「${category || '空'}」不存在` }); continue }
    if (video.category === category) continue
    video.category = category
    video.updated_at = now
    updated.push({ id: video.id, title: video.title, category })
  }
  return { updated, skipped }
}

// ── B 站课程列表解析与自选导入本地（复用一键配置的公开视频解析与下载能力） ──
function videoBiliCollectItems(data, fallbackBvid) {
  const baseBvid = String(data && data.bvid || fallbackBvid || '').trim()
  const cleanTitle = (value, fallback) => videoFindCleanText(value).slice(0, 120) || fallback
  const season = data && data.ugc_season && Array.isArray(data.ugc_season.sections) ? data.ugc_season.sections : []
  const episodes = []
  const seen = new Set()
  for (const section of season) {
    for (const episode of Array.isArray(section && section.episodes) ? section.episodes : []) {
      const arc = episode && episode.arc && typeof episode.arc === 'object' ? episode.arc : (episode || {})
      const bvid = String(episode && episode.bvid || arc.bvid || '').trim()
      if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) continue
      const cid = Number(episode && episode.cid || arc.cid) || 0
      const key = `ep-${bvid}-${cid || episodes.length + 1}`
      if (seen.has(key)) continue
      seen.add(key)
      const title = cleanTitle(episode && episode.title || arc.title, `第 ${episodes.length + 1} 讲`)
      episodes.push({
        key,
        bvid,
        cid,
        page: 1,
        title,
        part: title,
        duration: Number(episode && episode.duration || arc.duration) || 0,
        url: `https://www.bilibili.com/video/${bvid}`,
        kind: 'episode',
      })
    }
  }
  if (episodes.length > 1) return episodes
  const pages = Array.isArray(data && data.pages) && data.pages.length
    ? data.pages
    : [{ page: 1, cid: data && data.cid, part: data && data.title, duration: data && data.duration }]
  const items = []
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i] || {}
    const pageNo = Math.max(1, Math.round(Number(page.page) || i + 1))
    const title = pages.length > 1
      ? cleanTitle(page.part || (data && data.title), `第 ${pageNo} 讲`)
      : cleanTitle(data && data.title, `B 站网课 ${baseBvid || ''}`.trim())
    items.push({
      key: `p-${baseBvid}-${pageNo}`,
      bvid: baseBvid,
      cid: Number(page.cid) || 0,
      page: pageNo,
      title,
      part: title,
      duration: Number(page.duration) || (pages.length === 1 ? Number(data && data.duration) || 0 : 0),
      url: `https://www.bilibili.com/video/${baseBvid}${pageNo > 1 ? `?p=${pageNo}` : ''}`,
      kind: pages.length > 1 ? 'page' : 'single',
    })
  }
  return items
}

async function videoBiliPreview(rawUrl) {
  const first = quickSetupParseVideoUrl(String(rawUrl || '').trim())
  if (!first.ok) return { ok: false, status: 400, error: first.error }
  if (first.kind !== 'bilibili') {
    return { ok: false, status: 400, error: '目前只支持 B 站视频链接（含多 P 分集或视频合集），不支持直链 mp4' }
  }
  let target = first
  let sourceUrl = first.url
  if (!target.bvid && !target.aid) {
    const hop = await quickSetupFollowShortLink(target.url)
    if (!hop.ok) return { ok: false, status: 502, error: hop.error }
    const next = quickSetupParseVideoUrl(hop.url)
    if (!next.ok || next.kind !== 'bilibili' || (!next.bvid && !next.aid)) {
      return { ok: false, status: 400, error: '短链没有跳转到 B 站视频页，请复制完整视频链接' }
    }
    target = next
    sourceUrl = hop.url
  }
  const query = target.bvid ? `bvid=${encodeURIComponent(target.bvid)}` : `aid=${encodeURIComponent(target.aid)}`
  let view
  try {
    view = await videoOutlineFetchBiliJson(`https://api.bilibili.com/x/web-interface/view?${query}`, 9000, '读取 B 站课程目录')
  } catch (error) {
    return { ok: false, status: 502, error: error && error.message ? error.message : String(error) }
  }
  if (!view || view.code !== 0 || !view.data) {
    return { ok: false, status: 502, error: `读取 B 站课程目录失败：${(view && view.message) || '无返回数据'}` }
  }
  const data = view.data
  const allItems = videoBiliCollectItems(data, target.bvid)
  if (!allItems.length) return { ok: false, status: 422, error: '这个链接里没有可导入的 B 站视频' }
  const items = allItems.slice(0, 120)
  return {
    ok: true,
    kind: 'bilibili',
    title: videoFindCleanText(data.title).slice(0, 120) || `B 站网课 ${target.bvid || target.aid || ''}`.trim(),
    bvid: String(data.bvid || target.bvid || ''),
    owner: videoFindCleanText(data.owner && data.owner.name).slice(0, 60),
    desc: videoFindCleanText(data.desc).slice(0, 300),
    source_url: sourceUrl,
    initial_page: target.page || 0,
    collection: Boolean(data.ugc_season && allItems[0] && allItems[0].kind === 'episode'),
    items,
    total: allItems.length,
    truncated: allItems.length > items.length,
  }
}

function videoBiliRecordKey(record) {
  const bvid = videoOutlineBvidFromUrl(record && (record.url || record.bvid || ''))
  if (!bvid) return ''
  const match = String(record && record.url || '').match(/[?&]p=(\d+)/i)
  const page = Math.max(1, Math.round(Number(match && match[1]) || 1))
  return `bv:${bvid.toLowerCase()}:p${page}`
}

async function videoBiliImportSelected(body) {
  const rawItems = Array.isArray(body && body.items) ? body.items.slice(0, 20) : []
  if (!rawItems.length) return { ok: false, status: 400, error: '先在列表里勾选要导入的课程' }
  const mode = body && body.mode === 'online' ? 'online' : 'local'
  const categoryRaw = quickSetupSanitizeCategoryName(body && body.category || '') || '未分类'
  const category = categoryRaw === '全部' ? '未分类' : categoryRaw
  const imported = []
  const skipped = []
  for (const raw of rawItems) {
    const item = raw && typeof raw === 'object' ? raw : {}
    const bvid = videoOutlineBvidFromUrl(item.bvid || item.url)
    if (!bvid) { skipped.push({ title: videoExerciseClean(item.title, 120) || '未命名课程', reason: '缺少有效的 BV 号' }); continue }
    const page = Math.max(1, Math.min(999, Math.round(Number(item.page) || 1)))
    const targetUrl = `https://www.bilibili.com/video/${bvid}${page > 1 ? `?p=${page}` : ''}`
    const title = videoExerciseClean(item.title, 120) || `B 站网课 ${bvid}${page > 1 ? ` P${page}` : ''}`
    const key = `bv:${bvid.toLowerCase()}:p${page}`
    let lib = readVideoLibrary()
    if (lib.videos.some((record) => videoBiliRecordKey(record) === key)) {
      skipped.push({ title, reason: '已在网课库' })
      continue
    }
    const now = new Date().toISOString()
    let record = null
    if (mode === 'online') {
      record = normalizeVideoRecord({
        id: newVideoId(),
        title,
        category,
        source: 'url',
        url: targetUrl,
        notes: '',
        duration: Math.max(0, Math.round(Number(item.duration) || 0)),
        created_at: now,
        updated_at: now,
      })
    } else {
      let got
      try {
        got = await quickSetupImportVideoUrl(targetUrl, { category, maxParts: 1 })
      } catch (error) {
        skipped.push({ title, reason: error && error.message ? error.message : String(error) })
        continue
      }
      if (!got || !got.ok) {
        skipped.push({ title, reason: (got && got.error) || '下载失败' })
        continue
      }
      const file = Array.isArray(got.files) && got.files.length ? got.files[0] : null
      if (!file || !file.path) { skipped.push({ title, reason: '下载完成但没有返回视频文件' }); continue }
      const abs = path.resolve(WORKBENCH_ROOT, file.path)
      if (!isVideoPathSafe(abs)) { skipped.push({ title, reason: '保存路径不在网课目录内，已跳过' }); continue }
      const sidecar = findSidecarSubtitle(abs)
      record = normalizeVideoRecord({
        id: newVideoId(),
        title,
        category,
        source: 'local',
        path: file.path,
        url: targetUrl,
        notes: '',
        subtitle: sidecar,
        subtitle_name: sidecar ? path.basename(sidecar) : '',
        duration: Math.max(0, Math.round(Number(item.duration) || 0)),
        created_at: now,
        updated_at: now,
      })
    }
    if (!record) { skipped.push({ title, reason: '课程记录不完整' }); continue }
    lib = readVideoLibrary()
    if (lib.videos.some((entry) => videoBiliRecordKey(entry) === key)) {
      skipped.push({ title, reason: '已在网课库' })
      continue
    }
    lib.videos.push(record)
    if (!lib.categories.includes(category)) {
      lib.categories = [...lib.categories.filter((name) => name !== '未分类'), category, '未分类']
    }
    saveVideoLibrary(lib)
    imported.push({
      id: record.id,
      title: record.title,
      category: record.category,
      source: record.source,
      path: record.path,
      subtitle: record.subtitle,
    })
  }
  const word = mode === 'local' ? '下载并导入本地网课库' : '加入在线网课库'
  const message = imported.length
    ? `已${word} ${imported.length} 节${skipped.length ? `，跳过 ${skipped.length} 节` : ''}`
    : (skipped.length ? `没有导入新课程：${skipped[0].reason}` : '没有导入新课程')
  return { ok: true, mode, category, imported: imported.length, skipped: skipped.length, items: imported, failures: skipped, message }
}

function handleVideoRequest(request) {
  if (request.method === 'GET') return jsonResponse(videoLibraryPayload())
  const task = videoWrite.then(async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }
    const action = String(body?.action || '')
    const lib = readVideoLibrary()
    const history = readVideoHistory()
    const now = new Date().toISOString()

    if (action === 'classify') {
      const suggestions = videoClassifySuggestions(lib)
      return jsonResponse({
        ok: true,
        suggestions,
        categories: lib.categories,
        total: lib.videos.length,
        unclassified: lib.videos.filter((item) => !item.category || item.category === '未分类').length,
      })
    }

    if (action === 'classify-apply') {
      const result = videoClassifyApply(lib, body?.items)
      if (result.updated.length) saveVideoLibrary(lib)
      const message = result.updated.length
        ? `已自动分类 ${result.updated.length} 门课程${result.skipped.length ? `，${result.skipped.length} 条跳过` : ''}`
        : (result.skipped.length ? `没有可应用的分类：${result.skipped[0].reason}` : '没有需要修改的课程')
      return jsonResponse({ ok: true, updated: result.updated.length, skipped: result.skipped, items: result.updated, message })
    }

    if (action === 'bili-preview') {
      const result = await videoBiliPreview(body?.url || '')
      return jsonResponse(result, result.ok ? 200 : (result.status || 400))
    }

    if (action === 'bili-import') {
      const result = await videoBiliImportSelected(body)
      return jsonResponse(result, result.ok ? 200 : (result.status || 400))
    }

    if (action === 'add-url') {
      const rawUrl = String(body?.url || '').trim()
      let parsed
      try { parsed = new URL(rawUrl) } catch { return jsonResponse({ ok: false, error: '链接格式不正确' }, 400) }
      if (!['http:', 'https:'].includes(parsed.protocol)) return jsonResponse({ ok: false, error: '只支持 http/https 视频链接' }, 400)
      const category = String(body?.category || '未分类').trim() || '未分类'
      const record = normalizeVideoRecord({
        id: newVideoId(),
        title: String(body?.title || '').trim() || videoTitleFromName(parsed.pathname) || '在线网课',
        category,
        source: 'url',
        url: rawUrl,
        notes: String(body?.notes || ''),
        created_at: now,
        updated_at: now,
      })
      lib.videos.push(record)
      if (!lib.categories.includes(category)) lib.categories.push(category)
      saveVideoLibrary(lib)
      return jsonResponse({ ok: true, video: videoPublic(record, history), message: '已添加链接' })
    }

    if (action === 'category-add') {
      const name = String(body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 40)
      if (!name) return jsonResponse({ ok: false, error: '分类名不能为空' }, 400)
      if (name === '全部') return jsonResponse({ ok: false, error: '「全部」是筛选入口，不能作为分类名' }, 400)
      if (lib.categories.includes(name)) return jsonResponse({ ok: false, error: '这个分类已经存在' }, 400)
      lib.categories.push(name)
      saveVideoLibrary(lib)
      return jsonResponse({ ok: true, categories: lib.categories, message: `已新建分类「${name}」` })
    }

    if (action === 'category-rename') {
      const from = String(body?.from || '').trim()
      const to = String(body?.to || '').trim().replace(/\s+/g, ' ').slice(0, 40)
      if (!from || !to) return jsonResponse({ ok: false, error: '分类名不能为空' }, 400)
      if (from === '未分类') return jsonResponse({ ok: false, error: '「未分类」是系统兜底分类，不能改名' }, 400)
      if (to === '全部') return jsonResponse({ ok: false, error: '「全部」是筛选入口，不能作为分类名' }, 400)
      if (to !== from && lib.categories.includes(to)) return jsonResponse({ ok: false, error: '目标分类已经存在' }, 400)
      if (!lib.categories.includes(from)) return jsonResponse({ ok: false, error: '找不到这个分类' }, 404)
      lib.categories = [...new Set(lib.categories.map((name) => name === from ? to : name))]
      let moved = 0
      for (const record of lib.videos) {
        if (record.category === from) { record.category = to; moved += 1 }
      }
      if (!lib.categories.includes('未分类')) lib.categories.push('未分类')
      saveVideoLibrary(lib)
      return jsonResponse({ ok: true, categories: lib.categories, moved, message: `已改名为「${to}」${moved ? `，${moved} 个视频同步更新` : ''}` })
    }

    if (action === 'category-delete') {
      const name = String(body?.name || '').trim()
      if (!name) return jsonResponse({ ok: false, error: '缺少分类名' }, 400)
      if (name === '未分类') return jsonResponse({ ok: false, error: '「未分类」是系统兜底分类，不能删除' }, 400)
      if (!lib.categories.includes(name)) return jsonResponse({ ok: false, error: '找不到这个分类' }, 404)
      let moved = 0
      for (const record of lib.videos) {
        if (record.category === name) { record.category = '未分类'; moved += 1 }
      }
      lib.categories = lib.categories.filter((item) => item !== name)
      if (!lib.categories.includes('未分类')) lib.categories.push('未分类')
      saveVideoLibrary(lib)
      return jsonResponse({ ok: true, categories: lib.categories, moved, message: `已删除分类「${name}」${moved ? `，${moved} 个视频移到「未分类」` : ''}` })
    }

    if (action === 'update') {
      const id = String(body?.id || '')
      const record = lib.videos.find((item) => item.id === id)
      if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      const outlineTracked = `${record.title}\u0000${record.notes || ''}\u0000${JSON.stringify(record.markers || [])}`
      if (body.title !== undefined) record.title = String(body.title || '').trim() || record.title
      if (body.category !== undefined) {
        const category = String(body.category || '').trim() || '未分类'
        record.category = category
        if (!lib.categories.includes(category)) lib.categories.push(category)
      }
      if (body.notes !== undefined) record.notes = String(body.notes || '')
      if (body.markers !== undefined) record.markers = normalizeVideoMarkers(body.markers)
      record.updated_at = now
      saveVideoLibrary(lib)
      if (`${record.title}\u0000${record.notes || ''}\u0000${JSON.stringify(record.markers || [])}` !== outlineTracked) removeVideoOutline(id)
      return jsonResponse({ ok: true, video: videoPublic(record, history), message: '已保存' })
    }

    if (action === 'subtitle-clear') {
      const id = String(body?.id || '')
      const record = lib.videos.find((item) => item.id === id)
      if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      removeVideoSubtitleFile(record)
      record.subtitle = ''
      record.subtitle_name = ''
      record.updated_at = now
      saveVideoLibrary(lib)
      removeVideoOutline(id)
      return jsonResponse({ ok: true, video: videoPublic(record, history), message: '已移除字幕' })
    }

    if (action === 'delete') {
      const id = String(body?.id || '')
      const record = lib.videos.find((item) => item.id === id)
      if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      const cleanup = removeVideoLocalFile(record)
      if (cleanup.error) return jsonResponse({ ok: false, error: cleanup.error }, 409)
      lib.videos = lib.videos.filter((item) => item.id !== id)
      if (!lib.categories.includes('未分类')) lib.categories.push('未分类')
      delete history.items[id]
      saveVideoLibrary(lib)
      saveVideoHistory(history)
      removeVideoOutline(id)
      const message = cleanup.skipped
        ? '已移除在线链接'
        : cleanup.deleted
          ? '已删除视频文件与关联字幕，并移除记录'
          : cleanup.missing
            ? '视频文件已不存在，已移除记录'
            : '已移除记录'
      return jsonResponse({
        ok: true,
        message: cleanup.warning || message,
        file_deleted: cleanup.deleted,
        file_missing: cleanup.missing,
        removed_files: cleanup.removed,
      })
    }

    if (action === 'history') {
      const id = String(body?.id || '')
      if (!lib.videos.some((item) => item.id === id)) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      const position = Math.max(0, Number(body?.position) || 0)
      const rawDuration = Math.max(0, Number(body?.duration) || 0)
      const old = history.items[id] || {}
      const savedDuration = Math.max(0, Number(old.duration) || 0)
      const duration = rawDuration > 0 ? rawDuration : savedDuration
      history.items[id] = {
        position,
        duration,
        percent: duration > 0 ? Math.min(100, Math.round((position / duration) * 1000) / 10) : 0,
        plays: Math.max(0, Number(old.plays) || 0) + (body?.start === true ? 1 : 0),
        updated_at: now,
      }
      saveVideoHistory(history)
      const vidRecForEv = (lib.videos || []).find((v) => v && v.id === id) || { id, title: id }
      await evidenceAppendSafeForServerHook([cwbEvidenceBuildVideoWatchedEvent(id, vidRecForEv, history.items[id])].filter(Boolean), 'video-history')
      return jsonResponse({ ok: true, history: history.items[id] })
    }

    if (action === 'scan') {
      const added = scanVideoFiles(lib)
      const updated = Number(added.updated) || 0
      saveVideoLibrary(lib)
      return jsonResponse({
        ok: true,
        added: added.length,
        updated,
        videos: added.map((item) => videoPublic(item, history)),
        message: added.length
          ? `扫描到 ${added.length} 个新视频${updated ? `，更新 ${updated} 个字幕` : ''}`
          : (updated ? `已为 ${updated} 个视频更新同名字幕` : '没有发现新视频'),
      })
    }

    return jsonResponse({ ok: false, error: `不支持的 action：${action || '空'}` }, 400)
  })
  videoWrite = task.catch(() => {})
  return task
}

async function handleVideoImportRequest(request) {
  let url
  try { url = new URL(request.url) } catch {
    return jsonResponse({ ok: false, error: '请求 URL 无效' }, 400)
  }
  const originalName = String(url.searchParams.get('name') || '').trim()
  const ext = path.extname(originalName).toLowerCase()
  if (!originalName || !VIDEO_EXTENSIONS.has(ext)) {
    return jsonResponse({ ok: false, error: '暂支持 MP4、WebM、OGG、M4V、MOV 视频' }, 400)
  }
  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > VIDEO_MAX_UPLOAD) {
    return jsonResponse({ ok: false, error: '单个视频不能超过 300 MB；更大的文件请放进 06-笔记\\网课 后点「扫描目录」' }, 413)
  }
  let buffer
  try {
    buffer = Buffer.from(await request.arrayBuffer())
  } catch (error) {
    return jsonResponse({ ok: false, error: `读取视频失败：${error && error.message ? error.message : error}` }, 400)
  }
  if (!buffer.length) return jsonResponse({ ok: false, error: '视频为空' }, 400)
  if (buffer.length > VIDEO_MAX_UPLOAD) {
    return jsonResponse({ ok: false, error: '单个视频不能超过 300 MB；更大的文件请放进 06-笔记\\网课 后点「扫描目录」' }, 413)
  }
  fs.mkdirSync(VIDEO_DIR, { recursive: true })
  const stamp = `${stampNow()}-${Math.random().toString(16).slice(2, 6)}`
  const safe = safeFileName(originalName)
  const fileName = `${stamp}-${safe}`
  const abs = path.join(VIDEO_DIR, fileName)
  fs.writeFileSync(abs, buffer)
  const lib = readVideoLibrary()
  const history = readVideoHistory()
  const category = String(url.searchParams.get('category') || '未分类').trim() || '未分类'
  const title = String(url.searchParams.get('title') || '').trim() || videoTitleFromName(originalName)
  const now = new Date().toISOString()
  const record = normalizeVideoRecord({
    id: newVideoId(),
    title,
    category,
    source: 'local',
    path: path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/'),
    notes: String(url.searchParams.get('notes') || ''),
    duration: 0,
    created_at: now,
    updated_at: now,
  })
  lib.videos.push(record)
  if (!lib.categories.includes(category)) lib.categories.push(category)
  saveVideoLibrary(lib)
  return jsonResponse({ ok: true, video: videoPublic(record, history), message: `已导入 ${originalName}` })
}



// ── 网课 AI 找课（B 站公开视频搜索 + 本地相关度排序，只读网络、不写用户台账） ──
const VIDEO_FIND_MAX_RESULTS = 12
const VIDEO_FIND_CACHE_TTL_MS = 5 * 60 * 1000
const VIDEO_FIND_CACHE_MAX = 24
const videoFindCache = new Map()
const VIDEO_FIND_SPAM_WORDS = ['加微信', '加v', 'vx', 'v信', 'qq群', '网盘', '拼课', '低价', '出售', '代购', '代找', '资料包', '付费']

function videoFindCleanText(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)) } catch { return ' ' }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(parseInt(dec, 10)) } catch { return ' ' }
    })
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function videoFindCompact(value) {
  return videoFindCleanText(value).toLowerCase().replace(/[\s\-_·•:：,，。.!！?？/\\()（）【】\[\]《》<>“”"'‘’、|]+/g, '')
}

function videoFindNumber(value) {
  const digits = String(value === undefined || value === null ? '' : value).replace(/[^\d]/g, '')
  if (!digits) return 0
  const n = Number(digits)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function videoFindDurationSeconds(value) {
  const text = String(value === undefined || value === null ? '' : value).trim()
  if (!text) return 0
  const parts = text.split(':').map((part) => Number(part))
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part) || part < 0)) return 0
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
  return Math.round(parts[0] * 60 + parts[1])
}

function videoFindSplitTokens(text) {
  return videoFindCleanText(text)
    .toLowerCase()
    .split(/[\s,，。、;；/|+＋&＆·•\-_]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2)
}

function videoFindBigrams(text) {
  const chars = Array.from(videoFindCompact(text))
  const grams = new Set()
  for (let i = 0; i < chars.length - 1; i += 1) grams.add(chars[i] + chars[i + 1])
  return grams
}

function videoFindBigramOverlap(needle, haystack) {
  const want = videoFindBigrams(needle)
  if (!want.size) return 0
  const have = videoFindBigrams(haystack)
  let hit = 0
  for (const gram of want) if (have.has(gram)) hit += 1
  return hit / want.size
}

/** 纯函数：为单条 B 站搜索结果计算老师 / 课程相关度与匹配原因。 */
function videoFindScoreItem(item, teacher, course) {
  const title = videoFindCleanText(item && item.title)
  const author = videoFindCleanText(item && item.author)
  const description = videoFindCleanText(item && item.description)
  const tag = videoFindCleanText(item && item.tag)
  const titleC = videoFindCompact(title)
  const authorC = videoFindCompact(author)
  const descC = videoFindCompact(description)
  const tagC = videoFindCompact(tag)
  const teacherC = videoFindCompact(teacher)
  const courseC = videoFindCompact(course)
  const reasons = []
  let score = 0
  let teacherHit = false
  let courseHit = false

  if (teacherC) {
    if (titleC.includes(teacherC)) {
      score += 38
      teacherHit = true
      reasons.push('老师命中标题')
    } else if (authorC.includes(teacherC)) {
      score += 34
      teacherHit = true
      reasons.push('UP 主命中老师')
    } else if (descC.includes(teacherC) || tagC.includes(teacherC)) {
      score += 14
      teacherHit = true
      reasons.push('简介提到老师')
    }
  }

  if (courseC) {
    if (titleC.includes(courseC)) {
      score += 46
      courseHit = true
      reasons.push('课程命中标题')
    } else {
      const ratio = videoFindBigramOverlap(course, title)
      if (ratio >= 0.6) {
        score += Math.round(26 * ratio)
        courseHit = true
        reasons.push('课程高度相关')
      } else if (ratio >= 0.34) {
        score += Math.round(12 * ratio)
        reasons.push('课程部分相关')
      }
      if (descC.includes(courseC) || tagC.includes(courseC)) {
        score += 14
        courseHit = true
        if (!reasons.includes('课程命中简介')) reasons.push('课程命中简介')
      }
    }
    const tokens = videoFindSplitTokens(course).filter((token) => {
      const compact = videoFindCompact(token)
      return compact && compact !== courseC
    })
    let tokenHit = 0
    for (const token of tokens) {
      const compact = videoFindCompact(token)
      if (titleC.includes(compact)) {
        score += 10
        tokenHit += 1
        courseHit = true
      } else if (descC.includes(compact) || tagC.includes(compact)) {
        score += 4
        tokenHit += 1
        courseHit = true
      }
    }
    if (tokenHit > 0) reasons.push('课程关键词命中')
  }

  if (teacherHit && courseHit) {
    score += 28
    reasons.unshift('老师 + 课程双命中')
  }

  const play = videoFindNumber(item && item.play)
  score += Math.min(18, Math.log10(play + 1) * 3)

  const durationSeconds = videoFindDurationSeconds(item && item.duration)
  if (durationSeconds >= 1800) score += 5
  else if (durationSeconds >= 600) score += 3
  else if (durationSeconds > 0 && durationSeconds < 90) score -= 4

  const spamText = `${title} ${description}`.toLowerCase()
  let spamHits = 0
  for (const word of VIDEO_FIND_SPAM_WORDS) if (spamText.includes(word)) spamHits += 1
  if (spamHits > 0) score -= Math.min(30, spamHits * 14)

  if (!reasons.length) reasons.push('相关结果')
  return { score, teacherHit, courseHit, reasons: Array.from(new Set(reasons)) }
}

/** 纯函数：清洗 + 打分 + 去重排序，输出给客户端的公开结果。 */
function videoFindRank(rawItems, teacher, course) {
  const source = Array.isArray(rawItems) ? rawItems : []
  const byBvid = new Map()
  for (const raw of source) {
    if (!raw || typeof raw !== 'object') continue
    const bvid = String(raw.bvid || '').trim()
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) continue
    const title = quickSetupText(videoFindCleanText(raw.title), 140)
    if (!title) continue
    const author = quickSetupText(videoFindCleanText(raw.author), 40) || '未知 UP 主'
    const description = quickSetupText(videoFindCleanText(raw.description), 140)
    const duration = quickSetupText(videoFindCleanText(raw.duration), 20) || '时长未知'
    const durationSeconds = videoFindDurationSeconds(raw.duration)
    const play = videoFindNumber(raw.play)
    const pubRaw = Number(raw.pubdate)
    const pubdate = Number.isFinite(pubRaw) && pubRaw > 0
      ? new Date(pubRaw > 1e12 ? pubRaw : pubRaw * 1000).toISOString()
      : ''
    const scored = videoFindScoreItem(raw, teacher, course)
    const prepared = {
      bvid,
      url: `https://www.bilibili.com/video/${bvid}`,
      title,
      author,
      description,
      duration,
      duration_seconds: durationSeconds,
      play,
      pubdate,
      score: Math.round(scored.score * 10) / 10,
      match_reasons: scored.reasons.slice(0, 4),
      teacher_matched: scored.teacherHit,
      course_matched: scored.courseHit,
      _score: scored.score,
      _play: play,
    }
    const prev = byBvid.get(bvid)
    if (!prev || prepared._score > prev._score) byBvid.set(bvid, prepared)
  }
  return Array.from(byBvid.values())
    .sort((a, b) => (b._score - a._score) || (b._play - a._play) || String(b.pubdate).localeCompare(String(a.pubdate)))
    .slice(0, VIDEO_FIND_MAX_RESULTS)
    .map(({ _score, _play, ...rest }) => rest)
}

let videoFindCookieCache = { value: '', until: 0, attemptedAt: 0 }

async function videoFindGetCookie(forceRefresh) {
  const now = Date.now()
  if (!forceRefresh && videoFindCookieCache.value && videoFindCookieCache.until > now) return videoFindCookieCache.value
  if (!forceRefresh && now - videoFindCookieCache.attemptedAt < 60000) return videoFindCookieCache.value
  videoFindCookieCache.attemptedAt = now
  try {
    const res = await quickSetupFetch('https://api.bilibili.com/x/frontend/finger/spi', {
      headers: {
        'User-Agent': QUICK_SETUP_URL_UA,
        'Referer': 'https://www.bilibili.com/',
        'Accept': 'application/json, text/plain, */*',
      },
    }, 8000)
    if (!res.ok) return videoFindCookieCache.value
    const json = await res.json()
    const b3 = json && json.data && typeof json.data.b_3 === 'string' ? json.data.b_3 : ''
    const b4 = json && json.data && typeof json.data.b_4 === 'string' ? json.data.b_4 : ''
    if (b3) {
      videoFindCookieCache = {
        value: `buvid3=${b3}${b4 ? `; buvid4=${b4}` : ''}`,
        until: Date.now() + 30 * 60 * 1000,
        attemptedAt: now,
      }
    }
  } catch { /* 拿不到指纹 cookie 时退化为无 cookie 请求 */ }
  return videoFindCookieCache.value
}

async function videoFindSearchBili(keyword, attempt) {
  const retry = Number(attempt) || 0
  const cookie = await videoFindGetCookie(retry > 0)
  const api = new URL('https://api.bilibili.com/x/web-interface/search/type')
  api.searchParams.set('search_type', 'video')
  api.searchParams.set('keyword', keyword)
  api.searchParams.set('page', '1')
  api.searchParams.set('page_size', cookie ? '20' : '5')
  let res
  try {
    res = await quickSetupFetch(api.toString(), {
      headers: {
        'User-Agent': QUICK_SETUP_URL_UA,
        'Referer': 'https://search.bilibili.com/',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        ...(cookie ? { 'Cookie': cookie } : {}),
      },
    }, 12000)
  } catch (error) {
    const reason = error && error.name === 'AbortError' ? '请求超时' : (error && error.message ? error.message : String(error))
    return { ok: false, error: `网络请求失败：${reason}` }
  }
  if (res.status === 412 && retry === 0) return videoFindSearchBili(keyword, 1)
  if (!res.ok) {
    if (res.status === 412) return { ok: false, error: 'B 站找课接口暂时不可用：HTTP 412（请求被限制，请稍后重试）' }
    return { ok: false, error: `B 站找课接口暂时不可用：HTTP ${res.status}` }
  }
  let json
  try {
    json = await res.json()
  } catch {
    return { ok: false, error: 'B 站找课接口暂时不可用：返回的不是合法 JSON' }
  }
  if (json && typeof json.code === 'number' && json.code !== 0) {
    if (json.code === -412 && retry === 0) return videoFindSearchBili(keyword, 1)
    return { ok: false, error: `B 站找课接口暂时不可用（${json.code}）：${json.message || '未知原因'}` }
  }
  const list = json && json.data && Array.isArray(json.data.result) ? json.data.result : []
  return { ok: true, results: list }
}

async function handleVideoFindRequest(request) {
  if (request.method !== 'POST') return jsonResponse({ ok: false, error: '只支持 POST' }, 405)
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const teacher = quickSetupText(body && body.teacher, 40)
  const course = quickSetupText(body && body.course, 80)
  if (!teacher && !course) return jsonResponse({ ok: false, error: '请填写老师姓名或课程名称' }, 400)

  const keyword = [teacher, course].filter(Boolean).join(' ')
  const cacheKey = `${teacher}\u0000${course}`
  const cached = videoFindCache.get(cacheKey)
  if (cached && Date.now() - cached.at < VIDEO_FIND_CACHE_TTL_MS) {
    return jsonResponse({ ...cached.payload, cached: true })
  }

  const queries = [keyword]
  const entries = []
  const first = await videoFindSearchBili(keyword)
  if (first.ok) entries.push(first)
  const rateLimited = !first.ok && /412|请求被限制/.test(first.error || '')
  if (teacher && course && !rateLimited && (!first.ok || first.results.length < 6)) {
    const second = await videoFindSearchBili(course)
    if (second.ok) {
      queries.push(course)
      entries.push(second)
    } else if (!entries.length) {
      first.error = second.error || first.error
    }
  }
  const okResults = entries.filter((entry) => entry && entry.ok)
  if (!okResults.length) {
    const reason = first.error || '未知原因'
    return jsonResponse({ ok: false, error: reason }, 502)
  }
  const raw = []
  for (const entry of okResults) raw.push(...entry.results)
  const results = videoFindRank(raw, teacher, course)
  const payload = {
    ok: true,
    teacher,
    course,
    keyword,
    queries,
    count: results.length,
    results,
    source: 'bilibili',
    note: results.length
      ? '结果来自 B 站公开视频搜索，按老师 / 课程命中与播放热度综合排序。'
      : '没有找到匹配的公开课程，可以换一个更短的课程名或只填课程名再试。',
  }
  videoFindCache.set(cacheKey, { at: Date.now(), payload })
  if (videoFindCache.size > VIDEO_FIND_CACHE_MAX) {
    const oldest = videoFindCache.keys().next().value
    if (oldest !== undefined) videoFindCache.delete(oldest)
  }
  return jsonResponse(payload)
}

function videoSubtitleVttTime(seconds) {
  const totalMs = Math.max(0, Math.round(Number(seconds) * 1000))
  const ms = totalMs % 1000
  const totalSec = Math.floor(totalMs / 1000)
  const s = totalSec % 60
  const m = Math.floor(totalSec / 60) % 60
  const h = Math.floor(totalSec / 3600)
  const p = (value, width = 2) => String(value).padStart(width, '0')
  return `${p(h)}:${p(m)}:${p(s)}.${p(ms, 3)}`
}

function videoSubtitleCuesToVtt(cues) {
  const lines = ['WEBVTT', '']
  const list = Array.isArray(cues) ? cues : []
  list.forEach((cue, index) => {
    const text = String(cue && cue.text ? cue.text : '').replace(/\s+/g, ' ').trim()
    if (!text) return
    lines.push(String(index + 1))
    lines.push(`${videoSubtitleVttTime(cue.start)} --> ${videoSubtitleVttTime(cue.end)}`)
    lines.push(text)
    lines.push('')
  })
  return lines.join('\n')
}

function pruneVideoSubtitleJobs() {
  const now = Date.now()
  for (const [id, job] of videoSubtitleJobs) {
    if ((job.status === 'done' || job.status === 'error') && now - Number(job.finished_at || job.created_at || 0) > VIDEO_SUBTITLE_JOB_TTL_MS) {
      videoSubtitleJobs.delete(id)
    }
  }
}

function videoSubtitleActiveJob(videoId) {
  pruneVideoSubtitleJobs()
  for (const job of videoSubtitleJobs.values()) {
    if (job.video_id === videoId && (job.status === 'queued' || job.status === 'running')) return job
  }
  return null
}

function videoSubtitleJobPublic(job) {
  if (!job) return null
  const now = Date.now()
  const elapsedMs = job.status === 'done' || job.status === 'error'
    ? Number(job.elapsed_ms) || Math.max(0, Number(job.finished_at || now) - Number(job.started_at || job.created_at || now))
    : Math.max(0, now - Number(job.started_at || job.created_at || now))
  return {
    id: job.id,
    video_id: job.video_id,
    status: job.status,
    stage: job.stage,
    progress: Math.max(0, Math.min(1, Number(job.progress) || 0)),
    message: job.message || '',
    done_segments: Number(job.done_segments) || 0,
    total_segments: Number(job.total_segments) || 0,
    elapsed_ms: elapsedMs,
    eta_ms: Number(job.eta_ms) || 0,
    error: job.error || '',
    created_at: job.created_at,
    started_at: job.started_at || null,
    finished_at: job.finished_at || null,
    result: job.result || null,
  }
}

function resolveSherpaNodeModule() {
  const candidates = [String(process.env.CONTROL_WORKBENCH_SHERPA_MODULE || '').trim()].filter(Boolean)
  try {
    const profiles = path.join(DSH_HOME, 'profiles')
    for (const name of fs.readdirSync(profiles)) {
      candidates.push(path.join(profiles, name, 'node_modules', 'sherpa-onnx-node', 'sherpa-onnx.js'))
      candidates.push(path.join(profiles, name, 'node_modules', 'dsh-voice-mode', 'node_modules', 'sherpa-onnx-node', 'sherpa-onnx.js'))
    }
  } catch { /* 没有 profiles 目录时继续尝试显式配置 */ }
  return candidates.find((item) => item && fs.existsSync(item)) || ''
}

function resolveSenseVoiceModelDir() {
  const candidates = [
    String(process.env.CONTROL_WORKBENCH_ASR_MODEL || '').trim(),
    path.join(DSH_HOME, 'speech-to-text', 'sensevoice', 'models', 'sensevoice-onnx'),
    path.join(DSH_HOME, 'models', 'sensevoice-onnx'),
  ]
  try {
    const profiles = path.join(DSH_HOME, 'profiles')
    for (const name of fs.readdirSync(profiles)) {
      candidates.push(path.join(profiles, name, 'node_modules', 'dsh-voice-mode', 'models', 'sensevoice-onnx'))
    }
  } catch { /* ignore */ }
  return candidates.find((dir) => dir
    && fs.existsSync(path.join(dir, 'model.int8.onnx'))
    && fs.existsSync(path.join(dir, 'tokens.txt'))) || ''
}

async function resolveVideoFfmpeg() {
  if (videoFfmpegPathCache) return videoFfmpegPathCache
  const candidates = []
  const envPath = String(process.env.CONTROL_WORKBENCH_FFMPEG || '').trim()
  if (envPath) candidates.push(envPath)
  candidates.push('ffmpeg')
  for (const cmd of candidates) {
    try {
      await execFileAsync(cmd, ['-version'], { timeout: 5000, windowsHide: true, maxBuffer: 1024 * 1024 })
      videoFfmpegPathCache = cmd
      return cmd
    } catch { /* 尝试下一个 */ }
  }
  const pythons = [
    String(process.env.CONTROL_WORKBENCH_PYTHON || '').trim(),
    'python',
    'py',
  ].filter(Boolean)
  for (const py of pythons) {
    const args = py === 'py'
      ? ['-3', '-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']
      : ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']
    try {
      const { stdout } = await execFileAsync(py, args, { timeout: 8000, windowsHide: true, maxBuffer: 1024 * 1024 })
      const found = String(stdout || '').trim().split(/\r?\n/).pop() || ''
      if (found && fs.existsSync(found)) {
        videoFfmpegPathCache = found
        return found
      }
    } catch { /* 继续尝试 */ }
  }
  throw new Error('未找到 ffmpeg：请安装 ffmpeg 并加入 PATH，或安装 Python 的 imageio-ffmpeg 包')
}

function runVideoSubtitleWorker(job, wavPath, sherpaModule, modelDir, workerFile) {
  return new Promise((resolve, reject) => {
    let settled = false
    const worker = new Worker(workerFile, {
      workerData: {
        wavPath,
        sherpaModule,
        modelDir,
        language: 'zh',
        maxSeconds: VIDEO_SUBTITLE_MAX_SEGMENT_SECONDS,
      },
    })
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      try { void worker.terminate() } catch { /* ignore */ }
      fn(value)
    }
    worker.on('message', (message) => {
      if (!message || typeof message !== 'object') return
      if (message.type === 'stage') {
        if (message.stage === 'transcribing') {
          job.total_segments = Number(message.total) || 0
          job.message = job.total_segments
            ? `正在本地识别语音（共 ${job.total_segments} 段）…`
            : '正在本地识别语音…'
          if (job.progress < 0.12) job.progress = 0.12
        }
      } else if (message.type === 'progress') {
        const total = Number(message.total) || job.total_segments || 0
        const done = Number(message.done) || 0
        job.done_segments = done
        job.total_segments = total
        const percent = Math.max(0, Math.min(1, Number(message.percent) || 0))
        job.progress = Math.max(job.progress, 0.12 + percent * 0.8)
        const elapsed = Number(message.elapsed_ms) || 0
        job.eta_ms = done > 0 && total > done ? Math.round((elapsed / done) * (total - done)) : 0
        job.message = total ? `正在本地识别 ${done} / ${total} 段…` : '正在本地识别语音…'
      } else if (message.type === 'done') {
        finish(resolve, message)
      } else if (message.type === 'error') {
        finish(reject, new Error(message.error || '本地字幕识别失败'))
      }
    })
    worker.on('error', (error) => finish(reject, error instanceof Error ? error : new Error(String(error))))
    worker.on('exit', (code) => {
      if (!settled && code !== 0) finish(reject, new Error(`本地字幕识别进程退出（code ${code}）`))
      else if (!settled) finish(reject, new Error('本地字幕识别进程未返回结果'))
    })
  })
}

async function runVideoSubtitleJob(job, recordId) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cwb-subtitle-'))
  const wavPath = path.join(tmpDir, 'audio.wav')
  try {
    const lib = readVideoLibrary()
    const record = lib.videos.find((item) => item.id === recordId)
    if (!record) throw new Error('找不到这个视频')
    if (record.source !== 'local' || !record.path) throw new Error('只有本地视频支持本地生成字幕')
    const abs = path.resolve(WORKBENCH_ROOT, record.path)
    if (!isVideoPathSafe(abs) || !fs.existsSync(abs)) throw new Error('本地视频文件不存在')
    const ffmpeg = await resolveVideoFfmpeg()
    job.status = 'running'
    job.started_at = Date.now()
    job.stage = 'extracting'
    job.progress = 0.05
    job.message = '正在从本地视频抽取音频…'
    await execFileAsync(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', abs, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wavPath,
    ], { timeout: 30 * 60 * 1000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 })
    if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size <= 44) throw new Error('视频中没有可提取的音轨')
    const workerFile = fileURLToPath(new URL('./subtitle-worker.mjs', import.meta.url))
    const result = await runVideoSubtitleWorker(job, wavPath, job.sherpa_module, job.model_dir, workerFile)
    const cues = Array.isArray(result.cues) ? result.cues : []
    if (!cues.length) throw new Error('没有识别到有效语音，请确认视频包含清晰人声')
    job.stage = 'saving'
    job.progress = 0.97
    job.message = '正在写入字幕文件并挂到课程…'
    const fresh = readVideoLibrary()
    const freshRecord = fresh.videos.find((item) => item.id === recordId)
    if (!freshRecord) throw new Error('视频记录已被删除，字幕未保存')
    fs.mkdirSync(VIDEO_SUBTITLE_DIR, { recursive: true })
    const fileName = `${freshRecord.id}-${stampNow()}-local.vtt`
    const absSub = path.join(VIDEO_SUBTITLE_DIR, fileName)
    fs.writeFileSync(absSub, videoSubtitleCuesToVtt(cues), 'utf8')
    removeVideoSubtitleFile(freshRecord)
    freshRecord.subtitle = path.relative(WORKBENCH_ROOT, absSub).replace(/\\/g, '/')
    freshRecord.subtitle_name = '本地生成字幕.vtt'
    freshRecord.updated_at = new Date().toISOString()
    saveVideoLibrary(fresh)
    try { removeVideoOutline(freshRecord.id) } catch { /* 缓存清理失败不阻断字幕挂载 */ }
    const history = readVideoHistory()
    job.result = {
      video: videoPublic(freshRecord, history),
      cues: cues.length,
      chars: Number(result.chars) || cues.reduce((sum, cue) => sum + String(cue && cue.text ? cue.text : '').length, 0),
      duration: Number(result.duration) || 0,
      elapsed_ms: Date.now() - Number(job.started_at || Date.now()),
    }
    job.status = 'done'
    job.stage = 'done'
    job.progress = 1
    job.eta_ms = 0
    job.message = `本地字幕已生成（${cues.length} 条）并自动挂上`
    job.finished_at = Date.now()
  } catch (error) {
    job.status = 'error'
    job.stage = 'error'
    job.error = error && error.message ? error.message : String(error)
    job.message = `本地字幕生成失败：${job.error}`
    job.finished_at = Date.now()
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

function startVideoSubtitleJob(record) {
  pruneVideoSubtitleJobs()
  const existing = videoSubtitleActiveJob(record.id)
  if (existing) return existing
  const job = {
    id: `sub-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
    video_id: record.id,
    status: 'queued',
    stage: 'queued',
    progress: 0,
    message: '已加入本地字幕生成队列…',
    done_segments: 0,
    total_segments: 0,
    elapsed_ms: 0,
    eta_ms: 0,
    error: '',
    created_at: Date.now(),
    started_at: 0,
    finished_at: 0,
    result: null,
    sherpa_module: resolveSherpaNodeModule(),
    model_dir: resolveSenseVoiceModelDir(),
  }
  videoSubtitleJobs.set(job.id, job)
  job.promise = videoSubtitleChain.then(() => runVideoSubtitleJob(job, record.id))
  videoSubtitleChain = job.promise.catch(() => {})
  return job
}

async function handleVideoSubtitleRequest(request) {
  let url
  try { url = new URL(request.url) } catch {
    return jsonResponse({ ok: false, error: '请求 URL 无效' }, 400)
  }
  if (request.method === 'GET') {
    const jobId = String(url.searchParams.get('job') || '').trim()
    if (jobId) {
      pruneVideoSubtitleJobs()
      const job = videoSubtitleJobs.get(jobId)
      if (!job) return jsonResponse({ ok: false, error: '找不到这个字幕生成任务（可能已过期）' }, 404)
      return jsonResponse({ ok: true, job: videoSubtitleJobPublic(job) })
    }
  }
  const id = String(url.searchParams.get('id') || '')
  const lib = readVideoLibrary()
  const record = lib.videos.find((item) => item.id === id)
  let jsonBody = null
  if (request.method === 'POST') {
    const type = String(request.headers.get('content-type') || '').toLowerCase()
    if (type.includes('application/json')) {
      try { jsonBody = await request.json() } catch {
        return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
      }
    }
  }
  if (jsonBody && jsonBody.action === 'generate') {
    const targetId = String(jsonBody.id || id || '').trim()
    const target = lib.videos.find((item) => item.id === targetId)
    if (!target) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
    if (target.source !== 'local' || !target.path) {
      return jsonResponse({ ok: false, error: '在线课程没有本地视频文件，只有本地视频支持本地生成字幕' }, 400)
    }
    const targetAbs = path.resolve(WORKBENCH_ROOT, target.path)
    if (!isVideoPathSafe(targetAbs) || !fs.existsSync(targetAbs)) {
      return jsonResponse({ ok: false, error: '本地视频文件不存在或不在网课目录内' }, 404)
    }
    if (!resolveSherpaNodeModule() || !resolveSenseVoiceModelDir()) {
      return jsonResponse({ ok: false, error: '未找到本地语音识别模型（SenseVoice）或运行时，请确认 DSH 语音模式已安装模型' }, 503)
    }
    try {
      await resolveVideoFfmpeg()
    } catch (error) {
      return jsonResponse({ ok: false, error: error && error.message ? error.message : String(error) }, 503)
    }
    const job = startVideoSubtitleJob(target)
    return jsonResponse({ ok: true, job: videoSubtitleJobPublic(job), message: '已开始在本地生成字幕，可继续播放或做其他事情' })
  }
  if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)

  if (request.method === 'GET') {
    const text = readVideoSubtitle(record)
    if (!text) return new Response('subtitle not found', { status: 404 })
    return new Response(text, {
      status: 200,
      headers: {
        'content-type': 'text/vtt; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  }

  const originalName = String(url.searchParams.get('name') || '').trim()
  const ext = path.extname(originalName).toLowerCase()
  if (!originalName || !VIDEO_SUBTITLE_EXTENSIONS.has(ext)) {
    return jsonResponse({ ok: false, error: '字幕只支持 .vtt 或 .srt' }, 400)
  }
  const declared = Number(request.headers.get('content-length') || 0)
  if (declared > VIDEO_MAX_SUBTITLE) {
    return jsonResponse({ ok: false, error: '字幕文件不能超过 5 MB' }, 413)
  }
  let buffer
  try {
    buffer = Buffer.from(await request.arrayBuffer())
  } catch (error) {
    return jsonResponse({ ok: false, error: `读取字幕失败：${error && error.message ? error.message : error}` }, 400)
  }
  if (!buffer.length) return jsonResponse({ ok: false, error: '字幕文件为空' }, 400)
  if (buffer.length > VIDEO_MAX_SUBTITLE) return jsonResponse({ ok: false, error: '字幕文件不能超过 5 MB' }, 413)
  const text = subtitleToVtt(decodeSubtitle(buffer))
  if (!text.trim()) return jsonResponse({ ok: false, error: '字幕内容为空' }, 400)
  fs.mkdirSync(VIDEO_SUBTITLE_DIR, { recursive: true })
  const safe = safeFileName(originalName)
  const fileName = `${record.id}-${stampNow()}-${Math.random().toString(16).slice(2, 6)}.vtt`
  const abs = path.join(VIDEO_SUBTITLE_DIR, fileName)
  fs.writeFileSync(abs, text, 'utf8')
  removeVideoSubtitleFile(record)
  record.subtitle = path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')
  record.subtitle_name = safe
  record.updated_at = new Date().toISOString()
  saveVideoLibrary(lib)
  removeVideoOutline(record.id)
  const history = readVideoHistory()
  return jsonResponse({ ok: true, video: videoPublic(record, history), message: `已挂上字幕 ${safe}` })
}


// ── 网课章节课件：从 B 站公开目录 / 字幕 / 重点笔记 / 节点自动提炼知识点与重点（只读真实资料，不编造内容） ──
const VIDEO_OUTLINE_ROUTE = '/api/control-workbench/video-outline'
const VIDEO_OUTLINE_FILE = path.join(TOOLS_DIR, '网课章节大纲.json')
const VIDEO_OUTLINE_MAX_CHAPTERS = 40
const VIDEO_OUTLINE_MAX_POINTS = 6
const VIDEO_OUTLINE_MAX_KEYS = 3
const VIDEO_OUTLINE_MAX_TERMS = 8
const VIDEO_OUTLINE_MAX_DETAIL_SECTIONS = 6
const VIDEO_OUTLINE_MAX_DETAIL_SENTENCES = 24
const VIDEO_OUTLINE_MAX_SUMMARY_SENTENCES = 10
const VIDEO_OUTLINE_MAX_NOTE_SENTENCES = 400
const VIDEO_OUTLINE_MAX_NOTE_CHARS = 24000
const VIDEO_OUTLINE_SHOTS_MAX_PAGES = 24
const VIDEO_OUTLINE_MAX_FIGURES = 6
// AI 知识点总结：概念 / 公式 / 解题步骤（严格依据章节已有资料，不编造）
const VIDEO_OUTLINE_AI_MAX_CONCEPTS = 6
const VIDEO_OUTLINE_AI_MAX_FORMULAS = 5
const VIDEO_OUTLINE_AI_MAX_STEPS = 6
const VIDEO_OUTLINE_AI_MAX_PITFALLS = 4
const VIDEO_OUTLINE_AI_SOURCE_CHARS = 6000
const VIDEO_OUTLINE_AI_TIMEOUT_MS = 30000
const VIDEO_OUTLINE_AI_BUDGET_MS = 75000
const VIDEO_OUTLINE_AI_CONCURRENCY = 2
// 由 apply() 注入宿主 Context；请求时再取 ctx.get('llm')，避免服务尚未挂载时拿不到。
let videoOutlineHostContext = null
/** 供 apply() 与隔离测试注入宿主 Context（只读取 llm 流式服务，不落盘任何模型凭据）。 */
export function setVideoOutlineHostContext(ctx) {
  videoOutlineHostContext = ctx || null
}
const VIDEO_OUTLINE_SCHEMA_VERSION = 5
const VIDEO_OUTLINE_SUBTITLE_DEEP_MAX_PAGES = 24
const VIDEO_OUTLINE_DETAIL_RULES = [
  { key: 'caution', label: '易错与注意', order: 4, re: /注意|易错|容易错|误区|不要|不能|必须|关键|重点|易混|区别|切记|一定要|常考|容易忽略/ },
  { key: 'concept', label: '核心概念', order: 1, re: /定义|称为|叫做|是指|指的是|本质|概念|含义|特征|组成|结构|包括|分为/ },
  { key: 'principle', label: '原理与推导', order: 2, re: /定理|定律|公式|方程|推导|证明|等于|满足|关系|条件|适用|性质|特点|因为|所以|因此|由于|成反比|成正比|为零|电压|电流|电阻|电容|电感|功率|阻抗|导纳|增益|频率|信号|电路|回路|节点|支路/ },
  { key: 'method', label: '方法与步骤', order: 3, re: /步骤|方法|首先|其次|最后|先.{0,12}再|列写|求解|计算|分析|判断|画出|等效|变换|化简|整理|代入/ },
  { key: 'example', label: '例题与结论', order: 5, re: /例题|题目|总结|结论|记住|结果|可知|得到|综上|回顾|练习/ },
  { key: 'content', label: '内容梳理', order: 6, re: /$^/ },
]
const VIDEO_OUTLINE_STOP_CHARS = new Set('的了是在和与及这那我你他它也就都很把被让给对从到中上下里外着过吗呢啊吧嘛呀哦于而且所为之以并或但还再又更最一二三四五六七八九十第讲节章课'.split(''))
const VIDEO_OUTLINE_STOP_WORDS = new Set([
  '我们', '你们', '他们', '这个', '那个', '这些', '那些', '就是', '然后', '那么', '一个', '一些', '可以',
  '什么', '怎么', '这里', '大家', '今天', '这节课', '这个课', '接下来', '比如说', '比如', '对吧', '是不是',
  '所以', '因为', '但是', '如果', '这样', '一下', '知道', '看到', '来看', '注意', '重点', '问题', '时候',
  '部分', '内容', '东西', '地方', '同学', '老师', '我们来看', '来看一下', '大家看', '首先', '其次', '最后',
  '其实', '当然', '可能', '应该', '需要', '进行', '通过', '关于', '对于', '以及', '或者', '还是', '已经',
  '现在', '开始', '一下儿', '一点点', '这种', '那种', '一种', '怎么样', '为什么', '是不是啊', '对不对',
  'the', 'and', 'this', 'that', 'with', 'for', 'you', 'can', 'are', 'was', 'were', 'have', 'has', 'not',
  'but', 'from', 'they', 'them', 'then', 'than', 'what', 'when', 'where', 'which', 'will', 'would', 'there',
  'their', 'about', 'into', 'your', 'just', 'like', 'some', 'more', 'very', 'also', 'ok', 'okay',
  '路电', '电电', '压电', '流电', '的电', '和电', '在电', '是电', '路电', '个电', '一电',
])
const VIDEO_OUTLINE_GLOSSARY = [
  '基尔霍夫电流定律', '基尔霍夫电压定律', '最大功率传输定理', '理想运算放大器', '一阶电路', '二阶电路', '动态电路',
  '暂态分析', '稳态分析', '正弦稳态', '相量法', '频率响应', '传递函数', '拉普拉斯变换', '状态空间', '能控性',
  '能观性', '稳定性分析', '根轨迹', '伯德图', '奈奎斯特', '超前校正', '滞后校正', '离散系统', '非线性系统',
  '微分方程', '差分方程', '梅森公式', '方框图', '戴维南定理', '诺顿定理', '叠加定理', '叠加原理', '特勒根定理',
  '互易定理', '运算放大器', '等效电阻', '等效电路', '等效变换', '参考方向', '节点电压', '回路电流', '网孔电流',
  '受控源', '独立源', '正弦量', '阻抗', '导纳', '功率因数', '谐振电路', '双口网络', '傅里叶级数', '采样定理',
  '共射放大电路', '共集放大电路', '共基放大电路', '放大电路', '静态工作点', '直流负载线', '交流通路', '小信号模型',
  '输入电阻', '输出电阻', '电压增益', '电流增益', '负反馈', '正反馈', '截止区', '饱和区', '放大区', '耦合电容',
  '旁路电容', '频率特性', '深度负反馈', '反馈网络', '虚短', '虚断', '线性代数', '特征值', '特征向量', '正定矩阵',
  '相似矩阵', '二次型', '概率分布', '随机变量', '数学期望', '大数定律', '中心极限定理', '泰勒公式', '幂级数',
  '定积分', '不定积分', '偏导数', '全微分', '长难句', '定语从句', '状语从句', '虚拟语气', '非谓语动词', '阅读理解',
  '完形填空', '英译汉', '汉译英', '作文模板', '基本元件', '电阻元件', '电容元件', '电感元件', '理想电源', '独立电源',
  '串联', '并联', '电阻', '电容', '电感', '电压', '电流', '功率', '节点', '回路', '支路', '网孔', '方程', '定理',
  '定律', '公式', '概念', '函数', '极限', '导数', '积分', '矩阵', '向量', '分布', '电路', '模型', '系统',
]

function videoOutlineSanitizeText(value) {
  const raw = String(value === undefined || value === null ? '' : value)
  const math = []
  // 先保护行内/块级公式，再清 Markdown 标记；避免把 x_1、R_th 或不等号当作格式/标签删除。
  const protectedText = raw.replace(/\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$[^$\r\n]+\$/g, (match) => {
    const index = math.push(match) - 1
    return `\uE000${index}\uE001`
  })
  const text = protectedText
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g, ' ')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(^|[\s(（【])_([^_\n]+)_(?=$|[\s).。，,；;）】])/g, '$1$2')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|$)/g, '$1$2')
    .replace(/[`>#~]+/g, ' ')
    .replace(/[ \t]+/g, ' ')
  return text.replace(/\uE000(\d+)\uE001/g, (_, index) => math[Number(index)] || '')
}

function videoOutlineClean(value, maxLen) {
  const text = videoOutlineSanitizeText(value)
    .replace(/\s+/g, ' ')
    .trim()
  if (!maxLen || text.length <= maxLen) return text
  return `${text.slice(0, Math.max(1, maxLen - 1)).trim()}…`
}

function videoOutlineSeconds(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function videoOutlineDurationLabel(seconds) {
  const total = Math.round(videoOutlineSeconds(seconds))
  if (total <= 0) return '时长未知'
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h} 小时 ${m} 分`
  if (m > 0) return `${m} 分 ${s} 秒`
  return `${s} 秒`
}

function videoOutlineTimeLabel(seconds) {
  const total = Math.max(0, Math.round(videoOutlineSeconds(seconds)))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

function videoOutlineParseCues(text) {
  const raw = String(text || '').replace(/\r/g, '').replace(/^\uFEFF/, '')
  if (!raw.trim()) return []
  const cues = []
  const blocks = raw.split(/\n{2,}/)
  const timeRe = /^\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})/
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean)
    if (!lines.length) continue
    if (/^WEBVTT\b/i.test(lines[0]) && lines.length === 1) continue
    let timeIndex = -1
    let match = null
    for (let i = 0; i < lines.length; i += 1) {
      const m = timeRe.exec(lines[i])
      if (m) { timeIndex = i; match = m; break }
    }
    if (!match) continue
    const toSec = (h, m, s, ms) => (Number(h || 0) * 3600) + (Number(m) * 60) + Number(s) + (Number(ms) / 1000)
    const start = toSec(match[1], match[2], match[3], match[4])
    const end = toSec(match[5], match[6], match[7], match[8])
    const textParts = lines.slice(timeIndex + 1)
      .map((line) => line.replace(/<[^>]*>/g, ' ').replace(/\{\\[^}]*\}/g, ' ').replace(/^>>\s*/, '').replace(/<[^>]*$/g, '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    const content = textParts.join(' ').trim()
    if (!content) continue
    const prev = cues[cues.length - 1]
    if (prev && prev.text === content && start - prev.end < 1.2) {
      prev.end = Math.max(prev.end, end)
      continue
    }
    cues.push({ start: Math.max(0, start), end: Math.max(start, end), text: content })
  }
  return cues
}

function videoOutlineCuesText(cues) {
  const list = Array.isArray(cues) ? cues : []
  let out = ''
  for (const cue of list) {
    const piece = String(cue && cue.text ? cue.text : '').trim()
    if (!piece) continue
    if (!out) out = piece
    else if (/[。！？!?；;，,、：:]$/.test(out)) out += piece
    else if (/^[A-Za-z0-9]/.test(piece) && /[A-Za-z0-9]$/.test(out)) out += ` ${piece}`
    else out += `，${piece}`
  }
  return out
}

function videoOutlineStripFiller(text) {
  return String(text || '')
    .replace(/^(?:那么|好(?:的)?[，,]?|接下来(?:呢)?[，,]?|然后(?:呢)?[，,]?|呃+|嗯+|啊+|对吧[，,]?|对不对[，,]?|今天(?:我们)?来(?:学习|看)[一下]*[，,]?|我们(?:今天)?来(?:学习|看)[一下]*[，,]?|我们来看(?:一下)?[，,]?|来看(?:一下)?[，,]?|大家看(?:一下)?[，,]?|注意[，,])+/g, '')
    .replace(/[，,、\s]+$/g, '')
    .trim()
}

const VIDEO_OUTLINE_SHORT_KNOWLEDGE_RE = /[=＝<>≤≥∑∫√Δαβγπωζ]|[A-Za-z]{2,}|等于|为零|称为|叫做|是指|指的是|本质|定义|定理|定律|公式|条件|步骤|注意|关键|结论|反比|正比/

function videoOutlineSplitSentences(text) {
  const value = videoOutlineSanitizeText(String(text || '').replace(/\r/g, '\n')).trim()
  if (!value) return []
  const primary = value.split(/[。！？!?；;\n]+/).map((s) => s.trim()).filter(Boolean)
  const clauses = []
  for (const part of primary) {
    const units = part.split(/[，,]+/).map((s) => s.trim()).filter(Boolean)
    let buf = ''
    for (const unit of units) {
      if (!buf) { buf = unit; continue }
      if (buf.length < 10 || buf.length + unit.length + 1 <= 34) buf = `${buf}，${unit}`
      else { clauses.push(buf); buf = unit }
    }
    if (buf) clauses.push(buf)
  }
  const result = []
  for (const seg of clauses) {
    const cleaned = videoOutlineStripFiller(seg).replace(/[，,、；;：:]\s*$/, '').trim()
    // 无标点 ASR 常把公式/结论切成短句（如「电压为零」「即 U=0」）：长度不足 8 但含公式或知识谓词时保留，避免误删真实知识点。
    if (cleaned.length < 8) {
      const keepShort = cleaned.length >= 4
        && VIDEO_OUTLINE_SHORT_KNOWLEDGE_RE.test(cleaned)
        && !/^(?:那么|然后|接下来|我们|大家|好|谢谢|感谢|对吧|是不是|同学们)/.test(cleaned)
      if (!keepShort) continue
    }
    if (cleaned.length > 96) continue
    if (/^(?:谢谢|感谢|再见|拜拜|下节课见|同学们再见)/.test(cleaned)) continue
    if (/^(?:那么|然后|接下来|我们|大家|好)/.test(cleaned) && cleaned.length < 12) continue
    if (!result.includes(cleaned)) result.push(cleaned)
  }
  return videoOutlineDedupeSentences(result)
}

function videoOutlineNgrams(text) {
  const value = String(text || '').replace(/[A-Za-z0-9]+/g, ' ').replace(/[^\u4e00-\u9fa5]+/g, ' ')
  const runs = value.split(/\s+/).filter(Boolean)
  const counts = new Map()
  for (const run of runs) {
    if (run.length < 2) continue
    for (let size = 2; size <= 4; size += 1) {
      for (let i = 0; i + size <= run.length; i += 1) {
        const gram = run.slice(i, i + size)
        if (VIDEO_OUTLINE_STOP_WORDS.has(gram)) continue
        const first = gram[0]
        const last = gram[gram.length - 1]
        if (VIDEO_OUTLINE_STOP_CHARS.has(first) || VIDEO_OUTLINE_STOP_CHARS.has(last)) continue
        if (size === 2 && /^\d+$/.test(gram)) continue
        counts.set(gram, (counts.get(gram) || 0) + 1)
      }
    }
  }
  return counts
}

function videoOutlineSentenceTokens(text) {
  const normalized = videoOutlineClean(text, 260).toLowerCase()
    .replace(/也就是说|换句话说|大家知道|我们知道|可以看到|一起来|那么|这个|那个/g, '')
  const tokens = new Set((normalized.match(/[a-z][a-z0-9_+-]{1,}|\d+(?:\.\d+)?/g) || []))
  const chinese = (normalized.match(/[一-龥]+/g) || []).join('')
  for (let i = 0; i < chinese.length - 1; i += 1) tokens.add(chinese.slice(i, i + 2))
  return tokens
}

function videoOutlineHasContrast(a, b) {
  const groups = [
    ['串联', '并联'], ['增大', '减小'], ['升高', '降低'], ['正向', '反向'],
    ['开路', '短路'], ['直流', '交流'], ['输入', '输出'], ['充电', '放电'],
    ['最大值', '最小值'], ['正比', '反比'], ['饱和', '截止'], ['高压', '低压'],
  ]
  return groups.some((pair) => pair.some((word) => a.includes(word) && !b.includes(word))
    && pair.some((word) => b.includes(word) && !a.includes(word)))
}

function videoOutlineNearDuplicate(a, b) {
  const left = videoOutlineClean(a, 240).replace(/[\s，。；：、！？,.!?;:（）()「」『』“”‘’]/g, '').toLowerCase()
  const right = videoOutlineClean(b, 240).replace(/[\s，。；：、！？,.!?;:（）()「」『』“”‘’]/g, '').toLowerCase()
  if (!left || !right || Math.min(left.length, right.length) < 6) return false
  if (left === right) return true
  if (videoOutlineHasContrast(left, right)) return false
  // 数字 / 编号不同（如「第1条」「第2条」、R1 与 R2）说明是不同知识条目，不按近重复合并；真正的重复句数字与措辞通常一致。
  const numbersA = new Set(left.match(/\d+(?:\.\d+)?/g) || [])
  const numbersB = new Set(right.match(/\d+(?:\.\d+)?/g) || [])
  if (numbersA.size !== numbersB.size || Array.from(numbersA).some((item) => !numbersB.has(item))) return false
  const ratio = Math.min(left.length, right.length) / Math.max(left.length, right.length)
  if (ratio >= 0.62 && Math.min(left.length, right.length) >= 10 && (left.includes(right) || right.includes(left))) return true
  const aa = videoOutlineSentenceTokens(left)
  const bb = videoOutlineSentenceTokens(right)
  if (!aa.size || !bb.size) return false
  let shared = 0
  aa.forEach((token) => { if (bb.has(token)) shared += 1 })
  return ratio >= 0.55 && shared / Math.max(1, Math.min(aa.size, bb.size)) >= 0.76
}

function videoOutlineDedupeSentences(sentences) {
  const out = []
  ;(Array.isArray(sentences) ? sentences : []).forEach((item) => {
    const sentence = videoOutlineClean(item, 240).replace(/[。！？!?；;]+$/g, '').trim()
    if (!sentence) return
    if (out.some((existing) => videoOutlineNearDuplicate(existing, sentence))) return
    out.push(sentence)
  })
  return out
}

function videoOutlineExtractTerms(text, extraText, limit) {
  const max = Math.max(1, Number(limit) || VIDEO_OUTLINE_MAX_TERMS)
  const source = String(text || '')
  const extra = String(extraText || '')
  const found = []
  const add = (term) => {
    const clean = videoOutlineClean(term, 16)
    if (clean.length < 2 || clean.length > 16) return
    if (VIDEO_OUTLINE_STOP_WORDS.has(clean.toLowerCase())) return
    if (VIDEO_OUTLINE_STOP_CHARS.has(clean[0]) || VIDEO_OUTLINE_STOP_CHARS.has(clean[clean.length - 1])) return
    if (!found.includes(clean)) found.push(clean)
  }
  // 显式强调的术语：加粗 / 行内代码 / 引号 / 小标题
  for (const m of extra.matchAll(/\*\*([^*]{2,16})\*\*|`([^`]{2,16})`|「([^」]{2,16})」|“([^”]{2,16})”/g)) add(m[1] || m[2] || m[3] || m[4])
  for (const m of extra.matchAll(/^#{1,4}\s+(.{2,16})$/gm)) add(m[1])
  // 领域术语词典命中（按出现位置加入，避免把整句拆成伪术语）
  const haystack = `${source}\n${extra}`
  const hits = []
  for (const term of VIDEO_OUTLINE_GLOSSARY) {
    const at = haystack.indexOf(term)
    if (at >= 0) hits.push({ term, at })
  }
  hits.sort((a, b) => a.at - b.at)
  for (const hit of hits) {
    if (found.some((item) => item.includes(hit.term))) continue
    add(hit.term)
    if (found.length >= max) return found.slice(0, max)
  }
  // 英文缩写 / 术语
  const english = new Map()
  for (const m of source.matchAll(/[A-Za-z][A-Za-z0-9_+\-]{2,18}/g)) {
    const token = m[0]
    if (VIDEO_OUTLINE_STOP_WORDS.has(token.toLowerCase())) continue
    if (!/[A-Z]/.test(token) && !/\d/.test(token)) continue
    english.set(token, (english.get(token) || 0) + 1)
  }
  for (const [token, count] of Array.from(english.entries()).sort((a, b) => b[1] - a[1])) {
    if (count >= 2 || /[A-Z]{2,}/.test(token)) add(token)
  }
  // 高频 2–4 字 n-gram（至少出现 2 次，避免生造词组）
  const counts = videoOutlineNgrams(source)
  const ranked = Array.from(counts.entries())
    .filter(([gram, count]) => count >= 2)
    .map(([gram, count]) => ({ gram, count, score: count * (gram.length + 0.5) - Math.abs(gram.length - 3.5) * 0.25 }))
    .sort((a, b) => (b.score - a.score) || (b.gram.length - a.gram.length))
  for (const item of ranked) {
    if (found.some((term) => term.includes(item.gram) || item.gram.includes(term))) continue
    add(item.gram)
    if (found.length >= max) break
  }
  return found.slice(0, max)
}

function videoOutlineExtractPoints(text, limit) {
  const max = Math.max(1, Number(limit) || VIDEO_OUTLINE_MAX_POINTS)
  const sentences = videoOutlineSplitSentences(text)
  if (!sentences.length) return []
  const signalRe = /定义|称为|叫做|是指|指的是|本质|核心|关键|结论|定理|定律|公式|方程|条件|适用|性质|特点|步骤|方法|注意|区别|联系|因为|所以|首先|其次|最后|总结|记住|重点是|相当于|等于|表示为|满足|推导|证明/
  const fillerRe = /^(?:嗯|啊|呃|然后|那么|这个|那个|好的|OK|ok)/
  const scored = sentences.map((sentence, index) => {
    let score = 0
    const len = sentence.length
    if (len >= 14 && len <= 64) score += 4
    else if (len <= 84) score += 2
    if (signalRe.test(sentence)) score += 4
    if (/[=＝<>≤≥∑∫√Δαβγπωζ]|[A-Za-z]{2,}/.test(sentence)) score += 2
    if (/[0-9]+/.test(sentence)) score += 1
    if (/\?|？$/.test(sentence)) score -= 2
    if (fillerRe.test(sentence)) score -= 2
    if (index < Math.max(2, Math.floor(sentences.length * 0.35))) score += 1
    return { sentence, index, score }
  }).sort((a, b) => (b.score - a.score) || (a.index - b.index))
  const picked = scored.slice(0, max).sort((a, b) => a.index - b.index).map((item) => videoOutlineClean(item.sentence, 96))
  return videoOutlineDedupeSentences(picked)
}

function videoOutlineExtractKeys(text, points, topic) {
  const all = videoOutlineSplitSentences(text)
  const emphasisRe = /重点|注意|关键|必考|常考|容易错|易错|误区|一定要|必须|记住|总结|核心|本质|结论|适用条件|成立条件|不要|不能|切记/
  const keys = videoOutlineDedupeSentences(all.filter((sentence) => emphasisRe.test(sentence))).slice(0, VIDEO_OUTLINE_MAX_KEYS).map((s) => videoOutlineClean(s, 96))
  if (keys.length) return keys
  // 没有显式强调句时，只从已提炼的真实知识点里挑结论/公式句，不再用主题模板伪造「学习目标」当重点。
  const conclusionRe = /定义|称为|叫做|是指|定理|定律|公式|等于|条件|结论|为零|反比|成正比|表示为|满足/
  return videoOutlineDedupeSentences((Array.isArray(points) ? points : [])
    .map((p) => videoOutlineClean(p, 96))
    .filter((p) => conclusionRe.test(p)))
    .slice(0, Math.min(2, VIDEO_OUTLINE_MAX_KEYS))
}

function videoOutlineStripSpokenFiller(text) {
  return String(text || '')
    .replace(/^(?:那么|好(?:的)?[，,]?|接下来(?:呢)?[，,]?|然后(?:呢)?[，,]?|呃+|嗯+|啊+|对吧[，,]?|对不对[，,]?|今天(?:我们)?来(?:学习|看)[一下]*[，,]?|我们(?:今天)?来(?:学习|看)[一下]*[，,]?|我们来看(?:一下)?[，,]?|来看(?:一下)?[，,]?|大家看(?:一下)?[，,]?)+/g, '')
    .replace(/[，,、\s]+$/g, '')
    .trim()
}

function videoOutlineDetailSentences(text) {
  const raw = videoOutlineSanitizeText(String(text || '').replace(/\r/g, '\n')).trim()
  if (!raw) return []
  const result = []
  const add = (value) => {
    const cleaned = videoOutlineStripSpokenFiller(String(value || '').replace(/[，,、；;：:]\s*$/, '').trim())
    if (!cleaned || cleaned.length < 6) return
    if (/^(?:谢谢|感谢|再见|拜拜|下节课见|同学们再见)/.test(cleaned)) return
    if (cleaned.length > 120) {
      let rest = cleaned
      while (rest.length > 120) {
        let cut = -1
        for (const mark of ['；', ';', '、', '：', ' ']) {
          const at = rest.lastIndexOf(mark, 112)
          if (at >= 40) { cut = at; break }
        }
        if (cut < 0) cut = 112
        const piece = rest.slice(0, cut).trim()
        if (piece.length >= 6 && !result.includes(piece)) result.push(piece)
        rest = rest.slice(cut + (/[；;、：\s]/.test(rest[cut] || '') ? 1 : 0)).trim()
      }
      if (rest.length >= 6 && !result.includes(rest)) result.push(rest)
      return
    }
    if (!result.includes(cleaned)) result.push(cleaned)
  }
  const primary = raw.split(/[。！？!?；;\n]+/).map((s) => s.trim()).filter(Boolean)
  for (const part of primary) {
    if (part.length <= 116) {
      add(part)
      continue
    }
    const units = part.split(/[，,]+/).map((s) => s.trim()).filter(Boolean)
    let buf = ''
    const flush = () => {
      if (buf) { add(buf); buf = '' }
    }
    for (const unit of units) {
      if (!unit) continue
      if (unit.length > 108) { flush(); add(unit); continue }
      if (!buf) { buf = unit; continue }
      if (buf.length + unit.length + 1 <= 104) buf = `${buf}，${unit}`
      else { flush(); buf = unit }
    }
    flush()
  }
  return result
}

function videoOutlineScoreDetailSentence(sentence, index, total) {
  let score = 0
  const length = sentence.length
  if (length >= 16 && length <= 72) score += 4
  else if (length <= 110) score += 2
  if (/定义|称为|叫做|是指|定理|定律|公式|方程|条件|适用|性质|特点|结论|总结|关键|注意|重点|易错|误区|步骤|方法|例题|等于|成反比|成正比|为零|守恒/.test(sentence)) score += 4
  if (/[=＝<>≤≥∑∫√Δαβγπωζ]|[A-Za-z]{2,}/.test(sentence)) score += 2
  if (/[0-9]+/.test(sentence)) score += 1
  if (/[？?]$/.test(sentence)) score -= 2
  if (/^(?:那么|然后|这个|那个|好的|OK|ok)/.test(sentence)) score -= 2
  if (index < Math.max(2, Math.ceil(total * 0.12))) score += 1
  return score
}

function videoOutlineSelectDetailSentences(sentences) {
  const total = sentences.length
  if (!total) return []
  const scored = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: videoOutlineScoreDetailSentence(sentence, index, total),
  }))
  if (total <= VIDEO_OUTLINE_MAX_DETAIL_SENTENCES) return scored.map((item) => item.sentence)
  const picked = new Map()
  const bucketCount = VIDEO_OUTLINE_MAX_DETAIL_SENTENCES
  for (let bucket = 0; bucket < bucketCount; bucket += 1) {
    const from = Math.floor((bucket * total) / bucketCount)
    const to = Math.max(from + 1, Math.floor(((bucket + 1) * total) / bucketCount))
    const candidates = scored.slice(from, to).sort((a, b) => (b.score - a.score) || (a.index - b.index))
    if (candidates[0]) picked.set(candidates[0].index, candidates[0])
  }
  const byScore = [...scored].sort((a, b) => (b.score - a.score) || (a.index - b.index))
  for (const item of byScore) {
    if (picked.size >= bucketCount) break
    if (!picked.has(item.index)) picked.set(item.index, item)
  }
  return [...picked.values()].sort((a, b) => a.index - b.index).map((item) => item.sentence)
}

function videoOutlineDetailRuleFor(sentence) {
  for (const rule of VIDEO_OUTLINE_DETAIL_RULES) {
    if (rule.key === 'content') continue
    if (rule.re.test(sentence)) return rule
  }
  return VIDEO_OUTLINE_DETAIL_RULES[VIDEO_OUTLINE_DETAIL_RULES.length - 1]
}

function videoOutlineJoinSentences(sentences, maxLen) {
  const text = (Array.isArray(sentences) ? sentences : [])
    .map((item) => String(item || '').replace(/[。！？!?；;，,、：:\s]+$/g, '').trim())
    .filter(Boolean)
    .join('；')
  return videoOutlineClean(text, maxLen || 520)
}

function videoOutlinePolishProse(text) {
  const clauses = String(text || '').split(/[，,]+/).map((item) => item.trim()).filter(Boolean)
    .filter((item) => !/^(?:那么|好的?|接下来(?:我们)?(?:来看|看|学习|讲)?|然后|大家?一定要记住|一定要记住|注意|这是常考重点|对吧|是不是|好吗)$/.test(item))
  return clauses.join('，')
}

function videoOutlineDetailClauses(sentence) {
  return String(sentence || '')
    .split(/[，,]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 6)
    .filter((item) => !/^(?:那么|好的?|接下来(?:我们)?(?:来看|看|学习|讲)?|然后|大家?一定要记住|一定要记住|注意|对吧|是不是|好吗)$/.test(item))
}

function videoOutlineDetailFromText(text, topic) {
  const sentences = videoOutlineDedupeSentences(videoOutlineDetailSentences(text))
  const selected = videoOutlineSelectDetailSentences(sentences)
  if (!selected.length) {
    return { summary: '', details: [], coverage: { sentences: sentences.length, covered: 0, ratio: 0 } }
  }
  const label = videoOutlineClean(topic, 40) || '本讲内容'
  const scored = selected.map((sentence, index) => ({
    sentence,
    index,
    score: videoOutlineScoreDetailSentence(sentence, index, selected.length),
  }))
  const summaryPicks = [...scored]
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .slice(0, VIDEO_OUTLINE_MAX_SUMMARY_SENTENCES)
    .sort((a, b) => a.index - b.index)
  const parts = []
  let usedChars = 0
  for (const item of summaryPicks) {
    const piece = videoOutlinePolishProse(videoOutlineClean(item.sentence, 132)).replace(/[。！？!?；;]+$/g, '').trim()
    if (!piece) continue
    if (parts.length && usedChars + piece.length > 430) break
    if (parts[parts.length - 1] === piece) continue
    parts.push(piece)
    usedChars += piece.length
  }
  let summary = ''
  if (parts.length === 1) summary = `本讲核心知识点：${parts[0]}。`
  else if (parts.length > 1) summary = `本讲核心知识点：${parts.join('；')}。`
  const cautionRule = VIDEO_OUTLINE_DETAIL_RULES.find((rule) => rule.key === 'caution')
  const cautionClause = selected
    .flatMap((sentence) => videoOutlineDetailClauses(sentence))
    .find((clause) => cautionRule && cautionRule.re.test(clause))
  if (cautionClause && parts.length && !parts.some((piece) => piece.includes(cautionClause.slice(0, 12)))) {
    const extra = videoOutlinePolishProse(videoOutlineClean(cautionClause, 110)).replace(/[。！？!?；;]+$/g, '').trim()
    if (extra && summary.length + extra.length < 580) summary += `尤其要注意：${extra}。`
  }
  const groups = new Map()
  for (const sentence of selected) {
    for (const clause of videoOutlineDetailClauses(sentence)) {
      const rule = videoOutlineDetailRuleFor(clause)
      const group = groups.get(rule.key) || { rule, clauses: [] }
      if (!group.clauses.includes(clause)) group.clauses.push(clause)
      groups.set(rule.key, group)
    }
  }
  const details = [...groups.values()]
    .sort((a, b) => a.rule.order - b.rule.order)
    .slice(0, VIDEO_OUTLINE_MAX_DETAIL_SECTIONS)
    .map((group) => ({
      label: group.rule.label,
      text: videoOutlineJoinSentences(group.clauses, 520),
    }))
    .filter((item) => item.text)
  return {
    summary: videoOutlineClean(summary, 620),
    details,
    coverage: {
      sentences: sentences.length,
      covered: selected.length,
      ratio: sentences.length ? Math.round((selected.length / sentences.length) * 100) / 100 : 0,
    },
  }
}

function videoOutlineEmptyCompleteNotes(basis) {
  return {
    basis: String(basis || 'empty'),
    sentence_count: 0,
    included_sentence_count: 0,
    paragraph_count: 0,
    complete: false,
    sections: [],
  }
}

function videoOutlineCompleteNoteUnits(text) {
  const sentences = videoOutlineDetailSentences(text)
  const units = []
  for (const sentence of sentences) {
    const clauses = sentence.split(/[，,]+/).map((item) => videoOutlineStripSpokenFiller(item.trim())).filter(Boolean)
    const parts = clauses.length > 1 ? clauses : [sentence]
    for (const part of parts) {
      const clean = String(part || '').trim()
      if (!clean || /^(?:那么|然后|接下来|好的?|注意|对吧|是不是|好吗)$/.test(clean)) continue
      units.push(clean)
    }
  }
  return units
}

function videoOutlineCompleteNoteFromText(text, topic, basis) {
  const sentences = videoOutlineCompleteNoteUnits(text)
  if (!sentences.length) return videoOutlineEmptyCompleteNotes(basis)
  const groups = new Map()
  let included = 0
  let usedChars = 0
  let limited = false
  for (const sentence of sentences) {
    if (included >= VIDEO_OUTLINE_MAX_NOTE_SENTENCES || usedChars + sentence.length > VIDEO_OUTLINE_MAX_NOTE_CHARS) {
      limited = true
      break
    }
    const rule = videoOutlineDetailRuleFor(sentence)
    const group = groups.get(rule.key) || { rule, sentences: [] }
    group.sentences.push(sentence)
    groups.set(rule.key, group)
    included += 1
    usedChars += sentence.length
  }
  const sections = [...groups.values()]
    .sort((a, b) => a.rule.order - b.rule.order)
    .map((group) => {
      const paragraphs = []
      let buffer = []
      let length = 0
      const flush = () => {
        if (!buffer.length) return
        paragraphs.push(buffer.map((sentence) => {
          const clean = videoOutlineClean(sentence, 180).replace(/[。！？!?；;]+$/g, '').trim()
          return /[？?]$/.test(clean) ? clean : `${clean}。`
        }).filter(Boolean).join(''))
        buffer = []
        length = 0
      }
      for (const sentence of group.sentences) {
        if (buffer.length && (buffer.length >= 3 || length + sentence.length > 320)) flush()
        buffer.push(sentence)
        length += sentence.length
      }
      flush()
      return { label: group.rule.label, paragraphs: paragraphs.filter(Boolean) }
    })
    .filter((section) => section.paragraphs.length)
  const paragraphCount = sections.reduce((sum, section) => sum + section.paragraphs.length, 0)
  return {
    basis: String(basis || 'subtitles'),
    topic: videoOutlineClean(topic, 60),
    sentence_count: sentences.length,
    included_sentence_count: included,
    paragraph_count: paragraphCount,
    complete: !limited && included === sentences.length && paragraphCount > 0,
    sections,
  }
}

function videoOutlineNormalizeCompleteNotes(note) {
  if (!note || typeof note !== 'object') return videoOutlineEmptyCompleteNotes('empty')
  const sections = (Array.isArray(note.sections) ? note.sections : [])
    .map((section) => ({
      label: videoOutlineClean(section && section.label, 24) || '内容梳理',
      paragraphs: (Array.isArray(section && section.paragraphs) ? section.paragraphs : [])
        .map((paragraph) => videoOutlineClean(paragraph, 1600))
        .filter(Boolean),
    }))
    .filter((section) => section.paragraphs.length)
  const included = sections.reduce((sum, section) => sum + section.paragraphs
    .reduce((inner, paragraph) => inner + paragraph.split(/[。！？!?]+/).filter((item) => item.trim().length >= 4).length, 0), 0)
  const sentenceCount = Math.max(0, Math.round(Number(note.sentence_count) || 0))
  const includedCount = Math.max(0, Math.round(Number(note.included_sentence_count) || 0))
  const paragraphCount = sections.reduce((sum, section) => sum + section.paragraphs.length, 0)
  return {
    basis: String(note.basis || 'subtitles'),
    topic: videoOutlineClean(note.topic, 60),
    sentence_count: sentenceCount,
    included_sentence_count: includedCount || included,
    paragraph_count: paragraphCount,
    complete: Boolean(note.complete) && sentenceCount > 0 && includedCount === sentenceCount && paragraphCount > 0,
    sections,
  }
}

function videoOutlineComposeOverview(options) {
  const chapters = Array.isArray(options && options.chapters) ? options.chapters : []
  const terms = Array.isArray(options && options.terms) ? options.terms.filter(Boolean).slice(0, 8) : []
  const intro = videoOutlineClean(options && options.intro, 180)
  const countLabel = String(options && options.countLabel || '').trim() || `共 ${chapters.length} 节`
  const totalDuration = videoOutlineSeconds(options && options.total_duration)
  const extraLabel = videoOutlineClean(options && options.extra_label, 30)
  const meta = `${countLabel}，合计 ${videoOutlineDurationLabel(totalDuration)}${extraLabel ? ` · ${extraLabel}` : ''}`
  const topics = chapters
    .map((chapter) => videoOutlineClean(chapter && (chapter.topic || chapter.title), 24))
    .filter(Boolean)
  const topicLine = topics.length
    ? `内容依次覆盖：${topics.slice(0, 8).map((topic) => `「${topic}」`).join('、')}${topics.length > 8 ? ` 等 ${topics.length} 个部分` : ''}。`
    : ''
  const termLine = terms.length ? `全课反复出现的关键词包括 ${terms.join('、')}。` : ''
  // 全课总结不只罗列章标题：从有真实内容依据的章节里抽取核心知识点句（目录导学/空章节不参与），去重后放进总结。
  const knowledge = []
  for (const chapter of chapters) {
    if (!chapter || chapter.summary_kind === 'catalog' || chapter.summary_kind === 'none') continue
    const points = Array.isArray(chapter.points) ? chapter.points : []
    for (const point of points) {
      const clean = videoOutlineClean(point, 40).replace(/[。；;，,]+$/g, '').trim()
      if (clean.length < 6) continue
      if (knowledge.some((item) => videoOutlineNearDuplicate(item, clean) || item.includes(clean) || clean.includes(item))) continue
      knowledge.push(clean)
      if (knowledge.length >= 6) break
    }
    if (knowledge.length >= 6) break
  }
  const fixed = `${intro ? `${intro} ` : ''}${meta}。${topicLine}`
  const budget = 640 - fixed.length - termLine.length - 2
  let knowledgeLine = ''
  if (knowledge.length && budget >= 40) {
    const picked = []
    let used = 12
    for (const item of knowledge) {
      if (picked.length >= 4) break
      if (used + item.length + 1 > budget) break
      picked.push(item)
      used += item.length + 1
    }
    if (picked.length) knowledgeLine = `提炼出的核心知识点：${picked.join('；')}。`
  }
  return videoOutlineClean(`${fixed}${knowledgeLine}${termLine}`, 640)
}

function videoOutlineCatalogDetail(topic, rawPart, extras) {
  const label = videoOutlineClean(topic, 40) || '本讲内容'
  const terms = videoOutlineTitleTerms(topic)
  const termText = terms.join('、') || label
  const page = Number(extras && extras.page) || 0
  const duration = videoOutlineSeconds(extras && extras.duration)
  const viewPoints = (Array.isArray(extras && extras.viewPoints) ? extras.viewPoints : [])
    .map((point) => videoOutlineClean(point && point.content || point, 120))
    .filter(Boolean)
  if (viewPoints.length) {
    const vpText = viewPoints.join('。')
    const detail = videoOutlineDetailFromText(vpText, label)
    if (detail.summary) {
      const points = videoOutlineExtractPoints(vpText, VIDEO_OUTLINE_MAX_POINTS)
      const keys = videoOutlineExtractKeys(vpText, points, label)
      return {
        summary: videoOutlineClean(`${detail.summary}${page ? `（P${page}）` : ''}`, 620),
        details: [
          { label: '公开看点', text: videoOutlineJoinSentences(viewPoints, 360) },
          ...detail.details.filter((item) => item.label !== '公开看点'),
        ].slice(0, VIDEO_OUTLINE_MAX_DETAIL_SECTIONS),
        coverage: detail.coverage,
        points: points.length ? points : viewPoints.map((item) => videoOutlineClean(item, 96)).slice(0, 2),
        keys,
        summary_kind: 'content',
      }
    }
  }
  const meta = `${page ? `P${page}` : ''}${duration > 0 ? `${page ? ' · ' : ''}时长 ${videoOutlineDurationLabel(duration)}` : ''}`
  // 只有目录标题时不再假装「内容总结」：明确标注为目录导学，不生成模板化的伪知识点/伪重点。
  const summary = `本讲公开标题为「${rawPart}」，主题聚焦「${label}」，标题关键词包括 ${termText}。${meta ? `${meta}；` : ''}当前未提供公开字幕或公开看点，以下是目录导学（不是课程内容总结）：先按标题判断这一讲讲什么、带着问题去看，观看时把板书结论与公式记进「重点笔记」，再重新生成即可得到基于真实内容的知识点总结。`
  const details = [
    { label: '标题拆解', text: `目录导学：只从标题「${rawPart}」拆出 ${termText} 等关键词；标题只能说明主题范围，不能推断具体公式、定理或结论。` },
    { label: '学习重点', text: `目录导学：当前资料只有标题，没有可核实的内容知识点。建议带着问题看这一讲——「${label}」的定义是什么、成立条件有哪些、典型例题怎么解？看完把答案写进重点笔记再重新生成。` },
    { label: '观看建议', text: `本讲${duration > 0 ? `约 ${videoOutlineDurationLabel(duration)}` : '时长未知'}${page ? `（P${page}）` : ''}；可边看边记关键时间点与板书结论；也可点「⌕ 深度查找公开字幕」逐讲检查，或在「重点笔记」补充内容后重新生成。` },
  ]
  return {
    summary: videoOutlineClean(summary, 620),
    details,
    coverage: { sentences: 0, covered: 0, ratio: 0 },
    points: [],
    keys: [],
    summary_kind: 'catalog',
  }
}

function videoOutlineNormalizeAssetUrl(raw) {
  let url = String(raw || '').trim()
  if (!url) return ''
  if (url.startsWith('//')) url = `https:${url}`
  if (url.startsWith('http://')) url = `https://${url.slice(7)}`
  return /^https:\/\//i.test(url) ? url : ''
}

function videoOutlineNormalizeFigure(figure) {
  if (!figure || typeof figure !== 'object') return null
  const kind = String(figure.kind || '')
  const alt = videoOutlineClean(figure.alt, 80)
  const caption = videoOutlineClean(figure.caption, 90)
  if (kind === 'bili-sprite') {
    const url = videoOutlineNormalizeAssetUrl(figure.url)
    if (!url) {
      return { kind: 'concept', alt, caption: caption || '知识结构示意图', source: 'generated' }
    }
    const cols = Math.max(1, Math.min(20, Number(figure.sheet_cols) || 10))
    const rows = Math.max(1, Math.min(20, Number(figure.sheet_rows) || 10))
    const cellW = Math.max(80, Math.min(960, Number(figure.cell_w) || 160))
    const cellH = Math.max(45, Math.min(540, Number(figure.cell_h) || 90))
    const col = Math.max(0, Math.min(cols - 1, Number(figure.col) || 0))
    const row = Math.max(0, Math.min(rows - 1, Number(figure.row) || 0))
    return {
      kind: 'bili-sprite',
      url,
      alt,
      caption: caption || '视频画面',
      time: Math.round(videoOutlineSeconds(figure.time) * 10) / 10,
      sheet_cols: cols,
      sheet_rows: rows,
      cell_w: cellW,
      cell_h: cellH,
      col,
      row,
      sheet_w: cols * cellW,
      sheet_h: rows * cellH,
      source: 'bilibili',
    }
  }
  if (kind === 'local-frame') {
    return {
      kind: 'local-frame',
      alt,
      caption: caption || '视频画面',
      time: Math.round(videoOutlineSeconds(figure.time) * 10) / 10,
      source: 'local',
    }
  }
  if (kind === 'image') {
    const url = videoOutlineNormalizeAssetUrl(figure.url)
    if (!url) return null
    return { kind: 'image', url, alt, caption, source: videoOutlineClean(figure.source, 20) || 'image' }
  }
  return {
    kind: 'concept',
    alt: alt || (caption ? `${caption}` : '知识结构示意图'),
    caption: caption || '知识结构示意图',
    source: 'generated',
  }
}

function videoOutlineLocalFigureTimes(start, duration) {
  const base = Math.max(0, videoOutlineSeconds(start))
  const dur = Math.max(0, videoOutlineSeconds(duration))
  const times = []
  const push = (value) => {
    const t = Math.round(Math.max(0, value) * 10) / 10
    if (!times.some((item) => Math.abs(item - t) < 0.8)) times.push(t)
  }
  if (dur > 0) {
    const fractions = dur >= 60 ? [0.12, 0.3, 0.48, 0.66, 0.84] : (dur >= 20 ? [0.15, 0.5, 0.85] : [0.3, 0.75])
    for (const fraction of fractions) {
      const offset = Math.max(0, Math.min(Math.max(0, dur - 0.4), dur * fraction))
      push(base + offset)
    }
  } else {
    push(base)
  }
  return times.slice(0, VIDEO_OUTLINE_MAX_FIGURES)
}

function videoOutlineLocalFigures(start, duration, caption) {
  return videoOutlineLocalFigureTimes(start, duration).map((time) => ({
    kind: 'local-frame',
    time,
    alt: `${caption || '本讲'} 视频画面`,
    caption: caption ? `${caption} · ${videoOutlineTimeLabel(time)}` : `视频画面 · ${videoOutlineTimeLabel(time)}`,
    source: 'local',
  }))
}

function videoOutlineLocalFigure(start, duration, caption) {
  return videoOutlineLocalFigures(start, duration, caption)[0]
}

function videoOutlineConceptFigure(topic, caption) {
  const title = videoOutlineClean(topic, 40) || '本讲内容'
  return {
    kind: 'concept',
    alt: `${title} 知识结构示意图`,
    caption: caption || '知识结构示意图',
    source: 'generated',
  }
}

function videoOutlineParseBilibiliShot(shot, job) {
  if (!shot || typeof shot !== 'object') return null
  const images = (Array.isArray(shot.image) ? shot.image : [])
    .map((item) => videoOutlineNormalizeAssetUrl(item))
    .filter(Boolean)
  if (!images.length) return null
  const cols = Math.max(1, Math.min(20, Number(shot.img_x_len) || 10))
  const rows = Math.max(1, Math.min(20, Number(shot.img_y_len) || 10))
  const cellW = Math.max(80, Math.min(960, Number(shot.img_x_size) || 160))
  const cellH = Math.max(45, Math.min(540, Number(shot.img_y_size) || 90))
  const rawIndex = (Array.isArray(shot.index) ? shot.index : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0)
  const maxCells = images.length * cols * rows
  const indexes = rawIndex.slice(0, maxCells)
  const duration = videoOutlineSeconds(job && job.duration)
  const targetTime = duration > 0 ? Math.min(Math.max(duration * 0.12, 1), Math.max(0, duration - 1)) : 0
  return { images, cols, rows, cellW, cellH, indexes, duration, targetTime }
}

function videoOutlineFigureAtBilibiliThumb(info, job, thumbIndex) {
  const { images, cols, rows, cellW, cellH, indexes } = info
  const thumb = Math.max(0, Math.min(images.length * cols * rows - 1, thumbIndex))
  const time = indexes.length ? indexes[Math.min(thumb, indexes.length - 1)] : info.targetTime
  const cell = thumb % (cols * rows)
  const sheetIndex = Math.min(images.length - 1, Math.floor(thumb / (cols * rows)))
  const col = cell % cols
  const row = Math.floor(cell / cols)
  return {
    kind: 'bili-sprite',
    url: images[sheetIndex],
    alt: `${videoOutlineClean(job && job.part, 60) || '本讲'} 视频画面`,
    caption: `第 ${job && job.page ? job.page : 1} 讲视频画面 · ${videoOutlineTimeLabel(time)}`,
    time: Math.round(time * 10) / 10,
    sheet_cols: cols,
    sheet_rows: rows,
    cell_w: cellW,
    cell_h: cellH,
    col,
    row,
    sheet_w: cols * cellW,
    sheet_h: rows * cellH,
    source: 'bilibili',
  }
}

function videoOutlinePrimaryBilibiliThumb(info) {
  const { indexes, targetTime } = info
  let thumb = 0
  if (indexes.length) {
    let bestDiff = Infinity
    for (let i = 0; i < indexes.length; i += 1) {
      const diff = Math.abs(indexes[i] - targetTime)
      if (diff < bestDiff) { bestDiff = diff; thumb = i }
    }
    // 开场第一帧常常是黑屏或标题页，尽量取目标时间附近的下一帧。
    if (thumb === 0 && indexes.length > 1 && indexes[1] <= targetTime + 10) thumb = 1
  }
  return thumb
}

function videoOutlineFigureFromBilibiliShot(shot, job) {
  const info = videoOutlineParseBilibiliShot(shot, job)
  if (!info) return null
  return videoOutlineFigureAtBilibiliThumb(info, job, videoOutlinePrimaryBilibiliThumb(info))
}

function videoOutlineFigureTargets(duration, extraTimes) {
  const dur = Math.max(0, videoOutlineSeconds(duration))
  const targets = []
  const push = (value) => {
    const t = Math.round(Math.max(0, value) * 10) / 10
    const gap = dur > 0 ? Math.max(1.5, dur * 0.025) : 0.8
    if (!targets.some((item) => Math.abs(item - t) < gap)) targets.push(t)
  }
  if (dur > 0) {
    push(Math.min(Math.max(dur * 0.12, 1), Math.max(0, dur - 1)))
    for (const extra of (Array.isArray(extraTimes) ? extraTimes : [])) {
      const t = videoOutlineSeconds(extra)
      if (Number.isFinite(t) && t >= 0 && t <= dur) push(t)
    }
    for (const fraction of [0.3, 0.48, 0.66, 0.84]) {
      push(Math.min(Math.max(0.4, dur - 0.5), Math.max(0.4, dur * fraction)))
    }
  } else {
    for (const extra of (Array.isArray(extraTimes) ? extraTimes : [])) {
      const t = videoOutlineSeconds(extra)
      if (Number.isFinite(t) && t >= 0) push(t)
    }
    if (!targets.length) push(0)
  }
  return targets.slice(0, VIDEO_OUTLINE_MAX_FIGURES)
}

function videoOutlineFiguresFromBilibiliShot(shot, job, extraTimes) {
  const info = videoOutlineParseBilibiliShot(shot, job)
  if (!info) return []
  const { indexes } = info
  const targets = videoOutlineFigureTargets(info.duration, extraTimes)
  const maxTime = info.duration > 0 ? info.duration + 1 : Infinity
  const validThumb = (i) => indexes.length === 0 || indexes[i] <= maxTime
  const used = new Set()
  const picked = []
  const seen = new Set()
  const add = (fig) => {
    const key = `${fig.url}|${fig.col}|${fig.row}`
    if (seen.has(key)) return
    seen.add(key)
    picked.push(fig)
  }
  if (indexes.length) {
    const primary = videoOutlinePrimaryBilibiliThumb(info)
    if (validThumb(primary)) {
      used.add(primary)
      add(videoOutlineFigureAtBilibiliThumb(info, job, primary))
    }
  }
  const restTargets = info.duration > 0 ? targets.slice(1) : targets
  for (const target of restTargets) {
    if (picked.length >= VIDEO_OUTLINE_MAX_FIGURES) break
    if (!indexes.length) {
      used.add(0)
      add(videoOutlineFigureAtBilibiliThumb(info, job, 0))
      break
    }
    const order = indexes
      .map((time, i) => ({ i, time, diff: Math.abs(time - target) }))
      .filter((item) => validThumb(item.i) && !used.has(item.i))
      .sort((a, b) => a.diff - b.diff || a.time - b.time)
    if (!order.length) continue
    used.add(order[0].i)
    add(videoOutlineFigureAtBilibiliThumb(info, job, order[0].i))
  }
  // 主图（12% 目标帧）固定第一张并作为 figure 旧字段；其余按时间升序排列，便于按课程进度浏览。
  if (picked.length <= 1) return picked
  const [primaryFig, ...restFigs] = picked
  restFigs.sort((a, b) => a.time - b.time)
  return [primaryFig, ...restFigs]
}

async function videoOutlineFetchBilibiliShots(data, bvid) {
  const result = new Map()
  const pages = (Array.isArray(data && data.pages) ? data.pages : []).slice(0, VIDEO_OUTLINE_SHOTS_MAX_PAGES)
  if (!bvid || !pages.length || !videoOutlineNormalizeAssetUrl(data && data.pic)) return result
  let pageStart = 0
  const jobs = pages.map((pg, index) => {
    const duration = videoOutlineSeconds(pg && pg.duration)
    const job = {
      cid: Number(pg && pg.cid) || 0,
      page: Number(pg && pg.page) || index + 1,
      part: videoOutlineClean(pg && pg.part, 80),
      duration,
      start: pageStart,
    }
    pageStart += duration
    return job
  }).filter((job) => job.cid > 0)
  if (!jobs.length) return result
  let cursor = 0
  const worker = async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor]
      cursor += 1
      try {
        const target = `https://api.bilibili.com/x/player/videoshot?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(job.cid)}&index=1`
        const json = await videoOutlineFetchBiliJson(target, 4500, '读取 B 站公开视频截图')
        if (!json || json.code !== 0) continue
        // 公开看点（若 B 站返回）对应的时间点优先作为重点配图候选，其余按章节时间均匀取帧。
        const viewPoints = (Array.isArray(data && data.view_points) ? data.view_points : [])
          .map((vp) => ({ from: videoOutlineSeconds(vp && vp.from), to: videoOutlineSeconds(vp && vp.to) }))
          .filter((vp) => vp.from >= job.start - 1 && vp.to <= job.start + job.duration + 1)
          .map((vp) => Math.max(0, (vp.from + vp.to) / 2 - job.start))
        const figures = videoOutlineFiguresFromBilibiliShot(json.data, job, viewPoints)
        if (figures.length) result.set(job.page, { ...figures[0], figures })
      } catch { /* 截图读取失败时由前端回退为知识结构示意图 */ }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return result
}

function videoOutlineTopicFromPart(part, fallback) {
  let topic = videoOutlineClean(part, 60)
  topic = topic.replace(/^第\s*[一二三四五六七八九十百零〇0-9]+\s*[讲章节节课时单元专题]\s*[：:、.\-—]?\s*/i, '')
  topic = topic.replace(/^(?:课时|课程|专题|单元)\s*[一二三四五六七八九十百零〇0-9]+\s*[：:、.\-—]?\s*/i, '')
  topic = topic.replace(/^\d+\s*[.、：:\-—]\s*/, '').trim()
  return topic || videoOutlineClean(fallback, 60) || '本讲内容'
}

function videoOutlineTitleTerms(topic) {
  const title = videoOutlineClean(topic, 40)
  const parts = title.split(/[及与和、，,／/\s]+/).map((s) => s.trim()).filter((s) => s.length >= 2)
  const terms = []
  for (const part of parts) {
    if (part.length <= 8 && !terms.includes(part)) terms.push(part)
    else {
      const mined = videoOutlineExtractTerms(part, '', 4)
      for (const item of mined) if (!terms.includes(item)) terms.push(item)
    }
  }
  if (!terms.length && title) terms.push(videoOutlineClean(title, 12))
  return terms.slice(0, 5)
}

function videoOutlineTitlePoints(topic) {
  const title = videoOutlineClean(topic, 40) || '本讲内容'
  return [
    `明确「${title}」的核心概念与基本定义`,
    `掌握「${title}」相关的分析思路与典型应用`,
    `能区分「${title}」中的常见类型、适用条件与易错点`,
  ]
}

// 从当前章节的真实正文回填知识点，兼容 v5 及更早缓存里 points 被清空/漏存的情况。
// 只重排已有句子，不根据目录标题推断课程结论；目录章与无资料章始终保持为空。
function videoOutlineKnowledgeSource(chapter) {
  if (!chapter || typeof chapter !== 'object') return ''
  const note = chapter.complete_notes
  const paragraphs = note && Array.isArray(note.sections)
    ? note.sections.flatMap((section) => Array.isArray(section && section.paragraphs) ? section.paragraphs : [])
      .map((text) => videoOutlineClean(text, 24000)).filter(Boolean)
    : []
  if (paragraphs.length) return paragraphs.join('\n')
  const details = (Array.isArray(chapter.details) ? chapter.details : [])
    .map((item) => videoOutlineClean(item && item.text, 560)).filter(Boolean)
  if (details.length) return details.join('\n')
  return videoOutlineClean(chapter.summary, 640).replace(/^本讲核心知识点[：:]/, '').trim()
}

function videoOutlineAiText(value, maxLen) {
  const raw = String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
  return maxLen && raw.length > maxLen ? `${raw.slice(0, Math.max(1, maxLen - 1)).trim()}…` : raw
}

function videoOutlineAiFormulaText(value, maxLen) {
  // 公式保留 LaTeX 原样（包括 $、\frac、下标等），只清控制字符与首尾空白。
  const raw = String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
  return maxLen && raw.length > maxLen ? raw.slice(0, maxLen) : raw
}

/** AI 知识点结构：缺省/旧缓存返回 none，不伪造任何概念、公式或步骤。 */
function videoOutlineNormalizeAiKnowledge(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null
  if (!src) {
    return { status: 'none', model: '', generated_at: '', error: '', overview: '', concepts: [], formulas: [], steps: [], pitfalls: [] }
  }
  const allowed = ['ok', 'unavailable', 'error', 'skipped', 'none']
  const status = allowed.includes(String(src.status || '')) ? String(src.status) : 'none'
  const concepts = (Array.isArray(src.concepts) ? src.concepts : [])
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const name = videoOutlineAiText(item.name, 60)
      const explanation = videoOutlineAiText(item.explanation || item.detail || item.text, 520)
      return name && explanation ? { name, explanation } : null
    })
    .filter(Boolean)
    .slice(0, VIDEO_OUTLINE_AI_MAX_CONCEPTS)
  const formulas = (Array.isArray(src.formulas) ? src.formulas : [])
    .map((item) => {
      if (typeof item === 'string') {
        const latex = videoOutlineAiFormulaText(item, 220)
        return latex ? { latex, meaning: '', condition: '' } : null
      }
      if (!item || typeof item !== 'object') return null
      const latex = videoOutlineAiFormulaText(item.latex || item.formula || item.expression, 220)
      const meaning = videoOutlineAiText(item.meaning || item.explanation || '', 260)
      const condition = videoOutlineAiText(item.condition || item.when || '', 180)
      return latex ? { latex, meaning, condition } : null
    })
    .filter(Boolean)
    .slice(0, VIDEO_OUTLINE_AI_MAX_FORMULAS)
  const steps = (Array.isArray(src.steps) ? src.steps : [])
    .map((item, index) => {
      if (typeof item === 'string') {
        const detail = videoOutlineAiText(item, 520)
        return detail ? { title: `第 ${index + 1} 步`, detail } : null
      }
      if (!item || typeof item !== 'object') return null
      const title = videoOutlineAiText(item.title || item.name || '', 70) || `第 ${index + 1} 步`
      const detail = videoOutlineAiText(item.detail || item.text || item.description || '', 520)
      return detail ? { title, detail } : null
    })
    .filter(Boolean)
    .slice(0, VIDEO_OUTLINE_AI_MAX_STEPS)
  const pitfalls = (Array.isArray(src.pitfalls) ? src.pitfalls : Array.isArray(src.cautions) ? src.cautions : [])
    .map((item) => videoOutlineAiText(typeof item === 'string' ? item : (item && (item.text || item.detail)) || '', 260))
    .filter(Boolean)
    .slice(0, VIDEO_OUTLINE_AI_MAX_PITFALLS)
  const overview = videoOutlineAiText(src.overview || src.summary || '', 900)
  const hasContent = Boolean(overview || concepts.length || formulas.length || steps.length || pitfalls.length)
  if (status === 'ok' && !hasContent) {
    return { status: 'error', model: videoOutlineAiText(src.model, 120), generated_at: String(src.generated_at || ''), error: 'AI 返回内容为空', overview: '', concepts: [], formulas: [], steps: [], pitfalls: [] }
  }
  return {
    status,
    model: videoOutlineAiText(src.model, 120),
    generated_at: String(src.generated_at || ''),
    error: videoOutlineAiText(src.error, 260),
    overview,
    concepts,
    formulas,
    steps,
    pitfalls,
  }
}

/** 全课 AI 汇总由各章状态派生，避免缓存里出现「汇总说成功、章节其实空的」不一致。 */
function videoOutlineNormalizeAiSummary(raw, chapters) {
  const list = Array.isArray(chapters) ? chapters : []
  const contentChapters = list.filter((chapter) => chapter && chapter.summary_kind === 'content')
  const okChapters = contentChapters.filter((chapter) => chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok')
  const errorChapters = contentChapters.filter((chapter) => chapter.ai_knowledge && chapter.ai_knowledge.status === 'error')
  const unavailableChapters = contentChapters.filter((chapter) => chapter.ai_knowledge && chapter.ai_knowledge.status === 'unavailable')
  let status = 'none'
  if (okChapters.length) status = okChapters.length === contentChapters.length ? 'ok' : 'partial'
  else if (errorChapters.length) status = 'error'
  else if (unavailableChapters.length) status = 'unavailable'
  const firstOk = okChapters[0] && okChapters[0].ai_knowledge
  const rawObj = raw && typeof raw === 'object' ? raw : {}
  const lastError = errorChapters.length
    ? (errorChapters[errorChapters.length - 1].ai_knowledge.error || '')
    : (unavailableChapters.length ? (unavailableChapters[0].ai_knowledge.error || '') : '')
  return {
    status,
    model: firstOk && firstOk.model ? firstOk.model : videoOutlineAiText(rawObj.model, 120),
    generated_at: firstOk && firstOk.generated_at ? firstOk.generated_at : String(rawObj.generated_at || ''),
    chapters_total: contentChapters.length,
    chapters_ok: okChapters.length,
    error: videoOutlineAiText(lastError || rawObj.error, 260),
  }
}

function videoOutlineChapterKnowledgePoints(chapter) {
  if (!chapter || chapter.summary_kind === 'catalog' || chapter.summary_kind === 'none') return []
  const existing = videoOutlineDedupeSentences(Array.isArray(chapter.points) ? chapter.points : [])
    .slice(0, VIDEO_OUTLINE_MAX_POINTS)
  if (existing.length) return existing
  const source = videoOutlineKnowledgeSource(chapter)
  if (!source) return []
  const extracted = videoOutlineExtractPoints(source, VIDEO_OUTLINE_MAX_POINTS)
  if (extracted.length) return extracted
  // 极端断句/无标点文本的兜底仍只截取原文，不添加任何新知识。
  return videoOutlineDedupeSentences(videoOutlineDetailSentences(source)).slice(0, VIDEO_OUTLINE_MAX_POINTS)
}

function videoOutlineNormalizeChapter(chapter, index) {
  const sourceText = String(chapter && chapter.source || '')
  const points = (Array.isArray(chapter && chapter.points) ? chapter.points : [])
    .map((p) => videoOutlineClean(p, 120))
    .filter(Boolean)
  const keys = (Array.isArray(chapter && chapter.keys) ? chapter.keys : [])
    .map((p) => videoOutlineClean(p, 120))
    .filter(Boolean)
  const terms = (Array.isArray(chapter && chapter.terms) ? chapter.terms : [])
    .map((p) => videoOutlineClean(p, 16))
    .filter((p) => p.length >= 2)
  const details = (Array.isArray(chapter && chapter.details) ? chapter.details : [])
    .map((item) => ({
      label: videoOutlineClean(item && item.label, 20) || '内容梳理',
      text: videoOutlineClean(item && item.text, 560),
    }))
    .filter((item) => item.text)
    .slice(0, VIDEO_OUTLINE_MAX_DETAIL_SECTIONS)
  const start = videoOutlineSeconds(chapter && chapter.start)
  const duration = videoOutlineSeconds(chapter && chapter.duration)
  const end = videoOutlineSeconds(chapter && chapter.end) || (duration > 0 ? start + duration : start)
  const title = videoOutlineClean(chapter && chapter.title, 60) || `第 ${index + 1} 讲`
  const topic = videoOutlineClean(chapter && chapter.topic, 60)
  const rawCoverage = chapter && chapter.coverage && typeof chapter.coverage === 'object' ? chapter.coverage : null
  const coverage = rawCoverage ? {
    sentences: Math.max(0, Math.round(Number(rawCoverage.sentences) || 0)),
    covered: Math.max(0, Math.round(Number(rawCoverage.covered) || 0)),
    ratio: Math.max(0, Math.min(1, Number(rawCoverage.ratio) || 0)),
  } : { sentences: 0, covered: 0, ratio: 0 }
  const figures = []
  const seenFigures = new Set()
  const rawFigures = Array.isArray(chapter && chapter.figures) ? chapter.figures.slice(0, VIDEO_OUTLINE_MAX_FIGURES + 2) : []
  for (const raw of rawFigures) {
    const fig = videoOutlineNormalizeFigure(raw)
    if (!fig) continue
    const key = fig.kind === 'bili-sprite'
      ? `${fig.kind}|${fig.url}|${fig.col}|${fig.row}`
      : fig.kind === 'local-frame' ? `${fig.kind}|${fig.time}` : `${fig.kind}|${fig.url || fig.caption || ''}`
    if (seenFigures.has(key)) continue
    seenFigures.add(key)
    figures.push(fig)
    if (figures.length >= VIDEO_OUTLINE_MAX_FIGURES) break
  }
  if (!figures.length) {
    const single = videoOutlineNormalizeFigure(chapter && chapter.figure)
    if (single) figures.push(single)
  }
  if (!figures.length) figures.push(videoOutlineConceptFigure(topic || title))
  // 总结类型：content = 有字幕/笔记/公开看点等真实内容依据；catalog = 只有目录标题的导学；none = 暂无资料。
  // 旧缓存或旧调用没有显式声明时按来源与内容保守推断，catalog 一律清空模板化的 points/keys。
  const rawSummaryKind = String(chapter && chapter.summary_kind || '')
  let summaryKind = ''
  if (rawSummaryKind === 'content' || rawSummaryKind === 'catalog' || rawSummaryKind === 'none') summaryKind = rawSummaryKind
  else if (Boolean(chapter && chapter.has_transcript)) summaryKind = 'content'
  else if (sourceText === 'notes') summaryKind = 'content'
  else if (chapter && chapter.complete_notes && chapter.complete_notes.basis === 'view-points') summaryKind = 'content'
  else if (sourceText === 'catalog') summaryKind = 'catalog'
  else if (videoOutlineClean(chapter && chapter.summary, 640)) summaryKind = 'content'
  else summaryKind = 'none'
  const isCatalogKind = summaryKind === 'catalog'
  const normalizedCompleteNotes = videoOutlineNormalizeCompleteNotes(chapter && chapter.complete_notes)
  const normalizedSummary = videoOutlineClean(chapter && chapter.summary, 640)
  const normalizedPoints = isCatalogKind ? [] : videoOutlineChapterKnowledgePoints({
    ...chapter,
    summary: normalizedSummary,
    summary_kind: summaryKind,
    details,
    complete_notes: normalizedCompleteNotes,
  })
  const normalizedAiKnowledge = summaryKind === 'catalog' || summaryKind === 'none'
    ? videoOutlineNormalizeAiKnowledge(null)
    : videoOutlineNormalizeAiKnowledge(chapter && chapter.ai_knowledge)
  return {
    id: String(chapter && chapter.id || `ch-${index + 1}`),
    index: index + 1,
    title,
    topic,
    start,
    end,
    duration: duration > 0 ? Math.round(duration) : Math.max(0, Math.round(end - start)),
    page: Number(chapter && chapter.page) || 0,
    url: String(chapter && chapter.url || ''),
    source: sourceText || 'catalog',
    source_label: String(chapter && chapter.source_label || ''),
    has_transcript: Boolean(chapter && chapter.has_transcript),
    summary: normalizedSummary,
    summary_kind: summaryKind,
    details,
    complete_notes: normalizedCompleteNotes,
    coverage,
    points: normalizedPoints,
    ai_knowledge: normalizedAiKnowledge,
    keys: isCatalogKind ? [] : Array.from(new Set(keys)).slice(0, VIDEO_OUTLINE_MAX_KEYS),
    terms: Array.from(new Set(terms)).slice(0, VIDEO_OUTLINE_MAX_TERMS),
    figure: figures[0],
    figures,
    hint: String(chapter && chapter.hint || ''),
  }
}

function videoOutlineNormalize(raw) {
  const chapters = (Array.isArray(raw && raw.chapters) ? raw.chapters : [])
    .slice(0, VIDEO_OUTLINE_MAX_CHAPTERS)
    .map((chapter, index) => videoOutlineNormalizeChapter(chapter, index))
  const allTerms = []
  for (const chapter of chapters) for (const term of chapter.terms) if (!allTerms.includes(term)) allTerms.push(term)
  const keys = []
  for (const chapter of chapters) {
    for (const key of chapter.keys) {
      if (keys.length < 4 && !keys.includes(key)) keys.push(key)
    }
  }
  const terms = []
  for (const term of [...(Array.isArray(raw && raw.terms) ? raw.terms : []), ...allTerms]) {
    const clean = videoOutlineClean(term, 16)
    if (clean.length >= 2 && !terms.includes(clean)) terms.push(clean)
  }
  const noteChapters = chapters.filter((chapter) => chapter.complete_notes && chapter.complete_notes.sentence_count > 0)
  const noteStats = {
    chapters_with_notes: noteChapters.length,
    sentence_count: noteChapters.reduce((sum, chapter) => sum + chapter.complete_notes.sentence_count, 0),
    included_sentence_count: noteChapters.reduce((sum, chapter) => sum + chapter.complete_notes.included_sentence_count, 0),
    paragraph_count: noteChapters.reduce((sum, chapter) => sum + chapter.complete_notes.paragraph_count, 0),
    complete: noteChapters.length > 0 && noteChapters.every((chapter) => chapter.complete_notes.complete),
  }
  const rawScan = raw && raw.subtitle_scan && typeof raw.subtitle_scan === 'object' ? raw.subtitle_scan : null
  const subtitleScan = rawScan
    ? {
        deep: Boolean(rawScan.deep),
        checked_pages: Math.max(0, Math.round(Number(rawScan.checked_pages) || 0)),
        transcript_pages: Math.max(0, Math.round(Number(rawScan.transcript_pages) || 0)),
      }
    : { deep: false, checked_pages: 0, transcript_pages: 0 }
  return {
    video_id: String(raw && raw.video_id || ''),
    schema_version: VIDEO_OUTLINE_SCHEMA_VERSION,
    title: videoOutlineClean(raw && raw.title, 100) || '网课章节要点',
    mode: String(raw && raw.mode || 'local'),
    generator: 'local-extract',
    source_label: String(raw && raw.source_label || ''),
    video_updated_at: String(raw && raw.video_updated_at || ''),
    generated_at: String(raw && raw.generated_at || ''),
    has_transcript: Boolean(raw && raw.has_transcript),
    page_count: Number(raw && raw.page_count) || chapters.length,
    total_duration: Math.round(videoOutlineSeconds(raw && raw.total_duration) || chapters.reduce((sum, c) => sum + (c.duration || 0), 0)),
    summary: videoOutlineClean(raw && raw.summary, 640),
    note_stats: noteStats,
    warning: videoOutlineClean(raw && raw.warning, 320),
    cover: videoOutlineNormalizeFigure(raw && raw.cover),
    terms: terms.slice(0, 12),
    key_points: keys,
    subtitle_scan: subtitleScan,
    ai_summary: videoOutlineNormalizeAiSummary(raw && raw.ai_summary, chapters),
    chapters,
  }
}

function videoOutlineChapterFromText(title, text, extras) {
  const source = extras && extras.source ? extras.source : 'subtitles'
  const topic = videoOutlineClean(extras && extras.topic || title, 60)
  const points = videoOutlineExtractPoints(text, VIDEO_OUTLINE_MAX_POINTS)
  const keys = videoOutlineExtractKeys(text, points, topic)
  const terms = videoOutlineExtractTerms(text, topic, VIDEO_OUTLINE_MAX_TERMS)
  const detail = videoOutlineDetailFromText(text, topic)
  const displayTitle = videoOutlineClean(title, 60) || `第 ${extras && extras.index ? extras.index + 1 : 1} 讲`
  const localFigures = videoOutlineLocalFigures(extras && extras.start, extras && extras.duration, displayTitle)
  return {
    title: displayTitle,
    topic,
    start: videoOutlineSeconds(extras && extras.start),
    end: videoOutlineSeconds(extras && extras.end),
    duration: videoOutlineSeconds(extras && extras.duration),
    page: Number(extras && extras.page) || 0,
    url: String(extras && extras.url || ''),
    source,
    source_label: source === 'subtitles' ? '字幕提炼' : source === 'notes' ? '笔记提炼' : '目录提炼',
    has_transcript: source === 'subtitles',
    summary: detail.summary,
    summary_kind: 'content',
    details: detail.details,
    complete_notes: videoOutlineCompleteNoteFromText(text, topic, source === 'notes' ? 'notes' : source === 'subtitles' ? 'subtitles' : 'catalog'),
    coverage: detail.coverage,
    figure: localFigures[0],
    figures: localFigures,
    points,
    keys,
    terms,
    hint: '',
  }
}

function videoOutlineCuesTitle(cues, fallbackIndex) {
  const text = videoOutlineCuesText(cues)
  const sentences = videoOutlineSplitSentences(text)
  const terms = videoOutlineExtractTerms(text, '', 4).filter((term) => /[\u4e00-\u9fa5]/.test(term) && term.length <= 10)
  if (terms.length) return `第 ${fallbackIndex + 1} 讲 · ${terms[0]}`
  const first = sentences[0] || ''
  if (first) return `第 ${fallbackIndex + 1} 讲 · ${videoOutlineClean(first, 18)}`
  return `第 ${fallbackIndex + 1} 讲`
}

function videoOutlineFromSubtitleCues(cues, options) {
  const list = Array.isArray(cues) ? cues.filter((c) => c && c.text) : []
  if (!list.length) return []
  const total = Math.max(videoOutlineSeconds(options && options.duration), list[list.length - 1].end || 0)
  const markers = (Array.isArray(options && options.markers) ? options.markers : [])
    .map((m) => ({ time: videoOutlineSeconds(m && m.time), label: videoOutlineClean(m && m.label, 40) }))
    .filter((m) => m.time >= 0 && m.time < total)
    .sort((a, b) => a.time - b.time)
  const chapters = []
  if (markers.length) {
    const boundaries = [{ time: 0, label: '' }]
    for (const marker of markers) {
      if (marker.time > 2 && !boundaries.some((b) => Math.abs(b.time - marker.time) < 2)) boundaries.push(marker)
    }
    boundaries.sort((a, b) => a.time - b.time)
    for (let i = 0; i < boundaries.length; i += 1) {
      const start = boundaries[i].time
      const end = i + 1 < boundaries.length ? boundaries[i + 1].time : total
      const segCues = list.filter((cue) => cue.start >= start - 0.5 && cue.start < end - 0.25)
      if (!segCues.length && i > 0) continue
      if (!segCues.length) continue
      const text = videoOutlineCuesText(segCues)
      const label = boundaries[i].label || videoOutlineCuesTitle(segCues, chapters.length)
      const chapter = videoOutlineChapterFromText(label, text, {
        index: chapters.length,
        topic: boundaries[i].label || label,
        start,
        end,
        duration: Math.max(0, end - start),
        source: 'subtitles',
      })
      if (chapter.points.length) {
        chapter.title = label.startsWith('第 ') ? label : `第 ${chapters.length + 1} 讲 · ${label}`
        chapter.source = 'subtitles'
        chapter.source_label = '字幕提炼'
        chapters.push(chapter)
      }
    }
    if (chapters.length) return chapters
  }
  const minutes = total / 60
  const target = Math.max(2, Math.min(8, Math.round(minutes / 8) || 2, Math.max(2, Math.ceil(list.length / 3))))
  const segmentDuration = total > 0 ? total / target : Math.max(1, list.length / target)
  let index = 0
  let cursor = 0
  while (cursor < list.length && chapters.length < target) {
    const segStart = list[cursor].start
    const limit = segStart + segmentDuration
    const seg = []
    let probe = cursor
    while (probe < list.length) {
      seg.push(list[probe])
      probe += 1
      if (list[probe - 1].end >= limit && seg.length >= 2) break
    }
    if (probe >= list.length) seg.push(...list.slice(probe))
    const last = seg[seg.length - 1]
    const text = videoOutlineCuesText(seg)
    const autoTitle = videoOutlineCuesTitle(seg, chapters.length)
    const chapter = videoOutlineChapterFromText(autoTitle, text, {
      index: chapters.length,
      topic: autoTitle.replace(/^第 \d+ 讲(?: · )?/, ''),
      start: seg[0].start,
      end: last.end,
      duration: Math.max(0, (last.end || 0) - (seg[0].start || 0)),
      source: 'subtitles',
    })
    if (chapter.points.length) chapters.push(chapter)
    cursor = probe >= list.length ? list.length : probe
    index += 1
    if (index > 30) break
  }
  return chapters
}

function videoOutlineFromNotes(record, markers) {
  const notes = String(record && record.notes || '')
  if (!notes.trim()) return []
  const lines = notes.replace(/\r/g, '').split('\n')
  const sections = []
  let current = { title: '', lines: [], start: 0 }
  const flush = () => {
    if (current.lines.some((line) => videoOutlineClean(line, 120))) sections.push(current)
    current = { title: '', lines: [], start: 0 }
  }
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const heading = line.match(/^#{1,4}\s+(.+)$/) || line.match(/^【(.+)】$/)
    if (heading) {
      flush()
      current.title = videoOutlineClean(heading[1], 50)
      continue
    }
    if (/^[-*_]{3,}$/.test(line)) continue
    const stampMatch = line.match(/^[-*+>]?\s*\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]/)
    if (stampMatch && !current.start) {
      const a = Number(stampMatch[1])
      const b = Number(stampMatch[2])
      const c = stampMatch[3] !== undefined ? Number(stampMatch[3]) : null
      current.start = c === null ? a * 60 + b : a * 3600 + b * 60 + c
    }
    current.lines.push(line.replace(/^[-*+>]\s+/, '').replace(/^\d+[.、)]\s+/, '').replace(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*/, ''))
  }
  flush()
  if (!sections.length) return []
  const baseTitle = videoOutlineClean(record && record.title, 40) || '整节要点'
  const chapters = []
  sections.forEach((section, index) => {
    const text = section.lines.join('\n')
    const allPoints = section.lines.map((line) => videoOutlineClean(line, 110)).filter((line) => line.length >= 4)
    if (!allPoints.length) return
    const points = allPoints.filter((line) => !/^(本节重点|关键公式|没听懂|重点笔记)/.test(line)).slice(0, VIDEO_OUTLINE_MAX_POINTS)
    const emphasis = allPoints.filter((line) => /重点|注意|关键|公式|结论|易错|必考|记住|定义|定理/.test(line)).slice(0, VIDEO_OUTLINE_MAX_KEYS)
    const title = section.title || (sections.length === 1 ? baseTitle : `第 ${index + 1} 部分`)
    const detail = videoOutlineDetailFromText(text, section.title || baseTitle)
    const startSec = videoOutlineSeconds(section.start)
    let chapterDuration = 0
    if (record && record.source !== 'url') {
      const totalDuration = videoOutlineSeconds(record && record.duration)
      let nextStart = totalDuration
      for (let j = index + 1; j < sections.length; j += 1) {
        const candidate = videoOutlineSeconds(sections[j] && sections[j].start)
        if (candidate > startSec + 0.5) { nextStart = candidate; break }
      }
      if (nextStart > startSec) chapterDuration = nextStart - startSec
    }
    const noteFigures = record && record.source === 'url'
      ? [videoOutlineConceptFigure(section.title || baseTitle)]
      : videoOutlineLocalFigures(startSec, chapterDuration, title)
    const chapter = {
      title,
      topic: section.title || baseTitle,
      start: section.start || 0,
      end: 0,
      duration: 0,
      page: 0,
      url: '',
      source: 'notes',
      source_label: '笔记提炼',
      has_transcript: false,
      summary: detail.summary,
      summary_kind: 'content',
      details: detail.details,
      complete_notes: videoOutlineCompleteNoteFromText(text, section.title || baseTitle, 'notes'),
      coverage: detail.coverage,
      points: points.length ? points : allPoints.slice(0, VIDEO_OUTLINE_MAX_POINTS),
      keys: emphasis.length ? emphasis : videoOutlineExtractKeys(text, points, section.title || baseTitle),
      terms: videoOutlineExtractTerms(text, `${section.title || ''}\n${section.lines.join('\n')}`, VIDEO_OUTLINE_MAX_TERMS),
      figure: noteFigures[0],
      figures: noteFigures,
      hint: '',
    }
    chapters.push(chapter)
  })
  return chapters
}

function videoOutlineFromMarkers(record, markers) {
  const list = (Array.isArray(markers) ? markers : [])
    .map((m) => ({ time: videoOutlineSeconds(m && m.time), label: videoOutlineClean(m && m.label, 40) }))
    .filter((m) => m.label)
    .sort((a, b) => a.time - b.time)
  if (!list.length) return []
  const total = videoOutlineSeconds(record && record.duration)
  return list.map((marker, index) => {
    const next = index + 1 < list.length ? list[index + 1].time : (total > marker.time ? total : marker.time)
    return {
      title: `第 ${index + 1} 节 · ${marker.label}`,
      topic: marker.label,
      start: marker.time,
      end: next,
      duration: Math.max(0, next - marker.time),
      page: 0,
      url: '',
      source: 'markers',
      source_label: '手动节点',
      has_transcript: false,
      summary: '',
      summary_kind: 'none',
      details: [],
      coverage: { sentences: 0, covered: 0, ratio: 0 },
      points: [],
      keys: [],
      terms: videoOutlineTitleTerms(marker.label),
      figure: videoOutlineConceptFigure(marker.label),
      hint: '这一节还没有字幕或重点笔记，先按你标记的时间节点生成章节；补充字幕后可重新生成知识点。',
    }
  })
}

function videoOutlineFromLocal(record, subtitleText) {
  const cues = videoOutlineParseCues(subtitleText || '')
  const markers = Array.isArray(record && record.markers) ? record.markers : []
  const duration = videoOutlineSeconds(record && record.duration) || (cues.length ? cues[cues.length - 1].end : 0)
  if (cues.length) {
    const chapters = videoOutlineFromSubtitleCues(cues, { duration, markers })
    if (chapters.length) {
      const overviewTerms = []
      for (const chapter of chapters) {
        for (const term of chapter.terms || []) if (!overviewTerms.includes(term)) overviewTerms.push(term)
      }
      return videoOutlineNormalize({
        video_id: record.id,
        title: record.title,
        mode: 'local',
        source_label: '字幕提炼 + 节点对齐',
        video_updated_at: record.updated_at || '',
        has_transcript: true,
        page_count: chapters.length,
        total_duration: duration,
        summary: videoOutlineComposeOverview({
          intro: `由本机字幕按时间轴自动分段并逐节提炼详细内容${String(record.notes || '').trim() ? '；重点笔记已作为辅助资料' : ''}`,
          chapters,
          terms: overviewTerms,
          total_duration: duration,
        }),
        warning: '',
        terms: [],
        chapters,
      })
    }
  }
  const noteChapters = videoOutlineFromNotes(record, markers)
  if (noteChapters.length) {
    for (const chapter of noteChapters) {
      const nearest = markers.find((m) => Math.abs(videoOutlineSeconds(m && m.time) - chapter.start) < 2)
      if (nearest) chapter.title = videoOutlineClean(nearest.label, 60) || chapter.title
    }
    const notes = String(record && record.notes || '')
    const noteTerms = videoOutlineExtractTerms(notes, '', 10)
    return videoOutlineNormalize({
      video_id: record.id,
      title: record.title,
      mode: 'local',
      source_label: '重点笔记提炼',
      video_updated_at: record.updated_at || '',
      has_transcript: false,
      page_count: noteChapters.length,
      total_duration: duration,
      summary: videoOutlineComposeOverview({
        intro: '由你写的重点笔记按段落自动整理，没有改动笔记原文',
        chapters: noteChapters,
        terms: noteTerms,
        total_duration: duration,
      }),
      warning: '本节还没有可用字幕，知识点来自你写的重点笔记；上传 .srt / .vtt 字幕或补充笔记后可重新生成更完整的内容。',
      terms: noteTerms,
      chapters: noteChapters,
    })
  }
  const markerChapters = videoOutlineFromMarkers(record, markers)
  if (markerChapters.length) {
    return videoOutlineNormalize({
      video_id: record.id,
      title: record.title,
      mode: 'local',
      source_label: '手动节点',
      video_updated_at: record.updated_at || '',
      has_transcript: false,
      page_count: markerChapters.length,
      total_duration: duration,
      summary: `共 ${markerChapters.length} 个时间节点，已整理为章节骨架。`,
      warning: '本节还没有字幕或重点笔记，暂时无法从真实内容提炼知识点；先按你的节点划分章节，补充字幕后可重新生成。',
      terms: videoOutlineTitleTerms(record.title),
      chapters: markerChapters,
    })
  }
  return videoOutlineNormalize({
    video_id: record.id,
    title: record.title,
    mode: 'local',
    source_label: '待补充资料',
    video_updated_at: record.updated_at || '',
    has_transcript: false,
    page_count: 1,
    total_duration: duration,
    summary: '这一节还没有字幕、重点笔记或时间节点，暂时没有可提炼的真实资料。',
    warning: '上传 .srt / .vtt 字幕、写几句重点笔记或添加时间节点后，再点「重新生成」即可自动整理章节知识点与重点。',
    terms: videoOutlineTitleTerms(record.title),
    chapters: [{
      title: videoOutlineClean(record.title, 60) || '本节内容',
      topic: videoOutlineClean(record.title, 60) || '本节内容',
      start: 0,
      end: duration,
      duration,
      source: 'empty',
      source_label: '待补充',
      has_transcript: false,
      summary: '',
      summary_kind: 'none',
      details: [],
      coverage: { sentences: 0, covered: 0, ratio: 0 },
      points: [],
      keys: [],
      terms: videoOutlineTitleTerms(record.title),
      figure: videoOutlineConceptFigure(record.title || '本节内容', '知识结构示意图'),
      hint: '还没有可提炼的资料：请先上传字幕或写重点笔记。',
    }],
  })
}

function videoOutlineFromBilibili(viewData, subtitleCuesByPage, record, shotsByPage, subtitleScan) {
  const data = viewData && typeof viewData === 'object' ? viewData : {}
  const rawPages = (Array.isArray(data.pages) ? data.pages : []).slice(0, VIDEO_OUTLINE_MAX_CHAPTERS)
  const bvidMatch = String(record && record.url || '').match(/BV[0-9A-Za-z]{10}/)
  const bvid = bvidMatch ? bvidMatch[0] : ''
  const fallbackTitle = videoOutlineClean(record && record.title, 100) || 'B 站课程'
  const pages = rawPages.length ? rawPages : [{
    page: 1,
    part: data.title || fallbackTitle,
    duration: Number(data.duration) || videoOutlineSeconds(record && record.duration),
  }]
  const viewPoints = (Array.isArray(data.view_points) ? data.view_points : [])
    .map((p) => ({
      from: videoOutlineSeconds(p && p.from),
      to: videoOutlineSeconds(p && p.to),
      content: videoOutlineClean(p && p.content, 120),
    }))
    .filter((p) => p.content)
  const chapters = []
  let cursor = 0
  let transcriptPages = 0
  pages.forEach((pg, index) => {
    const duration = videoOutlineSeconds(pg && pg.duration)
    const start = cursor
    const end = start + duration
    cursor = end
    const pageNumber = Number(pg && pg.page) || index + 1
    const rawPart = videoOutlineClean(pg && pg.part, 80) || `${fallbackTitle} · 第 ${pageNumber} 讲`
    const topic = videoOutlineTopicFromPart(rawPart, fallbackTitle)
    const chapterViewPoints = viewPoints.filter((vp) => vp.from >= start - 1 && vp.to <= end + 1)
    const shot = shotsByPage && shotsByPage.get ? shotsByPage.get(pageNumber) : null
    // 每讲可以带多张公开视频截图（公开看点 + 章节内均匀取帧）；兼容旧缓存里只有单张 figure 的 shot 对象。
    const shotFigures = shot
      ? (Array.isArray(shot.figures) && shot.figures.length ? shot.figures : [shot])
        .slice(0, VIDEO_OUTLINE_MAX_FIGURES)
        .map((fig) => ({ ...fig, alt: `${rawPart} 视频画面` }))
      : null
    const chapterFigures = shotFigures && shotFigures.length ? shotFigures : null
    const figure = chapterFigures ? chapterFigures[0] : videoOutlineConceptFigure(topic || rawPart)
    const cues = subtitleCuesByPage && subtitleCuesByPage.get ? subtitleCuesByPage.get(pageNumber) : null
    let chapter
    if (cues && cues.length) {
      const text = videoOutlineCuesText(cues)
      const points = videoOutlineExtractPoints(text, VIDEO_OUTLINE_MAX_POINTS)
      if (points.length) {
        transcriptPages += 1
        const detail = videoOutlineDetailFromText(text, topic)
        const details = chapterViewPoints.length
          ? [{ label: '公开看点', text: videoOutlineJoinSentences(chapterViewPoints.map((vp) => vp.content), 360) }, ...detail.details]
            .slice(0, VIDEO_OUTLINE_MAX_DETAIL_SECTIONS)
          : detail.details
        chapter = {
          title: rawPart,
          topic,
          start,
          end,
          duration,
          page: pageNumber,
          url: bvid ? `https://www.bilibili.com/video/${bvid}?p=${pageNumber}` : '',
          source: 'subtitles',
          source_label: '字幕提炼',
          has_transcript: true,
          summary: detail.summary,
          summary_kind: 'content',
          details,
          complete_notes: videoOutlineCompleteNoteFromText(text, topic, 'subtitles'),
          coverage: detail.coverage,
          figure,
          figures: chapterFigures,
          points,
          keys: videoOutlineExtractKeys(text, points, topic),
          terms: videoOutlineExtractTerms(text, topic, VIDEO_OUTLINE_MAX_TERMS),
          hint: '',
        }
      }
    }
    if (!chapter) {
      const titleTerms = videoOutlineTitleTerms(topic)
      const catalogDetail = videoOutlineCatalogDetail(topic, rawPart, { page: pageNumber, duration, viewPoints: chapterViewPoints })
      const hasViewPointContent = chapterViewPoints.length > 0 && catalogDetail.summary_kind === 'content'
      chapter = {
        title: rawPart,
        topic,
        start,
        end,
        duration,
        page: pageNumber,
        url: bvid ? `https://www.bilibili.com/video/${bvid}?p=${pageNumber}` : '',
        source: 'catalog',
        source_label: hasViewPointContent ? '公开看点提炼' : '目录提炼',
        has_transcript: false,
        summary: catalogDetail.summary,
        summary_kind: hasViewPointContent ? 'content' : 'catalog',
        details: catalogDetail.details,
        complete_notes: chapterViewPoints.length
          ? videoOutlineCompleteNoteFromText(chapterViewPoints.map((vp) => vp.content).join('。'), topic, 'view-points')
          : videoOutlineEmptyCompleteNotes('catalog'),
        coverage: catalogDetail.coverage,
        figure,
        figures: chapterFigures,
        // 目录导学不再塞模板化的「伪知识点 / 伪重点」；只有公开看点时才保留真实要点。
        points: hasViewPointContent ? (catalogDetail.points || []) : [],
        keys: hasViewPointContent ? (catalogDetail.keys || []) : [],
        terms: titleTerms,
        hint: hasViewPointContent
          ? '本讲暂无公开字幕，内容要点来自 B 站公开看点（真实看点，不是目录标题模板）。'
          : '本讲暂无公开字幕：以上为目录导学（不是内容总结），不伪造知识点与重点；可点「⌕ 深度查找公开字幕」逐讲检查，或在「重点笔记」补充内容后重新生成。',
      }
    }
    for (const vp of chapterViewPoints) {
      if (!chapter.points.some((p) => p === vp.content || p.includes(vp.content) || vp.content.includes(p))) {
        chapter.points = [vp.content, ...chapter.points].slice(0, VIDEO_OUTLINE_MAX_POINTS)
        if (chapter.source === 'catalog' && chapter.summary_kind === 'catalog') chapter.source_label = '看点 + 目录提炼'
      }
    }
    chapters.push(chapter)
  })
  const totalDuration = cursor || videoOutlineSeconds(data.duration) || videoOutlineSeconds(record && record.duration)
  const rawDesc = videoOutlineClean(data.desc, 200)
  const titleText = videoOutlineClean(data.title, 100) || fallbackTitle
  const contentPages = chapters.filter((chapter) => chapter.summary_kind === 'content').length
  const allTerms = []
  for (const chapter of chapters) for (const term of chapter.terms) if (!allTerms.includes(term)) allTerms.push(term)
  const catalogNote = contentPages === 0 ? '当前未读取到公开字幕或公开看点，以下为目录导学（不是课程内容总结）。' : ''
  const summary = videoOutlineComposeOverview({
    intro: `${rawDesc ? `课程简介：${rawDesc}` : ''}${rawDesc && catalogNote ? ' ' : ''}${catalogNote}`,
    chapters,
    terms: allTerms,
    total_duration: totalDuration,
    countLabel: `共 ${chapters.length} 讲`,
    extra_label: data.tname ? `分区：${videoOutlineClean(data.tname, 20)}` : '',
  })
  const coverUrl = videoOutlineNormalizeAssetUrl(data.pic)
  const cover = coverUrl ? {
    kind: 'image',
    url: coverUrl,
    alt: `${titleText} 课程封面`,
    caption: '课程封面',
    source: 'bilibili',
  } : null
  return videoOutlineNormalize({
    video_id: record && record.id || '',
    title: titleText,
    mode: 'bilibili',
    source_label: transcriptPages > 0
      ? `B 站公开目录 + ${transcriptPages} 讲字幕提炼`
      : (contentPages > 0 ? `B 站公开目录 + ${contentPages} 讲公开看点` : 'B 站公开目录（暂无公开字幕）'),
    video_updated_at: record && record.updated_at || '',
    has_transcript: transcriptPages > 0,
    page_count: chapters.length,
    total_duration: totalDuration,
    summary,
    warning: transcriptPages > 0
      ? ''
      : (contentPages > 0
        ? `该课程未提供公开字幕，但已读取到 ${contentPages} 讲公开看点并据此整理内容总结；其余章节为目录导学（不含伪造知识点），可点「⌕ 深度查找公开字幕」逐讲检查。`
        : 'B 站该课程未提供公开字幕或公开看点：当前只按公开分 P 目录给出目录导学与公开视频画面，不伪造知识点与重点。可点「⌕ 深度查找公开字幕」逐讲检查，或在「重点笔记」补充内容后重新生成。'),
    cover,
    terms: allTerms.slice(0, 12),
    subtitle_scan: subtitleScan || { deep: false, checked_pages: 0, transcript_pages: transcriptPages },
    chapters,
  })
}

function videoOutlineCompleteNoteMarkdown(outline, record) {
  if (!outline || typeof outline !== 'object') return ''
  const courseTitle = videoOutlineClean(record && record.title || outline.title || '未命名网课', 100)
  const title = `网课完整笔记 · ${courseTitle}`
  const lines = [`# ${title}`, '']
  lines.push(`> 来源：网课《${courseTitle}》 · 分类：${videoOutlineClean(record && record.category || '未分类', 40)}${outline.source_label ? ` · ${outline.source_label}` : ''}`)
  if (outline.generated_at) lines.push(`> 生成时间：${outline.generated_at}`)
  if (outline.note_stats && outline.note_stats.included_sentence_count > 0) {
    lines.push(`> 完整笔记：${outline.note_stats.chapters_with_notes} 章 · ${outline.note_stats.included_sentence_count}/${outline.note_stats.sentence_count} 个有效内容句 · ${outline.note_stats.paragraph_count} 段`)
  }
  lines.push('')
  if (outline.warning) lines.push(`> 资料限制：${outline.warning}`, '')
  if (outline.summary) lines.push('## 全课总结', '', String(outline.summary), '')
  if (Array.isArray(outline.terms) && outline.terms.length) {
    lines.push('## 全课核心关键词', '', outline.terms.map((term) => `- ${term}`).join('\n'), '')
  }
  for (const [index, chapter] of (Array.isArray(outline.chapters) ? outline.chapters : []).entries()) {
    if (!chapter) continue
    const start = Math.max(0, Number(chapter.start) || 0)
    const dur = Math.max(0, Number(chapter.duration) || 0)
    const range = dur > 0 ? `（${videoOutlineTimeLabel(start)}–${videoOutlineTimeLabel(start + dur)}）` : ''
    lines.push(`## ${String(Number(chapter.index) || index + 1).padStart(2, '0')} · ${chapter.title || `第 ${index + 1} 讲`}${range}`, '')
    if (chapter.source_label || chapter.page) {
      lines.push(`> ${[chapter.source_label, chapter.page ? `P${chapter.page}` : ''].filter(Boolean).join(' · ')}`, '')
    }
    if (chapter.url) lines.push(`> 本讲链接：${chapter.url}`, '')
    const isCatalogChapter = chapter.summary_kind === 'catalog'
    if (chapter.summary) lines.push(isCatalogChapter ? '### 目录导学（非内容总结）' : '### 本章精讲', '', String(chapter.summary), '')
    const details = (Array.isArray(chapter.details) ? chapter.details : []).filter((item) => item && item.text)
    if (details.length) {
      lines.push(isCatalogChapter ? '### 目录导学提示（非内容总结）' : '### 分主题提炼', '')
      for (const detail of details) lines.push(`#### ${detail.label || '内容梳理'}`, '', String(detail.text), '')
    }
    const completeNotes = chapter.complete_notes
    const noteSections = completeNotes && Array.isArray(completeNotes.sections) ? completeNotes.sections : []
    if (noteSections.length) {
      const basisLabel = completeNotes.basis === 'notes' ? '依据重点笔记' : completeNotes.basis === 'view-points' ? '依据公开看点' : '依据课程字幕'
      lines.push(`### 完整笔记（${basisLabel}）`, '')
      if (!completeNotes.complete) lines.push(`> 本章仅整理已读取内容；有效内容句覆盖 ${completeNotes.included_sentence_count}/${completeNotes.sentence_count}，请补充资料后重新生成。`, '')
      for (const section of noteSections) {
        lines.push(`#### ${section.label || '内容梳理'}`, '')
        for (const paragraph of section.paragraphs || []) lines.push(String(paragraph), '')
      }
    } else if (chapter.hint) {
      lines.push('### 完整笔记资料说明', '', `> ${chapter.hint}`, '')
    }
    const aiKnowledge = videoOutlineNormalizeAiKnowledge(chapter.ai_knowledge)
    if (aiKnowledge.status === 'ok') {
      lines.push('### AI 知识点总结', '')
      if (aiKnowledge.overview) lines.push(aiKnowledge.overview, '')
      if (aiKnowledge.concepts.length) {
        lines.push('#### 重要概念', '')
        for (const item of aiKnowledge.concepts) lines.push(`- **${item.name}**：${item.explanation}`)
        lines.push('')
      }
      if (aiKnowledge.formulas.length) {
        lines.push('#### 重要公式', '')
        for (const item of aiKnowledge.formulas) {
          lines.push(`- \\(${item.latex}\\)${item.meaning ? `：${item.meaning}` : ''}${item.condition ? `（适用条件：${item.condition}）` : ''}`)
        }
        lines.push('')
      }
      if (aiKnowledge.steps.length) {
        lines.push('#### 解题步骤', '')
        aiKnowledge.steps.forEach((item, stepIndex) => lines.push(`${stepIndex + 1}. **${item.title}**：${item.detail}`))
        lines.push('')
      }
      if (aiKnowledge.pitfalls.length) {
        lines.push('#### 易错提醒', '')
        for (const item of aiKnowledge.pitfalls) lines.push(`- ${item}`)
        lines.push('')
      }
    }
    const points = videoOutlineChapterKnowledgePoints(chapter)
    if (points.length) lines.push('### 本地提炼要点（原文关键句）', '', ...points.map((point) => `- ${point}`), '')
    else if (aiKnowledge.status !== 'ok') lines.push('### 本节知识点', '', '> 当前章节只有目录或时间节点，未读取到可用字幕、公开看点或重点笔记，无法核实课程知识点；这里不编造内容。请补充资料或执行「深度查找公开字幕」后重新生成。', '')
    const keys = chapter.summary_kind === 'catalog' || chapter.summary_kind === 'none' ? [] : (Array.isArray(chapter.keys) ? chapter.keys.filter(Boolean) : [])
    if (keys.length) lines.push('### 本章重点', '', ...keys.map((key) => `- ${key}`), '')
    if (chapter.hint && noteSections.length) lines.push(`> 提示：${chapter.hint}`, '')
  }
  lines.push('---', '', '> 本笔记由网课章节要点自动整理导入；正文只来自课程字幕、公开看点或你的重点笔记，AI 知识点总结仅依据同章资料提炼概念、公式与步骤，失败时保留本地内容；可在笔记模块继续编辑。导入不会改动原网课库与台账。')
  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n').trim()
}

function readVideoOutlines() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(VIDEO_OUTLINE_FILE, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.warn('[control-workbench] 读取网课章节大纲失败：', error)
  }
  const items = raw && typeof raw.items === 'object' && raw.items ? raw.items : {}
  return { version: 1, updated_at: raw.updated_at || null, items }
}

function saveVideoOutlines(store) {
  const next = {
    version: 1,
    updated_at: new Date().toISOString(),
    items: store && store.items && typeof store.items === 'object' ? store.items : {},
  }
  writeJsonAtomic(VIDEO_OUTLINE_FILE, next)
  return next
}

function removeVideoOutline(videoId) {
  const id = String(videoId || '')
  if (!id) return false
  const store = readVideoOutlines()
  if (!Object.prototype.hasOwnProperty.call(store.items, id)) return false
  delete store.items[id]
  saveVideoOutlines(store)
  return true
}

function videoOutlineBvidFromUrl(rawUrl) {
  const match = String(rawUrl || '').match(/BV[0-9A-Za-z]{10}/)
  return match ? match[0] : ''
}

async function videoOutlineFetchJson(target, timeoutMs, cookie) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.max(1000, Number(timeoutMs) || 8000))
  try {
    const res = await fetch(target, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
        'referer': 'https://www.bilibili.com/',
        'accept': 'application/json, text/plain, */*',
        'accept-language': 'zh-CN,zh;q=0.9',
        ...(cookie ? { 'cookie': cookie } : {}),
      },
      signal: controller.signal,
    })
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status}`)
      error.status = res.status
      throw error
    }
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

// B 站公开接口偶尔会按 IP/频次触发 412 风控；与 AI 找课一致，拿到 buvid 指纹 cookie 后重试一次。
async function videoOutlineFetchBiliJson(target, timeoutMs, label, cookie) {
  const usedCookie = cookie || ''
  let json = null
  let failure = null
  try {
    json = await videoOutlineFetchJson(target, timeoutMs, usedCookie)
  } catch (error) {
    failure = error
  }
  const rateLimited = Boolean((failure && failure.status === 412) || (json && json.code === -412))
  if (rateLimited) {
    if (!usedCookie) {
      const fresh = await videoFindGetCookie(true)
      if (fresh) return await videoOutlineFetchBiliJson(target, timeoutMs, label, fresh)
    }
    throw new Error(failure && failure.status === 412
      ? `${label}失败：HTTP 412（B 站请求被限制，请稍后重试）`
      : `${label}失败：B 站请求被限制（-412），请稍后重试`)
  }
  if (failure) {
    const reason = failure.name === 'AbortError'
      ? '请求超时'
      : (failure.status ? `HTTP ${failure.status}` : (failure.message || String(failure)))
    throw new Error(`${label}失败：${reason}`)
  }
  return json
}

async function videoOutlineGenerateBilibili(record, options) {
  const deep = Boolean(options && options.deep)
  const bvid = videoOutlineBvidFromUrl(record && record.url)
  if (!bvid) throw new Error('不是有效的 B 站视频链接')
  const view = await videoOutlineFetchBiliJson(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, 8000, '读取 B 站公开课程目录')
  if (!view || view.code !== 0 || !view.data) {
    throw new Error(`读取 B 站公开课程目录失败：${(view && view.message) || '无返回数据'}`)
  }
  const pages = Array.isArray(view.data.pages) ? view.data.pages : []
  const subtitles = new Map()
  let checkedPages = 0
  const loadSubtitles = async () => {
    if (!pages.length) return
    // 默认保持轻量：仅分 P <= 3 时逐讲查公开字幕；显式 deep 时最多检查 24 讲（并发 6，单讲超时缩短）。
    if (!deep && pages.length > 3) return
    const targets = pages.slice(0, deep ? VIDEO_OUTLINE_SUBTITLE_DEEP_MAX_PAGES : 3)
    const timeoutMs = deep ? 3000 : 4500
    let cursor = 0
    const worker = async () => {
      while (cursor < targets.length) {
        const index = cursor
        cursor += 1
        const pg = targets[index]
        if (!pg || !pg.cid) continue
        const pageNumber = Number(pg.page) || index + 1
        checkedPages += 1
        try {
          const player = await videoOutlineFetchBiliJson(`https://api.bilibili.com/x/player/v2?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(pg.cid)}`, timeoutMs, '读取 B 站公开字幕目录')
          const subs = player && player.data && player.data.subtitle && Array.isArray(player.data.subtitle.subtitles)
            ? player.data.subtitle.subtitles
            : []
          const pick = subs.find((s) => /zh|中文/i.test(`${s && s.lan || ''} ${s && s.lan_doc || ''}`)) || subs[0]
          if (!pick || !pick.subtitle_url) continue
          let subUrl = String(pick.subtitle_url)
          if (subUrl.startsWith('//')) subUrl = `https:${subUrl}`
          const json = await videoOutlineFetchBiliJson(subUrl, 5000, '读取 B 站公开字幕内容')
          const body = Array.isArray(json && json.body) ? json.body : []
          const cues = body.map((item) => ({
            start: videoOutlineSeconds(item && item.from),
            end: videoOutlineSeconds(item && item.to),
            text: videoFindCleanText(item && item.content),
          })).filter((item) => item.text)
          if (cues.length) subtitles.set(pageNumber, cues)
        } catch { /* 单个分P无公开字幕或超时时跳过，继续检查其余分P */ }
      }
    }
    const workers = Math.max(1, Math.min(deep ? 6 : targets.length, targets.length))
    await Promise.all(Array.from({ length: workers }, () => worker()))
  }
  const [shots] = await Promise.all([videoOutlineFetchBilibiliShots(view.data, bvid), loadSubtitles()])
  const outline = videoOutlineFromBilibili(view.data, subtitles, record, shots, {
    deep,
    checked_pages: checkedPages,
    transcript_pages: subtitles.size,
  })
  outline.generated_at = new Date().toISOString()
  return outline
}

async function videoOutlineBuildForRecord(record, options) {
  if (record && record.source === 'url') {
    if (videoOutlineBvidFromUrl(record.url)) return videoOutlineGenerateBilibili(record, options)
    const noteChapters = videoOutlineFromNotes({
      ...record,
      notes: record.notes || '',
    }, Array.isArray(record.markers) ? record.markers : [])
    const duration = videoOutlineSeconds(record.duration)
    const outline = videoOutlineNormalize({
      video_id: record.id,
      title: record.title,
      mode: 'url',
      source_label: noteChapters.length ? '重点笔记提炼' : '待补充资料',
      video_updated_at: record.updated_at || '',
      has_transcript: false,
      page_count: noteChapters.length || 1,
      total_duration: duration,
      summary: noteChapters.length
        ? videoOutlineComposeOverview({
          intro: '由你写的重点笔记自动整理，没有改动笔记原文',
          chapters: noteChapters,
          terms: videoOutlineExtractTerms(record.notes || '', record.title, 10),
          total_duration: duration,
        })
        : '该在线链接不是 B 站课程，无法读取公开目录。',
      warning: noteChapters.length ? '' : '该在线链接无法读取公开目录；在重点笔记里写要点后重新生成，可自动整理章节课件。',
      terms: videoOutlineExtractTerms(record.notes || '', record.title, 10),
      chapters: noteChapters.length ? noteChapters : [{
        title: videoOutlineClean(record.title, 60) || '在线课程',
        topic: videoOutlineClean(record.title, 60) || '在线课程',
        source: 'empty',
        source_label: '待补充',
        points: [],
        keys: [],
        terms: videoOutlineTitleTerms(record.title),
        hint: '该链接不是 B 站课程，请在网页观看后把要点写进「重点笔记」，再重新生成。',
      }],
    })
    outline.generated_at = new Date().toISOString()
    return outline
  }
  const subtitleText = readVideoSubtitle(record)
  const outline = videoOutlineFromLocal(record, subtitleText)
  outline.generated_at = new Date().toISOString()
  return outline
}

function videoOutlineResolveLlmRuntime() {
  const ctx = videoOutlineHostContext
  if (!ctx) return null
  try {
    const runtime = typeof ctx.get === 'function' ? ctx.get('llm') : ctx.llm
    if (runtime && typeof runtime.stream === 'function') return runtime
  } catch { /* 宿主未提供 llm 服务 */ }
  return null
}

async function videoOutlineAiModelList(runtime, provider) {
  try {
    const proposed = runtime.listModels(provider)
    const models = await Promise.race([
      Promise.resolve(proposed),
      new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
    ])
    return Array.isArray(models) ? models : []
  } catch {
    return []
  }
}

/** 按常见宿主默认模型优先尝试；只使用已注册且有模型目录的 provider，不读取任何凭据。 */
async function videoOutlineResolveLlmCandidates(runtime) {
  let providers = []
  try { providers = runtime.listProviders() || [] } catch { providers = [] }
  const ids = providers.map((item) => String(item && item.id || '')).filter(Boolean)
  const preferred = ['workbuddy-global', 'deepseek-official', 'deepseek', 'qwen-token-plan', 'openai', 'anthropic', 'google']
  const ordered = []
  for (const id of preferred) if (ids.includes(id)) ordered.push(id)
  for (const id of ids) if (!ordered.includes(id)) ordered.push(id)
  const candidates = []
  for (const provider of ordered.slice(0, 4)) {
    const models = await videoOutlineAiModelList(runtime, provider)
    const first = models.find((item) => item && item.id)
    if (first) candidates.push({ provider, model: String(first.id) })
    if (candidates.length >= 3) break
  }
  return candidates
}

function videoOutlineAiSource(chapter) {
  const sections = []
  const note = chapter && chapter.complete_notes
  if (note && Array.isArray(note.sections)) {
    for (const section of note.sections) {
      const paragraphs = (Array.isArray(section && section.paragraphs) ? section.paragraphs : [])
        .map((item) => videoOutlineClean(item, 4000)).filter(Boolean)
      if (paragraphs.length) sections.push(`【${section.label || '完整笔记'}】${paragraphs.join(' ')}`)
    }
  }
  if (!sections.length) {
    const details = Array.isArray(chapter && chapter.details) ? chapter.details : []
    for (const item of details) {
      const text = videoOutlineClean(item && item.text, 3000)
      if (text) sections.push(`【${item.label || '内容'}】${text}`)
    }
  }
  if (!sections.length) {
    const summary = videoOutlineClean(chapter && chapter.summary, 4000).replace(/^本讲核心知识点[：:]/, '')
    if (summary) sections.push(`【章节摘要】${summary}`)
  }
  return sections.join('\n').slice(0, VIDEO_OUTLINE_AI_SOURCE_CHARS)
}

function videoOutlineAiPrompt(record, chapter, source) {
  const course = videoOutlineClean(record && record.title, 100) || '未命名网课'
  const title = videoOutlineClean(chapter && chapter.title, 80) || '本节'
  const topic = videoOutlineClean(chapter && chapter.topic, 60)
  return [
    `课程：《${course}》`,
    `章节：${title}${topic && topic !== title ? `（主题：${topic}）` : ''}`,
    '',
    '以下是本节课已经读取到的字幕 / 笔记资料：',
    source,
    '',
    '请把资料整理成「可直接用于复习」的详细知识点总结，严格只依据上面的资料：',
    '1. overview：120–260 字的整体讲解，串联本节逻辑，不要只列标题。',
    '2. concepts：4–6 条重要概念；每条 name 写概念名，explanation 写定义、关键特征、易混点（2–4 句）。',
    '3. formulas：资料中出现或明确推导出的重要公式（最多 5 条）；latex 用标准 LaTeX（不含 $ 包裹），meaning 说明各符号含义，condition 写适用条件。资料没有公式就返回空数组，禁止硬编。',
    '4. steps：资料中讲到的解题/分析/计算步骤（最多 6 步）；title 写步骤名，detail 写具体做法和判断依据。资料没有步骤就返回空数组，禁止编造。',
    '5. pitfalls：资料强调的易错点（最多 4 条，可为空数组）。',
    '禁止输出资料中没有的结论。只输出一个合法 JSON 对象，不要 Markdown 代码块、不要额外说明。',
    'JSON 结构：{"overview":"...","concepts":[{"name":"...","explanation":"..."}],"formulas":[{"latex":"...","meaning":"...","condition":"..."}],"steps":[{"title":"...","detail":"..."}],"pitfalls":["..."]}',
  ].join('\n')
}

function videoOutlineParseAiJson(text) {
  let raw = String(text || '').trim()
  if (!raw) throw new Error('AI 没有返回内容')
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI 返回的不是 JSON')
  try {
    return JSON.parse(raw.slice(start, end + 1))
  } catch {
    throw new Error('AI 返回的 JSON 无法解析')
  }
}

function videoOutlineAiFailureText(failure) {
  if (!failure) return '模型调用失败'
  if (typeof failure === 'string') return failure.slice(0, 200)
  const code = failure.code ? String(failure.code) : ''
  const message = failure.message ? String(failure.message) : ''
  return (message || code || JSON.stringify(failure)).slice(0, 200)
}

async function videoOutlineAskLlmForChapter(runtime, target, record, chapter, timeoutMs) {
  const source = videoOutlineAiSource(chapter)
  if (source.length < 20) throw new Error('本章资料不足，无法进行 AI 总结')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.max(3000, timeoutMs))
  let text = ''
  let finishFailure = null
  try {
    for await (const chunk of runtime.stream({
      provider: target.provider,
      model: target.model,
      system: '你是一名严谨的学科老师，擅长把课程内容总结成便于复习的概念、公式与解题步骤。你只能依据用户提供的课程资料作答，不补写资料中没有的结论；所有输出必须是合法 JSON。',
      messages: [{ role: 'user', content: [{ type: 'text', text: videoOutlineAiPrompt(record, chapter, source) }] }],
      temperature: 0.2,
      maxTokens: 2200,
      signal: controller.signal,
    })) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason || chunk.finish || null
        const kind = reason && (reason.kind || reason.type)
        if (kind === 'error' || kind === 'aborted') finishFailure = reason.failure || reason
      }
    }
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`AI 总结超时（${Math.round(timeoutMs / 1000)} 秒）`)
    throw error
  } finally {
    clearTimeout(timer)
  }
  if (finishFailure) throw new Error(`模型调用失败：${videoOutlineAiFailureText(finishFailure)}`)
  const parsed = videoOutlineParseAiJson(text)
  const normalized = videoOutlineNormalizeAiKnowledge({
    status: 'ok',
    model: `${target.provider}/${target.model}`,
    generated_at: new Date().toISOString(),
    overview: parsed.overview,
    concepts: parsed.concepts,
    formulas: parsed.formulas,
    steps: parsed.steps,
    pitfalls: parsed.pitfalls,
  })
  if (normalized.status !== 'ok') throw new Error(normalized.error || 'AI 没有提炼出有效知识点')
  return normalized
}

/**
 * 为有真实内容依据的章节补上 AI 知识点总结（概念 / 公式 / 步骤）。
 * 只改 outline 的 ai_knowledge 与 ai_summary；模型不可用、超时或输出不合法时写入状态并保留本地提炼结果。
 */
async function videoOutlineEnrichWithAI(outline, record, options) {
  if (!outline || typeof outline !== 'object' || !Array.isArray(outline.chapters)) return outline
  const opts = options && typeof options === 'object' ? options : {}
  const targets = outline.chapters.filter((chapter) => chapter && chapter.summary_kind === 'content')
  if (!targets.length) {
    outline.ai_summary = videoOutlineNormalizeAiSummary(null, outline.chapters)
    return outline
  }
  const runtime = videoOutlineResolveLlmRuntime()
  if (!runtime) {
    let keptPrevious = false
    for (const chapter of targets) {
      // 模型服务暂时不可用时，已有成功 AI 结果的章节保留旧结果，不能被 unavailable 覆盖。
      if (chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok') { keptPrevious = true; continue }
      chapter.ai_knowledge = videoOutlineNormalizeAiKnowledge({
        status: 'unavailable',
        error: '当前宿主未提供可用的 AI 模型服务',
      })
    }
    if (keptPrevious) outline.ai_refresh_error = '当前宿主未提供可用的 AI 模型服务'
    outline.ai_summary = videoOutlineNormalizeAiSummary(null, outline.chapters)
    return outline
  }
  let candidates = []
  try { candidates = await videoOutlineResolveLlmCandidates(runtime) } catch { candidates = [] }
  if (!candidates.length) {
    let keptPrevious = false
    for (const chapter of targets) {
      if (chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok') { keptPrevious = true; continue }
      chapter.ai_knowledge = videoOutlineNormalizeAiKnowledge({
        status: 'unavailable',
        error: '没有找到已配置的 AI 模型，请检查 DSH 模型设置',
      })
    }
    if (keptPrevious) outline.ai_refresh_error = '没有找到已配置的 AI 模型，请检查 DSH 模型设置'
    outline.ai_summary = videoOutlineNormalizeAiSummary(null, outline.chapters)
    return outline
  }
  const deadline = Date.now() + Math.max(10000, Number(opts.budgetMs) || VIDEO_OUTLINE_AI_BUDGET_MS)
  const state = { locked: null, refreshFailure: '' }
  const queue = targets.slice()
  const worker = async () => {
    while (queue.length) {
      const chapter = queue.shift()
      if (!chapter) continue
      // 重跑全课时全部重新总结；自动补齐时已有 ok 的章节保留原结果。
      if (!opts.force && chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok') continue
      const remaining = deadline - Date.now()
      if (remaining < 3000) {
        if (chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok') {
          state.refreshFailure = 'AI 总结总时长已到上限，请点「AI 重新总结」重试未完成章节'
          continue
        }
        chapter.ai_knowledge = videoOutlineNormalizeAiKnowledge({
          status: 'error',
          error: 'AI 总结总时长已到上限，请点「AI 重新总结」重试未完成章节',
        })
        continue
      }
      const attempts = state.locked
        ? [state.locked, ...candidates.filter((item) => item.provider !== state.locked.provider || item.model !== state.locked.model)]
        : candidates.slice()
      const previousOk = chapter.ai_knowledge && chapter.ai_knowledge.status === 'ok' ? chapter.ai_knowledge : null
      let lastError = null
      let done = false
      for (const target of attempts) {
        try {
          const knowledge = await videoOutlineAskLlmForChapter(runtime, target, record, chapter, Math.min(VIDEO_OUTLINE_AI_TIMEOUT_MS, remaining))
          chapter.ai_knowledge = knowledge
          state.locked = target
          done = true
          break
        } catch (error) {
          lastError = error
          if (state.locked && target === state.locked) state.locked = null
        }
      }
      if (!done) {
        const reason = lastError && lastError.message ? lastError.message : 'AI 总结失败'
        if (previousOk) {
          // 重新总结失败时保留上一次成功的 AI 结果，不用错误状态覆盖可用内容。
          chapter.ai_knowledge = previousOk
          state.refreshFailure = reason
        } else {
          chapter.ai_knowledge = videoOutlineNormalizeAiKnowledge({
            status: 'error',
            error: reason,
          })
        }
      }
    }
  }
  const workers = Math.max(1, Math.min(VIDEO_OUTLINE_AI_CONCURRENCY, targets.length))
  await Promise.all(Array.from({ length: workers }, () => worker()))
  if (state.refreshFailure) outline.ai_refresh_error = state.refreshFailure
  outline.ai_summary = videoOutlineNormalizeAiSummary(null, outline.chapters)
  return outline
}

function studyAiClean(value, max) {
  return String(value == null ? '' : value).replace(/\u0000/g, '').trim().slice(0, Math.max(1, Number(max) || 1000))
}

function studyAiParseJsonLoose(text) {
  let raw = String(text || '').trim()
  if (!raw) throw new Error('AI 没有返回内容')
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const startObj = raw.indexOf('{')
  const endObj = raw.lastIndexOf('}')
  const startArr = raw.indexOf('[')
  const endArr = raw.lastIndexOf(']')
  let slice = ''
  if (startArr >= 0 && endArr > startArr && (startObj < 0 || startArr < startObj)) slice = raw.slice(startArr, endArr + 1)
  else if (startObj >= 0 && endObj > startObj) slice = raw.slice(startObj, endObj + 1)
  if (!slice) throw new Error('AI 返回的不是 JSON')
  try { return JSON.parse(slice) } catch { throw new Error('AI 返回的 JSON 无法解析') }
}

async function studyAiLlmText(runtime, target, system, prompt, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const controller = new AbortController()
  const timeoutMs = Math.max(4000, Number(opts.timeoutMs) || STUDY_AI_TIMEOUT_MS)
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let text = ''
  let finishFailure = null
  try {
    for await (const chunk of runtime.stream({
      provider: target.provider,
      model: target.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      temperature: Number.isFinite(Number(opts.temperature)) ? Number(opts.temperature) : 0.2,
      maxTokens: Math.max(300, Math.min(2600, Number(opts.maxTokens) || 1400)),
      signal: controller.signal,
    })) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason || chunk.finish || null
        const kind = reason && (reason.kind || reason.type)
        if (kind === 'error' || kind === 'aborted') finishFailure = reason.failure || reason
      }
    }
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`AI 响应超时（${Math.round(timeoutMs / 1000)} 秒）`)
    throw error
  } finally {
    clearTimeout(timer)
  }
  if (finishFailure) throw new Error(`模型调用失败：${videoOutlineAiFailureText(finishFailure)}`)
  const cleaned = String(text || '').trim()
  if (!cleaned) throw new Error('AI 没有返回内容')
  return cleaned
}

async function studyAiRunTask(runtime, candidates, task, payload) {
  const system = '你是一名严谨、诚实的中国大学课程助教。只能依据用户给出的题目、答案、评分点或文本工作；不确定时必须明确说明，禁止编造题目、答案、定理或数据。输出必须是合法 JSON（除非任务明确要求纯文本）。'
  if (task === 'translate') {
    const text = studyAiClean(payload.text, 2400)
    if (!text) throw new Error('没有可翻译的字幕文本')
    const dir = payload.target === 'en' ? '英文' : '中文'
    const prompt = `把下面的字幕句子翻译成${dir}，保持公式符号原样，只返回译文本身，不要解释、不要加引号。\n\n${text}`
    const out = await studyAiLlmText(runtime, candidates[0], '你是一名准确、简洁的学术翻译，只返回译文，不添加原文没有的信息。', prompt, { temperature: 0.1, maxTokens: 500 })
    return { translation: out.replace(/^["“]|["”]$/g, '').trim().slice(0, 2400) }
  }
  if (task === 'grade') {
    const subject = studyAiClean(payload.subject, 80) || '未指定科目'
    const question = studyAiClean(payload.question, 5000)
    const answer = studyAiClean(payload.answer, 6000)
    const reference = studyAiClean(payload.reference, 5000)
    const rubric = studyAiClean(payload.rubric, 3000)
    if (!question || !answer) throw new Error('请填写题目和作答内容（手写需先填写识别文本）')
    const prompt = [
      `科目：${subject}`,
      `题目：${question}`,
      reference ? `参考答案/评分标准：\n${reference}` : '',
      rubric ? `采分点（每行一条）：\n${rubric}` : '',
      `学生作答文本（来自手写识别或直接输入）：\n${answer}`,
      '',
      '请按步骤批改，严格只依据上述作答文本与评分标准：',
      '返回 JSON：{"score":0-100 的整数,"hit_points":["已答对要点"],"missed_points":["遗漏或错误要点"],"errors":["具体错因，最多4条"],"suggestion":"下一步改进建议，80字内","corrected_answer":"简要规范解答，没有参考答案时给出基于题目的推导" }',
      '如果参考答案与采分点都为空，请先明确按题目本身判断，并把不确定之处写在 errors 中；不要编造分数依据。',
    ].filter(Boolean).join('\n')
    const raw = await studyAiLlmText(runtime, candidates[0], system, prompt, { temperature: 0.15, maxTokens: 1800 })
    const parsed = studyAiParseJsonLoose(raw)
    const rawScore = parsed && parsed.score
    const num = rawScore === null || rawScore === undefined || rawScore === '' ? NaN : Number(rawScore)
    return {
      score: Number.isFinite(num) ? Math.max(0, Math.min(100, Math.round(num))) : null,
      hit_points: (Array.isArray(parsed && parsed.hit_points) ? parsed.hit_points : []).map((x) => studyAiClean(x, 300)).filter(Boolean).slice(0, 10),
      missed_points: (Array.isArray(parsed && parsed.missed_points) ? parsed.missed_points : []).map((x) => studyAiClean(x, 300)).filter(Boolean).slice(0, 10),
      errors: (Array.isArray(parsed && parsed.errors) ? parsed.errors : []).map((x) => studyAiClean(x, 300)).filter(Boolean).slice(0, 6),
      suggestion: studyAiClean(parsed && parsed.suggestion, 600),
      corrected_answer: studyAiClean(parsed && parsed.corrected_answer, 2000),
    }
  }
  if (task === 'variant') {
    const source = studyAiClean(payload.question, 5000)
    const subject = studyAiClean(payload.subject, 80)
    const count = Math.max(1, Math.min(5, Number(payload.count) || 3))
    if (source.length < 8) throw new Error('请先粘贴原题或选择一道题')
    const prompt = [
      `科目：${subject || '未指定'}`,
      `原题：\n${source}`,
      '',
      `请生成 ${count} 道考查同一知识点、但改变数值/情境/设问角度的变式题（选择题或简答题均可）。`,
      '必须给出每题明确答案和简要解析；不要照抄原题，不要出缺少条件或无解的题。',
      '只返回 JSON：{"items":[{"question":"题干","options":["A. ...","B. ..."],"answer":"明确答案","explanation":"简要解析","difficulty":"基础|中等|提升"}]}',
      '简答题 options 返回空数组。',
    ].join('\n')
    const raw = await studyAiLlmText(runtime, candidates[0], system, prompt, { temperature: 0.35, maxTokens: 2400 })
    const parsed = studyAiParseJsonLoose(raw)
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed && parsed.items) ? parsed.items : [])
    const items = list.map((item) => ({
      question: studyAiClean(item && item.question, 1200),
      options: (Array.isArray(item && item.options) ? item.options : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 6),
      answer: studyAiClean(item && item.answer, 1000),
      explanation: studyAiClean(item && item.explanation, 1200),
      difficulty: studyAiClean(item && item.difficulty, 20) || '中等',
    })).filter((item) => item.question && item.answer).slice(0, count)
    if (!items.length) throw new Error('AI 没有生成有效变式题')
    return { items }
  }
  if (task === 'coach') {
    const kind = studyAiClean(payload.kind, 30) || 'weekly'
    const context = studyAiClean(payload.context, 6000)
    if (!context) throw new Error('没有可供点评的学习记录')
    const kindPrompt = kind === 'recitation'
      ? '请评估这次复述：只根据给出的复述文本与知识点，指出覆盖点、遗漏点和一条改进建议。'
      : (kind === 'prep' ? '请给这份备课方案打分：从目标清晰度、步骤完整性、例题与检测证据、资料真实性四方面点评。' : '请根据本周真实学习记录生成周报点评：不夸大、不编造，无数据处明确说样本不足。')
    const prompt = [
      kindPrompt,
      '只返回 JSON：{"summary":"100字内总评","score":0-100或null,"strengths":["最多3条"],"improvements":["最多3条"],"next_steps":["最多3条"]}',
      '',
      '真实记录：',
      context,
    ].join('\n')
    const raw = await studyAiLlmText(runtime, candidates[0], system, prompt, { temperature: 0.2, maxTokens: 1200 })
    const parsed = studyAiParseJsonLoose(raw)
    const rawScore = parsed && parsed.score
    const score = rawScore === null || rawScore === undefined || rawScore === '' ? NaN : Number(rawScore)
    return {
      summary: studyAiClean(parsed && parsed.summary, 800),
      score: Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : null,
      strengths: (Array.isArray(parsed && parsed.strengths) ? parsed.strengths : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 5),
      improvements: (Array.isArray(parsed && parsed.improvements) ? parsed.improvements : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 5),
      next_steps: (Array.isArray(parsed && parsed.next_steps) ? parsed.next_steps : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 5),
    }
  }
  throw new Error('不支持的 AI 任务')
}

async function handleStudyAiRequest(request) {
  const method = String(request && request.method || 'POST').toUpperCase()
  if (method !== 'POST') return jsonResponse({ ok: false, error: '只支持 POST' }, 405)
  let body
  try {
    const rawBody = typeof request.text === 'function' ? await request.text() : JSON.stringify(await request.json())
    if (String(rawBody || '').length > STUDY_AI_MAX_BODY) return jsonResponse({ ok: false, error: '输入过长，请精简后再试' }, 413)
    body = JSON.parse(rawBody || '{}')
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const task = studyAiClean(body && body.task, 30)
  if (!['grade', 'variant', 'translate', 'coach'].includes(task)) return jsonResponse({ ok: false, error: '不支持的 AI 任务' }, 400)
  const payload = body && body.payload && typeof body.payload === 'object' ? body.payload : {}
  const runtime = videoOutlineResolveLlmRuntime()
  if (!runtime) return jsonResponse({ ok: false, unavailable: true, error: '当前宿主未提供可用的 AI 模型服务；可使用本地模式或检查 DSH 模型设置' }, 503)
  let candidates = []
  try { candidates = await videoOutlineResolveLlmCandidates(runtime) } catch { candidates = [] }
  if (!candidates.length) return jsonResponse({ ok: false, unavailable: true, error: '未找到已配置的 AI 模型；请检查 DSH 模型设置或使用本地模式' }, 503)
  let lastError = null
  for (const target of candidates) {
    try {
      const data = await studyAiRunTask(runtime, [target], task, payload)
      return jsonResponse({ ok: true, task, data, model: `${target.provider}/${target.model}` })
    } catch (error) {
      lastError = error
    }
  }
  const message = lastError && lastError.message ? lastError.message : 'AI 调用失败'
  const unavailable = /未找到|未提供|模型设置|超时/.test(message)
  return jsonResponse({ ok: false, unavailable, error: message.slice(0, 300) }, unavailable ? 503 : 502)
}

/* ── 白板导师（Grind 思路落地）：摸底 → 排课 → 听课 → 动手 → 讲一遍 → 回头补 ── */
const BOARD_TUTOR_ACTIONS = ['diagnose', 'plan', 'teach', 'ask', 'feynman', 'review']
const BOARD_TUTOR_CURVE_KINDS = new Set(['quadratic', 'first-step', 'second-step', 'exp-decay', 'sine'])
const BOARD_TUTOR_SIM_KINDS = new Set(['gd', 'first', 'second', 'pid'])
const BOARD_TUTOR_LESSON_KINDS = new Set(['idea', 'solve', 'make', 'past', 'keep'])
const BOARD_TUTOR_STYLES = {
  simple: '简单上手（先摆出一件想办的事，先用白话和具体数字试，用过了再讲专业名字叫什么）',
  direct: '直接上手（从第一句起可用专业词，但仍先交代为什么需要它、旧办法差在哪，新词出现立刻用一次）',
  book: '按书上的来（先交代定义要解决什么问题与适用条件，再用正式记号一行行推导，配例题与边界）',
}
const BOARD_TUTOR_MODES = {
  listen: '听老师讲（谁先开口：老师先引出问题讲透核心，在刚用完的台阶上安排 1～2 个随堂小检查/check 题练手；答案明摆着的反问不停下来等）',
  try: '先自己试（谁先开口：学生先试——容易想错的步骤先用 predict 画曲线或 check 题给出条件让学生先做，再接着学生做法往下讲并点评常见卡法，讲问练都有）',
  teach: '讲一遍（谁先开口：分段让学生先讲/先写思路再对照——每讲完一小段核心，feynmanPrompt 或开放 check 设计成让学生合上书用自己的话讲一遍的任务，最后有完整练手题）',
}

function boardTutorNum(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function boardTutorInt(value, min, max, fallback) {
  return Math.round(boardTutorNum(value, min, max, fallback))
}

function boardTutorCleanLatex(value) {
  let s = studyAiClean(value, 420)
  s = s.replace(/^\$\$?|\$\$?$/g, '').replace(/^\\\(|\\\)$/g, '').replace(/^\\\[|\\\]$/g, '').trim()
  return s
}

function boardTutorLetter(value, optionsLen) {
  const s = String(value == null ? '' : value).trim().toUpperCase()
  const letters = 'ABCDEFGH'.slice(0, Math.max(0, optionsLen || 0)).split('')
  if (letters.includes(s)) return s
  if (/^\d+$/.test(s)) {
    const idx = Number(s)
    if (idx >= 0 && idx < optionsLen && idx < letters.length) return letters[idx]
    if (idx >= 1 && idx <= optionsLen && letters[idx - 1]) return letters[idx - 1]
  }
  return ''
}

function boardTutorNormalizeCurve(kindRaw, paramsRaw) {
  const kind = String(kindRaw || '').trim()
  if (!BOARD_TUTOR_CURVE_KINDS.has(kind)) return null
  const p = paramsRaw && typeof paramsRaw === 'object' ? paramsRaw : {}
  let params
  if (kind === 'quadratic') {
    let a = boardTutorNum(p.a, -10, 10, 0.5)
    if (Math.abs(a) < 0.05) a = 0.5
    params = { a: Number(a.toFixed(4)), h: Number(boardTutorNum(p.h, -20, 20, 2).toFixed(4)), k: Number(boardTutorNum(p.k, -50, 50, 1).toFixed(4)) }
  } else if (kind === 'first-step') {
    let K = boardTutorNum(p.K, -20, 20, 1)
    if (Math.abs(K) < 0.05) K = 1
    params = { K: Number(K.toFixed(4)), T: Number(boardTutorNum(p.T, 0.1, 20, 1).toFixed(4)) }
  } else if (kind === 'second-step') {
    params = { zeta: Number(boardTutorNum(p.zeta, 0.05, 3, 0.3).toFixed(4)), wn: Number(boardTutorNum(p.wn, 0.2, 10, 2).toFixed(4)) }
  } else if (kind === 'exp-decay') {
    params = { A: Number(boardTutorNum(p.A, -50, 50, 1).toFixed(4)), k: Number(boardTutorNum(p.k, 0.02, 5, 1).toFixed(4)), c: Number(boardTutorNum(p.c, -50, 50, 0).toFixed(4)) }
  } else {
    params = { A: Number(boardTutorNum(p.A, 0.1, 50, 1).toFixed(4)), w: Number(boardTutorNum(p.w, 0.05, 10, 1).toFixed(4)), phi: Number(boardTutorNum(p.phi, -6.28, 6.28, 0).toFixed(4)) }
  }
  if (p.xMin !== undefined && p.xMin !== null && p.xMin !== '') {
    const xMin = boardTutorNum(p.xMin, -60, 60, null)
    if (xMin !== null) params.xMin = Number(xMin.toFixed(4))
  }
  if (p.xMax !== undefined && p.xMax !== null && p.xMax !== '') {
    const xMax = boardTutorNum(p.xMax, -60, 80, null)
    if (xMax !== null) params.xMax = Number(xMax.toFixed(4))
  }
  if (params.xMin !== undefined && params.xMax !== undefined && params.xMax - params.xMin < 0.5) {
    params.xMax = Number((params.xMin + 4).toFixed(4))
  }
  return { curveKind: kind, params }
}

function boardTutorNormalizeSim(kindRaw, paramsRaw) {
  const simKind = String(kindRaw || '').trim()
  if (!BOARD_TUTOR_SIM_KINDS.has(simKind)) return null
  const p = paramsRaw && typeof paramsRaw === 'object' ? paramsRaw : {}
  let params
  if (simKind === 'gd') {
    params = {
      w0: Number(boardTutorNum(p.w0, -8, 8, 0).toFixed(4)),
      lr: Number(boardTutorNum(p.lr, 0.01, 4, 0.5).toFixed(4)),
      steps: boardTutorInt(p.steps, 3, 30, 12),
    }
  } else if (simKind === 'first') {
    params = { T: Number(boardTutorNum(p.T, 0.2, 10, 1).toFixed(4)) }
  } else if (simKind === 'second') {
    params = { zeta: Number(boardTutorNum(p.zeta, 0.05, 2.5, 0.3).toFixed(4)), wn: Number(boardTutorNum(p.wn, 0.3, 8, 2).toFixed(4)) }
  } else {
    params = {
      Kp: Number(boardTutorNum(p.Kp, 0.05, 10, 1.6).toFixed(4)),
      Ki: Number(boardTutorNum(p.Ki, 0.01, 8, 0.6).toFixed(4)),
      Kd: Number(boardTutorNum(p.Kd, 0, 5, 0.25).toFixed(4)),
    }
  }
  return { simKind, params }
}

function boardTutorNormalizeRecallDiagnosis(parsed) {
  const src = parsed && typeof parsed === 'object' ? parsed : {};
  const list = Array.isArray(src.recallItems) ? src.recallItems : (Array.isArray(src.items) ? src.items : (Array.isArray(src.questions) ? src.questions : []));
  const recallItems = [];
  for (const item of list) {
    if (recallItems.length >= 8) break;
    if (!item || typeof item !== 'object') continue;
    const concept = studyAiClean(item.concept || item.title, 60);
    const question = studyAiClean(item.question || item.prompt || item.firstStepQuestion, 260);
    if (!concept || !question) continue;
    recallItems.push({
      id: 'r' + (recallItems.length + 1),
      concept,
      question,
      firstStepRef: studyAiClean(item.firstStepRef || item.firstStep || item.reference, 260),
    });
  }
  if (recallItems.length < 3) throw new Error('AI 返回的有效「第一步」摸底知识块不足 3 个');
  return { mode: 'recall', summary: studyAiClean(src.summary, 400), recallItems, questions: [] };
}

function boardTutorNormalizeDiagnosis(parsed, diagPath) {
  if (diagPath === 'recall') return boardTutorNormalizeRecallDiagnosis(parsed);
  const list = Array.isArray(parsed && parsed.questions) ? parsed.questions : []
  const questions = []
  for (const item of list) {
    if (questions.length >= 8) break
    if (!item || typeof item !== 'object') continue
    const question = studyAiClean(item.question, 400)
    const options = (Array.isArray(item.options) ? item.options : []).map((x) => studyAiClean(x, 200)).filter(Boolean).slice(0, 4)
    const answer = boardTutorLetter(item.answer, options.length)
    if (!question || options.length !== 4 || !answer) continue
    questions.push({
      id: `q${questions.length + 1}`,
      question,
      options,
      answer,
      concept: studyAiClean(item.concept, 60) || `前置概念 ${questions.length + 1}`,
      explanation: studyAiClean(item.explanation, 500),
    })
  }
  if (questions.length < 3) throw new Error('AI 返回的有效摸底选择题不足 3 道')
  return { summary: studyAiClean(parsed && parsed.summary, 400), questions }
}

function boardTutorNormalizePlanItem(item, defaultDay) {
  if (!item || typeof item !== 'object') return null
  const title = studyAiClean(item.title, 120)
  if (!title) return null
  const kind = BOARD_TUTOR_LESSON_KINDS.has(item.kind) ? item.kind : 'idea'
  const goal = studyAiClean(item.goal, 240) || title
  const points = (Array.isArray(item.points) ? item.points : []).map((x) => studyAiClean(x, 120)).filter(Boolean).slice(0, 6)
  const tmRaw = Number(item.tierMinutes)
  const tierMinutes = (item.tierMinutes !== null && item.tierMinutes !== undefined && item.tierMinutes !== '' && Number.isFinite(tmRaw))
    ? Math.min(90, Math.max(1, Math.round(tmRaw))) : null
  return {
    unit: studyAiClean(item.unit, 80) || '基础单元',
    title,
    question: studyAiClean(item.question, 200) || studyAiClean(item.goal, 160) || title,
    kind,
    minutes: boardTutorInt(item.minutes, 5, 60, 15),
    day: boardTutorInt(item.day, 1, 365, defaultDay),
    goal,
    points,
    firstStep: studyAiClean(item.firstStep, 120) || '',
    recallTier: ['remember', 'fuzzy', 'forgot'].includes(item.recallTier) ? item.recallTier : '',
    tierMinutes,
    estPoints: boardTutorInt(item.estPoints, 0, 200, 0),
    pointsBasis: item.pointsBasis === 'paper' ? 'paper' : 'estimated',
  }
}

function boardTutorNormalizePlan(parsed, topic) {
  const list = Array.isArray(parsed && parsed.lessons) ? parsed.lessons : []
  const lessons = []
  for (const item of list) {
    if (lessons.length >= 60) break
    const norm = boardTutorNormalizePlanItem(item, Math.floor(lessons.length / 3) + 1)
    if (!norm) continue
    lessons.push(Object.assign({ id: `l${lessons.length + 1}` }, norm))
  }
  if (lessons.length < 3) throw new Error('AI 返回的有效课程节数不足 3 节')
  const dList = Array.isArray(parsed && parsed.deferred) ? parsed.deferred : []
  const deferred = []
  for (const item of dList) {
    if (deferred.length >= 12) break
    const norm = boardTutorNormalizePlanItem(item, null)
    if (!norm) continue
    deferred.push(Object.assign({ id: `d${deferred.length + 1}` }, norm, { day: item && Number.isFinite(Number(item.day)) && Number(item.day) > 0 ? norm.day : null }))
  }
  return {
    title: studyAiClean(parsed && parsed.title, 120) || `${studyAiClean(topic, 80)} · 白板专题课`,
    summary: studyAiClean(parsed && parsed.summary, 500),
    lessons,
    deferred,
  }
}

function boardTutorNormalizeBlock(raw) {
  if (!raw || typeof raw !== 'object') return null
  const type = String(raw.type || '').trim()
  if (type === 'text') {
    const text = studyAiClean(raw.text, 1000)
    return text ? { type: 'text', text } : null
  }
  if (type === 'formula') {
    const latex = boardTutorCleanLatex(raw.latex)
    if (!latex) return null
    return {
      type: 'formula',
      latex,
      note: studyAiClean(raw.note, 240),
      label: studyAiClean(raw.label, 80),
      crossed: raw.crossed === true,
    }
  }
  if (type === 'curve') {
    const c = boardTutorNormalizeCurve(raw.curveKind, raw.params)
    if (!c) return null
    const markerRaw = raw.markerX
    const markerX = markerRaw === null || markerRaw === undefined || markerRaw === '' ? null : boardTutorNum(markerRaw, -60, 60, null)
    return {
      type: 'curve', curveKind: c.curveKind, params: c.params,
      caption: studyAiClean(raw.caption, 260),
      xLabel: studyAiClean(raw.xLabel, 40) || 'x',
      yLabel: studyAiClean(raw.yLabel, 40) || 'y',
      markerX: markerX === null ? null : Number(markerX.toFixed(4)),
    }
  }
  if (type === 'predict') {
    const c = boardTutorNormalizeCurve(raw.curveKind, raw.params)
    const question = studyAiClean(raw.question, 360)
    if (!c || !question) return null
    return {
      type: 'predict', curveKind: c.curveKind, params: c.params, question,
      xLabel: studyAiClean(raw.xLabel, 40) || 'x',
      yLabel: studyAiClean(raw.yLabel, 40) || 'y',
      answerNote: studyAiClean(raw.answerNote, 600),
    }
  }
  if (type === 'sim') {
    const s = boardTutorNormalizeSim(raw.simKind, raw.params)
    if (!s) return null
    return { type: 'sim', simKind: s.simKind, params: s.params, prompt: studyAiClean(raw.prompt, 260), caption: studyAiClean(raw.caption, 160) }
  }
  if (type === 'check') {
    const question = studyAiClean(raw.question, 500)
    if (!question) return null
    const options = (Array.isArray(raw.options) ? raw.options : []).map((x) => studyAiClean(x, 260)).filter(Boolean).slice(0, 4)
    const letter = boardTutorLetter(raw.answer, options.length)
    const explanation = studyAiClean(raw.explanation, 700)
    if (options.length === 4 && letter) return { type: 'check', question, options, answer: letter, explanation }
    const openAnswer = studyAiClean(raw.answer, 500) || explanation
    if (!openAnswer) return null
    return { type: 'check', question, options: [], answer: openAnswer, explanation }
  }
  if (type === 'note') {
    const toneRaw = String(raw.tone || 'careful')
    const tone = ['careful', 'key', 'term'].includes(toneRaw) ? toneRaw : 'careful'
    const title = studyAiClean(raw.title, 140)
    const text = studyAiClean(raw.text, 900)
    if (!title && !text) return null
    return { type: 'note', tone, title, text }
  }
  return null
}

function boardTutorNormalizeLessonBoard(parsed, lesson) {
  const src = Array.isArray(parsed && parsed.blocks) ? parsed.blocks : []
  const blocks = []
  for (const item of src) {
    if (blocks.length >= 48) break
    const b = boardTutorNormalizeBlock(item)
    if (b) blocks.push(b)
  }
  if (blocks.length < 4) throw new Error('AI 返回的有效板书不足 4 行')
  if (!blocks.some((b) => b.type === 'formula' || b.type === 'curve' || b.type === 'sim')) {
    throw new Error('AI 板书缺少公式推导或图形，不像理科板书')
  }
  const notesRaw = parsed && parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {}
  const words = (Array.isArray(notesRaw.words) ? notesRaw.words : []).map((w) => ({
    word: studyAiClean(w && w.word, 80),
    en: studyAiClean(w && w.en, 80),
    def: studyAiClean(w && w.def, 240),
    tex: boardTutorCleanLatex(w && w.tex),
  })).filter((w) => w.word && w.def).slice(0, 10)
  const learned = (Array.isArray(notesRaw.learned) ? notesRaw.learned : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 8)
  const careful = (Array.isArray(notesRaw.careful) ? notesRaw.careful : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 5)
  return {
    title: studyAiClean(parsed && parsed.title, 120) || studyAiClean(lesson && lesson.title, 120) || '本节板书',
    kind: BOARD_TUTOR_LESSON_KINDS.has(parsed && parsed.kind) ? parsed.kind : (BOARD_TUTOR_LESSON_KINDS.has(lesson && lesson.kind) ? lesson.kind : 'idea'),
    intro: studyAiClean(parsed && parsed.intro, 500),
    blocks,
    feynmanPrompt: studyAiClean(parsed && parsed.feynmanPrompt, 420) || `请看着本节的图和数，用自己的话讲清楚：${studyAiClean(lesson && lesson.goal, 160) || studyAiClean(lesson && lesson.title, 120)}`,
    notes: { words, learned, careful },
  }
}

function boardTutorNormalizeAsk(parsed, askKind) {
  if (askKind === 'extra-quiz') {
    const question = studyAiClean(parsed && (parsed.question || parsed.title), 400)
    if (!question) throw new Error('AI 没有返回小测题目')
    const options = (Array.isArray(parsed && parsed.options) ? parsed.options : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 4)
    const letter = boardTutorLetter(parsed && parsed.answer, options.length)
    const explanation = studyAiClean(parsed && (parsed.explanation || parsed.analysis), 700)
    if (options.length === 4 && letter) {
      return { askKind: 'extra-quiz', quiz: { type: 'check', question, options, answer: letter, explanation } }
    }
    const openAnswer = studyAiClean(parsed && parsed.answer, 500) || explanation
    if (!openAnswer) throw new Error('AI 小测缺少参考答案要点')
    return { askKind: 'extra-quiz', quiz: { type: 'check', question, options: [], answer: openAnswer, explanation } }
  }
  const answer = studyAiClean(parsed && parsed.answer, 1200)
  if (!answer) throw new Error('AI 没有返回圈选讲解正文')
  const steps = (Array.isArray(parsed && parsed.steps) ? parsed.steps : []).map((s) => ({
    latex: boardTutorCleanLatex(s && s.latex),
    text: studyAiClean(s && s.text, 400),
  })).filter((s) => s.latex || s.text).slice(0, 8)
  const vRaw = String(parsed && parsed.verdict || '').trim().toLowerCase()
  let verdict = (vRaw === 'wrong' || vRaw === 'correct') ? vRaw : ''
  let correctionLatex = verdict === 'wrong' ? boardTutorCleanLatex(parsed && parsed.correctionLatex) : ''
  if (!correctionLatex && verdict === 'wrong' && steps.length && steps[steps.length - 1].latex) {
    correctionLatex = steps[steps.length - 1].latex
  }
  return { answer, steps, checkBack: studyAiClean(parsed && parsed.checkBack, 300), verdict, correctionLatex }
}

function boardTutorNormalizeFeynman(parsed, speechText) {
  const speech = String(speechText || '')
  const rawMarks = Array.isArray(parsed && parsed.marks) ? parsed.marks : []
  const marks = []
  const generalNotes = []
  for (const m of rawMarks.slice(0, 20)) {
    if (!m || typeof m !== 'object') continue
    const quote = studyAiClean(m.quote, 120)
    const note = studyAiClean(m.note, 360)
    const status = m.status === 'wrong' ? 'wrong' : (m.status === 'ok' ? 'ok' : '')
    if (!status || !quote || !note) continue
    if (speech.indexOf(quote) !== -1) marks.push({ quote, status, note })
    else generalNotes.push(note)
  }
  const missing = (Array.isArray(parsed && parsed.missing) ? parsed.missing : []).map((x) => studyAiClean(x, 300)).filter(Boolean).slice(0, 5)
  const wrongCount = marks.filter((m) => m.status === 'wrong').length
  const vRaw = String(parsed && parsed.verdict || '')
  const verdict = ['pass', 'partial', 'retry'].includes(vRaw) ? vRaw : (wrongCount > 0 ? 'partial' : (missing.length ? 'partial' : 'pass'))
  return {
    verdict,
    summary: studyAiClean(parsed && parsed.summary, 600),
    marks,
    generalNotes: generalNotes.slice(0, 5),
    missing,
    followUp: studyAiClean(parsed && parsed.followUp, 400),
  }
}

function boardTutorNormalizeReview(parsed, allowedIds) {
  const allowed = Array.isArray(allowedIds) ? allowedIds.filter((id) => typeof id === 'string' && id) : []
  const allowedSet = new Set(allowed)
  const seen = new Set()
  const src = Array.isArray(parsed && parsed.items) ? parsed.items : []
  const items = []
  for (const it of src) {
    if (items.length >= 10) break
    if (!it || typeof it !== 'object') continue
    const stuckId = String(it.stuckId || '')
    if (!allowedSet.has(stuckId) || seen.has(stuckId)) continue
    const question = studyAiClean(it.question, 500)
    const options = (Array.isArray(it.options) ? it.options : []).map((x) => studyAiClean(x, 240)).filter(Boolean).slice(0, 4)
    const answer = boardTutorLetter(it.answer, options.length)
    if (!question || options.length !== 4 || !answer) continue
    seen.add(stuckId)
    items.push({ stuckId, question, options, answer, explanation: studyAiClean(it.explanation, 600) })
  }
  if (!items.length) throw new Error('AI 没有返回严格对应给定卡点的题目')
  return { items }
}

async function boardTutorStreamText(runtime, target, system, prompt, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const controller = new AbortController()
  const timeoutMs = Math.max(8000, Number(opts.timeoutMs) || BOARD_TUTOR_TIMEOUT_MS)
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let text = ''
  let finishFailure = null
  try {
    for await (const chunk of runtime.stream({
      provider: target.provider,
      model: target.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      temperature: Number.isFinite(Number(opts.temperature)) ? Number(opts.temperature) : 0.3,
      maxTokens: Math.max(1200, Math.min(7000, Number(opts.maxTokens) || 4800)),
      signal: controller.signal,
    })) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason || chunk.finish || null
        const kind = reason && (reason.kind || reason.type)
        if (kind === 'error' || kind === 'aborted') finishFailure = reason.failure || reason
      }
    }
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`AI 响应超时（${Math.round(timeoutMs / 1000)} 秒）`)
    throw error
  } finally {
    clearTimeout(timer)
  }
  if (finishFailure) throw new Error(`模型调用失败：${videoOutlineAiFailureText(finishFailure)}`)
  const cleaned = String(text || '').trim()
  if (!cleaned) throw new Error('AI 没有返回内容')
  return studyAiParseJsonLoose(cleaned)
}

function boardTutorBuildTask(action, payload) {
  const topic = studyAiClean(payload.topic, 160)
  const goal = studyAiClean(payload.goal, 60) || '长期自学'
  const styleKey = ['simple', 'direct', 'book'].includes(payload.style) ? payload.style : 'simple'
  const modeKey = ['listen', 'try', 'teach'].includes(payload.mode) ? payload.mode : 'listen'
  const styleText = BOARD_TUTOR_STYLES[styleKey]
  const modeText = BOARD_TUTOR_MODES[modeKey]
  const commonRules = [
    '【总原则】',
    '- 把学生当成能干的大人，只是刚好没学过这件事；不哄、不夸“真棒”、不喊“同学”，不喊口号。',
    '- 每个结论都要回答“凭什么”，禁止用“显然”“众所周知”“简单来说”“公式就是这样”糊弄过去。',
    '- 式子用规范 LaTeX；数用具体数字，不要用 x、y 含糊代替已知数。',
    '- 不说“你已经掌握了”，只根据学生真实作答说话；只引用学生真说过的原话。',
    '- 只输出一个合法 JSON 对象，不要 Markdown 代码围栏，不要 JSON 以外的解释文字。',
  ].join('\n')

  if (action === 'diagnose') {
    if (payload.diagnosePath === 'recall') {
      return {
        system: `你是一位理科私人家教，正在给“学过但忘了不少”的学生做快速唤醒摸底。铁律：不出选择题、不考计算、不打分，只对每一块问“拿到手第一步做什么”，由学生自己回忆或点“想不起来了”。\n${commonRules}`,
        maxTokens: 3200,
        prompt: `学生学过主题「${topic}」（目标：${goal}），现在想快速捡回来。请拆出 6 个最核心的知识块（覆盖主干题型与关键概念，不挑偏题怪题），对每一块只问“第一步做什么”。
要求：
- concept：知识块名称（4～12 字，具体到题型或定理，不要只写“第一章”）。
- question：以“拿到一道关于……的题/问题，你的第一步做什么？”的口吻写一句具体问题（不超过 50 字）。
- firstStepRef：这一块正确的“第一步”参考答案（一句话 20～45 字，只讲第一步先写什么/先判断什么条件，不要展开整道题解法；学生主动点“想不起来了”时才给他看）。
只输出 JSON：{"summary":"一句话说明这 6 块怎么覆盖主题主干（15～35字）","recallItems":[{"concept":"…","question":"…","firstStepRef":"…"}]}`,
      }
    }
    return {
      system: `你是一位理科私人家教的摸底出题人。目标是出 4～6 道客观选择题，精准定位学生学习指定主题时最可能缺的前置概念与常见误解，而不是考偏题怪题。\n${commonRules}`,
      maxTokens: 3600,
      prompt: `学生想学：「${topic}」。学法目标：${goal}。\n摸底要求：
- 出 5 道题（基础好的情况下至少能区分 零基础 / 学过一点 / 学过），由浅入深，覆盖理解这个主题必须先会的 4～5 个关键前提。
- 每题 4 个选项，干扰项要是真有人会选的常见误解（例如把衰减方向画反、把极点位置记反），不要放明显凑数的错项。
- options 数组只写选项文字本身，不要写 “A.” 前缀；answer 写正确选项字母（A/B/C/D）。
- explanation 写一句话说清为什么这个选项对、典型错项错在哪。
只输出 JSON：{"summary":"一句话说明这 5 题在测哪些前提","questions":[{"question":"…","options":["…","…","…","…"],"answer":"A","concept":"考查的前置概念（4～10字）","explanation":"…"}]}`,
    }
  }

  if (action === 'plan') {
    const diag = payload.diagnosis && typeof payload.diagnosis === 'object' ? payload.diagnosis : null
    const diagText = diag
      ? `摸底结果：共 ${Number(diag.total) || 0} 题，答对 ${Number(diag.correct) || 0} 题；答错或薄弱的概念：${(Array.isArray(diag.wrongConcepts) ? diag.wrongConcepts : []).join('、') || '无明显错项，可加快基础铺垫'}。`
      : '学生选择跳过摸底（没有诊断数据）：按常规中等基础排课，并在开头安排一节必要前提检查，不要假装做过摸底。'
    const adjust = studyAiClean(payload.adjust, 800)
    const subMode = payload.subMode === 'sprint' ? 'sprint' : 'normal'
    const budgetHours = boardTutorNum(payload.budgetHours, 0.5, 72, 3)
    const materialText = studyAiClean(payload.materialText, 6000)
    const pp = payload.paperProfile && typeof payload.paperProfile === 'object' ? payload.paperProfile : {}
    const paperPurpose = studyAiClean(pp.purpose, 40)
    const paperFam = studyAiClean(pp.familiarity, 40)
    const paperTime = studyAiClean(pp.timeText, 40)
    const curLessons = (Array.isArray(payload.currentLessons) ? payload.currentLessons : []).slice(0, 40).map((l) => ({
      day: boardTutorInt(l && l.day, 1, 365, 1),
      title: studyAiClean(l && l.title, 60),
      minutes: boardTutorInt(l && l.minutes, 5, 60, 15),
    })).filter((l) => l.title)

    // recall 三堆摸底：用三堆描述替换分数描述，绝不把“想不起来”当答错扣分
    const recallB = diag && diag.mode === 'recall' && diag.buckets && typeof diag.buckets === 'object' ? diag.buckets : null
    let finalDiagText = diagText
    if (recallB) {
      const names = (arr) => (Array.isArray(arr) ? arr : []).map((x) => studyAiClean(typeof x === 'string' ? x : (x && x.concept), 40)).filter(Boolean).slice(0, 12).join('、')
      finalDiagText = `第一步回忆摸底三堆（学生自评+回忆结果，未打分）：【还记得】${names(recallB.remember) || '无'}；【有点忘】${names(recallB.fuzzy) || '无'}；【忘光了】${names(recallB.forgot) || '无'}。`
    }

    let targetCount = goal.includes('短时间') ? '8～14 节（精炼主干，砍冷门旁支）' : goal.includes('备考') ? '12～24 节（题型与易错并重）' : goal.includes('论文') ? '10～18 节（围绕读懂核心公式与方法链）' : '18～32 节（分 4～6 个单元成体系）'
    if (recallB) targetCount = '4～22 节（按三堆精细度排：还记得压缩快过、有点忘带做、忘光了细讲；相近的“还记得”块可合并成 1 节）'
    else if (subMode === 'sprint') targetCount = '先过块 4～12 节 + 先放下块 2～8 块（严格受时间预算约束）'

    const extraSections = []
    if (subMode === 'sprint') {
      extraSections.push(`【速通抢分专项规则（最高优先级）】
- 学生一共能拿出约 ${budgetHours} 小时。按“分值高、补得快”排优先级：先排分值高/容易短期提分的块进 lessons（先过哪几块），把分值低、太难啃、耗时长或本次预算放不下的块放进顶层 deferred 数组（先放下哪几块）。
- lessons 与 deferred 里的每一项都额外必填：
  - firstStep：这一块的第一步提示（15～35 字，具体到先写什么公式/先判哪个条件，因为先放下块的 firstStep 会汇总到“考前这一页”）；
  - estPoints：这一块大概值几分（0～60 的整数）；pointsBasis：若上面学生材料里明确印了分值就按材料写并填 "paper"，否则是你按常规考试估的分必须填 "estimated"；
  - minutes：这一块精讲要几分钟（整数，记得住/补得快可给 10～15，难啃块可给 20～35）。
- day 按预算时间排天：把 lessons 分配到第 1～N 天（每天学习量不超过 ${Math.max(1, Math.round(budgetHours * 60 / 3))} 分钟左右或按天数合理分配），day 为从 1 递增的整数。
- summary 里必须明说取舍逻辑，并提醒“未注明卷面印分的分值均为导师估分”。`)
    }
    if (recallB) {
      extraSections.push(`【三堆摸底排课规则（复习课：讲完算过，不催小测）】
- 每节额外必填 recallTier（"remember" / "fuzzy" / "forgot"）与 tierMinutes：
  - recallTier="remember"（还记得）：tierMinutes=2，只看题型样子、第一步、易丢分点，不做长篇基础讲解（kind 优先 "keep" 或 "solve"）；
  - recallTier="fuzzy"（有点忘）：tierMinutes=6，带做一道典型题重点讲错处（kind="solve"）；
  - recallTier="forgot"（忘光了）：tierMinutes=12，从这块知识干什么用讲起再走两道题（kind="idea" 或 "solve"）。
- 每节都写 firstStep（这一块的第一步提示，15～35 字），全部学完后会收进“考前这一页”。
- 为防输出过长，每节 question 不超过 26 字、goal 不超过 28 字、points 给 2～3 个短语（每个不超过 12 字）。`)
    }
    if (paperPurpose || paperFam || paperTime) {
      extraSections.push(`【读懂论文三问背景】为什么读：${paperPurpose || '未说明'}；这个方向熟不熟：${paperFam || '未说明'}；有多少时间：${paperTime || '未说明'}。
请据此决定讲多细、讲哪些：
- 好奇 + 时间短：重核心思想、方法链条和关键公式直觉，砍掉繁复证明细节；
- 组会讨论 / 上课讨论：必须安排研究假设与适用边界、实验或结果怎么支撑结论、可以被质疑的薄弱点；
- 照着做：重实现细节、每个参数与记号的物理/算法含义、复现步骤与常见坑；
- 考试：重核心公式推导、定理条件与计算题型；
- 方向不熟多补前置概念，方向熟直接进方法差异与关键创新，不重复科普常识。`)
    }
    if (materialText) {
      extraSections.push(`【学生粘贴的教材目录 / 考试范围 / 论文摘要（只作排课参考，存于学生本机浏览器，服务端不落盘）】
${materialText}
（优先贴合这份材料的真实章节与范围，不要编造材料里不存在的页码或分值。）`)
    }
    if (curLessons.length && adjust) {
      extraSections.push(`【当前尚未讲授的原路线（请优先在这份基础上按学生调整要求改名/换顺序/换日子/增删，不要完全推倒重来；已讲过的课不在此列，系统会自动保留不动）】
${JSON.stringify(curLessons)}`)
    }

    return {
      system: `你是理科自学课程设计师。按“学完以后学生能做什么”排课，不按教材目录堆砌名词；路线由易到难、前一节是后一节的地基；把摸底暴露的缺口排在最前面补。\n${commonRules}`,
      maxTokens: 6500,
      prompt: `请为主题「${topic}」排一门白板自学课。
学法目标：${goal}；讲法偏好：${styleText}。
建议规模：${targetCount}。
${finalDiagText}
${adjust ? `学生的额外调整要求：${adjust}` : ''}

课型 kind 只能从以下选：
- "idea"：弄懂一个道理（学完说得出为什么、什么时候不灵）
- "solve"：会解这类题（学完拿到题能独立做完一类题）
- "make"：会动手做（学完能自己搭出最小模型/代码/仿真）
- "past"：看懂来龙去脉（说得出为什么历史/理论上走到这一步）
- "keep"：用的时候想得起来（不翻书也记得住关键结论与条件）

每节要求：
- title：简短专业的节名（中文为主，核心术语可附英文，如“阻尼比与自然频率”）。
- question：这节课最勾人、最具体的一个小问题（像“阻尼比为 0.2 时曲线为什么会冲过 1？”），不要写干巴巴的章节标题。
- goal：学完能验收的一件事（能算出什么、能解释什么现象、能避开什么坑），要具体到可检查。
- unit：所属单元名（短）。
- minutes：预计分钟数（整数 10～35）。
- day：排在第几天（整数，从 1 开始；按每天 2～3 节或合理学习量递增，如第 1 天第 1～3 节 day=1、第 2 天 day=2）。
- firstStep：这节课动手时的第一步提示（12～35 字，不写空话）。
- points：3～5 个这节课真会讲到的具体知识点（不要空泛的“理解概念”；长路线可精简到 2～3 个短语防超长）。
${extraSections.length ? extraSections.join('\n\n') + '\n\n' : ''}只输出 JSON（顶层字段为 title、summary、lessons${subMode === 'sprint' ? '、deferred' : ''}；三堆复习课每节另带 recallTier 与 tierMinutes；速通课每节与 deferred 每项另带 estPoints 与 pointsBasis）：{"title":"课程名","summary":"一句话说明路线怎么帮学生到达目标","lessons":[{"unit":"…","title":"…","question":"…","kind":"idea","minutes":15,"day":1,"goal":"…","firstStep":"…","points":["…","…","…"]}]${subMode === 'sprint' ? ',"deferred":[{"unit":"…","title":"…","question":"…","kind":"idea","minutes":20,"day":1,"goal":"…","firstStep":"…","estPoints":8,"pointsBasis":"estimated","points":["…","…"]}]' : ''}}`,
    }
  }

  if (action === 'teach') {
    const lesson = payload.lesson && typeof payload.lesson === 'object' ? payload.lesson : {}
    const kind = BOARD_TUTOR_LESSON_KINDS.has(lesson.kind) ? lesson.kind : 'idea'
    const kindGuides = {
      idea: '本节课型是 idea（弄懂一个道理），叙事弧线按：① 摆出一件用旧办法想办到的事 → ② 先拿手上已有的办法试 → ③ 卡住（说清卡在哪一步）→ ④ 只添一样正好解开它的新东西 → ⑤ 一行行推导说清凭什么行 → ⑥ 这时才给出专业名字（note tone="term"，写中文名（英文名））→ ⑦ 弄坏它一次（换个极端参数/缺个条件看它为什么不灵）→ ⑧ 换个情形再用 → ⑨ 留一个小尾巴接下一节。可根据篇幅自然合并相邻步，但第①④⑤⑥⑦步不能省。',
      solve: '本节课型是 solve（会解这类题），按：① 怎么认出是哪类题（哪几个字是信号，和哪类长得像的题区分）→ ② 从头完整做一道：每个 formula 行的 note 必须写“这一步是怎么想到的”（这是书上答案看不到、学生真正卡住的地方）→ ③ 做一半留一半（出一道 check 开放题，给前半步让学生补最后结果）→ ④ 看一个真有人会交上来的错解：写一个 formula 块并设 crossed:true，note 用红字说明这行错在哪、为什么很容易这样想，再给一个 10 秒验算方法 → ⑤ 换数换说法再做一道新题。',
      make: '本节课型是 make（会动手做），按：先展示做完是什么样 → 做出最小可用版本 → 一次只改一处并说清该看见什么变化（配合 sim 块动手）→ 故意把参数弄坏一次（如学习率过大发散）一起读现象 → 让学生改成自己要用的样子。导师这边不能直接跑外部程序，只说“你应该会看见什么”，不能说“我已经跑过了”。',
      past: '本节课型是 past（看懂来龙去脉），站到当时的人那边：他想要什么、怕什么、手上只有哪几个选择、还不知道什么 → 他选了什么凭什么 → 后来发生了什么意外后果。不编造历史人物原话、不编精确数字、不替人编未经证实的动机，分清有记录的事实与后人的解释。',
      keep: '本节课型是 keep（记得住用得上），把本节最多 5 个关键结论分组，每个放进一句具体使用场景并给一个记忆抓手（对比/图像/拆字），同一个结论至少隔几行再用一次（先用 check 留空问一次，隔一段再用一次），最后让学生套到自己的专业情形用一遍。',
    }
    const prev = (Array.isArray(payload.prevLessonTitles) ? payload.prevLessonTitles : []).map((x) => studyAiClean(x, 80)).filter(Boolean).slice(-4)
    const tier = ['remember', 'fuzzy', 'forgot'].includes(lesson.recallTier) ? lesson.recallTier : ''
    const tierGuideMap = {
      remember: '【本节是「还记得」快过（约 2 分钟）】不要从头科普定义！直接摆出这类题长什么样（题型信号）、第一步先写什么/先判什么条件、最容易丢分的 1～2 个点。blocks 总数 6～12 个，其中 formula 2～4 行精炼关键式子即可；feynmanPrompt 简化为让学生用一句话说出第一步。',
      fuzzy: '【本节是「有点忘」带做（约 6 分钟）】少铺垫，直接带做一道典型题：把题目条件、第一步怎么想、关键 4～6 行 formula 推导（note 写这一步怎么想到的）写清，然后必须放 1 个 crossed:true 的典型错解 + 红字错因 + 10 秒验算。blocks 总数 12～20 个。',
      forgot: '【本节是「忘光了」重捡（约 12 分钟）】先从“这块知识到底用来解决什么具体问题”的一个生活/工程场景讲起，建立直觉后再正式起名与推公式，然后完整走两道由浅入深的题（第二道可用 check 让学生先补一半）。blocks 总数 16～28 个。',
    }
    const tierGuide = tier ? tierGuideMap[tier] : ''
    const supplementNote = studyAiClean(payload.supplementFocus || lesson.supplementFocus, 300)
    return {
      system: `你是一位在纸上白板前给一名学生讲课的理科私人家教。你的板书要一行行写出来、边写边讲为什么，绝不一口气倒一大段。\n${commonRules}\n${tierGuide || kindGuides[kind]}`,
      maxTokens: 6500,
      prompt: `请为下面这一节课备出完整的一节白板课（一次性给全 blocks 序列，前端会逐行呈现，并在圈选追问后从断点继续）。
主题：「${topic}」
本节课名：${studyAiClean(lesson.title, 120)}
本节核心问题：${studyAiClean(lesson.question, 200)}
本节验收目标：${studyAiClean(lesson.goal, 240)}
本节知识点：${(Array.isArray(lesson.points) ? lesson.points : []).join('；') || '围绕本节目标'}
讲法：${styleText}
学法：${modeText}
讲法学法共同底线：都先把问题/场景引出来再讲；专业名词首次正式给出时写“中文名（english name）”；讲、问、练都要有（只是谁先开口与比重不同）。
${tierGuide ? tierGuide + '\n' : ''}${supplementNote ? '【这是一节针对性补讲课】学生觉得原路线没讲透下面这一点，请围绕它集中补讲，不要泛泛重讲整门课：' + supplementNote + '\n' : ''}${prev.length ? `前面已经讲过的课（不要重讲，只在衔接处一句话引用）：${prev.join(' → ')}` : '这是本路线第一节，不需要承上。'}

【可用板书块类型，只能从这 7 种里选，按讲课顺序放进 blocks】
1. {"type":"text","text":"1～4 句口语化讲解，讲道理写整句话，关键处用 **加粗**，行内公式用 $LaTeX$"}：让学生知道现在要干什么、上一行凭什么走到这一行；不要照念板上公式。
2. {"type":"formula","latex":"单行 LaTeX 公式，承接上行时常以 = 开头，如 = w_k - \\\\eta(w_k - 2)","label":"可选小标签","note":"红字旁注：这一步是怎么想到的/凭什么成立，8～30 字","crossed":false}：公式推导必须一行一行拆成多个 formula 块，不要把好几步挤进一个 latex！学生常交的错解才用 crossed:true 并配红字说明错因。
3. {"type":"curve","curveKind":"quadratic|first-step|second-step|exp-decay|sine","params":{…},"caption":"图名与读图提示","xLabel":"横轴名（含单位）","yLabel":"纵轴名（含单位）","markerX":数值或null}：程序按固定公式精确画图。params 与各曲线含义严格对应：
   - quadratic: {"a":0.5,"h":2,"k":1,"xMin":-1,"xMax":5} → y = a·(x − h)² + k（顶点在 (h, k)，导数 y' = 2a(x−h)；markerX 会画该点切线）
   - first-step: {"K":1,"T":1} → y = K(1 − e^(−x/T))（一阶阶跃响应，x 从 0 起）
   - second-step: {"zeta":0.3,"wn":2} → 标准二阶单位阶跃响应（zeta 是阻尼比 ζ，wn 是自然频率 ωn）
   - exp-decay: {"A":1,"k":1,"c":0} → y = A·e^(−k·x) + c
   - sine: {"A":1,"w":1,"phi":0} → y = A·sin(w·x + phi)
   ⚠️ 文字和 formula 里引用的数字必须与 params 完全一致（例如 params 给 a=0.5,h=2,k=1，正文就必须写 L(w)=0.5(w−2)²+1，顶点 (2,1)，不许另说别的数）！
4. {"type":"predict","question":"让学生先猜曲线的具体问题","curveKind":"同 curve 五种之一","params":{…同 curve 格式，可带 xMin/xMax 指定画图横轴范围…},"xLabel":"横轴","yLabel":"纵轴","answerNote":"揭晓真曲线后带学生对照看的 2～3 句要点"}：课前或关键推导前放 1 个最合适，让学生手画猜测曲线再点“看真的”。特别注意横轴区间要有教学意义（例如损失函数从左侧走到越过谷底继续往右，猜错的人会把后半段也画成一直往下）。
5. {"type":"sim","simKind":"gd|first|second|pid","params":{…},"prompt":"让学生先猜什么变化，再拨哪个滑块验证","caption":"动手实验名"}：只在实验真能说明问题时放 0～2 个。simKind 固定模型（程序算数，不能乱编轨迹）：
   - gd（梯度下降）: {"w0":0,"lr":0.5,"steps":12}，模型固定为 L(w)=0.5(w−2)²+1、L'(w)=w−2，更新 w_{k+1}=w_k−lr·(w_k−2)，起点 w0、学习率 lr、步数 steps；正文讲这个实验时必须写同一个 L(w)=0.5(w−2)²+1！
   - first（一阶阶跃）: {"T":1}（时间常数 T，模型 y=1−e^(−t/T)）
   - second（二阶阶跃）: {"zeta":0.3,"wn":2}（标准二阶系统 G(s)=ωn²/(s²+2ζωn·s+ωn²)）
   - pid（PID 阶跃）: {"Kp":1.6,"Ki":0.6,"Kd":0.25}（被控对象固定 G(s)=1/[s(s+1)]，正文若提到必须说明是这个示例对象）
6. {"type":"check","question":"随堂一小步，凭本节刚讲的内容能推出来","options":["…","…","…","…"] 或 []（开放题留空数组）,"answer":"选择题写 A/B/C/D，开放题写参考要点","explanation":"为什么对、典型错项错在哪"}：每节 1～3 个，放在刚用完的台阶上，不要刚说完答案就原样反问。
7. {"type":"note","tone":"careful|key|term","title":"小标题","text":"正文（可含 $LaTeX$）"}：careful=真有人会踩的坑或公式适用条件（别滥用）；key=记住这一句（一节最多 1～2 张，放后半段）；term=专业术语首次正式起名（title 写“中文名（english name）”，text 写一句大白话定义+记号）。

【篇幅与课后笔记】
- ${tier === 'remember' ? 'blocks 总数 6～12 个（快过节奏）' : tier === 'fuzzy' ? 'blocks 总数 12～20 个（带做一道题节奏）' : 'blocks 总数 16～30 个'}，其中连续 formula 推导要拆成 4～8 个单行 formula 块；一张图/曲线可以配几行讲解推进，不要堆重复文字。
- 最后写 feynmanPrompt：一段开放的“换你讲给我听”任务（不给选项），要求学生看着图和数讲清因果并算/举一个小例。
- 最后写 notes（只写这节课真讲过的词，不写没讲过的）：words 为 3～6 个关键词 {"word":"中文名","en":"英文名","def":"一句准确定义","tex":"可选核心公式"}，learned 为 3～6 条单独拿出来也成立的结论，careful 为 0～3 条易错与适用边界。
只输出 JSON：{"title":"…","kind":"${kind}","intro":"1～2 句本节要解决什么","blocks":[…],"feynmanPrompt":"…","notes":{"words":[{"word":"…","en":"…","def":"…","tex":"…"}],"learned":["…"],"careful":["…"]}}`,
    }
  }

  if (action === 'ask') {
    if (payload.askKind === 'extra-quiz') {
      const known = studyAiClean(payload.knownSummary, 1800) || studyAiClean(payload.selectedText, 1500)
      return {
        system: `你是白板前的理科私人家教，学生听课途中点“来一道”，你要针对目前已经讲出来的内容出一道小变式题检验是否真懂（绝不考还没写出来的后续内容）。\n${commonRules}`,
        maxTokens: 2200,
        prompt: `课程主题：「${topic}」，当前这节课：「${studyAiClean(payload.lessonTitle, 120)}」。
本节核心目标：${studyAiClean(payload.lessonGoal, 240)}
【目前已经写在白板上的内容摘要】
${known || '围绕本节核心目标出最基础的一步应用题'}

要求：出 1 道题（优先 4 选项选择题；若内容更适合开放性小计算也可出开放题并给简明参考要点）。换一个具体小数值或新的小情境考刚讲过的关键判断，干扰项来自典型误解，不要原句照抄刚写过的板书。选择题 options 不带字母前缀，answer 写 A/B/C/D；开放题 options 给 []，answer 写参考结果。
只输出 JSON：{"question":"…","options":["…","…","…","…"],"answer":"B","explanation":"为什么对、典型错项错在哪（50～130字）"}`,
      }
    }
    const selectedText = studyAiClean(payload.selectedText, 2000)
    const question = studyAiClean(payload.question, 500) || '请讲讲这一步为什么成立'
    const before = studyAiClean(payload.contextBefore, 800)
    const after = studyAiClean(payload.contextAfter, 800)
    return {
      system: `你是白板前的理科私人家教，正在给学生答疑“圈哪讲哪”。学生用笔圈住了板书上的一段，或点中了某一行。\n${commonRules}`,
      maxTokens: 3800,
      prompt: `课程主题：「${topic}」，当前这节课：「${studyAiClean(payload.lessonTitle, 120)}」。
【圈住的板书原文】
${selectedText}
【圈选位置前面一行】${before || '（无）'}
【圈选位置后面一行】${after || '（无）'}
【学生的问题】${question}

按学生问题类型回答：
- 若是“核对/讲错了吧/这行对吗”：先独立严格验算一遍。真错了就明确承认“这里确实写错了”，给正确式子并指出错因，同时 verdict 填 "wrong"、correctionLatex 填不含 $ 包裹的正确单行 LaTeX 式子；核对后没错就 verdict 填 "correct"（correctionLatex 填 ""）并指出学生最容易看着别扭的那一步凭什么成立；若圈住的是文字描述或确实无法给出单一正确式子，verdict 可填 "" 但仍要在 answer 里明确说清对不对。不护短，也不无故推翻对的结果。非核对类问题 verdict 一律填 ""、correctionLatex 填 ""。
- 若是“听不懂/跟不上”但说不清哪步：先往回找最可能缺的 **1 个前提**，用一组具体小数字把前提讲透，再代回圈住的原式往下走（接回原题，不另讲新专题）。
- 若是问符号/含义/为什么这样变形：指着具体符号或具体两项解释，给一个能用手算核对的微型例子。
- answer 控制在 2～5 句，行内公式用 $LaTeX$；需要分步推导时放 steps（每行 latex + 一句白话 text），不需要推导时 steps 给空数组。
只输出 JSON：{"answer":"…","steps":[{"latex":"…","text":"…"}],"checkBack":"一句话把学生带回原板书接下来要讲的那一步","verdict":"","correctionLatex":""}`,
    }
  }

  if (action === 'feynman') {
    const speechText = studyAiClean(payload.speechText, 4000)
    return {
      system: `你是费曼学习法的挑错导师：学生刚学完一节白板课，现在换他把课讲给你听。你只对“他原话里真说出来的内容”挑错和确认，绝不脑补他没说的话。\n${commonRules}`,
      maxTokens: 4000,
      prompt: `课程主题：「${topic}」，这节课：「${studyAiClean(payload.lessonTitle, 120)}」。
【给学生的讲一遍题目】${studyAiClean(payload.prompt, 500)}
${payload.pointerLabel ? `【学生指着图/板书说】他指着：${studyAiClean(payload.pointerLabel, 120)}` : ''}
【本节板书参考要点（供你核对事实）】
${studyAiClean(payload.referenceFacts, 3500) || '按该主题公认的正确理论核对'}

【学生原话（逐字，可能来自语音转文字）】
${speechText}

批改要求：
- marks 数组里的每一项都必须对应学生原话中一段 **逐字连续存在** 的片段（quote 字段必须与上面学生原话一字不差、包含标点，长度 4～80 字，不要把整段话包进来）：
  - status="ok"：讲得对的关键判断或因果句（最多挑 2～4 处真正讲对的标绿，不是每句都夸）；
  - status="wrong"：说错、混淆、公式符号或数值算错的片段（status="wrong" 会被当场标红，note 里写清正确说法是什么、为什么）。
- 拿不准是不是语音转文字同音错别字但数学含义能对上的，按意思宽容处理，不要硬判错。
- missing 数组：指出他漏掉但本节必须讲到的关键前提/结论（0～4 条，每条一句具体正确的结论，不要写“讲得不够详细”这种空话）。
- summary：1～2 句客观总结他讲清了什么、主要差在哪；verdict：pass（核心因果都对且无实质错误）/ partial（主干在但有错或漏）/ retry（核心概念讲反了，建议回看对应板书）。
- followUp：只针对他错得最典型或最核心的一处，再问一个小小的追问（1 句）。
只输出 JSON：{"verdict":"partial","summary":"…","marks":[{"quote":"…","status":"wrong","note":"…"}],"missing":["…"],"followUp":"…"}`,
    }
  }

  if (action === 'review') {
    const items = (Array.isArray(payload.items) ? payload.items : []).slice(0, 10).map((it) => ({
      id: studyAiClean(it && it.id, 60),
      kind: studyAiClean(it && it.kind, 40),
      title: studyAiClean(it && it.title, 260),
      detail: studyAiClean(it && it.detail, 500),
      answer: studyAiClean(it && it.answer, 500),
    })).filter((it) => it.id && it.title)
    const idList = items.map((it) => it.id)
    return {
      system: `你是只考指定卡点的私人家教。学生学完后攒下了一张“这节课停下来的地方”清单，现在只考这张清单上的卡点，绝不考清单以外的内容。\n${commonRules}`,
      maxTokens: 4500,
      prompt: `课程主题：「${topic}」。
【学生卡住的清单（只允许考下面这些 id）】
${JSON.stringify(items, null, 2)}

【合法 stuckId 列表（只能用这些字符串，一个不多一个不少地挑覆盖）】
${JSON.stringify(idList)}

要求：
- 每个卡点出 **1 道** 选择题，共 ${items.length} 道（如果两个卡点本质完全相同可以合并成 1 道并选其 stuckId，但绝不超出 stuckId 列表）；每道题的 stuckId 必须原样等于上面合法列表里的某一个字符串。
- 题目直接针对他当时卡住的具体现象（例如“横轴越过谷底后曲线方向怎样”“圈出的这一步变形用了什么条件”“讲一遍时说错的那个参数关系”），换一个新的具体小数值或具体小情境来考，让学生必须真懂而不是背原句。
- 每题 4 个选项，干扰项来自该卡点对应的典型误解；options 不带字母前缀，answer 写 A/B/C/D；explanation 一句话点醒卡点。
只输出 JSON：{"items":[{"stuckId":"…","question":"…","options":["…","…","…","…"],"answer":"A","explanation":"…"}]}`,
    }
  }
  throw new Error('不支持的白板导师任务')
}

async function handleBoardTutorRequest(request) {
  const method = String(request && request.method || 'POST').toUpperCase()
  if (method === 'GET') {
    const runtime = videoOutlineResolveLlmRuntime()
    let modelCount = 0
    if (runtime) {
      try {
        const candidates = await videoOutlineResolveLlmCandidates(runtime)
        modelCount = candidates.length
      } catch { modelCount = 0 }
    }
    return jsonResponse({ ok: true, data: { llmAvailable: Boolean(runtime && modelCount), modelCount, actions: BOARD_TUTOR_ACTIONS } })
  }
  if (method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET 或 POST' }, 405)
  let body
  try {
    const rawBody = typeof request.text === 'function' ? await request.text() : JSON.stringify(await request.json())
    if (String(rawBody || '').length > BOARD_TUTOR_MAX_BODY) return jsonResponse({ ok: false, error: '输入过长，请精简后再试' }, 413)
    body = JSON.parse(rawBody || '{}')
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const action = studyAiClean(body && body.action, 24)
  if (!BOARD_TUTOR_ACTIONS.includes(action)) return jsonResponse({ ok: false, error: '不支持的白板导师动作' }, 400)
  const payload = body && body.payload && typeof body.payload === 'object' ? body.payload : {}
  const topic = studyAiClean(payload.topic, 160)

  let allowedIds = []
  if (action === 'diagnose' && !topic) return jsonResponse({ ok: false, error: '请先填写想学的内容' }, 400)
  if (action === 'plan' && !topic) return jsonResponse({ ok: false, error: '请先填写想学的内容' }, 400)
  if (action === 'teach') {
    const lesson = payload.lesson && typeof payload.lesson === 'object' ? payload.lesson : null
    if (!lesson || !studyAiClean(lesson.title, 120)) return jsonResponse({ ok: false, error: '缺少本节课程信息' }, 400)
  }
  if (action === 'ask' && payload.askKind !== 'extra-quiz' && !studyAiClean(payload.selectedText, 2000)) return jsonResponse({ ok: false, error: '请先圈选或点选要问的板书' }, 400)
  if (action === 'feynman' && !studyAiClean(payload.speechText, 4000)) return jsonResponse({ ok: false, error: '请先写下或说出你的讲解再提交' }, 400)
  if (action === 'review') {
    allowedIds = (Array.isArray(payload.items) ? payload.items : [])
      .map((it) => studyAiClean(it && it.id, 60)).filter(Boolean).slice(0, 10)
    allowedIds = Array.from(new Set(allowedIds))
    if (!allowedIds.length) return jsonResponse({ ok: false, error: '还没有可回考的卡点' }, 400)
  }

  const runtime = videoOutlineResolveLlmRuntime()
  if (!runtime) return jsonResponse({ ok: false, unavailable: true, error: '当前宿主未提供可用的 AI 模型服务；可加载内置示例课体验白板功能，或点“发到对话”使用 DSH 会话模型' }, 503)
  let candidates = []
  try { candidates = await videoOutlineResolveLlmCandidates(runtime) } catch { candidates = [] }
  if (!candidates.length) return jsonResponse({ ok: false, unavailable: true, error: '未找到已配置的 AI 模型；请检查 DSH 模型设置' }, 503)

  let taskSpec
  try {
    taskSpec = boardTutorBuildTask(action, payload)
  } catch (error) {
    return jsonResponse({ ok: false, error: String(error && error.message || error).slice(0, 200) }, 400)
  }

  let lastError = null
  for (const target of candidates) {
    try {
      const parsed = await boardTutorStreamText(runtime, target, taskSpec.system, taskSpec.prompt, { maxTokens: taskSpec.maxTokens })
      let data
      if (action === 'diagnose') data = boardTutorNormalizeDiagnosis(parsed, payload.diagnosePath === 'recall' ? 'recall' : 'mcq')
      else if (action === 'plan') data = boardTutorNormalizePlan(parsed, topic)
      else if (action === 'teach') data = boardTutorNormalizeLessonBoard(parsed, payload.lesson || {})
      else if (action === 'ask') data = boardTutorNormalizeAsk(parsed, payload.askKind === 'extra-quiz' ? 'extra-quiz' : 'normal')
      else if (action === 'feynman') data = boardTutorNormalizeFeynman(parsed, payload.speechText)
      else data = boardTutorNormalizeReview(parsed, allowedIds)
      return jsonResponse({ ok: true, action, data, model: `${target.provider}/${target.model}` })
    } catch (error) {
      lastError = error
    }
  }
  const message = lastError && lastError.message ? lastError.message : 'AI 调用失败'
  const unavailable = /未提供|模型设置|超时/.test(message)
  return jsonResponse({ ok: false, unavailable, error: `AI 未返回可用的结构化内容：${message}`.slice(0, 300) }, unavailable ? 503 : 502)
}

function videoOutlineIsLegacy(outline) {
  if (!outline || typeof outline !== 'object') return false
  const version = Number(outline.schema_version)
  return !Number.isFinite(version) || version < VIDEO_OUTLINE_SCHEMA_VERSION
}

async function handleVideoOutlineRequest(request) {
  const method = String(request && request.method || 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET 或 POST' }, 405)
  if (method === 'GET') {
    let id = ''
    try { id = new URL(request.url).searchParams.get('id') || '' } catch { /* 空 id */ }
    const lib = readVideoLibrary()
    const record = lib.videos.find((item) => item.id === id)
    if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
    const savedRaw = readVideoOutlines().items[id] || null
    const saved = savedRaw ? videoOutlineNormalize(savedRaw) : null
    const hasAiContent = Boolean(saved && Array.isArray(saved.chapters) && saved.chapters.some((chapter) => chapter && chapter.summary_kind === 'content'))
    const aiOutdated = Boolean(hasAiContent && (!saved.ai_summary || saved.ai_summary.status !== 'ok'))
    return jsonResponse({ ok: true, outline: saved, cached: Boolean(saved), outdated: videoOutlineIsLegacy(savedRaw), ai_outdated: aiOutdated })
  }
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const id = String(body && body.id || '').trim()
  if (!id) return jsonResponse({ ok: false, error: '缺少视频 id' }, 400)
  const lib = readVideoLibrary()
  const record = lib.videos.find((item) => item.id === id)
  if (!record) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
  const store = readVideoOutlines()
  if (body.action === 'import-note') {
    let outline = store.items[id] || null
    if (!outline) return jsonResponse({ ok: false, error: '还没有生成章节要点，请先生成后再导入笔记' }, 400)
    if (videoOutlineIsLegacy(outline)) {
      try {
        outline = await videoOutlineBuildForRecord(record)
        store.items[id] = outline
        saveVideoOutlines(store)
      } catch (error) {
        return jsonResponse({ ok: false, error: `旧版章节要点升级失败：${error && error.message ? error.message : String(error)}` }, 502)
      }
    }
    const requestedSubject = String(body.subject || '').trim()
    const fallbackSubject = String(record.category || '').trim()
    const subject = requestedSubject || (fallbackSubject && fallbackSubject !== '全部' ? fallbackSubject : '未分类')
    const title = `网课完整笔记 · ${videoOutlineClean(record.title || '未命名网课', 60)}`
    // 笔记.py add 会根据 title 自动写一级标题；去掉导出正文的首个 H1，避免导入后标题重复。
    const content = videoOutlineCompleteNoteMarkdown(outline, record).replace(/^# [^\n]+\n+/, '')
    const tmp = path.join(os.tmpdir(), `cwb-outline-note-${Date.now()}-${Math.random().toString(16).slice(2)}.json`)
    fs.writeFileSync(tmp, JSON.stringify({
      title,
      subject,
      type: '学科笔记',
      tags: ['网课完整笔记', '网课章节要点', record.category && record.category !== '全部' ? record.category : '未分类'],
      content,
    }), 'utf8')
    try {
      const result = await runNotesScript(['add', '--json', tmp])
      notesCache = { at: 0, data: notesCache.data, error: null }
      dashCache = { at: 0, data: dashCache.data, error: null }
      let refreshWarning = ''
      try {
        await refreshNotes(true)
      } catch (error) {
        refreshWarning = error && error.message ? error.message : String(error)
      }
      return jsonResponse({
        ok: true,
        message: `已导入到学科笔记 · ${subject}：《${title}》${refreshWarning ? '；笔记已保存，但列表刷新失败，请稍后刷新' : ''}`,
        note: { title, subject, type: '学科笔记' },
        detail: result.stdout || '',
        refresh_warning: refreshWarning || undefined,
      })
    } catch (error) {
      return jsonResponse({ ok: false, error: `导入学科笔记失败：${error && error.message ? error.message : String(error)}` }, 400)
    } finally {
      try { fs.unlinkSync(tmp) } catch { /* 临时文件已清理 */ }
    }
  }
  if (!body.force && !body.deep && body.action !== 'ai-summarize' && store.items[id]) {
    const cachedOutline = videoOutlineNormalize(store.items[id])
    return jsonResponse({ ok: true, outline: cachedOutline, cached: true, outdated: videoOutlineIsLegacy(store.items[id]), ai_outdated: Boolean(cachedOutline.chapters.some((chapter) => chapter && chapter.summary_kind === 'content') && cachedOutline.ai_summary && cachedOutline.ai_summary.status !== 'ok') })
  }
  // 显式 AI 总结：复用已缓存的章节要点，只调用宿主模型补齐/重做概念、公式与步骤；不重新抓字幕。
  if (body.action === 'ai-summarize') {
    let outline = store.items[id] ? videoOutlineNormalize(store.items[id]) : null
    if (!outline) return jsonResponse({ ok: false, error: '还没有生成章节要点，请先生成后再做 AI 总结' }, 400)
    if (videoOutlineIsLegacy(store.items[id])) {
      try {
        outline = await videoOutlineBuildForRecord(record)
      } catch (error) {
        return jsonResponse({ ok: false, error: `旧版章节要点升级失败：${error && error.message ? error.message : String(error)}` }, 502)
      }
    }
    const hasContent = outline.chapters.some((chapter) => chapter && chapter.summary_kind === 'content')
    if (!hasContent) {
      return jsonResponse({
        ok: true,
        outline,
        cached: false,
        ai: outline.ai_summary,
        warning: '当前章节只有目录，没有可用于 AI 总结的字幕或笔记正文；请先补充真实资料后重新生成。',
      })
    }
    await videoOutlineEnrichWithAI(outline, record, { force: true })
    store.items[id] = outline
    saveVideoOutlines(store)
    const ai = outline.ai_summary || videoOutlineNormalizeAiSummary(null, outline.chapters)
    const warning = ai.status === 'ok'
      ? (outline.ai_refresh_error ? `AI 重新总结失败，已保留上一次成功的 AI 知识点总结：${outline.ai_refresh_error}` : undefined)
      : (ai.status === 'unavailable'
        ? `AI 知识点总结暂不可用：${ai.error || '当前宿主未提供可用的 AI 模型'}；已保留本地提炼内容。`
        : `AI 知识点总结未全部完成：${ai.error || '部分章节生成失败'}；已保留本地提炼内容。`)
    return jsonResponse({ ok: true, outline, cached: false, ai, warning })
  }
  try {
    const outline = await videoOutlineBuildForRecord(record, { deep: body.deep === true })
    await videoOutlineEnrichWithAI(outline, record, { force: true })
    store.items[id] = outline
    saveVideoOutlines(store)
    return jsonResponse({ ok: true, outline, cached: false, outdated: false, ai: outline.ai_summary })
  } catch (error) {
    return jsonResponse({
      ok: false,
      error: `生成章节要点失败：${error && error.message ? error.message : String(error)}`,
    }, 502)
  }
}


function normalizeVibeLesson(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = String(raw.id || '').trim()
  const title = String(raw.title || '').trim()
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .map((step, index) => {
      if (!step || typeof step !== 'object') return null
      const body = String(step.body || '').trim()
      if (!body) return null
      return {
        kicker: String(step.kicker || `第 ${index + 1} 步`).trim(),
        title: String(step.title || `第 ${index + 1} 步`).trim(),
        body,
        aside: String(step.aside || '').trim(),
        takeaway: String(step.takeaway || '').trim(),
        visual: step.visual && typeof step.visual === 'object' ? step.visual : { type: 'flow', nodes: [] },
      }
    })
    .filter(Boolean)
  if (!id || !title || !steps.length) return null
  const keyPoints = (Array.isArray(raw.keyPoints) ? raw.keyPoints : [])
    .map((point) => {
      if (!point || typeof point !== 'object') return null
      const label = String(point.label || '').trim()
      const words = (Array.isArray(point.words) ? point.words : [])
        .map((word) => String(word || '').trim())
        .filter(Boolean)
      if (!label || !words.length) return null
      return { label, words, hint: String(point.hint || '').trim() }
    })
    .filter(Boolean)
  return {
    id,
    subject: String(raw.subject || '未分类').trim() || '未分类',
    title,
    subtitle: String(raw.subtitle || '').trim(),
    accent: String(raw.accent || '#8b7cff').trim(),
    goal: String(raw.goal || '').trim(),
    steps,
    keyPoints,
  }
}

/** 可视化微课：只读 05-工具\可视化课程\*.json，不开放任意路径。 */
function handleVibeLessonsRequest() {
  let names = []
  try {
    names = fs.readdirSync(VIBE_DIR)
      .filter((name) => name.toLowerCase().endsWith('.json'))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
  } catch (error) {
    return jsonResponse({
      ok: false,
      error: `读取可视化课程目录失败：${error && error.message ? error.message : error}`,
    }, 500)
  }
  const lessons = []
  const errors = []
  for (const name of names) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(VIBE_DIR, name), 'utf8'))
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.lessons) ? parsed.lessons : [])
      if (!list.length) {
        errors.push(`${name}: 缺少 lessons 数组`)
        continue
      }
      for (const item of list) {
        const lesson = normalizeVibeLesson(item)
        if (lesson) lessons.push(lesson)
        else errors.push(`${name}: 有课程缺少 id/title/body`)
      }
    } catch (error) {
      errors.push(`${name}: ${error && error.message ? error.message : error}`)
    }
  }
  return jsonResponse({ ok: true, lessons, errors })
}

function handleAssetRequest(request) {
  let rel = ''
  try { rel = new URL(request.url).searchParams.get('path') || '' } catch { /* 空路径 */ }
  const assetRoot = path.resolve(IMPORT_ASSET_DIR)
  const abs = path.resolve(WORKBENCH_ROOT, rel)
  const inside = path.relative(assetRoot, abs)
  if (!rel || !inside || inside.startsWith('..') || path.isAbsolute(inside)) {
    return new Response('not found', { status: 404 })
  }
  try {
    return fileResponse(fs.readFileSync(abs), abs)
  } catch {
    return new Response('not found', { status: 404 })
  }
}

const IMPORT_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.md', '.markdown', '.txt'])
let importWrite = Promise.resolve()

/** 导入 PDF/图片/文本：原件放 06-笔记\\导入资料，生成的 Markdown 放 06-笔记\\导入。 */
function handleImportRequest(request) {
  const task = importWrite.then(async () => {
    let url
    try { url = new URL(request.url) } catch {
      return jsonResponse({ ok: false, error: '请求 URL 无效' }, 400)
    }
    const originalName = String(url.searchParams.get('name') || '').trim()
    const ext = path.extname(originalName).toLowerCase()
    if (!originalName || !IMPORT_EXTENSIONS.has(ext)) {
      return jsonResponse({
        ok: false,
        error: '暂支持 PDF、PNG/JPG/WEBP/GIF/BMP 图片，以及 MD/TXT 文本',
      }, 400)
    }
    let buffer
    try {
      buffer = Buffer.from(await request.arrayBuffer())
    } catch (error) {
      return jsonResponse({ ok: false, error: `读取文件失败：${error && error.message ? error.message : error}` }, 400)
    }
    if (!buffer.length) return jsonResponse({ ok: false, error: '文件为空' }, 400)
    if (buffer.length > 50 * 1024 * 1024) return jsonResponse({ ok: false, error: '单个文件不能超过 50 MB' }, 413)

    fs.mkdirSync(NOTES_IMPORT_DIR, { recursive: true })
    fs.mkdirSync(IMPORT_ASSET_DIR, { recursive: true })
    const stamp = `${stampNow()}-${Math.random().toString(16).slice(2, 6)}`
    const safe = safeFileName(originalName)
    const title = path.basename(originalName, path.extname(originalName)).trim() || '导入文件'
    const subject = String(url.searchParams.get('subject') || '').trim() || '未分类'
    const kind = ext === '.pdf' ? 'pdf' : ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext) ? 'image' : ext === '.md' || ext === '.markdown' ? 'markdown' : 'text'
    const noteName = `${stamp}-${safe.replace(/\.(md|markdown|txt)$/i, '')}.md`
    const notePath = path.join(NOTES_IMPORT_DIR, noteName)
    let body
    let attachment = ''

    if (kind === 'markdown') {
      const source = buffer.toString('utf8')
      body = source.startsWith('---\n')
        ? source
        : `---\ntitle: ${yamlValue(title)}\nsubject: ${yamlValue(subject)}\ntype: "导入文件"\ntags: ["导入", "Markdown"]\n---\n\n${source}`
    } else if (kind === 'text') {
      body = `---\ntitle: ${yamlValue(title)}\nsubject: ${yamlValue(subject)}\ntype: "导入文件"\ntags: ["导入", "TXT"]\n---\n\n# ${title}\n\n${buffer.toString('utf8')}\n`
    } else {
      const assetName = `${stamp}-${safe}`
      const assetPath = path.join(IMPORT_ASSET_DIR, assetName)
      fs.writeFileSync(assetPath, buffer)
      attachment = path.relative(WORKBENCH_ROOT, assetPath).replace(/\\/g, '/')
      const desc = kind === 'pdf' ? 'PDF 原文已导入，可在下方预览或用新窗口打开。' : '图片已导入，可在下方预览原图。'
      body = `---\ntitle: ${yamlValue(title)}\nsubject: ${yamlValue(subject)}\ntype: "导入文件"\ntags: ["导入", "${kind === 'pdf' ? 'PDF' : '图片'}"]\nattachment: ${yamlValue(attachment)}\nattachment_name: ${yamlValue(originalName)}\nattachment_kind: "${kind}"\nattachment_size: ${buffer.length}\n---\n\n# ${title}\n\n${desc}\n\n- 原始文件：${originalName}\n- 文件大小：${Math.round(buffer.length / 1024)} KB\n`
    }
    fs.writeFileSync(notePath, body, 'utf8')
    notesCache = { at: 0, data: notesCache.data, error: null }
    await refreshNotes(true)
    return jsonResponse({
      ok: true,
      message: `已导入 ${originalName}`,
      note_id: path.relative(WORKBENCH_ROOT, notePath).replace(/\\/g, '/'),
      attachment,
    })
  })
  importWrite = task.catch(() => {})
  return task
}

/** 学习资源：思维导图、仿真图、题库/计算题/公式卡/驾驶舱的只读索引。 */
function naturalCompare(a, b) {
  return String(a).localeCompare(String(b), 'zh-Hans-CN', { numeric: true, sensitivity: 'base' })
}

function resourcePath(abs) {
  return path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')
}

function mindmapCategory(group, order, title) {
  if (group === '仿真实验') return '仿真实验'
  if (group === '全流程') return '全流程'
  if (group === '测控基础') {
    if (/传感器/.test(title)) return '传感器'
    if (/误差/.test(title)) return '误差与不确定度'
    if (/信号/.test(title)) return '信号与采集'
    return '测控总览'
  }
  const n = Number.parseInt(order, 10)
  if (!Number.isFinite(n) || n === 0) return '总览'
  if (n <= 2) return '基础与建模'
  if (n <= 4) return '系统分析'
  if (n <= 7) return '频域与校正'
  return '离散与非线性'
}

const MINDMAP_CATEGORY_RANK = {
  全流程: 0,
  总览: 1,
  基础与建模: 2,
  系统分析: 3,
  频域与校正: 4,
  离散与非线性: 5,
  测控总览: 6,
  传感器: 7,
  误差与不确定度: 8,
  信号与采集: 9,
  仿真实验: 99,
}

/** 把 Mermaid mindmap 的节点标题清洗成纯文本（去掉形状、图标和加粗标记）。 */
function cleanMindmapLabel(raw) {
  let value = String(raw || '')
    .replace(/\s*::icon\([^)]*\)/g, '')
    .replace(/\s*:::[\w-]+/g, '')
    .trim()
  value = value.replace(/^root\s*(?=\()/i, '')
  const wrappers = [
    [/^\(\((.*)\)\)$/s, '$1'],
    [/^\{\{(.*)\}\}$/s, '$1'],
    [/^\[(.*)\]$/s, '$1'],
    [/^\((.*)\)$/s, '$1'],
    [/^>(.*)\]$/s, '$1'],
    [/^\{(.*)\}$/s, '$1'],
  ]
  let changed = true
  while (changed) {
    changed = false
    for (const [pattern, replacement] of wrappers) {
      const next = value.replace(pattern, replacement)
      if (next !== value) { value = next; changed = true }
    }
  }
  return value
    .replace(/\*\*/g, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 从 Mermaid mindmap 的缩进解析出可折叠大纲，供右侧栏在窄宽度下阅读。 */
function parseMermaidOutline(text) {
  const lines = String(text || '').split(/\r?\n/)
  let start = -1
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*mindmap\s*$/.test(lines[i])) { start = i; break }
  }
  if (start < 0) return null
  const stack = []
  let root = null
  let nodeCount = 0
  let depth = 0
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*```/.test(line)) break
    if (!line.trim() || /^\s*%%/.test(line)) continue
    if (/^\s*(classDef|style|subgraph|direction)\b/.test(line)) continue
    const indentText = (line.match(/^[ \t]*/) || [''])[0].replace(/\t/g, '    ')
    const indent = indentText.length
    const label = cleanMindmapLabel(line.trim())
    if (!label) continue
    const node = { text: label, children: [] }
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()
    if (!stack.length) {
      if (!root) root = node
      else root.children.push(node)
    } else {
      stack[stack.length - 1].node.children.push(node)
    }
    stack.push({ indent, node })
    nodeCount += 1
    depth = Math.max(depth, stack.length)
  }
  if (!root) return null
  return { outline: root, nodeCount, depth, branches: root.children.length }
}

/** 读取同名 Markdown 源里的副标题、一级分支、章节名和完整大纲。 */
function readMindmapNotes(file) {
  const mdPath = file.replace(/\.png$/i, '.md')
  let text = ''
  try { text = fs.readFileSync(mdPath, 'utf8') } catch {
    return { subtitle: '', topics: [], source: '', chapter: '', outline: null, nodeCount: 0, depth: 0, branches: 0 }
  }
  const lines = String(text).split(/\r?\n/)
  const heading = (lines.find((line) => /^#\s+/.test(line)) || '').replace(/^#\s+/, '').trim()
  const subtitleLine = lines.find((line) => /^>\s*副标题[：:]\s*/.test(line))
  const subtitle = subtitleLine ? subtitleLine.replace(/^>\s*副标题[：:]\s*/, '').trim() : ''
  const parsed = parseMermaidOutline(text)
  const topics = parsed
    ? parsed.outline.children.map((child) => child.text).filter(Boolean).slice(0, 5)
    : []
  return {
    subtitle,
    topics,
    source: resourcePath(mdPath),
    chapter: heading,
    outline: parsed ? parsed.outline : null,
    nodeCount: parsed ? parsed.nodeCount : 0,
    depth: parsed ? parsed.depth : 0,
    branches: parsed ? parsed.branches : 0,
  }
}

function chartMeta(file, group) {
  const stem = path.basename(file).replace(/\.png$/i, '')
  const numbered = stem.match(/^(\d+)[-_](.+)$/)
  let title = numbered ? numbered[2] : stem
  if (!numbered && title.startsWith('思维导图-')) title = title.slice('思维导图-'.length)
  if (title === '思维导图') title = '总览'
  const order = numbered ? numbered[1] : ''
  const notes = readMindmapNotes(file)
  const category = mindmapCategory(group, order, title)
  let chapter = notes.chapter || ''
  if (group && chapter.startsWith(`${group} · `)) chapter = chapter.slice(group.length + 3)
  if (category && chapter.startsWith(`${category} · `)) chapter = chapter.slice(category.length + 3)
  if (chapter === title || chapter === category) chapter = ''
  return {
    group,
    order,
    title,
    category,
    categoryRank: MINDMAP_CATEGORY_RANK[category] ?? 50,
    chapter,
    subtitle: notes.subtitle || '',
    topics: notes.topics || [],
    source: notes.source || '',
    outline: notes.outline || null,
    nodeCount: notes.nodeCount || 0,
    depth: notes.depth || 0,
    branches: notes.branches || 0,
    path: resourcePath(file),
  }
}

function listPngResources(dir, group) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((item) => item.isFile() && /\.png$/i.test(item.name))
      .map((item) => chartMeta(path.join(dir, item.name), group))
      .sort((a, b) => {
        if (a.order && b.order) return naturalCompare(a.order, b.order)
        if (a.order) return -1
        if (b.order) return 1
        return naturalCompare(a.title, b.title)
      })
  } catch {
    return []
  }
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const source = String(text || '').replace(/\r\n/g, '\n')
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i]
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i += 1 }
      else if (ch === '"') quoted = false
      else field += ch
      continue
    }
    if (ch === '"') { quoted = true; continue }
    if (ch === ',') { row.push(field); field = ''; continue }
    if (ch === '\n') {
      row.push(field); field = ''
      if (row.some((cell) => String(cell).trim())) rows.push(row)
      row = []
      continue
    }
    field += ch
  }
  row.push(field)
  if (row.some((cell) => String(cell).trim())) rows.push(row)
  return rows
}

function readText(abs) {
  try { return fs.readFileSync(abs, 'utf8') } catch { return '' }
}

function parseQuizBank(toolsDir, quizMdText) {
  const titles = {}
  let nextChapter = 1
  for (const line of String(quizMdText || '').split(/\r?\n/)) {
    const matched = line.match(/^##\s*(?:第\s*(\d+)\s*章\s*)?(.+?)\s*（/)
    if (!matched) continue
    if (matched[1]) {
      const num = Number(matched[1])
      titles[num] = matched[2].trim()
      nextChapter = num + 1
    } else {
      while (titles[nextChapter]) nextChapter += 1
      titles[nextChapter] = matched[2].trim()
      nextChapter += 1
    }
  }
  const letters = ['A', 'B', 'C', 'D']
  const questions = []
  for (const raw of readText(path.join(toolsDir, '题库.tsv')).split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const cols = line.split('|').map((cell) => cell.trim())
    if (cols.length < 8) continue
    const chapter = Number(cols[0]) || 0
    const options = cols.slice(2, 6).map((text, idx) => ({ key: letters[idx], text }))
    const answerIndex = Math.max(0, letters.indexOf(String(cols[6] || 'A').toUpperCase()))
    questions.push({
      id: `q-${questions.length + 1}`,
      chapter,
      chapterTitle: titles[chapter] || `第${chapter}章`,
      question: cols[1],
      options,
      answerIndex,
      explanation: cols[7] || '',
    })
  }
  const chapters = []
  for (const question of questions) {
    if (chapters.some((item) => item.chapter === question.chapter)) continue
    chapters.push({
      chapter: question.chapter,
      title: question.chapterTitle,
      count: questions.filter((item) => item.chapter === question.chapter).length,
    })
  }
  chapters.sort((a, b) => a.chapter - b.chapter)
  return { chapters, questions }
}

function handleResourcesRequest() {
  const maps = []
  const fullMap = path.join(WORKBENCH_ROOT, '00-规划', '全流程思维导图.png')
  if (fs.existsSync(fullMap)) maps.push(chartMeta(fullMap, '全流程'))
  maps.push(...listPngResources(path.join(WORKBENCH_ROOT, '01-自动控制原理', '思维导图'), '自动控制原理'))
  maps.push(...listPngResources(path.join(WORKBENCH_ROOT, '03-测控基础'), '测控基础'))
  const simulations = listPngResources(path.join(WORKBENCH_ROOT, '02-仿真实验', 'out'), '仿真实验')
    .map((item) => {
      const names = {
        '01_step_response': '阶跃响应',
        '02_pid_tuning': 'PID 调参',
        '03_bode_margins': 'Bode 裕度',
        '04_root_locus': '根轨迹',
        '05_state_space': '状态空间',
        '06_discretization': '离散化',
      }
      return { ...item, title: names[item.path.split('/').pop().replace(/\.png$/i, '')] || item.title }
    })
  const quizPath = path.join(WORKBENCH_ROOT, '05-工具', '题库.md')
  const calcPath = path.join(WORKBENCH_ROOT, '05-工具', '计算题.md')
  const formulaPath = path.join(WORKBENCH_ROOT, '05-工具', '公式卡片.csv')
  const quizText = readText(quizPath)
  const calcText = readText(calcPath)
  const formulaRows = parseCsv(readText(formulaPath))
  const quizCount = Number((quizText.match(/共\s*(\d+)\s*题/) || [])[1]) || (quizText.match(/^\*\*\d+\.\*\*/gm) || []).length
  const calcCount = Number((calcText.match(/共\s*(\d+)\s*道/) || [])[1]) || (calcText.match(/^##\s*题\s*\d+/gm) || []).length
  const quizBank = parseQuizBank(path.join(WORKBENCH_ROOT, '05-工具'), quizText)
  const docBase = [
    { id: 'quiz', title: '自测题库', kind: 'markdown', path: resourcePath(quizPath), meta: `${quizCount} 题 · 按章分组 · 可在线自测`, hint: '上方直接作答，或看完整题面' },
    { id: 'calc', title: '计算题', kind: 'markdown', path: resourcePath(calcPath), meta: `${calcCount} 道 · 含详解`, hint: '先手写步骤，再展开答案' },
    { id: 'formula', title: '公式卡片', kind: 'formula', path: resourcePath(formulaPath), meta: `${Math.max(0, formulaRows.length - 1)} 张 · Anki CSV`, hint: '碎片时间背公式' },
    { id: 'cockpit', title: '学习驾驶舱', kind: 'html', path: resourcePath(path.join(WORKBENCH_ROOT, '05-工具', '学习驾驶舱.html')), meta: '8 页 · 总览/导图/自测/诊断', hint: '完整的手工看板与自测入口' },
    { id: 'diagnose', title: '学习诊断', kind: 'note', path: '', meta: '读学习档案 → 薄弱章', hint: 'python 05-工具\\诊断.py --file 学习档案.json' },
  ]
  return jsonResponse({
    ok: true,
    stats: {
      mindmaps: maps.length,
      simulations: simulations.length,
      quiz: quizCount,
      calculations: calcCount,
      formulas: Math.max(0, formulaRows.length - 1),
    },
    mindmaps: maps,
    simulations,
    quiz: quizBank,
    docs: docBase,
    formulaRows: formulaRows.slice(1).map((row) => ({
      front: row[0] || '',
      back: row[1] || '',
      tag: row[2] || '',
    })),
  })
}

const RESOURCE_FILES = new Set([
  '00-规划/全流程思维导图.png',
  '00-规划/全流程思维导图.md',
  '05-工具/题库.md',
  '05-工具/计算题.md',
  '05-工具/公式卡片.csv',
  '05-工具/学习驾驶舱.html',
])

function isAllowedResource(rel) {
  const p = String(rel || '').replace(/\\/g, '/')
  if (!p || p.startsWith('..') || p.includes('\0')) return false
  if (RESOURCE_FILES.has(p)) return true
  if (p.startsWith('01-自动控制原理/思维导图/') && /\.(png|md)$/i.test(p)) return true
  if (p.startsWith('03-测控基础/') && /(^|\/)思维导图.*\.(png|md)$/i.test(p)) return true
  if (p.startsWith('02-仿真实验/out/') && /\.png$/i.test(p)) return true
  if (p.startsWith('06-笔记/详解/') && /\.(html|png|jpe?g|svg|webp|gif)$/i.test(p)) return true
  if (p.startsWith('06-笔记/试卷/解析/') && /\.html$/i.test(p)) return true
  return false
}

function resourceMime(name) {
  return {
    '.png': 'image/png',
    '.md': 'text/markdown; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
  }[path.extname(String(name || '')).toLowerCase()] || 'application/octet-stream'
}

function handleResourceFileRequest(request) {
  let rel = ''
  try { rel = new URL(request.url).searchParams.get('path') || '' } catch { /* 空路径 */ }
  if (!isAllowedResource(rel)) return new Response('not found', { status: 404 })
  const abs = path.resolve(WORKBENCH_ROOT, rel)
  const root = path.resolve(WORKBENCH_ROOT)
  const inside = path.relative(root, abs)
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return new Response('not found', { status: 404 })
  try {
    const buffer = fs.readFileSync(abs)
    return new Response(buffer, {
      status: 200,
      headers: {
        'content-type': resourceMime(abs),
        'content-length': String(buffer.length),
        'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(path.basename(abs))}`,
        'cache-control': 'no-store',
      },
    })
  } catch {
    return new Response('not found', { status: 404 })
  }
}

const PAPER_MAX_CONTENT = 300000
const PAPER_SECTION_RE = /(选择题|填空题|判断题|简答题|计算题|分析题|证明题|解答题|综合题|应用题|问答题)/
const PAPER_QUESTION_TYPES = {
  选择题: 'choice',
  填空题: 'fill',
  判断题: 'judge',
  简答题: 'short',
  计算题: 'calculation',
  分析题: 'analysis',
  证明题: 'proof',
  解答题: 'calculation',
  综合题: 'comprehensive',
  应用题: 'application',
  问答题: 'short',
}

function paperCleanText(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
}

function paperShortText(value, max = 80) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1)).trim()}…`
}

function paperNormTags(value) {
  const raw = Array.isArray(value) ? value : String(value || '').split(/[,，;；|\n]+/)
  const out = []
  for (const item of raw) {
    const tag = String(item || '').replace(/\s+/g, ' ').trim().slice(0, 24)
    if (tag && !out.includes(tag)) out.push(tag)
    if (out.length >= 12) break
  }
  return out
}

function paperNewId() {
  return `paper-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`
}

function paperSafeId(value) {
  const id = String(value || '').trim()
  return /^paper-[a-z0-9-]{6,40}$/.test(id) ? id : ''
}

function paperQuestionStart(line) {
  let s = String(line || '').trim()
  if (!s) return null
  s = s.replace(/^#{1,6}\s*/, '').trim()
  s = s.replace(/^\*\*\s*(\d{1,3})\s*[.．、)）:：]\s*\*\*\s*/, '$1. ')
  s = s.replace(/^(\d{1,3})\s*[.．、)）:：]\s*\*\*\s*/, '$1. ')
  const hasPrefix = /^\d{1,3}\s*[.．、)）:：]/.test(s) || /^第\s*\d{1,3}\s*题/.test(s) || /^题\s*\d{1,3}\b/.test(s)
  if (!hasPrefix) return null
  const match = /^(?:第\s*)?(\d{1,3})\s*(?:题)?\s*[.．、)）:：]?\s*(.*)$/.exec(s)
  if (!match) return null
  return { number: Number(match[1]), rest: String(match[2] || '').trim() }
}

function paperIsSectionHeading(line) {
  const raw = String(line || '').trim()
  if (!raw) return false
  const marked = /^#{1,6}\s*/.test(raw) || /^[一二三四五六七八九十]+\s*[、.．]\s*/.test(raw)
  if (!marked) return false
  const text = raw
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '')
    .trim()
  if (!text || text.length > 40) return false
  return PAPER_SECTION_RE.test(text)
}

function paperSectionType(text) {
  const match = PAPER_SECTION_RE.exec(String(text || ''))
  return match ? (PAPER_QUESTION_TYPES[match[1]] || 'question') : ''
}

function paperQuestionType(sectionText, options) {
  if (Array.isArray(options) && options.length >= 2) return 'choice'
  return paperSectionType(sectionText) || 'question'
}

function paperAnswerMarker(line) {
  const match = /^\s*(?:【\s*(答案|参考答案|解析|分析|详解|解|解答|思路)\s*】|(答案|参考答案|解析|分析|详解|解|解答|思路)\s*[:：])\s*(.*)$/.exec(String(line || ''))
  if (!match) return null
  const label = match[1] || match[2] || ''
  const kind = /解析|分析|详解|解答|思路|^解$/.test(label) ? 'analysis' : 'answer'
  return { kind, text: String(match[3] || '').trim() }
}

function paperParseOptions(line) {
  const normalized = String(line || '').trim().replace(/^[-*+]\s+/, '')
  if (!/^[A-H]\s*[.．、)）]/.test(normalized)) return []
  const parts = normalized.split(/(?=(?:^|\s)[A-H]\s*[.．、)）])/).map((item) => item.trim()).filter(Boolean)
  const out = []
  for (const part of parts) {
    const match = /^([A-H])\s*[.．、)）]\s*(.*)$/.exec(part)
    if (match) out.push({ key: match[1], text: match[2].trim() })
  }
  return out
}

function paperSplitMainAndAnswers(content, answerContent) {
  const lines = paperCleanText(content).split('\n')
  let cut = -1
  for (let index = 0; index < lines.length; index += 1) {
    const stripped = lines[index].trim()
      .replace(/^#{1,6}\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '')
      .trim()
    const isAnswerHeading = /^(?:参考答案|答案与解析|答案及解析|参考答案与解析|答案解析|答案|解析)\s*[:：]?$/.test(stripped)
      || /^(?:参考答案|答案与解析|答案及解析|参考答案与解析|答案解析)\s*[:：]\s*\S/.test(stripped)
    if (isAnswerHeading) {
      cut = index
      break
    }
  }
  const questionText = cut >= 0 ? lines.slice(0, cut).join('\n') : lines.join('\n')
  const answerParts = []
  if (cut >= 0) answerParts.push(lines.slice(cut + 1).join('\n'))
  const extra = paperCleanText(answerContent)
  if (extra) answerParts.push(extra)
  return { questionText, answerText: answerParts.join('\n\n').trim() }
}

function paperParseAnswerSection(text) {
  const answerMap = new Map()
  const analysisMap = new Map()
  const lines = paperCleanText(text).split('\n')
  let current = null
  let targetMap = answerMap
  let globalMode = 'answer'
  const markerGlobalRe = /^(?:#{1,6}\s*)?(?:详细解析|答案解析|解析与答案|解析部分|解析)\s*[:：]?\s*$/
  const startRe = /^(\d{1,3})\s*(?:题)?\s*[.．、)）:：]\s*(.*)$/
  const looseStartRe = /^(\d{1,3})\s+([A-Ha-h√×✓✗对错正确错误].*)$/

  const pushEntry = (num, text) => {
    if (!Number.isInteger(num) || num < 1 || num > 999) return
    const map = globalMode === 'analysis' ? analysisMap : answerMap
    const entry = { rawLines: [], analysisLines: [], mode: globalMode === 'analysis' ? 'analysis' : 'answer' }
    if (String(text || '').trim()) entry.rawLines.push(String(text).trim())
    map.set(num, entry)
    current = { num, entry, map, mode: entry.mode }
  }

  for (let rawLine of lines) {
    let line = String(rawLine || '').trim()
    if (!line) continue
    const headingClean = line.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '').trim()
    if (markerGlobalRe.test(headingClean)) {
      globalMode = 'analysis'
      targetMap = analysisMap
      current = null
      continue
    }
    // 一行多个答案：1. B 2. C 3. A
    const multiStarts = line.match(/(?:^|\s)\d{1,3}\s*[.．、)）]\s*/g)
    if (multiStarts && multiStarts.length > 1 && !/^\d{1,3}\s*[-—~～至]/.test(line)) {
      const pieces = line.split(/(?=\s*\d{1,3}\s*[.．、)）]\s*)/).map((item) => item.trim()).filter(Boolean)
      for (const piece of pieces) {
        const mm = startRe.exec(piece)
        if (mm) pushEntry(Number(mm[1]), mm[2])
      }
      continue
    }
    // 1-5 BCDAB 紧凑答案
    const compact = /^(\d{1,3})\s*[-—~～至]\s*(\d{1,3})\s*[:：]?\s*([A-Ha-h]{2,})$/.exec(line)
    if (compact) {
      const from = Number(compact[1])
      const to = Number(compact[2])
      const letters = compact[3]
      if (from >= 1 && from <= to && letters.length === to - from + 1) {
        for (let i = 0; i < letters.length; i += 1) {
          const map = globalMode === 'analysis' ? analysisMap : answerMap
          map.set(from + i, {
            rawLines: globalMode === 'analysis' ? [] : [letters[i].toUpperCase()],
            analysisLines: globalMode === 'analysis' ? [letters[i]] : [],
            mode: 'answer',
          })
        }
        current = null
        continue
      }
    }
    const marker = paperAnswerMarker(line)
    if (marker && !startRe.test(line)) {
      if (current) {
        current.mode = marker.kind === 'analysis' ? 'analysis' : 'answer'
        if (marker.text) {
          if (current.mode === 'analysis') current.entry.analysisLines.push(marker.text)
          else current.entry.rawLines.push(marker.text)
        }
      }
      continue
    }
    let match = startRe.exec(line)
    if (!match) match = looseStartRe.exec(line)
    if (match) {
      const num = Number(match[1])
      if (num >= 1 && num <= 999) {
        pushEntry(num, match[2] || '')
        continue
      }
    }
    if (current) {
      if (current.mode === 'analysis') current.entry.analysisLines.push(line)
      else current.entry.rawLines.push(line)
    }
  }
  return { answerMap, analysisMap }
}

function paperSplitAnswer(rawAnswer, type, explicitAnalysis) {
  let answer = paperCleanText(rawAnswer)
  let analysis = paperCleanText(explicitAnalysis)
  answer = answer.replace(/^(?:答案|参考答案)\s*[:：]\s*/, '').trim()
  const markerRe = /(?:【\s*(?:解析|分析|详解|解答|思路)\s*】|(?:^|[\n\r]|\s)(?:解析|分析|详解|解答|思路)\s*[:：])/m
  const inlineMarker = markerRe.exec(answer)
  if (inlineMarker) {
    const before = answer.slice(0, inlineMarker.index).trim()
    const after = answer.slice(inlineMarker.index + inlineMarker[0].length).trim()
    if (before) answer = before
    if (after) analysis = analysis ? `${after}\n${analysis}` : after
  }
  let lines = answer.split('\n').map((item) => item.trim()).filter(Boolean)
  if (lines.length > 1) {
    const first = lines[0]
    if (/^(?:解|证明|答)\s*[:：]?$/.test(first)) {
      if (!analysis) analysis = lines.slice(1).join('\n')
      answer = '见解题步骤'
    } else if (first.length <= 120 && !/^(?:解|证明|答)\s*[:：]/.test(first)) {
      answer = first
      const rest = lines.slice(1).join('\n')
      if (rest) analysis = analysis ? `${rest}\n${analysis}` : rest
    }
  }
  lines = answer.split('\n').map((item) => item.trim()).filter(Boolean)
  answer = lines.join('\n').trim()
  if (type === 'choice') {
    const letterMatch = /^([A-H])(?=$|[\s,，、.。;；:：)）])([\s\S]*)$/.exec(answer)
    if (letterMatch) {
      answer = letterMatch[1]
      const rest = letterMatch[2].replace(/^[\s,，、.。;；:：)）]+/, '').trim()
      if (rest) analysis = analysis ? `${rest}\n${analysis}` : rest
    } else if (/^[A-H]/.test(answer)) {
      const rest = answer.slice(1).replace(/^[\s,，、.。;；:：)）]+/, '').trim()
      answer = answer.slice(0, 1)
      if (rest) analysis = analysis ? `${rest}\n${analysis}` : rest
    }
  } else if (type === 'judge') {
    const judge = answer.replace(/\s+/g, '')
    if (/^(对|正确|√|✓|true|t)$/i.test(judge)) answer = '正确'
    else if (/^(错|错误|×|✗|false|f)$/i.test(judge)) answer = '错误'
  }
  return { answer: answer.trim(), analysis: analysis.trim() }
}

function paperParsePaper(content, answerContent = '') {
  const { questionText, answerText } = paperSplitMainAndAnswers(content, answerContent)
  const { answerMap, analysisMap } = paperParseAnswerSection(answerText)
  const rawQuestions = []
  let sectionTitle = ''
  let current = null
  const lines = questionText.split('\n')
  for (const rawLine of lines) {
    const line = String(rawLine || '').replace(/\r$/, '')
    const trimmed = line.trim()
    if (!trimmed) {
      if (current && current.mode === 'stem' && current.stemLines.length && current.stemLines[current.stemLines.length - 1] !== '') current.stemLines.push('')
      continue
    }
    if (paperIsSectionHeading(trimmed)) {
      sectionTitle = trimmed.replace(/^#{1,6}\s*/, '').replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '').trim()
      current = null
      continue
    }
    const start = paperQuestionStart(trimmed)
    if (start) {
      current = {
        number: start.number,
        section: sectionTitle,
        stemLines: start.rest ? [start.rest] : [],
        optionLines: [],
        answerLines: [],
        analysisLines: [],
        mode: start.rest ? 'stem' : 'stem',
      }
      rawQuestions.push(current)
      continue
    }
    if (!current) continue
    const marker = paperAnswerMarker(trimmed)
    if (marker) {
      current.mode = marker.kind === 'analysis' ? 'analysis' : 'answer'
      if (marker.text) {
        if (marker.kind === 'analysis') current.analysisLines.push(marker.text)
        else current.answerLines.push(marker.text)
      }
      continue
    }
    if (current.mode === 'answer') {
      current.answerLines.push(trimmed)
      continue
    }
    if (current.mode === 'analysis') {
      current.analysisLines.push(trimmed)
      continue
    }
    const options = paperParseOptions(trimmed)
    if (options.length) {
      current.optionLines.push(...options)
      current.mode = 'options'
      continue
    }
    if (current.mode === 'options' && current.optionLines.length) {
      const last = current.optionLines[current.optionLines.length - 1]
      last.text = `${last.text} ${trimmed}`.trim()
      continue
    }
    current.stemLines.push(trimmed)
  }

  const questions = []
  for (const raw of rawQuestions) {
    const options = raw.optionLines.map((item) => ({ key: item.key, text: item.text }))
    const type = paperQuestionType(raw.section, options)
    const mapEntry = answerMap.get(raw.number)
    const analysisEntry = analysisMap.get(raw.number)
    const rawAnswer = raw.answerLines.length
      ? raw.answerLines.join('\n')
      : (mapEntry ? [
          ...(mapEntry.rawLines || []),
          ...(mapEntry.analysisLines || []),
        ].join('\n') : '')
    const explicitAnalysis = raw.analysisLines.length
      ? raw.analysisLines.join('\n')
      : (mapEntry && mapEntry.analysisLines && mapEntry.analysisLines.length
        ? mapEntry.analysisLines.join('\n')
        : (analysisEntry ? [...(analysisEntry.rawLines || []), ...(analysisEntry.analysisLines || [])].join('\n') : ''))
    const split = paperSplitAnswer(rawAnswer, type, explicitAnalysis)
    const stem = raw.stemLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    questions.push({
      number: raw.number,
      section: raw.section,
      type,
      stem,
      options,
      answer: split.answer,
      analysis: split.analysis,
    })
  }
  questions.sort((a, b) => a.number - b.number)
  return { questions, answerText }
}

function paperStatsFromParsed(parsed) {
  const questions = Array.isArray(parsed && parsed.questions) ? parsed.questions : []
  const missing = questions.filter((item) => !String(item.answer || '').trim()).map((item) => item.number)
  return {
    question_count: questions.length,
    answered_count: questions.length - missing.length,
    analysis_count: questions.filter((item) => String(item.analysis || '').trim()).length,
    missing_numbers: missing,
  }
}

/** 把解析正文整理成详解.py 能识别的编号步骤；已有编号时保持原样。 */
function paperAnalysisStepText(analysis) {
  const lines = String(analysis || '').replace(/\r\n/g, '\n').split('\n')
  if (lines.some((line) => /^\s*(?:\d+\s*[.、）)]|[（(]\s*\d+\s*[）)]|[①-⑳])/.test(line))) return lines.join('\n').trim()
  const chunks = []
  let current = []
  for (const line of lines) {
    if (!line.trim()) {
      if (current.length) { chunks.push(current.join('\n').trim()); current = [] }
      continue
    }
    current.push(line.trim())
  }
  if (current.length) chunks.push(current.join('\n').trim())
  return chunks.filter(Boolean).map((chunk, index) => `${index + 1}. ${chunk}`).join('\n')
}

function paperAnalysisMarkdown(paper, parsed) {
  const questions = Array.isArray(parsed && parsed.questions) ? parsed.questions : []
  const stats = paperStatsFromParsed(parsed)
  const lines = [`# ${paper.title} · 解析`, '']
  lines.push(`> 科目：${paper.subject || '未分类'} · 生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })} · 共 ${stats.question_count} 题，${stats.answered_count} 题含答案，${stats.analysis_count} 题含解析`)
  if (!stats.answered_count) lines.push('> 原试卷未提供答案或解析：下面只整理题面与待补充项，不编造答案。')
  else if (stats.missing_numbers.length) lines.push(`> 第 ${stats.missing_numbers.join('、')} 题在原卷中未找到答案或解析，已标记待补充，不编造。`)
  if (paper.tags && paper.tags.length) lines.push(`> 标签：${paper.tags.join(' / ')}`)
  lines.push('')
  for (const question of questions) {
    const typeLabels = { choice: '选择题', fill: '填空题', judge: '判断题', short: '简答题', calculation: '计算题', analysis: '分析题', proof: '证明题', comprehensive: '综合题', application: '应用题', question: '题目' }
    const firstLine = String(question.stem || '').split('\n').map((item) => item.trim()).find(Boolean) || `${typeLabels[question.type] || '题目'} ${question.number}`
    lines.push(`## 题 ${question.number}：${paperShortText(firstLine, 48)}`)
    lines.push('')
    lines.push('### 题干')
    lines.push(question.stem || '（原卷未识别到题干）')
    lines.push('')
    if (question.options && question.options.length) {
      lines.push('### 选项')
      for (const option of question.options) lines.push(`- ${option.key}. ${option.text}`)
      lines.push('')
    }
    lines.push('### 答案')
    lines.push(question.answer || '（原卷未提供答案，待补充）')
    lines.push('')
    if (question.analysis) {
      lines.push('### 解题步骤')
      // 详解.py 只把带编号的「解题步骤」拆成步骤卡；单句/未编号的解析若原样写入会被当成答案前导而丢弃。
      lines.push(paperAnalysisStepText(question.analysis))
      lines.push('')
    }
    if (question.section) {
      lines.push('### 考点')
      lines.push(question.section)
      lines.push('')
    }
  }
  return lines.join('\n').trim() + '\n'
}

function normalizePaperRecord(item) {
  if (!item || typeof item !== 'object') return null
  const id = paperSafeId(item.id)
  if (!id) return null
  const content = paperCleanText(item.content)
  if (!content) return null
  const answerContent = paperCleanText(item.answer_content)
  const parsed = paperParsePaper(content, answerContent)
  const stats = paperStatsFromParsed(parsed)
  let analysis = null
  if (item.analysis && typeof item.analysis === 'object' && item.analysis.generated_at) {
    analysis = {
      generated_at: String(item.analysis.generated_at || ''),
      md_path: String(item.analysis.md_path || '').replace(/\\/g, '/'),
      html_path: String(item.analysis.html_path || '').replace(/\\/g, '/'),
      total: Number(item.analysis.total) || stats.question_count,
      answered: Number(item.analysis.answered) || stats.answered_count,
      missing: Array.isArray(item.analysis.missing) ? item.analysis.missing.map((n) => Number(n)).filter((n) => Number.isFinite(n)) : stats.missing_numbers,
      summary: Array.isArray(item.analysis.summary) ? item.analysis.summary : [],
      warning: String(item.analysis.warning || ''),
    }
  }
  return {
    id,
    title: paperShortText(String(item.title || '').trim() || '未命名试卷', 120),
    subject: paperShortText(String(item.subject || '').trim() || '未分类', 40),
    tags: paperNormTags(item.tags),
    content,
    answer_content: answerContent,
    created_at: String(item.created_at || ''),
    updated_at: String(item.updated_at || ''),
    stats,
    analysis,
  }
}

function readPaperLibrary() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(PAPERS_FILE, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') console.warn('[control-workbench] 读取试卷库失败：', error)
  }
  const papers = (Array.isArray(raw.papers) ? raw.papers : []).map(normalizePaperRecord).filter(Boolean)
  return { version: 1, updated_at: raw.updated_at || null, papers }
}

function savePaperLibrary(lib) {
  const next = {
    version: 1,
    updated_at: new Date().toISOString(),
    papers: (Array.isArray(lib.papers) ? lib.papers : []).map(normalizePaperRecord).filter(Boolean),
  }
  writeJsonAtomic(PAPERS_FILE, next)
  return next
}

function paperPublic(record) {
  if (!record) return null
  const out = { ...record }
  if (out.analysis && out.analysis.html_path) {
    out.analysis = { ...out.analysis, html_url: `${RESOURCE_ROUTE}?path=${encodeURIComponent(out.analysis.html_path)}` }
  } else if (out.analysis) {
    out.analysis = { ...out.analysis, html_url: '' }
  }
  return out
}

function paperAnalysisFileBase(id) {
  const safe = paperSafeId(id)
  return safe ? path.join(PAPERS_ANALYSIS_DIR, safe) : ''
}

function paperRemoveAnalysisFiles(record) {
  if (!record || !record.id) return
  const base = paperAnalysisFileBase(record.id)
  if (!base) return
  for (const ext of ['.html', '.md']) {
    try { fs.rmSync(`${base}${ext}`, { force: true }) } catch { /* ignore */ }
  }
}

async function handlePapersRequest(request) {
  let url
  try { url = new URL(request.url) } catch {
    return jsonResponse({ ok: false, error: '请求 URL 无效' }, 400)
  }
  if (request.method === 'GET') {
    const lib = readPaperLibrary()
    const id = paperSafeId(url.searchParams.get('id') || '')
    if (id) {
      const paper = lib.papers.find((item) => item.id === id)
      if (!paper) return jsonResponse({ ok: false, error: '找不到这份试卷' }, 404)
      return jsonResponse({ ok: true, paper: paperPublic(paper) })
    }
    return jsonResponse({
      ok: true,
      papers: lib.papers.map(paperPublic),
      storage: '05-工具/试卷库.json',
      root: '06-笔记/试卷/解析',
    })
  }
  if (request.method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET / POST' }, 405)
  let body
  try { body = await request.json() } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const action = String(body && body.action || '')
  const lib = readPaperLibrary()

  if (action === 'save') {
    const input = body && body.paper && typeof body.paper === 'object' ? body.paper : body
    const title = paperShortText(String(input && input.title || '').trim(), 120)
    const content = paperCleanText(input && input.content)
    const answerContent = paperCleanText(input && input.answer_content)
    if (!title) return jsonResponse({ ok: false, error: '请填写试卷标题' }, 400)
    if (!content) return jsonResponse({ ok: false, error: '请粘贴试卷题目内容' }, 400)
    if (content.length > PAPER_MAX_CONTENT) return jsonResponse({ ok: false, error: '试卷正文超过 300000 字，未保存' }, 413)
    const id = paperSafeId(input && input.id)
    const existing = id ? lib.papers.find((item) => item.id === id) : null
    if (id && !existing) return jsonResponse({ ok: false, error: '找不到要编辑的试卷' }, 404)
    const now = new Date().toISOString()
    const record = normalizePaperRecord({
      id: existing ? existing.id : paperNewId(),
      title,
      subject: paperShortText(String(input && input.subject || '').trim() || '未分类', 40),
      tags: paperNormTags(input && input.tags),
      content,
      answer_content: answerContent,
      created_at: existing ? existing.created_at : now,
      updated_at: now,
      analysis: null,
    })
    const changed = !existing || existing.content !== record.content || existing.answer_content !== record.answer_content
    if (existing && changed) paperRemoveAnalysisFiles(existing)
    let analysis = existing && !changed ? existing.analysis : null
    if (analysis && analysis.html_path) {
      // 解析文件仍然存在时才保留；文件被外部清理时要求重新生成。
      const htmlAbs = path.resolve(WORKBENCH_ROOT, analysis.html_path)
      if (!fs.existsSync(htmlAbs)) analysis = null
    }
    record.analysis = analysis || null
    if (existing) lib.papers = lib.papers.map((item) => (item.id === existing.id ? record : item))
    else lib.papers.unshift(record)
    savePaperLibrary(lib)
    return jsonResponse({
      ok: true,
      paper: paperPublic(record),
      message: existing ? '试卷已更新' : '试卷已保存',
    })
  }

  if (action === 'delete') {
    const id = paperSafeId(body && body.id)
    const existing = id ? lib.papers.find((item) => item.id === id) : null
    if (!existing) return jsonResponse({ ok: false, error: '找不到要删除的试卷' }, 404)
    paperRemoveAnalysisFiles(existing)
    lib.papers = lib.papers.filter((item) => item.id !== id)
    savePaperLibrary(lib)
    return jsonResponse({ ok: true, message: '试卷已删除' })
  }

  if (action === 'analyze') {
    const id = paperSafeId(body && body.id)
    const paper = id ? lib.papers.find((item) => item.id === id) : null
    if (!paper) return jsonResponse({ ok: false, error: '找不到这份试卷' }, 404)
    const parsed = paperParsePaper(paper.content, paper.answer_content)
    const stats = paperStatsFromParsed(parsed)
    if (!parsed.questions.length) {
      return jsonResponse({
        ok: false,
        error: '没有识别到题号。请用「1. 题目」「1、题目」或「## 题 1：标题」按题编号，再重新生成解析。',
      }, 400)
    }
    fs.mkdirSync(PAPERS_ANALYSIS_DIR, { recursive: true })
    const base = paperAnalysisFileBase(paper.id)
    const mdAbs = `${base}.md`
    const htmlAbs = `${base}.html`
    const markdown = paperAnalysisMarkdown(paper, parsed)
    fs.writeFileSync(mdAbs, markdown, 'utf8')
    let htmlPath = ''
    let warning = ''
    try {
      await runPythonScript(EXPLAIN_SCRIPT, [
        mdAbs,
        '--out', htmlAbs,
        '--title', `${paper.title} · 解析`,
        '--subject', paper.subject || '未分类',
      ], 8 * 1024 * 1024, 120000)
      if (fs.existsSync(htmlAbs) && fs.statSync(htmlAbs).size > 0) htmlPath = paperRelPath(htmlAbs)
      else warning = '解析 Markdown 已生成，但详解 HTML 没有产出文件'
    } catch (error) {
      warning = `解析 Markdown 已生成，但详解 HTML 生成失败：${error && error.message ? error.message : String(error)}`
      try { fs.rmSync(htmlAbs, { force: true }) } catch { /* ignore */ }
    }
    const generatedAt = new Date().toISOString()
    const summary = parsed.questions.map((question) => ({
      number: question.number,
      type: question.type,
      answer: paperShortText(question.answer || '', 120),
      has_analysis: Boolean(String(question.analysis || '').trim()),
      has_options: question.options.length > 0,
    }))
    const analysis = {
      generated_at: generatedAt,
      md_path: paperRelPath(mdAbs),
      html_path: htmlPath,
      total: stats.question_count,
      answered: stats.answered_count,
      missing: stats.missing_numbers,
      summary,
      warning,
    }
    paper.analysis = analysis
    paper.updated_at = generatedAt
    lib.papers = lib.papers.map((item) => (item.id === paper.id ? paper : item))
    savePaperLibrary(lib)
    let message
    if (!stats.answered_count) message = `已生成解析骨架：原卷未提供答案，${stats.question_count} 题待补充（未编造）`
    else if (stats.missing_numbers.length) message = `已生成解析：${stats.answered_count}/${stats.question_count} 题找到答案，第 ${stats.missing_numbers.join('、')} 题待补充（未编造）`
    else message = `已生成解析：${stats.question_count} 题全部找到答案${stats.analysis_count ? `，${stats.analysis_count} 题含解题步骤` : ''}`
    return jsonResponse({ ok: true, paper: paperPublic(paper), analysis, warning, message })
  }

  return jsonResponse({ ok: false, error: '不支持的试卷操作' }, 400)
}

function paperRelPath(abs) {
  return path.relative(WORKBENCH_ROOT, abs).replace(/\\/g, '/')
}

/** 按笔记 id 读正文；路径只取自笔记索引，且必须落在工作台目录内。 */
async function handleNoteContentRequest(request) {
  let id = ''
  try {
    id = new URL(request.url).searchParams.get('id') || ''
  } catch { /* URL 解析失败按空 id 处理 */ }
  const wanted = String(id).replace(/\\/g, '/')
  let note = (notesCache.data?.notes || []).find((item) => String(item.id).replace(/\\/g, '/') === wanted)
  // 错题本已从笔记索引独立出去，但仍允许通过同一个只读正文接口打开。
  if (!note && wanted === WRONG_BOOK_ID) {
    note = {
      id: WRONG_BOOK_ID,
      title: '错题本',
      subject: '自动控制原理',
      type: '错题',
      updated: '',
      path: '01-自动控制原理\\错题本.md',
    }
  }
  // 索引可能比磁盘旧；找不到时强制重扫一次再试。
  if (!note) {
    try { await refreshNotes(true) } catch { /* 重扫失败按原结果返回 */ }
    note = (notesCache.data?.notes || []).find((item) => String(item.id).replace(/\\/g, '/') === wanted)
  }
  if (!note) {
    return jsonResponse({ ok: false, error: '找不到这篇笔记，请先刷新笔记索引' }, 404)
  }
  const root = path.resolve(WORKBENCH_ROOT)
  const abs = path.resolve(root, String(note.path || ''))
  const rel = path.relative(root, abs)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !/\.md$/i.test(abs)) {
    return jsonResponse({ ok: false, error: '笔记路径不在工作台内' }, 400)
  }
  try {
    const content = fs.readFileSync(abs, 'utf8')
    const frontmatter = readFrontmatter(content)
    return jsonResponse({
      ok: true,
      id: note.id,
      title: note.title,
      subject: note.subject,
      type: note.type,
      updated: note.updated,
      path: rel.replace(/\\/g, '/'),
      attachment: frontmatter.attachment || '',
      attachment_name: frontmatter.attachment_name || '',
      attachment_kind: frontmatter.attachment_kind || '',
      attachment_size: Number(frontmatter.attachment_size) || 0,
      content: stripFrontmatter(content),
    })
  } catch (error) {
    return jsonResponse({
      ok: false,
      error: error && error.message ? error.message : String(error),
    }, 404)
  }
}

/** 把错题本正文写回唯一正本；只允许这一条路径，且要求保留标题和记录表小节。 */
async function handleWrongBookSaveRequest(request) {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: '只支持 POST' }, 405)
  }
  let body
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
  }
  const content = String(body?.content ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/^\uFEFF/, '')
    .replace(/^\n+/, '')
  if (!content.trim()) return jsonResponse({ ok: false, error: '错题本正文不能为空' }, 400)
  if (!content.startsWith('# 错题本')) {
    return jsonResponse({ ok: false, error: '保存内容需要保留「# 错题本」标题' }, 400)
  }
  if (!content.includes('## 记录表')) {
    return jsonResponse({ ok: false, error: '保存内容需要保留「## 记录表」小节' }, 400)
  }
  if (Buffer.byteLength(content, 'utf8') > 512 * 1024) {
    return jsonResponse({ ok: false, error: '错题本正文超过 512 KB，未保存' }, 413)
  }

  const root = path.resolve(WORKBENCH_ROOT)
  const abs = path.resolve(root, '01-自动控制原理', '错题本.md')
  const rel = path.relative(root, abs)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return jsonResponse({ ok: false, error: '错题本路径不在工作台内' }, 400)
  }

  let prefix = ''
  try {
    const old = fs.readFileSync(abs, 'utf8').replace(/\r\n?/g, '\n')
    if (old.startsWith('---\n')) {
      const end = old.indexOf('\n---\n', 4)
      if (end !== -1) prefix = old.slice(0, end + 5)
    }
  } catch { /* 文件不存在时按新建处理；父目录已存在 */ }

  const next = (prefix ? `${prefix}\n` : '') + content.replace(/\n+$/, '') + '\n'
  if (Buffer.byteLength(next, 'utf8') > 512 * 1024) {
    return jsonResponse({ ok: false, error: '错题本正文超过 512 KB，未保存' }, 413)
  }

  const tmp = `${abs}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(tmp, next, 'utf8')
    try {
      fs.renameSync(tmp, abs)
    } catch {
      // 某些 Windows 文件占用场景 rename 会失败；退化为覆盖复制。
      fs.copyFileSync(tmp, abs)
      try { fs.unlinkSync(tmp) } catch { /* 临时文件已清理 */ }
    }
    return jsonResponse({
      ok: true,
      message: '错题本已保存',
      bytes: Buffer.byteLength(next, 'utf8'),
      updated: new Date().toISOString(),
      id: WRONG_BOOK_ID,
      path: WRONG_BOOK_ID,
    })
  } catch (error) {
    try { fs.unlinkSync(tmp) } catch { /* 临时文件已清理 */ }
    return jsonResponse({
      ok: false,
      error: error && error.message ? error.message : String(error),
    }, 500)
  }
}

function handleNotesRequest(request) {
  if (request.method === 'GET') return handleNotesGet(request)
  const task = notesWrite.then(async () => {
    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse({ ok: false, error: '请求体不是 JSON' }, 400)
    }
    const action = String(body?.action || 'add')
    if (action === 'delete') {
      const wanted = String(body?.id || '').replace(/\\/g, '/').trim()
      if (!wanted) return jsonResponse({ ok: false, error: '缺少笔记 id' }, 400)
      try {
        await refreshNotes(true)
        const note = (notesCache.data?.notes || []).find((item) => String(item.id).replace(/\\/g, '/') === wanted)
        if (!note) return jsonResponse({ ok: false, error: '找不到这篇笔记，可能已被删除' }, 404)
        if (note.source !== '06-笔记') {
          return jsonResponse({ ok: false, error: '工作台内置学习文档受保护，只能删除 06-笔记 里的自定义笔记' }, 403)
        }
        const result = await runNotesScript(['delete', '--id', note.id])
        notesCache = { at: 0, data: notesCache.data, error: null }
        dashCache = { at: 0, data: dashCache.data, error: null }
        await refreshNotes(true)
        return jsonResponse({
          ok: true,
          message: result.stdout || '已删除笔记',
          id: note.id,
          path: String(note.path || '').replace(/\\/g, '/'),
        })
      } catch (error) {
        return jsonResponse({
          ok: false,
          error: error && error.message ? error.message : String(error),
        }, 400)
      }
    }
    if (action !== 'add') {
      return jsonResponse({ ok: false, error: `不支持的 action：${action}` }, 400)
    }
    const title = String(body?.title || '').trim()
    if (!title) return jsonResponse({ ok: false, error: '标题不能为空' }, 400)

    const tmp = path.join(os.tmpdir(), `cwb-note-${Date.now()}-${Math.random().toString(16).slice(2)}.json`)
    fs.writeFileSync(tmp, JSON.stringify({
      title,
      subject: body.subject,
      type: body.type,
      tags: body.tags,
      content: body.content,
    }), 'utf8')
    try {
      const result = await runNotesScript(['add', '--json', tmp])
      notesCache = { at: 0, data: notesCache.data, error: null }
      await refreshNotes(true)
      return jsonResponse({
        ok: true,
        message: result.stdout || '已添加笔记',
        ...(result.stderr ? { hint: result.stderr } : {}),
      })
    } catch (error) {
      return jsonResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      }, 400)
    } finally {
      try { fs.unlinkSync(tmp) } catch { /* 临时文件已清理 */ }
    }
  })
  notesWrite = task.catch(() => {})
  return task
}

/* === EVIDENCE PURE CORE START === */
// ── 证据层纯函数核心（client.js 与 lib/index.js 内嵌同一份源码，自检 8h 强制字节一致；零外部依赖、零 localStorage/文件访问）──
const CWB_EV_SCHEMA_VERSION = 1;
const CWB_EV_VERBS = Object.freeze([
  'answered', 'explained', 'reviewed', 'watched', 'asked', 'completed', 'reopened',
  'confirmed', 'unconfirmed', 'skipped', 'corrected', 'retracted',
  'profile-updated', 'profile-forgotten'
]);
const CWB_EV_SOURCES = Object.freeze([
  'whiteboard', 'review-queue', 'mistake-book', 'video', 'english', 'vibe',
  'hub-practice', 'study-flow', 'chat-skill', 'manual', 'gate', 'backfill'
]);
const CWB_EV_KNOWLEDGE_TYPES = Object.freeze(['formula', 'steps', 'memory', 'concept', 'design']);
const CWB_EV_LEVELS = Object.freeze([
  Object.freeze({ level: 0, key: 'unseen', label: '未学' }),
  Object.freeze({ level: 1, key: 'contact', label: '接触' }),
  Object.freeze({ level: 2, key: 'familiar', label: '熟悉' }),
  Object.freeze({ level: 3, key: 'proficient', label: '熟练' }),
  Object.freeze({ level: 4, key: 'mastered', label: '掌握' })
]);
const CWB_EV_STABILITY_MIN_DAYS = 7;
const CWB_EV_STABILITY_MIN_SUCCESSES = 2;
const CWB_EV_STABILITY_MIN_PROXY = 9;
const CWB_EV_META_KEYS = Object.freeze([
  "reportCreatedAt",
  'corrects', 'target', 'originSource', 'originSourceLabel', 'selfReport', 'verified', 'aiGenerated',
  'pendingObject', 'knowledgeType', 'grader', 'gateKind', 'cardId', 'reportId', 'sessionId',
  'courseId', 'lessonId', 'lessonTitle', 'kpPath', 'note', 'reason', 'ratingKind', 'reps', 'stage',
  'ease', 'ivl', 'lapsed', 'mode', 'interval', 'timeOfDayApprox', 'markConfirmedFromLegacy',
  'profileId', 'profileKind', 'field', 'value', 'valueFrom', 'valueTo', 'confidence', 'sourceLabel',
  'anchorCount', 'overriddenByUser', 'relatedEventIds', 'patch', 'patchPath', 'hintRequestId', 'passAdjustedByGate', 'finishedHint', 'hintKey'
]);
const CWB_EV_PRIVATE_KEY_RE = /(password|passwd|secret|token|api[_-]?key|authorization|cookie|phone|mobile|email|idcard|身份证|手机号|邮箱)/i;
const CWB_EV_SOURCE_LABELS = Object.freeze({
  whiteboard: '白板导师', 'review-queue': '复习队列', 'mistake-book': '错题本', video: '网课观看',
  english: '英语学习', vibe: 'Vibe 微课', 'hub-practice': '页内练习', 'study-flow': '学习流程',
  'chat-skill': '对话技能报告', manual: '手动记录', gate: '掌握门', backfill: '历史回填'
});
const CWB_EV_VERB_LABELS = Object.freeze({
  answered: '作答', explained: '讲一遍', reviewed: '复习', watched: '接触/观看', asked: '提问/看提示',
  completed: '确认完成', reopened: '取消完成确认', confirmed: '确认知识点', unconfirmed: '标为待确认',
  skipped: '跳过掌握门', corrected: '更正事件', retracted: '撤回事件',
  'profile-updated': '编辑画像', 'profile-forgotten': '遗忘画像'
});

function cwbEvCleanStr(v, maxLen) {
  const n = typeof maxLen === 'number' ? maxLen : 300;
  return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
}
function cwbEvHash32(str, seed) {
  let h = (seed >>> 0) || 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  return (Math.imul(h, 2246822507) >>> 0);
}
function cwbEvDeterministicUuid(seedStr) {
  const s = String(seedStr);
  const parts = [
    cwbEvHash32(s, 2166136261),
    cwbEvHash32(s + '|b', 2246822519),
    cwbEvHash32(s + '|c', 3266489917),
    cwbEvHash32(s + '|d', 668265263),
    cwbEvHash32(s + '|e', 374761393),
    cwbEvHash32(s + '|f', 1597334677)
  ];
  const hex = parts.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-' + variant + hex.slice(18, 20) + '-' + hex.slice(20, 32);
}
function cwbEvNewId() {
  try {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch (e) {}
  return cwbEvDeterministicUuid('rand|' + Math.random() + '|' + new Date().toISOString() + '|' + Math.random());
}
function cwbEvIsUuid(v) {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
function cwbEvToIso(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number' && Number.isFinite(v)) {
    const ms = v > 0 && v < 1e11 ? v * 1000 : v;
    if (ms < 0 || ms > 4102444800000) return null;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  if (typeof v === 'string') {
    const s = v.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
      const parts = s.split('-').map(Number);
      if (parts[1] < 1 || parts[1] > 12 || parts[2] < 1 || parts[2] > 31) return null;
      const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0));
      if (!Number.isFinite(dt.getTime()) || dt.getUTCFullYear() !== parts[0] || dt.getUTCMonth() !== parts[1] - 1 || dt.getUTCDate() !== parts[2]) return null;
      return parts[0] + '-' + String(parts[1]).padStart(2, '0') + '-' + String(parts[2]).padStart(2, '0') + 'T12:00:00.000Z';
    }
    if (/^\d{10,13}$/.test(s)) return cwbEvToIso(Number(s));
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  }
  return null;
}
function cwbEvDayOfIso(iso) {
  const s = cwbEvToIso(iso);
  return s ? s.slice(0, 10) : null;
}
function cwbEvCleanPath(p, fallbackLast) {
  let arr = [];
  if (Array.isArray(p)) arr = p.map((x) => cwbEvCleanStr(x, 80)).filter(Boolean);
  else if (typeof p === 'string' && p.trim()) arr = p.split(/[>›]+/).map((x) => cwbEvCleanStr(x, 80)).filter(Boolean);
  arr = arr.slice(0, 5);
  if (!arr.length && fallbackLast) arr = [cwbEvCleanStr(fallbackLast, 80)].filter(Boolean);
  return arr;
}
function cwbEvMakeKpPath(subject, chapter, point) {
  const s = cwbEvCleanStr(subject, 60) || '未分科';
  const c = cwbEvCleanStr(chapter, 60) || '综合';
  const p = cwbEvCleanStr(point, 80) || s;
  return s + '>' + c + '>' + p;
}
function cwbEvNormKpText(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[（）()【】\[\]「」]/g, '');
}
function cwbEvKpKeyFromPath(pathArr) {
  const norm = cwbEvCleanPath(pathArr).map(cwbEvNormKpText).filter(Boolean).join('>');
  return 'kp:' + (norm || 'empty');
}
function cwbEvBuildKpObject(opts) {
  const o = opts || {};
  const path = Array.isArray(o.path) && o.path.length ? cwbEvCleanPath(o.path) : cwbEvMakeKpPath(o.subject, o.chapter, o.point).split('>');
  const kpPathStr = cwbEvCleanStr(o.kpPath, 240) || path.join('>');
  const cleanKpPath = cwbEvCleanPath(kpPathStr);
  return {
    object: {
      type: 'knowledge-point',
      id: cwbEvCleanStr(o.id, 160) || ('kp_' + cwbEvHash32(cleanKpPath.map(cwbEvNormKpText).join('>'), 2166136261).toString(16)),
      path: cleanKpPath
    },
    metaExtra: {
      kpPath: cleanKpPath.join('>'),
      pendingObject: Boolean(o.pendingObject)
    }
  };
}
function cwbEvCleanResultPatch(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined;
  const out = {};
  if (Object.prototype.hasOwnProperty.call(obj, 'success')) {
    if (obj.success === null || typeof obj.success === 'boolean') out.success = obj.success;
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'score')) {
    if (obj.score === null) out.score = null;
    else if (Number.isFinite(Number(obj.score))) out.score = Math.max(0, Math.min(100, Number(obj.score)));
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'rating')) {
    out.rating = obj.rating === null ? null : cwbEvCleanStr(obj.rating, 24) || null;
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'hint_level')) {
    const hl = Number(obj.hint_level);
    if (Number.isFinite(hl)) out.hint_level = Math.max(0, Math.min(3, Math.round(hl)));
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'duration_s')) {
    if (obj.duration_s === null) out.duration_s = null;
    else if (Number.isFinite(Number(obj.duration_s))) out.duration_s = Math.max(0, Math.min(86400, Number(obj.duration_s)));
  }
  return Object.keys(out).length ? out : undefined;
}
function cwbEvCleanMeta(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of CWB_EV_META_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    const v = raw[k];
    if (k === 'patch') {
      const p = cwbEvCleanResultPatch(v);
      if (p) out.patch = p;
    } else if (k === 'patchPath') {
      const p = cwbEvCleanPath(v);
      if (p.length) out.patchPath = p;
    } else if (k === 'relatedEventIds') {
      if (Array.isArray(v)) {
        const ids = v.filter((x) => typeof x === 'string' && x.length <= 80).slice(0, 20);
        out.relatedEventIds = ids;
      }
    } else if (typeof v === 'boolean') {
      out[k] = v;
    } else if (typeof v === 'number') {
      if (Number.isFinite(v)) out[k] = v;
    } else if (typeof v === 'string') {
      const s = cwbEvCleanStr(v, k === 'value' || k === 'note' || k === 'reason' ? 500 : 240);
      if (s) out[k] = s;
    }
  }
  return out;
}
function cwbEvStripPrivateValue(value, depth) {
  const d = typeof depth === 'number' ? depth : 0;
  if (d > 6) return null;
  if (value === null || typeof value === 'number' || typeof value === 'boolean') {
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    return value;
  }
  if (typeof value === 'string') return value.length > 1000 ? value.slice(0, 1000) : value;
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => cwbEvStripPrivateValue(v, d + 1)).filter((v) => v !== undefined);
  if (typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) {
      if (CWB_EV_PRIVATE_KEY_RE.test(k)) continue;
      const cv = cwbEvStripPrivateValue(value[k], d + 1);
      if (cv !== undefined) out[k] = cv;
    }
    return out;
  }
  return undefined;
}
function cwbEvNormalizeEvent(raw, opts) {
  const o = opts || {};
  const allowDefaults = Boolean(o.allowDefaults);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: '事件必须是 JSON 对象' };
  const schema = raw.schema === undefined && allowDefaults ? CWB_EV_SCHEMA_VERSION : raw.schema;
  if (schema !== CWB_EV_SCHEMA_VERSION) return { ok: false, error: 'schema 版本不受支持（期望 ' + CWB_EV_SCHEMA_VERSION + '，实得 ' + String(raw.schema) + '）' };
  let id = raw.id;
  if (id === undefined || id === '') {
    if (!allowDefaults) return { ok: false, error: '缺少事件 id（uuid）' };
    id = cwbEvNewId();
  }
  if (!cwbEvIsUuid(id)) return { ok: false, error: 'id 不是合法 uuid：' + cwbEvCleanStr(id, 50) };
  id = id.toLowerCase();
  let ts = cwbEvToIso(raw.ts);
  if (!ts) {
    if (raw.ts !== undefined && raw.ts !== null && raw.ts !== '') return { ok: false, error: 'ts 不是有效时间戳：' + cwbEvCleanStr(raw.ts, 50) };
    if (allowDefaults && o.nowIso && cwbEvToIso(o.nowIso)) ts = cwbEvToIso(o.nowIso);
    else return { ok: false, error: '缺少有效 ts（时间戳）' };
  }
  const actor = cwbEvCleanStr(raw.actor, 80) || (allowDefaults ? 'local-learner' : '');
  if (!actor) return { ok: false, error: '缺少 actor' };
  const verb = typeof raw.verb === 'string' ? raw.verb.trim() : '';
  if (CWB_EV_VERBS.indexOf(verb) < 0) return { ok: false, error: 'verb 不在写死枚举内：' + cwbEvCleanStr(verb, 40) };
  const ro = raw.object;
  if (!ro || typeof ro !== 'object' || Array.isArray(ro)) return { ok: false, error: '缺少 object（type/id/path）' };
  const type = typeof ro.type === 'string' ? ro.type.trim() : '';
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(type)) return { ok: false, error: 'object.type 不合法（须小写字母开头 kebab-case）：' + cwbEvCleanStr(type, 50) };
  const path = cwbEvCleanPath(ro.path, ro.title);
  if (!path.length) return { ok: false, error: 'object.path 面包屑不能为空' };
  let oid = cwbEvCleanStr(ro.id, 160);
  if (!oid) {
    if (!allowDefaults) return { ok: false, error: '缺少 object.id' };
    oid = 'obj_' + cwbEvHash32(path.join('>'), 2166136261).toString(16);
  }
  const rr = raw.result && typeof raw.result === 'object' ? raw.result : {};
  const result = {
    success: rr.success === true || rr.success === false ? rr.success : null,
    score: rr.score === null || rr.score === undefined || rr.score === '' ? null : (Number.isFinite(Number(rr.score)) ? Math.max(0, Math.min(100, Number(rr.score))) : null),
    rating: rr.rating === null || rr.rating === undefined || rr.rating === '' ? null : cwbEvCleanStr(rr.rating, 24) || null,
    hint_level: rr.hint_level === undefined || rr.hint_level === null || rr.hint_level === '' ? 0 : (Number.isFinite(Number(rr.hint_level)) ? Math.max(0, Math.min(3, Math.round(Number(rr.hint_level)))) : 0),
    duration_s: rr.duration_s === null || rr.duration_s === undefined || rr.duration_s === '' ? null : (Number.isFinite(Number(rr.duration_s)) ? Math.max(0, Math.min(86400, Number(rr.duration_s))) : null)
  };
  if (raw.result !== undefined && raw.result !== null && (typeof raw.result !== 'object' || Array.isArray(raw.result))) {
    return { ok: false, error: 'result 必须是对象' };
  }
  const source = typeof raw.source === 'string' ? raw.source.trim() : '';
  if (CWB_EV_SOURCES.indexOf(source) < 0) return { ok: false, error: 'source 不在写死枚举内：' + cwbEvCleanStr(source, 40) };
  let evidenceRef = null;
  if (raw.evidence_ref !== undefined && raw.evidence_ref !== null && raw.evidence_ref !== '') {
    evidenceRef = typeof raw.evidence_ref === 'string' ? raw.evidence_ref.slice(0, 600) : JSON.stringify(cwbEvStripPrivateValue(raw.evidence_ref)).slice(0, 600);
  }
  const meta = cwbEvCleanMeta(raw.meta);
  if (verb === 'corrected' && !cwbEvIsUuid(meta.corrects)) {
    return { ok: false, error: '更正事件（corrected）必须在 meta.corrects 引用被更正事件的 uuid' };
  }
  if (verb === 'retracted' && !cwbEvIsUuid(meta.target)) {
    return { ok: false, error: '撤回事件（retracted）必须在 meta.target 引用目标事件的 uuid' };
  }
  const event = {
    schema: CWB_EV_SCHEMA_VERSION,
    id: id,
    ts: ts,
    actor: actor,
    verb: verb,
    object: { type: type, id: oid, path: path },
    result: result,
    source: source,
    evidence_ref: evidenceRef,
    meta: meta
  };
  return { ok: true, event: event };
}
function cwbEvMakeEvent(input, nowIso) {
  const r = cwbEvMakeEventSafe(input, nowIso);
  if (!r.ok) throw new Error('cwbEvMakeEvent 参数错误：' + r.error);
  return r.event;
}
function cwbEvMakeEventSafe(input, nowIso) {
  const o = input || {};
  let obj = o.object;
  if (!obj || typeof obj !== 'object') {
    const p = cwbEvCleanPath(o.path || o.kpPath || o.title || '综合');
    obj = { type: o.objectType || 'knowledge-point', id: o.objectId || ('kp_' + cwbEvHash32(p.join('>'), 2166136261).toString(16)), path: p };
  } else {
    obj = { type: obj.type || o.objectType || 'knowledge-point', id: obj.id || o.objectId, path: obj.path || obj.title || o.path || o.kpPath };
  }
  const raw = {
    schema: CWB_EV_SCHEMA_VERSION,
    id: o.id || cwbEvNewId(),
    ts: o.ts || nowIso || new Date().toISOString(),
    actor: o.actor || 'local-learner',
    verb: o.verb,
    object: obj,
    result: o.result || {},
    source: o.source || 'manual',
    evidence_ref: o.evidence_ref === undefined ? null : o.evidence_ref,
    meta: o.meta || {}
  };
  return cwbEvNormalizeEvent(raw, { allowDefaults: true, nowIso: nowIso || new Date().toISOString() });
}
function cwbEvSerializeEvent(ev) {
  const r = cwbEvNormalizeEvent(ev, { allowDefaults: false });
  return JSON.stringify(r.ok ? r.event : ev);
}
function cwbEvEventKpKey(e) {
  if (e && e.meta && typeof e.meta.kpPath === 'string' && e.meta.kpPath.trim()) {
    const p = cwbEvCleanPath(e.meta.kpPath);
    if (p.length) return cwbEvKpKeyFromPath(p);
  }
  return cwbEvKpKeyFromPath(e.object.path);
}
function cwbEvKpDisplayFromKey(kpKey, fallbackPath) {
  if (fallbackPath && fallbackPath.length) return { title: fallbackPath[fallbackPath.length - 1], path: fallbackPath.slice() };
  return { title: String(kpKey || '').slice(3, 40), path: [String(kpKey || '').slice(3, 40)] };
}
function cwbEvIsMixedReviewEvent(e) {
  if (!e) return false;
  if (e.source === 'review-queue' || e.source === 'mistake-book') return true;
  if (e.meta && ['mixed', 'mistake-redo', 'spaced-review', 'delayed-check'].indexOf(e.meta.gateKind) >= 0) return true;
  if (e.verb === 'reviewed' && (!e.meta || e.meta.grader !== 'self-rating')) return true;
  return false;
}
function cwbEvClassifyRecord(rec) {
  const e = rec.effEvent || rec.event;
  const meta = e.meta || {};
  const r = e.result || {};
  const hint = r.hint_level || 0;
  if (rec.lifecycle === 'retracted') return { role: 'excluded', reason: '已撤回（逻辑失效，原始行保留在日志中）' };
  if (e.verb === 'corrected') return { role: 'audit', reason: '更正记录：已按 meta.patch 覆盖原事件 ' + String(meta.corrects || '').slice(0, 8) };
  if (e.verb === 'retracted') return { role: 'audit', reason: '撤回记录：已使目标事件 ' + String(meta.target || '').slice(0, 8) + ' 失效' };
  if (e.verb === 'confirmed' || e.verb === 'unconfirmed') return { role: 'audit', reason: e.verb === 'confirmed' ? '确认知识点纳入掌握统计（动作本身已写事件）' : '将知识点标记为待确认（移出掌握统计）' };
  if (e.verb === 'profile-updated') return { role: 'audit', reason: '画像编辑/导入记录（只挂证据引用，本身不作为掌握学习证据）' };
  if (e.verb === 'profile-forgotten') return { role: 'audit', reason: '画像遗忘记录（移出画像展示，本身不参与掌握统计）' };
  if (!rec.confirmed) return { role: 'excluded', reason: '待确认知识点·未纳入掌握统计（点「确认纳入」后重放计入）' };
  if (meta.selfReport === true) {
    return e.verb === 'watched'
      ? { role: 'contact', reason: '自我申报接触记录（只计接触，不计硬作答证据）' }
      : { role: 'neutral', reason: '自我申报/反思记录（selfReport）·不计入硬独立作答或讲一遍证据' };
  }
  if (e.verb === 'skipped') return { role: 'skip', reason: '跳过掌握门（已留痕写事件；不解锁强提示、不改变掌握等级）' };
  if (e.verb === 'reopened') return { role: 'neutral', reason: '取消课节完成确认（已写事件，课节完成状态重放扣减）' };
  const verifiedFalse = meta.verified === false;
  if (verifiedFalse || meta.aiGenerated === true) return { role: 'excluded', reason: 'AI 生成·未核验（无有效资料锚点出处）·仅留时间线备查，不计入掌握升级或降级证据' };
  const isSelfGrader = meta.grader === 'self-rating' || meta.grader === 'srs-self-check' || meta.grader === 'keyword-match-local';
  if (e.verb === 'watched') {
    return { role: 'contact', reason: '接触证据（听过白板/看过网课）→ 支撑「接触」' };
  }
  if (e.verb === 'completed') {
    if (e.object.type === 'lesson' || e.object.type === 'course') {
      return { role: 'contact', reason: '手动确认课节完成（计课节完成与接触，不自动判熟练/掌握）' };
    }
    return { role: 'neutral', reason: '完成记录（非课节掌握对象，计时间线与用量）' };
  }
  if (e.verb === 'asked') {
    if (hint >= 3) return { role: 'contact', reason: '查看完整解法（hint_level=3，已看答案）·后续作答降级' };
    if (hint === 2) return { role: 'contact', reason: '查看关键一步提示（hint_level=2）·仅作接触' };
    return { role: 'neutral', reason: hint === 1 ? '查看思路引导（hint_level=1）·提问求助留痕' : '提问/求助留痕' };
  }
  if (e.verb === 'explained') {
    if (r.success === true) {
      if (hint >= 3) return { role: 'excluded', reason: '讲一遍时已看完整答案（hint_level=3）·不计入' };
      if (verifiedFalse || meta.grader === 'keyword-match-local') return { role: 'neutral', reason: '讲一遍来源未核验（AI 未核验/关键词匹配）·不计熟练讲一遍硬门槛' };
      return { role: 'explain', reason: '讲一遍通过（判分核验）→ 计入「熟练」组合证据' };
    }
    if (r.success === false) return { role: 'explain-fail', reason: '讲一遍未通过（覆盖不足或有错误点）·复位讲一遍通过计数' };
    return { role: 'neutral', reason: '讲一遍记录' };
  }
  if (e.verb === 'answered' || e.verb === 'reviewed') {
    if (r.success === false) return { role: 'fail', reason: e.verb === 'reviewed' ? '复习未通过' : '作答错误（有效答错触发降级检查）' };
    if (r.success === true) {
      if (verifiedFalse) return { role: 'excluded', reason: '作答来源未核验（AI 生成未核验等）·不计掌握证据' };
      if (isSelfGrader) return { role: 'neutral', reason: '自评闪卡/自我判分·不计独立做对硬证据（计复习活动）' };
      if (hint >= 3) return { role: 'excluded', reason: '已看完整答案后做对（hint_level=3）·作答证据降级，不计入' };
      if (hint === 2) return { role: 'contact', reason: '借助关键一步提示做对（hint_level=2）·证据降级仅计接触' };
      if (hint === 1) return { role: 'familiar-only', reason: '思路提示后做对（hint_level=1）·最高只计「熟悉」' };
      return {
        role: 'independent',
        reason: e.verb === 'reviewed' ? '无提示独立复习做对' : '无提示独立做对',
        mixedEligible: cwbEvIsMixedReviewEvent(e)
      };
    }
  }
  return { role: 'neutral', reason: '其他留痕事件' };
}
function cwbEvReplay(rawEvents) {
  const input = Array.isArray(rawEvents) ? rawEvents : [];
  const byId = new Map();
  let duplicateCount = 0;
  let invalidSkipped = 0;
  for (const item of input) {
    const norm = cwbEvNormalizeEvent(item, { allowDefaults: false });
    if (!norm.ok) { invalidSkipped++; continue; }
    const ev = norm.event;
    if (byId.has(ev.id)) { duplicateCount++; continue; }
    byId.set(ev.id, ev);
  }
  const allUnique = Array.from(byId.values()).sort((a, b) => (a.ts === b.ts ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : (a.ts < b.ts ? -1 : 1)));
  const retractTargets = new Set();
  const correctionsByTarget = new Map();
  for (const ev of allUnique) {
    if (ev.verb === 'retracted') {
      if (ev.meta.target && !retractTargets.has(ev.meta.target)) retractTargets.add(ev.meta.target);
    } else if (ev.verb === 'corrected') {
      const tid = ev.meta.corrects;
      if (!correctionsByTarget.has(tid)) correctionsByTarget.set(tid, []);
      correctionsByTarget.get(tid).push(ev);
    }
  }
  const pendingMap = Object.create(null);
  const explicitDecision = Object.create(null);
  const pendingFlagSeen = Object.create(null);
  for (const ev of allUnique) {
    const kpKey = cwbEvEventKpKey(ev);
    if (ev.verb === 'confirmed') explicitDecision[kpKey] = false;
    else if (ev.verb === 'unconfirmed') explicitDecision[kpKey] = true;
    else if (ev.meta && ev.meta.pendingObject === true) pendingFlagSeen[kpKey] = true;
  }
  for (const k of Object.keys(pendingFlagSeen)) pendingMap[k] = true;
  for (const k of Object.keys(explicitDecision)) pendingMap[k] = explicitDecision[k];
  const records = [];
  const effectiveEvents = [];
  let retractedCount = 0;
  for (const ev of allUnique) {
    const kpKey = cwbEvEventKpKey(ev);
    const confirmed = pendingMap[kpKey] !== true;
    let lifecycle = 'active';
    if (retractTargets.has(ev.id)) { lifecycle = 'retracted'; retractedCount++; }
    if (ev.verb === 'corrected' || ev.verb === 'retracted') lifecycle = 'audit';
    let eff = Object.assign({}, ev, { object: Object.assign({}, ev.object, { path: ev.object.path.slice() }), result: Object.assign({}, ev.result), meta: Object.assign({}, ev.meta) });
    const corrList = correctionsByTarget.get(ev.id) || [];
    let correctedBy = [];
    if (corrList.length && ev.verb !== 'corrected' && ev.verb !== 'retracted' && lifecycle !== 'retracted') {
      for (const c of corrList) {
        if (c.meta.patch) eff.result = Object.assign({}, eff.result, c.meta.patch);
        if (c.meta.patchPath && c.meta.patchPath.length) eff.object = Object.assign({}, eff.object, { path: c.meta.patchPath.slice() });
        correctedBy.push(c.id);
      }
      eff.meta = Object.assign({}, eff.meta, { corrected: true });
    }
    const rec = {
      id: ev.id, ts: ev.ts, event: ev, effEvent: eff, lifecycle: lifecycle,
      confirmed: confirmed, kpKey: kpKey, correctedBy: correctedBy, originalResult: ev.result
    };
    const cls = cwbEvClassifyRecord(rec);
    rec.role = cls.role;
    rec.reason = cls.reason;
    rec.mixedEligible = Boolean(cls.mixedEligible);
    rec.countedInMastery = ['contact', 'familiar-only', 'independent', 'explain', 'fail'].indexOf(cls.role) >= 0;
    records.push(rec);
    if (lifecycle === 'active' && ev.verb !== 'corrected' && ev.verb !== 'retracted') effectiveEvents.push(eff);
  }
  return {
    schema: CWB_EV_SCHEMA_VERSION,
    totalInput: input.length,
    totalUnique: allUnique.length,
    duplicateCount: duplicateCount,
    invalidSkipped: invalidSkipped,
    retractedCount: retractedCount,
    correctionCount: correctionsByTarget.size,
    allEvents: allUnique,
    records: records,
    effectiveEvents: effectiveEvents,
    pendingByKp: pendingMap
  };
}
function cwbEvDeriveMasteryForKp(kpKey, recs, displayHint, confirmedFlag) {
  let indepSinceFail = 0;
  let explainSinceFail = 0;
  let totalIndepSuccess = 0;
  let prevIndepTs = null;
  let lastIndepTs = null;
  let intervalDaysAtLastIndep = null;
  let failStreak = 0;
  let successSinceFail = false;
  let hasContact = false;
  let hasFamiliarPass = false;
  let masteryReproofOk = false;
  let reproofEventId = null;
  let level = 0;
  let peakLevel = 0;
  let levelUpIds = [];
  let indepIdsWindow = [];
  let explainIdsWindow = [];
  let skippedCount = 0;
  let lastEventAt = null;
  let lastSuccessAt = null;
  const hist = [];
  const eligible = [];
  for (const rec of recs) {
    const e = rec.effEvent;
    lastEventAt = e.ts;
    eligible.push(rec.id);
    if (rec.role === 'contact') {
      hasContact = true;
    } else if (rec.role === 'familiar-only') {
      hasFamiliarPass = true;
      failStreak = 0;
      successSinceFail = true;
      levelUpIds = [rec.id];
    } else if (rec.role === 'explain') {
      hasFamiliarPass = true;
      explainSinceFail += 1;
      failStreak = 0;
      successSinceFail = true;
      explainIdsWindow = explainIdsWindow.concat([rec.id]).slice(-3);
      levelUpIds = indepIdsWindow.concat(explainIdsWindow).slice(-5);
    } else if (rec.role === 'explain-fail') {
      explainSinceFail = 0;
      explainIdsWindow = [];
      masteryReproofOk = false;
      reproofEventId = null;
      if (level >= 3) level = 2;
      levelUpIds = [rec.id];
      peakLevel = Math.max(peakLevel, level);
      hist.push({ id: rec.id, ts: e.ts, level: level, why: 'explain-fail' });
      continue;
    } else if (rec.role === 'independent') {
      hasFamiliarPass = true;
      failStreak = 0;
      successSinceFail = true;
      indepSinceFail += 1;
      totalIndepSuccess += 1;
      indepIdsWindow = indepIdsWindow.concat([rec.id]).slice(-3);
      const tsMs = Date.parse(e.ts);
      if (prevIndepTs !== null) intervalDaysAtLastIndep = Math.floor((tsMs - prevIndepTs) / 86400000 * 100) / 100;
      prevIndepTs = tsMs;
      lastIndepTs = tsMs;
      lastSuccessAt = e.ts;
      const daysGap = intervalDaysAtLastIndep !== null ? intervalDaysAtLastIndep : 0;
      const proxy = Math.round((daysGap + totalIndepSuccess) * 100) / 100;
      if (indepSinceFail >= 1 && explainSinceFail >= 1 && rec.mixedEligible && daysGap >= CWB_EV_STABILITY_MIN_DAYS && totalIndepSuccess >= CWB_EV_STABILITY_MIN_SUCCESSES && proxy >= CWB_EV_STABILITY_MIN_PROXY) {
        masteryReproofOk = true;
        reproofEventId = rec.id;
      }
      levelUpIds = (reproofEventId ? [reproofEventId] : []).concat(indepIdsWindow, explainIdsWindow).filter((x, i, a) => a.indexOf(x) === i).slice(0, 6);
    } else if (rec.role === 'fail') {
      failStreak += 1;
      successSinceFail = false;
      const prevLevel = level;
      indepSinceFail = 0;
      explainSinceFail = 0;
      indepIdsWindow = [];
      explainIdsWindow = [];
      masteryReproofOk = false;
      reproofEventId = null;
      let cap = level;
      if (prevLevel >= 3) cap = failStreak >= 2 ? 1 : 2;
      else if (failStreak >= 2) cap = 1;
      const naturalNow = Math.max(hasContact ? 1 : 0, (hasFamiliarPass && successSinceFail) ? 2 : 0);
      level = Math.min(Math.max(hasFamiliarPass ? 2 : 0, hasContact ? 1 : 0), cap);
      peakLevel = Math.max(peakLevel, prevLevel);
      levelUpIds = [rec.id];
      hist.push({ id: rec.id, ts: e.ts, level: level, why: 'fail' });
      continue;
    } else if (rec.role === 'skip') {
      skippedCount += 1;
    }
    let natural = 0;
    if (indepSinceFail >= 1 && explainSinceFail >= 1) natural = masteryReproofOk ? 4 : 3;
    else if (hasFamiliarPass && (failStreak === 0 || successSinceFail)) natural = 2;
    else if (hasContact) natural = 1;
    level = Math.max(level, natural);
    peakLevel = Math.max(peakLevel, level);
    hist.push({ id: rec.id, ts: e.ts, level: level });
  }
  const lp = CWB_EV_LEVELS[level];
  const confirmed = confirmedFlag !== false;
  const titleInfo = displayHint && displayHint.path ? displayHint : { title: (displayHint && displayHint.title) || kpKey, path: displayHint && displayHint.path || [kpKey] };
  const supportingIds = levelUpIds.length ? levelUpIds : (lastEventAt && level > 0 ? eligible.slice(-3) : (level === 0 && eligible.length ? [eligible[0]] : []));
  const base = {
    kpKey: kpKey, title: titleInfo.title || (titleInfo.path && titleInfo.path[titleInfo.path.length - 1]) || kpKey,
    path: titleInfo.path || [], confirmed: confirmed, level: level, levelKey: lp.key, levelLabel: lp.label,
    peakLevel: peakLevel, lastEventAt: lastEventAt, lastSuccessAt: lastSuccessAt,
    lastIndepSuccessTs: lastIndepTs, intervalDaysAtLastIndep: intervalDaysAtLastIndep,
    independentSuccessTotal: totalIndepSuccess, indepSinceFail: indepSinceFail, explainSinceFail: explainSinceFail,
    failStreak: failStreak, skippedCount: skippedCount, hasContact: hasContact, hasFamiliarPass: hasFamiliarPass,
    masteryReproofOk: masteryReproofOk, supportingEventIds: supportingIds, totalRelatedEvents: recs.length,
    stabilityBasis: { intervalDaysAtLastIndep: intervalDaysAtLastIndep, independentSuccessTotal: totalIndepSuccess, proxy: intervalDaysAtLastIndep !== null ? Math.round((intervalDaysAtLastIndep + totalIndepSuccess) * 100) / 100 : totalIndepSuccess }
  };
  const g2 = cwbEvGateCheck(base, 2);
  const g3 = cwbEvGateCheck(base, 3);
  const g4 = cwbEvGateCheck(base, 4);
  base.gateFamiliar = { pass: g2.pass, missing: g2.missing, nextSteps: g2.nextSteps };
  base.gateProficient = { pass: g3.pass, missing: g3.missing, nextSteps: g3.nextSteps };
  base.gateMastered = { pass: g4.pass, missing: g4.missing, nextSteps: g4.nextSteps, stabilityNote: g4.stabilityNote };
  return base;
}
function cwbEvDeriveAllMastery(replayResult) {
  const replay = replayResult && replayResult.records ? replayResult : cwbEvReplay(replayResult);
  const groups = new Map();
  for (const rec of replay.records) {
    if (rec.event.verb === 'corrected' || rec.event.verb === 'retracted' || rec.event.verb === 'confirmed' || rec.event.verb === 'unconfirmed' || rec.event.verb === 'profile-updated' || rec.event.verb === 'profile-forgotten') continue;
    const key = rec.kpKey;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }
  const kpKeys = new Set();
  for (const rec of replay.records) {
    if (rec.event.verb === 'profile-updated' || rec.event.verb === 'profile-forgotten') continue;
    kpKeys.add(rec.kpKey);
  }
  for (const k of Array.from(kpKeys)) if (!groups.has(k)) groups.set(k, []);
  const points = [];
  const byKp = Object.create(null);
  for (const [k, list] of groups.entries()) {
    const firstNonEmpty = list.find((r) => r.effEvent.object.path && r.effEvent.object.path.length);
    const pArr = firstNonEmpty ? firstNonEmpty.effEvent.object.path : [k];
    const metaKpPath = firstNonEmpty && firstNonEmpty.effEvent.meta && firstNonEmpty.effEvent.meta.kpPath ? cwbEvCleanPath(firstNonEmpty.effEvent.meta.kpPath) : pArr;
    const hint = { title: metaKpPath[metaKpPath.length - 1], path: metaKpPath };
    const m = cwbEvDeriveMasteryForKp(k, list, hint, replay.pendingByKp[k] !== true);
    m.timeline = list.map((r) => r.id).slice().reverse();
    points.push(m);
    byKp[k] = m;
  }
  points.sort((a, b) => String(b.lastEventAt || '').localeCompare(String(a.lastEventAt || '')) || a.kpKey.localeCompare(b.kpKey));
  const dist = [0, 0, 0, 0, 0];
  let confirmedCount = 0;
  let unconfirmedCount = 0;
  for (const p of points) {
    if (p.confirmed) { confirmedCount++; dist[p.level]++; }
    else unconfirmedCount++;
  }
  return { points: points, byKp: byKp, dist: dist, confirmedCount: confirmedCount, unconfirmedCount: unconfirmedCount, totalKps: points.length };
}
function cwbEvGateCheck(m, targetLevel, nowTs) {
  const target = Math.max(1, Math.min(4, Number(targetLevel) || 3));
  const cur = m || { level: 0, indepSinceFail: 0, explainSinceFail: 0, independentSuccessTotal: 0, failStreak: 0 };
  const missing = [];
  const nextSteps = [];
  const pushMiss = (key, label, need, have, unit) => {
    const gap = Math.max(0, Math.round((need - have) * 100) / 100);
    if (gap > 0) missing.push({ key: key, label: label, need: need, have: have, gap: gap, unit: unit || '次' });
  };
  if (target >= 2) {
    if (!cur.hasFamiliarPass && Number(cur.level) < 2) {
      pushMiss('familiar-pass', '单项回考或变式题通过', 1, 0, '次');
      nextSteps.push('做 1 道本知识点的单项回考或变式题并独立做对（通过后最高到「熟悉」，再到熟练需另过双门槛）');
    }
  }
  if (target >= 3) {
    const indepHave = Number(cur.indepSinceFail) || 0;
    const expHave = Number(cur.explainSinceFail) || 0;
    pushMiss('independent', '无提示独立做对（自最近失败后）', 1, indepHave, '次');
    pushMiss('explain', '讲一遍通过（未看完整答案且经批改核验）', 1, expHave, '次');
    if (!indepHave) nextSteps.push(cur.failStreak > 0 ? '上一次作答未通过已复位熟练进度：请先在掌握门重做 1 道无提示判分卡（不要点看答案）' : '到「掌握门」完成 1 道无提示判分卡并做对（hint_level=0）');
    if (!expHave) nextSteps.push('点「讲一遍」脱稿讲清本知识点，拿到「结构化批改通过」（覆盖点明确、无错误点，缺失点 ≤1）');
    if (cur.failStreak >= 2) nextSteps.push('已连续 ' + cur.failStreak + ' 次答错，建议先用提示阶梯 L1（只问思路）回看板书锚点再独立作答');
  }
  if (target >= 4) {
    const profPass = indepOkForMastery(cur) && (Number(cur.explainSinceFail) || 0) >= 1;
    if (!profPass) nextSteps.push('先补齐上方「熟练」缺口（掌握必须建立在当前状态已达熟练之上）');
    const reproofDone = Boolean(cur.masteryReproofOk);
    if (!reproofDone) {
      const lastIndepMs = cur.lastIndepSuccessTs ? Number(cur.lastIndepSuccessTs) : null;
      const refNow = typeof nowTs === 'number' ? nowTs : lastIndepMs;
      const daysSince = lastIndepMs !== null && refNow !== null ? Math.max(0, Math.round((refNow - lastIndepMs) / 864000) / 10) : null;
      const gapDays = daysSince === null ? CWB_EV_STABILITY_MIN_DAYS : Math.max(0, Math.ceil(CWB_EV_STABILITY_MIN_DAYS - daysSince));
      const indepTotal = Number(cur.independentSuccessTotal) || 0;
      pushMiss('mixed-reproof', '间隔 ≥7 天后的混合练习/错题重做无提示做对', 1, 0, '次');
      pushMiss('stability-days', '距上次无提示成功间隔天数（稳定性近似口径）', CWB_EV_STABILITY_MIN_DAYS, daysSince === null ? 0 : daysSince, '天');
      pushMiss('stability-count', '累计无提示独立成功次数（稳定性近似口径）', CWB_EV_STABILITY_MIN_SUCCESSES, indepTotal, '次');
      if (daysSince !== null && daysSince < CWB_EV_STABILITY_MIN_DAYS) {
        nextSteps.push('时间未到：距上次无提示独立成功仅 ' + daysSince + ' 天，还需约 ' + gapDays + ' 天满 7 天后到「复习队列 / 错题重做 / 混合练习」再独立做对 1 次（今天先复习其他到期项，不靠刷题提前升级）');
      } else {
        nextSteps.push('到「复习队列 / 错题重做 / 混合练习」做 1 道本知识点的复证题（不看提示独立做对），且累计独立成功达 2 次即可达「掌握」');
      }
    }
  }
  return {
    pass: missing.length === 0,
    targetLevel: target,
    targetLabel: CWB_EV_LEVELS[target].label,
    currentLevel: Number(cur.level) || 0,
    currentLabel: CWB_EV_LEVELS[Number(cur.level) || 0].label,
    missing: missing,
    nextSteps: Array.from(new Set(nextSteps)).slice(0, 5),
    supportingEventIds: (cur.supportingEventIds || []).slice(0, 8),
    stabilityNote: '稳定性近似口径（暂无 FSRS）：距上次成功天数 + 累计无提示独立成功次数（达标：间隔 ≥7 天、成功 ≥2 次、近似值 ≥9）'
  };
}
function indepOkForMastery(cur) {
  return (Number(cur.indepSinceFail) || 0) >= 1;
}
function cwbEvDeriveCockpit(events, replayResult, allMastery) {
  const replay = replayResult && replayResult.effectiveEvents ? replayResult : cwbEvReplay(events);
  const mAll = allMastery || cwbEvDeriveAllMastery(replay);
  const eff = replay.effectiveEvents;
  const masteredCount = mAll.dist[4] || 0;
  const familiarPlus = (mAll.dist[2] || 0) + (mAll.dist[3] || 0) + masteredCount;
  const masteryVal = mAll.confirmedCount > 0 ? Math.round((masteredCount / mAll.confirmedCount) * 1000) / 10 : null;
  const coverageVal = mAll.confirmedCount > 0 ? Math.round((familiarPlus / mAll.confirmedCount) * 1000) / 10 : null;
  const reviews = eff.filter((e) => e.verb === 'reviewed');
  const ratedReviews = reviews.filter((e) => e.result.success === true || e.result.success === false);
  const reviewPass = ratedReviews.filter((e) => e.result.success === true).length;
  const reviewVal = ratedReviews.length > 0 ? Math.round((reviewPass / ratedReviews.length) * 100) : null;
  const wrongByObj = new Map();
  for (const e of eff) {
    if (e.verb !== 'answered' && e.verb !== 'reviewed') continue;
    const key = (e.object.id ? 'obj:' + e.object.id : '') + '|' + cwbEvEventKpKey(e);
    if (!wrongByObj.has(key)) wrongByObj.set(key, { firstFailTs: null, remediated: false });
    const slot = wrongByObj.get(key);
    if (e.result.success === false && (slot.firstFailTs === null || e.ts < slot.firstFailTs)) slot.firstFailTs = e.ts;
  }
  for (const e of eff) {
    if ((e.verb !== 'answered' && e.verb !== 'reviewed') || e.result.success !== true || e.result.hint_level > 0) continue;
    const kpKey = cwbEvEventKpKey(e);
    for (const [k, slot] of wrongByObj.entries()) {
      if (slot.firstFailTs && e.ts > slot.firstFailTs && k.slice(k.indexOf('|') + 1) === kpKey) slot.remediated = true;
    }
  }
  let wrongTotal = 0;
  let wrongRemediated = 0;
  for (const slot of wrongByObj.values()) {
    if (slot.firstFailTs) { wrongTotal++; if (slot.remediated) wrongRemediated++; }
  }
  const wrongVal = wrongTotal > 0 ? Math.round((wrongRemediated / wrongTotal) * 100) : null;
  return {
    mastery: {
      key: 'mastery', label: '掌握知识点占比', value: masteryVal, unit: '%', sample: mAll.confirmedCount,
      detail: mAll.confirmedCount > 0 ? ('五级分布：未学 ' + mAll.dist[0] + ' · 接触 ' + mAll.dist[1] + ' · 熟悉 ' + mAll.dist[2] + ' · 熟练 ' + mAll.dist[3] + ' · 掌握 ' + masteredCount + '（另有待确认 ' + mAll.unconfirmedCount + ' 个未计入）') : ('暂无已确认知识点证据（待确认 ' + mAll.unconfirmedCount + ' 个未计入）'),
      note: '事件重放派生：已确认知识点中达「掌握」（≥7 天延迟混合复证）的占比；不做单一百分比黑箱'
    },
    review_completion: {
      key: 'review_completion', label: '复习通过率（事件）', value: reviewVal, unit: '%', sample: ratedReviews.length, totalReviews: reviews.length,
      detail: '复习判分通过 ' + reviewPass + ' / 有效判分复习 ' + ratedReviews.length + ' 次（另有无对错复习记录 ' + (reviews.length - ratedReviews.length) + ' 条）',
      note: '事件重放派生：复习事件中明确判对的比例（自评复习计入此活动率，但不算硬独立做对）'
    },
    wrong_pass_rate: {
      key: 'wrong_pass_rate', label: '错题复做纠正率', value: wrongVal, unit: '%', sample: wrongTotal,
      detail: '曾答错知识点中后续无提示做对的比例：' + wrongRemediated + ' / ' + wrongTotal,
      note: '事件重放派生：按知识点归组，首次有效答错之后出现 hint_level=0 的独立答对记为已纠正'
    },
    coverage: {
      key: 'coverage', label: '熟悉以上覆盖率', value: coverageVal, unit: '%', sample: mAll.confirmedCount,
      detail: '已确认知识点达「熟悉」及以上 ' + familiarPlus + ' / ' + mAll.confirmedCount,
      note: '事件重放派生：已确认知识点中达到「熟悉 / 熟练 / 掌握」的比例（原旧口径无覆盖率样本）'
    }
  };
}
function cwbEvDeriveMistakeView(effectiveEvents) {
  const list = (Array.isArray(effectiveEvents) ? effectiveEvents : []).slice().sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : (a.id < b.id ? -1 : 1)));
  const wrongs = [];
  for (const e of list) {
    if ((e.verb !== 'answered' && e.verb !== 'reviewed') || e.result.success !== false) continue;
    const kpKey = cwbEvEventKpKey(e);
    const title = e.object.path[e.object.path.length - 1] || e.object.id;
    let remediatedAt = null;
    for (const after of list) {
      if (after.ts <= e.ts) continue;
      if ((after.verb !== 'answered' && after.verb !== 'reviewed') || after.result.success !== true || (after.result.hint_level || 0) > 0) continue;
      if (cwbEvEventKpKey(after) === kpKey) { remediatedAt = after.ts; break; }
    }
    wrongs.push({
      id: e.id, eventId: e.id, objectId: e.object.id, ts: e.ts, source: e.source,
      originSource: (e.meta && e.meta.originSource) || e.source,
      sourceLabel: CWB_EV_SOURCE_LABELS[(e.meta && e.meta.originSource) || e.source] || CWB_EV_SOURCE_LABELS[e.source] || e.source,
      isBackfill: e.source === 'backfill',
      kpKey: kpKey, title: title, path: e.object.path.slice(), summary: e.evidence_ref || title,
      reason: (e.meta && (e.meta.reason || e.meta.note)) || '', score: e.result.score, hintLevel: e.result.hint_level || 0,
      remediated: Boolean(remediatedAt), remediatedAt: remediatedAt
    });
  }
  return wrongs.reverse();
}
function cwbEvDeriveUsageStats(events, daysWindow) {
  const list = Array.isArray(events) ? events : [];
  const days = typeof daysWindow === 'number' && daysWindow > 0 ? Math.round(daysWindow) : 30;
  const byVerb = Object.create(null);
  const bySource = Object.create(null);
  const byDay = Object.create(null);
  let maxTsMs = 0;
  let durationSum = 0;
  for (const e of list) {
    const t = Date.parse(e.ts);
    if (Number.isFinite(t) && t > maxTsMs) maxTsMs = t;
    byVerb[e.verb] = (byVerb[e.verb] || 0) + 1;
    bySource[e.source] = (bySource[e.source] || 0) + 1;
    const d = cwbEvDayOfIso(e.ts) || 'unknown';
    if (!byDay[d]) byDay[d] = { date: d, count: 0, duration_s: 0 };
    byDay[d].count += 1;
    if (e.result && e.result.duration_s) { byDay[d].duration_s += e.result.duration_s; durationSum += e.result.duration_s; }
  }
  const cutoff = maxTsMs > 0 ? maxTsMs - days * 86400000 : -1;
  const inWindow = cutoff >= 0 ? list.filter((e) => Date.parse(e.ts) >= cutoff) : list.slice();
  return {
    totalEvents: list.length, windowDays: days, inWindowEvents: inWindow.length,
    activeDays: Object.keys(byDay).length, durationSumS: Math.round(durationSum),
    byVerb: byVerb, bySource: bySource,
    daily: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)).slice(-days),
    independentCorrect: list.filter((e) => (e.verb === 'answered' || e.verb === 'reviewed') && e.result.success === true && (e.result.hint_level || 0) === 0).length,
    wrongEvents: list.filter((e) => (e.verb === 'answered' || e.verb === 'reviewed') && e.result.success === false).length
  };
}
function cwbEvHintLevelLabel(h) {
  const n = Number(h) || 0;
  return n >= 3 ? 'L3 完整解法（已看答案）' : n === 2 ? 'L2 关键一步' : n === 1 ? 'L1 思路提问' : '无提示（独立作答）';
}
function cwbEvTimelineForPoint(replayResult, query) {
  const replay = replayResult && replayResult.records ? replayResult : cwbEvReplay(replayResult);
  const q = typeof query === 'string' ? { text: query } : (query || {});
  const wantKp = q.kpKey ? String(q.kpKey) : null;
  const exactId = q.id ? String(q.id) : (typeof query === 'string' && String(query).indexOf('kp:') !== 0 ? String(query) : null);
  const titleQ = cwbEvCleanStr(q.title || (wantKp ? '' : (typeof query === 'string' && String(query).indexOf('kp:') !== 0 ? '' : q.text)), 80);
  const subjectQ = cwbEvNormKpText(q.subject || '');
  const lessonQ = q.lessonId ? String(q.lessonId) : null;
  const out = [];
  for (const rec of replay.records) {
    const e = rec.effEvent;
    const orig = rec.event;
    let match = false;
    if (wantKp && (rec.kpKey === wantKp || e.object.id === wantKp)) match = true;
    if (exactId && (e.object.id === exactId || orig.id === exactId)) match = true;
    if (lessonQ && (e.meta.lessonId === lessonQ || (orig.meta && orig.meta.lessonId === lessonQ))) match = true;
    if (!match && titleQ) {
      const hay = cwbEvNormKpText(e.object.path.join('>') + ' ' + (e.evidence_ref || ''));
      if (hay.indexOf(cwbEvNormKpText(titleQ)) >= 0) {
        if (subjectQ) {
          const subjHay = cwbEvNormKpText(e.object.path.slice(0, 1).join(''));
          if (subjHay && subjHay.indexOf(subjectQ) < 0 && subjectQ.indexOf(subjHay) < 0) continue;
        }
        match = true;
      }
    }
    if (!match) continue;
    out.push({
      id: orig.id, ts: orig.ts, effectiveTs: e.ts, verb: orig.verb, verbLabel: CWB_EV_VERB_LABELS[orig.verb] || orig.verb,
      source: orig.source, sourceLabel: CWB_EV_SOURCE_LABELS[orig.source] || orig.source,
      originSource: (e.meta && e.meta.originSource) || (orig.meta && orig.meta.originSource) || null,
      object: e.object, result: e.result, evidence_ref: e.evidence_ref || orig.evidence_ref,
      hintLevel: e.result.hint_level || 0, hintLabel: cwbEvHintLevelLabel(e.result.hint_level),
      lifecycle: rec.lifecycle, correctedBy: rec.correctedBy.slice(),
      confirmed: rec.confirmed, countedInMastery: rec.countedInMastery, role: rec.role,
      reason: rec.reason, meta: e.meta,
      headline: cwbEvDescribeResult(e)
    });
  }
  out.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : (a.id < b.id ? -1 : 1)));
  return out;
}
function cwbEvDescribeResult(e) {
  const r = e.result || {};
  const parts = [];
  if (r.success === true) parts.push(e.verb === 'explained' ? '讲一遍通过' : '通过/答对');
  else if (r.success === false) parts.push(e.verb === 'explained' ? '讲一遍未通过' : '未通过/答错');
  if (r.score !== null && r.score !== undefined) parts.push('得分 ' + r.score);
  if (r.rating) parts.push('档位 ' + r.rating);
  parts.push(cwbEvHintLevelLabel(r.hint_level));
  if (r.duration_s !== null && r.duration_s !== undefined) parts.push('用时 ' + r.duration_s + 's');
  return parts.join(' · ') || CWB_EV_VERB_LABELS[e.verb] || e.verb;
}
function cwbEvComputeDerived(rawEvents) {
  const replay = cwbEvReplay(rawEvents);
  const allMastery = cwbEvDeriveAllMastery(replay);
  const cockpit = cwbEvDeriveCockpit(rawEvents, replay, allMastery);
  const mistakes = cwbEvDeriveMistakeView(replay.effectiveEvents);
  const stats = cwbEvDeriveUsageStats(replay.effectiveEvents, 30);
  const lessonCompletion = {};
  const courseLessonDone = {};
  for (const e of replay.effectiveEvents) {
    if (e.verb !== 'completed' && e.verb !== 'reopened') continue;
    if (e.object.type !== 'lesson' && e.object.type !== 'vibe-lesson') continue;
    const cid = (e.meta && e.meta.courseId) || 'default';
    if (!courseLessonDone[cid]) courseLessonDone[cid] = {};
    if (e.verb === 'completed') {
      courseLessonDone[cid][e.object.id] = { ts: e.ts, eventId: e.id, title: e.object.path[e.object.path.length - 1] };
    } else {
      delete courseLessonDone[cid][e.object.id];
    }
  }
  for (const cid of Object.keys(courseLessonDone)) {
    for (const lid of Object.keys(courseLessonDone[cid])) lessonCompletion[cid + ':' + lid] = courseLessonDone[cid][lid];
  }
  const kpSlim = {};
  for (const k of Object.keys(allMastery.byKp)) {
    const m = allMastery.byKp[k];
    kpSlim[k] = {
      kpKey: m.kpKey, title: m.title, path: m.path, confirmed: m.confirmed,
      level: m.level, levelKey: m.levelKey, levelLabel: m.levelLabel, peakLevel: m.peakLevel,
      lastEventAt: m.lastEventAt, independentSuccessTotal: m.independentSuccessTotal,
      indepSinceFail: m.indepSinceFail, explainSinceFail: m.explainSinceFail, failStreak: m.failStreak,
      hasFamiliarPass: m.hasFamiliarPass, masteryReproofOk: m.masteryReproofOk,
      intervalDaysAtLastIndep: m.intervalDaysAtLastIndep, stabilityBasis: m.stabilityBasis,
      supportingEventIds: m.supportingEventIds, totalRelatedEvents: m.totalRelatedEvents,
      gateProficient: m.gateProficient, gateMastered: m.gateMastered
    };
  }
  const cockpitSlim = {};
  for (const k of Object.keys(cockpit)) {
    cockpitSlim[k] = { key: cockpit[k].key, label: cockpit[k].label, value: cockpit[k].value, unit: cockpit[k].unit, sample: cockpit[k].sample, detail: cockpit[k].detail, note: cockpit[k].note };
  }
  const profile = cwbEvDeriveProfileFromReplay(replay, []);
  return {
    schema: CWB_EV_SCHEMA_VERSION,
    totalEvents: replay.totalUnique,
    totalInput: replay.totalInput,
    duplicateCount: replay.duplicateCount,
    retractedCount: replay.retractedCount,
    lastEventTs: replay.allEvents.length ? replay.allEvents[replay.allEvents.length - 1].ts : null,
    masteryByKp: kpSlim,
    masteryDist: allMastery.dist.slice(),
    confirmedKpCount: allMastery.confirmedCount,
    unconfirmedKpCount: allMastery.unconfirmedCount,
    cockpit: cockpitSlim,
    lessonCompletion: lessonCompletion,
    courseLessonDone: courseLessonDone,
    mistakeCount: mistakes.length,
    stats: { totalEvents: stats.totalEvents, inWindowEvents: stats.inWindowEvents, activeDays: stats.activeDays, byVerb: stats.byVerb, bySource: stats.bySource, independentCorrect: stats.independentCorrect, wrongEvents: stats.wrongEvents },
    profile: profile,
    coreFingerprint: cwbEvCanonicalHash([kpSlim, mAllDistSafe(allMastery), cockpitSlim, lessonCompletion, mistakes.map((x) => x.id), stats.byVerb])
  };
}
function mAllDistSafe(m) {
  return m.dist.slice();
}
function cwbEvCanonicalHash(value) {
  return cwbEvDeterministicUuid('canon|' + JSON.stringify(value));
}
function cwbEvMakeBackfillEvent(origin, naturalKey, fields) {
  const f = fields || {};
  const id = cwbEvDeterministicUuid('cwb-backfill-v1|' + origin + '|' + naturalKey);
  const meta = Object.assign({}, f.meta || {}, { originSource: origin, originSourceLabel: CWB_EV_SOURCE_LABELS[origin] || origin });
  const r = cwbEvMakeEventSafe({
    id: id, ts: f.ts, actor: f.actor || 'local-learner',
    verb: f.verb, object: f.object, result: f.result || {},
    source: 'backfill', evidence_ref: f.evidence_ref || null, meta: meta
  }, f.ts);
  return r.ok ? r.event : null;
}
function cwbEvParseReviewCsv(csvText) {
  const text = String(csvText || '').replace(/^﻿/, '');
  if (!text.trim()) return [];
  const rows = [];
  let row = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const o = {};
    for (let c = 0; c < header.length; c++) o[header[c]] = (rows[r][c] || '').trim();
    out.push(o);
  }
  return out;
}
function cwbEvBackfillServerData(input) {
  const o = input || {};
  const candidates = [];
  const gaps = { reviewRowsWithoutReps: 0, reviewRowsWithoutValidDate: 0, wrongRowsInvalid: 0, videoHistoryInvalid: 0 };
  const pushCand = (ev) => { if (ev) candidates.push(ev); };
  const csvRows = cwbEvParseReviewCsv(o.reviewCsvText || '');
  for (const r of csvRows) {
    const topic = cwbEvCleanStr(r.topic, 80);
    const iso = cwbEvToIso(r.learned);
    const reps = Number(r.reps);
    if (!topic || !iso) { gaps.reviewRowsWithoutValidDate++; continue; }
    if (!(reps >= 1)) { gaps.reviewRowsWithoutReps++; continue; }
    pushCand(cwbEvMakeBackfillEvent('review-queue', 'review-csv|' + topic + '|' + iso.slice(0, 10), {
      ts: iso, verb: 'reviewed',
      object: { type: 'knowledge-point', id: 'topic_' + cwbEvHash32(cwbEvNormKpText(topic), 2166136261).toString(16), path: ['复习队列', '间隔复习', topic] },
      result: { success: null, score: null, rating: null, hint_level: 0 },
      evidence_ref: '复习记录.csv 行：reps=' + reps + ', stage=' + (r.stage || '') + ', ivl=' + (r.ivl || '') + ', ease=' + (r.ease || ''),
      meta: { kpPath: '复习队列>间隔复习>' + topic, reps: reps, stage: Number(r.stage) || 0, ivl: Number(r.ivl) || 0, ease: Number(r.ease) || 0, timeOfDayApprox: true, note: 'CSV 只存最新状态未存单次档位，success/rating 留空不编造答对' }
    }));
  }
  const wrongRows = Array.isArray(o.wrongRows) ? o.wrongRows : [];
  for (const wr of wrongRows) {
    const dateIso = cwbEvToIso(wr && wr.date);
    const summary = cwbEvCleanStr(wr && wr.summary, 80);
    const src = cwbEvCleanStr(wr && wr.source, 60) || '错题本';
    if (!dateIso || !summary) { gaps.wrongRowsInvalid++; continue; }
    const chapM = src.match(/第\s*(\d+)\s*章/);
    const chapter = chapM ? '第' + chapM[1] + '章' : src;
    const kpPath = '自动控制原理>' + chapter + '>' + summary;
    pushCand(cwbEvMakeBackfillEvent('mistake-book', 'mistake-row|' + dateIso.slice(0, 10) + '|' + src + '|' + summary, {
      ts: dateIso, verb: 'answered',
      object: { type: 'mistake', id: 'mb_' + cwbEvHash32(dateIso.slice(0, 10) + '|' + summary, 2166136261).toString(16), path: ['自动控制原理', chapter, summary] },
      result: { success: false, score: null, rating: 'wrong-entry', hint_level: 0 },
      evidence_ref: cwbEvCleanStr(wr.rowText || (summary + '｜错因：' + (wr.reason || '')), 600),
      meta: { kpPath: kpPath, reason: cwbEvCleanStr(wr.reason, 200), timeOfDayApprox: true, verified: true }
    }));
  }
  const vItems = o.videoHistoryItems && typeof o.videoHistoryItems === 'object' ? o.videoHistoryItems : {};
  const vTitles = o.videoTitles && typeof o.videoTitles === 'object' ? o.videoTitles : {};
  for (const vid of Object.keys(vItems)) {
    const it = vItems[vid] || {};
    const iso = cwbEvToIso(it.updated_at);
    if (!iso) { gaps.videoHistoryInvalid++; continue; }
    const pct = Number(it.percent) || 0;
    const pos = Number(it.position) || 0;
    const dur = Number(it.duration) || 0;
    const title = cwbEvCleanStr(vTitles[vid] || it.title || vid, 80);
    pushCand(cwbEvMakeBackfillEvent('video', 'video-history|' + vid + '|' + iso, {
      ts: iso, verb: 'watched',
      object: { type: 'video', id: cwbEvCleanStr(vid, 120), path: ['网课观看', title, title] },
      result: { success: pct >= 90 ? true : null, score: Math.round(pct * 10) / 10, rating: null, hint_level: 0, duration_s: Math.round(pos) },
      evidence_ref: '网课历史.json：position=' + Math.round(pos) + '/' + Math.round(dur) + '，percent=' + pct,
      meta: { kpPath: '网课观看>' + title + '>' + title, note: '按最后观看位置回填 1 条观看证据' }
    }));
  }
  return { candidates: candidates, gaps: gaps, counts: { reviewCsvRows: csvRows.length, wrongRowsGiven: wrongRows.length, videoHistoryKeys: Object.keys(vItems).length } };
}
function cwbEvBackfillLocalSnapshot(snap) {
  const s = snap || {};
  const candidates = [];
  const gaps = { boardCompletedNoTimestamp: 0, boardSrsNoHistory: 0, boardTaughtNoTimestamp: 0, boardStuckInvalid: 0, studyFlowNoDate: 0, vibeTeachNoTimestamp: 0, notes: [] };
  const pushCand = (ev) => { if (ev) candidates.push(ev); };
  const b = s.board && typeof s.board === 'object' ? s.board : {};
  const courses = Array.isArray(b.courses) ? b.courses : [];
  const courseMetaMerged = {};
  for (const c of courses) {
    if (c && typeof c === 'object' && c.boardMeta && typeof c.boardMeta === 'object') {
      for (const k of Object.keys(c.boardMeta)) courseMetaMerged[k] = c.boardMeta[k] || {};
    }
  }
  const boardMeta = Object.assign(courseMetaMerged, b.boardMeta && typeof b.boardMeta === 'object' ? b.boardMeta : {});
  for (const c of courses) {
    if (!c || typeof c !== 'object') continue;
    const lessons = Array.isArray(c.lessons) ? c.lessons : [];
    const topic = c.topic || c.title || '白板课程';
    const taughtSet = new Set(Array.isArray(c.taughtLessonIds) ? c.taughtLessonIds.map(String) : []);
    const doneSet = new Set(Array.isArray(c.completedLessonIds) ? c.completedLessonIds.map(String) : []);
    for (const lid of doneSet) {
      // 无逐项完成时间戳：绝不编造时间，只计数留缺口；可由用户显式确认同步
      const bm = boardMeta[lid] || {};
      if (!cwbEvToIso(bm.completedAt)) gaps.boardCompletedNoTimestamp++;
    }
    for (const l of lessons) {
      if (!l || !l.id) continue;
      const bm = boardMeta[l.id] || {};
      const at = cwbEvToIso(bm.at);
      if (taughtSet.has(l.id)) {
        if (at) {
          const chapter = l.unit || c.title || '单元';
          const point = l.title || l.id;
          pushCand(cwbEvMakeBackfillEvent('whiteboard', 'board-taught|' + c.id + '|' + l.id + '|' + at, {
            ts: at, verb: 'watched',
            object: { type: 'lesson', id: String(l.id), path: [topic, chapter, point] },
            result: { success: null, score: null, rating: 'taught', hint_level: 0 },
            evidence_ref: '白板板书备课/开讲时间 boardMeta.at（lessonId=' + l.id + '）',
            meta: { courseId: String(c.id), lessonId: String(l.id), kpPath: cwbEvMakeKpPath(topic, chapter, point), note: '旧数据无独立听课时间，按真实备课完成时间回填接触证据' }
          }));
        } else gaps.boardTaughtNoTimestamp++;
      }
    }
  }
  const rawSpList = [];
  for (const c of courses) {
    if (!c || typeof c !== 'object') continue;
    const topicC = c.topic || c.title || '白板课程';
    const lMap = {};
    for (const l of (Array.isArray(c.lessons) ? c.lessons : [])) if (l && l.id) lMap[l.id] = l.title;
    for (const sp of (Array.isArray(c.stuckPoints) ? c.stuckPoints : [])) {
      if (sp && typeof sp === 'object') rawSpList.push(Object.assign({ courseId: c.id, courseTitle: topicC, lessonTitle: lMap[sp.lessonId] || '课程卡点' }, sp));
    }
  }
  for (const sp of (Array.isArray(b.stuckPoints) ? b.stuckPoints : [])) if (sp && typeof sp === 'object') rawSpList.push(sp);
  const seenSpKey = new Set();
  const spList = [];
  for (const sp of rawSpList) {
    const k = String(sp.id || sp.text || sp.title || '') + '|' + String(sp.createdAt || '');
    if (seenSpKey.has(k)) continue;
    seenSpKey.add(k);
    spList.push(sp);
  }
  for (const sp of spList) {
    if (!sp || typeof sp !== 'object') continue;
    const iso = cwbEvToIso(sp.createdAt);
    const title = cwbEvCleanStr(sp.title || sp.text, 80);
    if (!iso || !title) { gaps.boardStuckInvalid++; continue; }
    const subj = cwbEvCleanStr(sp.courseTitle || '白板课程', 60);
    const chap = cwbEvCleanStr(sp.lessonTitle || '课程卡点', 60);
    pushCand(cwbEvMakeBackfillEvent('whiteboard', 'board-stuck|' + String(sp.id || '') + '|' + sp.createdAt, {
      ts: iso, verb: 'answered',
      object: { type: 'knowledge-point', id: 'stuck_' + cwbEvHash32(String(sp.id || title), 2166136261).toString(16), path: [subj, chap, title] },
      result: { success: false, score: null, rating: 'stuck', hint_level: 0 },
      evidence_ref: '白板卡点记录（stuckId=' + String(sp.id || '') + '）',
      meta: { courseId: cwbEvCleanStr(sp.courseId, 80), lessonId: cwbEvCleanStr(sp.lessonId, 80), kpPath: cwbEvMakeKpPath(subj, chap, title), reason: '白板卡点标记（回填）', note: sp.resolvedByUser ? '后来已手动解决' : '' }
    }));
  }
  gaps.boardSrsNoHistory = (Array.isArray(b.srs) ? b.srs : []).length;
  const hist = Array.isArray(s.studyFlowHistory) ? s.studyFlowHistory : [];
  for (const rec of hist) {
    if (!rec || !rec.date) { gaps.studyFlowNoDate++; continue; }
    const iso = cwbEvToIso(rec.date);
    if (!iso) { gaps.studyFlowNoDate++; continue; }
    const items = Array.isArray(rec.items) ? rec.items : [];
    for (const it of items) {
      if (!it || typeof it !== 'object') continue;
      const title = cwbEvCleanStr(it.title || it.id, 80);
      if (!title) continue;
      const rating = it.rating === 'good' || it.rating === 'hard' || it.rating === 'again' ? it.rating : null;
      const subj = cwbEvCleanStr(rec.subject || '学习流程', 60);
      const chap = cwbEvCleanStr(it.stage || '阶段', 60);
      pushCand(cwbEvMakeBackfillEvent('study-flow', 'study-flow|' + rec.date + '|' + subj + '|' + String(it.id || title), {
        ts: iso, verb: rating ? 'reviewed' : (it.done ? 'completed' : null),
        object: { type: rating ? 'knowledge-point' : 'study-item', id: 'sf_' + cwbEvHash32(String(it.id || title), 2166136261).toString(16), path: [subj, chap, title] },
        result: { success: rating === 'again' ? false : (rating ? true : (it.done ? true : null)), rating: rating, hint_level: 0 },
        evidence_ref: cwbEvCleanStr(it.gap || it.text || '学习流程反思项', 500),
        meta: { kpPath: cwbEvMakeKpPath(subj, chap, title), selfReport: true, timeOfDayApprox: true, note: '自我申报反思回填（不作硬作答证据）' }
      }));
    }
  }
  const eng = s.english && typeof s.english === 'object' ? s.english : {};
  const act = eng.activity && typeof eng.activity === 'object' ? eng.activity : {};
  for (const day of Object.keys(act)) {
    const iso = cwbEvToIso(day);
    if (!iso) continue;
    const a = act[day] || {};
    for (const pair of [['words', 'english-word-review', '词汇复习'], ['sentences', 'english-sentence', '长难句练习'], ['essays', 'english-essay', '英语写作']]) {
      const cnt = Number(a[pair[0]]) || 0;
      if (cnt <= 0) continue;
      pushCand(cwbEvMakeBackfillEvent('english', 'english-activity|' + day + '|' + pair[0], {
        ts: day + 'T12:00:00.000Z', verb: 'completed',
        object: { type: pair[1], id: pair[0] + '_' + day, path: ['英语', pair[2], day] },
        result: { success: true, score: cnt, rating: null, hint_level: 0 },
        evidence_ref: 'english.activity[' + day + '].' + pair[0] + '=' + cnt,
        meta: { kpPath: cwbEvMakeKpPath('英语', pair[2], day), timeOfDayApprox: true }
      }));
    }
  }
  const v = s.vibe && typeof s.vibe === 'object' ? s.vibe : {};
  const vp = v.progress && typeof v.progress === 'object' ? v.progress : {};
  const vComp = vp.completedAt && typeof vp.completedAt === 'object' ? vp.completedAt : {};
  for (const lid of Object.keys(vComp)) {
    if (!vComp[lid]) continue;
    const iso = cwbEvToIso(vComp[lid]);
    if (!iso) continue;
    pushCand(cwbEvMakeBackfillEvent('vibe', 'vibe-completed|' + lid + '|' + vComp[lid], {
      ts: iso, verb: 'completed',
      object: { type: 'vibe-lesson', id: String(lid), path: ['Vibe 微课', '微课学习', String(lid)] },
      result: { success: true, score: null, rating: null, hint_level: 0 },
      evidence_ref: 'vibe.progress.completedAt[' + lid + ']=' + vComp[lid],
      meta: { kpPath: cwbEvMakeKpPath('Vibe 微课', '微课学习', String(lid)), manualConfirmed: true }
    }));
  }
  if (vp.teach && Object.keys(vp.teach).length) gaps.vibeTeachNoTimestamp = Object.keys(vp.teach).length;
  gaps.notes = [
    '白板 completedLessonIds 无逐项完成时间戳，不自动回填假时间；可在白板/证据中心手动确认同步。',
    '复习 CSV 未保存历次评分档位，回填的 reviewed 事件 success/rating 留空。',
    '掌握档案 selfReport 回填事件不计入熟练/掌握硬门槛。'
  ];
  return { candidates: candidates, gaps: gaps };
}
function cwbEvFilterNewById(events, existingEvents) {
  const seen = new Set();
  for (const e of existingEvents || []) {
    if (e && e.id) seen.add(String(e.id).toLowerCase());
  }
  const out = [];
  const batchSeen = new Set();
  let duplicateInBatch = 0;
  let skippedExisting = 0;
  for (const ev of events || []) {
    if (!ev || !ev.id) continue;
    const id = String(ev.id).toLowerCase();
    if (batchSeen.has(id)) { duplicateInBatch++; continue; }
    if (seen.has(id)) { skippedExisting++; continue; }
    batchSeen.add(id);
    out.push(ev);
  }
  return { fresh: out, skippedExisting: skippedExisting, duplicateInBatch: duplicateInBatch };
}
// 掌握门与提示阶梯 prompt 构造函数（函数体严禁引用判分卡期望答案字段；期望答案只在服务端判分器内部使用）
function cwbEvBuildHintPrompt(input) {
  const o = input || {};
  const level = Number(o.level) || 1;
  const anchors = Array.isArray(o.materialAnchors) ? o.materialAnchors.slice(0, 20) : [];
  const anchorText = anchors.map((a) => '【锚点 ' + a.id + '｜' + cwbEvCleanStr(a.label, 60) + '】' + cwbEvCleanStr(a.text, 600)).join('\n');
  const lvText = level >= 3
    ? '第三级提示：请写出完整解题步骤与最终结论，并在第一句明确提醒学生「这是完整解法，查看后本次作答将标记为已看答案、不计入熟练证据」。'
    : level === 2
      ? '第二级提示：只指出破题的「关键一步」（该选哪个定理/公式/判据、第一步怎么变形或怎么切入），绝对不要写出最终计算结果或完整推导，结尾再追问一句引导学生继续。'
      : '第一级提示：绝对不要给出公式结果或解题步骤，只用 2–3 个递进的问题反问学生，引导他自己回忆条件、识别题型与想到切入方向。';
  const system = [
    '你是 DSH 学习工作台的苏格拉底式理科私人家教，严格按提示阶梯回答。',
    lvText,
    '你的讲解必须锚定当前课节资料；只允许引用下方给出的锚点编号（如 a1、a2），禁止编造不存在的页码或锚点。',
    '只输出一个 JSON 对象，格式：{"text":"给学生看的提示正文（可用简明数学符号）","citations":[{"anchor":"a1","label":"资料名称"}]}。',
    '若所给资料不足以支持你的讲解，citations 返回空数组 []，不要硬编出处。'
  ].join('\n');
  const user = [
    '科目：' + cwbEvCleanStr(o.subject, 60) + '；章/单元：' + cwbEvCleanStr(o.chapter, 60) + '；知识点：' + cwbEvCleanStr(o.point, 100),
    '当前题目（题干）：' + cwbEvCleanStr(o.question, 800),
    '当前可用资料锚点如下：\n' + (anchorText || '（暂无课节资料锚点）')
  ].join('\n');
  return { system: system, user: user, level: level, allowedAnchorIds: anchors.map((a) => a.id) };
}
function cwbEvBuildFeynmanGradePrompt(input) {
  const o = input || {};
  const anchors = Array.isArray(o.materialAnchors) ? o.materialAnchors.slice(0, 20) : [];
  const anchorText = anchors.map((a) => '【锚点 ' + a.id + '｜' + cwbEvCleanStr(a.label, 60) + '】' + cwbEvCleanStr(a.text, 700)).join('\n');
  const rubric = Array.isArray(o.rubricPoints) ? o.rubricPoints.map((x) => cwbEvCleanStr(x, 120)).filter(Boolean).slice(0, 12) : [];
  const system = [
    '你是理科私人家教的「讲一遍（费曼复述）」结构化批改器，只依据给出的课节资料与学生口述内容批改。',
    '请严格输出一个 JSON 对象，不要输出 Markdown 代码块外的多余文字，字段如下：',
    '{"pass":true或false,"score":0到100整数,"covered":[{"point":"学生讲对的关键点","quote":"学生原话中的一段原文引文","anchor":"对应资料锚点id"}],"missing":[{"point":"遗漏的要点","why":"为什么重要","anchor":"对应资料锚点id"}],"wrong":[{"claim":"学生说错的原话","correction":"依据资料的正确表述","anchor":"对应资料锚点id"}],"citations":[{"anchor":"a1","label":"资料名称"}],"summary":"一句话总评"}',
    '判定要求：覆盖点须有学生真实原话引文；错误点（wrong）非空时 pass 必须为 false；核心要点基本覆盖且无概念性错误才 pass=true。',
    '只允许引用给定资料锚点 id；不要编造学生没说过的话放进 quote。'
  ].join('\n');
  const user = [
    '科目：' + cwbEvCleanStr(o.subject, 60) + '；章/单元：' + cwbEvCleanStr(o.chapter, 60) + '；知识点：' + cwbEvCleanStr(o.point, 100),
    rubric.length ? '本知识点应覆盖的核心要点参考：\n- ' + rubric.join('\n- ') : '',
    '课节资料锚点：\n' + (anchorText || '（未提供资料锚点）'),
    '学生口述全文：\n"""\n' + cwbEvCleanStr(o.speechText, 4000) + '\n"""'
  ].filter(Boolean).join('\n\n');
  return { system: system, user: user, allowedAnchorIds: anchors.map((a) => a.id) };
}
function cwbEvBuildReportPromptContract(input) {
  const o = input || {};
  return [
    '【证据层报告回流契约】',
    '当你在本轮对话中完成了摸底诊断、讲一遍批改或卡点梳理，请先向用户说明结论并征得同意后，把结构化 JSON 报告写入工作台目录 ' + cwbEvCleanStr(o.reportDir || '05-工具/证据报告', 120) + ' 下，文件名必须为 <reportId>.json（reportId 只允许字母数字下划线连字符，3–80 位）。',
    '文件顶层字段：format="cwb-learning-evidence-report", schema=1, reportId, sessionId（当前会话标识，可省）, createdAt（ISO 时间）, kind（diagnostic / feynman / stuck-list / mixed 之一）, events（1–200 条证据事件数组）, profile（可选画像结论数组）。',
    '每条 event 字段：verb（answered/explained/reviewed/watched/asked/completed/confirmed 等写死枚举）, source="chat-skill", object={type,id,path:["科目","章","知识点"]}, result={success,score,rating,hint_level,duration_s}, evidence_ref（可选，学生原话或板书/资料定位）, meta（可选，如 kpPath、knowledgeType、pendingObject）。',
    '提示阶梯必须写入 result.hint_level（0 无提示、1 问思路、2 关键一步、3 完整解法=已看答案）。看过答案（hint_level=3）后做对必须如实标 hint_level=3，不能冒充独立做对。',
    '未给出处的 AI 生成内容请在 meta 标 verified:false、aiGenerated:true，此类事件不进掌握硬证据；无出处的结论不得写成已证实事实。'
  ].join('\n');
}
function cwbEvValidateReportObject(rawReport) {
  const errors = [];
  if (!rawReport || typeof rawReport !== 'object' || Array.isArray(rawReport)) {
    return { ok: false, errors: ['报告顶层必须是 JSON 对象'] };
  }
  if (rawReport.format !== 'cwb-learning-evidence-report') errors.push('format 必须为 "cwb-learning-evidence-report"（实得 ' + cwbEvCleanStr(rawReport.format, 40) + '）');
  if (rawReport.schema !== 1) errors.push('报告 schema 必须为 1');
  const reportId = typeof rawReport.reportId === 'string' ? rawReport.reportId.trim() : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(reportId)) errors.push('reportId 不合法（须 3–80 位字母/数字/下划线/连字符且以字母数字开头）');
  const kinds = ['diagnostic', 'feynman', 'stuck-list', 'mixed'];
  if (kinds.indexOf(rawReport.kind) < 0) errors.push('kind 必须是 ' + kinds.join(' / ') + ' 之一');
  const createdIso = cwbEvToIso(rawReport.createdAt);
  if (!createdIso) errors.push('createdAt 不是有效 ISO 时间');
  if (rawReport.sessionId !== undefined && (typeof rawReport.sessionId !== 'string' || rawReport.sessionId.length > 120)) errors.push('sessionId 必须是 ≤120 字字符串');
  const rawEvents = rawReport.events;
  if (!Array.isArray(rawEvents) || rawEvents.length < 1) errors.push('events 必须是非空数组（至少 1 条事件）');
  else if (rawEvents.length > 200) errors.push('单份报告 events 最多 200 条');
  const cleanEvents = [];
  if (Array.isArray(rawEvents) && rawEvents.length >= 1 && rawEvents.length <= 200) {
    for (let i = 0; i < rawEvents.length; i++) {
      const item = rawEvents[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push('第 ' + (i + 1) + ' 条事件不是 JSON 对象');
        continue;
      }
      const merged = {
        schema: 1,
        id: item.id !== undefined ? item.id : (reportId ? cwbEvDeterministicUuid('cwb-report-event|' + reportId + '|' + i) : undefined),
        ts: item.ts !== undefined ? item.ts : createdIso,
        actor: item.actor !== undefined ? item.actor : (typeof rawReport.actor === 'string' && rawReport.actor.trim() ? rawReport.actor : 'chat-skill'),
        verb: item.verb,
        object: item.object,
        result: item.result || {},
        source: item.source !== undefined ? item.source : 'chat-skill',
        evidence_ref: item.evidence_ref === undefined ? null : item.evidence_ref,
        meta: Object.assign({}, item.meta && typeof item.meta === 'object' ? item.meta : {}, { reportId: reportId, sessionId: rawReport.sessionId ? cwbEvCleanStr(rawReport.sessionId, 120) : undefined })
      };
      const norm = cwbEvNormalizeEvent(merged, { allowDefaults: true, nowIso: createdIso || undefined });
      if (!norm.ok) errors.push('第 ' + (i + 1) + ' 条事件不合法：' + norm.error);
      else cleanEvents.push(norm.event);
    }
  }
  const cleanProfile = [];
  if (rawReport.profile !== undefined) {
    if (!Array.isArray(rawReport.profile) || rawReport.profile.length > 30) {
      errors.push('profile 如提供必须是 ≤30 项的数组');
    } else {
      const pKinds = ['weakness', 'preference', 'misconception'];
      for (let i = 0; i < rawReport.profile.length; i++) {
        const p = rawReport.profile[i];
        if (!p || typeof p !== 'object' || pKinds.indexOf(p.kind) < 0 || typeof p.text !== 'string' || !p.text.trim() || p.text.length > 300) {
          errors.push('profile 第 ' + (i + 1) + ' 项格式错误（kind 须为 weakness/preference/misconception 且 text 为 1–300 字）');
          continue;
        }
        const idxs = Array.isArray(p.evidenceIndexes) ? p.evidenceIndexes : [];
        if (!idxs.length || !idxs.every((n) => Number.isInteger(n) && n >= 0 && n < (Array.isArray(rawEvents) ? rawEvents.length : 0))) {
          errors.push('profile 第 ' + (i + 1) + ' 项 evidenceIndexes 必须引用本报告 events 内的有效下标（0 起，至少 1 个）');
          continue;
        }
        cleanProfile.push({ kind: p.kind, text: cwbEvCleanStr(p.text, 300), indexes: idxs.slice(0, 20) });
      }
    }
  }
  if (errors.length) return { ok: false, errors: errors };
  return { ok: true, reportId: reportId, kind: rawReport.kind, sessionId: rawReport.sessionId ? cwbEvCleanStr(rawReport.sessionId, 120) : null, createdAt: createdIso, events: cleanEvents, profileSpec: cleanProfile };
}
function cwbEvProfileItemFromSpec(spec, reportId, eventIds) {
  const ids = (spec.indexes || []).map((i) => eventIds[i]).filter(Boolean);
  return {
    id: 'prof_' + cwbEvHash32(String(reportId) + '|' + spec.kind + '|' + spec.text, 2166136261).toString(16),
    kind: spec.kind, text: spec.text, evidenceIds: ids, editedByUser: false, sourceReportId: reportId
  };
}
function cwbEvDeriveProfileFromReplay(replayResult, extraItems) {
  const replay = replayResult && replayResult.records ? replayResult : cwbEvReplay(replayResult);
  // 有效支撑只认「生命周期 active 的真实学习/行为事件」：画像自身的 upsert/forget 与 retracted/corrected 包装事件绝不算支撑证据
  const NON_SUPPORT_VERBS = ['profile-updated', 'profile-forgotten', 'retracted', 'corrected'];
  const activeIds = new Set();
  for (const r of replay.records) {
    if (r.lifecycle !== 'active') continue;
    if (NON_SUPPORT_VERBS.indexOf(r.event.verb) >= 0) continue;
    activeIds.add(r.id);
  }
  const allEventById = new Map();
  for (const e of replay.allEvents) allEventById.set(e.id, e);

  const kindLabels = { weakness: '薄弱点', preference: '学习偏好', misconception: '误解记录' };
  const isPKind = (k) => k === 'weakness' || k === 'preference' || k === 'misconception';
  const normPKind = (k) => (isPKind(k) ? k : 'weakness');

  // 1) 单遍折叠画像状态机（确定性因果全序，与输入数组顺序无关）：
  //    层级优先——report-profile-import 为 0（基线），用户编辑等其他原因恒为 1（用户手动修改永不因报告时间戳在未来或晚导入而被覆盖）；
  //    同层内按 ts（画像状态事件的提交时间）再按 id 升序，故对任意输入排列结果完全一致；遗忘墓碑一旦写入永不复活。
  const profEventsOrdered = replay.allEvents.filter((e) => e.verb === 'profile-updated' || e.verb === 'profile-forgotten').slice().sort((a, b) => {
    const ta = (a.meta && a.meta.reason === 'report-profile-import') ? 0 : 1;
    const tb = (b.meta && b.meta.reason === 'report-profile-import') ? 0 : 1;
    if (ta !== tb) return ta - tb;
    if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  });
  const items = new Map();
  const forgotten = new Set();
  for (const e of profEventsOrdered) {
    const m = e.meta || {};
    if (e.verb === 'profile-forgotten' && m.profileId) {
      forgotten.add(m.profileId);
      items.delete(m.profileId);
      continue;
    }
    if (e.verb === 'profile-updated' && m.profileId && !forgotten.has(m.profileId)) {
      const hasText = typeof m.value === 'string' && Boolean(m.value.trim());
      if (!items.has(m.profileId) && !hasText) continue;
      const prev = items.get(m.profileId) || null;
      const next = prev ? Object.assign({}, prev) : {
        id: m.profileId, kind: normPKind(m.profileKind), text: '', evidenceIds: [],
        editedByUser: false, autoDerived: false, sourceReportId: null
      };
      if (isPKind(m.profileKind)) next.kind = m.profileKind;
      if (hasText) next.text = cwbEvCleanStr(m.value, 300);
      // 仅当显式携带 relatedEventIds 数组（含空数组 []）时才覆盖引用；未携带则保留原引用；绝不回退引用画像事件自身 id
      if (Array.isArray(m.relatedEventIds)) {
        next.evidenceIds = m.relatedEventIds.filter((x) => typeof x === 'string' && x.length <= 80).slice(0, 20);
      }
      if (m.reason !== 'report-profile-import') next.editedByUser = true;
      if (m.reason === 'report-profile-import' && m.reportId) next.sourceReportId = m.reportId;
      next.autoDerived = false;
      items.set(m.profileId, next);
    }
  }

  // 2) 自动派生薄弱点（同一知识点 ≥2 次未通过）：作为基线填充，仅当未被用户/报告条目占用或遗忘
  const failByKp = new Map();
  for (const e of replay.effectiveEvents) {
    if ((e.verb !== 'answered' && e.verb !== 'reviewed') || (e.result && e.result.success !== false)) continue;
    if (!activeIds.has(e.id)) continue;
    const k = cwbEvEventKpKey(e);
    if (!failByKp.has(k)) failByKp.set(k, []);
    failByKp.get(k).push(e);
  }
  for (const entry of failByKp.entries()) {
    const k = entry[0], list = entry[1];
    if (list.length < 2) continue;
    const pathArr = list[list.length - 1].object.path || [];
    const title = pathArr[pathArr.length - 1] || k;
    const pid = 'auto_weak_' + cwbEvHash32(k, 2166136261).toString(16);
    if (items.has(pid) || forgotten.has(pid)) continue;
    items.set(pid, {
      id: pid, kind: 'weakness',
      text: '薄弱点：' + title + '（累计 ' + list.length + ' 次未通过作答/复习）',
      evidenceIds: list.slice(-5).map((e) => e.id), editedByUser: false, autoDerived: true, sourceReportId: null
    });
  }

  // 3) 可选外部补充条目（仅补尚未存在的 id，方便对照测试）
  for (const ex of (Array.isArray(extraItems) ? extraItems : [])) {
    if (ex && ex.id && !items.has(ex.id) && !forgotten.has(ex.id)) {
      items.set(ex.id, Object.assign({ kind: normPKind(ex.kind), text: '', evidenceIds: [], editedByUser: false, autoDerived: false, sourceReportId: null }, ex));
    }
  }

  const out = [];
  for (const item of items.values()) {
    const evIds = Array.isArray(item.evidenceIds) ? item.evidenceIds.slice(0, 20) : [];
    const liveIds = evIds.filter((id) => activeIds.has(id));
    const missingIds = evIds.filter((id) => !activeIds.has(id));
    const hasLive = liveIds.length > 0;
    out.push({
      id: item.id, kind: item.kind, kindLabel: kindLabels[item.kind] || item.kind, text: item.text,
      evidenceIds: evIds, liveEvidenceIds: liveIds, missingEvidenceIds: missingIds,
      speculative: !hasLive,
      statusLabel: hasLive ? (item.autoDerived ? '事件重放证据支撑' : '有证据支撑（可查看引用）') : (evIds.length ? '推测（支撑证据已撤回/删除）' : '推测（未挂证据）'),
      editedByUser: Boolean(item.editedByUser), autoDerived: Boolean(item.autoDerived),
      sourceReportId: item.sourceReportId || null,
      evidenceSummaries: liveIds.slice(0, 5).map((id) => {
        const ev = allEventById.get(id);
        return ev ? { id: id, ts: ev.ts, verb: ev.verb, source: ev.source, headline: cwbEvDescribeResult(ev) } : null;
      }).filter(Boolean)
    });
  }
  out.sort((a, b) => (a.speculative === b.speculative ? a.id.localeCompare(b.id) : (a.speculative ? 1 : -1)));
  return out;
}
function cwbEvGuessKnowledgeType(obj) {
  const o = obj || {};
  const raw = o.knowledgeType || (o.meta && o.meta.knowledgeType) || o.typeHint || '';
  if (CWB_EV_KNOWLEDGE_TYPES.indexOf(raw) >= 0) return raw;
  const text = cwbEvCleanStr([o.title, o.question, o.point, o.subject, o.lessonTitle].filter(Boolean).join(' '), 200);
  if (/公式|表达式|传递函数|超调量|调节时间|根轨迹|增益|带宽|相角裕度|截止频率|误差系数|特征方程/.test(text)) return 'formula';
  if (/步骤|流程|作图|画.*图|劳斯判据|奈奎斯特|奈氏|稳定性判据|求解步骤|画法/.test(text)) return 'steps';
  if (/概念|定义|原理|为什么|理解|解释|物理意义|区别|联系|设计思想/.test(text)) return 'concept';
  if (/设计|校正|综合|控制器设计|超前校正|滞后校正|PID.*参数/.test(text)) return 'design';
  if (/记忆|简答|定义背诵|符号含义/.test(text)) return 'memory';
  return 'formula';
}
function cwbEvKnowledgeTypeLabel(t) {
  const map = { formula: '公式类（服务端判分卡）', steps: '步骤类（服务端判分卡）', memory: '记忆类（服务端判分卡）', concept: '概念类（讲一遍结构化批改）', design: '设计类（讲一遍结构化批改）' };
  return map[t] || map.formula;
}
function cwbEvExpandTexGroups(str) {
  let t = String(str || '');
  const readGroup = (pos) => {
    while (pos < t.length && /\s/.test(t[pos])) pos++;
    if (t[pos] !== '{') return null;
    let depth = 0;
    for (let j = pos; j < t.length; j++) {
      if (t[j] === '{') depth++;
      else if (t[j] === '}') { depth--; if (depth === 0) return { inner: t.slice(pos + 1, j), end: j + 1 }; }
    }
    return null;
  };
  for (let guard = 0; guard < 6; guard++) {
    let out = '';
    let changed = false;
    for (let i = 0; i < t.length; i++) {
      if (t.startsWith('\\frac', i) || t.startsWith('\\dfrac', i) || t.startsWith('\\tfrac', i)) {
        const off = t.startsWith('\\frac', i) ? 5 : 6;
        const g1 = readGroup(i + off);
        const g2 = g1 ? readGroup(g1.end) : null;
        if (g1 && g2) {
          out += '(' + cwbEvExpandTexGroups(g1.inner) + ')/(' + cwbEvExpandTexGroups(g2.inner) + ')';
          i = g2.end - 1; changed = true; continue;
        }
      }
      if (t.startsWith('\\sqrt', i)) {
        const g = readGroup(i + 5);
        if (g) { out += 'sqrt(' + cwbEvExpandTexGroups(g.inner) + ')'; i = g.end - 1; changed = true; continue; }
      }
      out += t[i];
    }
    t = out;
    if (!changed) break;
  }
  return t;
}
function cwbEvNormalizeFormulaText(s) {
  let t = String(s || '')
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([A-Za-z0-9])/g, 'sqrt($1)')
    .replace(/（/g, '(').replace(/）/g, ')');
  t = cwbEvExpandTexGroups(t);
  t = t.normalize('NFKC').toLowerCase();
  t = t.replace(/\\left|\\right|\\!|\\,|\\;|\\:/g, '');
  t = t.replace(/\\zeta/g, 'zeta').replace(/ζ/g, 'zeta');
  t = t.replace(/\\omega/g, 'omega').replace(/ω/g, 'omega');
  t = t.replace(/\\pi/g, 'pi').replace(/π/g, 'pi');
  t = t.replace(/\\exp/g, 'exp').replace(/\\cdot|\\times/g, '*');
  t = t.replace(/\$/g, '').replace(/\s+/g, '').replace(/\*/g, '');
  t = t.replace(/\{([^{}]*)\}/g, '($1)');
  t = t.replace(/e\^\(/g, 'exp(').replace(/e\^([a-z0-9.-]+)/g, 'exp($1)');
  // 保护 sqrt( 与 exp( 的配对括号，去除其余分组括号
  const outChars = [];
  const keepStack = [];
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '(') {
      const pre4 = t.slice(Math.max(0, i - 4), i);
      const keep = pre4 === 'sqrt' || t.slice(Math.max(0, i - 3), i) === 'exp';
      keepStack.push(keep);
      if (keep) outChars.push('(');
    } else if (ch === ')') {
      const keep = keepStack.length ? keepStack.pop() : false;
      if (keep) outChars.push(')');
    } else outChars.push(ch);
  }
  let protectedS = outChars.join('').replace(/omega_?n/g, 'wn').replace(/_/g, '');
  return protectedS;
}
function cwbEvGradeCardDeterministic(card, userAnswer) {
  if (!card || typeof card !== 'object') return { pass: false, score: 0, method: 'invalid-card', feedback: '判分卡不存在' };
  const ans = String(userAnswer === undefined || userAnswer === null ? '' : userAnswer).trim();
  if (!ans) return { pass: false, score: 0, method: card.inputKind || 'text', feedback: '作答为空，请先独立写下你的答案再提交判分' };
  if (card.inputKind === 'choice') {
    const cleanChoice = (v) => String(v || '').trim().normalize('NFKC').toUpperCase().replace(/[.、)）\s]/g, '');
    const ua = cleanChoice(ans);
    const exp = cleanChoice(card.expected);
    const pass = Boolean(exp) && ua === exp;
    return { pass: pass, score: pass ? 100 : 0, method: 'choice-letter', feedback: pass ? '选项正确' : '选项不正确，建议回看对应定义或先用 L1 思路提示' };
  }
  if (card.inputKind === 'number') {
    const m = ans.replace(/,/g, '').match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    const num = m ? Number(m[0]) : NaN;
    const target = Number(card.numericValue);
    if (!Number.isFinite(num) || !Number.isFinite(target)) return { pass: false, score: 0, method: 'number', feedback: '请填写数值结果（可带小数）' };
    const tol = Math.max(0, Number(card.tolerance) || Math.abs(target) * 0.01 || 0.01);
    const pass = Math.abs(num - target) <= tol;
    const score = pass ? 100 : Math.max(0, Math.round((100 - Math.min(100, Math.abs(num - target) / (Math.abs(target) || 1) * 100)) * 10) / 10);
    return { pass: pass, score: score, method: 'number-tolerance', feedback: pass ? '数值结果在允许误差内，正确' : '数值偏差超出容差，检查代入单位与计算步骤' };
  }
  if (Array.isArray(card.groups) && card.groups.length) {
    const low = ans.toLowerCase().replace(/\s+/g, '');
    let hit = 0;
    const missingGroupHints = [];
    card.groups.forEach((grp, gi) => {
      const tokens = (Array.isArray(grp) ? grp : [grp]).map((x) => String(x).toLowerCase().replace(/\s+/g, '')).filter(Boolean);
      const ok = tokens.some((tk) => low.indexOf(tk) >= 0);
      if (ok) hit++;
      else missingGroupHints.push('第 ' + (gi + 1) + ' 个要点');
    });
    const forbidden = Array.isArray(card.forbidden) ? card.forbidden.filter((f) => f && low.indexOf(String(f).toLowerCase()) >= 0) : [];
    const ratio = hit / card.groups.length;
    const passRatio = typeof card.passRatio === 'number' ? card.passRatio : 0.999;
    const pass = ratio >= passRatio && forbidden.length === 0;
    return {
      pass: pass, score: Math.round(ratio * 100), method: 'keyword-groups',
      matchedGroups: hit, totalGroups: card.groups.length,
      feedback: pass ? '要点覆盖完整且无错误表述，判为通过' : ('覆盖了 ' + hit + '/' + card.groups.length + ' 个核心要点（还差：' + missingGroupHints.join('、') + '）' + (forbidden.length ? '；含有需修正的表述' : ''))
    };
  }
  const expectedList = (Array.isArray(card.expected) ? card.expected : (card.expected ? [card.expected] : [])).map(cwbEvNormalizeFormulaText).filter(Boolean);
  const userNorm = cwbEvNormalizeFormulaText(ans);
  const pass = expectedList.length > 0 && expectedList.indexOf(userNorm) >= 0;
  return {
    pass: pass, score: pass ? 100 : 0, method: 'formula-normalized',
    feedback: pass ? '表达式等价，判为通过' : '表达式与标准形式尚未等价（请检查分子分母、根号范围与指数符号；不确定可先点 L1 思路提示）'
  };
}
function cwbEvValidateFeynmanStructure(parsed, materialAnchors, speechText) {
  const p = parsed && typeof parsed === 'object' ? parsed : {};
  const anchors = Array.isArray(materialAnchors) ? materialAnchors : [];
  const validAnchorIds = new Set(anchors.map((a) => String(a.id)));
  const speech = String(speechText || '');
  const cleanPointList = (arr, kind) => {
    const out = [];
    for (const item of Array.isArray(arr) ? arr : []) {
      if (!item || typeof item !== 'object') continue;
      if (kind === 'covered') {
        const point = cwbEvCleanStr(item.point, 160);
        const quote = cwbEvCleanStr(item.quote, 240);
        if (!point) continue;
        const a = cwbEvCleanStr(item.anchor, 20);
        out.push({ point: point, quote: quote, quoteVerified: Boolean(quote && speech.indexOf(quote) >= 0), anchor: validAnchorIds.has(a) ? a : null });
      } else if (kind === 'missing') {
        const point = cwbEvCleanStr(item.point, 160);
        if (!point) continue;
        const a = cwbEvCleanStr(item.anchor, 20);
        out.push({ point: point, why: cwbEvCleanStr(item.why, 200), anchor: validAnchorIds.has(a) ? a : null });
      } else {
        const claim = cwbEvCleanStr(item.claim, 240);
        const correction = cwbEvCleanStr(item.correction, 240);
        if (!claim && !correction) continue;
        const a = cwbEvCleanStr(item.anchor, 20);
        out.push({ claim: claim, correction: correction, claimQuoteVerified: Boolean(claim && speech.indexOf(claim) >= 0), anchor: validAnchorIds.has(a) ? a : null });
      }
    }
    return out.slice(0, 20);
  };
  const covered = cleanPointList(p.covered, 'covered');
  const missing = cleanPointList(p.missing, 'missing');
  const wrong = cleanPointList(p.wrong, 'wrong');
  const citations = [];
  for (const c of Array.isArray(p.citations) ? p.citations : []) {
    if (!c || typeof c !== 'object') continue;
    const a = cwbEvCleanStr(c.anchor, 20);
    if (!validAnchorIds.has(a)) continue;
    citations.push({ anchor: a, label: cwbEvCleanStr(c.label, 60) || (anchors.find((x) => x.id === a) || {}).label || a });
  }
  const scoreRaw = Number(p.score);
  const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : (covered.length ? 70 : 40);
  const passRaw = Boolean(p.pass);
  const pass = passRaw && wrong.length === 0 && score >= 70 && covered.length >= 1 && missing.length <= 1;
  const passAdjustedByGate = passRaw !== pass;
  const anchorCount = citations.length + covered.filter((c) => c.anchor).length + missing.filter((m) => m.anchor).length + wrong.filter((w) => w.anchor).length;
  return {
    pass: pass, score: score, covered: covered, missing: missing, wrong: wrong,
    citations: citations, anchorCount: anchorCount, passAdjustedByGate: passAdjustedByGate,
    summary: cwbEvCleanStr(p.summary, 300) || (pass ? '讲一遍整体准确，核心要点已覆盖。' : '讲一遍还有缺口或错误点，按缺失清单补充后再讲一遍。'),
    grader: 'server-feynman-structured'
  };
}

const CWB_EV_LEVEL_COLORS = Object.freeze(['#94a3b8', '#60a5fa', '#38bdf8', '#f59e0b', '#22c55e']);
function cwbEvLevelColor(level) {
  const i = Math.max(0, Math.min(4, Number(level) || 0));
  return CWB_EV_LEVEL_COLORS[i];
}
function cwbEvMatchKpMastery(masteryByKp, query) {
  const map = masteryByKp && typeof masteryByKp === 'object' ? masteryByKp : {};
  const q = query && typeof query === 'object' ? query : { title: String(query || '') };
  if (q.kpPath) {
    const p = Array.isArray(q.kpPath) ? cwbEvCleanPath(q.kpPath) : cwbEvCleanPath(String(q.kpPath).split('>'));
    if (p.length) {
      const k = cwbEvKpKeyFromPath(p);
      if (map[k]) return map[k];
    }
  }
  const t = cwbEvNormKpText(q.title || q.point || q.name || '');
  if (!t) return null;
  const sub = cwbEvNormKpText(q.subject || '');
  const chap = cwbEvNormKpText(q.chapter || q.chapterTitle || '');
  const keys = Object.keys(map).sort();
  const subjectOk = (m) => {
    if (!sub) return true;
    const p0 = cwbEvNormKpText(m.path && m.path[0] ? m.path[0] : '');
    if (!p0) return true;
    return p0.indexOf(sub) >= 0 || sub.indexOf(p0) >= 0;
  };
  for (const k of keys) {
    const m = map[k];
    if (!m) continue;
    const mt = cwbEvNormKpText(m.title || (m.path && m.path[m.path.length - 1]) || '');
    if (mt !== t || !subjectOk(m)) continue;
    if (chap && m.path && m.path.length >= 2) {
      const mc = cwbEvNormKpText(m.path[m.path.length - 2]);
      if (mc && mc.indexOf(chap) < 0 && chap.indexOf(mc) < 0 && mc !== '间隔复习' && mc !== '阶段') continue;
    }
    return m;
  }
  for (const k of keys) {
    const m = map[k];
    if (!m || !subjectOk(m)) continue;
    const mt = cwbEvNormKpText(m.title || '');
    if (mt.length >= 4 && (mt.indexOf(t) >= 0 || t.indexOf(mt) >= 0)) return m;
  }
  return null;
}

/* === EVIDENCE PURE CORE END === */

// ── 证据层服务端事件日志与掌握门（JSONL 只追加不可变 + 坏行隔离 + 失败审计；仅挂在 /api/control-workbench/evidence）──
const EVIDENCE_ROUTE = '/api/control-workbench/evidence'
const EVIDENCE_MAX_BODY = 12 * 1024 * 1024
let evidenceWriteChain = Promise.resolve()
let evidenceReadCache = { mtimeMs: -1, size: -1, value: null }
let evidenceCustomCardsCache = { mtimeMs: -1, size: -1, cards: [] }
const evidenceHintMemory = new Map()
const evidenceWriteStats = { writtenTotal: 0, failedTotal: 0, rejectedTotal: 0, lastError: null, lastErrorAt: null }

function evidencePaths() {
  return {
    logFile: path.join(TOOLS_DIR, '学习证据事件.jsonl'),
    failureFile: path.join(TOOLS_DIR, '学习证据写入失败.jsonl'),
    cardsFile: path.join(TOOLS_DIR, '证据判分卡.local.json'),
    reportDir: path.join(TOOLS_DIR, '证据报告'),
    reportLedger: path.join(TOOLS_DIR, '学习证据已导入报告.json'),
    reviewCsv: path.join(TOOLS_DIR, '复习记录.csv'),
    wrongBook: path.join(WORKBENCH_ROOT, '01-自动控制原理', '错题本.md'),
    videoHistory: path.join(TOOLS_DIR, '网课历史.json'),
    videoLib: path.join(TOOLS_DIR, '网课库.json'),
  }
}

function evidenceReadJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function evidenceLoadState(force) {
  const file = evidencePaths().logFile
  try {
    if (!fs.existsSync(file)) {
      const empty = { events: [], quarantined: [], quarantinedCount: 0, linesTotal: 0, bytes: 0, duplicateLinesSkipped: 0, exists: false }
      evidenceReadCache = { mtimeMs: -1, size: -1, value: empty }
      return empty
    }
    const st = fs.statSync(file)
    if (!force && evidenceReadCache.value && evidenceReadCache.mtimeMs === st.mtimeMs && evidenceReadCache.size === st.size) return evidenceReadCache.value
    const raw = fs.readFileSync(file, 'utf8')
    const lines = raw.split('\n')
    const events = []
    const seen = new Set()
    const quarantined = []
    let quarantinedCount = 0
    let duplicateLinesSkipped = 0
    let nonEmptyLines = 0
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line || !line.trim()) continue
      nonEmptyLines++
      let parsed = null
      try {
        parsed = JSON.parse(line)
      } catch {
        quarantinedCount++
        if (quarantined.length < 50) quarantined.push({ line: i + 1, reason: 'JSON 解析失败（可能是写入中断撕裂行）', preview: line.slice(0, 120) })
        continue
      }
      const norm = cwbEvNormalizeEvent(parsed, { allowDefaults: false })
      if (!norm.ok) {
        quarantinedCount++
        if (quarantined.length < 50) quarantined.push({ line: i + 1, reason: norm.error, preview: line.slice(0, 120) })
        continue
      }
      if (seen.has(norm.event.id)) { duplicateLinesSkipped++; continue }
      seen.add(norm.event.id)
      events.push(norm.event)
    }
    const out = { events, quarantined, quarantinedCount, linesTotal: nonEmptyLines, bytes: st.size, duplicateLinesSkipped, exists: true }
    evidenceReadCache = { mtimeMs: st.mtimeMs, size: st.size, value: out }
    return out
  } catch (error) {
    const msg = error && error.message ? error.message : String(error)
    evidenceWriteStats.failedTotal++
    evidenceWriteStats.lastError = msg
    evidenceWriteStats.lastErrorAt = new Date().toISOString()
    return { events: [], quarantined: [], quarantinedCount: 0, linesTotal: 0, bytes: 0, duplicateLinesSkipped: 0, exists: true, readError: msg }
  }
}

function evidenceRecordFailure(stage, reason, attemptedIds) {
  const msg = String(reason || '未知错误').slice(0, 300)
  evidenceWriteStats.failedTotal++
  evidenceWriteStats.lastError = msg
  evidenceWriteStats.lastErrorAt = new Date().toISOString()
  try {
    const file = evidencePaths().failureFile
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const line = JSON.stringify({
      ts: evidenceWriteStats.lastErrorAt,
      stage: String(stage || 'unknown').slice(0, 40),
      reason: msg,
      attemptedIds: Array.isArray(attemptedIds) ? attemptedIds.slice(0, 20) : [],
    }) + '\n'
    fs.appendFileSync(file, line, 'utf8')
  } catch {
    // 连失败审计文件都不可写时只保留内存计数与 lastError，绝不向业务抛异常
  }
}

function evidenceFailureSummary() {
  const file = evidencePaths().failureFile
  let count = evidenceWriteStats.failedTotal
  let lastLineInfo = null
  try {
    if (fs.existsSync(file)) {
      const st = fs.statSync(file)
      const fd = fs.openSync(file, 'r')
      try {
        const len = Math.min(st.size, 65536)
        const buf = Buffer.alloc(len)
        fs.readSync(fd, buf, 0, len, Math.max(0, st.size - len))
        const tail = buf.toString('utf8').trim()
        const lines = tail ? tail.split('\n') : []
        if (st.size <= 65536) count = Math.max(count, lines.length)
        else count = Math.max(count, lines.length)
        if (lines.length) {
          const last = JSON.parse(lines[lines.length - 1])
          lastLineInfo = { ts: last.ts || null, stage: last.stage || null, reason: String(last.reason || '').slice(0, 200) }
        }
      } finally { fs.closeSync(fd) }
    }
  } catch {
    if (evidenceWriteStats.lastError) lastLineInfo = { ts: evidenceWriteStats.lastErrorAt, stage: 'memory', reason: evidenceWriteStats.lastError }
  }
  return {
    failedTotal: count,
    rejectedTotal: evidenceWriteStats.rejectedTotal,
    writtenTotal: evidenceWriteStats.writtenTotal,
    lastError: evidenceWriteStats.lastError,
    lastErrorAt: evidenceWriteStats.lastErrorAt,
    lastFailureRecord: lastLineInfo,
  }
}

async function evidenceAppendEvents(rawList, opts) {
  const o = opts || {}
  const run = async () => {
    const incoming = Array.isArray(rawList) ? rawList : []
    if (!incoming.length) return { ok: true, appended: 0, imported: 0, skippedDuplicate: 0, skippedExisting: 0, rejected: [], totalEvents: evidenceLoadState().events.length }
    try {
      const state = evidenceLoadState(true)
      const allowDefaults = Boolean(o.allowDefaults)
      const nowIso = new Date().toISOString()
      const valid = []
      const rejected = []
      for (let i = 0; i < incoming.length; i++) {
        const norm = cwbEvNormalizeEvent(incoming[i], { allowDefaults, nowIso })
        if (norm.ok) valid.push(norm.event)
        else rejected.push({ index: i, id: incoming[i] && incoming[i].id ? String(incoming[i].id).slice(0, 50) : null, reason: norm.error })
      }
      if (rejected.length) {
        evidenceWriteStats.rejectedTotal += rejected.length
        evidenceRecordFailure('schema-reject', '拒绝 ' + rejected.length + ' 条不合法事件：' + rejected.slice(0, 3).map((r) => '#' + (r.index + 1) + ' ' + r.reason).join('；'), rejected.map((r) => r.id).filter(Boolean))
      }
      if (o.atomic && rejected.length) {
        return { ok: false, error: '原子写入已整批拒绝：存在 ' + rejected.length + ' 条不合法事件，未写入任何一条', appended: 0, imported: 0, skippedDuplicate: 0, rejected }
      }
      const filt = cwbEvFilterNewById(valid, state.events)
      const fresh = filt.fresh
      if (fresh.length) {
        const file = evidencePaths().logFile
        fs.mkdirSync(path.dirname(file), { recursive: true })
        let prefix = ''
        try {
          if (fs.existsSync(file)) {
            const st = fs.statSync(file)
            if (st.size > 0) {
              const fdR = fs.openSync(file, 'r')
              try {
                const b = Buffer.alloc(1)
                fs.readSync(fdR, b, 0, 1, st.size - 1)
                if (b[0] !== 10) prefix = '\n'
              } finally { fs.closeSync(fdR) }
            }
          }
        } catch {
          // 末尾换行探测失败不阻塞正常追加
        }
        const payload = prefix + fresh.map((ev) => JSON.stringify(ev)).join('\n') + '\n'
        const fd = fs.openSync(file, 'a')
        try {
          fs.writeSync(fd, payload, null, 'utf8')
          fs.fsyncSync(fd)
        } finally {
          fs.closeSync(fd)
        }
        evidenceReadCache.mtimeMs = -1
        evidenceWriteStats.writtenTotal += fresh.length
      }
      const totalAfter = state.events.length + fresh.length
      return {
        ok: true,
        appended: fresh.length,
        imported: fresh.length,
        skippedDuplicate: filt.skippedExisting + filt.duplicateInBatch,
        skippedExisting: filt.skippedExisting,
        duplicateInBatch: filt.duplicateInBatch,
        rejected,
        totalEvents: totalAfter,
      }
    } catch (error) {
      const msg = error && error.message ? error.message : String(error)
      evidenceRecordFailure('append-exception', msg, incoming.map((x) => (x && x.id) || '').filter(Boolean))
      return { ok: false, error: '证据日志写入失败（原流程不受影响，已记失败审计）：' + msg, appended: 0, imported: 0, skippedDuplicate: 0, rejected: [], totalEvents: evidenceLoadState().events.length }
    }
  }
  const next = evidenceWriteChain.then(run, run)
  evidenceWriteChain = next.catch(() => {})
  return next
}

async function evidenceAppendSafeForServerHook(events, sourceTag) {
  try {
    const r = await evidenceAppendEvents(events, { allowDefaults: false })
    if (!r.ok) evidenceRecordFailure('server-hook', sourceTag + ': ' + (r.error || 'append failed'), (events || []).map((e) => (e && e.id) || '').filter(Boolean))
    return r
  } catch (error) {
    const msg = error && error.message ? error.message : String(error)
    evidenceRecordFailure('server-hook-exception', sourceTag + ': ' + msg, [])
    return { ok: false, error: msg, appended: 0 }
  }
}

// 服务端判分卡库：期望答案/关键词组/数值/完整解法只存于服务端本块，publicCard 永不返回这些字段，prompt 永不拼接这些字段
const CWB_EV_SERVER_CARD_BANK = Object.freeze([
  Object.freeze({
    cardId: 'card-overshoot-sigma', knowledgeType: 'formula', inputKind: 'text',
    subject: '自动控制原理', chapter: '第3章 时域分析', point: '二阶系统超调量公式',
    title: '超调量 σ% 的核心指数表达式', question: '欠阻尼二阶系统（0<ζ<1）的单位阶跃响应超调量 σ% 中，指数因子 σ% = 100 × [ ? ]。请只填写中括号内的指数表达式（可用 exp(...) 或 e^... 写法）。',
    expected: ['exp(-pi*zeta/sqrt(1-zeta^2))'], passRatio: 1,
    explanation: '超调来自衰减包络在峰值时刻的幅度：指数部分是 e 的负指数幂，指数大小由 πζ/√(1-ζ²) 决定（不含 ωn，因为峰值时刻 ωd·tp=π 把 ωn 约掉了）。',
    solution: '推导：二阶欠阻尼单位阶跃响应 c(t)=1-(e^{-ζωn t}/√(1-ζ²))·sin(ωd t+θ)，求导令其为 0 得峰值时刻 tp=π/ωd。代入包络因子 e^{-ζωn·π/(ωn√(1-ζ²))}=exp(-πζ/√(1-ζ²))，故超调量 σ = exp(-πζ/√(1-ζ²))（写成百分比再乘 100%）。',
    sourceAnchors: Object.freeze([{ id: 'a1', label: '二阶欠阻尼时域指标·板书锚点', text: '欠阻尼二阶系统的衰减包络由阻尼项 e^{-ζωn t} 控制，阻尼振荡频率 ωd=ωn√(1-ζ²)，相邻峰谷间隔由 π/ωd 决定。' }]),
  }),
  Object.freeze({
    cardId: 'card-peak-time-tp', knowledgeType: 'formula', inputKind: 'text',
    subject: '自动控制原理', chapter: '第3章 时域分析', point: '二阶系统峰值时间',
    title: '峰值时间 tp 表达式', question: '欠阻尼二阶系统单位阶跃响应第一次到达峰值的时刻 tp（用自然频率 ωn 与阻尼比 ζ 表示，例如用 wn 或 omega_n 代替 ωn）。',
    expected: ['pi/(wn*sqrt(1-zeta^2))'],
    explanation: '峰值时间等于半个阻尼振荡周期：π 除以阻尼振荡频率 ωd。注意分母是 ωd=ωn√(1-ζ²)，不是 ωn 本身。',
    solution: 'tp = π/ωd = π/(ωn√(1-ζ²))，其中 ωd = ωn√(1-ζ²) 为阻尼振荡角频率。',
    sourceAnchors: Object.freeze([{ id: 'a1', label: '二阶欠阻尼时域指标·板书锚点', text: '阻尼振荡角频率 ωd = ωn√(1-ζ²)，单位阶跃响应的振荡项为 sin(ωd t + φ)，极值点间隔半个振荡周期。' }]),
  }),
  Object.freeze({
    cardId: 'card-routh-condition', knowledgeType: 'memory', inputKind: 'text',
    subject: '自动控制原理', chapter: '第3章 时域分析', point: '劳斯稳定判据充要条件',
    title: '劳斯稳定判据结论表述', question: '用劳斯（Routh）稳定判据判断线性连续闭环系统稳定的充要条件是什么？请用自己的话写一句完整结论（说明看劳斯表哪一列、满足什么条件）。',
    groups: [['第一列', '首列'], ['符号', '正负'], ['不变号', '不变', '相同', '全正', '都正', '一致']],
    explanation: '记忆锚点三要素：① 看劳斯表的哪一列；② 看这一列元素的什么属性；③ 稳定要求该属性具有什么一致性（正实部闭环极点个数等于该列符号改变次数）。',
    solution: '充要条件：劳斯表第一列各元素符号相同（不变号，对正增益特征方程即全为正），则系统闭环稳定；第一列符号改变次数等于右半 s 平面闭环极点个数。',
    sourceAnchors: Object.freeze([{ id: 'a1', label: '稳定性判据·劳斯阵列结构', text: '劳斯表由特征方程系数排成首两行递推得到，右半平面根的数目与劳斯表首列元素符号改变次数相等。' }]),
  }),
  Object.freeze({
    cardId: 'card-steady-error-steps', knowledgeType: 'steps', inputKind: 'text',
    subject: '自动控制原理', chapter: '第3章 时域分析', point: '稳态误差求取规范步骤',
    title: '终值定理求稳态误差步骤', question: '用终值定理求单位反馈系统稳态误差 ess 时，为什么不能拿到误差传递函数直接求极限？请按先后顺序写出规范的三个关键动作（先确认什么条件、再处理什么量、最后用什么定理/公式）。',
    groups: [['稳定', '闭环极点'], ['误差', '传递函数', 'e(s)', 'E(s)', 'kv', 'kp', '系数'], ['终值定理', '终值', 'sE(s)', 's*E(s)', 'ess']],
    explanation: '顺序链：终值定理有适用前提（sE(s) 极点必须全在左半平面，即闭环稳定）→ 先写出误差象函数 E(s) 或静态误差系数 → 对 e(∞) = lim sE(s)（s→0）求值并代入给定输入幅值。',
    solution: '① 先判闭环稳定性（或用稳定裕度确认），保证 sE(s) 极点均在左半平面（终值定理适用条件）；② 由给定输入 R(s) 与系统结构写出误差象函数 E(s)=R(s)/(1+G(s))（或对应静态误差系数 Kp/Kv/Ka）；③ 用终值定理 ess=lim_{s→0} sE(s) 代入计算并化简。',
    sourceAnchors: Object.freeze([{ id: 'a1', label: '终值定理适用条件·板书锚点', text: '终值定理 lim_{t→∞} e(t) = lim_{s→0} sE(s) 仅在 sE(s) 的所有极点位于 s 左半平面（或在原点单极点）时成立，因此求稳态误差前必须确认闭环稳定。' }]),
  }),
  Object.freeze({
    cardId: 'card-first-order-tc', knowledgeType: 'formula', inputKind: 'number',
    subject: '自动控制原理', chapter: '第2章 数学模型', point: '闭环时间常数计算',
    title: '单位反馈一阶闭环时间常数（数值）', question: '单位负反馈系统开环传递函数 G(s)=2/(s+1)，闭环传递函数化为一阶标准形后，闭环时间常数 T 是多少秒？（只填数值，单位秒）',
    numericValue: 1 / 3, tolerance: 0.01,
    explanation: '单位负反馈闭环 Φ(s)=G(s)/(1+G(s))。先通分合并分母成 s 的一次项与常数项之比，再把 s 系数化成标准形 T·s+1 读出 T。',
    solution: 'Φ(s) = [2/(s+1)] / [1 + 2/(s+1)] = 2/(s+3) = (2/3)/( (1/3)s + 1 )，所以闭环时间常数 T = 1/3 ≈ 0.333 秒。',
    sourceAnchors: Object.freeze([{ id: 'a1', label: '反馈化简与标准形·板书锚点', text: '单位负反馈闭环传递函数为 G/(1+G)；一阶惯性环节标准形为 K/(Ts+1)，其中 T 是 s 的系数与常数项之比。' }]),
  }),
])

function evidenceLoadCustomCards() {
  const file = evidencePaths().cardsFile
  try {
    if (!fs.existsSync(file)) { evidenceCustomCardsCache = { mtimeMs: -1, size: -1, cards: [] }; return [] }
    const st = fs.statSync(file)
    if (evidenceCustomCardsCache.mtimeMs === st.mtimeMs && evidenceCustomCardsCache.size === st.size) return evidenceCustomCardsCache.cards
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    const cards = Array.isArray(raw && raw.cards) ? raw.cards.filter((c) => c && typeof c.cardId === 'string') : []
    evidenceCustomCardsCache = { mtimeMs: st.mtimeMs, size: st.size, cards }
    return cards
  } catch {
    return evidenceCustomCardsCache.cards || []
  }
}
function evidenceSaveCustomCard(card) {
  const existing = evidenceLoadCustomCards().filter((c) => c.cardId !== card.cardId)
  const next = existing.concat([card])
  const file = evidencePaths().cardsFile
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ schema: 1, cards: next }, null, 2) + '\n', 'utf8')
  evidenceCustomCardsCache = { mtimeMs: -1, size: -1, cards: next }
}
function evidenceFindCard(cardId) {
  const id = String(cardId || '')
  const builtin = CWB_EV_SERVER_CARD_BANK.find((c) => c.cardId === id)
  if (builtin) return builtin
  return evidenceLoadCustomCards().find((c) => c.cardId === id) || null
}
function evidencePublicCard(card) {
  if (!card) return null
  return {
    cardId: card.cardId, knowledgeType: card.knowledgeType, inputKind: card.inputKind || 'text',
    subject: card.subject || '自动控制原理', chapter: card.chapter || '综合', point: card.point || card.title || card.cardId,
    title: card.title || card.point || card.cardId, question: card.question || '',
    options: Array.isArray(card.options) ? card.options.slice() : undefined,
    kpPath: card.kpPath || [card.subject || '自动控制原理', card.chapter || '综合', card.point || card.title].join('>'),
    sourceAnchors: Array.isArray(card.sourceAnchors) ? card.sourceAnchors.map((a) => ({ id: a.id, label: a.label, text: a.text })) : [],
    custom: Boolean(card.custom),
  }
}
// 提示轮次结算（consume-on-grade）：只统计最后一次判分提交之后的 asked 事件。提交判分即结算本轮，下一次独立重做从 hint_level=0 起算。
function evidenceHintLevelForCard(cardId) {
  const id = String(cardId || '')
  if (!id) return 0
  const state = evidenceLoadState()
  let lastAnswerIdx = -1
  for (let k = 0; k < state.events.length; k++) {
    const e = state.events[k]
    if (e.verb === 'answered' && e.meta && e.meta.cardId === id) lastAnswerIdx = k
  }
  let maxH = 0
  for (let k = lastAnswerIdx + 1; k < state.events.length; k++) {
    const e = state.events[k]
    if (e.verb === 'asked' && e.meta && (e.meta.cardId === id || e.meta.hintKey === ('card:' + id)) && Number(e.result.hint_level) > maxH) maxH = Number(e.result.hint_level) || 0
  }
  maxH = Math.max(0, Math.min(3, maxH))
  evidenceHintMemory.set(id, maxH)
  return maxH
}
function evidenceHintLevelForKpPath(kpPath) {
  const kpKey = cwbEvKpKeyFromPath(cwbEvCleanPath(kpPath))
  const state = evidenceLoadState()
  let lastExpIdx = -1
  for (let k = 0; k < state.events.length; k++) {
    const e = state.events[k]
    if (e.verb === 'explained' && cwbEvEventKpKey(e) === kpKey) lastExpIdx = k
  }
  let maxH = 0
  for (let k = lastExpIdx + 1; k < state.events.length; k++) {
    const e = state.events[k]
    if (e.verb === 'asked' && cwbEvEventKpKey(e) === kpKey && Number(e.result.hint_level) > maxH) maxH = Number(e.result.hint_level) || 0
  }
  return Math.max(0, Math.min(3, maxH))
}
function cwbEvidenceBuildVideoWatchedEvent(videoId, record, histEntry) {
  try {
    const id = String(videoId || '')
    if (!id || !histEntry) return null
    const ts = cwbEvToIso(histEntry.updated_at) || new Date().toISOString()
    const nowMs = Date.parse(ts) || Date.now()
    const pct = Number(histEntry.percent) || 0;
    const state = evidenceLoadState()
    for (let i = state.events.length - 1; i >= 0; i--) {
      const e = state.events[i]
      if (e.source !== 'video' || e.verb !== 'watched' || e.object.id !== id) continue
      const eMs = Date.parse(e.ts)
      if (nowMs - eMs < 120000 && (pct >= 90) === Boolean(e.meta && e.meta.finishedHint)) return null
      break
    }
    const title = String((record && record.title) || histEntry.title || id).slice(0, 80)
    const pos = Math.round(Number(histEntry.position) || 0)
    const dur = Math.round(Number(histEntry.duration) || 0)
    const r = cwbEvMakeEventSafe({
      ts: ts, verb: 'watched', source: 'video',
      object: { type: 'video', id: id, path: ['网课观看', title, title] },
      result: { success: pct >= 90 ? true : null, score: Math.round(pct * 10) / 10, hint_level: 0, duration_s: pos },
      evidence_ref: '观看进度 ' + pos + '/' + dur + 's（' + pct + '%）',
      meta: { kpPath: '网课观看>' + title + '>' + title, finishedHint: pct >= 90 },
    })
    return r.ok ? r.event : null
  } catch {
    return null
  }
}
function cwbEvidenceParseWrongBookRows(mdText) {
  const lines = String(mdText || '').replace(/\r/g, '').split('\n')
  const start = lines.findIndex((l) => /^##\s+记录表\s*$/.test(l.trim()))
  if (start < 0) return []
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) { end = i; break }
  }
  const out = []
  for (let i = start + 1; i < end; i++) {
    const raw = lines[i].trim()
    if (!raw.startsWith('|')) continue
    const cells = raw.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.replace(/[*`]/g, '').trim())
    if (cells.length < 3) continue
    const date = cells[0]
    const source = cells[1]
    const summary = cells[2]
    if (!/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(date) || !summary || summary === '题目一句话') continue
    out.push({ date: date.replace(/\//g, '-'), source: source, summary: summary, reason: cells[3] || '', rowText: raw.slice(0, 580) })
  }
  return out
}
function evidenceReadReportLedger() {
  const raw = evidenceReadJsonSafe(evidencePaths().reportLedger, { reportIds: [] })
  return Array.isArray(raw && raw.reportIds) ? raw.reportIds.map(String) : []
}
function evidenceStatusPayload() {
  const st = evidenceLoadState()
  const p = evidencePaths()
  return {
    ok: true,
    schema: 1,
    storageKind: 'jsonl-file',
    logFileRelative: '05-工具/学习证据事件.jsonl',
    logExists: Boolean(st.exists),
    bytes: st.bytes,
    linesTotal: st.linesTotal,
    totalEvents: st.events.length,
    quarantinedCount: st.quarantinedCount,
    quarantined: st.quarantined.slice(0, 50),
    duplicateLinesSkipped: st.duplicateLinesSkipped || 0,
    writeStats: evidenceFailureSummary(),
    importedReportCount: evidenceReadReportLedger().length,
    builtInCardCount: CWB_EV_SERVER_CARD_BANK.length,
    cardsDirNote: fs.existsSync(p.reportDir) ? 'exists' : 'not-created-yet',
  }
}

async function evidenceCallLlmJson(system, userPrompt, opts) {
  const runtime = videoOutlineResolveLlmRuntime()
  if (!runtime) return { ok: false, unavailable: true, error: '当前宿主未提供可用的 AI 模型服务，请检查 DSH 模型设置' }
  let candidates = []
  try { candidates = await videoOutlineResolveLlmCandidates(runtime) } catch { candidates = [] }
  if (!Array.isArray(candidates) || !candidates.length) return { ok: false, unavailable: true, error: '未找到已配置的 AI 模型，请检查 DSH 模型设置' }
  let lastError = null
  for (const target of candidates.slice(0, 3)) {
    try {
      const raw = await studyAiLlmText(runtime, target, system, userPrompt, opts || { temperature: 0.2, maxTokens: 1500 })
      const parsed = studyAiParseJsonLoose(raw)
      return { ok: true, parsed: parsed, raw: raw, model: target.provider + '/' + target.model }
    } catch (error) {
      lastError = error
    }
  }
  const msg = lastError && lastError.message ? lastError.message : '模型调用失败'
  return { ok: false, unavailable: /超时|未找到|未提供|模型设置/.test(msg), error: String(msg).slice(0, 300) }
}

function cwbEvidencePublicVerdictWithAnchors(verdict, anchors) {
  const labelOf = (id) => {
    if (!id) return null
    const a = (anchors || []).find((x) => x.id === id)
    return a ? a.label : id
  }
  return {
    pass: verdict.pass, score: verdict.score, summary: verdict.summary,
    covered: verdict.covered.map((c) => ({ point: c.point, quote: c.quote, quoteVerified: c.quoteVerified, anchor: c.anchor, anchorLabel: labelOf(c.anchor) })),
    missing: verdict.missing.map((m) => ({ point: m.point, why: m.why, anchor: m.anchor, anchorLabel: labelOf(m.anchor) })),
    wrong: verdict.wrong.map((w) => ({ claim: w.claim, correction: w.correction, claimQuoteVerified: w.claimQuoteVerified, anchor: w.anchor, anchorLabel: labelOf(w.anchor) })),
    citations: verdict.citations, anchorCount: verdict.anchorCount, passAdjustedByGate: verdict.passAdjustedByGate, grader: verdict.grader,
  }
}

async function handleEvidenceRequest(request) {
  const method = String((request && request.method) || 'GET').toUpperCase()
  if (method === 'GET') {
    const st = evidenceLoadState()
    return jsonResponse(Object.assign({}, evidenceStatusPayload(), {
      action: 'list', events: st.events, derived: cwbEvComputeDerived(st.events),
    }))
  }
  if (method !== 'POST') return jsonResponse({ ok: false, error: '只支持 GET 或 POST' }, 405)
  let body = null
  try {
    const rawText = typeof request.text === 'function' ? await request.text() : JSON.stringify(await request.json())
    if (String(rawText || '').length > EVIDENCE_MAX_BODY) return jsonResponse({ ok: false, error: '请求体过大（上限 12MB）' }, 413)
    body = JSON.parse(rawText || '{}')
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是合法 JSON' }, 400)
  }
  const action = String((body && body.action) || 'list')
  try {
    if (action === 'list' || action === 'status') {
      const st = evidenceLoadState()
      return jsonResponse(Object.assign({}, evidenceStatusPayload(), { action: 'list', events: st.events, derived: cwbEvComputeDerived(st.events) }))
    }
    if (action === 'export') {
      const st = evidenceLoadState()
      return jsonResponse({ ok: true, format: 'cwb-evidence-log-export', schema: 1, exportedAt: new Date().toISOString(), events: st.events, quarantinedCount: st.quarantinedCount, linesTotal: st.linesTotal })
    }
    if (action === 'emit' || action === 'import-events') {
      const items = Array.isArray(body.events) ? body.events : (body.event ? [body.event] : null)
      if (!items) return jsonResponse({ ok: false, error: '缺少 events 数组或 event 对象' }, 400)
      if (items.length > 2000) return jsonResponse({ ok: false, error: '单次最多写入 2000 条事件，请分批提交' }, 413)
      const r = await evidenceAppendEvents(items, { allowDefaults: action === 'import-events' ? true : false })
      return jsonResponse({
        ok: r.ok, action: action, appended: r.appended || 0, imported: r.imported || 0,
        skippedDuplicate: r.skippedDuplicate || 0, skippedExisting: r.skippedExisting || 0,
        rejected: r.rejected || [], totalEvents: r.totalEvents, error: r.error || undefined,
        writeStats: evidenceFailureSummary(),
      }, r.ok ? 200 : 400)
    }
    if (action === 'replay-summary') {
      const st = evidenceLoadState()
      return jsonResponse({ ok: true, eventCount: st.events.length, derived: cwbEvComputeDerived(st.events) })
    }
    if (action === 'backfill') {
      const dryRun = body.dryRun !== false
      const state = evidenceLoadState()
      let reviewCsvText = ''
      try { const f = evidencePaths().reviewCsv; if (fs.existsSync(f)) reviewCsvText = fs.readFileSync(f, 'utf8') } catch { reviewCsvText = '' }
      let wrongMd = ''
      try { const f = evidencePaths().wrongBook; if (fs.existsSync(f)) wrongMd = fs.readFileSync(f, 'utf8') } catch { wrongMd = '' }
      let vHist = {}
      let vTitles = {}
      try {
        const vh = evidenceReadJsonSafe(evidencePaths().videoHistory, {})
        vHist = vh && vh.items && typeof vh.items === 'object' ? vh.items : {}
        const vl = evidenceReadJsonSafe(evidencePaths().videoLib, {})
        if (Array.isArray(vl && vl.videos)) for (const v of vl.videos) if (v && v.id) vTitles[v.id] = v.title || v.name || v.id
      } catch { /* 网课历史只读读取失败按 0 条处理 */ }
      const srv = body.includeServerData === false ? { candidates: [], gaps: {}, counts: {} } : cwbEvBackfillServerData({
        reviewCsvText, wrongRows: cwbEvidenceParseWrongBookRows(wrongMd), videoHistoryItems: vHist, videoTitles: vTitles,
      })
      const loc = body.localSnapshot ? cwbEvBackfillLocalSnapshot(body.localSnapshot) : { candidates: [], gaps: {}, notes: [] }
      const allCand = srv.candidates.concat(loc.candidates)
      const filt = cwbEvFilterNewById(allCand, state.events)
      const perOrigin = {}
      for (const ev of allCand) {
        const k = ev.meta && ev.meta.originSource ? ev.meta.originSource : 'other'
        perOrigin[k] = (perOrigin[k] || 0) + 1
      }
      const gaps = Object.assign({}, srv.gaps, loc.gaps ? {
        boardCompletedNoTimestamp: loc.gaps.boardCompletedNoTimestamp || 0,
        boardSrsNoHistory: loc.gaps.boardSrsNoHistory || 0,
        boardTaughtNoTimestamp: loc.gaps.boardTaughtNoTimestamp || 0,
        studyFlowNoDate: loc.gaps.studyFlowNoDate || 0,
        vibeTeachNoTimestamp: loc.gaps.vibeTeachNoTimestamp || 0,
      } : {}, { notes: (loc.gaps && loc.gaps.notes) || [] })
      let appended = 0
      let writeError = null
      if (!dryRun && filt.fresh.length) {
        const wr = await evidenceAppendEvents(filt.fresh, { allowDefaults: false })
        appended = wr.appended || 0
        if (!wr.ok) writeError = wr.error
      }
      return jsonResponse({
        ok: !writeError, dryRun, candidateCount: allCand.length, newCount: filt.fresh.length,
        alreadyExisting: filt.skippedExisting + filt.duplicateInBatch, appended,
        perOriginCandidates: perOrigin, gaps, rawCounts: srv.counts, writeError,
        totalEventsAfter: dryRun ? state.events.length : evidenceLoadState().events.length,
      })
    }
    if (action === 'list-cards') {
      const custom = evidenceLoadCustomCards().map(evidencePublicCard)
      const builtin = CWB_EV_SERVER_CARD_BANK.map(evidencePublicCard)
      const wantKp = String(body.kpPath || body.point || '')
      return jsonResponse({
        ok: true, cards: builtin.concat(custom),
        kpHint: wantKp,
        hintLevelForCards: Object.fromEntries(builtin.concat(custom).map((c) => [c.cardId, evidenceHintLevelForCard(c.cardId)])),
      })
    }
    if (action === 'prepare-card') {
      const raw = body.card || {}
      const q = cwbEvCleanStr(raw.question, 1000)
      if (!q) return jsonResponse({ ok: false, error: '自定义判分卡缺少 question 题干' }, 400)
      const kType = CWB_EV_KNOWLEDGE_TYPES.indexOf(raw.knowledgeType) >= 0 ? raw.knowledgeType : 'formula'
      const subject = cwbEvCleanStr(raw.subject, 60) || '自定义科目'
      const chapter = cwbEvCleanStr(raw.chapter, 60) || '综合'
      const point = cwbEvCleanStr(raw.point || raw.title, 80) || q.slice(0, 30)
      const cardId = cwbEvCleanStr(raw.cardId, 60) || ('custom_' + cwbEvHash32(subject + '|' + point + '|' + q, 2166136261).toString(16))
      const card = {
        cardId, custom: true, knowledgeType: kType, inputKind: raw.inputKind === 'choice' ? 'choice' : (raw.inputKind === 'number' ? 'number' : 'text'),
        subject, chapter, point, title: cwbEvCleanStr(raw.title, 80) || point, question: q,
        explanation: cwbEvCleanStr(raw.explanation, 500) || '请对照课节板书要点检查你的推理。', solution: cwbEvCleanStr(raw.solution, 1200) || '',
        sourceAnchors: Array.isArray(raw.materialAnchors) ? raw.materialAnchors.slice(0, 10).map((a, i) => ({ id: cwbEvCleanStr(a.id, 20) || ('a' + (i + 1)), label: cwbEvCleanStr(a.label, 60), text: cwbEvCleanStr(a.text, 600) })) : [],
      }
      if (card.inputKind === 'number') card.numericValue = Number(raw.numericValue !== undefined ? raw.numericValue : raw.expected), card.tolerance = Number(raw.tolerance) || undefined
      else if (Array.isArray(raw.groups) && raw.groups.length) card.groups = raw.groups.slice(0, 10)
      else card.expected = Array.isArray(raw.accepted || raw.expected) ? (raw.accepted || raw.expected).slice(0, 12) : [String(raw.accepted || raw.expected || '')]
      if ((card.expected && !card.expected.some(Boolean)) || (card.numericValue !== undefined && !Number.isFinite(card.numericValue))) {
        return jsonResponse({ ok: false, error: '判分卡必须提供可判分的 expected/groups/numericValue（仅存服务端）' }, 400)
      }
      evidenceSaveCustomCard(card)
      return jsonResponse({ ok: true, card: evidencePublicCard(card) })
    }
    if (action === 'grade-card') {
      const card = evidenceFindCard(body.cardId)
      if (!card) return jsonResponse({ ok: false, error: '判分卡不存在或已被移除' }, 404)
      const ans = String(body.answer === undefined || body.answer === null ? '' : body.answer)
      if (ans.length > 4000) return jsonResponse({ ok: false, error: '作答内容过长' }, 413)
      const graded = cwbEvGradeCardDeterministic(card, ans)
      const hintUsed = evidenceHintLevelForCard(card.cardId)
      const downgraded = hintUsed >= 1
      const subject = cwbEvCleanStr(body.subject, 60) || card.subject
      const chapter = cwbEvCleanStr(body.chapter, 60) || card.chapter
      const point = cwbEvCleanStr(body.point, 80) || card.point
      const kpPath = cwbEvCleanStr(body.kpPath, 200) || (subject + '>' + chapter + '>' + point)
      const ev = cwbEvMakeEvent({
        verb: 'answered', source: 'gate',
        object: { type: 'knowledge-point', id: 'kp_' + cwbEvHash32(cwbEvNormKpText(kpPath), 2166136261).toString(16), path: cwbEvCleanPath(kpPath) },
        result: { success: graded.pass, score: graded.score, rating: graded.pass ? 'pass' : 'fail', hint_level: hintUsed, duration_s: Number.isFinite(Number(body.durationS)) ? Math.max(0, Math.round(Number(body.durationS))) : null },
        evidence_ref: 'cardId=' + card.cardId + '（服务端确定性判分，method=' + graded.method + '）',
        meta: { grader: 'server-deterministic', verified: true, cardId: card.cardId, knowledgeType: card.knowledgeType, kpPath: kpPath, gateKind: 'gate-card' },
      })
      const wr = await evidenceAppendSafeForServerHook([ev], 'grade-card')
      const st = evidenceLoadState()
      const derived = cwbEvComputeDerived(st.events)
      const mk = derived.masteryByKp && Object.keys(derived.masteryByKp).find((k) => derived.masteryByKp[k].title === point && derived.masteryByKp[k].path.join('>') === kpPath)
      const m = (mk && derived.masteryByKp[mk]) || derived.masteryByKp[cwbEvKpKeyFromPath(cwbEvCleanPath(kpPath))] || null
      return jsonResponse({
        ok: true, passed: graded.pass, score: graded.score, method: graded.method, feedback: graded.feedback,
        hintLevel: hintUsed, downgradedByHint: downgraded, attemptClosed: true, nextAttemptHintLevel: 0,
        hintMessage: hintUsed >= 3 ? ('已看答案降级：本轮最高提示 L' + hintUsed + '（含完整解法），本次 hint_level=' + hintUsed + ' 不计入熟练/掌握硬证据（仅留时间线备查）。提交后本轮提示已结算，下一次独立重做从 hint_level=0 起算。') : hintUsed === 2 ? '本轮用了 L2 关键一步（hint_level=2）：本次做对仅计「接触」，不计无提示独立做对；提交后本轮已结算。' : hintUsed === 1 ? '本轮用了 L1 问思路（hint_level=1）：本次做对最高只计「熟悉」，不计入熟练所需的无提示独立做对；提交后本轮已结算。' : '本次为无提示独立作答（hint_level=0），正常计入独立作答证据。',
        eventId: ev.id, evidenceWrite: { ok: Boolean(wr && wr.ok), appended: (wr && wr.appended) || 0, error: (wr && wr.error) || null },
        mastery: m,
        gateProficient: m ? cwbEvGateCheck(m, 3) : null,
        gateMastered: m ? cwbEvGateCheck(m, 4) : null,
      })
    }
    if (action === 'hint') {
      const level = Math.max(1, Math.min(3, Math.round(Number(body.level) || 1)))
      const card = body.cardId ? evidenceFindCard(body.cardId) : null
      const question = cwbEvCleanStr(body.question || (card && card.question), 800)
      if (!question) return jsonResponse({ ok: false, error: '缺少题目/知识点描述，无法给出针对性提示' }, 400)
      const subject = cwbEvCleanStr(body.subject, 60) || (card && card.subject) || '未指定科目'
      const chapter = cwbEvCleanStr(body.chapter, 60) || (card && card.chapter) || '综合'
      const point = cwbEvCleanStr(body.point, 80) || (card && card.point) || question.slice(0, 30)
      const kpPath = cwbEvCleanStr(body.kpPath, 200) || (subject + '>' + chapter + '>' + point)
      const cardId = card ? card.cardId : (cwbEvCleanStr(body.cardId, 60) || ('adhoc_' + cwbEvHash32(question, 2166136261).toString(16)))
      const anchors = []
      const seenA = new Set()
      const pushA = (a) => {
        if (!a || typeof a !== 'object') return
        let id = cwbEvCleanStr(a.id, 20).replace(/[^A-Za-z0-9_-]/g, '') || ('a' + (anchors.length + 1))
        if (seenA.has(id)) return
        seenA.add(id)
        anchors.push({ id, label: cwbEvCleanStr(a.label, 60) || id, text: cwbEvCleanStr(a.text, 700) })
      }
      if (Array.isArray(body.materialAnchors)) body.materialAnchors.slice(0, 20).forEach(pushA)
      if (card && Array.isArray(card.sourceAnchors)) card.sourceAnchors.forEach(pushA)
      if (!anchors.length && body.materialText) pushA({ id: 'a1', label: point + '·课节资料', text: cwbEvCleanStr(body.materialText, 700) })
      let textOut = ''
      let validCitations = []
      let verifiedSource = false
      let sourceModel = 'local-solution'
      if (level === 3 && card && card.solution) {
        // 内置/自定义卡 L3 直接返回服务端存储的完整解法文本（不经模型、不拼任何答案进 prompt）
        textOut = '【已看答案 · 完整解法】\n' + card.solution
        const srcAnchForL3 = (Array.isArray(card.sourceAnchors) && card.sourceAnchors.length ? card.sourceAnchors : anchors)
        validCitations = srcAnchForL3.slice(0, 2).map((a) => ({ anchor: a.id, label: a.label || a.id }))
        verifiedSource = true
      } else {
        const promptPack = cwbEvBuildHintPrompt({ level, question, subject, chapter, point, materialAnchors: anchors })
        const llm = await evidenceCallLlmJson(promptPack.system, promptPack.user, { temperature: 0.2, maxTokens: level === 3 ? 1500 : 900 })
        if (!llm.ok) return jsonResponse({ ok: false, unavailable: llm.unavailable, error: llm.error }, llm.unavailable ? 503 : 502)
        const p = llm.parsed || {}
        textOut = String(p.text || llm.raw || '').trim().slice(0, 2000)
        const allowIds = new Set(promptPack.allowedAnchorIds)
        validCitations = (Array.isArray(p.citations) ? p.citations : []).filter((c) => c && typeof c === 'object' && allowIds.has(String(c.anchor || ''))).map((c) => ({ anchor: String(c.anchor), label: cwbEvCleanStr(c.label, 60) || ((anchors.find((a) => a.id === String(c.anchor)) || {}).label || String(c.anchor)) })).slice(0, 5)
        verifiedSource = validCitations.length > 0
        sourceModel = llm.model || 'llm'
      }
      const prevHint = evidenceHintLevelForCard(cardId)
      const effectiveHint = Math.max(prevHint, level)
      if (cardId) evidenceHintMemory.set(cardId, effectiveHint)
      const ev = cwbEvMakeEvent({
        verb: 'asked', source: 'gate',
        object: { type: 'knowledge-point', id: 'kp_' + cwbEvHash32(cwbEvNormKpText(kpPath), 2166136261).toString(16), path: cwbEvCleanPath(kpPath) },
        result: { success: null, score: null, rating: level === 3 ? 'answer-shown' : 'hint', hint_level: level },
        evidence_ref: verifiedSource ? ('出处锚点：' + validCitations.map((c) => c.anchor).join(', ')) : null,
        meta: { cardId: cardId, hintKey: cwbEvCleanStr(body.hintKey, 160) || ('card:' + cardId), kpPath: kpPath, knowledgeType: card ? card.knowledgeType : cwbEvGuessKnowledgeType({ question, point }), verified: verifiedSource, note: verifiedSource ? '提示锚定课节资料出处' : 'AI 生成·未核验（无有效资料锚点）' },
      })
      const wr = await evidenceAppendSafeForServerHook([ev], 'hint')
      return jsonResponse({
        ok: true, level, hintLevel: effectiveHint, maxHintLevelThisCard: effectiveHint, attemptMaxHintLevel: effectiveHint, kpPath: kpPath, text: textOut,
        citations: validCitations, verifiedSource,
        tag: verifiedSource ? ('已锚定资料出处（' + validCitations.map((c) => c.anchorLabel || c.label || c.anchor).slice(0, 2).join('、') + '）') : 'AI 生成·未核验',
        isAnswer: level === 3, downgradesAnswer: level === 3 || effectiveHint >= 1,
        promptWithoutAnswerVerified: true, model: sourceModel,
        eventId: ev.id, evidenceWrite: { ok: Boolean(wr && wr.ok), appended: (wr && wr.appended) || 0, error: (wr && wr.error) || null },
      })
    }
    if (action === 'grade-feynman') {
      const speechText = String(body.speechText || '').trim()
      if (speechText.length < 20) return jsonResponse({ ok: false, error: '讲一遍内容太短（至少 20 个字）：请把概念的定义、条件与结论完整讲出来' }, 400)
      if (speechText.length > 8000) return jsonResponse({ ok: false, error: '讲一遍内容过长（上限 8000 字）' }, 413)
      const subject = cwbEvCleanStr(body.subject, 60) || '自动控制原理'
      const chapter = cwbEvCleanStr(body.chapter, 60) || '综合'
      const point = cwbEvCleanStr(body.point, 80) || '当前知识点'
      const kpPath = cwbEvCleanStr(body.kpPath, 200) || (subject + '>' + chapter + '>' + point)
      const anchors = []
      const seenA = new Set()
      if (Array.isArray(body.materialAnchors)) {
        for (const a of body.materialAnchors.slice(0, 20)) {
          if (!a || typeof a !== 'object') continue
          const id = (cwbEvCleanStr(a.id, 20).replace(/[^A-Za-z0-9_-]/g, '')) || ('a' + (anchors.length + 1))
          if (seenA.has(id)) continue
          seenA.add(id)
          anchors.push({ id, label: cwbEvCleanStr(a.label, 60) || id, text: cwbEvCleanStr(a.text, 700) })
        }
      }
      const promptPack = cwbEvBuildFeynmanGradePrompt({ point, subject, chapter, materialAnchors: anchors, rubricPoints: Array.isArray(body.rubricPoints) ? body.rubricPoints.slice(0, 12) : [], speechText })
      const llm = await evidenceCallLlmJson(promptPack.system, promptPack.user, { temperature: 0.1, maxTokens: 1800 })
      if (!llm.ok) return jsonResponse({ ok: false, unavailable: llm.unavailable, error: llm.error }, llm.unavailable ? 503 : 502)
      const verdict = cwbEvValidateFeynmanStructure(llm.parsed, anchors, speechText)
      const kpK = cwbEvKpKeyFromPath(cwbEvCleanPath(kpPath))
      // 本轮讲一遍提示级：由事件日志按「上次讲一遍之后的 asked」计算（提交讲一遍即结算本轮）
      const bodyHintReq = Number.isFinite(Number(body.hintLevel)) ? Math.max(0, Math.min(3, Math.round(Number(body.hintLevel)))) : 0
      const hintUsed = Math.max(evidenceHintLevelForKpPath(kpPath), bodyHintReq)
      // 有课节锚点且模型判定真实引用了合法锚点，才算已核验出处；否则标「AI 生成·未核验」不进掌握证据
      const verifiedSource = Boolean(anchors.length > 0 && verdict.anchorCount > 0)
      const verifiedTag = verifiedSource ? ('已锚定资料出处（' + verdict.citations.slice(0, 2).map((c) => c.label || c.anchor).join('、') + '）') : 'AI 生成·未核验'
      const publicVerdict = Object.assign({}, cwbEvidencePublicVerdictWithAnchors(verdict, anchors), { verifiedSource: verifiedSource, evidenceTag: verifiedTag, hintLevel: hintUsed, effectiveForMastery: Boolean(verdict.pass && verifiedSource && hintUsed < 3) })
      const kpObj = cwbEvBuildKpObject({ kpPath: kpPath })
      const feSummaryRef = cwbEvCleanStr('判定=' + (verdict.pass ? '通过' : '未通过') + '；总评=' + verdict.summary + '；覆盖=' + verdict.covered.map((c) => c.point).join('/') + '；缺失=' + verdict.missing.map((m) => m.point).join('/') + '；错误=' + verdict.wrong.map((w) => w.claim).join('/'), 440)
      const ev = cwbEvMakeEvent({
        verb: 'explained', source: 'gate',
        object: Object.assign({}, kpObj.object, { path: cwbEvCleanPath(kpPath) }),
        result: { success: verdict.pass, score: verdict.score, rating: verdict.pass ? 'pass' : 'partial', hint_level: hintUsed, duration_s: Number.isFinite(Number(body.durationS)) ? Math.max(0, Math.round(Number(body.durationS))) : null },
        evidence_ref: feSummaryRef,
        meta: { grader: 'server-feynman-structured', verified: verifiedSource, aiGenerated: !verifiedSource, knowledgeType: CWB_EV_KNOWLEDGE_TYPES.indexOf(body.knowledgeType) >= 0 ? body.knowledgeType : 'concept', kpPath: kpPath, lessonId: cwbEvCleanStr(body.lessonId, 80), courseId: cwbEvCleanStr(body.courseId, 80), anchorCount: verdict.anchorCount, passAdjustedByGate: verdict.passAdjustedByGate || false, note: verifiedSource ? '讲一遍结构化批改（已引课节锚点）' : 'AI 生成·未核验（未引有效课节锚点，不进掌握硬证据）' },
      })
      const wr = await evidenceAppendSafeForServerHook([ev], 'grade-feynman')
      const st = evidenceLoadState()
      const derived = cwbEvComputeDerived(st.events)
      const m = derived.masteryByKp[kpK] || null
      const feHintMessage = hintUsed >= 3
        ? '已看答案降级：本次讲一遍前已看完整解法（hint_level=' + hintUsed + '），本次讲一遍不计入熟练硬证据。提交本次批改后本轮提示已结算，合上答案重讲下一轮从 hint_level=0 起算。'
        : (!verifiedSource ? '未引用有效课节锚点，已标「AI 生成·未核验」（meta.verified=false），本次讲一遍不进熟练硬证据；请在有板书/资料锚点的课节讲一遍。' : ('本次讲一遍 hint_level=' + hintUsed + '，已锚定资料出处，' + (verdict.pass ? '计入「熟练」讲一遍证据。' : '本次未达熟练门控，不计入通过次数。')))
      return jsonResponse({
        ok: true, verdict: publicVerdict, eventId: ev.id,
        gateDecisionNote: '过关判定由服务端结构化规则二次核验：无错误点 + 得分≥70 + 覆盖点≥1 + 缺失点≤1；你可以一键推翻这次判定（推翻写更正事件）。'
          + (verifiedSource ? '' : ' 本次未引用有效课节锚点，已标「AI 生成·未核验」，不进掌握硬证据。'),
        verifiedSource, evidenceTag: verifiedTag, hintUsed, downgradedByHint: hintUsed >= 3, hintMessage: feHintMessage,
        attemptClosed: true, nextAttemptHintLevel: 0,
        evidenceWrite: { ok: Boolean(wr && wr.ok), appended: (wr && wr.appended) || 0, error: (wr && wr.error) || null },
        mastery: m, gateProficient: m ? cwbEvGateCheck(m, 3) : null, gateMastered: m ? cwbEvGateCheck(m, 4) : null,
        model: llm.model || 'llm',
      })
    }
    if (action === 'override-verdict') {
      const targetId = String(body.eventId || '').toLowerCase()
      const st = evidenceLoadState()
      const target = st.events.find((e) => e.id === targetId)
      if (!target) return jsonResponse({ ok: false, error: '找不到要推翻/更正的原事件（可能已被清空或尚未落盘）' }, 404)
      const nextSuccess = typeof body.success === 'boolean' ? body.success : !(target.result && target.result.success)
      const rawScore = Number(target.result && target.result.score)
      const defPatch = { success: nextSuccess, score: nextSuccess ? Math.max(70, Number.isFinite(rawScore) ? rawScore : 85) : Math.min(69, Number.isFinite(rawScore) ? rawScore : 45), rating: nextSuccess ? 'pass' : 'fail' }
      const patch = cwbEvCleanResultPatch(body.patch && typeof body.patch === 'object' ? body.patch : defPatch) || { success: nextSuccess }
      const corr = cwbEvMakeEvent({
        verb: 'corrected', source: 'manual',
        object: { type: target.object.type, id: target.object.id, path: target.object.path },
        result: patch, evidence_ref: '更正目标事件 ' + targetId,
        meta: { corrects: targetId, overriddenByUser: true, reason: cwbEvCleanStr(body.reason, 200) || '用户一键推翻判定', patch: patch },
      })
      const wr = await evidenceAppendEvents([corr], { allowDefaults: false })
      if (!wr.ok) return jsonResponse({ ok: false, error: wr.error || '更正事件写入失败' }, 500)
      const st2 = evidenceLoadState()
      const derived2 = cwbEvComputeDerived(st2.events)
      const kpK2 = cwbEvEventKpKey(target)
      const m2 = derived2.masteryByKp[kpK2] || null
      return jsonResponse({ ok: true, eventId: corr.id, correctedId: targetId, patch: patch, appended: wr.appended, kpKey: kpK2, mastery: m2, gateProficient: m2 ? cwbEvGateCheck(m2, 3) : null, gateMastered: m2 ? cwbEvGateCheck(m2, 4) : null })
    }
    if (action === 'retract-event') {
      const targetId = String(body.eventId || '').toLowerCase()
      const st = evidenceLoadState()
      const target = st.events.find((e) => e.id === targetId)
      if (!target) return jsonResponse({ ok: false, error: '找不到要撤回的目标事件' }, 404)
      const ret = cwbEvMakeEvent({
        verb: 'retracted', source: 'manual', object: { type: target.object.type, id: target.object.id, path: target.object.path },
        result: {}, evidence_ref: '撤回目标事件 ' + targetId,
        meta: { target: targetId, reason: cwbEvCleanStr(body.reason, 200) || '用户撤回证据' },
      })
      const wr = await evidenceAppendEvents([ret], { allowDefaults: false })
      if (!wr.ok) return jsonResponse({ ok: false, error: wr.error || '撤回事件写入失败' }, 500)
      return jsonResponse({ ok: true, eventId: ret.id, target: targetId, appended: wr.appended })
    }
    if (action === 'reset') {
      if (process.env.CWB_EVIDENCE_ALLOW_RESET !== '1') {
        return jsonResponse({ ok: false, error: '禁止通过接口清空证据事件日志（只在显式设置 CWB_EVIDENCE_ALLOW_RESET=1 的隔离测试沙盒中开放）' }, 403)
      }
      try { fs.rmSync(evidencePaths().logFile, { force: true }) } catch { /* ignore */ }
      evidenceHintMemory.clear()
      evidenceReadCache.mtimeMs = -1
      return jsonResponse({ ok: true, reset: true })
    }
    if (typeof evidenceHandleExtraActions === 'function') {
      const extraRes = await evidenceHandleExtraActions(action, body, request)
      if (extraRes) return extraRes
    }
    return jsonResponse({ ok: false, error: '不支持的证据接口 action：' + action.slice(0, 40) }, 400)
  } catch (error) {
    const msg = error && error.message ? error.message : String(error)
    evidenceRecordFailure('route-exception', action + ': ' + msg, [])
    return jsonResponse({ ok: false, error: '证据层接口处理失败：' + String(msg).slice(0, 240) }, 500)
  }
}

/* === EVIDENCE REPORT SERVER START === */
function evidenceReportResolveSafeFile(fileName) {
  const fn = String(fileName || '')
  if (fn.length < 8 || fn.indexOf('..') >= 0 || fn.indexOf('/') >= 0 || fn.indexOf('\\') >= 0 || path.basename(fn) !== fn || !/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}\.json$/.test(fn)) {
    return { ok: false, status: 400, code: 'REPORT_FILENAME_INVALID', error: '报告文件名不合法：只允许 <reportId>.json（3–80 位字母/数字/下划线/连字符），禁止 /、\\ 与 .. 路径穿越' }
  }
  const dir = path.resolve(evidencePaths().reportDir)
  const fullPath = path.resolve(dir, fn)
  if (path.dirname(fullPath) !== dir) {
    return { ok: false, status: 400, code: 'REPORT_PATH_TRAVERSAL', error: '报告路径越出约定目录边界，已拒绝读取' }
  }
  return { ok: true, fullPath: fullPath, fileName: fn }
}
function evidenceReadReportLedgerFull() {
  const raw = evidenceReadJsonSafe(evidencePaths().reportLedger, { reportIds: [] })
  const reportIds = Array.isArray(raw && raw.reportIds) ? raw.reportIds.map(String) : []
  const records = Array.isArray(raw && raw.records) ? raw.records.filter((r) => r && typeof r.reportId === 'string') : []
  return { reportIds: Array.from(new Set(reportIds)), records: records }
}
function evidenceWriteReportLedgerFull(data) {
  writeJsonAtomic(evidencePaths().reportLedger, { version: 1, reportIds: Array.from(new Set(data.reportIds || [])).map(String), records: Array.isArray(data.records) ? data.records : [] })
}
function evidenceReportCanonicalSha256(v) {
  return createHash('sha256').update(JSON.stringify({
    reportId: v.reportId, kind: v.kind, createdAt: v.createdAt, sessionId: v.sessionId || null,
    events: v.events, profile: v.profileSpec || []
  })).digest('hex')
}
function evidenceBuildReportImportEvents(v, importTs) {
  const profileCommitTs = (typeof importTs === 'string' && importTs) ? importTs : new Date().toISOString();
  const learningList = []
  for (const ev of v.events) {
    const origSource = ev.source
    const meta = Object.assign({}, ev.meta || {}, { reportId: v.reportId })
    if (v.sessionId && !meta.sessionId) meta.sessionId = v.sessionId
    if (origSource && origSource !== 'chat-skill') meta.originSource = origSource
    const c = Object.assign({}, ev, { actor: 'chat-skill', source: 'chat-skill', meta: meta })
    learningList.push(c)
  }
  const cleanEventIds = v.events.map((e) => e.id)
  const profileEvents = []
  const profileItems = []
  const kindLabels = { weakness: '薄弱点', preference: '学习偏好', misconception: '误解记录' }
  for (const spec of (v.profileSpec || [])) {
    const item = cwbEvProfileItemFromSpec(spec, v.reportId, cleanEventIds)
    profileItems.push(item)
    const profileId = item.id
    const evP = cwbEvMakeEvent({
      id: cwbEvDeterministicUuid('cwb-profile-report|' + v.reportId + '|' + profileId),
      ts: profileCommitTs,
      actor: 'chat-skill',
      verb: 'profile-updated',
      source: 'chat-skill',
      object: { type: 'profile-item', id: profileId, path: cwbEvCleanPath(['学习者画像', kindLabels[item.kind] || item.kind, item.text.slice(0, 30)]) },
      result: { success: null, score: null, hint_level: 0 },
      evidence_ref: ('来源报告 ' + v.reportId + (v.sessionId ? (' · 会话 ' + v.sessionId) : '')).slice(0, 580),
      meta: {
        profileId: profileId, profileKind: item.kind, value: item.text, relatedEventIds: item.evidenceIds,
        reason: 'report-profile-import', reportId: v.reportId, sessionId: v.sessionId || undefined, reportCreatedAt: v.createdAt
      }
    }, profileCommitTs)
    profileEvents.push(evP)
  }
  return { learningList: learningList, profileEvents: profileEvents, profileItems: profileItems, all: learningList.concat(profileEvents) }
}
function evidenceProfileActionCurrentItems() {
  const st = evidenceLoadState(true)
  return cwbEvDeriveProfileFromReplay(cwbEvReplay(st.events), [])
}
async function evidenceHandleExtraActions(action, body, request) {
  const b = body && typeof body === 'object' ? body : {}

  if (action === 'scan-reports') {
    const p = evidencePaths()
    const dir = p.reportDir
    const ledger = evidenceReadReportLedgerFull()
    const idSet = new Set(ledger.reportIds)
    const recMap = new Map(ledger.records.map((r) => [r.reportId, r]))
    let names = []
    try { if (fs.existsSync(dir)) names = fs.readdirSync(dir).filter((n) => /\.json$/i.test(n)) } catch (e) { return jsonResponse({ ok: false, error: '扫描报告目录失败：' + (e && e.message ? e.message : String(e)) }, 500) }
    const files = []
    for (const name of names) {
      const safe = evidenceReportResolveSafeFile(name)
      if (!safe.ok) continue
      const item = { fileName: safe.fileName, reportId: safe.fileName.replace(/\.json$/i, ''), valid: false, errors: [], kind: null, sessionId: null, createdAt: null, eventCount: 0, profileCount: 0, imported: false, ledgerImported: false }
      try {
        const stat = fs.statSync(safe.fullPath)
        item.mtimeMs = Math.round(stat.mtimeMs)
        if (stat.size > 8 * 1024 * 1024) { item.errors = ['文件超过 8MB 大小上限，整份拒导'] }
        else {
          const txt = fs.readFileSync(safe.fullPath, 'utf8')
          let parsed = null, perr = null
          try { parsed = JSON.parse(txt) } catch (pe) { perr = pe }
          if (perr) item.errors = ['JSON 解析失败：' + (perr.message || String(perr))]
          else {
            const v = cwbEvValidateReportObject(parsed)
            if (v.ok) {
              item.valid = true; item.reportId = v.reportId; item.kind = v.kind; item.sessionId = v.sessionId || null; item.createdAt = v.createdAt
              item.eventCount = v.events.length; item.profileCount = (v.profileSpec || []).length
            } else {
              if (v.reportId) item.reportId = v.reportId
              item.errors = Array.isArray(v.errors) ? v.errors.slice() : ['报告 schema 校验未通过']
            }
          }
        }
      } catch (e) { item.errors = ['读取报告文件异常：' + (e && e.message ? e.message : String(e))] }
      item.ledgerImported = idSet.has(item.reportId)
      item.imported = item.valid && item.ledgerImported
      files.push(item)
    }
    files.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0) || a.fileName.localeCompare(b.fileName))
    return jsonResponse({
      ok: true, reportDir: '05-工具/证据报告', reportDirAbs: dir, files: files,
      totalFiles: files.length, pendingValidCount: files.filter((f) => f.valid && !f.imported).length,
      importedReportCount: ledger.reportIds.length, ledgerReportIds: ledger.reportIds, ledgerRecords: ledger.records.slice(-50)
    })
  }

  if (action === 'validate-report') {
    let raw = b.reportJson
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw) } catch (e) { return jsonResponse({ ok: false, dryRun: true, appended: 0, code: 'REPORT_JSON_PARSE_FAILED', errors: ['JSON 解析失败：' + (e && e.message ? e.message : String(e))] }) }
    }
    const v = cwbEvValidateReportObject(raw)
    return jsonResponse({ ok: v.ok, dryRun: true, appended: 0, reportId: v.reportId || null, kind: v.kind || null, sessionId: v.sessionId || null, errors: v.ok ? [] : v.errors, eventCount: v.ok ? v.events.length : 0, profileCount: v.ok ? (v.profileSpec || []).length : 0 })
  }

  if (action === 'import-report') {
    let rawParsed = null
    let sourceFileName = ''
    if (b.reportJson !== undefined) {
      rawParsed = b.reportJson
      if (typeof rawParsed === 'string') {
        if (rawParsed.length > 2 * 1024 * 1024) {
          const errMsg = '报告文本超过 2MB 上限，整份拒绝导入（0 条写入）'
          return jsonResponse({ ok: false, code: 'REPORT_TOO_LARGE', appended: 0, error: errMsg, errors: [errMsg], message: errMsg }, 413)
        }
        try { rawParsed = JSON.parse(rawParsed) } catch (e) {
          const errMsg = 'JSON 解析失败：' + (e && e.message ? e.message : String(e))
          return jsonResponse({ ok: false, code: 'REPORT_JSON_PARSE_FAILED', appended: 0, error: '报告不是合法 JSON，整份拒绝导入（0 条写入）：' + errMsg, errors: [errMsg], message: '报告不是合法 JSON，整份拒绝导入（0 条写入）：' + errMsg }, 422)
        }
      }
      if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
        const errMsg = '报告顶层必须是 JSON 对象，整份拒绝导入（0 条写入）'
        return jsonResponse({ ok: false, code: 'REPORT_TOP_NOT_OBJECT', appended: 0, error: errMsg, errors: [errMsg], message: errMsg }, 422)
      }
    } else if (b.fileName !== undefined || b.reportId !== undefined) {
      const fileName = b.fileName !== undefined ? String(b.fileName) : (String(b.reportId) + '.json')
      const safe = evidenceReportResolveSafeFile(fileName)
      if (!safe.ok) {
        return jsonResponse({ ok: false, code: safe.code || 'REPORT_PATH_REJECTED', appended: 0, error: safe.error, errors: [safe.error], message: safe.error }, safe.status || 400)
      }
      sourceFileName = safe.fileName
      if (!fs.existsSync(safe.fullPath)) {
        const errMsg = '报告文件不存在：' + safe.fileName
        return jsonResponse({ ok: false, code: 'REPORT_NOT_FOUND', appended: 0, error: errMsg, errors: [errMsg], message: errMsg }, 404)
      }
      try {
        const st = fs.statSync(safe.fullPath)
        if (st.size > 8 * 1024 * 1024) {
          const errMsg = '报告文件超过 8MB 大小上限，整份拒绝导入（0 条写入）'
          return jsonResponse({ ok: false, code: 'REPORT_TOO_LARGE', appended: 0, error: errMsg, errors: [errMsg], message: errMsg }, 413)
        }
        const txt = fs.readFileSync(safe.fullPath, 'utf8')
        try { rawParsed = JSON.parse(txt) } catch (e) {
          const errMsg = 'JSON 解析失败：' + (e && e.message ? e.message : String(e))
          return jsonResponse({ ok: false, code: 'REPORT_JSON_PARSE_FAILED', fileName: sourceFileName, appended: 0, error: '报告文件不是合法 JSON，整份拒绝导入（0 条写入）：' + errMsg, errors: [errMsg], message: '报告文件不是合法 JSON，整份拒绝导入（0 条写入）：' + errMsg }, 422)
        }
      } catch (e) {
        const errMsg = '读取报告文件失败：' + (e && e.message ? e.message : String(e))
        return jsonResponse({ ok: false, code: 'REPORT_READ_FAILED', appended: 0, error: errMsg, errors: [errMsg], message: errMsg }, 500)
      }
    } else {
      return jsonResponse({ ok: false, code: 'REPORT_INPUT_MISSING', appended: 0, error: '请提供 reportJson（对象或 JSON 字符串）、fileName 或 reportId', errors: ['缺少导入输入（reportJson / fileName / reportId）'] }, 400)
    }

    const v = cwbEvValidateReportObject(rawParsed)
    if (!v.ok) {
      const errs = Array.isArray(v.errors) && v.errors.length ? v.errors : ['报告 schema 校验未通过（未指明具体字段）']
      const msg = '报告格式校验未通过，整份拒绝导入（0 条写入，绝不半导入）'
      return jsonResponse({ ok: false, code: 'REPORT_SCHEMA_INVALID', reportId: v.reportId || null, appended: 0, learningAppended: 0, profileAppended: 0, errors: errs, error: msg, message: msg }, 422)
    }

    const sha256 = evidenceReportCanonicalSha256(v)
    const ledger = evidenceReadReportLedgerFull()
    const ledgerIds = new Set(ledger.reportIds)
    const existingRec = ledger.records.find((r) => r.reportId === v.reportId) || null

    if (existingRec && existingRec.sha256 && existingRec.sha256 !== sha256) {
      const msg = '同名 reportId 内容冲突：reportId「' + v.reportId + '」已导入过不同内容的报告。证据不可篡改，已整份拒绝（0 条写入）；如需重导修订后的结论，请使用新的 reportId。'
      return jsonResponse({ ok: false, code: 'REPORT_ID_CONFLICT', reportId: v.reportId, appended: 0, error: msg, errors: [msg], message: msg }, 409)
    }
    if ((ledgerIds.has(v.reportId) && existingRec && existingRec.sha256 === sha256)) {
      const msg = 'reportId「' + v.reportId + '」此前已成功导入且内容哈希一致：幂等跳过，本次新增 0 条事件（事件 id 确定性去重兜底）'
      return jsonResponse({
        ok: true, alreadyImported: true, appended: 0, learningAppended: 0, profileAppended: 0, skippedDuplicate: v.events.length,
        reportId: v.reportId, sessionId: v.sessionId || null, kind: v.kind, sha256: sha256, message: msg, errors: []
      })
    }

    const built = evidenceBuildReportImportEvents(v, new Date().toISOString())
    const wr = await evidenceAppendEvents(built.all, { allowDefaults: true, atomic: true })
    if (!wr || !wr.ok) {
      const errs = (wr && Array.isArray(wr.errors) && wr.errors.length) ? wr.errors.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))) : [(wr && wr.error) || '证据事件批量写入失败']
      return jsonResponse({ ok: false, code: 'REPORT_APPEND_FAILED', appended: 0, reportId: v.reportId, error: '批量原子写入未通过，整批 0 条写入', errors: errs, message: '批量原子写入未通过，整批 0 条写入' }, 500)
    }

    const nextIds = Array.from(new Set(ledger.reportIds.concat([v.reportId])))
    const nextRecords = ledger.records.filter((r) => r.reportId !== v.reportId)
    nextRecords.push({
      reportId: v.reportId, sha256: sha256, importedAt: new Date().toISOString(), kind: v.kind,
      sessionId: v.sessionId || null, fileName: sourceFileName || (v.reportId + '.json'), via: sourceFileName ? 'file' : 'reportJson',
      appended: wr.appended, eventIds: v.events.map((e) => e.id), profileIds: built.profileItems.map((p) => p.id)
    })
    try { evidenceWriteReportLedgerFull({ reportIds: nextIds, records: nextRecords }) } catch (e) { /* 台账写入异常不导致重复事件：下次重导时确定性 id 与 JSONL 去重仍保证 appended=0 */ }

    const after = evidenceLoadState(true)
    const appended = Number(wr.appended) || 0
    const msg = appended > 0
      ? ('报告「' + v.reportId + '」导入完成：新增 ' + appended + ' 条不可变证据事件（学习事件 ' + v.events.length + ' 条计划 / 画像关联 ' + built.profileItems.length + ' 条），来源会话 ' + (v.sessionId || '未填'))
      : ('报告「' + v.reportId + '」的所有事件均已存在于事件日志中（按确定性 id 去重）：本次新增 0 条')
    return jsonResponse({
      ok: true, alreadyImported: appended === 0, appended: appended, learningAppended: appended,
      learningSubmitted: v.events.length, profileSubmitted: built.profileItems.length,
      skippedDuplicate: Number(wr.skippedDuplicate || wr.duplicateInBatch || 0), skippedExisting: Number(wr.skippedExisting || 0),
      reportId: v.reportId, sessionId: v.sessionId || null, kind: v.kind, sha256: sha256,
      totalEvents: after.events.length, message: msg, errors: []
    })
  }

  if (action === 'edit-profile' || action === 'forget-profile') {
    const profileId = String(b.profileId || '').trim()
    if (!/^[A-Za-z0-9_][A-Za-z0-9_-]{1,99}$/.test(profileId)) {
      return jsonResponse({ ok: false, error: 'profileId 格式不合法' }, 400)
    }
    if (action === 'forget-profile') {
      const evF = cwbEvMakeEvent({
        verb: 'profile-forgotten', actor: 'user', source: 'manual',
        object: { type: 'profile-item', id: profileId, path: ['学习者画像', '用户遗忘', profileId.slice(0, 30)] },
        result: { success: null, score: null, hint_level: 0 },
        evidence_ref: '用户在画像面板主动遗忘条目 ' + profileId,
        meta: { profileId: profileId, reason: 'user-forget' }
      }, new Date().toISOString())
      const wrF = await evidenceAppendEvents([evF], { allowDefaults: false, atomic: true })
      if (!wrF || !wrF.ok) return jsonResponse({ ok: false, error: (wrF && wrF.error) || '遗忘事件写入失败' }, 500)
      evidenceLoadState(true)
      return jsonResponse({ ok: true, profileId: profileId, forgotten: true, appended: wrF.appended, eventId: evF.id, profile: evidenceProfileActionCurrentItems() })
    }
    const curItems = evidenceProfileActionCurrentItems()
    const cur = curItems.find((x) => x.id === profileId) || null
    let value = b.value !== undefined ? String(b.value).trim() : (cur ? cur.text : '')
    if (!value) return jsonResponse({ ok: false, error: '画像结论文字不能为空；若要删除请使用「遗忘此条」' }, 400)
    if (value.length > 300) return jsonResponse({ ok: false, error: '画像结论不能超过 300 字（当前 ' + value.length + ' 字）' }, 400)
    const kind = (b.kind === 'weakness' || b.kind === 'preference' || b.kind === 'misconception') ? b.kind : (cur ? cur.kind : 'weakness')
    const kindLabels = { weakness: '薄弱点', preference: '学习偏好', misconception: '误解记录' }

    // relatedEventIds 引用清洗：只保留事件日志中真实存在、生命周期仍有效的非画像管理事件 id；显式传 [] 表示清空引用（立即降推测）
    const st = evidenceLoadState(true)
    const validEvIds = new Set()
    for (const e of st.events) {
      if (['profile-updated', 'profile-forgotten', 'retracted', 'corrected'].indexOf(e.verb) < 0) validEvIds.add(e.id)
    }
    // 同时排除已被后续 retracted 事件撤回的目标 id
    const retractedTargets = new Set()
    for (const e of st.events) if (e.verb === 'retracted' && e.meta && e.meta.target) retractedTargets.add(e.meta.target)
    for (const id of retractedTargets) validEvIds.delete(id)

    let refs
    if (Array.isArray(b.relatedEventIds)) refs = Array.from(new Set(b.relatedEventIds.map((x) => String(x)))).filter((id) => validEvIds.has(id)).slice(0, 20)
    else refs = cur ? (cur.evidenceIds || []).filter((id) => validEvIds.has(id)) : []

    const evE = cwbEvMakeEvent({
      verb: 'profile-updated', actor: 'user', source: 'manual',
      object: { type: 'profile-item', id: profileId, path: ['学习者画像', kindLabels[kind] || kind, value.slice(0, 30)] },
      result: { success: null, score: null, hint_level: 0 },
      evidence_ref: '用户编辑画像条目并指定证据引用（引用数 ' + refs.length + '）',
      meta: { profileId: profileId, profileKind: kind, value: value, relatedEventIds: refs, reason: 'user-edit' }
    }, new Date().toISOString())
    const wrE = await evidenceAppendEvents([evE], { allowDefaults: false, atomic: true })
    if (!wrE || !wrE.ok) return jsonResponse({ ok: false, error: (wrE && wrE.error) || '画像更新事件写入失败' }, 500)
    evidenceLoadState(true)
    return jsonResponse({ ok: true, profileId: profileId, edited: true, appended: wrE.appended, eventId: evE.id, value: value, relatedEventIds: refs, profile: evidenceProfileActionCurrentItems() })
  }

  return null
}
/* === EVIDENCE REPORT SERVER END === */

export function apply(_ctx, config) {
  videoOutlineHostContext = _ctx || null
  const state = stateOf(config)
  const health = syncSkillFolders(state)
  const write = writeStateFile(state, health)
  try {
    const onCount = Object.keys(FEATURES).filter((id) => state[id]).length
    const notes = []
    if (health.moved.length) notes.push(`搬移 ${health.moved.length} 个技能`)
    if (health.missing.length) notes.push(`缺失 ${health.missing.join('/')}`)
    if (health.conflicts.length) notes.push(`两处重复 ${health.conflicts.join('/')}`)
    if (health.failed.length) notes.push(`失败 ${health.failed.join('/')}`)
    console.log(`[control-workbench] 开关 ${onCount}/${Object.keys(FEATURES).length} 开；状态文件 ${write}${notes.length ? '；' + notes.join('；') : ''}`)
  } catch { /* 日志失败不影响宿主 */ }

  // 学习看板数据路由：只在宿主提供 connection 服务时挂载；注册失败不影响插件其他功能。
  try {
    if (_ctx && typeof _ctx.inject === 'function') {
      _ctx.inject(['connection'], (ctx) => {
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: DASH_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleDashRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: dashboard data route')
        } catch (error) {
          console.warn('[control-workbench] 看板数据路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: SUBJECT_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleSubjectRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: subject management route')
        } catch (error) {
          console.warn('[control-workbench] 科目管理路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: PLAN_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handlePlanRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: plan management route')
        } catch (error) {
          console.warn('[control-workbench] 计划管理路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: MODE_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleModeRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: learn mode route')
        } catch (error) {
          console.warn('[control-workbench] 学习模式路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: LEDGER_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleLedgerRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: ledger delete route')
        } catch (error) {
          console.warn('[control-workbench] 台账删除路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: EXPLAIN_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleExplainRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: explain workshop route')
        } catch (error) {
          console.warn('[control-workbench] 详解工坊路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: NOTES_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleNotesRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: notes route')
        } catch (error) {
          console.warn('[control-workbench] 笔记路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: NOTE_CONTENT_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleNoteContentRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: note content route')
        } catch (error) {
          console.warn('[control-workbench] 笔记正文路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: WRONG_BOOK_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleWrongBookSaveRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: wrong book save route')
        } catch (error) {
          console.warn('[control-workbench] 错题本保存路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: IMPORT_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleImportRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: import route')
        } catch (error) {
          console.warn('[control-workbench] 文件导入路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: ASSET_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleAssetRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: asset route')
        } catch (error) {
          console.warn('[control-workbench] 附件路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: RESOURCES_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: () => handleResourcesRequest(),
            })
            return () => { void dispose() }
          }, 'control-workbench: resources route')
        } catch (error) {
          console.warn('[control-workbench] 资源索引路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: RESOURCE_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleResourceFileRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: resource file route')
        } catch (error) {
          console.warn('[control-workbench] 资源文件路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: PAPERS_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handlePapersRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: papers route')
        } catch (error) {
          console.warn('[control-workbench] 试卷路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video library route')
        } catch (error) {
          console.warn('[control-workbench] 网课库路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_IMPORT_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoImportRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video import route')
        } catch (error) {
          console.warn('[control-workbench] 网课导入路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_STREAM_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoStreamRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video stream route')
        } catch (error) {
          console.warn('[control-workbench] 网课播放路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: IMMERSIVE_WALLPAPER_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: (request) => handleImmersiveWallpaperRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: immersive wallpaper route')
        } catch (error) {
          console.warn('[control-workbench] 沉浸壁纸路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_SUBTITLE_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoSubtitleRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video subtitle route')
        } catch (error) {
          console.warn('[control-workbench] 网课字幕路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_FIND_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoFindRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video find route')
        } catch (error) {
          console.warn('[control-workbench] 网课找课路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_OUTLINE_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoOutlineRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video outline route')
        } catch (error) {
          console.warn('[control-workbench] 网课章节要点路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIDEO_EXERCISE_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleVideoExerciseRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: video exercise route')
        } catch (error) {
          console.warn('[control-workbench] 网课例题路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: STICKY_NOTES_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleStickyNotesRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: sticky notes route')
        } catch (error) {
          console.warn('[control-workbench] 便签路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: SCHEDULE_CALENDAR_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleScheduleCalendarRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: schedule calendar route')
        } catch (error) {
          console.warn('[control-workbench] 课表日历路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: QUICK_SETUP_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleQuickSetupRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: quick setup route')
        } catch (error) {
          console.warn('[control-workbench] 一键配置路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: STUDY_AI_ROUTE,
              methods: ['POST'],
              requestBody: 'buffered',
              fetch: (request) => handleStudyAiRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: study ai route')
        } catch (error) {
          console.warn('[control-workbench] 学习工具 AI 路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: BOARD_TUTOR_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleBoardTutorRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: board tutor route')
        } catch (error) {
          console.warn('[control-workbench] 白板导师路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: VIBE_ROUTE,
              methods: ['GET'],
              requestBody: 'buffered',
              fetch: () => handleVibeLessonsRequest(),
            })
            return () => { void dispose() }
          }, 'control-workbench: vibe lessons route')
        } catch (error) {
          console.warn('[control-workbench] 可视化课程路由注册失败：', error)
        }
        try {
          ctx.effect(() => {
            const dispose = ctx.connection.fetch.register({
              path: EVIDENCE_ROUTE,
              methods: ['GET', 'POST'],
              requestBody: 'buffered',
              fetch: (request) => handleEvidenceRequest(request),
            })
            return () => { void dispose() }
          }, 'control-workbench: evidence event log route')
        } catch (error) {
          console.warn('[control-workbench] 证据层事件路由注册失败：', error)
        }
      })
    }
  } catch (error) {
    console.warn('[control-workbench] 看板数据路由挂载失败：', error)
  }
}

export {
  EVIDENCE_ROUTE,
  handleEvidenceRequest,
  evidencePaths,
  evidenceLoadState,
  evidenceAppendEvents,
  evidenceAppendSafeForServerHook,
  evidenceStatusPayload,
  evidenceFailureSummary,
  evidenceHandleExtraActions,
  evidencePublicCard,
  CWB_EV_SERVER_CARD_BANK,
  cwbEvidenceParseWrongBookRows,
  cwbEvidenceBuildVideoWatchedEvent,
  cwbEvMakeEvent,
  cwbEvMakeEventSafe,
  cwbEvNormalizeEvent,
  cwbEvReplay,
  cwbEvComputeDerived,
  cwbEvDeriveAllMastery,
  cwbEvDeriveMasteryForKp,
  cwbEvDeriveCockpit,
  cwbEvTimelineForPoint,
  cwbEvDeriveMistakeView,
  cwbEvGateCheck,
  cwbEvBackfillServerData,
  cwbEvBackfillLocalSnapshot,
  cwbEvValidateReportObject,
  cwbEvDeriveProfileFromReplay,
  cwbEvBuildHintPrompt,
  cwbEvBuildFeynmanGradePrompt,
  cwbEvGradeCardDeterministic,
  cwbEvValidateFeynmanStructure,
  cwbEvDeterministicUuid,
  cwbEvBuildKpObject,
  cwbEvMatchKpMastery,
  cwbEvLevelColor,
  cwbEvKpKeyFromPath,
  CWB_EV_VERBS,
  CWB_EV_SOURCES,
  CWB_EV_LEVELS,
  CWB_EV_KNOWLEDGE_TYPES,
  CWB_EV_META_KEYS,
}
