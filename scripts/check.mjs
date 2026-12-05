#!/usr/bin/env node
/**
 * 仓库体检：不依赖 DSH 运行时，检查目录、JSON、Python 语法、Node 语法和本机绝对路径。
 * 用法：node scripts/check.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const results = []
const add = (level, name, detail = '') => results.push({ level, name, detail })

function exists(rel, level = 'bad') {
  const p = path.join(ROOT, rel)
  if (fs.existsSync(p)) add('ok', rel)
  else add(level, rel, '缺失')
  return p
}

for (const rel of [
  'README.md', 'LICENSE', 'plugin/dsh-control-workbench/package.json',
  'plugin/dsh-control-workbench/lib/index.js', 'plugin/dsh-control-workbench/lib/client.js',
  'preset/study-workbench/agent.cordis.yml', 'preset/study-workbench/preset.yml',
  'workbench/01-专业课/知识地图.md', 'workbench/05-工具/工作台配置.json',
  'workbench/05-工具/看板数据.py', 'workbench/05-工具/题库.md',
  'packs/control/pack.json', 'packs/control/workbench/01-自动控制原理/知识地图.md',
  'packs/control/workbench/05-工具/工作台配置.json',
]) exists(rel)

// JSON 可解析
const jsonFiles = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.json')) jsonFiles.push(p)
  }
}
walk(ROOT)
for (const file of jsonFiles) {
  try { JSON.parse(fs.readFileSync(file, 'utf8')); add('ok', `JSON ${path.relative(ROOT, file)}`) }
  catch (error) { add('bad', `JSON ${path.relative(ROOT, file)}`, error.message) }
}

// Python 语法（通用模板 + 所有专业包）
const pyFiles = []
function walkExt(dir, ext, out) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__') continue
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walkExt(p, ext, out)
    else if (entry.name.endsWith(ext)) out.push(p)
  }
}
walkExt(path.join(ROOT, 'workbench'), '.py', pyFiles)
walkExt(path.join(ROOT, 'packs'), '.py', pyFiles)
for (const file of pyFiles) {
  const check = spawnSync(process.env.PYTHON || 'python', ['-m', 'py_compile', file], { encoding: 'utf8' })
  if (check.status === 0) add('ok', `Python ${path.relative(ROOT, file)}`)
  else add('bad', `Python ${path.relative(ROOT, file)}`, (check.stderr || check.stdout || '').trim().split('\n').slice(-2).join(' '))
}

// Node 语法（服务端入口；client.js 由 DSH 打包器处理，跳过）
for (const rel of [
  'plugin/dsh-control-workbench/lib/index.js',
  'scripts/install.mjs', 'scripts/check.mjs', 'scripts/new-major.mjs',
]) {
  const check = spawnSync(process.execPath, ['--check', path.join(ROOT, rel)], { encoding: 'utf8' })
  if (check.status === 0) add('ok', `Node ${rel}`)
  else add('bad', `Node ${rel}`, (check.stderr || '').trim().split('\n').slice(-2).join(' '))
}

// 专业包清单
const packsRoot = path.join(ROOT, 'packs')
if (fs.existsSync(packsRoot)) {
  for (const entry of fs.readdirSync(packsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const manifest = path.join(packsRoot, entry.name, 'pack.json')
    if (!fs.existsSync(manifest)) continue
    try {
      const data = JSON.parse(fs.readFileSync(manifest, 'utf8'))
      if (!data.id || !data.workbench) add('bad', `pack ${entry.name}`, '缺少 id 或 workbench')
      else if (!fs.existsSync(path.join(packsRoot, entry.name, data.workbench))) add('bad', `pack ${entry.name}`, `workbench 不存在：${data.workbench}`)
      else add('ok', `pack ${data.id}`)
    } catch (error) { add('bad', `pack ${entry.name}`, error.message) }
  }
}

// 本机绝对路径 / 用户名泄漏
const banned = [/[A-Z]:\\Users\\[^\\\s]+/i, /C:\/Users\//i]
const scanExt = new Set(['.md', '.json', '.yml', '.yaml', '.js', '.mjs', '.py', '.html', '.ps1', '.vbs', '.txt'])
const textFiles = []
function walkText(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', '__pycache__', 'assets'].includes(entry.name)) continue
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walkText(p)
    else if (scanExt.has(path.extname(entry.name).toLowerCase())) textFiles.push(p)
  }
}
walkText(ROOT)
for (const file of textFiles) {
  const text = fs.readFileSync(file, 'utf8')
  for (const pattern of banned) {
    if (pattern.test(text)) {
      add('warn', `路径 ${path.relative(ROOT, file)}`, `匹配 ${pattern}`)
      break
    }
  }
}

const bad = results.filter((item) => item.level === 'bad')
const warn = results.filter((item) => item.level === 'warn')
for (const item of results) {
  if (item.level === 'ok') continue
  console.log(`${item.level === 'bad' ? '✗' : '!'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}`)
}
console.log(`\n${results.length - bad.length - warn.length} ✓ / ${warn.length} ! / ${bad.length} ✗`)
process.exit(bad.length ? 1 : 0)
