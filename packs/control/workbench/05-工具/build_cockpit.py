"""生成「学习驾驶舱」单页工具与题库 Markdown。

数据源：题库.tsv（一行一题，ch|题干|A|B|C|D|答案|解析）
输出：05-工具\学习驾驶舱.html、05-工具\题库.md
用法：python build_cockpit.py
"""
from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "05-工具"

CH_NAMES = {
    "1": "第1章 建模与框图", "2": "第2章 一阶二阶时域", "3": "第3章 稳定性与劳斯",
    "4": "第4章 稳态误差", "5": "第5章 根轨迹", "6": "第6章 频域与裕度",
    "7": "第7章 校正设计", "8": "第8章 离散系统", "9": "第9章 状态空间",
    "10": "第10章 非线性", "11": "测控基础",
}

CHAPTERS = [
    {"id": "ch1", "name": "1 建模与框图"},
    {"id": "ch2", "name": "2 一阶二阶时域"},
    {"id": "ch3", "name": "3 稳定性与劳斯"},
    {"id": "ch4", "name": "4 稳态误差"},
    {"id": "ch5", "name": "5 根轨迹"},
    {"id": "ch6", "name": "6 频域与裕度"},
    {"id": "ch7", "name": "7 校正设计"},
    {"id": "ch8", "name": "8 离散系统"},
    {"id": "ch9", "name": "9 状态空间"},
    {"id": "ch10", "name": "10 非线性（选学）"},
]

TOPICS = [
    {"id": "t01", "name": "传递函数与框图化简", "tag": "自控"},
    {"id": "t02", "name": "梅森增益公式", "tag": "自控"},
    {"id": "t03", "name": "一阶系统时间常数", "tag": "自控"},
    {"id": "t04", "name": "二阶指标 σ/tp/ts", "tag": "自控"},
    {"id": "t05", "name": "劳斯判据", "tag": "自控"},
    {"id": "t06", "name": "稳态误差与型别", "tag": "自控"},
    {"id": "t07", "name": "根轨迹绘制规则", "tag": "自控"},
    {"id": "t08", "name": "分离点与临界 K", "tag": "自控"},
    {"id": "t09", "name": "Bode 图与相位裕度", "tag": "自控"},
    {"id": "t10", "name": "Nyquist 判据", "tag": "自控"},
    {"id": "t11", "name": "超前/滞后校正", "tag": "自控"},
    {"id": "t12", "name": "PID 三项作用", "tag": "自控"},
    {"id": "t13", "name": "z 变换与脉冲传递函数", "tag": "自控"},
    {"id": "t14", "name": "离散系统稳定性", "tag": "自控"},
    {"id": "t15", "name": "能控性与能观性", "tag": "自控"},
    {"id": "t16", "name": "极点配置与观测器", "tag": "自控"},
    {"id": "t17", "name": "描述函数与相平面", "tag": "自控"},
    {"id": "t18", "name": "误差分类与不确定度", "tag": "测控"},
    {"id": "t19", "name": "传感器选型", "tag": "测控"},
    {"id": "t20", "name": "信号调理与滤波", "tag": "测控"},
    {"id": "t21", "name": "采样定理与 ADC", "tag": "测控"},
    {"id": "t22", "name": "实验数据与最小二乘", "tag": "测控"},
    {"id": "t23", "name": "英语长难句", "tag": "公共课"},
    {"id": "t24", "name": "数学一：极限与微分方程", "tag": "公共课"},
    {"id": "t25", "name": "数学一：线代特征值", "tag": "公共课"},
]

MAPS = [
    {"t": "总览", "src": "../01-自动控制原理/思维导图/00-总览.png"},
    {"t": "第1章 建模", "src": "../01-自动控制原理/思维导图/01-建模与框图.png"},
    {"t": "第2章 时域", "src": "../01-自动控制原理/思维导图/02-一阶二阶时域.png"},
    {"t": "第3章 稳定性", "src": "../01-自动控制原理/思维导图/03-稳定性与劳斯.png"},
    {"t": "第4章 误差", "src": "../01-自动控制原理/思维导图/04-稳态误差.png"},
    {"t": "第5章 根轨迹", "src": "../01-自动控制原理/思维导图/05-根轨迹.png"},
    {"t": "第6章 频域", "src": "../01-自动控制原理/思维导图/06-频率响应.png"},
    {"t": "第7章 校正", "src": "../01-自动控制原理/思维导图/07-校正设计.png"},
    {"t": "第8章 离散", "src": "../01-自动控制原理/思维导图/08-离散系统.png"},
    {"t": "第9章 状态空间", "src": "../01-自动控制原理/思维导图/09-状态空间.png"},
    {"t": "第10章 非线性", "src": "../01-自动控制原理/思维导图/10-非线性.png"},
    {"t": "测控基础", "src": "../03-测控基础/思维导图.png"},
    {"t": "测控·误差", "src": "../03-测控基础/思维导图-误差与不确定度.png"},
    {"t": "测控·传感器", "src": "../03-测控基础/思维导图-传感器.png"},
    {"t": "测控·信号采集", "src": "../03-测控基础/思维导图-信号与采集.png"},
    {"t": "考研全流程", "src": "../00-规划/全流程思维导图.png"},
]

PHASES = [
    {"t": "2026.11–2027.1 大二上", "n": "P0 地基", "d": "数学课学扎实 · 自控前 4 章 · Python 上手",
     "o": "6 个仿真脚本跑通；二阶指标与劳斯判据能独立复述"},
    {"t": "2027.2–2027.6 大二下", "n": "P1 铺开", "d": "数学一第一轮 · 自控 5–8 章 · 英语词汇",
     "o": "根轨迹/频域能独立做题；词汇 3000；院校长名单 10 所"},
    {"t": "2027.7–2027.8 暑假", "n": "P2 加速", "d": "数学强化启动 · 自控一轮收尾 · 真题摸底",
     "o": "自控 10 章走完；目标校真题各 1 遍；长名单缩到 6 所"},
    {"t": "2027.9–2028.1 大三上", "n": "P3 定型", "d": "专业课二轮 · 数学强化完 · 英语真题",
     "o": "错题本 ≥60 条；数学套卷 6 套；短名单 3 所"},
    {"t": "2028.2–2028.6 大三下", "n": "P4 收敛", "d": "定校 · 专业课三轮 · 政治启动",
     "o": "真题 10 年成套；数学 10 套；政治选择题 65%"},
    {"t": "2028.7–2028.8 暑假", "n": "P5 冲刺", "d": "全真模考 · 错题复发率治理 · 默写框架",
     "o": "模考 6 套；错题复发率 <20%；10 章框架能默写"},
    {"t": "2028.9–2028.12 大四上", "n": "P6 决战", "d": "报名 · 冲刺 · 初试",
     "o": "4 套模考；错题过 3 遍；12 月下旬初试"},
    {"t": "2028.12–2029.5 复试", "n": "P7 复试", "d": "复试专业课 · 英语口语 · 项目经历",
     "o": "可讲 1 个项目；英语问答 10 题；调剂预案 10 所"},
]


ESSENCE = [
    {"id": "ch1", "name": "1 建模与框图", "core": "把物理系统变成 G(s)；前提是线性定常、零初始条件。",
     "formulas": ["G(s) = C(s)/R(s)（零初值）", "负反馈 Φ = G/(1+GH)", "梅森 P = ΣPkΔk/Δ"],
     "traps": ["初值不为零时不能直接相除", "分子分母对消会丢掉不可观/不可控的内部状态"],
     "ask": "给一个交叉反馈框图，你能两步化成单环吗？"},
    {"id": "ch2", "name": "2 一阶二阶时域", "core": "二阶动态形状只由 ζ、ωn 决定：ζ 管振荡，ωn 管快慢。",
     "formulas": ["σ% = exp(−ζπ/√(1−ζ²))×100%", "tp = π/(ωn√(1−ζ²))", "ts(5%) ≈ 3.5/(ζωn)"],
     "traps": ["ζ≥1 时 tp 公式失效（无峰值）", "ts 要说明是 5% 还是 2% 误差带"],
     "ask": "ζ 从 0.7 降到 0.3，超调与调节时间各怎么变？"},
    {"id": "ch3", "name": "3 稳定性与劳斯", "core": "稳定只看闭环极点实部；劳斯表把它变成数符号。",
     "formulas": ["必要条件：系数同号且不缺项", "首列变号次数 = 右半平面根数", "临界稳定：极点落在虚轴"],
     "traps": ["首列出现零用 ε 法，不能直接判稳", "整行为零用辅助方程求导，不是结束"],
     "ask": "s³+4s²+5s+K=0，K 在什么范围稳定？"},
    {"id": "ch4", "name": "4 稳态误差", "core": "稳态误差由型别和输入类型决定，增益只改大小、不改有无。",
     "formulas": ["0 型阶跃：1/(1+Kp)", "I 型斜坡：1/Kv", "II 型加速度：1/Ka"],
     "traps": ["扰动误差与给定误差不是一回事", "非单位反馈要先换算到输入端"],
     "ask": "为什么增大 K 能减小误差却恶化稳定？"},
    {"id": "ch5", "name": "5 根轨迹", "core": "K 变化时闭环极点的连续轨迹，本质是相角条件。",
     "formulas": ["相角条件 Σ∠(s−z) − Σ∠(s−p) = 180°", "分离点 Σ1/(d−p) = Σ1/(d−z)", "渐近线角 (2k+1)π/(n−m)"],
     "traps": ["分离点要检验是否落在实轴段上", "复数极点必须算出射角，容易漏"],
     "ask": "加一个开环零点，根轨迹整体往哪弯？"},
    {"id": "ch6", "name": "6 频域与裕度", "core": "频域看正弦稳态；裕度衡量离失稳还有多远。",
     "formulas": ["γ = 180° + φ(ωc)", "Kg = −20lg|G(jωg)|", "Nyquist：Z = P − 2N"],
     "traps": ["ωc 是幅值为 1 处，不是相位 −180° 处", "裕度必须在开环传递函数上读"],
     "ask": "PM 从 60° 降到 30°，超调大概怎么变？"},
    {"id": "ch7", "name": "7 校正设计", "core": "校正就是改频率形状：超前提相位，滞后提低频增益。",
     "formulas": ["α = (1+sinφm)/(1−sinφm)", "ωm = 1/(T√α)", "PID = Kp + Ki/s + Kd s"],
     "traps": ["超前放大高频噪声", "滞后牺牲带宽，响应变慢"],
     "ask": "要快又要无差，为什么单 P 或单 I 都不够？"},
    {"id": "ch8", "name": "8 离散系统", "core": "采样把系统搬进 z 域，稳定判据从虚轴变成单位圆。",
     "formulas": ["ZOH：G0(s) = (1−e^(−Ts))/s", "稳定：|z| < 1", "双线性 z = (1+w)/(1−w)"],
     "traps": ["采样定理只管不混叠，稳定性另算", "T 越大 ZOH 延迟越大，裕度越低"],
     "ask": "为什么 ZOH 等效半个采样周期的延迟？"},
    {"id": "ch9", "name": "9 状态空间", "core": "状态空间拆成“状态怎么演化”和“输出怎么取”；能控能观决定能否设计。",
     "formulas": ["Qc = [B, AB, …, A^(n−1)B]", "Qo = [C; CA; …; CA^(n−1)]", "K = [0…1]Qc⁻¹φ(A)"],
     "traps": ["能控不等于能观", "极点配置要求能控；观测器要求能观"],
     "ask": "状态反馈为什么通常要配观测器？"},
    {"id": "ch10", "name": "10 非线性（选学）", "core": "非线性行为依赖幅值和频率，线性化只在工作点附近有效。",
     "formulas": ["描述函数 N(A)：基波幅值比", "相平面奇点：焦点/节点/鞍点", "极限环：孤立闭合轨迹"],
     "traps": ["描述函数只判周期解，不判全局稳定", "饱和在大幅值才显现，小信号线性化看不出"],
     "ask": "饱和环节在什么条件下会诱发振荡？"},
]

LADDERS = [
    {"ch": "1", "name": "第1章", "qs": ["传递函数为什么必须在零初始条件下定义？", "梅森公式里“不接触回路”为什么要相乘？", "如果系统有非零初值，传递函数还能直接用吗？", "框图化简和梅森公式，什么场景用哪个更快？"]},
    {"ch": "2", "name": "第2章", "qs": ["ζ 和 ωn 各自控制响应的什么特征？", "超调公式是怎么从二阶极点位置推出来的？", "ζ=1 时还有峰值时间吗？为什么？", "给你一条曲线，你怎么反推 ζ 和 ωn？"]},
    {"ch": "3", "name": "第3章", "qs": ["为什么“系数全正”只是必要条件？", "劳斯表首列出现零时，为什么用 ε 代替？", "整行为零代表什么？辅助方程怎么用？", "虚轴上的根对应系统什么状态？"]},
    {"ch": "4", "name": "第4章", "qs": ["稳态误差的“型别”到底指什么？", "为什么 I 型系统对阶跃无差、对斜坡有差？", "扰动误差和给定误差的传递路径有什么不同？", "增大 K 为什么同时改善精度、恶化稳定？"]},
    {"ch": "5", "name": "第5章", "qs": ["根轨迹的相角条件和幅值条件分别管什么？", "分离点为什么必须满足 dK/ds=0？", "渐近线的条数和夹角由什么决定？", "增加开环零点，根轨迹会往哪边弯？"]},
    {"ch": "6", "name": "第6章", "qs": ["幅频和相频分别对应时域的什么信息？", "ωc 和 ωg 有什么区别？", "Nyquist 判据里 N 的正负号怎么定？", "PM 和超调量之间是什么关系？"]},
    {"ch": "7", "name": "第7章", "qs": ["超前校正的相位最大点为什么在 ωm？", "滞后校正为什么能提高低频增益却不稳？", "PID 三项分别作用在曲线的哪一段？", "校正后必须校验哪两个指标？"]},
    {"ch": "8", "name": "第8章", "qs": ["采样定理保证的是什么，不保证什么？", "ZOH 的传递函数怎么推出来？", "z 平面单位圆和 s 左半平面怎么对应？", "T 增大，相位裕度为什么下降？"]},
    {"ch": "9", "name": "第9章", "qs": ["状态方程和传递函数各自丢掉了什么信息？", "能控性和能观性的物理含义是什么？", "极点配置为什么要求能控？", "观测器误差为什么由 A−LC 决定？"]},
    {"ch": "10", "name": "第10章", "qs": ["描述函数法忽略了什么，凭什么能忽略？", "相平面里的奇点类型对应什么极点？", "极限环和自激振荡是什么关系？", "饱和为什么在小信号下看不出来？"]},
]

ASSETS = {
    "ch1": {"script": "", "hint": "手推 RC 网络与一个交叉反馈框图"},
    "ch2": {"script": "01_step_response.py", "hint": ""},
    "ch3": {"script": "", "hint": "用 04_root_locus.py 的临界 K 对照劳斯判据"},
    "ch4": {"script": "02_pid_tuning.py", "hint": ""},
    "ch5": {"script": "04_root_locus.py", "hint": ""},
    "ch6": {"script": "03_bode_margins.py", "hint": ""},
    "ch7": {"script": "02_pid_tuning.py", "hint": ""},
    "ch8": {"script": "06_discretization.py", "hint": ""},
    "ch9": {"script": "05_state_space.py", "hint": ""},
    "ch10": {"script": "", "hint": "自己搭饱和 + PD，观察极限环"},
}

FOLLOWUPS = [
    "这个结论的前提条件是什么？少一条会怎样？",
    "能给一个反例或极端情况吗？",
    "它和你刚学的哪一章最容易混？区别在哪？",
    "把参数改成 X（比如 ζ、K、T），结论还成立吗？",
    "用一道具体题，把你的步骤走一遍。",
    "如果只能记一句话，你记哪句？为什么？",
]


def essence_markdown():
    out = ["# 自动控制原理 · 章节精华\n",
           "> 用法：每章学完后先看这一页，合上书复述“一句话 + 三条公式 + 两个坑”。"
           "复述不出就回到教材对应小节，不要往后翻。\n"]
    for e in ESSENCE:
        out.append(f"\n## {e['name']}\n")
        out.append(f"**一句话本质**：{e['core']}\n")
        out.append("**必须记住**\n")
        out += [f"- {x}" for x in e["formulas"]]
        out.append("\n**高频易错**\n")
        out += [f"- {x}" for x in e["traps"]]
        out.append(f"\n**自问**：{e['ask']}\n")
        out.append("---")
    return "\n".join(out)


def load_quiz():
    rows = []
    rng = random.Random(20261118)   # 固定种子：每次重建顺序一致，答案位置打散
    text = (TOOL / "题库.tsv").read_text(encoding="utf-8")
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("|", 7)
        if len(parts) != 8:
            raise ValueError(f"题库行格式错误：{line[:40]}")
        ch, q, a, b, c, d, ans, exp = parts
        opts = [a, b, c, d]
        right = "ABCD".index(ans.strip().upper())
        rng.shuffle(opts)
        new_ans = "ABCD"[opts.index([a, b, c, d][right])]
        rows.append({
            "ch": ch, "chName": CH_NAMES.get(ch, f"第{ch}章"),
            "q": q, "opts": opts, "ans": new_ans,
            "exp": exp,
        })
    return rows


def quiz_markdown(rows):
    out = ["# 自测题库（共 %d 题）\n" % len(rows),
           "> 用法：合上书先做，再对答案。答错的题记进 `01-自动控制原理\\错题本.md`，"
           "错因写 C/M/J/A/R/T 之一。也可以在 DSH 里说\"考我第 5 章\"，让它按本章题目抽问。\n"]
    for ch in [str(i) for i in range(1, 12)]:
        items = [r for r in rows if r["ch"] == ch]
        if not items:
            continue
        out.append(f"\n## {CH_NAMES[ch]}（{len(items)} 题）\n")
        for i, r in enumerate(items, 1):
            out.append(f"**{i}.** {r['q']}\n")
            for j, o in enumerate(r["opts"]):
                out.append(f"- {'ABCD'[j]}. {o}")
            out.append(f"\n<details><summary>答案与解析</summary>\n\n**{r['ans']}**。{r['exp']}\n\n</details>\n")
    return "\n".join(out)


HTML = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>控制学习驾驶舱</title>
<style>
*{box-sizing:border-box}
:root{--ink:#1B2733;--muted:#6B7785;--line:#E3E8EF;--bg:#F5F7FA;--card:#fff;
--blue:#2E6DA4;--blue-d:#22384F;--orange:#B5651D;--green:#5B8C5A;--red:#B0504A}
body{margin:0;font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;background:var(--bg);color:var(--ink);font-size:14px}
header{background:linear-gradient(120deg,#22384F,#2E5A7D);color:#fff;padding:18px 22px 14px}
header h1{margin:0;font-size:21px;letter-spacing:.5px}
header p{margin:6px 0 0;font-size:12.5px;color:#CFE0EE}
.wrap{max-width:1240px;margin:0 auto;padding:0 16px}
nav{position:sticky;top:0;z-index:9;background:#fff;border-bottom:1px solid var(--line)}
nav .wrap{display:flex;gap:4px;overflow:auto;padding:0}
.tab-btn{border:0;background:none;padding:12px 16px;font-size:14px;color:var(--muted);cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap;font-family:inherit}
.tab-btn.on{color:var(--blue);border-bottom-color:var(--blue);font-weight:700}
main{padding:18px 0 50px}
section{display:none}
section.on{display:block}
.grid{display:grid;gap:14px}
.grid4{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
.grid2{grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px}
.card h3{margin:0 0 10px;font-size:15px}
.stat{font-size:28px;font-weight:700;color:var(--blue-d);line-height:1.2}
.stat small{display:block;font-size:12px;color:var(--muted);font-weight:400;margin-top:4px}
.ch-row{display:grid;grid-template-columns:150px 1fr 76px;gap:10px;align-items:center;padding:7px 0;border-bottom:1px dashed #EEF1F5}
.ch-row:last-child{border:0}
.ch-name{font-size:13px;color:#39485A}
.ch-bar{height:8px;background:#EDF1F6;border-radius:6px;overflow:hidden}
.ch-bar i{display:block;height:100%;background:linear-gradient(90deg,#4C84B5,#2E6DA4);border-radius:6px;transition:width .25s}
.st-btn{border:1px solid var(--line);background:#fff;border-radius:16px;padding:4px 0;font-size:12px;cursor:pointer;font-family:inherit}
.st-btn.s0{color:#9AA6B4}
.st-btn.s1{color:var(--orange);border-color:#E7C9A8;background:#FDF7EF}
.st-btn.s2{color:var(--green);border-color:#C6D9C4;background:#F4F9F3}
.btn{border:1px solid var(--blue);background:var(--blue);color:#fff;border-radius:8px;padding:8px 14px;font-size:13px;cursor:pointer;font-family:inherit}
.btn.ghost{background:#fff;color:var(--blue)}
.btn.warn{background:#fff;color:var(--red);border-color:#E2BDB9}
.btn:disabled{opacity:.45;cursor:default}
select{font-family:inherit;font-size:13px;padding:8px;border:1px solid var(--line);border-radius:8px;background:#fff;max-width:100%}
.timer{font-size:38px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--blue-d);margin:6px 0}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.chip{border:1px solid var(--line);background:#fff;border-radius:16px;padding:6px 12px;font-size:12.5px;cursor:pointer;color:#39485A;font-family:inherit}
.chip.on{background:var(--blue);color:#fff;border-color:var(--blue)}
.map-box{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px;overflow:auto;max-height:74vh}
.map-box img{display:block;width:100%;height:auto;margin:0 auto;transition:width .15s}
.map-bar{display:flex;gap:8px;align-items:center;margin:10px 0}
.map-title{font-size:13px;color:var(--muted);margin-left:auto}
.rev-item{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff;margin-bottom:8px}
.rev-item.overdue{border-left:4px solid var(--red)}
.rev-main{flex:1;min-width:0}
.rev-name{font-weight:700;font-size:13.5px}
.rev-meta{font-size:12px;color:var(--muted);margin-top:3px}
.pill{font-size:11.5px;border-radius:10px;padding:2px 8px;background:#EDF3F8;color:var(--blue);margin-right:6px}
.pill.late{background:#FBEDEC;color:var(--red)}
.pill.ok{background:#F1F7F0;color:var(--green)}
h4.sec{margin:18px 0 8px;font-size:14px;color:#39485A}
.q-card{border:1px solid var(--line);border-radius:10px;background:#fff;padding:14px;margin-bottom:10px}
.q-title{font-weight:700;margin-bottom:8px;line-height:1.5}
.tag{font-size:11px;font-weight:400;color:var(--muted);background:#F2F5F8;border-radius:8px;padding:1px 7px;margin-left:6px}
.opt{display:block;padding:6px 8px;border-radius:6px;cursor:pointer;line-height:1.5}
.opt:hover{background:#F6F9FC}
.opt input{margin-right:6px}
.q-exp{margin-top:8px;padding:8px 10px;background:#F7FAFD;border-left:3px solid var(--blue);font-size:12.5px;line-height:1.6;border-radius:4px}
.q-card.right{border-color:#C6D9C4;background:#FBFDFA}
.q-card.wrong{border-color:#E2BDB9;background:#FDFAFA}
.result{font-size:15px;font-weight:700;margin:10px 0;color:var(--blue-d)}
.timeline{border-left:3px solid #D8E2EC;margin-left:8px;padding-left:18px}
.tl-item{position:relative;margin-bottom:18px}
.tl-item::before{content:"";position:absolute;left:-25px;top:4px;width:11px;height:11px;border-radius:50%;background:var(--blue);border:3px solid #fff;box-shadow:0 0 0 1px #D8E2EC}
.tl-when{font-size:12px;color:var(--muted)}
.tl-name{font-weight:700;font-size:14px;margin:2px 0}
.tl-do{font-size:13px;line-height:1.6}
.tl-out{font-size:12.5px;color:var(--muted);margin-top:4px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:top}
th{color:var(--muted);font-weight:400;background:#FAFBFC}
.toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#22384F;color:#fff;padding:9px 16px;border-radius:8px;font-size:13px;opacity:0;pointer-events:none;transition:opacity .2s;z-index:99}
.toast.on{opacity:1}
.note{font-size:12.5px;color:var(--muted);line-height:1.7}
.empty{color:#9AA6B4;font-size:13px;padding:10px 0}
.ask-q{background:#F8FAFC;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:8px;line-height:1.6}
.ask-q b{color:var(--blue)}
.ess-core{background:#F2F7FC;border-left:4px solid var(--blue);padding:12px;border-radius:6px;font-size:14px;line-height:1.7}
.ess h4{margin:14px 0 6px;font-size:13px;color:var(--blue)}
.ess ul{margin:4px 0 0;padding-left:18px;line-height:1.8}
.ess .trap{color:#8B4A44}
.weak-row{display:grid;grid-template-columns:130px 1fr 56px;gap:10px;align-items:center;padding:9px 0;border-bottom:1px dashed #EEF1F5}
.weak-row .wbar{height:8px;background:#EDF1F6;border-radius:6px;overflow:hidden}
.weak-row .wbar i{display:block;height:100%;background:linear-gradient(90deg,#D08A72,#B0504A)}
.weak-row .score{font-size:12px;color:var(--muted);text-align:right}
.plan-row{display:grid;grid-template-columns:76px 108px 1fr 26px;gap:10px;align-items:center;padding:9px 0;border-bottom:1px dashed #EEF1F5}
.plan-row input{width:16px;height:16px}
.plan-row.done .task{text-decoration:line-through;color:#9AA6B4}
@media(max-width:640px){.ch-row{grid-template-columns:110px 1fr 64px}.stat{font-size:23px}}
</style>
</head>
<body>
<header><div class="wrap">
  <h1>控制学习驾驶舱</h1>
  <p id="subline">测控 → 控制方向 · 大二到考研 · 数据存在本机浏览器，不上传</p>
</div></header>
<nav><div class="wrap">
  <button class="tab-btn on" data-tab="overview">总览</button>
  <button class="tab-btn" data-tab="essence">章节精华</button>
  <button class="tab-btn" data-tab="map">思维导图</button>
  <button class="tab-btn" data-tab="review">间隔复习</button>
  <button class="tab-btn" data-tab="quiz">自测</button>
  <button class="tab-btn" data-tab="diag">掌握诊断</button>
  <button class="tab-btn" data-tab="ask">提问</button>
  <button class="tab-btn" data-tab="plan">总规划</button>
</div></nav>

<main class="wrap">
<section id="tab-overview" class="on">
  <div class="grid grid4">
    <div class="card"><div class="stat" id="pOverall">0%<small>十章掌握度（能讲=满分）</small></div></div>
    <div class="card"><div class="stat" id="pDue">0<small>今日到期复习</small></div></div>
    <div class="card"><div class="stat" id="pStreak">0 天<small>连续打卡</small></div></div>
    <div class="card"><div class="stat" id="pPomo">0<small>今日番茄（25 min）</small></div></div>
  </div>

  <div class="grid grid2" style="margin-top:14px">
    <div class="card">
      <h3>章节掌握度 <span class="note">（点按钮切换：未学 → 学过 → 能讲）</span></h3>
      <div id="chapterList"></div>
    </div>
    <div class="card">
      <h3>25 分钟专注</h3>
      <div class="timer" id="pomoTime">25:00</div>
      <button class="btn" id="pomoStart">开始</button>
      <button class="btn ghost" id="pomoReset">重置</button>
      <p class="note" style="margin-top:12px">做完一个番茄，回到章节列表更新一次状态。别用它统计"学了多久"，只用来挡住手机。</p>
      <h4 class="sec">今日待办（自动）</h4>
      <div id="todayBrief" class="note"></div>
    </div>
  </div>

  <div class="card" style="margin-top:14px">
    <div class="row" style="justify-content:space-between">
      <h3 style="margin:0">今日一题</h3><span class="note" id="dqMeta"></span>
    </div>
    <div id="dqQ" style="font-weight:700;font-size:17px;line-height:1.55;margin:8px 0"></div>
    <div id="dqOpts" class="note" style="line-height:1.7"></div>
    <div class="row" style="margin-top:10px;justify-content:space-between">
      <button class="btn ghost" id="dqShow">显示答案与解析</button>
      <span class="note" id="dqAns" style="display:none;flex:1;margin-left:14px"></span>
    </div>
  </div>

  <div class="card" style="margin-top:14px">
    <div class="row" style="justify-content:space-between">
      <h3 style="margin:0">学习档案</h3>
      <span class="note">导出 JSON 给 DSH 诊断，或换电脑迁移；文件仍只在本机</span>
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn" id="exportBtn">导出学习档案</button>
      <button class="btn ghost" id="importBtn">导入学习档案</button>
      <input type="file" id="importFile" accept="application/json,.json" style="display:none">
      <span class="note" id="dataMeta"></span>
    </div>
    <p class="note" style="margin:8px 0 0">导出的文件存到 <code>05-工具\学习档案.json</code>，DSH 里的诊断就能读真实数据，不再靠你口述。</p>
  </div>
</section>

<section id="tab-essence">
  <div class="chips" id="essChips"></div>
  <div class="card" id="essCard"></div>
  <p class="note" style="margin-top:10px">完整版（含全部公式与易错点）在 <code>01-自动控制原理\章节精华.md</code>。看完这一页，合上书复述“一句话 + 三条公式 + 两个坑”。</p>
</section>

<section id="tab-map">
  <div class="chips" id="mapChips"></div>
  <div class="map-bar">
    <button class="btn ghost" id="zoomOut">缩小</button>
    <button class="btn ghost" id="zoomIn">放大</button>
    <button class="btn ghost" id="zoomFit">适应宽度</button>
    <a class="btn ghost" id="mapOpen" href="#" target="_blank" rel="noopener">打开原图</a>
    <span class="map-title" id="mapTitle"></span>
  </div>
  <div class="map-box"><img id="mapImg" alt="思维导图"></div>
  <p class="note" style="margin-top:10px">图形来自 <code>01-自动控制原理\思维导图\</code>；同名 `.md` 是 Mermaid 源，可在 VS Code / Obsidian 里改，改完运行 <code>05-工具\build_mindmaps.py</code> 重出图。</p>
</section>

<section id="tab-review">
  <div class="card">
    <h3>记录今天学会的知识点</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <select id="topicSelect" style="min-width:240px"></select>
      <button class="btn" id="addTopic">今天学了</button>
      <span class="note">按 1 / 3 / 7 / 14 / 30 / 60 天自动排复习，每次只做主动回忆。</span>
    </div>
  </div>

  <h4 class="sec">今日到期 <span id="dueCount" class="pill">0</span></h4>
  <div id="dueList"></div>
  <h4 class="sec">未来 7 天</h4>
  <div id="futureList"></div>
  <h4 class="sec">全部复习项</h4>
  <div id="allList"></div>
  <p class="note" style="margin-top:14px">完成一轮＝合书默写/口述/做题通过。做不出就点"重来"，回到上一轮间隔重排，并把错因记进错题本。</p>
</section>

<section id="tab-quiz">
  <div class="card">
    <h3>随机自测（8 题）</h3>
    <button class="btn" id="startQuiz">开始</button>
    <button class="btn ghost" id="submitQuiz" disabled>交卷</button>
    <span class="note" id="quizHint">题库共 __TOTAL__ 题，覆盖 10 章 + 测控基础。</span>
    <div class="result" id="quizResult"></div>
  </div>
  <div id="quizList"></div>
  <h4 class="sec">错题本（本机保存）</h4>
  <div id="wrongList"></div>
  <div style="margin-top:10px"><button class="btn warn" id="clearWrong">清空错题本</button></div>
</section>

<section id="tab-diag">
  <div class="grid grid4">
    <div class="card"><div class="stat" id="dWeak">—<small>最该补的章节</small></div></div>
    <div class="card"><div class="stat" id="dWrong">0<small>错题总数</small></div></div>
    <div class="card"><div class="stat" id="dOver">0<small>逾期复习项</small></div></div>
    <div class="card"><div class="stat" id="dPlan">0/0<small>补强计划完成</small></div></div>
  </div>
  <div class="card" style="margin-top:14px">
    <h3>薄弱排序 <span class="note">（分数 = 未掌握程度 ×12 + 本章错题 ×3）</span></h3>
    <div id="weakList"></div>
    <p class="note" style="margin-top:8px">只看前 3 名。一次补十章等于没补；补完一章回自测页抽 5 题验证。</p>
  </div>
  <div class="card" style="margin-top:14px">
    <h3>7 天补强计划 <button class="btn ghost" id="regenPlan" style="float:right">按当前诊断重生成</button></h3>
    <div id="planTable"></div>
  </div>
</section>

<section id="tab-ask">
  <div class="grid grid2">
    <div class="card">
      <h3>主动提问 <span class="note">（先自己想，再让 DSH 追问）</span></h3>
      <div class="chips" id="askChips" style="margin-top:8px"></div>
      <div id="askList"></div>
      <p class="note" style="margin-top:10px">用法：把问题逐条发给 DSH，先说自己的答案，再让它挑漏洞。四问过不了，说明这章只是“看过”。</p>
    </div>
    <div class="card">
      <h3>被动追问 <span class="note">（你问它答，它再反问）</span></h3>
      <ol class="note" style="padding-left:18px;line-height:1.9" id="followList"></ol>
      <p class="note" style="margin-top:8px">在 DSH 里问完一个概念后，任选一条回抛给它，检验自己是真懂还是听懂了。</p>
    </div>
  </div>
</section>

<section id="tab-plan">
  <div class="card">
    <h3>六阶段主线</h3>
    <div class="timeline" id="timeline"></div>
  </div>
  <div class="grid grid2" style="margin-top:14px">
    <div class="card">
      <h3>科学学习的五条硬规则</h3>
      <ol class="note" style="padding-left:18px;line-height:1.9">
        <li><b>先测后学</b>：每次开始先合书回忆 5 分钟，想不起来的才是真漏洞。</li>
        <li><b>间隔重复</b>：这里按 1/3/7/14/30/60 天拉长；命令行台账（复习调度.py）改为 Anki 四档评分自适应。两边选一个记，别双记。</li>
        <li><b>交错练习</b>：周末混章做 10 题，训练"识别题型"，考场失分多半在这。</li>
        <li><b>生成输出</b>：合书写 5 行 / 讲给空气，讲不出就是没会。</li>
        <li><b>周复盘</b>：只写事实与下周动作，完不成的计划当场砍。</li>
      </ol>
    </div>
    <div class="card">
      <h3>关键时间点</h3>
      <table>
        <tr><th>时间</th><th>动作</th></tr>
        <tr><td>2027.06</td><td>院校长名单 10 所</td></tr>
        <tr><td>2027.12</td><td>短名单 3 所（冲/稳/保）</td></tr>
        <tr><td>2028.03</td><td>定主校 + 1 所调剂备选</td></tr>
        <tr><td>2028.10</td><td>研招网报名与确认</td></tr>
        <tr><td>2028.12</td><td>初试</td></tr>
        <tr><td>2029.03–05</td><td>复试 / 调剂</td></tr>
      </table>
      <p class="note" style="margin-top:10px">完整版见 <code>00-规划\学习总规划.md</code>；择校见 <code>院校调研.md</code>。</p>
    </div>
  </div>
</section>
</main>
<div class="toast" id="toast"></div>

<script>
const CHAPTERS = __CHAPTERS__;
const TOPICS = __TOPICS__;
const MAPS = __MAPS__;
const PHASES = __PHASES__;
const QUIZ = __QUIZ__;
const ESSENCE = __ESSENCE__;
const LADDERS = __LADDERS__;
const ASSETS = __ASSETS__;
const FOLLOWUPS = __FOLLOWUPS__;
const INTERVALS = [1, 3, 7, 14, 30, 60];
const KEY = {prog: "wb_progress_v1", rev: "wb_reviews_v1", wrong: "wb_wrong_v1", pomo: "wb_pomo_v1", days: "wb_days_v1"};

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function save(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
function pad(n) { return String(n).padStart(2, "0"); }
function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function today() { return iso(new Date()); }
function addDays(s, n) { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return iso(d); }
function span(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000); }

let progress = load(KEY.prog, {});
let reviews = load(KEY.rev, {});
let wrongs = load(KEY.wrong, []);
let days = load(KEY.days, []);
let pomo = load(KEY.pomo, { date: "", count: 0 });

function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1800); }
function markActive() { const t = today(); if (!days.includes(t)) { days.push(t); save(KEY.days, days); } renderStats(); }

// ---------- 进度 ----------
function renderChapters() {
  const box = document.getElementById("chapterList");
  box.innerHTML = "";
  CHAPTERS.forEach(c => {
    const st = progress[c.id] || 0;
    const row = document.createElement("div");
    row.className = "ch-row";
    row.innerHTML = '<div class="ch-name">' + c.name + '</div>' +
      '<div class="ch-bar"><i style="width:' + (st * 50) + '%"></i></div>' +
      '<button class="st-btn s' + st + '">' + ["未学", "学过", "能讲"][st] + '</button>';
    row.querySelector("button").onclick = () => {
      progress[c.id] = ((progress[c.id] || 0) + 1) % 3;
      save(KEY.prog, progress);
      markActive();
      renderChapters(); renderStats(); renderBrief(); renderDiag();
    };
    box.appendChild(row);
  });
}

function renderStats() {
  const total = CHAPTERS.length * 2;
  const got = CHAPTERS.reduce((s, c) => s + (progress[c.id] || 0), 0);
  document.getElementById("pOverall").innerHTML = Math.round(got / total * 100) + '%<small>十章掌握度（能讲=满分）</small>';
  const due = dueItems().length;
  document.getElementById("pDue").innerHTML = due + '<small>今日到期复习</small>';
  let n = 0, d = days.includes(today()) ? today() : addDays(today(), -1);
  while (days.includes(d)) { n++; d = addDays(d, -1); }
  document.getElementById("pStreak").innerHTML = n + ' 天<small>连续打卡</small>';
  if (pomo.date !== today()) { pomo = { date: today(), count: 0 }; save(KEY.pomo, pomo); }
  document.getElementById("pPomo").innerHTML = pomo.count + '<small>今日番茄（25 min）</small>';
}

function renderBrief() {
  const due = dueItems();
  const weak = CHAPTERS.filter(c => (progress[c.id] || 0) < 2).map(c => c.name);
  document.getElementById("todayBrief").innerHTML =
    (due.length ? "① 复习：" + due.slice(0, 4).map(x => x.name).join("、") + (due.length > 4 ? " 等 " + due.length + " 项" : "") : "① 复习：今天没有到期项") +
    "<br>② 新学：" + (weak.length ? weak[0] : "十章都已能讲，转做套卷") +
    "<br>③ 输出：合书写 5 行结论，再更新章节状态";
}

// ---------- 复习 ----------
function dueItems() {
  const t = today();
  return Object.keys(reviews).map(id => {
    const r = reviews[id];
    const topic = TOPICS.find(x => x.id === id);
    return { id, name: topic ? topic.name : id, tag: topic ? topic.tag : "", stage: r.stage, last: r.last, due: addDays(r.last, INTERVALS[r.stage]) };
  }).filter(x => x.stage < 6);
}

function revCard(x, showBtn) {
  const late = span(x.due, today()) > 0;
  const round = "第 " + (x.stage + 1) + "/6 轮";
  let btns = "";
  if (showBtn) {
    btns = '<button class="btn" data-ok="' + x.id + '">完成</button>' +
           '<button class="btn ghost" data-re="' + x.id + '">重来</button>';
  }
  return '<div class="rev-item' + (late ? ' overdue' : '') + '"><div class="rev-main">' +
    '<div class="rev-name">' + x.name + '</div>' +
    '<div class="rev-meta"><span class="pill">' + x.tag + '</span><span class="pill' + (late ? ' late' : '') + '">' + round + '</span>' +
    (late ? "逾期 " + span(x.due, today()) + " 天" : "到期 " + x.due) + '</div></div>' + btns + '</div>';
}

function bindRev(box) {
  box.querySelectorAll("[data-ok]").forEach(b => b.onclick = () => {
    const id = b.getAttribute("data-ok");
    const r = reviews[id];
    reviews[id] = { last: today(), stage: r.stage + 1 };
    save(KEY.rev, reviews); markActive(); renderReview();
    toast("已排到下一轮：" + INTERVALS[Math.min(reviews[id].stage, 5)] + " 天后");
  });
  box.querySelectorAll("[data-re]").forEach(b => b.onclick = () => {
    const id = b.getAttribute("data-re");
    const r = reviews[id];
    reviews[id] = { last: today(), stage: Math.max(0, r.stage - 1) };
    save(KEY.rev, reviews); markActive(); renderReview();
    toast("已回到上一轮，间隔重排");
  });
}

function renderReview() {
  const t = today();
  const items = dueItems();
  const due = items.filter(x => x.due <= t).sort((a, b) => a.due.localeCompare(b.due));
  const future = items.filter(x => x.due > t && x.due <= addDays(t, 7)).sort((a, b) => a.due.localeCompare(b.due));
  const all = items.slice().sort((a, b) => a.due.localeCompare(b.due));

  document.getElementById("dueCount").textContent = due.length;
  document.getElementById("dueList").innerHTML = due.length ? due.map(x => revCard(x, true)).join("") : '<div class="empty">今天没有到期项。去学新的，或做一套题。</div>';
  document.getElementById("futureList").innerHTML = future.length ? future.map(x => revCard(x, false)).join("") : '<div class="empty">未来 7 天没有排期。</div>';
  document.getElementById("allList").innerHTML = all.length ? all.map(x => revCard(x, true)).join("") : '<div class="empty">还没有记录。选一个知识点点“今天学了”。</div>';
  bindRev(document.getElementById("dueList"));
  bindRev(document.getElementById("futureList"));
  bindRev(document.getElementById("allList"));
  renderStats(); renderBrief();
}

function initTopics() {
  const sel = document.getElementById("topicSelect");
  TOPICS.forEach(x => { const o = document.createElement("option"); o.value = x.id; o.textContent = "[" + x.tag + "] " + x.name; sel.appendChild(o); });
  document.getElementById("addTopic").onclick = () => {
    const id = sel.value;
    if (!id) return;
    reviews[id] = { last: today(), stage: 0 };
    save(KEY.rev, reviews); markActive(); renderReview();
    toast("已加入复习：" + TOPICS.find(x => x.id === id).name);
  };
}

// ---------- 思维导图 ----------
let mapIdx = 0, mapScale = 1;
function renderMaps() {
  const box = document.getElementById("mapChips");
  box.innerHTML = "";
  MAPS.forEach((m, i) => {
    const b = document.createElement("button");
    b.className = "chip" + (i === mapIdx ? " on" : "");
    b.textContent = m.t;
    b.onclick = () => { mapIdx = i; mapScale = 1; renderMaps(); };
    box.appendChild(b);
  });
  const img = document.getElementById("mapImg");
  img.src = MAPS[mapIdx].src;
  img.style.width = mapScale === 1 ? "auto" : (mapScale * 100) + "%";
  document.getElementById("mapTitle").textContent = MAPS[mapIdx].t + "（" + mapIdx + "/" + (MAPS.length - 1) + "）";
  document.getElementById("mapOpen").href = MAPS[mapIdx].src;
}

// ---------- 自测 ----------
let current = [];
function startQuiz() {
  const pool = QUIZ.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[pool[i], pool[j]] = [pool[j], pool[i]]; }
  current = pool.slice(0, 8);
  const box = document.getElementById("quizList");
  box.innerHTML = current.map((q, i) => {
    const opts = q.opts.map((o, j) => '<label class="opt"><input type="radio" name="q' + i + '" value="' + "ABCD"[j] + '"> ' + "ABCD"[j] + ". " + o + '</label>').join("");
    return '<div class="q-card" id="qc' + i + '"><div class="q-title">' + (i + 1) + ". " + q.q + '<span class="tag">' + q.chName + '</span></div>' + opts + '<div class="q-exp" hidden></div></div>';
  }).join("");
  document.getElementById("submitQuiz").disabled = false;
  document.getElementById("quizResult").textContent = "";
  document.getElementById("startQuiz").textContent = "换一组";
}

function submitQuiz() {
  let score = 0;
  current.forEach((q, i) => {
    const card = document.getElementById("qc" + i);
    const sel = card.querySelector("input:checked");
    const val = sel ? sel.value : "";
    const ok = val === q.ans;
    if (ok) score++; else {
      wrongs.push({ q: q.q, ch: q.chName, ans: q.ans, your: val || "未答", exp: q.exp, date: today() });
    }
    card.classList.add(ok ? "right" : "wrong");
    card.querySelectorAll("input").forEach(x => x.disabled = true);
    const exp = card.querySelector(".q-exp");
    exp.hidden = false;
    exp.textContent = (ok ? "正确。" : "你选 " + (val || "未答") + "，正确答案 " + q.ans + "。") + q.exp;
  });
  save(KEY.wrong, wrongs); markActive();
  document.getElementById("quizResult").textContent = "得分 " + score + "/" + current.length + (score >= 7 ? "，可以推进下一章。" : "，错的题记进错题本，明天重做。");
  document.getElementById("submitQuiz").disabled = true;
  renderWrongs(); renderDiag();
}

function renderWrongs() {
  const box = document.getElementById("wrongList");
  if (!wrongs.length) { box.innerHTML = '<div class="empty">还没有错题。</div>'; return; }
  box.innerHTML = wrongs.slice(-20).reverse().map(w =>
    '<div class="rev-item"><div class="rev-main"><div class="rev-name">' + w.q + '</div>' +
    '<div class="rev-meta"><span class="pill">' + w.ch + '</span>' + w.date + ' · 你选 ' + w.your + '，答案 ' + w.ans + '</div>' +
    '<div class="note" style="margin-top:4px">' + w.exp + '</div></div></div>').join("");
}

// ---------- 番茄 ----------
let remain = 25 * 60, timerId = null;
function renderPomo() {
  document.getElementById("pomoTime").textContent = pad(Math.floor(remain / 60)) + ":" + pad(remain % 60);
  document.getElementById("pomoStart").textContent = timerId ? "暂停" : "开始";
}
function tick() {
  remain--;
  if (remain <= 0) {
    clearInterval(timerId); timerId = null; remain = 25 * 60;
    if (pomo.date !== today()) pomo = { date: today(), count: 0 };
    pomo.count++; save(KEY.pomo, pomo); markActive();
    toast("一个番茄完成，起来走动 5 分钟");
  }
  renderPomo();
}

// ---------- 规划 ----------
function renderPlan() {
  document.getElementById("timeline").innerHTML = PHASES.map(p =>
    '<div class="tl-item"><div class="tl-when">' + p.t + '</div><div class="tl-name">' + p.n + '</div>' +
    '<div class="tl-do">' + p.d + '</div><div class="tl-out">产出：' + p.o + '</div></div>').join("");
}

// ---------- 章节精华 ----------
let essIdx = 0;
function renderEssence() {
  const chips = document.getElementById("essChips");
  chips.innerHTML = "";
  ESSENCE.forEach((e, i) => {
    const b = document.createElement("button");
    b.className = "chip" + (i === essIdx ? " on" : "");
    b.textContent = e.name;
    b.onclick = () => { essIdx = i; renderEssence(); };
    chips.appendChild(b);
  });
  const e = ESSENCE[essIdx];
  document.getElementById("essCard").innerHTML = '<div class="ess">' +
    '<div class="ess-core">' + e.core + '</div>' +
    '<h4>必须记住</h4><ul>' + e.formulas.map(x => '<li>' + x + '</li>').join("") + '</ul>' +
    '<h4>高频易错</h4><ul>' + e.traps.map(x => '<li class="trap">' + x + '</li>').join("") + '</ul>' +
    '<h4>自问一句</h4><p>' + e.ask + '</p></div>';
}

// ---------- 掌握诊断 ----------
function chNumOf(name) { const m = String(name).match(/^(\d+)/); return m ? m[1] : ""; }
function wrongCountOf(c) {
  return wrongs.filter(function (w) {
    const m = String(w.ch || "").match(/第(\d+)章/);
    return m && m[1] === chNumOf(c.name);
  }).length;
}
function rankChapters() {
  return CHAPTERS.map(function (c) {
    const st = progress[c.id] || 0;
    const w = wrongCountOf(c);
    return { id: c.id, name: c.name, st: st, w: w, score: (2 - st) * 12 + w * 3 };
  }).sort(function (a, b) { return b.score - a.score; });
}
function overCount() {
  const t = today();
  return dueItems().filter(function (x) { return x.due <= t; }).length;
}

let plan = load("wb_plan_v1", null);
function buildPlan() {
  const top = rankChapters().slice(0, 3);
  const arr = [];
  top.forEach(function (c, i) {
    arr.push({ day: "第" + (2 * i + 1) + "天", ch: c.name, done: false,
      task: "看导图 + 精读教材「" + c.name + "」，合书写 5 行摘要" });
    const a = ASSETS[c.id] || {};
    const qn = QUIZ.filter(function (q) { return q.ch === chNumOf(c.name); }).length;
    const tail = a.script ? ("跑 " + a.script) : (a.hint || "手推 2 道题");
    arr.push({ day: "第" + (2 * i + 2) + "天", ch: c.name, done: false,
      task: "做本章 " + qn + " 题 + " + tail });
  });
  arr.push({ day: "第7天", ch: "综合", done: false,
    task: "混章抽 8 题 + 复述三章框架 + 回驾驶舱更新状态" });
  return arr;
}

function renderStudyPlan() {
  if (!plan || !plan.length) { plan = buildPlan(); save("wb_plan_v1", plan); }
  const box = document.getElementById("planTable");
  box.innerHTML = plan.map(function (p, i) {
    return '<label class="plan-row' + (p.done ? " done" : "") + '"><span>' + p.day + '</span>' +
      '<span class="note">' + p.ch + '</span><span class="task">' + p.task + '</span>' +
      '<input type="checkbox" data-p="' + i + '"' + (p.done ? " checked" : "") + '></label>';
  }).join("");
  box.querySelectorAll("input").forEach(function (el) {
    el.onchange = function () {
      plan[Number(el.getAttribute("data-p"))].done = el.checked;
      save("wb_plan_v1", plan);
      renderDiag();
    };
  });
  const done = plan.filter(function (p) { return p.done; }).length;
  document.getElementById("dPlan").innerHTML = done + "/" + plan.length + '<small>补强计划完成</small>';
}

function renderDiag() {
  const rank = rankChapters();
  const top = rank[0];
  document.getElementById("dWeak").innerHTML = (top.score === 0 ? "稳住" : top.name) + '<small>最该补的章节</small>';
  document.getElementById("dWrong").innerHTML = wrongs.length + '<small>错题总数</small>';
  document.getElementById("dOver").innerHTML = overCount() + '<small>逾期复习项</small>';
  const maxScore = Math.max(12, rank[0].score);
  document.getElementById("weakList").innerHTML = rank.slice(0, 5).map(function (c) {
    const stTxt = ["未学", "学过·不能讲", "能讲"][c.st];
    return '<div class="weak-row"><span>' + c.name + '</span>' +
      '<div class="wbar"><i style="width:' + Math.min(100, c.score / Math.max(28, maxScore) * 100) + '%"></i></div>' +
      '<span class="score">' + stTxt + (c.w ? " · 错" + c.w : "") + '</span></div>';
  }).join("");
  renderStudyPlan();
}

// ---------- 提问 ----------
let askIdx = 0;
function renderAsk() {
  const chips = document.getElementById("askChips");
  chips.innerHTML = "";
  LADDERS.forEach(function (l, i) {
    const b = document.createElement("button");
    b.className = "chip" + (i === askIdx ? " on" : "");
    b.textContent = l.name;
    b.onclick = function () { askIdx = i; renderAsk(); };
    chips.appendChild(b);
  });
  const l = LADDERS[askIdx];
  document.getElementById("askList").innerHTML = l.qs.map(function (q, i) {
    return '<div class="ask-q"><b>Q' + (i + 1) + '</b>　' + q + '</div>';
  }).join("");
  document.getElementById("followList").innerHTML = FOLLOWUPS.map(function (q) {
    return "<li>" + q + "</li>";
  }).join("");
}

// ---------- 今日一题 / 学习档案 ----------
function renderDaily() {
  const d = new Date();
  const key = Number("" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()));
  const q = QUIZ[key % QUIZ.length];
  if (!q) return;
  document.getElementById("dqMeta").textContent = q.chName + " · 单选 · 每天固定一题";
  document.getElementById("dqQ").textContent = q.q;
  document.getElementById("dqOpts").textContent = q.opts.map(function (o, i) {
    return String.fromCharCode(65 + i) + ". " + o;
  }).join("　　");
  const ans = document.getElementById("dqAns");
  ans.textContent = "答案 " + q.ans + "：" + q.exp;
  ans.style.display = "none";
  const btn = document.getElementById("dqShow");
  btn.textContent = "显示答案与解析";
  btn.onclick = function () {
    const show = ans.style.display === "none";
    ans.style.display = show ? "inline" : "none";
    btn.textContent = show ? "收起答案" : "显示答案与解析";
  };
}

function renderDataMeta() {
  document.getElementById("dataMeta").textContent =
    wrongs.length + " 道错题 · " + Object.keys(progress).length + " 章有记录";
}

function exportArchive() {
  const data = { format: "control-workbench", version: 1, exported_at: new Date().toISOString(),
    progress: progress, reviews: reviews, wrongs: wrongs, pomo: pomo, days: days, plan: plan };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "学习档案-" + today() + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  toast("已导出，放到 05-工具 目录即可让 DSH 读取");
}

function importArchive(file) {
  const fr = new FileReader();
  fr.onload = function () {
    try {
      const d = JSON.parse(String(fr.result));
      if (!d || d.format !== "control-workbench") throw new Error("不是本工作台导出的档案");
      if (d.progress) { progress = d.progress; save(KEY.prog, progress); }
      if (d.reviews) { reviews = d.reviews; save(KEY.rev, reviews); }
      if (d.wrongs) { wrongs = d.wrongs; save(KEY.wrong, wrongs); }
      if (d.pomo) { pomo = d.pomo; save(KEY.pomo, pomo); }
      if (d.days) { days = d.days; save(KEY.days, days); }
      if (d.plan) { plan = d.plan; save("wb_plan_v1", plan); }
      renderAll();
      toast("导入成功 · " + String(d.exported_at || "").slice(0, 10));
    } catch (e) { alert("导入失败：" + e.message); }
  };
  fr.readAsText(file, "utf-8");
}

function renderAll() {
  renderChapters(); renderStats(); renderBrief(); renderReview(); renderWrongs();
  renderPomo(); renderDiag(); renderDaily(); renderPlan(); renderDataMeta();
}

// ---------- 初始化 ----------
document.querySelectorAll(".tab-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab-btn").forEach(x => x.classList.remove("on"));
  b.classList.add("on");
  document.querySelectorAll("section").forEach(s => s.classList.remove("on"));
  document.getElementById("tab-" + b.dataset.tab).classList.add("on");
});

document.getElementById("zoomIn").onclick = () => { mapScale = Math.min(3, mapScale + 0.15); renderMaps(); };
document.getElementById("zoomOut").onclick = () => { mapScale = Math.max(0.4, mapScale - 0.15); renderMaps(); };
document.getElementById("zoomFit").onclick = () => { mapScale = 1; renderMaps(); };
document.getElementById("pomoStart").onclick = () => { if (timerId) { clearInterval(timerId); timerId = null; } else { timerId = setInterval(tick, 1000); } renderPomo(); };
document.getElementById("pomoReset").onclick = () => { clearInterval(timerId); timerId = null; remain = 25 * 60; renderPomo(); };
document.getElementById("startQuiz").onclick = startQuiz;
document.getElementById("submitQuiz").onclick = submitQuiz;
document.getElementById("clearWrong").onclick = () => { if (confirm("清空错题本？此操作不可撤销。")) { wrongs = []; save(KEY.wrong, wrongs); renderWrongs(); renderDiag(); } };
document.getElementById("regenPlan").onclick = () => { plan = buildPlan(); save("wb_plan_v1", plan); renderDiag(); toast("已按当前诊断生成 7 天计划"); };
document.getElementById("exportBtn").onclick = exportArchive;
document.getElementById("importBtn").onclick = () => document.getElementById("importFile").click();
document.getElementById("importFile").onchange = (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) importArchive(f);
  e.target.value = "";
};

(function init() {
  document.getElementById("subline").textContent = "测控 → 控制方向 · 大二到考研 · " + today() + " · 数据存在本机浏览器，不上传";
  initTopics(); renderChapters(); renderStats(); renderBrief();
  renderMaps(); renderReview(); renderPlan(); renderWrongs(); renderPomo();
  renderEssence(); renderDiag(); renderAsk(); renderDaily(); renderDataMeta();
  if (pomo.date !== today()) { pomo = { date: today(), count: 0 }; save(KEY.pomo, pomo); }
  const h = location.hash.replace("#", "");
  if (h) {
    const btn = document.querySelector('.tab-btn[data-tab="' + h + '"]');
    if (btn) btn.click();
    if (h === "quiz") startQuiz();
  }
})();
</script>
</body>
</html>
"""


def main():
    rows = load_quiz()
    total = len(rows)
    html = (HTML
            .replace("__CHAPTERS__", json.dumps(CHAPTERS, ensure_ascii=False))
            .replace("__TOPICS__", json.dumps(TOPICS, ensure_ascii=False))
            .replace("__MAPS__", json.dumps(MAPS, ensure_ascii=False))
            .replace("__PHASES__", json.dumps(PHASES, ensure_ascii=False))
            .replace("__QUIZ__", json.dumps(rows, ensure_ascii=False))
            .replace("__ESSENCE__", json.dumps(ESSENCE, ensure_ascii=False))
            .replace("__LADDERS__", json.dumps(LADDERS, ensure_ascii=False))
            .replace("__ASSETS__", json.dumps(ASSETS, ensure_ascii=False))
            .replace("__FOLLOWUPS__", json.dumps(FOLLOWUPS, ensure_ascii=False))
            .replace("__TOTAL__", str(total)))
    out_html = TOOL / "学习驾驶舱.html"
    out_html.write_text(html, encoding="utf-8")
    out_md = TOOL / "题库.md"
    out_md.write_text(quiz_markdown(rows), encoding="utf-8")
    essence = ROOT / "01-自动控制原理" / "章节精华.md"
    essence.write_text(essence_markdown(), encoding="utf-8")
    print(f"[ok] {out_html.name} {len(html)} chars, {total} questions")
    print(f"[ok] {out_md.name}")
    print(f"[ok] {essence.name}")


if __name__ == "__main__":
    main()
