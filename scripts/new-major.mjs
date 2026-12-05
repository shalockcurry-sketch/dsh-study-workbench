#!/usr/bin/env node
/**
 * 生成一个最小专业包骨架：node scripts/new-major.mjs 法学 [--id law] [--dir 01-法学]
 *
 * 做的事：
 *   - 复制通用 workbench 到 packs/<id>/workbench
 *   - 把主科目目录 01-专业课 改成 01-<专业>
 *   - 改写 05-工具/工作台配置.json 的 major / subjects / note_subjects
 *   - 写 pack.json，之后可用 node scripts/install.mjs --pack <id> 安装
 *
 * 不覆盖已存在的包；不删除任何用户文件。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
const args = process.argv.slice(2)
function opt(name, fallback = '') {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback
}
const name = args.find((arg) => !arg.startsWith('--') && !['--id', '--dir'].includes(args[args.indexOf(arg) - 1])) || ''
if (!name) {
  console.error('用法：node scripts/new-major.mjs 法学 [--id law] [--dir 01-法学]')
  process.exit(1)
}
const id = String(opt('id', `major-${Date.now().toString(36)}`)).replace(/[^\w.-]/g, '')
const dir = String(opt('dir', `01-${name}`)).replace(/[\\/]+/g, '/').replace(/^\/+|\/+$/g, '')
const packDir = path.join(REPO, 'packs', id)
if (fs.existsSync(packDir)) {
  console.error(`专业包已存在：${packDir}`)
  process.exit(1)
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

const source = path.join(REPO, 'workbench')
const target = path.join(packDir, 'workbench')
copyDir(source, target)

// 主科目目录改名
const oldDir = path.join(target, '01-专业课')
const newDir = path.join(target, dir)
if (oldDir !== newDir) {
  if (fs.existsSync(newDir)) {
    console.error(`目标目录已存在：${newDir}`)
    process.exit(1)
  }
  fs.renameSync(oldDir, newDir)
}

const cfgPath = path.join(target, '05-工具', '工作台配置.json')
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
cfg.name = `DSH 学习工作台 · ${name}`
cfg.major = name
cfg.subjects = Array.isArray(cfg.subjects) ? cfg.subjects : []
cfg.subjects[0] = {
  ...(cfg.subjects[0] || {}),
  id: 'major',
  name,
  dir,
  wrong_book: `${dir}/错题本.md`,
  mindmap_dirs: [`${dir}/思维导图`],
  question_bank: '05-工具/题库.md',
  calc_bank: '05-工具/计算题.md',
}
const notes = Array.isArray(cfg.note_subjects) ? cfg.note_subjects : []
cfg.note_subjects = Array.from(new Set(['未分类', name, ...notes]))
fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8')

// 通用实验目录
fs.mkdirSync(path.join(target, '02-仿真实验', 'out'), { recursive: true })

fs.writeFileSync(path.join(packDir, 'pack.json'), JSON.stringify({
  id,
  name: name.endsWith('专业') ? `${name}包` : `${name}专业包`,
  version: '0.1.0',
  description: `${name}的最小工作台骨架：科目目录、知识地图、错题本与通用学习工具。`,
  skills: [],
  workbench: 'workbench',
}, null, 2) + '\n', 'utf8')

console.log(`✓ 已生成专业包：packs/${id}`)
console.log(`  工作台模板：packs/${id}/workbench`)
console.log(`  主科目目录：${dir}`)
console.log('')
console.log('下一步：')
console.log(`  node scripts/install.mjs --pack ${id} --root "${path.join(REPO, '..', `study-workbench-${id}`)}"`)
console.log('  然后按你的教材改知识地图、错题本和 05-工具/工作台配置.json。')
