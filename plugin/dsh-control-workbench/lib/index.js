// dsh-control-workbench —— 学习工作台插件（功能开关中枢）
//
// 职责（全部是文件级副作用，不注入任何 DSH 服务，绝不因出错影响宿主启动）：
//   1. 把 Config 导出成 DSH 设置页里的 15 个功能开关（每个字段 volatile）；
//   2. DSH 启动 / 设置变更时，按开关状态把 8 个通用技能目录在
//      $DSH_HOME/skills（启用）与 $DSH_HOME/skills-off（停用）之间搬移；
//   3. 把当前开关状态写进工作台 `05-工具\插件开关.yaml`，供「学习工作台教练」
//      人设读取并遵守（off 的功能不启用）。
//
// 这个包名保留 dsh-control-workbench 以兼容旧安装；产品层已通用化：
// 科目、错题本、导图目录都从 `05-工具/工作台配置.json` 读取，不再写死某个专业。
//
// 开关分两类：
//   · skill（8 个）—— 硬开关：技能目录搬移，会话的 skill 目录里直接看不到；
//   · behavior（7 个）—— 软开关：写进状态文件，由人设遵守（web/schedule/ask/todo
//     等工具行由宿主提供，插件不动宿主组合，避免影响其他会话）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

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
const WORKBENCH_CONFIG_FILE = path.join(TOOLS_DIR, '工作台配置.json')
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

/** 通用工作台配置：科目/错题本/导图目录都从这里来。
 *  旧版没有 工作台配置.json 时，按目录推断成控制模板，保证旧安装能继续打开。 */
function normalizeRel(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

function readWorkbenchConfig() {
  let data = null
  try {
    const parsed = JSON.parse(fs.readFileSync(WORKBENCH_CONFIG_FILE, 'utf8'))
    if (parsed && typeof parsed === 'object') data = parsed
  } catch { /* 缺文件或 JSON 坏了，走推断 */ }
  let subjects = Array.isArray(data?.subjects) ? data.subjects : []
  subjects = subjects
    .filter((item) => item && typeof item === 'object' && item.dir)
    .map((item, index) => {
      const dir = normalizeRel(item.dir)
      return {
        ...item,
        id: String(item.id || dir || `subject-${index + 1}`),
        name: String(item.name || path.basename(dir) || `科目${index + 1}`),
        dir,
        wrong_book: normalizeRel(item.wrong_book || `${dir}/错题本.md`),
        mindmap_dirs: Array.isArray(item.mindmap_dirs) && item.mindmap_dirs.length
          ? item.mindmap_dirs.map(normalizeRel).filter(Boolean)
          : [`${dir}/思维导图`],
        question_bank: normalizeRel(item.question_bank || '05-工具/题库.md'),
        calc_bank: normalizeRel(item.calc_bank || '05-工具/计算题.md'),
      }
    })
  if (!subjects.length) {
    if (fs.existsSync(path.join(WORKBENCH_ROOT, '01-自动控制原理'))) {
      subjects = [{
        id: 'auto', name: '自动控制原理', dir: '01-自动控制原理',
        wrong_book: '01-自动控制原理/错题本.md',
        mindmap_dirs: ['01-自动控制原理/思维导图'],
        question_bank: '05-工具/题库.md', calc_bank: '05-工具/计算题.md',
      }]
    } else {
      subjects = [{
        id: 'major', name: '专业课', dir: '01-专业课',
        wrong_book: '01-专业课/错题本.md',
        mindmap_dirs: ['01-专业课/思维导图'],
        question_bank: '05-工具/题库.md', calc_bank: '05-工具/计算题.md',
      }]
    }
  }
  return {
    ...(data || {}),
    name: String(data?.name || 'DSH 学习工作台'),
    major: String(data?.major || '通用'),
    subjects,
    note_subjects: Array.isArray(data?.note_subjects) && data.note_subjects.length
      ? data.note_subjects.map(String)
      : ['未分类', '专业课', '基础课', '数学', '英语', '科研', '规划', '复盘'],
  }
}

function primarySubject() {
  return readWorkbenchConfig().subjects[0]
}

function wrongBookId() {
  return primarySubject().wrong_book
}

function explainSourceFiles() {
  const subject = primarySubject()
  return [
    { path: subject.question_bank, title: '自测题库', subject: subject.name },
    { path: subject.calc_bank, title: '计算题', subject: subject.name },
  ]
}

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
const EXPLAIN_SCRIPT = path.join(TOOLS_DIR, '详解.py')
const EXPLAIN_ROUTE = '/api/control-workbench/explain'
const EXPLAIN_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '详解')
const EXPLAIN_SOURCE_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '详解源')
const NOTES_IMPORT_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '导入')
const IMPORT_ASSET_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '导入资料')
const VIDEO_LIBRARY_FILE = path.join(TOOLS_DIR, '网课库.json')
const VIDEO_HISTORY_FILE = path.join(TOOLS_DIR, '网课历史.json')
const VIDEO_DIR = path.join(WORKBENCH_ROOT, '06-笔记', '网课')
const VIDEO_ROUTE = '/api/control-workbench/videos'
const VIDEO_IMPORT_ROUTE = '/api/control-workbench/video-import'
const VIDEO_STREAM_ROUTE = '/api/control-workbench/video-stream'
const VIDEO_SUBTITLE_ROUTE = '/api/control-workbench/video-subtitle'
const VIDEO_SUBTITLE_DIR = path.join(VIDEO_DIR, '字幕')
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
const SCHEDULE_PARITIES = new Set(['all', 'odd', 'even'])
const SCHEDULE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SCHEDULE_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.ogg', '.ogv', '.m4v', '.mov'])
const VIDEO_SUBTITLE_EXTENSIONS = new Set(['.vtt', '.srt'])
const VIDEO_MAX_UPLOAD = 300 * 1024 * 1024
const VIDEO_MAX_SUBTITLE = 5 * 1024 * 1024

export const name = 'control-workbench'
export const inject = []

/** 15 个功能开关的元数据；folder 只出现在 skill 型开关上（对应 $DSH_HOME/skills 里的目录名）。
 *  通用技能与专业包技能可以并存；这里只登记通用技能，控制包额外技能不占开关。 */
export const FEATURES = {
  coach:       { label: '学习流程教练',       type: 'skill',    folder: 'study-coach',        hint: '今日三件事/复习调度/周复盘' },
  theory:      { label: '概念讲解与解题批改', type: 'skill',    folder: 'concept-tutor',      hint: '按科目讲解概念、推导与批改' },
  tutor:       { label: '追问讲解与诊断补强', type: 'skill',    folder: 'socratic-tutor',     hint: '六段讲解/主动提问/掌握诊断' },
  simlab:      { label: '仿真实验',           type: 'skill',    folder: 'sim-lab',            hint: 'Python/数值实验与出图' },
  model:       { label: '三维建模',           type: 'skill',    folder: 'blender-modeling',   hint: 'Blender 白模/曲面/装配/导出' },
  pack:        { label: '专业包构建',         type: 'skill',    folder: 'major-pack-builder', hint: '把任意专业接进工作台' },
  kaoyan:      { label: '考试规划与择校',     type: 'skill',    folder: 'exam-roadmap',       hint: '时间轴/择校/真题策略' },
  research:    { label: '科研入门',           type: 'skill',    folder: 'research-entry',     hint: '文献/复现/联系导师' },
  web:         { label: '联网检索',           type: 'behavior', hint: 'off 时人设不使用联网检索' },
  schedule:    { label: '定时提醒',           type: 'behavior', hint: 'off 时人设不创建定时任务' },
  ask:         { label: '主动提问与追问',     type: 'behavior', hint: 'off 时不用 ask_user，改为正文轻提问' },
  todo:        { label: '任务清单',           type: 'behavior', hint: 'off 时不用 todo_write' },
  cockpit:     { label: '看板数据与诊断',     type: 'behavior', hint: 'off 时不引用看板数据/诊断.py/学习档案' },
  quiz:        { label: '抽测自测',           type: 'behavior', hint: 'off 时不主动抽题考问' },
  mindmap:     { label: '思维导图',           type: 'behavior', hint: 'off 时不引用/不重建导图' },
}

/** 拿不到 schemastery 就降级为无设置页（插件本体照常工作）。
 *  ⚠️ 不能裸 `await import('@deepseek-ai/schemastery')`：
 *  桌面版 profile `autoInstallPeers:false` 不装 optional peer，且插件模块在宿主里
 *  是按真实路径装载的，裸 import 从工作台目录向上找不到 node_modules，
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
    '# 学习工作台 · 功能开关状态',
    '# 由插件 dsh-control-workbench（DSH 启动时同步）与 05-工具\\toggle_workbench.mjs（手动切换时）共同维护。',
    '# 人设规则：先读本文件；off 的功能不使用其技能/工具/脚本；技能开关改动后重启 DSH 生效。',
    'format: study-workbench-switches',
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
  return jsonResponse({
    ...data,
    workbench_root: WORKBENCH_ROOT,
    workbench: readWorkbenchConfig(),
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
      } else if (['start', 'pause', 'end', 'off', 'reopen', 'remove'].includes(action)) {
        if (!id) return jsonResponse({ ok: false, error: '缺少计划 id' }, 400)
        args.push(action, id)
      } else if (action === 'auto') {
        args.push('auto', body.enabled === false ? 'off' : 'on')
      } else {
        return jsonResponse({ ok: false, error: `不支持的 action：${action}` }, 400)
      }

      const result = await runPlanScript(args)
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
  for (const item of explainSourceFiles()) {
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

// ── v0.59.0：一键配置（引导式问答 → 一次写入各模块） ──
const SUBJECT_CONFIG_FILE = path.join(TOOLS_DIR, '科目配置.json')
const PLAN_CONFIG_FILE = path.join(TOOLS_DIR, '规划配置.json')
const QUICK_SETUP_ROUTE = '/api/control-workbench/quick-setup'
const QUICK_SETUP_MAX_SUBJECTS = 12
const QUICK_SETUP_GOALS = ['kaoyan', 'final', 'cert', 'self']
const QUICK_SETUP_GOAL_LABELS = { kaoyan: '考研', final: '期末', cert: '证书', self: '自学' }
const QUICK_SETUP_REST_DAYS = ['sunday', 'saturday-sunday', 'none']
const QUICK_SETUP_MODULES = [
  { id: 'dashboard', label: '学习看板', hint: '考试倒数、阶段进度与今日目标' },
  { id: 'daily', label: '每日学习', hint: '每日目标分钟、每周容量与学习模式' },
  { id: 'schedule', label: '课表日历', hint: '学期起止、考试日与阶段切换待办' },
  { id: 'resources', label: '学习资源', hint: '科目清单与每周时长分配' },
  { id: 'sticky', label: '便签墙', hint: '生成 3 张起步便签' },
  { id: 'immersive', label: '沉浸学习', hint: '默认专注时长与自动轮换' },
]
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

function quickSetupText(value, max) {
  const text = String(value === undefined || value === null ? '' : value).replace(/\s+/g, ' ').trim()
  return text.slice(0, max)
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
  const goal = QUICK_SETUP_GOALS.includes(opts.goal) ? opts.goal : 'kaoyan'
  const today = quickSetupIsoDate(opts.today) || quickSetupTodayIso()
  const exam = quickSetupIsoDate(opts.examDate)
  const segments = QUICK_SETUP_SEGMENTS.includes(Number(opts.segments)) ? Number(opts.segments) : 3
  const names = QUICK_SETUP_PHASE_NAMES[goal] || QUICK_SETUP_PHASE_NAMES.kaoyan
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

/** 归一化向导结果；返回 { error } 或 { value }。 */
function normalizeQuickSetupProfile(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const goal = QUICK_SETUP_GOALS.includes(String(src.goal)) ? String(src.goal) : 'kaoyan'
  const goalLabel = QUICK_SETUP_GOAL_LABELS[goal]
  const goalName = quickSetupText(src.goalName, 24) || `${goalLabel}计划`
  const examDate = quickSetupIsoDate(src.examDate)
  const today = quickSetupTodayIso()
  if (src.examDate && !examDate) return { error: '考试日期必须是合法的 YYYY-MM-DD' }
  if (examDate && examDate < today) return { error: '考试日期不能早于今天' }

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

  const semesterSrc = src.semester && typeof src.semester === 'object' ? src.semester : {}
  const semesterStart = quickSetupIsoDate(semesterSrc.start)
  const semesterEnd = quickSetupIsoDate(semesterSrc.end)
  if (semesterSrc.start && !semesterStart) return { error: '学期开学日必须是合法的 YYYY-MM-DD' }
  if (semesterSrc.end && !semesterEnd) return { error: '学期结束日必须是合法的 YYYY-MM-DD' }
  if (semesterStart && semesterEnd && semesterEnd < semesterStart) return { error: '学期结束日不能早于开学日' }
  const semester = {
    name: quickSetupText(semesterSrc.name, 40) || defaultScheduleSemester().name,
    start: semesterStart || defaultScheduleSemester().start,
    end: semesterEnd || defaultScheduleSemester().end,
  }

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
  const focusMinutes = [15, 20, 25, 30, 45, 50, 60, 90].includes(Number(src.focusMinutes)) ? Number(src.focusMinutes) : 45
  const phases = quickSetupPhases({ goal, today, examDate, segments })

  return {
    value: {
      goal,
      goalName,
      examDate,
      today,
      dailyMinutes,
      restDay,
      segments,
      studyDays,
      weeklyHours,
      subjects,
      primarySubject,
      semester,
      modules,
      mode,
      autoPlan,
      focusMinutes,
      phases,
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

  const longList = Array.isArray(subjectFile.value?.long) ? subjectFile.value.long : []
  const subjects = longList
    .map((item) => ({ name: quickSetupText(item && item.name, 20), hours: Number(item && item.hours_per_week) || 0 }))
    .filter((item) => item.name)
  const plans = Array.isArray(planFile.value?.plans) ? planFile.value.plans : []
  const quickPlan = plans.find((item) => item && String(item.id || '').startsWith(`${QUICK_SETUP_ID}-`))
    || plans.find((item) => item && item.state === 'active')
    || null
  const goal = QUICK_SETUP_GOALS.includes(String(quickPlan && quickPlan.kind)) ? String(quickPlan.kind) : ''
  const weeklyCapacity = Number(planFile.value?.settings?.weekly_capacity_hours)
  const dailyMinutes = Number.isFinite(weeklyCapacity) && weeklyCapacity > 0
    ? Math.max(15, Math.min(720, Math.round((weeklyCapacity * 60) / 6 / 5) * 5))
    : 180
  return {
    ok: true,
    configured: Boolean(quickPlan && goal),
    exists: {
      subject: subjectFile.exists,
      plan: planFile.exists,
      schedule: schedule.exists,
      notes: stickyNotes.ok && Array.isArray(stickyNotes.notes) && stickyNotes.notes.length > 0,
    },
    current: {
      goal: goal || 'kaoyan',
      goalName: quickSetupText(quickPlan && quickPlan.name, 24) || '',
      examDate: quickSetupIsoDate(quickPlan && quickPlan.exam) || '',
      dailyMinutes,
      restDay: planFile.value?.settings?.weekly_rhythm?.light_day === 'saturday' ? 'saturday-sunday' : 'sunday',
      segments: 3,
      subjects,
      primarySubject: subjects[0] ? subjects[0].name : '',
      semester: schedule.semester,
      mode: mode.mode,
      autoPlan: planFile.value?.auto_plan === true,
      modules: QUICK_SETUP_MODULES.map((m) => m.id),
    },
    options: {
      goals: QUICK_SETUP_GOALS.map((id) => ({ id, label: QUICK_SETUP_GOAL_LABELS[id] })),
      modules: QUICK_SETUP_MODULES,
      subjectPresets: QUICK_SETUP_SUBJECT_PRESETS,
      segments: QUICK_SETUP_SEGMENTS,
      restDays: [
        { id: 'sunday', label: '周日休息', hint: '每周 6 天学习' },
        { id: 'saturday-sunday', label: '周末双休', hint: '每周 5 天学习' },
        { id: 'none', label: '不设休息日', hint: '每天都可以安排' },
      ],
      dailyPresets: QUICK_SETUP_DAILY_PRESETS,
    },
  }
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
  const long = profile.subjects.map((item) => ({
    id: item.id,
    name: item.name,
    hours_per_week: item.hours_per_week,
    note: item.name === profile.primarySubject ? '主科目 · 知识地图与错题本主线' : '一键配置生成',
    paused: false,
  }))
  return {
    version: 1,
    note: `一键配置生成于 ${profile.today}：长期科目 ${long.length} 门，每周合计 ${profile.weeklyHours} 小时；冲刺计划沿用原配置。`,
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
  const base = existing && typeof existing === 'object' ? existing : {}
  const courses = Array.isArray(base.courses) ? base.courses : []
  const events = (Array.isArray(base.events) ? base.events : []).filter((item) => item && !String(item.id || '').startsWith('qs_'))
  const tasks = []
  if (profile.examDate) {
    tasks.push({
      id: `qs_exam_${profile.goal}`,
      title: `${profile.goalName} · 考试`,
      date: profile.examDate,
      time: '08:30',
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
    semester: profile.semester,
    courses,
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

function applyQuickSetup(profile, options) {
  const opts = options && typeof options === 'object' ? options : {}
  const dryRun = opts.dryRun === true
  const wantsResource = profile.modules.includes('resources')
  const wantsPlan = profile.modules.includes('dashboard') || profile.modules.includes('daily')
  const wantsSchedule = profile.modules.includes('schedule')
  const wantsSticky = profile.modules.includes('sticky')
  // 只读取本次真的要写的文件：某个模块未选中时，它对应的文件即使损坏也不影响一键配置。
  let subjectFile = { ok: true, exists: false, value: null }
  if (wantsResource) {
    subjectFile = readJsonFileStrict(SUBJECT_CONFIG_FILE, '科目配置')
    if (!subjectFile.ok) return { ok: false, status: 500, error: subjectFile.error }
  }
  let planFile = { ok: true, exists: false, value: null }
  if (wantsPlan) {
    planFile = readJsonFileStrict(PLAN_CONFIG_FILE, '规划配置')
    if (!planFile.ok) return { ok: false, status: 500, error: planFile.error }
  }
  let scheduleFile = { ok: true, exists: false, semester: defaultScheduleSemester(), courses: [], events: [] }
  if (wantsSchedule) {
    scheduleFile = readScheduleCalendarFile()
    if (!scheduleFile.ok) return { ok: false, status: 500, error: scheduleFile.error }
  }
  let notesFile = { ok: true, notes: [] }
  if (wantsSticky) {
    notesFile = readStickyNotesFile()
    if (!notesFile.ok) return { ok: false, status: 500, error: notesFile.error }
  }

  const subjectConfig = wantsResource ? buildQuickSetupSubjectConfig(subjectFile.value, profile) : null
  const planConfig = wantsPlan ? buildQuickSetupPlanConfig(planFile.value, profile) : null
  const schedule = wantsSchedule ? buildQuickSetupSchedule(scheduleFile.exists ? scheduleFile : { courses: [], events: [] }, profile) : null
  const sticky = wantsSticky ? buildQuickSetupNotes(notesFile, profile) : null
  const mode = profile.mode

  const preview = {
    subjectConfig,
    planConfig,
    schedule,
    sticky,
    mode,
  }

  const files = []
  if (wantsResource) files.push({ key: 'subject', file: SUBJECT_CONFIG_FILE, label: '科目配置.json', data: subjectConfig, raw: subjectFile.raw })
  if (wantsPlan) files.push({ key: 'plan', file: PLAN_CONFIG_FILE, label: '规划配置.json', data: planConfig, raw: planFile.raw })
  if (wantsSticky) files.push({
    key: 'notes',
    file: STICKY_NOTES_FILE,
    label: '工作台便签.json',
    data: { format: 'control-workbench-sticky-notes', version: 1, updated_at: new Date().toISOString(), notes: sticky.notes },
  })
  if (wantsSchedule) files.push({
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
    daysLeft: profile.examDate ? Math.max(0, quickSetupDaysBetween(profile.today, profile.examDate)) : null,
    subjects: profile.subjects.length,
    weeklyHours: profile.weeklyHours,
    dailyMinutes: profile.dailyMinutes,
    studyDays: profile.studyDays,
    phases: profile.phases.length,
    tasks: wantsSchedule ? profile.phases.length + (profile.examDate ? 1 : 0) : 0,
    notes: wantsSticky ? 3 : 0,
    modules: profile.modules,
  }

  if (dryRun) {
    return { ok: true, dryRun: true, summary, files: files.map((item) => ({ file: item.label, key: item.key })), preview }
  }

  const backups = []
  try {
    for (const item of files) {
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
    return { ok: false, status: 500, error: `写入失败，已回滚：${error && error.message ? error.message : error}` }
  }

  return {
    ok: true,
    dryRun: false,
    appliedAt: new Date().toISOString(),
    summary,
    files: files.map((item) => ({ file: item.label, key: item.key })),
    preview,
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
  const rawProfile = body && typeof body === 'object' && body.profile && typeof body.profile === 'object' ? body.profile : body
  const normalized = normalizeQuickSetupProfile(rawProfile)
  if (normalized.error) return jsonResponse({ ok: false, error: normalized.error }, 400)
  const result = applyQuickSetup(normalized.value, { dryRun: body && body.dryRun === true })
  return jsonResponse(result, result.ok ? 200 : result.status || 500)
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
  const type = SCHEDULE_EVENT_TYPES.has(String(raw.type || '')) ? String(raw.type) : 'todo'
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
    courses: sortScheduleCourses(courses),
    events: sortScheduleEvents(events),
  }
}

function defaultScheduleCalendar() {
  const semester = defaultScheduleSemester()
  const courses = [
    { id: 'demo_c1', name: '专业导论', weekday: 1, start_period: 1, end_period: 2, location: '教二楼 302', teacher: '张老师', week_start: 1, week_end: 16, week_parity: 'all', note: '第一章 课程导论 · 提前 10 分钟到教室', demo: true },
    { id: 'demo_c2', name: '高等数学', weekday: 2, start_period: 3, end_period: 4, location: '阶梯教室 101', teacher: '李老师', week_start: 1, week_end: 16, week_parity: 'all', note: '带好习题册与计算器', demo: true },
    { id: 'demo_c3', name: '大学英语', weekday: 3, start_period: 3, end_period: 4, location: '南教 201', teacher: '王老师', week_start: 1, week_end: 16, week_parity: 'all', note: '', demo: true },
    { id: 'demo_c4', name: '大学物理', weekday: 4, start_period: 5, end_period: 6, location: '实验楼 B204', teacher: '陈老师', week_start: 1, week_end: 16, week_parity: 'all', note: '实验课 · 预习实验指导书', demo: true },
    { id: 'demo_c5', name: '线性代数', weekday: 5, start_period: 3, end_period: 4, location: '教三楼 105', teacher: '周老师', week_start: 1, week_end: 16, week_parity: 'all', note: '第三章 线性方程组', demo: true },
    { id: 'demo_c6', name: '程序设计基础', weekday: 5, start_period: 7, end_period: 8, location: '计算机楼 205', teacher: '赵老师', week_start: 1, week_end: 16, week_parity: 'all', note: '上机课 · 带好笔记本', demo: true },
  ]
  const events = [
    { id: 'demo_e1', title: '周五复盘：整理线性代数第 3 章公式', date: '2026-12-18', time: '19:30', type: 'note', note: '把矩阵初等变换整理成一张思维导图，顺手过一遍本周错题。', done: false, demo: true },
    { id: 'demo_e2', title: '交大学物理实验报告', date: '2026-12-21', time: '20:00', type: 'todo', note: '整理实验数据与误差分析两部分，附实验记录。', done: false, demo: true },
    { id: 'demo_e3', title: '高等数学阶段自测', date: '2026-12-24', time: '09:00', type: 'exam', note: '第三章至第五章，限时 2 小时，做完先对答案标记薄弱点。', done: false, demo: true },
    { id: 'demo_e4', title: '期末考试周开始', date: '2027-01-11', time: '09:00', type: 'exam', note: '各科具体安排以教务处通知为准。', done: false, demo: true },
    { id: 'demo_e5', title: '寒假开始', date: '2027-02-01', time: '', type: 'event', note: '2027-02-01 至 2027-02-28。', done: false, demo: true },
    { id: 'demo_e6', title: '第二学期开课', date: '2027-03-01', time: '08:00', type: 'event', note: '2 月 27–28 日报到，3 月 1 日正式上课。', done: false, demo: true },
    { id: 'demo_e7', title: '研究生考试初试', date: '2028-12-23', time: '08:30', type: 'exam', note: '以官方公告为准，按阶段稳步推进。', done: false, demo: true },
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
  if (!SCHEDULE_EVENT_TYPES.has(type)) return { error: '事项类型不正确' }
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

let videoWrite = Promise.resolve()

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
      return jsonResponse({ ok: true, video: videoPublic(record, history), message: '已移除字幕' })
    }

    if (action === 'delete') {
      const id = String(body?.id || '')
      const before = lib.videos.length
      lib.videos = lib.videos.filter((item) => item.id !== id)
      if (lib.videos.length === before) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      if (!lib.categories.includes('未分类')) lib.categories.push('未分类')
      delete history.items[id]
      saveVideoLibrary(lib)
      saveVideoHistory(history)
      return jsonResponse({ ok: true, message: '已移除' })
    }

    if (action === 'history') {
      const id = String(body?.id || '')
      if (!lib.videos.some((item) => item.id === id)) return jsonResponse({ ok: false, error: '找不到这个视频' }, 404)
      const position = Math.max(0, Number(body?.position) || 0)
      const duration = Math.max(0, Number(body?.duration) || 0)
      const old = history.items[id] || {}
      history.items[id] = {
        position,
        duration,
        percent: duration > 0 ? Math.min(100, Math.round((position / duration) * 1000) / 10) : 0,
        plays: Math.max(0, Number(old.plays) || 0) + (body?.start === true ? 1 : 0),
        updated_at: now,
      }
      saveVideoHistory(history)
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


async function handleVideoSubtitleRequest(request) {
  let url
  try { url = new URL(request.url) } catch {
    return jsonResponse({ ok: false, error: '请求 URL 无效' }, 400)
  }
  const id = String(url.searchParams.get('id') || '')
  const lib = readVideoLibrary()
  const record = lib.videos.find((item) => item.id === id)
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
  const history = readVideoHistory()
  return jsonResponse({ ok: true, video: videoPublic(record, history), message: `已挂上字幕 ${safe}` })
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
  const n = Number.parseInt(order, 10)
  if (!Number.isFinite(n) || n === 0) return '总览'
  if (n <= 2) return '基础'
  if (n <= 4) return '进阶'
  if (n <= 7) return '综合'
  return '拓展'
}

const MINDMAP_CATEGORY_RANK = {
  全流程: 0,
  总览: 1,
  基础: 2,
  进阶: 3,
  综合: 4,
  拓展: 5,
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

function handleResourcesRequest() {
  const cfg = readWorkbenchConfig()
  const maps = []
  const fullMap = path.join(WORKBENCH_ROOT, '00-规划', '全流程思维导图.png')
  if (fs.existsSync(fullMap)) maps.push(chartMeta(fullMap, '全流程'))
  for (const subject of cfg.subjects) {
    for (const dir of subject.mindmap_dirs || []) {
      const abs = path.join(WORKBENCH_ROOT, dir)
      if (fs.existsSync(abs)) maps.push(...listPngResources(abs, subject.name))
    }
  }
  const simulations = listPngResources(path.join(WORKBENCH_ROOT, '02-仿真实验', 'out'), '仿真实验')
  const subject = cfg.subjects[0]
  const quizPath = path.join(WORKBENCH_ROOT, subject.question_bank || '05-工具/题库.md')
  const calcPath = path.join(WORKBENCH_ROOT, subject.calc_bank || '05-工具/计算题.md')
  const formulaPath = path.join(WORKBENCH_ROOT, '05-工具', '公式卡片.csv')
  const cockpitPath = path.join(WORKBENCH_ROOT, '05-工具', '学习驾驶舱.html')
  const quizText = readText(quizPath)
  const calcText = readText(calcPath)
  const formulaRows = parseCsv(readText(formulaPath))
  const quizCount = Number((quizText.match(/共\s*(\d+)\s*题/) || [])[1]) || (quizText.match(/^\*\*\d+\.\*\*/gm) || []).length
  const calcCount = Number((calcText.match(/共\s*(\d+)\s*道/) || [])[1]) || (calcText.match(/^##\s*题\s*\d+/gm) || []).length
  const docBase = [
    { id: 'quiz', title: `${subject.name} · 自测题库`, kind: 'markdown', path: resourcePath(quizPath), meta: `${quizCount} 题 · 按章分组`, hint: '合上书先做，再对答案' },
    { id: 'calc', title: `${subject.name} · 计算题`, kind: 'markdown', path: resourcePath(calcPath), meta: `${calcCount} 道 · 含详解`, hint: '先手写步骤，再展开答案' },
    { id: 'formula', title: '公式卡片', kind: 'formula', path: resourcePath(formulaPath), meta: `${Math.max(0, formulaRows.length - 1)} 张 · Anki CSV`, hint: '碎片时间背公式' },
  ]
  if (fs.existsSync(cockpitPath)) {
    docBase.push({ id: 'cockpit', title: '学习驾驶舱', kind: 'html', path: resourcePath(cockpitPath), meta: '总览/导图/自测/诊断', hint: '完整的手工看板与自测入口' })
  }
  if (fs.existsSync(path.join(WORKBENCH_ROOT, '05-工具', '诊断.py'))) {
    docBase.push({ id: 'diagnose', title: '学习诊断', kind: 'note', path: '', meta: '读学习档案 → 薄弱章', hint: 'python 05-工具\\诊断.py --file 学习档案.json' })
  }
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
    docs: docBase,
    formulaRows: formulaRows.slice(1).map((row) => ({
      front: row[0] || '',
      back: row[1] || '',
      tag: row[2] || '',
    })),
  })
}

function resourceFiles() {
  const cfg = readWorkbenchConfig()
  const subject = cfg.subjects[0]
  return new Set([
    '00-规划/全流程思维导图.png',
    '00-规划/全流程思维导图.md',
    subject.question_bank || '05-工具/题库.md',
    subject.calc_bank || '05-工具/计算题.md',
    '05-工具/公式卡片.csv',
    '05-工具/学习驾驶舱.html',
  ])
}

function isAllowedResource(rel) {
  const p = String(rel || '').replace(/\\/g, '/')
  if (!p || p.startsWith('..') || p.includes('\0')) return false
  if (resourceFiles().has(p)) return true
  const cfg = readWorkbenchConfig()
  for (const subject of cfg.subjects) {
    for (const dir of subject.mindmap_dirs || []) {
      if (p.startsWith(dir + '/') && /\.(png|md)$/i.test(p)) return true
    }
  }
  if (p.startsWith('02-仿真实验/out/') && /\.png$/i.test(p)) return true
  if (p.startsWith('06-笔记/详解/') && /\.(html|png|jpe?g|svg|webp|gif)$/i.test(p)) return true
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

/** 按笔记 id 读正文；路径只取自笔记索引，且必须落在工作台目录内。 */
async function handleNoteContentRequest(request) {
  let id = ''
  try {
    id = new URL(request.url).searchParams.get('id') || ''
  } catch { /* URL 解析失败按空 id 处理 */ }
  const wanted = String(id).replace(/\\/g, '/')
  const subject = primarySubject()
  const wrongId = wrongBookId()
  let note = (notesCache.data?.notes || []).find((item) => String(item.id).replace(/\\/g, '/') === wanted)
  // 错题本已从笔记索引独立出去，但仍允许通过同一个只读正文接口打开。
  if (!note && wanted === wrongId) {
    note = {
      id: wrongId,
      title: '错题本',
      subject: subject.name,
      type: '错题',
      updated: '',
      path: subject.wrong_book.replace(/\//g, '\\'),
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
  const abs = path.resolve(root, primarySubject().wrong_book)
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
      id: wrongBookId(),
      path: wrongBookId(),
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

export function apply(_ctx, config) {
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
      })
    }
  } catch (error) {
    console.warn('[control-workbench] 看板数据路由挂载失败：', error)
  }
}

