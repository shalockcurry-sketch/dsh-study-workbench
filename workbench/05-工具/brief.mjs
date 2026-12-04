// brief.mjs —— 今日事实卡：把「日期 / 阶段 / 倒计时 / 数据是否齐」算准，人设只管出主意
//
// 用法：
//   node "$env:CONTROL_WORKBENCH_ROOT\05-工具\brief.mjs"
//
// 只读，不写任何文件。日期一律按本机当天计算，不做心算。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const TOOLS = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.dirname(TOOLS)

// 与 00-规划\学习总规划.md 的六阶段总表一致；改规划时同步这里
const PHASES = [
  { id: 'P0', from: '2026-11-01', to: '2027-01-31', name: '地基', topic: '数学课学扎实 + 自控入门 + Python 上手' },
  { id: 'P1', from: '2027-02-01', to: '2027-06-30', name: '铺开', topic: '数学一第一轮 + 自控 5–8 章 + 英语词汇' },
  { id: 'P2', from: '2027-07-01', to: '2027-08-31', name: '加速', topic: '数学强化启动 + 自控二轮 + 真题初探' },
  { id: 'P3', from: '2027-09-01', to: '2028-01-31', name: '定型', topic: '专业课二轮 + 数学强化完 + 英语真题' },
  { id: 'P4', from: '2028-02-01', to: '2028-06-30', name: '收敛', topic: '定校 + 专业课三轮 + 政治启动' },
  { id: 'P5', from: '2028-07-01', to: '2028-08-31', name: '冲刺', topic: '全科强化 + 成套模考' },
  { id: 'P6', from: '2028-09-01', to: '2028-12-31', name: '决战', topic: '报名 + 冲刺 + 初试' },
  { id: 'P7', from: '2029-01-01', to: '2029-05-31', name: '复试', topic: '复试 + 调剂预案' },
]
// 初试按惯例在 12 月第三个周末；官方日期以目标校当年招生目录为准
const EXAM = '2028-12-23'

const pad = (n) => String(n).padStart(2, '0')
const today = new Date()
const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
const weekday = '日一二三四五六'[today.getDay()]
const dayMs = 24 * 60 * 60 * 1000
const diffDays = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / dayMs)

console.log(`今天：${iso}（星期${weekday}）`)

const phase = PHASES.find((p) => iso >= p.from && iso <= p.to)
if (phase) {
  const idx = PHASES.indexOf(phase)
  const total = diffDays(phase.from, phase.to) + 1
  const done = diffDays(phase.from, iso) + 1
  console.log(`阶段：${phase.id} ${phase.name}（${phase.from} ~ ${phase.to}，第 ${done}/${total} 天，${Math.round((done / total) * 100)}%）`)
  console.log(`本阶段主题：${phase.topic}`)
  const next = PHASES[idx + 1]
  if (next) console.log(`下一阶段：${next.id} ${next.name} 从 ${next.from} 起（还有 ${diffDays(iso, next.from)} 天）`)
} else {
  console.log(`阶段：不在 P0–P7 区间内（今天 ${iso}）——规划表可能需要更新`)
}

const toExam = diffDays(iso, EXAM)
console.log(`距初试：${toExam} 天（基准 ${EXAM}，按 12 月第三个周末惯例，官方日期以目标校当年招生目录为准）`)

// ── 数据是否齐 ────────────────────────────────────────────────────────────
const has = (p) => fs.existsSync(p)
const archive = path.join(TOOLS, '学习档案.json')
const reviews = path.join(TOOLS, '复习记录.csv')
const wrong = path.join(ROOT, '01-自动控制原理', '错题本.md')
const checkin = path.join(TOOLS, '打卡记录.csv')

// 直接问命令行，保证口径与脚本一致（不在这份文件里重算间隔）
const runPy = (script, args = []) => {
  try {
    const r = spawnSync('python', [path.join(TOOLS, script), ...args], { encoding: 'utf8', timeout: 20000 })
    return (r.stdout || '').trim()
  } catch {
    return ''
  }
}
const firstLine = (s) => (s ? s.split(/\r?\n/)[0] : '')

console.log('')
console.log('数据台账：')
if (has(archive)) {
  let summary = ''
  try {
    const j = JSON.parse(fs.readFileSync(archive, 'utf8'))
    const chapters = j.chapters || j.progress || null
    if (chapters && typeof chapters === 'object') {
      const vals = Object.values(chapters).filter((v) => typeof v === 'number')
      if (vals.length) summary = `，${vals.length} 章有状态记录（平均 ${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)}/2）`
    }
  } catch { summary = '，但 JSON 解析失败' }
  console.log(`  ✓ 学习档案.json${summary} → 可跑 python 诊断.py`)
} else {
  console.log('  · 没有 学习档案.json → 诊断只能按 知识地图.md，或先导出档案')
}
if (has(reviews)) {
  const lines = fs.readFileSync(reviews, 'utf8').trim().split(/\r?\n/).length - 1
  console.log(`  ✓ 复习记录.csv（${Math.max(lines, 0)} 条）→ 可跑 python 复习调度.py due`)
} else {
  console.log('  · 没有 复习记录.csv → 复习清单为空，先 add 或从驾驶舱记')
}
if (has(wrong)) {
  const t = fs.readFileSync(wrong, 'utf8')
  // 只统计「记录表」小节里带日期的行，避免把示例和表头算进去
  const seg = t.split(/^##\s*记录表\s*$/m)[1] || ''
  const body = seg.split(/^##\s/m)[0] || ''
  const entries = (body.match(/^\|\s*\d{4}-\d{2}-\d{2}/gm) || []).length
  console.log(`  ✓ 错题本.md（记录表 ${entries} 条）`)
} else {
  console.log('  · 没有 错题本.md')
}
if (has(checkin)) {
  const rows = fs.readFileSync(checkin, 'utf8').trim().split(/\r?\n/).length - 1
  console.log(`  ✓ 打卡记录.csv（${Math.max(rows, 0)} 条）→ 可跑 python 打卡.py heatmap`)
} else {
  console.log('  · 没有 打卡记录.csv → 今天完成后跑 python 打卡.py done')
}
if (has(path.join(TOOLS, '错题复习.json'))) {
  console.log('  ✓ 错题复习.json（错题勾选状态）')
}

// ── 今日节奏：打卡 / 到期复习 / 到期错题 ──────────────────────────────────
console.log('')
console.log('今日节奏：')
if (has(checkin) || has(path.join(TOOLS, '打卡配置.json'))) {
  const out = runPy('打卡.py', ['streak']).split(/\r?\n/)
  console.log(`  打卡：${out[0] || '（读不到）'}`)
  if (out[1]) console.log(`        ${out[1]}`)
} else {
  console.log('  · 还没打过卡 → python 05-工具\\打卡.py done --min 45')
}
const dueOut = runPy('复习调度.py', ['due', '--limit', '3'])
if (dueOut) {
  const lines = dueOut.split(/\r?\n/).filter(Boolean)
  console.log(`  复习：${lines[0]}`)
  lines.slice(1, 4).forEach((l) => console.log(`        ${l.trim()}`))
} else {
  console.log('  · 复习台账读不到（需要 python）')
}
if (has(wrong)) {
  const q = runPy('错题重做.py', ['due'])
  console.log(`  错题：${firstLine(q) || '（读不到）'}`)
}

// ── 启用计划：只有 active 且覆盖本周才自动排 ─────────────────────────────
console.log('')
console.log('启用计划（独立开关）：')
let planStatus = null
const planCfg = path.join(TOOLS, '规划配置.json')
if (has(planCfg)) {
  try {
    const out = runPy('规划.py', ['list', '--json'])
    planStatus = out ? JSON.parse(out) : null
  } catch { planStatus = null }
  if (!planStatus || !Array.isArray(planStatus.plans)) {
    console.log('  ! 规划配置.json 读取失败 → python 05-工具\\规划.py list')
  } else if (!planStatus.has_active) {
    console.log('  · 当前没有进行中的计划 → 自动规划关闭，不生成三件事，也不覆盖周计划')
    for (const p of planStatus.plans) {
      console.log(`    ${p.name}：${p.state_label || p.state}（${p.start || '未设开始'} ~ ${p.end || '未设结束'}）`)
    }
  } else {
    console.log(`  本周容量 ${planStatus.settings?.weekly_capacity_hours ?? '?'} h；进行中 ${planStatus.scheduled_count} 个：`)
    for (const p of planStatus.plans.filter((x) => x.scheduled)) {
      console.log(`    ${p.name}：本周 ${p.allocated_hours ?? 0} h / 申请 ${p.weekly_hours ?? 0} h（${p.start || '未设开始'} ~ ${p.end || '未设结束'}）`)
    }
    const off = planStatus.plans.filter((x) => !x.scheduled)
    if (off.length) console.log('  未参与：' + off.map((p) => `${p.name}（${p.state_label || p.state}）`).join('、'))
  }
} else {
  console.log('  · 没有 规划配置.json → 自动规划不会运行；先跑 python 05-工具\\规划.py init')
}

// ── 科目分流：长期 / 冲刺 ────────────────────────────────────────────────
console.log('')
console.log('科目分流（长期 / 冲刺；只读，计划关闭时不会自动排）：')
const subjectCfg = path.join(TOOLS, '科目配置.json')
if (has(subjectCfg)) {
  let sc = null
  try { sc = JSON.parse(fs.readFileSync(subjectCfg, 'utf8')) } catch { sc = null }
  if (!sc) {
    console.log('  ! 科目配置.json 解析失败 → 跑 python 05-工具\\科目.py init --force 重建')
  } else {
    const longs = sc.long || []
    if (longs.length) {
      console.log(`  长期 ${longs.length} 门：` + longs.map((s) => `${s.name}（${s.hours_per_week || 0}h/周${s.paused ? '，已暂停' : ''}）`).join('、'))
    }
    for (const s of sc.sprint || []) {
      const daysLeft = diffDays(iso, s.to) + 1
      const total = Number(s.total_units) || 0
      const done = Number(s.done_units) || 0
      const remain = Math.max(0, total - done)
      if (s.paused) {
        console.log(`  ${s.name}：已暂停 → 不计配额，复习照常（恢复用 python 05-工具\\科目.py resume "${s.name}"）`)
        continue
      }
      if (daysLeft <= 0) {
        console.log(`  ${s.name}：已结束（剩 ${remain} 个${s.unit || ''}未完成）→ 回长期机制`)
        continue
      }
      if (iso < s.from) {
        console.log(`  ${s.name}：未开始（${diffDays(iso, s.from)} 天后）`)
        continue
      }
      const quota = remain ? Math.ceil(remain / Math.max(1, daysLeft)) : 0
      console.log(`  ${s.name}：剩 ${daysLeft} 天｜${done}/${total} ${s.unit || ''}｜今日配额 ${quota}`)
    }
  }
} else {
  console.log('  · 没有 科目配置.json → python 05-工具\\科目.py init')
}

// ── 下一步该跑什么 ────────────────────────────────────────────────────────
console.log('')
if (!planStatus || !planStatus.has_active) {
  console.log('自动规划暂停：先到右侧栏「控制学习 → 学习计划」开启一个计划；开启前不排三件事。')
  console.log('  （仍可手动跑 复习调度.py due 清理已存在的到期项，不会自动生成计划）')
} else {
  console.log('建议先执行（有数据才跑）：')
  console.log('  0. python 05-工具\\科目.py list          # 今天走长期还是冲刺，以它为准')
  console.log('  1. python 05-工具\\复习调度.py due      # 先清到期复习（四档评分）')
  console.log('  2. python 05-工具\\错题重做.py due       # 再重做到期错题')
  if (has(archive)) console.log('  3. python 05-工具\\诊断.py              # 薄弱章节前 3')
  console.log('  （到期复习 + 到期错题 + 薄弱章节 = 今日三件事的输入，不要凭印象排）')
}
