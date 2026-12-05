r"""生成控制学习工作台的思维导图（PNG + Mermaid 源）。

用法：python build_mindmaps.py
输出：01-自动控制原理\思维导图\*.png / *.md、03-测控基础\思维导图*.png、
      00-规划\全流程思维导图.png
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
from matplotlib.path import Path as MPath
from matplotlib.patches import PathPatch

ROOT = Path(__file__).resolve().parents[1]
MAP_DIR = ROOT / "01-自动控制原理" / "思维导图"
PLAN_DIR = ROOT / "00-规划"
MEAS_DIR = ROOT / "03-测控基础"

plt.rcParams["font.family"] = ["Microsoft YaHei"]
plt.rcParams["axes.unicode_minus"] = False

K = 1.6                      # 整体放大倍数：字号与间距同倍放大，图更大更清晰
FONT_SCALE = 0.72            # pt -> px（100 dpi 下 1 pt = 1.389 px，按 0.72 折算使字号≈box 计算单位）
FS = {0: 17 * K, 1: 13.5 * K, 2: 11.5 * K, 3: 11 * K}
PAD_X, PAD_Y = 14 * K, 9 * K
LINE_K = 1.42
HGAP, VGAP = 46 * K, 12 * K
MAXW = {0: 210 * K, 1: 190 * K, 2: 175 * K, 3: 175 * K}

BRANCH = ["#3B6EA5", "#B5651D", "#5B8C5A", "#8B5E83",
          "#4C7C8A", "#A0522D", "#6B7A8F", "#9C6B4E"]


def N(text, *kids):
    return {"t": text, "c": list(kids)}


def tint(hex_color, ratio):
    """把颜色向白色混合，ratio=0 原色，1 纯白。"""
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    r = int(r + (255 - r) * ratio)
    g = int(g + (255 - g) * ratio)
    b = int(b + (255 - b) * ratio)
    return f"#{r:02X}{g:02X}{b:02X}"


def text_px(s, fs):
    return sum(fs * (1.0 if ord(ch) > 127 else 0.55) for ch in s)


def wrap(s, fs, maxw):
    lines, cur, curw = [], "", 0.0
    for ch in s:
        cw = fs * (1.0 if ord(ch) > 127 else 0.55)
        if curw + cw > maxw and cur:
            lines.append(cur)
            cur, curw = ch, cw
        else:
            cur += ch
            curw += cw
    if cur:
        lines.append(cur)
    return lines


def prepare(node, depth=0, branch=None):
    node["d"] = depth
    node["fs"] = FS[min(depth, 3)]
    node["lines"] = wrap(node["t"], node["fs"], MAXW[min(depth, 3)])
    node["w"] = max(text_px(l, node["fs"]) for l in node["lines"]) + 2 * PAD_X
    node["h"] = len(node["lines"]) * node["fs"] * LINE_K + 2 * PAD_Y
    node["branch"] = branch
    for i, ch in enumerate(node["c"]):
        b = BRANCH[i % len(BRANCH)] if depth == 0 else branch
        prepare(ch, depth + 1, b)


def place(node, x, cursor):
    node["x"] = x
    if not node["c"]:
        node["y"] = cursor + node["h"] / 2
        return cursor + node["h"] + VGAP
    cur = cursor
    for ch in node["c"]:
        cur = place(ch, x + node["w"] + HGAP, cur)
    node["y"] = (node["c"][0]["y"] + node["c"][-1]["y"]) / 2
    return cur


def bbox(node):
    right = node["x"] + node["w"]
    bottom = node["y"] + node["h"] / 2
    for ch in node["c"]:
        right = max(right, bbox(ch)[0])
        bottom = max(bottom, bbox(ch)[1])
    return right, bottom


def draw_node(ax, node):
    d = node["d"]
    if d == 0:
        fc, ec, tc, lw = "#22384F", "#22384F", "#FFFFFF", 0
    elif d == 1:
        fc, ec, tc, lw = "#FFFFFF", node["branch"], "#1B2733", 2.0
    else:
        fc, ec, tc, lw = tint(node["branch"], 0.93), tint(node["branch"], 0.35), "#1B2733", 1.1

    ax.add_patch(FancyBboxPatch(
        (node["x"], node["y"] - node["h"] / 2), node["w"], node["h"],
        boxstyle=f"round,pad=0,rounding_size={7 * K}", linewidth=lw,
        facecolor=fc, edgecolor=ec, zorder=3,
    ))
    ax.text(node["x"] + node["w"] / 2, node["y"], "\n".join(node["lines"]),
            ha="center", va="center", fontsize=node["fs"] * FONT_SCALE, color=tc,
            linespacing=1.25, zorder=4,
            fontweight="bold" if d <= 1 else "normal")


def draw_edge(ax, parent, child):
    x0, y0 = parent["x"] + parent["w"], parent["y"]
    x1, y1 = child["x"], child["y"]
    dx = max(18, (x1 - x0) * 0.55)
    verts = [(x0, y0), (x0 + dx, y0), (x1 - dx, y1), (x1, y1)]
    codes = [MPath.MOVETO, MPath.CURVE4, MPath.CURVE4, MPath.CURVE4]
    ax.add_patch(PathPatch(MPath(verts, codes), facecolor="none",
                           edgecolor=child["branch"], alpha=0.6,
                           linewidth=1.3, zorder=2))


def draw_tree(ax, node):
    draw_node(ax, node)
    for ch in node["c"]:
        draw_edge(ax, node, ch)
        draw_tree(ax, ch)


def render(title, root, out_png, subtitle):
    prepare(root)
    place(root, 60 * K, 116 * K)
    right, bottom = bbox(root)
    W = int(right + 60 * K)
    H = int(bottom + 46 * K)

    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100, facecolor="white")
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W)
    ax.set_ylim(H, 0)
    ax.axis("off")

    ax.text(60 * K, 40 * K, title, fontsize=22 * K * FONT_SCALE, fontweight="bold",
            color="#1B2733", va="center", ha="left")
    ax.text(60 * K, 74 * K, subtitle, fontsize=11.5 * K * FONT_SCALE,
            color="#6B7785", va="center", ha="left")
    ax.plot([60 * K, W - 40 * K], [96 * K, 96 * K], color="#DDE3EA", lw=1)

    draw_tree(ax, root)
    fig.savefig(out_png, dpi=100, facecolor="white")
    plt.close(fig)
    return W, H


def clean_for_mermaid(s):
    """只替换 mermaid 的敏感字符，其余中文标点保留。"""
    out = s
    for a, b in [("(", "（"), (")", "）"), ("[", "【"), ("]", "】"),
                 ("{", "｛"), ("}", "｝"), ("\"", "”"), ("'", "’")]:
        out = out.replace(a, b)
    return out


def to_mermaid(root):
    lines = ["mindmap", f"  root(({clean_for_mermaid(root['t'])}))"]

    def rec(node, depth):
        lines.append(" " * (2 * depth) + clean_for_mermaid(node["t"]))
        for ch in node["c"]:
            rec(ch, depth + 1)

    for ch in root["c"]:
        rec(ch, 2)
    return "\n".join(lines)


def parse_mermaid(md_path):
    """把 .md 里的 Mermaid mindmap 反解析成树；用户改 .md 后不会被覆盖。"""
    text = md_path.read_text(encoding="utf-8")
    lines = text.splitlines()
    title, subtitle = "", ""
    for ln in lines:
        s = ln.strip()
        if s.startswith("# ") and not title:
            title = s[2:].strip()
        elif s.startswith("> 副标题："):
            subtitle = s[len("> 副标题："):].strip()
        elif s.startswith("```mermaid"):
            break
    body, inside = [], False
    for ln in lines:
        if ln.strip().startswith("```mermaid"):
            inside = True
            continue
        if inside and ln.strip().startswith("```"):
            break
        if inside:
            body.append(ln)

    import re
    root_text, nodes = None, []
    for ln in body:
        if not ln.strip() or ln.strip().lower() == "mindmap":
            continue
        m = re.match(r"^\s*root\(\((.*)\)\)\s*$", ln)
        if m:
            root_text = m.group(1).strip()
            continue
        indent = len(ln) - len(ln.lstrip(" "))
        nodes.append((indent, ln.strip()))

    if root_text is None:
        root_text = title.split("·")[-1].strip() or "思导图"
    root = N(root_text)
    stack = [(0, root)]
    for indent, text in nodes:
        level = indent // 2
        while stack and stack[-1][0] >= level:
            stack.pop()
        if not stack:
            stack = [(0, root)]
        parent = stack[-1][1]
        node = N(text)
        parent["c"].append(node)
        stack.append((level, node))
    return root, title, subtitle


def save_map(spec, folder):
    folder.mkdir(parents=True, exist_ok=True)
    stem = spec["file"]
    png = folder / f"{stem}.png"
    md = folder / f"{stem}.md"
    if md.exists():
        root, title, subtitle = parse_mermaid(md)
        title = title or spec["title"]
        subtitle = subtitle or spec["subtitle"]
    else:
        root, title, subtitle = spec["root"], spec["title"], spec["subtitle"]
        body = to_mermaid(root)
        md.write_text(
            f"# {title}\n\n"
            f"> 副标题：{subtitle}\n\n"
            f"> 图形版：`{stem}.png`（可直接看）。本文件是 Mermaid 源，"
            f"在 VS Code（装 Mermaid 插件）/ Obsidian / Typora 里可渲染与修改；"
            f"改完重新运行 `05-工具\\build_mindmaps.py` 可重出 PNG（只改这里，不要改 PNG）。\n\n"
            f"```mermaid\n{body}\n```\n\n"
            f"<!-- 生成于 2026-11-18，控制学习工作台 -->\n",
            encoding="utf-8",
        )
    W, H = render(title, root, png, subtitle)

    def cnt(n):
        return 1 + sum(cnt(c) for c in n["c"])

    print(f"[ok] {png.name}  {W}x{H}  {cnt(root)} nodes")



# ============================ 导图数据 ============================

OVERVIEW = {
    "file": "00-总览",
    "title": "自动控制原理 · 总览",
    "subtitle": "十章一条主线：建模 → 分析（时域/根轨迹/频域）→ 设计（校正）→ 离散与现代",
    "root": N("自动控制原理",
              N("建模", N("机理建模"), N("传递函数"), N("框图化简"), N("梅森公式")),
              N("时域", N("一阶响应"), N("二阶指标"), N("稳定性"), N("稳态误差")),
              N("根轨迹", N("绘制规则"), N("分离点"), N("临界 K")),
              N("频域", N("Bode 图"), N("Nyquist 判据"), N("稳定裕度")),
              N("校正", N("超前校正"), N("滞后校正"), N("PID")),
              N("离散", N("z 变换"), N("脉冲传递"), N("稳定性")),
              N("现代", N("状态方程"), N("能控能观"), N("极点配置")),
              N("非线性", N("描述函数"), N("相平面"))),
}

MAPS = [
    {
        "file": "01-建模与框图",
        "title": "第 1 章 · 建模与框图化简",
        "subtitle": "把物理系统变成 G(s)：机理 → 传递函数 → 框图 → 梅森公式",
        "root": N("建模与框图化简",
                  N("建模方法", N("机理法：列微分方程"), N("实验辨识"), N("线性化前提")),
                  N("传递函数", N("零初始条件下的拉氏变换"), N("典型环节"), N("零极点与增益")),
                  N("框图", N("串并联等效"), N("反馈等效"), N("比较点移动"), N("梅森增益公式")),
                  N("易错", N("初值不为零不能直接除"), N("延迟环节不能有理近似"))),
    },
    {
        "file": "02-一阶二阶时域",
        "title": "第 2 章 · 一阶与二阶时域响应",
        "subtitle": "ζ 与 ωn 决定一切：超调、峰值时间、调节时间",
        "root": N("一阶与二阶时域",
                  N("一阶系统", N("时间常数 T"), N("3T 与 4T"), N("无超调")),
                  N("二阶系统", N("ζ 与 ωn"), N("极点位置"), N("四种响应类型")),
                  N("动态指标", N("超调 σ%"), N("峰值时间 tp"), N("调节时间 ts"), N("上升时间 tr")),
                  N("关键关系", N("ζ 越小超调越大"), N("ζ=0.707 工程最优"), N("极点实部决定衰减"))),
    },
    {
        "file": "03-稳定性与劳斯",
        "title": "第 3 章 · 稳定性与劳斯判据",
        "subtitle": "闭环极点全在左半平面 当且仅当 稳定；劳斯表只看首列变号",
        "root": N("稳定性与劳斯判据",
                  N("稳定定义", N("BIBO 稳定"), N("渐近稳定"), N("临界稳定")),
                  N("判据", N("必要条件：系数全正"), N("劳斯表构造"), N("首列变号计数")),
                  N("特殊情形", N("首列出现零"), N("整行为零"), N("虚轴根判别")),
                  N("应用", N("求稳定 K 范围"), N("参数稳定域"), N("相对稳定性"))),
    },
    {
        "file": "04-稳态误差",
        "title": "第 4 章 · 稳态误差",
        "subtitle": "型别 + 输入类型 → 静差；精度与稳定性互相拉扯",
        "root": N("稳态误差",
                  N("误差定义", N("输入端定义"), N("输出端定义"), N("单位反馈时等价")),
                  N("系统型别", N("0 型"), N("I 型"), N("II 型")),
                  N("静态误差系数", N("Kp 位置"), N("Kv 速度"), N("Ka 加速度")),
                  N("误差表", N("阶跃"), N("斜坡"), N("加速度"), N("ess 公式")),
                  N("扰动误差", N("扰动作用点"), N("抗扰设计"), N("与增益的矛盾"))),
    },
    {
        "file": "05-根轨迹",
        "title": "第 5 章 · 根轨迹",
        "subtitle": "K 从 0→∞，闭环极点怎么走；临界 K 就是虚轴交点",
        "root": N("根轨迹",
                  N("定义", N("180° 根轨迹"), N("0° 根轨迹"), N("参数根轨迹")),
                  N("绘制规则", N("起点开环极点"), N("终点开环零点"), N("分支数与对称性"), N("实轴段"), N("渐近线")),
                  N("特征点", N("分离点/会合点"), N("出射角与入射角"), N("虚轴交点")),
                  N("应用", N("临界 K"), N("主导极点"), N("附加开环零点的影响"))),
    },
    {
        "file": "06-频率响应",
        "title": "第 6 章 · 频率响应与稳定裕度",
        "subtitle": "把 s 换成 jω：Bode 看幅值与相位，Nyquist 看包围圈数",
        "root": N("频率响应",
                  N("频率特性", N("jω 代入"), N("幅频与相频"), N("物理意义：正弦稳态")),
                  N("图示", N("Bode 图"), N("Nyquist 图"), N("Nichols 图")),
                  N("判据", N("Nyquist 判据 Z=P-2N"), N("相位裕度 γ"), N("幅值裕度 Kg")),
                  N("闭环性能", N("谐振峰值 Mr"), N("带宽"), N("与时域指标的对应"))),
    },
    {
        "file": "07-校正设计",
        "title": "第 7 章 · 校正设计",
        "subtitle": "指标不满足时改结构：超前提相位、滞后提增益、PID 组合",
        "root": N("校正设计",
                  N("指标", N("稳态精度"), N("动态快速性"), N("相对稳定性")),
                  N("串联校正", N("超前：抬相位"), N("滞后：抬低频增益"), N("滞后-超前")),
                  N("PID", N("P：加快但留差"), N("I：消差但变慢"), N("D：压超调但怕噪声")),
                  N("其他", N("反馈校正"), N("前馈补偿"), N("复合控制")),
                  N("步骤", N("由指标定结构"), N("算参数"), N("校验裕度与仿真"))),
    },
    {
        "file": "08-离散系统",
        "title": "第 8 章 · 离散系统",
        "subtitle": "采样 + 保持 → z 域；|z|<1 才稳，采样越慢裕度越差",
        "root": N("离散系统",
                  N("采样", N("采样定理"), N("零阶保持器"), N("频谱混叠")),
                  N("z 变换", N("定义"), N("性质"), N("与 s 域映射")),
                  N("模型", N("脉冲传递函数"), N("闭环 z 传递函数")),
                  N("稳定性", N("|z|<1"), N("双线性变换 + 劳斯"), N("采样周期影响")),
                  N("性能", N("z 域稳态误差"), N("动态响应"), N("最小拍控制简介"))),
    },
    {
        "file": "09-状态空间",
        "title": "第 9 章 · 状态空间",
        "subtitle": "现代控制入口：能控、能观、极点配置、观测器",
        "root": N("状态空间",
                  N("模型", N("状态方程"), N("输出方程"), N("传递函数矩阵")),
                  N("判据", N("能控性 Qc"), N("能观性 Qo"), N("对偶关系")),
                  N("设计", N("极点配置"), N("Ackermann 公式"), N("状态观测器"), N("降维观测器")),
                  N("稳定", N("Lyapunov 方程"), N("渐近稳定判据")),
                  N("扩展", N("LQR 简介"), N("最优控制思想"))),
    },
    {
        "file": "10-非线性",
        "title": "第 10 章 · 非线性系统（选学）",
        "subtitle": "线性化失效时：描述函数看极限环，相平面看奇点",
        "root": N("非线性系统",
                  N("典型非线性", N("饱和"), N("死区"), N("继电特性"), N("间隙")),
                  N("描述函数法", N("适用条件"), N("基波近似"), N("稳定性判据")),
                  N("相平面法", N("相轨迹"), N("奇点类型"), N("极限环")),
                  N("注意", N("线性化在原点外失效"), N("描述函数只判周期解"))),
    },
]

MEASURE = {
    "file": "思维导图",
    "title": "测控技术与仪器 · 基础思维导图",
    "subtitle": "误差与不确定度 → 传感器 → 调理 → 采集 → 数据处理",
    "root": N("测控基础",
              N("误差", N("系统误差"), N("随机误差"), N("粗大误差"), N("误差传递")),
              N("不确定度", N("A 类评定"), N("B 类评定"), N("合成与扩展")),
              N("传感器", N("电阻式"), N("热电偶"), N("霍尔"), N("光电"), N("压电")),
              N("信号调理", N("放大"), N("滤波"), N("隔离"), N("调制解调")),
              N("数据采集", N("采样定理"), N("量化与 ADC"), N("抗混叠滤波")),
              N("数据处理", N("最小二乘"), N("频谱分析"), N("静态/动态标定"))),
}

MEAS_EXTRA = [
    {"file": "思维导图-误差与不确定度", "title": "误差与不确定度 · 详解",
     "subtitle": "分类 → 传递 → A/B 类评定 → 合成与扩展",
     "root": N("误差与不确定度",
               N("误差分类", N("系统误差"), N("随机误差"), N("粗大误差")),
               N("误差传递", N("线性叠加"), N("相对误差"), N("灵敏度")),
               N("A 类评定", N("贝塞尔公式"), N("s/√n"), N("自由度")),
               N("B 类评定", N("最大允许误差"), N("均匀分布 k=√3"), N("正态 k=2")),
               N("合成", N("灵敏系数"), N("方和根"), N("扩展 U=kuc")))},
    {"file": "思维导图-传感器", "title": "传感器 · 选型与原理",
     "subtitle": "特性 → 五类常见传感器 → 调理需求",
     "root": N("传感器",
               N("特性", N("静态：灵敏度/线性度/迟滞"), N("动态：时间常数/频带")),
               N("电阻式", N("应变片"), N("热电阻"), N("电位器")),
               N("热电偶", N("塞贝克效应"), N("冷端补偿"), N("分度表")),
               N("霍尔", N("霍尔效应"), N("测磁与电流")),
               N("光电", N("光敏电阻"), N("光电二极管"), N("CCD/CMOS")),
               N("压电", N("压电效应"), N("电荷放大"), N("振动/冲击")))},
    {"file": "思维导图-信号与采集", "title": "信号调理与数据采集",
     "subtitle": "放大 → 滤波 → 隔离 → 采样 → 处理",
     "root": N("信号调理与采集",
               N("放大", N("仪表放大器"), N("共模抑制"), N("增益带宽")),
               N("滤波", N("低通/高通"), N("截止频率"), N("抗混叠")),
               N("隔离", N("光电隔离"), N("变压器隔离")),
               N("采样", N("采样定理"), N("量化"), N("ADC 类型")),
               N("数据处理", N("标定"), N("最小二乘"), N("频谱")))},
]

EXAM = {
    "file": "全流程思维导图",
    "title": "控制考研 · 全流程",
    "subtitle": "大二打底 → 大三提速 → 大四冲刺 → 复试收口",
    "root": N("控制考研全流程",
              N("大二", N("数学课学扎实"), N("自控前四章"), N("Python 与仿真"), N("院校长名单")),
              N("大三上", N("专业课二轮"), N("数学强化"), N("英语真题"), N("短名单三所")),
              N("大三下", N("定主校"), N("专业课三轮"), N("政治启动"), N("成套真题")),
              N("大四上", N("十月报名"), N("全真模考"), N("错题三刷"), N("十二月初始")),
              N("复试", N("复试专业课"), N("英语口语"), N("项目经历"), N("调剂预案")),
              N("能力线", N("数学"), N("英语"), N("专业课"), N("编程"), N("科研"))),
}


def main():
    save_map(OVERVIEW, MAP_DIR)
    for spec in MAPS:
        save_map(spec, MAP_DIR)
    save_map(MEASURE, MEAS_DIR)
    for spec in MEAS_EXTRA:
        save_map(spec, MEAS_DIR)
    save_map(EXAM, PLAN_DIR)

    index = MAP_DIR / "README.md"
    lines = ["# 自动控制原理 · 思维导图目录\n",
             "> PNG 直接看；同名 `.md` 是 Mermaid 源，可改。改完运行 `05-工具\\build_mindmaps.py` 重出图。\n",
             "| 文件 | 内容 |", "|---|---|"]
    lines.append(f"| `00-总览.png` | 十章主线与依赖 |")
    for spec in MAPS:
        lines.append(f"| `{spec['file']}.png` | {spec['title'].split(' · ')[-1]} |")
    lines.append("\n配套测控细分图：`03-测控基础\\思维导图-误差与不确定度.png`、`思维导图-传感器.png`、`思维导图-信号与采集.png`；全流程见 `00-规划\\全流程思维导图.png`。\n")
    index.write_text("\n".join(lines), encoding="utf-8")
    print("[ok] index written:", index)


if __name__ == "__main__":
    main()
