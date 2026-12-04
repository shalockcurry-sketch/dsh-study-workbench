#!/usr/bin/env node
/**
 * 一键装配控制学习工作台：复制工作台模板 → 登记插件 → 安装 7 个技能 → 装配教练预设。
 *
 * 用法：
 *   node scripts/install.mjs
 *   node scripts/install.mjs --workbench "$env:USERPROFILE\study-workbench"
 *   node scripts/install.mjs --dsh-home "$env:USERPROFILE\.dsh" --profile desktop
 *   node scripts/install.mjs --skip-preset        # 只装插件与工作台
 *   node scripts/install.mjs --force-preset       # 覆盖已存在的预设（先备份）
 *
 * 设计原则：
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

function opt(name, fallback = '') {
  const prefix = `--${name}=`
  const hit = args.find((arg) => arg.startsWith(prefix))
  if (hit) return hit.slice(prefix.length)
  const index = args.indexOf(`--${name}`)
  if (index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')) return args[index + 1]
  return fallback
}
const flag = (name) => args.includes(`--${name}`)

const WORKBENCH = path.resolve(opt('workbench', process.env.CONTROL_WORKBENCH_ROOT || path.join(os.homedir(), 'study-workbench')))
const DSH_HOME = path.resolve(opt('dsh-home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh')))
const PROFILE_NAME = opt('profile', 'desktop')
const PROFILE = path.join(DSH_HOME, 'profiles', PROFILE_NAME)
const PLUGIN_SRC = path.join(REPO, 'plugin', 'dsh-control-workbench')
const PRESET_SRC = path.join(REPO, 'preset', 'control-study-workbench')
const SKILLS_SRC = path.join(REPO, 'skills')
const TEMPLATE = path.join(REPO, 'workbench')

const log = (msg) => console.log(msg)
const ok = (msg) => console.log(`✓ ${msg}`)
const warn = (msg) => console.warn(`! ${msg}`)
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1) }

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

function installSkills() {
  const dest = path.join(DSH_HOME, 'skills')
  fs.mkdirSync(dest, { recursive: true })
  const entries = fs.readdirSync(SKILLS_SRC, { withFileTypes: true }).filter((item) => item.isDirectory())
  for (const entry of entries) {
    const from = path.join(SKILLS_SRC, entry.name)
    const to = path.join(dest, entry.name)
    if (fs.existsSync(to)) {
      warn(`技能已存在，保留不覆盖：${entry.name}`)
      continue
    }
    copyDir(from, to)
    ok(`技能已安装：${entry.name}`)
  }
}

function installPreset() {
  if (!fs.existsSync(path.join(PRESET_SRC, 'agent.cordis.yml'))) fail(`预设源不完整：${PRESET_SRC}`)
  const presetsRoot = path.join(DSH_HOME, '.agent-presets')
  const dest = path.join(presetsRoot, 'control-study-workbench')
  const mode = copyMissing(PRESET_SRC, dest, { force: flag('force-preset') })
  ok(`预设目录：${dest}（${mode}）`)

  const patch = path.join(PROFILE, 'cordis.patch.yml')
  if (!fs.existsSync(patch)) fail(`未找到 profile patch：${patch}`)
  const text = fs.readFileSync(patch, 'utf8')
  if (text.includes('preset-control-study-workbench')) {
    warn('profile 已声明 preset-control-study-workbench，跳过写入')
    return
  }

  const agent = fs.readFileSync(path.join(PRESET_SRC, 'agent.cordis.yml'), 'utf8').replace(/\r\n/g, '\n')
  const indented = agent.split('\n').map((line) => (line.trim() ? `          ${line}` : '')).join('\n')
  const description = '测控→控制考研学习教练：把工作台与 7 个技能串成每日闭环。'
  const block = [
    '',
    '- insert:',
    '    - id: preset-control-study-workbench',
    "      name: '@deepseek-ai/dsh-agent-preset'",
    '      config:',
    '        id: control-study-workbench',
    "        name: '控制学习教练'",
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

log('控制学习工作台 · 安装器')
log(`仓库：${REPO}`)
log(`工作台：${WORKBENCH}`)
log(`DSH：${DSH_HOME} / profile=${PROFILE_NAME}`)
log('')

const mode = copyMissing(TEMPLATE, WORKBENCH)
if (mode === 'copied') ok(`工作台模板已复制：${WORKBENCH}`)
else warn(`工作台已存在，保留原文件：${WORKBENCH}`)

fs.mkdirSync(DSH_HOME, { recursive: true })
fs.writeFileSync(path.join(DSH_HOME, 'control-workbench-root.txt'), WORKBENCH + '\n', 'utf8')
ok(`已写入工作台指针：${path.join(DSH_HOME, 'control-workbench-root.txt')}`)

if (!flag('skip-plugin')) linkPlugin()
else warn('已跳过插件登记')

installSkills()

if (!flag('skip-preset')) installPreset()
else warn('已跳过预设装配')

log('')
log('完成。下一步：')
log('  1. 完全退出 DSH（窗口 + 托盘）再重开；')
log(`  2. 设置环境变量（可选，便于命令行直接使用）：`)
log(`     setx CONTROL_WORKBENCH_ROOT "${WORKBENCH}"`)
log('  3. 新建会话，在模式里选「控制学习教练」；右侧栏应出现「控制学习」等标签页。')
log('  4. 体检：node scripts/check.mjs')
