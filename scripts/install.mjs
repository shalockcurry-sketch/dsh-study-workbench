#!/usr/bin/env node
/**
 * 一键装配 DSH 学习工作台：复制工作台模板 → 登记插件 → 安装技能 → 装配教练预设。
 *
 * 用法：
 *   node scripts/install.mjs                                  # 通用模板
 *   node scripts/install.mjs --pack control                   # 控制专业示例包
 *   node scripts/install.mjs --list-packs                     # 看有哪些专业包
 *   node scripts/install.mjs --workbench "$env:USERPROFILE\study-workbench"
 *   node scripts/install.mjs --root "$env:USERPROFILE\study-workbench"   # 同 --workbench
 *   node scripts/install.mjs --dsh-home "$env:USERPROFILE\.dsh" --profile desktop
 *   node scripts/install.mjs --skip-plugin --skip-preset      # 只铺工作台
 *   node scripts/install.mjs --skip-workbench                 # 只更新插件/技能/预设
 *   node scripts/install.mjs --force-workbench                # 覆盖工作台（先备份）
 *   node scripts/install.mjs --force-preset                   # 覆盖已存在的预设（先备份）
 *
 * 设计原则：
 *   - 通用核心不预设专业；专业内容由 packs/<id>/ 提供。
 *   - 不覆盖已有工作台笔记与台账；只补齐缺失的模板文件。
 *   - 插件用 junction 链接到本仓库，改插件源码后重启 DSH 即生效。
 *   - 预设若已声明则跳过，不重复插入 cordis.patch.yml。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
const args = process.argv.slice(2)

if (args.includes('--help') || args.includes('-h')) {
  console.log(`学习工作台 · 安装器

用法：node scripts/install.mjs [选项]（不带参数即装通用模板到 ~/study-workbench）

  --pack <id>          安装指定专业包（默认 generic）；--list-packs 查看可用包
  --list-packs         只列出可用专业包，不做任何安装
  --root <目录>        工作台根目录（默认 ~/study-workbench；--workbench 同义）
  --dsh-home <目录>    DSH_HOME（默认 ~/.dsh）
  --profile <名字>     profile 名（默认 desktop）
  --skip-workbench     不复制工作台模板
  --force-workbench    覆盖已有工作台模板
  --skip-plugin        不登记插件到 profile
  --skip-skills        不安装技能
  --skip-preset        不安装预设
  --force-preset       覆盖已有预设

注意：本安装器会直接改写 DSH_HOME 下的 profile（package.json / cordis.patch.yml）、
技能目录和预设目录。只想试装时请显式传 --root 和 --dsh-home 到临时目录。`)
  process.exit(0)
}

function opt(name, fallback = '') {
  const prefix = `--${name}=`
  const hit = args.find((arg) => arg.startsWith(prefix))
  if (hit) return hit.slice(prefix.length)
  const index = args.indexOf(`--${name}`)
  if (index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')) return args[index + 1]
  return fallback
}
const flag = (name) => args.includes(`--${name}`)

const PACK_ID = String(opt('pack', 'generic')).trim() || 'generic'
const PACK_DIR = PACK_ID === 'generic' ? null : path.join(REPO, 'packs', PACK_ID)
const IS_GENERIC = PACK_ID === 'generic'

const defaultRoot = IS_GENERIC ? 'study-workbench' : `study-workbench-${PACK_ID}`
const rootArg = opt('root', opt('workbench', ''))
const rootEnv = IS_GENERIC ? (process.env.STUDY_WORKBENCH_ROOT || process.env.CONTROL_WORKBENCH_ROOT || '') : ''
const WORKBENCH = path.resolve(rootArg || rootEnv || path.join(os.homedir(), defaultRoot))
const DSH_HOME = path.resolve(opt('dsh-home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh')))
const PROFILE_NAME = opt('profile', 'desktop')
const PROFILE = path.join(DSH_HOME, 'profiles', PROFILE_NAME)
const PLUGIN_SRC = path.join(REPO, 'plugin', 'dsh-control-workbench')
const PRESET_SRC = path.join(REPO, 'preset', 'study-workbench')
const CORE_SKILLS = path.join(REPO, 'skills')

const log = (msg) => console.log(msg)
const ok = (msg) => console.log(`✓ ${msg}`)
const warn = (msg) => console.warn(`! ${msg}`)
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1) }

function readPack(id) {
  if (id === 'generic') return null
  const dir = path.join(REPO, 'packs', id)
  const manifestPath = path.join(dir, 'pack.json')
  if (!fs.existsSync(manifestPath)) fail(`找不到专业包：${id}\n可用包见 node scripts/install.mjs --list-packs`)
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  return { ...manifest, dir }
}

function listPacks() {
  const root = path.join(REPO, 'packs')
  const rows = [{ id: 'generic', name: '通用模板', description: '任意专业的最小脚手架' }]
  if (fs.existsSync(root)) {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const manifestPath = path.join(root, entry.name, 'pack.json')
      if (!fs.existsSync(manifestPath)) continue
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
        rows.push({ id: manifest.id || entry.name, name: manifest.name || entry.name, description: manifest.description || '' })
      } catch { /* 跳过坏清单 */ }
    }
  }
  log('可用专业包：')
  for (const row of rows) log(`  ${row.id.padEnd(12)} ${row.name}${row.description ? ` — ${row.description}` : ''}`)
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (['__pycache__', '.git', 'node_modules'].includes(entry.name)) continue
    const src = path.join(from, entry.name)
    const dst = path.join(to, entry.name)
    if (entry.isDirectory()) copyDir(src, dst)
    else if (entry.isFile()) fs.copyFileSync(src, dst)
  }
}

function copyMissing(from, to, { force = false } = {}) {
  if (!fs.existsSync(to)) {
    copyDir(from, to)
    return 'copied'
  }
  if (force) {
    const backup = `${to}.bak-${Date.now()}`
    copyDir(to, backup)
    fs.rmSync(to, { recursive: true, force: true })
    copyDir(from, to)
    return `replaced (backup: ${backup})`
  }
  return 'kept'
}

function addDependency(pkgPath, name, spec) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  pkg.dependencies = pkg.dependencies || {}
  pkg.dependencies[name] = spec
  pkg.dsh = pkg.dsh || {}
  pkg.dsh.profile = pkg.dsh.profile || {}
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles || []
  if (!pkg.dsh.profile.bundles.includes(name)) pkg.dsh.profile.bundles.push(name)
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
}

function linkPlugin() {
  if (!fs.existsSync(path.join(PLUGIN_SRC, 'package.json'))) fail(`插件源不完整：${PLUGIN_SRC}`)
  const profilePkg = path.join(PROFILE, 'package.json')
  if (!fs.existsSync(profilePkg)) fail(`未找到 DSH profile：${profilePkg}\n先启动一次 DSH，或检查 --dsh-home / --profile。`)

  const spec = `link:${PLUGIN_SRC.replace(/\\/g, '/')}`
  addDependency(profilePkg, 'dsh-control-workbench', spec)
  ok(`已写入 profile 依赖与 bundles：${profilePkg}`)

  const target = path.join(PROFILE, 'node_modules', 'dsh-control-workbench')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  if (fs.existsSync(target) || fs.lstatSync(target, { throwIfNoEntry: false })) {
    let stat = null
    try { stat = fs.lstatSync(target) } catch { /* ignore */ }
    if (stat && (stat.isSymbolicLink() || stat.isDirectory())) {
      try {
        const real = fs.realpathSync(target)
        if (path.resolve(real) === path.resolve(PLUGIN_SRC)) {
          ok('插件链接已存在且指向本仓库')
          return
        }
      } catch { /* 断链，下面重建 */ }
      if (stat.isDirectory() && !stat.isSymbolicLink()) {
        fail(`node_modules/dsh-control-workbench 是真实目录，不是链接；请先备份并删除它，再重跑。`)
      }
      fs.rmSync(target, { force: true, recursive: true })
    }
  }
  fs.symlinkSync(PLUGIN_SRC, target, 'junction')
  ok(`插件已链接：${target} → ${PLUGIN_SRC}`)
}

function installSkillsFrom(source, label) {
  if (!fs.existsSync(source)) return
  const dest = path.join(DSH_HOME, 'skills')
  fs.mkdirSync(dest, { recursive: true })
  const entries = fs.readdirSync(source, { withFileTypes: true }).filter((item) => item.isDirectory())
  for (const entry of entries) {
    const from = path.join(source, entry.name)
    const to = path.join(dest, entry.name)
    if (fs.existsSync(to)) {
      warn(`技能已存在，保留不覆盖：${entry.name}${label ? `（${label}）` : ''}`)
      continue
    }
    copyDir(from, to)
    ok(`技能已安装：${entry.name}${label ? `（${label}）` : ''}`)
  }
}

function installPreset() {
  if (!fs.existsSync(path.join(PRESET_SRC, 'agent.cordis.yml'))) fail(`预设源不完整：${PRESET_SRC}`)
  const presetsRoot = path.join(DSH_HOME, '.agent-presets')
  const dest = path.join(presetsRoot, 'study-workbench')
  const mode = copyMissing(PRESET_SRC, dest, { force: flag('force-preset') })
  ok(`预设目录：${dest}（${mode}）`)

  const patch = path.join(PROFILE, 'cordis.patch.yml')
  if (!fs.existsSync(patch)) fail(`未找到 profile patch：${patch}`)
  const text = fs.readFileSync(patch, 'utf8')
  if (text.includes('preset-study-workbench')) {
    warn('profile 已声明 preset-study-workbench，跳过写入')
    return
  }

  const agent = fs.readFileSync(path.join(PRESET_SRC, 'agent.cordis.yml'), 'utf8').replace(/\r\n/g, '\n')
  const indented = agent.split('\n').map((line) => (line.trim() ? `          ${line}` : '')).join('\n')
  const description = '任意专业的学习工作台教练：按真实科目与计划排每日闭环、复习、错题与周复盘。'
  const block = [
    '',
    '- insert:',
    '    - id: preset-study-workbench',
    "      name: '@deepseek-ai/dsh-agent-preset'",
    '      config:',
    '        id: study-workbench',
    "        name: '学习工作台教练'",
    `        description: '${description}'`,
    '        order: 30',
    '        plugins:',
    indented,
    '',
  ].join('\n')

  fs.copyFileSync(patch, `${patch}.bak-${Date.now()}`)
  fs.appendFileSync(patch, block, 'utf8')
  ok(`已写入预设声明：${patch}（原文件已备份）`)
}

if (flag('list-packs')) {
  listPacks()
  process.exit(0)
}

const pack = readPack(PACK_ID)
const TEMPLATE = pack ? path.join(pack.dir, 'workbench') : path.join(REPO, 'workbench')
if (!fs.existsSync(TEMPLATE)) fail(`工作台模板不完整：${TEMPLATE}`)

log(`学习工作台 · 安装器${pack ? `（专业包：${pack.name || PACK_ID}）` : '（通用）'}`)
log(`仓库：${REPO}`)
log(`工作台：${WORKBENCH}`)
log(`DSH：${DSH_HOME} / profile=${PROFILE_NAME}`)
log('')

const mode = flag('skip-workbench')
  ? 'skipped'
  : copyMissing(TEMPLATE, WORKBENCH, { force: flag('force-workbench') })
if (mode === 'copied') ok(`工作台模板已复制：${WORKBENCH}`)
else if (mode === 'skipped') warn(`已跳过工作台模板：${WORKBENCH}`)
else warn(`工作台已存在，保留原文件：${WORKBENCH}（要覆盖用 --force-workbench，会先备份）`)

fs.mkdirSync(DSH_HOME, { recursive: true })
const pointer = path.join(DSH_HOME, 'study-workbench-root.txt')
fs.writeFileSync(pointer, WORKBENCH + '\n', 'utf8')
ok(`已写入工作台指针：${pointer}`)
// 旧插件/旧脚本仍读这个文件，双写一段时间。
fs.writeFileSync(path.join(DSH_HOME, 'control-workbench-root.txt'), WORKBENCH + '\n', 'utf8')

if (!flag('skip-plugin')) linkPlugin()
else warn('已跳过插件登记')

if (!flag('skip-skills')) {
  installSkillsFrom(CORE_SKILLS, '核心')
  if (pack && Array.isArray(pack.skills) && pack.skills.length) {
    installSkillsFrom(path.join(pack.dir, 'skills'), pack.name || PACK_ID)
  }
} else warn('已跳过技能安装')

if (!flag('skip-preset')) installPreset()
else warn('已跳过预设装配')

log('')
log('完成。下一步：')
log('  1. 完全退出 DSH（窗口 + 托盘）再重开；')
log('  2. 设置环境变量（可选，便于命令行直接使用）：')
log(`     setx STUDY_WORKBENCH_ROOT "${WORKBENCH}"`)
log('  3. 新建会话，在模式里选「学习工作台教练」；右侧栏应出现「学习」等标签页。')
log('  4. 体检：node scripts/check.mjs')
