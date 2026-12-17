// dsh-control-workbench 客户端半边（浏览器）：
//   在 DSH 设置面板里注册一个独立的「学习设置」分区（settings.section 槽位），
//   分区内渲染 15 个功能开关，读写走宿主 configForms（与 DSH 自带设置页同一份
//   配置镜像与写入通道，见 dsh-settings 的 ConfigForms/volatile 机制）。
// 打包约定（同 @linxin666/dsh-client-ui-skill-explorer）：
//   window.__ModuleLoader__.load({ id: 包名, factory(require) })，react 由宿主提供。
window.__ModuleLoader__.load({
  id: "dsh-control-workbench",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    let react = require("react");
    let reactDom = require("react-dom");
    let useSyncExternalStore = react.useSyncExternalStore;
    let useState = react.useState;

    const FEATURES = [
      { id: "coach", kind: "技能", label: "学习流程教练", hint: "每日闭环 · 复习调度 · 周复盘" },
      { id: "theory", kind: "技能", label: "概念讲解与解题批改", hint: "按科目讲解 · 推导 · 批改" },
      { id: "tutor", kind: "技能", label: "追问讲解与诊断补强", hint: "六段讲解 · 主动提问 · 掌握诊断" },
      { id: "simlab", kind: "技能", label: "仿真实验", hint: "Python / 数值实验与出图" },
      { id: "model", kind: "技能", label: "三维建模", hint: "Blender 白模 · 曲面 · 装配 · 导出" },
      { id: "pack", kind: "技能", label: "专业包构建", hint: "把任意专业接进工作台" },
      { id: "kaoyan", kind: "技能", label: "考试规划与择校", hint: "时间轴 · 择校 · 真题策略" },
      { id: "research", kind: "技能", label: "科研入门", hint: "文献 · 复现 · 联系导师" },
      { id: "web", kind: "行为", label: "联网检索", hint: "off 时人设不使用联网检索" },
      { id: "schedule", kind: "行为", label: "定时提醒", hint: "off 时人设不创建定时任务" },
      { id: "ask", kind: "行为", label: "主动提问与追问", hint: "off 时不用 ask_user，改为正文轻提问" },
      { id: "todo", kind: "行为", label: "任务清单", hint: "off 时不用 todo_write" },
      { id: "cockpit", kind: "行为", label: "看板数据与诊断", hint: "off 时不引用看板数据 / 诊断脚本 / 学习档案" },
      { id: "quiz", kind: "行为", label: "抽测自测", hint: "off 时不主动抽题考问" },
      { id: "mindmap", kind: "行为", label: "思维导图", hint: "off 时不引用 / 不重建导图" },
    ];

    const CSS = `
      .cwb-settings { font-family: inherit; color: inherit; padding: 4px 2px; }
      .cwb-settings .cwb-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px; }
      .cwb-settings .cwb-title { font-size: 1.05em; font-weight: 600; }
      .cwb-settings .cwb-sub { font-size: 0.85em; opacity: 0.65; }
      .cwb-settings .cwb-reload {
        font-size: 0.8em; padding: 2px 10px; border-radius: 6px;
        border: 1px solid rgba(128,128,128,0.5); background: transparent; color: inherit;
        cursor: pointer; margin-left: 8px;
      }
      .cwb-settings .cwb-note { font-size: 0.85em; opacity: 0.75; margin: 2px 0 10px; }
      .cwb-settings .cwb-error { font-size: 0.85em; color: #e5484d; margin: 0 0 10px; }
      .cwb-settings .cwb-count { font-size: 0.85em; opacity: 0.7; margin-left: 8px; }
      .cwb-settings .cwb-bulk {
        font-size: 0.8em; padding: 2px 10px; border-radius: 6px;
        border: 1px solid rgba(128,128,128,0.5); background: transparent; color: inherit;
        cursor: pointer; margin-left: 6px;
      }
      .cwb-settings .cwb-bulk:disabled { opacity: 0.45; cursor: not-allowed; }
      .cwb-settings .cwb-row {
        display: flex; align-items: center; gap: 10px;
        padding: 8px 6px; border-bottom: 1px solid rgba(128,128,128,0.18);
      }
      .cwb-settings .cwb-row:last-child { border-bottom: none; }
      .cwb-settings .cwb-main { flex: 1; min-width: 0; }
      .cwb-settings .cwb-name { font-size: 0.95em; }
      .cwb-settings .cwb-kind {
        display: inline-block; font-size: 0.72em; padding: 1px 6px; margin-left: 6px;
        border-radius: 8px; border: 1px solid rgba(128,128,128,0.4); opacity: 0.75; vertical-align: 1px;
      }
      .cwb-settings .cwb-hint { font-size: 0.8em; opacity: 0.6; margin-top: 1px; }
      .cwb-settings .cwb-switch {
        position: relative; width: 38px; height: 20px; border-radius: 10px;
        border: 1px solid rgba(128,128,128,0.45); background: rgba(128,128,128,0.22);
        cursor: pointer; flex: none; transition: background 0.15s ease; padding: 0;
      }
      .cwb-settings .cwb-switch[aria-checked="true"] { background: #4c8dff; border-color: #4c8dff; }
      .cwb-settings .cwb-switch::after {
        content: ""; position: absolute; top: 1px; left: 1px; width: 16px; height: 16px;
        border-radius: 50%; background: #fff; transition: left 0.15s ease;
      }
      .cwb-settings .cwb-switch[aria-checked="true"]::after { left: 19px; }
      .cwb-settings .cwb-switch:disabled { opacity: 0.45; cursor: not-allowed; }

      /* ── 学习看板（右侧栏标签页） ── */
      .cwb-board {
        height: 100%; overflow: auto; box-sizing: border-box; color: inherit;
        padding: 0; container-type: inline-size;
        background: linear-gradient(180deg, rgba(8,14,26,0.66), rgba(8,14,26,0.46));
      }
      .cwb-board * { box-sizing: border-box; }
      .cwb-board-inner { max-width: 1120px; margin: 0 auto; padding: 18px 22px 40px; }
      .cwb-board-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
      .cwb-board-title { margin: 0; font-size: 22px; line-height: 1.3; font-weight: 650; letter-spacing: 0.01em; }
      .cwb-board-sub { margin: 6px 0 0; font-size: 13px; opacity: 0.62; }
      .cwb-board-actions { display: flex; align-items: center; gap: 8px; flex: none; }
      .cwb-btn {
        font: inherit; font-size: 13px; padding: 6px 14px; border-radius: 8px; cursor: pointer;
        border: 1px solid rgba(127,127,127,0.32); background: transparent; color: inherit;
      }
      .cwb-btn:hover { background: rgba(127,127,127,0.10); }
      .cwb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .cwb-btn.primary { border-color: #4c8dff; background: #4c8dff; color: #fff; }
      .cwb-btn.primary:hover { background: #3f7ce8; }
      .cwb-hero {
        border: 1px solid rgba(127,127,127,0.20); border-radius: 14px; padding: 18px 20px;
        background:
          linear-gradient(135deg, rgba(76,141,255,0.16), rgba(76,141,255,0.03)),
          linear-gradient(135deg, rgba(20,34,58,0.72), rgba(12,22,38,0.52));
      }
      .cwb-hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
      .cwb-hero-date { font-size: 15px; font-weight: 600; }
      .cwb-hero-topic { margin-top: 6px; font-size: 13px; opacity: 0.72; max-width: 720px; }
      .cwb-hero-exam { text-align: right; flex: none; }
      .cwb-hero-exam b { font-size: 28px; line-height: 1; font-weight: 650; }
      .cwb-hero-exam span { display: block; margin-top: 5px; font-size: 12px; opacity: 0.6; }
      .cwb-tag {
        display: inline-block; font-size: 11px; line-height: 18px; padding: 0 8px; border-radius: 999px;
        border: 1px solid rgba(127,127,127,0.30); opacity: 0.9; white-space: nowrap;
      }
      .cwb-tag.blue { color: #3f7ce8; border-color: rgba(76,141,255,0.45); background: rgba(76,141,255,0.10); }
      .cwb-tag.red { color: #e5484d; border-color: rgba(229,72,77,0.45); background: rgba(229,72,77,0.10); }
      .cwb-tag.green { color: #17954a; border-color: rgba(34,197,94,0.45); background: rgba(34,197,94,0.10); }
      .cwb-tag.amber { color: #b45309; border-color: rgba(245,158,11,0.45); background: rgba(245,158,11,0.10); }
      .cwb-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
      @media (max-width: 820px) { .cwb-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      .cwb-kpi { box-sizing: border-box; border: 1px solid rgba(150,180,220,0.18); border-radius: 12px; padding: 13px 14px; background: rgba(12,22,38,0.52); min-width: 0; }
      .cwb-kpi-label { font-size: 12px; opacity: 0.62; }
      .cwb-kpi-value { margin-top: 4px; font-size: 26px; line-height: 1.15; font-weight: 650; font-variant-numeric: tabular-nums; }
      .cwb-kpi-value small { font-size: 13px; font-weight: 400; opacity: 0.6; margin-left: 3px; }
      .cwb-kpi-sub { margin-top: 4px; font-size: 11.5px; opacity: 0.62; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 14px; align-items: start; }
      @media (max-width: 940px) { .cwb-grid { grid-template-columns: 1fr; } }
      .cwb-card { box-sizing: border-box; border: 1px solid rgba(150,180,220,0.16); border-radius: 14px; padding: 16px 18px; background: rgba(12,22,38,0.46); min-width: 0; }
      .cwb-card.cwb-page-dark { border-color: rgba(150,180,220,0.20); background: linear-gradient(180deg, rgba(8,14,26,0.84), rgba(8,14,26,0.70)); }
      .cwb-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; row-gap: 4px; margin-bottom: 12px; }
      .cwb-card-actions { display: flex; align-items: center; gap: 4px; flex: none; margin-left: auto; }
      .cwb-card-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 9px; }
      .cwb-card-title { margin: 0; font-size: 15px; font-weight: 600; }
      .cwb-card-meta { font-size: 12px; opacity: 0.58; white-space: nowrap; }
      /* ── 可移动模块：编辑模式、拖动手柄与落点提示 ── */
      .cwb-layout-item { position: relative; min-width: 0; }
      .cwb-layout-item.is-editing { outline: 1px dashed rgba(76,141,255,0.42); outline-offset: 3px; border-radius: 10px; }
      .cwb-layout-item.is-dragging { opacity: 0.42; }
      .cwb-layout-item.is-drop-target { outline: 2px solid rgba(76,141,255,0.78); outline-offset: 3px; background: rgba(76,141,255,0.05); }
      .cwb-layout-handle { position: absolute; top: 5px; right: 5px; z-index: 40; width: 23px; height: 23px; padding: 0; border: 1px solid rgba(76,141,255,0.55); border-radius: 6px; background: rgba(8,14,26,0.9); color: #cfe0ff; font: 14px/21px ui-monospace, SFMono-Regular, Consolas, monospace; text-align: center; cursor: grab; box-shadow: 0 2px 8px rgba(0,0,0,0.28); user-select: none; }
      .cwb-layout-handle:hover { background: rgba(76,141,255,0.32); }
      .cwb-layout-handle:active { cursor: grabbing; }
      .cwb-layout-handle.is-left { left: 5px; right: auto; }
      .cwb-layout-hint { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 0 0 8px; padding: 6px 9px; border: 1px dashed rgba(76,141,255,0.32); border-radius: 8px; background: rgba(76,141,255,0.07); font-size: 10px; line-height: 1.55; opacity: 0.9; }
      .cwb-layout-hint b { font-weight: 600; color: #9fc1ff; }
      .cwb-layout-group.cwb-rl-top { display: flex; flex-direction: column; gap: 8px; }
      .cwb-daily-kpis > .cwb-layout-item > .cwb-daily-kpi { height: 100%; }
      .cwb-rl-stats > .cwb-layout-item > .cwb-rl-stat { height: 100%; }
      .cwb-rl-grid > .cwb-layout-item > .cwb-rl-card { height: 100%; }
      .cwb-rl-workspace > .cwb-layout-item { align-self: stretch; min-width: 0; }
      .cwb-rl-workspace > .cwb-layout-item > .cwb-rl-rail { position: sticky; top: 6px; }
      .cwb-rl-workspace-block { min-width: 0; }
      .cwb-layout-item.is-editing > .cwb-rl-workspace-block { padding-top: 24px; }
      .cwb-rl-tabs > .cwb-layout-item { flex: 1; min-width: 0; }
      .cwb-rl-tabs > .cwb-layout-item > .cwb-rl-tab { width: 100%; }
      .cwb-layout-item.is-editing .cwb-rl-order { display: none; }
      .cwb-kpis > .cwb-layout-item > .cwb-kpi { height: 100%; }
      .cwb-grid > .cwb-layout-item > .cwb-card { height: 100%; }
      .cwb-kpis-wrap, .cwb-grid-wrap { min-width: 0; }
      .cwb-layout-item.is-editing > .cwb-kpis-wrap,
      .cwb-layout-item.is-editing > .cwb-grid-wrap,
      .cwb-layout-item.is-editing > .cwb-daily-kpi-wrap,
      .cwb-layout-item.is-editing > .cwb-rl-stats-wrap,
      .cwb-layout-item.is-editing > .cwb-rl-tools-wrap,
      .cwb-layout-item.is-editing > .cwb-rl-tabs-wrap { padding-top: 24px; }
      .cwb-kpis > .cwb-layout-item.is-editing,
      .cwb-grid > .cwb-layout-item.is-editing { padding-top: 24px; }
      .cwb-kpis > .cwb-layout-item.is-editing > .cwb-layout-handle,
      .cwb-grid > .cwb-layout-item.is-editing > .cwb-layout-handle { top: 0; }
      .cwb-daily-layout > .cwb-layout-item.is-editing,
      .cwb-daily-kpis > .cwb-layout-item.is-editing,
      .cwb-rl-stats > .cwb-layout-item.is-editing,
      .cwb-rl-tools > .cwb-layout-item.is-editing,
      .cwb-rl-tabs > .cwb-layout-item.is-editing { padding-top: 24px; }
      .cwb-daily-layout > .cwb-layout-item.is-editing > .cwb-layout-handle,
      .cwb-daily-kpis > .cwb-layout-item.is-editing > .cwb-layout-handle,
      .cwb-rl-stats > .cwb-layout-item.is-editing > .cwb-layout-handle,
      .cwb-rl-tools > .cwb-layout-item.is-editing > .cwb-layout-handle,
      .cwb-rl-tabs > .cwb-layout-item.is-editing > .cwb-layout-handle { top: 0; }
      .cwb-bar { height: 7px; border-radius: 999px; background: rgba(127,127,127,0.18); overflow: hidden; }
      .cwb-bar > i { display: block; height: 100%; border-radius: inherit; background: #4c8dff; transition: width 0.2s ease; }
      .cwb-bar.green > i { background: #22c55e; }
      .cwb-bar.amber > i { background: #f59e0b; }
      .cwb-bar.red > i { background: #ef4444; }
      .cwb-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(127,127,127,0.14); min-width: 0; }
      .cwb-row:last-child { border-bottom: none; }
      .cwb-row-main { flex: 1; min-width: 0; }
      .cwb-row-title { font-size: 13.5px; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-row-sub { margin-top: 2px; font-size: 11.5px; opacity: 0.58; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-row-side { flex: none; font-size: 12px; opacity: 0.72; text-align: right; white-space: nowrap; }
      .cwb-ledger-all { margin-top: 10px; padding-top: 7px; border-top: 1px dashed rgba(127,127,127,0.22); }
      .cwb-ledger-all > summary { cursor: pointer; font-size: 11px; opacity: 0.62; list-style-position: inside; }
      .cwb-ledger-all > summary:hover { opacity: 0.9; color: #4c8dff; }
      .cwb-ledger-all[open] > summary { margin-bottom: 2px; }
      .cwb-empty { border: 1px dashed rgba(127,127,127,0.30); border-radius: 10px; padding: 14px; font-size: 12.5px; opacity: 0.66; line-height: 1.7; }
      .cwb-empty code { font-family: var(--ds-font-family-code, monospace); font-size: 11.5px; opacity: 0.9; }
      .cwb-warn { margin-top: 14px; border: 1px solid rgba(245,158,11,0.38); background: rgba(245,158,11,0.08); border-radius: 10px; padding: 10px 12px; font-size: 12.5px; color: #b45309; }
      .cwb-foot { margin-top: 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 12px; opacity: 0.58; }
      .cwb-btn-immersive { border-color: rgba(125,211,252,0.38); background: rgba(56,189,248,0.08); color: #cbeaff; }
      .cwb-btn-immersive:hover { background: rgba(56,189,248,0.16); border-color: rgba(125,211,252,0.62); }

      /* ── 沉浸学习：Study With Me 看板（电脑 / 平板自适应） ── */
      .cwb-imm {
        --imm-bg: #06101b;
        --imm-ink: #edf7ff;
        --imm-muted: rgba(225,241,255,0.56);
        --imm-faint: rgba(225,241,255,0.32);
        --imm-line: rgba(183,219,255,0.14);
        --imm-card: rgba(8,20,32,0.52);
        --imm-card-strong: rgba(8,20,32,0.78);
        --imm-accent: #f0b66f;
        --imm-accent-soft: rgba(240,182,111,0.14);
        --imm-accent-2: #88d4c5;
        --imm-on-accent: #1b1208;
        --imm-ring-track: rgba(220,240,255,0.12);
        --imm-shadow: 0 18px 60px rgba(0,0,0,0.24);
        --imm-clock-shadow: 0 0 90px rgba(96,165,250,0.22);
        --imm-wall:
          radial-gradient(50% 44% at 10% 92%, rgba(240,182,111,0.15), transparent 70%),
          radial-gradient(48% 44% at 16% 18%, rgba(45,104,160,0.36), transparent 66%),
          radial-gradient(38% 36% at 84% 16%, rgba(240,182,111,0.12), transparent 70%),
          radial-gradient(52% 46% at 54% 96%, rgba(24,120,110,0.20), transparent 70%),
          linear-gradient(180deg, #050d17 0%, #071522 44%, #0a1a26 72%, #06101a 100%);
        --imm-aurora:
          radial-gradient(30% 28% at 24% 78%, rgba(240,182,111,0.10), transparent 72%),
          radial-gradient(32% 30% at 30% 32%, rgba(70,164,210,0.18), transparent 70%),
          radial-gradient(28% 28% at 72% 58%, rgba(240,182,111,0.12), transparent 72%);
        --imm-texture: radial-gradient(rgba(255,255,255,0.08) 0.6px, transparent 0.7px);
        position: fixed; inset: 0; z-index: 99990; overflow: hidden; isolation: isolate;
        background: var(--imm-bg); color: var(--imm-ink);
        font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
        -webkit-font-smoothing: antialiased; animation: cwb-imm-in 0.45s ease both;
      }
      .cwb-imm[data-theme="paper"] {
        --imm-bg: #f3eadc;
        --imm-ink: #2f2923;
        --imm-muted: rgba(47,41,35,0.58);
        --imm-faint: rgba(47,41,35,0.34);
        --imm-line: rgba(70,55,40,0.14);
        --imm-card: rgba(255,252,246,0.55);
        --imm-card-strong: rgba(255,252,246,0.78);
        --imm-accent: #b86f4a;
        --imm-accent-soft: rgba(184,111,74,0.12);
        --imm-accent-2: #708b78;
        --imm-on-accent: #fff9f2;
        --imm-ring-track: rgba(70,55,40,0.12);
        --imm-shadow: 0 18px 60px rgba(91,71,49,0.12);
        --imm-clock-shadow: 0 10px 60px rgba(160,119,78,0.16);
        --imm-wall:
          radial-gradient(50% 44% at 18% 14%, rgba(255,255,255,0.84), transparent 68%),
          radial-gradient(42% 38% at 84% 18%, rgba(216,176,140,0.30), transparent 70%),
          radial-gradient(60% 50% at 50% 96%, rgba(190,203,178,0.24), transparent 70%),
          linear-gradient(180deg, #f7f0e5 0%, #f2e7d7 48%, #eaddca 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(255,255,255,0.55), transparent 70%),
          radial-gradient(26% 26% at 74% 60%, rgba(216,176,140,0.18), transparent 72%);
        --imm-texture: radial-gradient(rgba(90,70,50,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="mist"] {
        --imm-bg: #e1ebef;
        --imm-ink: #203740;
        --imm-muted: rgba(32,55,64,0.58);
        --imm-faint: rgba(32,55,64,0.32);
        --imm-line: rgba(40,80,90,0.14);
        --imm-card: rgba(255,255,255,0.52);
        --imm-card-strong: rgba(255,255,255,0.72);
        --imm-accent: #4e7f86;
        --imm-accent-soft: rgba(78,127,134,0.13);
        --imm-accent-2: #b37c58;
        --imm-on-accent: #f6ffff;
        --imm-ring-track: rgba(40,80,90,0.12);
        --imm-shadow: 0 18px 60px rgba(55,84,92,0.12);
        --imm-clock-shadow: 0 10px 60px rgba(73,113,124,0.16);
        --imm-wall:
          radial-gradient(52% 44% at 16% 16%, rgba(255,255,255,0.88), transparent 70%),
          radial-gradient(40% 36% at 82% 20%, rgba(150,192,204,0.34), transparent 72%),
          radial-gradient(56% 50% at 50% 96%, rgba(206,186,164,0.24), transparent 72%),
          linear-gradient(180deg, #eaf1f3 0%, #dfeaee 46%, #d3e1e6 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 26% 30%, rgba(255,255,255,0.62), transparent 70%),
          radial-gradient(28% 28% at 74% 58%, rgba(150,192,204,0.22), transparent 72%);
        --imm-texture: radial-gradient(rgba(40,80,90,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="forest"] {
        --imm-bg: #e8efe2;
        --imm-ink: #23392c;
        --imm-muted: rgba(35,57,44,0.58);
        --imm-faint: rgba(35,57,44,0.32);
        --imm-line: rgba(50,80,60,0.13);
        --imm-card: rgba(255,253,247,0.52);
        --imm-card-strong: rgba(255,253,247,0.76);
        --imm-accent: #5f8f68;
        --imm-accent-soft: rgba(95,143,104,0.14);
        --imm-accent-2: #c39158;
        --imm-on-accent: #f9fff8;
        --imm-ring-track: rgba(50,80,60,0.12);
        --imm-shadow: 0 18px 60px rgba(55,78,60,0.12);
        --imm-clock-shadow: 0 10px 60px rgba(90,130,90,0.16);
        --imm-wall:
          radial-gradient(46% 40% at 22% 10%, rgba(255,255,255,0.90), transparent 64%),
          radial-gradient(42% 38% at 78% 18%, rgba(250,235,180,0.38), transparent 68%),
          radial-gradient(60% 50% at 50% 96%, rgba(90,130,95,0.30), transparent 70%),
          linear-gradient(180deg, #f1f5e8 0%, #e4eddc 44%, #cdddc9 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(255,255,255,0.58), transparent 70%),
          radial-gradient(26% 26% at 74% 58%, rgba(190,220,170,0.20), transparent 72%);
        --imm-texture: radial-gradient(rgba(40,70,45,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="sakura"] {
        --imm-bg: #f7e8ec;
        --imm-ink: #46303a;
        --imm-muted: rgba(70,48,58,0.58);
        --imm-faint: rgba(70,48,58,0.32);
        --imm-line: rgba(100,60,75,0.13);
        --imm-card: rgba(255,250,252,0.55);
        --imm-card-strong: rgba(255,250,252,0.78);
        --imm-accent: #cf7894;
        --imm-accent-soft: rgba(207,120,148,0.14);
        --imm-accent-2: #8d9cc9;
        --imm-on-accent: #fff9fb;
        --imm-ring-track: rgba(100,60,75,0.12);
        --imm-shadow: 0 18px 60px rgba(105,70,82,0.12);
        --imm-clock-shadow: 0 10px 60px rgba(180,120,145,0.16);
        --imm-wall:
          radial-gradient(46% 40% at 20% 12%, rgba(255,255,255,0.92), transparent 66%),
          radial-gradient(42% 38% at 78% 16%, rgba(255,214,224,0.42), transparent 70%),
          radial-gradient(60% 50% at 50% 96%, rgba(190,160,210,0.26), transparent 70%),
          linear-gradient(180deg, #fbf1f0 0%, #f4e2e6 46%, #ead6df 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(255,255,255,0.62), transparent 70%),
          radial-gradient(26% 26% at 74% 58%, rgba(225,175,195,0.20), transparent 72%);
        --imm-texture: radial-gradient(rgba(100,60,75,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="anime"] {
        --imm-bg: #11142b;
        --imm-ink: #f5f3ff;
        --imm-muted: rgba(235,236,255,0.62);
        --imm-faint: rgba(235,236,255,0.34);
        --imm-line: rgba(210,210,255,0.14);
        --imm-card: rgba(19,22,44,0.50);
        --imm-card-strong: rgba(19,22,44,0.76);
        --imm-accent: #ffb27a;
        --imm-accent-soft: rgba(255,178,122,0.15);
        --imm-accent-2: #8bb7ff;
        --imm-on-accent: #26160a;
        --imm-ring-track: rgba(230,230,255,0.12);
        --imm-shadow: 0 18px 60px rgba(0,0,0,0.28);
        --imm-clock-shadow: 0 0 90px rgba(150,170,255,0.25);
        --imm-wall:
          radial-gradient(50% 40% at 60% 86%, rgba(255,145,90,0.48), transparent 70%),
          radial-gradient(40% 34% at 80% 20%, rgba(140,120,255,0.28), transparent 70%),
          radial-gradient(58% 46% at 20% 50%, rgba(80,110,210,0.18), transparent 70%),
          linear-gradient(180deg, #0a0d20 0%, #181b3f 42%, #3b2d56 66%, #6d4058 84%, #b7665b 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 70%, rgba(255,140,90,0.14), transparent 72%),
          radial-gradient(28% 28% at 74% 38%, rgba(145,130,255,0.18), transparent 72%);
        --imm-texture: radial-gradient(rgba(230,230,255,0.08) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="ocean"] {
        --imm-bg: #dfeef0;
        --imm-ink: #1f3c44;
        --imm-muted: rgba(31,60,68,0.58);
        --imm-faint: rgba(31,60,68,0.32);
        --imm-line: rgba(35,85,95,0.14);
        --imm-card: rgba(255,255,255,0.50);
        --imm-card-strong: rgba(255,255,255,0.74);
        --imm-accent: #e39a69;
        --imm-accent-soft: rgba(227,154,105,0.14);
        --imm-accent-2: #4f9aa8;
        --imm-on-accent: #fffaf4;
        --imm-ring-track: rgba(35,85,95,0.12);
        --imm-shadow: 0 18px 60px rgba(45,90,100,0.12);
        --imm-clock-shadow: 0 10px 60px rgba(90,150,160,0.18);
        --imm-wall:
          radial-gradient(46% 40% at 72% 48%, rgba(255,214,175,0.52), transparent 68%),
          radial-gradient(40% 34% at 20% 14%, rgba(255,255,255,0.84), transparent 70%),
          radial-gradient(60% 46% at 50% 96%, rgba(70,140,150,0.30), transparent 72%),
          linear-gradient(180deg, #eaf4f2 0%, #d7e8e7 48%, #bcd8d8 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(255,255,255,0.55), transparent 70%),
          radial-gradient(28% 28% at 74% 58%, rgba(255,200,160,0.18), transparent 72%);
        --imm-texture: radial-gradient(rgba(35,85,95,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="starry"] {
        --imm-bg: #070c1a;
        --imm-ink: #eef4ff;
        --imm-muted: rgba(225,235,255,0.58);
        --imm-faint: rgba(225,235,255,0.32);
        --imm-line: rgba(190,210,255,0.14);
        --imm-card: rgba(12,20,38,0.48);
        --imm-card-strong: rgba(12,20,38,0.76);
        --imm-accent: #f2cf91;
        --imm-accent-soft: rgba(242,207,145,0.14);
        --imm-accent-2: #8db7ff;
        --imm-on-accent: #1b1409;
        --imm-ring-track: rgba(200,220,255,0.12);
        --imm-shadow: 0 18px 60px rgba(0,0,0,0.26);
        --imm-clock-shadow: 0 0 90px rgba(110,150,255,0.24);
        --imm-wall:
          radial-gradient(42% 36% at 22% 30%, rgba(100,90,190,0.24), transparent 70%),
          radial-gradient(46% 40% at 80% 70%, rgba(50,110,190,0.20), transparent 72%),
          radial-gradient(34% 28% at 50% 8%, rgba(80,100,180,0.20), transparent 70%),
          linear-gradient(180deg, #050914 0%, #0a1426 46%, #111b31 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(110,130,230,0.16), transparent 72%),
          radial-gradient(28% 28% at 74% 58%, rgba(80,150,220,0.14), transparent 72%);
        --imm-texture: radial-gradient(rgba(220,235,255,0.08) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="shinkai-sky"] {
        --imm-bg: #8ecbe8;
        --imm-ink: #10324a;
        --imm-muted: rgba(16,50,74,0.62);
        --imm-faint: rgba(16,50,74,0.38);
        --imm-line: rgba(24,80,120,0.16);
        --imm-card: rgba(255,255,255,0.48);
        --imm-card-strong: rgba(255,255,255,0.72);
        --imm-accent: #f07a4f;
        --imm-accent-soft: rgba(240,122,79,0.16);
        --imm-accent-2: #2b7fc4;
        --imm-on-accent: #fff9f3;
        --imm-ring-track: rgba(24,80,120,0.14);
        --imm-shadow: 0 18px 60px rgba(30,90,130,0.16);
        --imm-clock-shadow: 0 10px 60px rgba(255,255,255,0.35);
        --imm-wall:
          radial-gradient(50% 38% at 18% 8%, rgba(255,255,255,0.85), transparent 68%),
          radial-gradient(36% 32% at 82% 12%, rgba(255,240,200,0.50), transparent 70%),
          radial-gradient(60% 40% at 50% 100%, rgba(40,120,170,0.35), transparent 72%),
          linear-gradient(180deg, #5fb5dd 0%, #8fd0ea 38%, #c8e9f2 68%, #eaf6f4 100%);
        --imm-aurora:
          radial-gradient(30% 26% at 24% 28%, rgba(255,255,255,0.50), transparent 72%),
          radial-gradient(26% 24% at 76% 60%, rgba(255,220,170,0.20), transparent 72%);
        --imm-texture: radial-gradient(rgba(20,60,90,0.06) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="shinkai-rain"] {
        --imm-bg: #080d1c;
        --imm-ink: #f2f7ff;
        --imm-muted: rgba(220,235,255,0.60);
        --imm-faint: rgba(220,235,255,0.34);
        --imm-line: rgba(150,200,255,0.16);
        --imm-card: rgba(10,18,38,0.54);
        --imm-card-strong: rgba(10,18,38,0.80);
        --imm-accent: #ff7fa8;
        --imm-accent-soft: rgba(255,127,168,0.16);
        --imm-accent-2: #62d9ff;
        --imm-on-accent: #25101a;
        --imm-ring-track: rgba(180,220,255,0.12);
        --imm-shadow: 0 18px 60px rgba(0,0,0,0.35);
        --imm-clock-shadow: 0 0 90px rgba(255,120,180,0.22);
        --imm-wall:
          radial-gradient(46% 40% at 72% 78%, rgba(255,90,150,0.28), transparent 70%),
          radial-gradient(40% 36% at 22% 24%, rgba(60,140,255,0.22), transparent 72%),
          radial-gradient(34% 30% at 82% 18%, rgba(90,220,255,0.18), transparent 70%),
          linear-gradient(180deg, #060a16 0%, #0b1430 44%, #1a2048 66%, #2a1d38 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 70%, rgba(255,90,150,0.14), transparent 72%),
          radial-gradient(28% 28% at 74% 38%, rgba(70,180,255,0.16), transparent 72%);
        --imm-texture: radial-gradient(rgba(200,230,255,0.08) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="ghibli-meadow"] {
        --imm-bg: #cfe7eb;
        --imm-ink: #20382c;
        --imm-muted: rgba(32,56,44,0.60);
        --imm-faint: rgba(32,56,44,0.36);
        --imm-line: rgba(50,90,60,0.16);
        --imm-card: rgba(255,253,244,0.52);
        --imm-card-strong: rgba(255,253,244,0.76);
        --imm-accent: #d18445;
        --imm-accent-soft: rgba(209,132,69,0.15);
        --imm-accent-2: #4d8d5c;
        --imm-on-accent: #fffaf0;
        --imm-ring-track: rgba(50,90,60,0.13);
        --imm-shadow: 0 18px 60px rgba(55,85,55,0.15);
        --imm-clock-shadow: 0 10px 60px rgba(255,235,190,0.40);
        --imm-wall:
          radial-gradient(44% 38% at 22% 10%, rgba(255,255,255,0.28), transparent 66%),
          radial-gradient(40% 34% at 78% 16%, rgba(255,244,190,0.22), transparent 70%),
          radial-gradient(62% 48% at 50% 100%, rgba(80,130,80,0.35), transparent 72%),
          linear-gradient(180deg, #6cb9dc 0%, #9fd9e8 30%, #e2efd9 58%, #a6c97f 100%);
        --imm-aurora:
          radial-gradient(30% 28% at 28% 30%, rgba(255,255,255,0.25), transparent 70%),
          radial-gradient(28% 26% at 74% 62%, rgba(190,220,150,0.24), transparent 72%);
        --imm-texture: radial-gradient(rgba(40,80,45,0.06) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="ghibli-dusk"] {
        --imm-bg: #f3c3a3;
        --imm-ink: #3d2a2b;
        --imm-muted: rgba(61,42,43,0.60);
        --imm-faint: rgba(61,42,43,0.36);
        --imm-line: rgba(100,60,50,0.15);
        --imm-card: rgba(255,248,238,0.52);
        --imm-card-strong: rgba(255,248,238,0.76);
        --imm-accent: #c9644b;
        --imm-accent-soft: rgba(201,100,75,0.14);
        --imm-accent-2: #4d7f78;
        --imm-on-accent: #fff8f1;
        --imm-ring-track: rgba(100,60,50,0.12);
        --imm-shadow: 0 18px 60px rgba(100,60,50,0.16);
        --imm-clock-shadow: 0 10px 60px rgba(255,180,120,0.30);
        --imm-wall:
          radial-gradient(50% 40% at 70% 48%, rgba(255,190,120,0.55), transparent 70%),
          radial-gradient(42% 36% at 20% 12%, rgba(255,230,200,0.65), transparent 70%),
          radial-gradient(60% 46% at 50% 100%, rgba(70,110,90,0.35), transparent 72%),
          linear-gradient(180deg, #f7d7b8 0%, #f4b99a 42%, #d98a7c 68%, #7f6f72 100%);
        --imm-aurora:
          radial-gradient(30% 30% at 28% 30%, rgba(255,240,210,0.35), transparent 72%),
          radial-gradient(28% 28% at 74% 58%, rgba(255,150,100,0.22), transparent 72%);
        --imm-texture: radial-gradient(rgba(90,50,40,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="seaside-town"] {
        --imm-bg: #4fa8d5;
        --imm-ink: #12384a;
        --imm-muted: rgba(18,56,74,0.62);
        --imm-faint: rgba(18,56,74,0.38);
        --imm-line: rgba(22,75,98,0.16);
        --imm-card: rgba(255,252,244,0.50);
        --imm-card-strong: rgba(255,252,244,0.76);
        --imm-accent: #d86943;
        --imm-accent-soft: rgba(216,105,67,0.16);
        --imm-accent-2: #1e8fa9;
        --imm-on-accent: #fffaf4;
        --imm-ring-track: rgba(22,75,98,0.14);
        --imm-shadow: 0 18px 60px rgba(24,78,105,0.18);
        --imm-clock-shadow: 0 10px 60px rgba(255,255,255,0.36);
        --imm-wall:
          radial-gradient(46% 34% at 16% 4%, rgba(255,255,255,0.90), transparent 66%),
          radial-gradient(40% 32% at 84% 10%, rgba(255,246,218,0.52), transparent 70%),
          radial-gradient(64% 46% at 50% 100%, rgba(38,140,170,0.40), transparent 72%),
          linear-gradient(180deg, #1f74c2 0%, #3c99d2 34%, #8ed6ed 64%, #eaf6f2 100%);
        --imm-aurora:
          radial-gradient(30% 26% at 24% 24%, rgba(255,255,255,0.48), transparent 72%),
          radial-gradient(26% 24% at 76% 62%, rgba(255,232,186,0.18), transparent 72%);
        --imm-texture: radial-gradient(rgba(20,70,95,0.06) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="water-train"] {
        --imm-bg: #8bd4e5;
        --imm-ink: #123b4d;
        --imm-muted: rgba(18,59,77,0.62);
        --imm-faint: rgba(18,59,77,0.38);
        --imm-line: rgba(24,78,98,0.16);
        --imm-card: rgba(255,253,246,0.50);
        --imm-card-strong: rgba(255,253,246,0.76);
        --imm-accent: #d77f4e;
        --imm-accent-soft: rgba(215,127,78,0.16);
        --imm-accent-2: #2f83b9;
        --imm-on-accent: #fffaf4;
        --imm-ring-track: rgba(24,78,98,0.14);
        --imm-shadow: 0 18px 60px rgba(24,80,100,0.18);
        --imm-clock-shadow: 0 10px 60px rgba(255,255,255,0.34);
        --imm-wall:
          radial-gradient(50% 36% at 70% 6%, rgba(255,255,255,0.90), transparent 68%),
          radial-gradient(40% 34% at 18% 16%, rgba(255,250,230,0.54), transparent 70%),
          radial-gradient(62% 48% at 50% 100%, rgba(35,135,150,0.40), transparent 72%),
          linear-gradient(180deg, #3f9ccc 0%, #8fd7e7 42%, #e9f5ec 66%, #91cbb8 100%);
        --imm-aurora:
          radial-gradient(30% 28% at 26% 28%, rgba(255,255,255,0.44), transparent 72%),
          radial-gradient(28% 26% at 74% 60%, rgba(190,235,220,0.20), transparent 72%);
        --imm-texture: radial-gradient(rgba(20,70,85,0.06) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="aurora-snow"] {
        --imm-bg: #07142b;
        --imm-ink: #eef6ff;
        --imm-muted: rgba(226,240,255,0.68);
        --imm-faint: rgba(226,240,255,0.42);
        --imm-line: rgba(160,220,255,0.18);
        --imm-card: rgba(10,26,52,0.46);
        --imm-card-strong: rgba(14,34,66,0.72);
        --imm-accent: #5eead4;
        --imm-accent-soft: rgba(94,234,212,0.18);
        --imm-accent-2: #93c5fd;
        --imm-on-accent: #06231f;
        --imm-ring-track: rgba(160,220,255,0.14);
        --imm-shadow: 0 18px 60px rgba(2,10,26,0.42);
        --imm-clock-shadow: 0 10px 60px rgba(94,234,212,0.22);
        --imm-wall:
          radial-gradient(46% 34% at 24% 26%, rgba(94,234,212,0.46), transparent 70%),
          radial-gradient(38% 30% at 60% 18%, rgba(129,140,248,0.34), transparent 72%),
          radial-gradient(50% 34% at 84% 38%, rgba(56,189,248,0.22), transparent 72%),
          radial-gradient(60% 44% at 50% 100%, rgba(112,150,210,0.34), transparent 74%),
          linear-gradient(180deg, #04091a 0%, #0a1a3a 36%, #123259 62%, #dbe8f7 100%);
        --imm-aurora:
          linear-gradient(104deg, transparent 10%, rgba(94,234,212,0.30) 28%, rgba(129,140,248,0.22) 45%, rgba(56,189,248,0.16) 60%, transparent 80%),
          radial-gradient(44% 30% at 26% 28%, rgba(94,234,212,0.42), transparent 72%),
          radial-gradient(36% 26% at 52% 16%, rgba(129,140,248,0.34), transparent 72%),
          radial-gradient(30% 26% at 78% 40%, rgba(56,189,248,0.24), transparent 72%);
        --imm-texture: radial-gradient(rgba(255,255,255,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm[data-theme="wheat-dusk"] {
        --imm-bg: #f0b45c;
        --imm-ink: #3b2414;
        --imm-muted: rgba(59,36,20,0.66);
        --imm-faint: rgba(59,36,20,0.40);
        --imm-line: rgba(110,66,30,0.18);
        --imm-card: rgba(255,246,226,0.48);
        --imm-card-strong: rgba(255,248,232,0.76);
        --imm-accent: #b85a26;
        --imm-accent-soft: rgba(184,90,38,0.16);
        --imm-accent-2: #6d7c3e;
        --imm-on-accent: #fffaf0;
        --imm-ring-track: rgba(110,66,30,0.14);
        --imm-shadow: 0 18px 60px rgba(110,66,25,0.20);
        --imm-clock-shadow: 0 10px 60px rgba(255,196,110,0.44);
        --imm-wall:
          radial-gradient(50% 40% at 68% 52%, rgba(255,204,110,0.70), transparent 70%),
          radial-gradient(42% 32% at 18% 14%, rgba(255,226,180,0.52), transparent 70%),
          radial-gradient(64% 44% at 50% 100%, rgba(168,112,36,0.52), transparent 72%),
          linear-gradient(180deg, #f6d79e 0%, #f1ba68 30%, #e6934c 56%, #c1763b 78%, #6f4e2c 100%);
        --imm-aurora:
          radial-gradient(30% 28% at 68% 50%, rgba(255,236,190,0.40), transparent 72%),
          radial-gradient(28% 26% at 22% 28%, rgba(255,214,160,0.24), transparent 72%);
        --imm-texture: radial-gradient(rgba(110,60,20,0.07) 0.6px, transparent 0.7px);
      }
      .cwb-imm-wall {
        position: absolute; inset: -12%; z-index: 0; pointer-events: none;
        background: var(--imm-wall); background-size: 100% 220%;
        animation: cwb-imm-scroll 52s linear infinite, cwb-imm-breathe 14s ease-in-out infinite alternate;
      }
      .cwb-imm-wall::before {
        content: ""; position: absolute; inset: -18%;
        background: var(--imm-aurora); filter: blur(40px);
        animation: cwb-imm-aurora 28s ease-in-out infinite alternate;
      }
      .cwb-imm-wall::after {
        content: ""; position: absolute; inset: 0; opacity: 0.6;
        background-image: var(--imm-texture); background-size: 5px 5px;
        -webkit-mask-image: radial-gradient(circle at 50% 42%, #000 0%, transparent 74%);
        mask-image: radial-gradient(circle at 50% 42%, #000 0%, transparent 74%);
        animation: cwb-imm-grid 32s linear infinite;
      }
      .cwb-imm-scene {
        position: absolute; inset: 0; z-index: 1; pointer-events: none; overflow: hidden;
      }
      .cwb-imm-scene > i, .cwb-imm-particles, .cwb-imm-particles i { position: absolute; opacity: 0; }
      .cwb-imm-sun, .cwb-imm-moon { border-radius: 50%; corner-shape: round; }
      .cwb-imm-sun {
        right: 12%; top: 8%; width: 160px; height: 160px;
        background: radial-gradient(circle at 42% 42%, #fff9e6 0 8%, #ffe6b0 26%, rgba(255,205,140,0.45) 50%, transparent 70%);
        filter: blur(2px); box-shadow: 0 0 120px rgba(255,215,150,0.24);
      }
      .cwb-imm-moon {
        right: 15%; top: 12%; width: 94px; height: 94px;
        background:
          radial-gradient(circle at 34% 62%, rgba(191,170,134,0.34) 0 4%, rgba(191,170,134,0.10) 5%, transparent 8%),
          radial-gradient(circle at 43% 37%, rgba(255,255,248,0.96) 0 28%, transparent 43%),
          radial-gradient(circle at 36% 34%, #fffdf3 0 42%, #efe3c9 68%, #d5c3a1 100%);
        -webkit-mask: radial-gradient(circle at 67% 33%, transparent 0 48%, #000 49%);
        mask: radial-gradient(circle at 67% 33%, transparent 0 48%, #000 49%);
        filter: drop-shadow(0 0 22px rgba(255,240,190,0.30)) drop-shadow(0 0 48px rgba(255,216,150,0.12));
      }
      .cwb-imm-moon::after { display: none; }
      .cwb-imm-cloud {
        width: 220px; height: 64px; border-radius: 999px; filter: blur(18px);
      }
      .cwb-imm-cloud::before, .cwb-imm-cloud::after {
        content: ""; position: absolute; border-radius: 50%; background: inherit;
      }
      .cwb-imm-cloud::before { width: 58%; height: 180%; left: 8%; top: -70%; }
      .cwb-imm-cloud::after { width: 46%; height: 160%; right: 6%; top: -50%; }
      .cwb-imm-hill {
        left: -8%; right: -8%; bottom: -6%; height: 38%;
        z-index: 2; transform-origin: bottom center;
      }
      .cwb-imm-city {
        left: -4%; right: -4%; bottom: 10%; height: 24%; opacity: 0; z-index: 3;
        background: linear-gradient(180deg, rgba(90,120,145,0.65), rgba(45,70,90,0.85));
        transform-origin: bottom center;
      }
      .cwb-imm-city::before {
        content: ""; position: absolute; inset: 0; opacity: 0.45;
        background:
          repeating-linear-gradient(90deg, transparent 0 12px, rgba(255,210,150,0.55) 12px 14px, transparent 14px 26px),
          repeating-linear-gradient(180deg, transparent 0 10px, rgba(255,210,150,0.30) 10px 11px, transparent 11px 20px);
        -webkit-mask-image: linear-gradient(180deg, transparent 0 8%, #000 24%, #000 100%);
        mask-image: linear-gradient(180deg, transparent 0 8%, #000 24%, #000 100%);
      }
      .cwb-imm-sea {
        left: -8%; right: -8%; bottom: -6%; height: 34%; z-index: 4;
      }
      .cwb-imm-sea::before, .cwb-imm-sea::after {
        content: ""; position: absolute; inset: 18% 0 0;
        background: repeating-linear-gradient(0deg, transparent 0 22px, rgba(255,255,255,0.16) 22px 23px);
        opacity: 0.35; animation: cwb-imm-wave 12s linear infinite;
      }
      .cwb-imm-sea::after { top: 48%; opacity: 0.2; animation-duration: 18s; animation-direction: reverse; }
      .cwb-imm-shine {
        right: 20%; bottom: 3%; width: 22%; height: 36%;
        background: linear-gradient(180deg, rgba(255,230,190,0.52), transparent 76%);
        filter: blur(14px); transform: skewX(-8deg);
      }
      .cwb-imm-particles { inset: 0; opacity: 1; }
      .cwb-imm-particles i {
        left: var(--x); top: var(--y); width: var(--s); height: var(--s);
      }
      .cwb-imm-haze, .cwb-imm-weather, .cwb-imm-foreground, .cwb-imm-bokeh, .cwb-imm-birds, .cwb-imm-town, .cwb-imm-town2, .cwb-imm-train, .cwb-imm-train2 {
        position: absolute; opacity: 0; pointer-events: none;
      }
      .cwb-imm-haze {
        left: -6%; right: -6%; bottom: 12%; height: 24%; z-index: 2;
        filter: blur(14px);
      }
      .cwb-imm-weather { inset: -18% -10%; z-index: 2; mix-blend-mode: screen; }
      .cwb-imm-foreground { left: -4%; right: -4%; bottom: -2%; height: 24%; z-index: 5; }
      .cwb-imm-bokeh {
        left: 0; right: 0; bottom: 12%; height: 36%; z-index: 1;
        filter: blur(5px); mix-blend-mode: screen;
      }
      .cwb-imm-birds { left: 13%; top: 18%; width: 200px; height: 70px; z-index: 3; color: rgba(40,62,78,0.68); }
      .cwb-imm-birds i {
        position: absolute; width: 20px; height: 8px; border-top: 1.5px solid currentColor;
        border-radius: 50%; opacity: 0;
      }
      .cwb-imm-birds i:nth-child(1) { left: 0; top: 32px; transform: rotate(-9deg) scale(0.78); }
      .cwb-imm-birds i:nth-child(2) { left: 56px; top: 12px; transform: rotate(-4deg) scale(1.05); }
      .cwb-imm-birds i:nth-child(3) { left: 108px; top: 38px; transform: rotate(-11deg) scale(0.62); }
      .cwb-imm-birds i:nth-child(4) { left: 154px; top: 20px; transform: rotate(-2deg) scale(0.84); }
      .cwb-imm-scene::before {
        content: ""; position: absolute; inset: 0; z-index: 8; pointer-events: none;
        background: radial-gradient(ellipse at 50% 44%, transparent 38%, rgba(8,12,20,0.05) 62%, rgba(8,12,20,0.22) 100%);
        mix-blend-mode: multiply; opacity: 0.75;
      }
      .cwb-imm-scene::after {
        content: ""; position: absolute; inset: 0; z-index: 9; pointer-events: none; opacity: 0.05;
        background-image:
          radial-gradient(rgba(255,255,255,0.8) 0.5px, transparent 0.8px),
          radial-gradient(rgba(0,0,0,0.6) 0.5px, transparent 0.8px);
        background-size: 3px 3px, 5px 5px; background-position: 0 0, 1px 2px;
        mix-blend-mode: overlay;
      }

      .cwb-imm[data-theme="forest"] .cwb-imm-sun { opacity: 0.72; right: 29%; top: 8%; width: 130px; height: 130px; }
      .cwb-imm[data-theme="forest"] .cwb-imm-cloud.c1 {
        opacity: 0.42; top: 18%; left: 6%; background: rgba(255,255,255,0.55);
        animation: cwb-imm-cloud 70s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="forest"] .cwb-imm-cloud.c2 {
        opacity: 0.28; top: 12%; right: 18%; width: 190px;
        background: rgba(255,255,255,0.42);
        animation: cwb-imm-cloud 92s ease-in-out -20s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="forest"] .cwb-imm-hill.h1 {
        opacity: 0.5; height: 36%;
        clip-path: polygon(0 100%, 0 62%, 16% 44%, 29% 58%, 45% 30%, 60% 52%, 76% 35%, 100% 58%, 100% 100%);
        background: linear-gradient(180deg, rgba(150,185,150,0.55), rgba(85,125,95,0.65));
      }
      .cwb-imm[data-theme="forest"] .cwb-imm-hill.h2 {
        opacity: 0.6; height: 28%; bottom: -8%;
        clip-path: polygon(0 100%, 0 70%, 22% 48%, 38% 64%, 55% 40%, 72% 60%, 88% 46%, 100% 66%, 100% 100%);
        background: linear-gradient(180deg, #7fa07e, #4e735b);
      }
      .cwb-imm[data-theme="forest"] .cwb-imm-hill.h3 {
        opacity: 0.35; height: 20%; bottom: -8%;
        clip-path: polygon(0 100%, 0 76%, 18% 58%, 33% 72%, 52% 50%, 70% 68%, 86% 54%, 100% 72%, 100% 100%);
        background: #3f604c;
      }
      .cwb-imm[data-theme="forest"] .cwb-imm-particles i {
        opacity: 0.75; border-radius: 50%; background: #f8dc96; box-shadow: 0 0 10px #f8dc96;
        animation: cwb-imm-firefly var(--d) ease-in-out var(--delay) infinite;
      }

      .cwb-imm[data-theme="sakura"] .cwb-imm-sun { opacity: 0.66; right: 28%; top: 9%; width: 120px; height: 120px; }
      .cwb-imm[data-theme="sakura"] .cwb-imm-cloud.c1 {
        opacity: 0.38; top: 16%; left: 9%; background: rgba(255,255,255,0.62);
        animation: cwb-imm-cloud 76s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="sakura"] .cwb-imm-cloud.c2 {
        opacity: 0.24; top: 24%; right: 14%; width: 180px;
        background: rgba(255,230,236,0.58);
        animation: cwb-imm-cloud 96s ease-in-out -28s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="sakura"] .cwb-imm-hill.h1 {
        opacity: 0.38; height: 34%;
        clip-path: polygon(0 100%, 0 66%, 18% 48%, 34% 62%, 52% 38%, 70% 58%, 86% 44%, 100% 64%, 100% 100%);
        background: linear-gradient(180deg, rgba(210,170,190,0.50), rgba(160,125,150,0.52));
      }
      .cwb-imm[data-theme="sakura"] .cwb-imm-hill.h2 {
        opacity: 0.48; height: 24%; bottom: -8%;
        clip-path: polygon(0 100%, 0 72%, 24% 52%, 42% 68%, 60% 48%, 78% 66%, 100% 54%, 100% 100%);
        background: linear-gradient(180deg, #c7a3b5, #9c7f95);
      }
      .cwb-imm[data-theme="sakura"] .cwb-imm-particles i {
        opacity: 0.72; border-radius: 60% 40% 55% 45%; background: #f3a9bd;
        width: calc(var(--s) * 1.5); height: calc(var(--s) * 1.9);
        animation: cwb-imm-petal var(--d) linear var(--delay) infinite;
      }

      .cwb-imm[data-theme="anime"] .cwb-imm-sun {
        opacity: 0.8; right: 24%; top: 44%; width: 280px; height: 280px;
        background: radial-gradient(circle at 44% 44%, #fff0c9 0 8%, #ffb07a 34%, rgba(255,120,80,0.36) 58%, transparent 72%);
        box-shadow: 0 0 140px rgba(255,150,100,0.28);
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-cloud.c1 {
        opacity: 0.55; top: 24%; left: 7%; width: 280px; height: 76px;
        background: rgba(150,130,220,0.24); filter: blur(24px);
        animation: cwb-imm-cloud 84s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-cloud.c2 {
        opacity: 0.5; top: 36%; right: 4%; width: 320px; height: 82px;
        background: rgba(255,150,110,0.18); filter: blur(26px);
        animation: cwb-imm-cloud 104s ease-in-out -34s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-cloud.c3 {
        opacity: 0.3; top: 12%; left: 38%; width: 220px; height: 60px;
        background: rgba(180,175,255,0.19); filter: blur(22px);
        animation: cwb-imm-cloud 118s ease-in-out -52s infinite alternate;
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-hill.h1 {
        opacity: 0.72; height: 30%;
        clip-path: polygon(0 100%, 0 68%, 14% 52%, 28% 64%, 42% 38%, 58% 58%, 74% 42%, 88% 60%, 100% 48%, 100% 100%);
        background: linear-gradient(180deg, #44385f, #211e3a);
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-hill.h2 {
        opacity: 0.82; height: 22%; bottom: -8%;
        clip-path: polygon(0 100%, 0 74%, 20% 56%, 36% 70%, 54% 48%, 72% 66%, 88% 52%, 100% 70%, 100% 100%);
        background: #151528;
      }
      .cwb-imm[data-theme="anime"] .cwb-imm-particles i {
        opacity: 0.7; border-radius: 50%; background: #fff; box-shadow: 0 0 6px rgba(180,200,255,0.8);
        animation: cwb-imm-twinkle var(--d) ease-in-out var(--delay) infinite;
      }

      .cwb-imm[data-theme="ocean"] .cwb-imm-sun {
        opacity: 0.8; right: 28%; top: 33%; width: 170px; height: 170px;
        background: radial-gradient(circle at 48% 48%, #fff7df 0 10%, #ffe0a8 32%, rgba(255,185,120,0.42) 56%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 120px rgba(255,190,130,0.26);
      }
      .cwb-imm[data-theme="ocean"] .cwb-imm-cloud.c1 {
        opacity: 0.34; top: 14%; left: 8%; background: rgba(255,255,255,0.66);
        animation: cwb-imm-cloud 80s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="ocean"] .cwb-imm-cloud.c2 {
        opacity: 0.22; top: 22%; right: 12%; width: 190px;
        background: rgba(255,235,215,0.58);
        animation: cwb-imm-cloud 100s ease-in-out -22s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="ocean"] .cwb-imm-sea {
        opacity: 0.85;
        background: linear-gradient(180deg, rgba(255,220,180,0.30), rgba(67,135,145,0.55) 40%, #3f7f8a 100%);
      }
      .cwb-imm[data-theme="ocean"] .cwb-imm-shine { opacity: 0.75; }
      .cwb-imm[data-theme="ocean"] .cwb-imm-hill.h1,
      .cwb-imm[data-theme="ocean"] .cwb-imm-hill.h2 { opacity: 0; }

      .cwb-imm[data-theme="starry"] .cwb-imm-moon {
        opacity: 0.92; right: 24%; top: 8%; width: 74px; height: 74px;
        transform: none; -webkit-mask: none; mask: none;
        background:
          radial-gradient(ellipse 44% 30% at 36% 38%, rgba(165,144,111,0.16), rgba(165,144,111,0.05) 58%, transparent 74%),
          radial-gradient(ellipse 26% 20% at 63% 58%, rgba(165,144,111,0.13), transparent 72%),
          radial-gradient(circle at 72% 31%, rgba(165,144,111,0.09) 0 8%, transparent 15%),
          radial-gradient(circle at 48% 72%, rgba(165,144,111,0.10) 0 6%, transparent 12%),
          radial-gradient(circle at 28% 66%, rgba(165,144,111,0.07) 0 4%, transparent 8%),
          radial-gradient(circle at 38% 30%, #fffdf6 0 44%, #f7ecd7 72%, #e4d2b0 100%);
        box-shadow:
          inset -9px -7px 15px rgba(139,115,80,0.22),
          inset 5px 6px 12px rgba(255,255,255,0.24),
          0 0 2px rgba(255,250,235,0.9),
          0 0 24px 4px rgba(255,235,185,0.26),
          0 0 64px 18px rgba(198,190,255,0.10);
      }
      .cwb-imm[data-theme="starry"] .cwb-imm-hill.h1 {
        opacity: 0.86; height: 26%;
        clip-path: polygon(0 100%, 0 70%, 16% 52%, 30% 66%, 46% 40%, 62% 60%, 78% 46%, 92% 62%, 100% 54%, 100% 100%);
        background: linear-gradient(180deg, #111a2e, #070d18);
      }
      .cwb-imm[data-theme="starry"] .cwb-imm-hill.h2 {
        opacity: 0.9; height: 18%; bottom: -8%;
        clip-path: polygon(0 100%, 0 74%, 22% 56%, 38% 70%, 56% 50%, 74% 68%, 90% 54%, 100% 72%, 100% 100%);
        background: #050a13;
      }
      .cwb-imm[data-theme="starry"] .cwb-imm-particles i {
        opacity: 0.8; border-radius: 50%; background: #fff;
        box-shadow: 0 0 6px rgba(200,220,255,0.85);
        animation: cwb-imm-twinkle var(--d) ease-in-out var(--delay) infinite;
      }

      /* 新海诚式：通透晴空、巨大积云、远处城市与海面 */
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-sun {
        opacity: 0.55; right: 18%; top: 8%; width: 120px; height: 120px;
        background: radial-gradient(circle at 44% 44%, #fffef4 0 10%, #fff1c9 34%, rgba(255,236,190,0.34) 58%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 90px rgba(255,255,255,0.60);
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-cloud { filter: blur(7px); }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-cloud.c1 {
        opacity: 0.82; top: 6%; left: -2%; width: 420px; height: 100px;
        background: rgba(255,255,255,0.92);
        animation: cwb-imm-cloud 90s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-cloud.c2 {
        opacity: 0.72; top: 20%; right: -2%; width: 360px; height: 92px;
        background: rgba(255,255,255,0.82);
        animation: cwb-imm-cloud 112s ease-in-out -28s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-cloud.c3 {
        opacity: 0.50; top: 2%; left: 44%; width: 260px; height: 70px;
        background: rgba(255,255,255,0.72);
        animation: cwb-imm-cloud 130s ease-in-out -50s infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-hill.h1 {
        opacity: 0.40; height: 24%; bottom: 0;
        clip-path: polygon(0 100%, 0 64%, 16% 46%, 30% 58%, 46% 34%, 62% 54%, 78% 40%, 100% 58%, 100% 100%);
        background: linear-gradient(180deg, rgba(156,193,201,0.62), rgba(92,139,154,0.74));
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-hill.h2 {
        opacity: 0.55; height: 15%; bottom: -4%;
        clip-path: polygon(0 100%, 0 70%, 22% 50%, 40% 64%, 58% 42%, 76% 60%, 100% 50%, 100% 100%);
        background: linear-gradient(180deg, #6f9e9e, #4f7f83);
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-hill.h3 { opacity: 0; }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-city {
        opacity: 0.55; bottom: 10%; height: 21%;
        clip-path: polygon(0 100%, 0 62%, 4% 62%, 4% 48%, 8% 48%, 8% 58%, 12% 58%, 12% 36%, 17% 36%, 17% 54%, 22% 54%, 22% 44%, 27% 44%, 27% 60%, 33% 60%, 33% 30%, 37% 30%, 37% 50%, 42% 50%, 42% 40%, 48% 40%, 48% 58%, 54% 58%, 54% 34%, 59% 34%, 59% 52%, 64% 52%, 64% 46%, 69% 46%, 69% 60%, 75% 60%, 75% 38%, 80% 38%, 80% 54%, 86% 54%, 86% 44%, 91% 44%, 91% 60%, 96% 60%, 96% 50%, 100% 50%, 100% 100%);
        background: linear-gradient(180deg, rgba(124,162,184,0.72), rgba(62,98,126,0.88));
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-city::before { opacity: 0.18; }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-sea {
        opacity: 0.80; height: 17%; bottom: -6%;
        background: linear-gradient(180deg, rgba(255,255,255,0.55), rgba(88,168,196,0.86) 38%, #2d7fa2 100%);
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-shine {
        opacity: 0.45; right: 21%; bottom: 0; width: 13%; height: 20%;
        background: linear-gradient(180deg, rgba(255,245,210,0.70), transparent 76%);
        filter: blur(10px); transform: skewX(-10deg);
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-particles i {
        opacity: 0; border-radius: 50%; background: #fff;
        box-shadow: 0 0 8px rgba(255,255,255,0.90);
        animation: cwb-imm-drift calc(var(--d) * 1.4) linear var(--delay) infinite;
      }

      /* 新海诚式：雨夜霓虹、湿润街道与城市灯火 */
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-sun {
        opacity: 0.42; right: 18%; top: 30%; width: 250px; height: 250px;
        background: radial-gradient(circle at 50% 50%, rgba(255,150,190,0.55) 0 12%, rgba(255,90,150,0.24) 38%, transparent 70%);
        filter: blur(12px); box-shadow: 0 0 150px rgba(255,80,150,0.22);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-moon { opacity: 0; }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-cloud { filter: blur(30px); }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-cloud.c1 {
        opacity: 0.46; top: 5%; left: 4%; width: 320px; height: 86px;
        background: rgba(58,54,110,0.55);
        animation: cwb-imm-cloud 105s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-cloud.c2 {
        opacity: 0.38; top: 17%; right: 2%; width: 360px; height: 94px;
        background: rgba(92,58,110,0.48);
        animation: cwb-imm-cloud 125s ease-in-out -30s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-cloud.c3 {
        opacity: 0.28; top: 2%; left: 40%; width: 280px; height: 76px;
        background: rgba(48,76,130,0.42);
        animation: cwb-imm-cloud 145s ease-in-out -60s infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-hill.h1 {
        opacity: 0.82; height: 28%; bottom: 0;
        clip-path: polygon(0 100%, 0 66%, 15% 48%, 30% 62%, 46% 38%, 62% 58%, 78% 44%, 100% 62%, 100% 100%);
        background: linear-gradient(180deg, #18213f, #0a0f22);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-hill.h2 {
        opacity: 0.92; height: 18%; bottom: -8%;
        clip-path: polygon(0 100%, 0 72%, 20% 54%, 38% 68%, 56% 48%, 74% 66%, 90% 52%, 100% 70%, 100% 100%);
        background: #070b18;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-hill.h3 { opacity: 0; }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-city {
        opacity: 0.94; bottom: 8%; height: 30%;
        clip-path: polygon(0 100%, 0 58%, 5% 58%, 5% 40%, 9% 40%, 9% 54%, 14% 54%, 14% 26%, 19% 26%, 19% 48%, 24% 48%, 24% 36%, 29% 36%, 29% 56%, 35% 56%, 35% 18%, 40% 18%, 40% 44%, 45% 44%, 45% 32%, 51% 32%, 51% 52%, 57% 52%, 57% 22%, 62% 22%, 62% 46%, 68% 46%, 68% 38%, 73% 38%, 73% 56%, 79% 56%, 79% 28%, 84% 28%, 84% 48%, 90% 48%, 90% 36%, 95% 36%, 95% 54%, 100% 54%, 100% 100%);
        background: linear-gradient(180deg, #151d3a, #080c1a);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-city::before {
        opacity: 0.46;
        background:
          repeating-linear-gradient(90deg, transparent 0 16px, rgba(255,194,120,0.62) 16px 18px, transparent 18px 34px),
          repeating-linear-gradient(180deg, transparent 0 14px, rgba(255,194,120,0.26) 14px 15px, transparent 15px 30px);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-sea {
        opacity: 0.95; height: 32%; bottom: -8%;
        background: linear-gradient(180deg, rgba(255,120,180,0.26), rgba(28,38,74,0.86) 38%, #050812 100%);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-sea::before {
        opacity: 0.36;
        background: repeating-linear-gradient(0deg, transparent 0 16px, rgba(120,220,255,0.20) 16px 17px);
        animation-duration: 8s;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-sea::after {
        opacity: 0.30;
        background: repeating-linear-gradient(0deg, transparent 0 22px, rgba(255,120,180,0.18) 22px 23px);
        animation-duration: 11s;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-shine {
        opacity: 0.80; right: 25%; bottom: -2%; width: 10%; height: 38%;
        background: linear-gradient(180deg, rgba(255,120,180,0.55), rgba(80,220,255,0.18) 60%, transparent);
        filter: blur(18px); transform: skewX(-6deg);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-particles i {
        opacity: 0; width: 1px; height: calc(var(--s) * 7); border-radius: 999px;
        background: linear-gradient(180deg, transparent, rgba(190,225,255,0.70));
        animation: cwb-imm-rain calc(var(--d) * 0.8) linear var(--delay) infinite;
      }

      /* 宫崎骏式：夏日积云、手绘草坡与风 */
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-sun {
        opacity: 0.62; right: 16%; top: 6%; width: 140px; height: 140px;
        background: radial-gradient(circle at 44% 44%, #fffef0 0 10%, #ffefb8 36%, rgba(255,238,180,0.34) 58%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 110px rgba(255,245,200,0.52);
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-cloud { filter: blur(9px); }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-cloud.c1 {
        opacity: 0.62; top: 10%; left: -2%; width: 380px; height: 94px;
        background: rgba(255,255,255,0.95);
        animation: cwb-imm-cloud 120s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-cloud.c2 {
        opacity: 0.50; top: 22%; right: -4%; width: 330px; height: 86px;
        background: rgba(255,255,255,0.88);
        animation: cwb-imm-cloud 142s ease-in-out -34s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-cloud.c3 {
        opacity: 0.35; top: 5%; left: 48%; width: 240px; height: 68px;
        background: rgba(255,255,255,0.80);
        animation: cwb-imm-cloud 160s ease-in-out -58s infinite alternate;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-hill.h1 {
        opacity: 0.75; height: 34%; bottom: 0;
        clip-path: polygon(0 100%, 0 62%, 14% 48%, 28% 60%, 44% 34%, 60% 54%, 76% 40%, 90% 56%, 100% 46%, 100% 100%);
        background:
          repeating-linear-gradient(100deg, rgba(255,255,255,0.09) 0 2px, transparent 2px 8px),
          linear-gradient(180deg, #9fc46f, #6a9a50);
        filter: saturate(1.04);
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-hill.h2 {
        opacity: 0.90; height: 26%; bottom: -8%;
        clip-path: polygon(0 100%, 0 72%, 18% 54%, 34% 68%, 52% 46%, 70% 64%, 86% 50%, 100% 66%, 100% 100%);
        background:
          repeating-linear-gradient(100deg, rgba(255,255,255,0.10) 0 2px, transparent 2px 9px),
          linear-gradient(180deg, #6f9f52, #47763f);
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-hill.h3 {
        opacity: 0.95; height: 17%; bottom: -8%;
        clip-path: polygon(0 100%, 0 78%, 20% 60%, 38% 74%, 56% 54%, 74% 70%, 90% 58%, 100% 72%, 100% 100%);
        background: #345c34;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-city { opacity: 0; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-sea { opacity: 0; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-shine {
        opacity: 0.30; right: 11%; top: -6%; bottom: auto; width: 26%; height: 72%;
        background: linear-gradient(180deg, rgba(255,250,210,0.55), transparent 72%);
        filter: blur(16px); transform: skewX(-14deg); border-radius: 50%;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-particles i {
        opacity: 0; border-radius: 50%; background: #fff8d8;
        box-shadow: 0 0 8px rgba(255,245,180,0.82);
        animation: cwb-imm-drift calc(var(--d) * 1.6) ease-in-out var(--delay) infinite;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-particles i:nth-child(3n) { background: #ffd86b; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-particles i:nth-child(5n) { background: #fff; }

      /* 宫崎骏式：风之丘的暖色黄昏与层叠山脊 */
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-sun {
        opacity: 0.86; right: 22%; top: 45%; width: 220px; height: 220px;
        background: radial-gradient(circle at 46% 46%, #fff4cf 0 8%, #ffb36b 30%, rgba(255,120,70,0.40) 58%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 160px rgba(255,150,90,0.35);
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-moon { opacity: 0; }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-cloud { filter: blur(16px); }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-cloud.c1 {
        opacity: 0.56; top: 10%; left: 2%; width: 380px; height: 100px;
        background: rgba(255,220,190,0.58);
        animation: cwb-imm-cloud 110s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-cloud.c2 {
        opacity: 0.44; top: 24%; right: 4%; width: 320px; height: 90px;
        background: rgba(220,180,210,0.46);
        animation: cwb-imm-cloud 132s ease-in-out -38s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-cloud.c3 {
        opacity: 0.34; top: 4%; left: 46%; width: 260px; height: 70px;
        background: rgba(255,240,220,0.44);
        animation: cwb-imm-cloud 150s ease-in-out -64s infinite alternate;
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-hill.h1 {
        opacity: 0.72; height: 30%; bottom: 0;
        clip-path: polygon(0 100%, 0 60%, 15% 46%, 30% 58%, 46% 34%, 62% 54%, 78% 40%, 100% 58%, 100% 100%);
        background: linear-gradient(180deg, #6f7f5f, #47594b);
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-hill.h2 {
        opacity: 0.90; height: 22%; bottom: -8%;
        clip-path: polygon(0 100%, 0 72%, 20% 54%, 38% 68%, 56% 48%, 74% 66%, 90% 52%, 100% 70%, 100% 100%);
        background: linear-gradient(180deg, #3f5f55, #2a3f3a);
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-hill.h3 {
        opacity: 0.94; height: 14%; bottom: -8%;
        clip-path: polygon(0 100%, 0 78%, 22% 60%, 40% 74%, 58% 54%, 76% 70%, 92% 58%, 100% 72%, 100% 100%);
        background: #223936;
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-city { opacity: 0; }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-sea { opacity: 0; }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-shine {
        opacity: 0.42; right: 18%; bottom: 8%; width: 20%; height: 30%;
        background: linear-gradient(180deg, rgba(255,190,120,0.38), transparent 78%);
        filter: blur(20px); transform: skewX(-8deg);
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-particles i {
        opacity: 0; width: calc(var(--s) * 1.2); height: calc(var(--s) * 0.8);
        border-radius: 50%; background: rgba(255,245,220,0.92);
        box-shadow: 0 0 8px rgba(255,230,180,0.72);
        animation: cwb-imm-wind calc(var(--d) * 1.2) linear var(--delay) infinite;
      }

      /* 场景质感：光晕、雾带、飞鸟、草地与湿地反光 */
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-haze {
        opacity: 0.58; bottom: 13%; height: 20%;
        background: linear-gradient(180deg, transparent, rgba(255,255,255,0.68) 58%, rgba(225,245,250,0.12));
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-weather {
        opacity: 0.44;
        background: repeating-conic-gradient(from 202deg at 82% 6%, transparent 0deg 8deg, rgba(255,249,218,0.16) 8deg 10deg, transparent 10deg 18deg);
        filter: blur(8px);
        animation: cwb-imm-rays 26s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-birds {
        opacity: 0.58; animation: cwb-imm-birds 24s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-birds i { opacity: 0.72; }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-birds i:nth-child(2) { opacity: 0.58; }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-birds i:nth-child(4) { opacity: 0.50; }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-sun::after {
        content: ""; position: absolute; inset: -74%; border-radius: 50%; pointer-events: none;
        background:
          radial-gradient(circle at 62% 42%, rgba(255,255,255,0.46) 0 3%, transparent 4%),
          radial-gradient(circle at 36% 58%, rgba(255,236,188,0.34) 0 5%, transparent 6%),
          radial-gradient(circle at 52% 50%, rgba(255,220,170,0.22) 0 9%, transparent 10%);
        filter: blur(2px); mix-blend-mode: screen; opacity: 0.72;
      }
      .cwb-imm[data-theme="shinkai-sky"] .cwb-imm-shine { z-index: 5; }

      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-haze {
        opacity: 0.64; bottom: 1%; height: 30%;
        background: linear-gradient(180deg, transparent, rgba(255,96,160,0.22) 45%, rgba(24,42,88,0.44));
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-weather {
        opacity: 0.52;
        background: repeating-linear-gradient(102deg, transparent 0 11px, rgba(174,218,255,0.10) 11px 12px, transparent 12px 27px);
        filter: blur(0.5px);
        animation: cwb-imm-rainsheet 1.7s linear infinite;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-bokeh {
        opacity: 0.76;
        background:
          radial-gradient(circle at 12% 32%, rgba(255,120,180,0.52) 0 2px, transparent 3px),
          radial-gradient(circle at 31% 64%, rgba(92,220,255,0.44) 0 2.5px, transparent 3.5px),
          radial-gradient(circle at 47% 38%, rgba(255,196,120,0.38) 0 2px, transparent 3px),
          radial-gradient(circle at 63% 72%, rgba(255,116,168,0.36) 0 3px, transparent 4px),
          radial-gradient(circle at 82% 46%, rgba(128,200,255,0.40) 0 2px, transparent 3px),
          radial-gradient(circle at 93% 66%, rgba(255,150,190,0.30) 0 2.5px, transparent 3.5px);
        background-size: 210px 150px, 260px 180px, 170px 130px, 230px 160px, 190px 140px, 280px 190px;
        animation: cwb-imm-bokeh 11s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-city::after {
        content: ""; position: absolute; left: -2%; right: -2%; bottom: -14%; height: 34%;
        background:
          radial-gradient(ellipse at 28% 0%, rgba(255,90,160,0.28), transparent 62%),
          radial-gradient(ellipse at 70% 0%, rgba(70,220,255,0.22), transparent 62%);
        filter: blur(16px); mix-blend-mode: screen;
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-foreground {
        opacity: 0.82; height: 20%;
        background:
          repeating-linear-gradient(90deg, transparent 0 34px, rgba(9,13,26,0.78) 34px 37px, transparent 37px 70px),
          linear-gradient(180deg, transparent 0 28%, rgba(132,160,220,0.22) 28% 29%, transparent 29% 58%, rgba(7,10,20,0.86) 58% 100%);
        -webkit-mask-image: linear-gradient(180deg, transparent 0 24%, #000 58%);
        mask-image: linear-gradient(180deg, transparent 0 24%, #000 58%);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-foreground::before {
        content: ""; position: absolute; left: 8%; right: 8%; top: 29%; height: 1px;
        background: linear-gradient(90deg, transparent, rgba(255,120,180,0.75), rgba(90,220,255,0.65), transparent);
        box-shadow: 0 0 9px rgba(255,120,180,0.35);
      }
      .cwb-imm[data-theme="shinkai-rain"] .cwb-imm-shine { z-index: 5; }

      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-haze {
        opacity: 0.50; bottom: 15%; height: 18%;
        background: linear-gradient(180deg, transparent, rgba(255,255,255,0.34) 55%, rgba(180,220,230,0.08));
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-weather {
        opacity: 0.24;
        background: repeating-linear-gradient(100deg, transparent 0 20px, rgba(255,255,255,0.18) 20px 21px, transparent 21px 48px);
        filter: blur(1px);
        -webkit-mask-image: linear-gradient(180deg, transparent 15%, #000 45%, transparent 92%);
        mask-image: linear-gradient(180deg, transparent 15%, #000 45%, transparent 92%);
        animation: cwb-imm-windsheet 22s linear infinite;
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-birds { opacity: 0.42; color: rgba(48,74,64,0.72); transform: scale(0.82); }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-birds i { opacity: 0.62; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-birds i:nth-child(2) { opacity: 0.48; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-birds i:nth-child(4) { opacity: 0.40; }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-foreground {
        opacity: 0.95; height: 19%;
        background:
          repeating-linear-gradient(80deg, transparent 0 5px, rgba(31,70,32,0.58) 5px 6px, transparent 6px 12px),
          repeating-linear-gradient(99deg, transparent 0 9px, rgba(47,92,44,0.38) 9px 10px, transparent 10px 17px),
          linear-gradient(180deg, transparent 0, rgba(34,72,36,0.62) 44%, #1c4826 100%);
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 24%);
        mask-image: linear-gradient(180deg, transparent 0, #000 24%);
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-foreground::before {
        content: ""; position: absolute; inset: 0; opacity: 0.88;
        background:
          radial-gradient(circle at 8% 46%, #fff8d0 0 1.8px, transparent 2.4px),
          radial-gradient(circle at 16% 62%, #ffe17a 0 1.5px, transparent 2px),
          radial-gradient(circle at 23% 54%, #fffdf0 0 1.2px, transparent 1.8px),
          radial-gradient(circle at 32% 68%, #fff2a8 0 1.6px, transparent 2.2px),
          radial-gradient(circle at 41% 52%, #fffbe4 0 1.3px, transparent 1.9px),
          radial-gradient(circle at 49% 64%, #ffe17a 0 1.4px, transparent 2px),
          radial-gradient(circle at 58% 48%, #fff8d0 0 1.7px, transparent 2.3px),
          radial-gradient(circle at 67% 66%, #fffdf0 0 1.2px, transparent 1.8px),
          radial-gradient(circle at 76% 54%, #ffe98a 0 1.5px, transparent 2.1px),
          radial-gradient(circle at 86% 62%, #fff5c8 0 1.3px, transparent 1.9px),
          radial-gradient(circle at 94% 50%, #fffdf0 0 1.6px, transparent 2.2px);
      }
      .cwb-imm[data-theme="ghibli-meadow"] .cwb-imm-hill.h3 {
        background:
          repeating-linear-gradient(100deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 9px),
          #345c34;
      }

      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-haze {
        opacity: 0.62; bottom: 14%; height: 22%;
        background: linear-gradient(180deg, transparent, rgba(255,190,130,0.34) 52%, rgba(255,120,90,0.08));
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-weather {
        opacity: 0.30;
        background: repeating-linear-gradient(100deg, transparent 0 24px, rgba(255,225,190,0.20) 24px 25px, transparent 25px 55px);
        filter: blur(1.2px);
        -webkit-mask-image: linear-gradient(180deg, transparent 20%, #000 52%, transparent 96%);
        mask-image: linear-gradient(180deg, transparent 20%, #000 52%, transparent 96%);
        animation: cwb-imm-windsheet 26s linear infinite reverse;
      }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-birds { opacity: 0.34; color: rgba(36,48,44,0.70); left: 18%; top: 16%; transform: scale(0.76); }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-birds i { opacity: 0.52; }
      .cwb-imm[data-theme="ghibli-dusk"] .cwb-imm-foreground {
        opacity: 0.90; height: 15%;
        background:
          repeating-linear-gradient(82deg, transparent 0 6px, rgba(22,42,36,0.62) 6px 7px, transparent 7px 13px),
          repeating-linear-gradient(101deg, transparent 0 11px, rgba(16,34,30,0.42) 11px 12px, transparent 12px 21px),
          linear-gradient(180deg, transparent, #182c2a 68%);
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 28%);
        mask-image: linear-gradient(180deg, transparent 0, #000 28%);
      }

      /* 海边小镇：钴蓝晴空、积云、海街与石板步道 */
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-sun {
        opacity: 0.68; right: 15%; top: 5%; width: 124px; height: 124px;
        background: radial-gradient(circle at 44% 44%, #fffef4 0 10%, #fff0bf 34%, rgba(255,235,176,0.32) 58%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 110px rgba(255,255,255,0.58);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-cloud { filter: blur(4.5px) drop-shadow(0 14px 16px rgba(40,95,125,0.10)); }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-cloud.c1 {
        opacity: 0.92; top: 2%; left: -5%; width: 460px; height: 118px;
        background: linear-gradient(180deg, #ffffff 0 62%, #e5f3f6 100%);
        animation: cwb-imm-cloud 84s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-cloud.c2 {
        opacity: 0.78; top: 17%; right: -4%; width: 390px; height: 104px;
        background: linear-gradient(180deg, #ffffff 0 58%, #dceef3 100%);
        animation: cwb-imm-cloud 108s ease-in-out -26s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-cloud.c3 {
        opacity: 0.58; top: 4%; left: 45%; width: 300px; height: 82px;
        background: linear-gradient(180deg, #ffffff 0 54%, #e8f5f7 100%);
        animation: cwb-imm-cloud 124s ease-in-out -48s infinite alternate;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-hill.h1 {
        opacity: 0.52; height: 20%; bottom: 24%;
        clip-path: polygon(0 100%, 0 66%, 12% 50%, 27% 62%, 42% 36%, 58% 56%, 74% 42%, 88% 58%, 100% 46%, 100% 100%);
        background: linear-gradient(180deg, rgba(126,166,120,0.82), rgba(61,112,86,0.90));
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-hill.h2 {
        opacity: 0.62; height: 12%; bottom: 22%;
        clip-path: polygon(0 100%, 0 74%, 18% 56%, 34% 70%, 52% 50%, 70% 68%, 86% 54%, 100% 70%, 100% 100%);
        background: linear-gradient(180deg, #5b8f68, #3d705c);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-hill.h3 { opacity: 0; }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-city {
        opacity: 0.30; bottom: 30%; height: 7%;
        clip-path: polygon(0 100%, 0 66%, 4% 66%, 4% 44%, 8% 44%, 8% 58%, 13% 58%, 13% 30%, 17% 30%, 17% 50%, 22% 50%, 22% 62%, 27% 62%, 27% 38%, 31% 38%, 31% 56%, 36% 56%, 36% 48%, 41% 48%, 41% 66%, 46% 66%, 46% 54%, 50% 54%, 50% 100%);
        background: linear-gradient(180deg, rgba(255,250,236,0.86), rgba(170,202,195,0.58));
        -webkit-mask-image: linear-gradient(90deg, #000 0 44%, transparent 62%);
        mask-image: linear-gradient(90deg, #000 0 44%, transparent 62%);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-city::before { opacity: 0.18; }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-sea {
        opacity: 0.92; height: 30%; bottom: -3%;
        background: linear-gradient(180deg, rgba(255,255,255,0.86), rgba(111,226,226,0.92) 10%, #2aa3c1 48%, #146a8a 100%);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-sea::before {
        opacity: 0.38;
        background: repeating-linear-gradient(0deg, transparent 0 17px, rgba(255,255,255,0.38) 17px 18px);
        animation-duration: 9s;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-sea::after {
        inset: 0 0 auto; height: 2px; opacity: 0.82;
        background: rgba(255,255,255,0.78); filter: blur(0.4px); animation: none;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-shine {
        opacity: 0.56; right: 19%; bottom: 0; width: 13%; height: 22%;
        background: linear-gradient(180deg, rgba(255,248,208,0.72), transparent 78%);
        filter: blur(10px); transform: skewX(-10deg); z-index: 5;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town {
        opacity: 1; right: 13.5%; bottom: 17%; width: 15.5%; height: 42%; z-index: 5;
        background:
          radial-gradient(circle at 17% 74%, rgba(255,214,150,0.90) 0 2.4%, transparent 5.4%),
          repeating-linear-gradient(90deg, #d66a46 0 9px, #f5e5d2 9px 18px) 4% 56% / 30% 7% no-repeat,
          linear-gradient(180deg, rgba(64,103,112,0.88) 0 64%, rgba(196,220,208,0.62) 64% 100%) 8% 64% / 20% 28% no-repeat,
          linear-gradient(180deg, #f3e2c8, #e6cfae) 7% 61% / 22% 31% no-repeat,
          linear-gradient(90deg, rgba(58,80,90,0.16), transparent 16%),
          linear-gradient(180deg, #f3e2c8 0 66%, #d9bf9b 66% 100%);
        border-radius: 3px 3px 0 0;
        box-shadow: -10px 16px 30px rgba(40,80,95,0.20);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town::before {
        content: ""; position: absolute; left: -5%; right: -5%; top: -4%; height: 8%;
        background: repeating-linear-gradient(90deg, #a75442 0 11px, #8c4437 11px 14px);
        border-radius: 4px 4px 0 0; box-shadow: 0 3px 0 rgba(88,43,33,0.25);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town::after {
        content: ""; position: absolute; left: 8%; right: 8%; top: 13%; height: 18%; opacity: 0.78;
        background:
          repeating-linear-gradient(90deg, #4c7581 0 20px, #f1e2cb 20px 24px, transparent 24px 34px);
        filter: drop-shadow(0 2px 2px rgba(40,70,80,0.12));
      }
      /* 第二栋店铺：更低、偏右，青瓦屋顶 + 青白遮阳棚，与主楼错落成排 */
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town2 {
        opacity: 1; right: -1%; bottom: 17%; width: 14.5%; height: 31%; z-index: 4;
        background:
          radial-gradient(circle at 79% 74%, rgba(255,222,164,0.86) 0 2.4%, transparent 5.4%),
          repeating-linear-gradient(90deg, #3d7e93 0 9px, #f3eee0 9px 18px) 62% 55% / 32% 6.5% no-repeat,
          linear-gradient(180deg, rgba(60,96,104,0.88) 0 64%, rgba(198,222,210,0.62) 64% 100%) 68% 63% / 22% 27% no-repeat,
          linear-gradient(180deg, #f7ead6, #ecd8ba) 66% 60% / 25% 30% no-repeat,
          linear-gradient(90deg, rgba(58,80,90,0.22), transparent 18%),
          linear-gradient(180deg, #f7ead6 0 66%, #dcc39e 66% 100%);
        border-radius: 3px 3px 0 0;
        box-shadow: -8px 12px 24px rgba(40,80,95,0.16);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town2::before {
        content: ""; position: absolute; left: -5%; right: -5%; top: -4%; height: 8%;
        background: repeating-linear-gradient(90deg, #4a7f92 0 10px, #3b6b7d 10px 13px);
        border-radius: 4px 4px 0 0; box-shadow: 0 3px 0 rgba(38,72,84,0.26);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-town2::after {
        content: ""; position: absolute; left: 8%; right: 8%; top: 13%; height: 21%; opacity: 0.76;
        background:
          repeating-linear-gradient(90deg, #466f7a 0 18px, #f5ead6 18px 22px, transparent 22px 31px);
        filter: drop-shadow(0 2px 2px rgba(40,70,80,0.12));
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-foreground {
        opacity: 0.96; height: 23%; z-index: 5;
        background:
          repeating-linear-gradient(90deg, transparent 0 72px, rgba(112,86,62,0.11) 72px 73px),
          repeating-linear-gradient(0deg, transparent 0 36px, rgba(112,86,62,0.09) 36px 37px),
          radial-gradient(ellipse at 28% 18%, rgba(255,244,210,0.34), transparent 48%),
          linear-gradient(180deg, #ead7ba 0%, #d8bd99 44%, #b9946f 100%);
        -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 12%);
        mask-image: linear-gradient(180deg, transparent 0, #000 12%);
        box-shadow: inset 0 10px 30px rgba(60,45,35,0.16);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-foreground::before {
        content: ""; position: absolute; left: 0; right: 55%; top: 16%; height: 34%;
        background:
          repeating-linear-gradient(90deg, transparent 0 66px, rgba(246,246,236,0.72) 66px 69px, transparent 69px 132px),
          linear-gradient(180deg, transparent 0 12%, rgba(246,246,236,0.66) 12% 15%, transparent 15% 64%, rgba(246,246,236,0.66) 64% 67%, transparent 67%);
        opacity: 0.78; filter: drop-shadow(0 1px 1px rgba(30,60,70,0.22));
        -webkit-mask-image: linear-gradient(90deg, #000 0 76%, transparent 100%);
        mask-image: linear-gradient(90deg, #000 0 76%, transparent 100%);
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-foreground::after {
        content: ""; position: absolute; right: 3%; bottom: 6%; width: 34%; height: 46%;
        background:
          radial-gradient(circle at 12% 44%, #e75a8a 0 3px, transparent 4px),
          radial-gradient(circle at 22% 62%, #f4a33b 0 2.6px, transparent 3.6px),
          radial-gradient(circle at 31% 38%, #f7f0da 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 41% 66%, #e75a8a 0 3.4px, transparent 4.4px),
          radial-gradient(circle at 52% 46%, #f4a33b 0 2.4px, transparent 3.4px),
          radial-gradient(circle at 64% 60%, #f7f0da 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 75% 40%, #e75a8a 0 2.6px, transparent 3.6px),
          radial-gradient(circle at 86% 58%, #f4a33b 0 3px, transparent 4px);
        filter: blur(0.2px); opacity: 0.92;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-haze {
        opacity: 0.58; bottom: 18%; height: 14%;
        background: linear-gradient(180deg, transparent, rgba(255,255,255,0.66) 55%, rgba(210,245,245,0.08));
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-weather {
        opacity: 0.30;
        background: repeating-conic-gradient(from 202deg at 79% 3%, transparent 0deg 8deg, rgba(255,250,224,0.16) 8deg 10deg, transparent 10deg 18deg);
        filter: blur(8px); animation: cwb-imm-rays 28s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-bokeh {
        opacity: 0.38;
        background:
          radial-gradient(circle at 12% 30%, rgba(255,255,255,0.48) 0 2px, transparent 3px),
          radial-gradient(circle at 32% 58%, rgba(255,226,160,0.36) 0 2.4px, transparent 3.4px),
          radial-gradient(circle at 54% 34%, rgba(255,255,255,0.34) 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 76% 52%, rgba(255,224,168,0.32) 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 92% 28%, rgba(255,255,255,0.28) 0 2.6px, transparent 3.6px);
        background-size: 190px 140px, 240px 170px, 160px 120px, 280px 190px, 220px 160px;
        animation: cwb-imm-bokeh 14s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-birds {
        opacity: 0.62; color: rgba(35,55,65,0.80); left: 12%; top: 13%;
        transform: scale(1.08); animation: cwb-imm-birds 26s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-birds i { opacity: 0.76; }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-birds i:nth-child(2) { opacity: 0.58; }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-birds i:nth-child(4) { opacity: 0.48; }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-sun::after {
        content: ""; position: absolute; inset: -72%; border-radius: 50%; pointer-events: none;
        background:
          radial-gradient(circle at 62% 42%, rgba(255,255,255,0.40) 0 3%, transparent 4%),
          radial-gradient(circle at 36% 58%, rgba(255,236,188,0.30) 0 5%, transparent 6%),
          radial-gradient(circle at 52% 50%, rgba(255,220,170,0.18) 0 9%, transparent 10%);
        filter: blur(2px); mix-blend-mode: screen; opacity: 0.62;
      }
      .cwb-imm[data-theme="seaside-town"] .cwb-imm-particles i { opacity: 0; }

      /* 水镜列车：蓝白列车、湿地反光、野花与电线 */
      .cwb-imm[data-theme="water-train"] .cwb-imm-sun {
        opacity: 0.58; right: 18%; top: 6%; width: 120px; height: 120px;
        background: radial-gradient(circle at 44% 44%, #fffef4 0 10%, #fff0c2 34%, rgba(255,236,182,0.30) 58%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 100px rgba(255,255,255,0.52);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-cloud { filter: blur(4.5px) drop-shadow(0 14px 16px rgba(40,95,125,0.10)); }
      .cwb-imm[data-theme="water-train"] .cwb-imm-cloud.c1 {
        opacity: 0.88; top: 2%; left: -5%; width: 430px; height: 108px;
        background: linear-gradient(180deg, #ffffff 0 60%, #e3f1f4 100%);
        animation: cwb-imm-cloud 90s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-cloud.c2 {
        opacity: 0.74; top: 17%; right: -4%; width: 360px; height: 96px;
        background: linear-gradient(180deg, #ffffff 0 56%, #dceef2 100%);
        animation: cwb-imm-cloud 114s ease-in-out -30s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-cloud.c3 {
        opacity: 0.52; top: 4%; left: 46%; width: 270px; height: 76px;
        background: linear-gradient(180deg, #ffffff 0 54%, #e6f3f5 100%);
        animation: cwb-imm-cloud 132s ease-in-out -54s infinite alternate;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-hill.h1 {
        opacity: 0.56; height: 18%; bottom: 25%;
        clip-path: polygon(0 100%, 0 66%, 14% 48%, 30% 62%, 46% 38%, 62% 58%, 78% 44%, 92% 60%, 100% 50%, 100% 100%);
        background: linear-gradient(180deg, rgba(116,164,118,0.80), rgba(55,105,84,0.90));
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-hill.h2 {
        opacity: 0.66; height: 12%; bottom: 21%;
        clip-path: polygon(0 100%, 0 72%, 20% 54%, 38% 70%, 56% 50%, 74% 68%, 90% 54%, 100% 70%, 100% 100%);
        background: linear-gradient(180deg, #568b64, #386c58);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-hill.h3 { opacity: 0; }
      .cwb-imm[data-theme="water-train"] .cwb-imm-city { opacity: 0; }
      .cwb-imm[data-theme="water-train"] .cwb-imm-sea {
        opacity: 0.94; height: 36%; bottom: -4%;
        background: linear-gradient(180deg, rgba(255,255,255,0.84), rgba(120,225,220,0.90) 10%, #2b9fba 48%, #136b87 100%);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-sea::before {
        opacity: 0.36;
        background: repeating-linear-gradient(0deg, transparent 0 18px, rgba(255,255,255,0.34) 18px 19px);
        animation-duration: 10s;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-sea::after {
        opacity: 0.22;
        background: repeating-linear-gradient(0deg, transparent 0 26px, rgba(255,255,255,0.20) 26px 27px);
        animation-duration: 15s; animation-direction: reverse;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-town {
        opacity: 0.82; right: -2%; bottom: 14%; width: 24%; height: 49%; z-index: 4;
        background:
          radial-gradient(ellipse 44% 36% at 50% 42%, #578f63 0 56%, rgba(75,132,88,0.74) 72%, transparent 86%),
          radial-gradient(ellipse 22% 18% at 22% 22%, #6ba475 0 50%, transparent 82%),
          radial-gradient(ellipse 24% 20% at 78% 24%, #61996d 0 50%, transparent 82%),
          radial-gradient(ellipse 22% 19% at 24% 60%, #4a855d 0 52%, transparent 84%),
          radial-gradient(ellipse 24% 20% at 76% 62%, #3e7954 0 52%, transparent 84%),
          radial-gradient(ellipse 18% 15% at 50% 76%, #356f4e 0 50%, transparent 82%),
          linear-gradient(90deg, transparent 48%, #5b4636 48% 52%, transparent 52%) 0 100% / 100% 66% no-repeat;
        filter: blur(1.7px) saturate(0.90) contrast(1.04);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-town::before {
        content: ""; position: absolute; left: -22%; right: -22%; bottom: -8%; height: 17%;
        background: radial-gradient(ellipse at 50% 100%, #315f3e 0 62%, rgba(49,95,62,0.86) 70%, transparent 80%);
        border-radius: 50%;
        filter: blur(1.6px);
        box-shadow: 0 -5px 16px rgba(25,60,40,0.26);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-town::after {
        content: ""; position: absolute; inset: 0; pointer-events: none; opacity: 0.46;
        background:
          radial-gradient(circle at 30% 24%, rgba(164,201,142,0.85) 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 38% 30%, rgba(120,166,112,0.75) 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 46% 22%, rgba(176,210,150,0.72) 0 1.5px, transparent 2.5px),
          radial-gradient(circle at 55% 28%, rgba(116,164,110,0.72) 0 2px, transparent 3px),
          radial-gradient(circle at 64% 22%, rgba(170,205,146,0.78) 0 1.6px, transparent 2.6px),
          radial-gradient(circle at 72% 32%, rgba(118,166,112,0.70) 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 26% 40%, rgba(158,198,138,0.72) 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 36% 46%, rgba(110,158,106,0.68) 0 2px, transparent 3px),
          radial-gradient(circle at 48% 40%, rgba(176,210,150,0.66) 0 1.4px, transparent 2.4px),
          radial-gradient(circle at 60% 48%, rgba(114,162,108,0.72) 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 70% 44%, rgba(168,204,144,0.68) 0 1.6px, transparent 2.6px),
          radial-gradient(circle at 32% 58%, rgba(142,186,126,0.66) 0 2px, transparent 3px),
          radial-gradient(circle at 44% 64%, rgba(108,156,104,0.68) 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 58% 58%, rgba(158,198,138,0.64) 0 1.5px, transparent 2.5px),
          radial-gradient(circle at 66% 66%, rgba(110,158,106,0.66) 0 2px, transparent 3px);
        filter: blur(0.35px);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-train {
        opacity: 1; left: 22.4%; bottom: 25%; width: 26.6%; height: 13%; z-index: 5;
        background:
          radial-gradient(circle at 24% 31%, rgba(255,224,158,0.88) 0 3px, transparent 4px),
          radial-gradient(circle at 46% 31%, rgba(255,216,148,0.78) 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 68% 31%, rgba(255,224,158,0.82) 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 86% 31%, rgba(255,218,152,0.72) 0 2.4px, transparent 3.4px),
          linear-gradient(90deg, transparent 0 46.5%, rgba(20,50,70,0.18) 46.5% 47.5%, transparent 47.5%),
          linear-gradient(180deg, rgba(255,255,255,0.88) 0 6%, transparent 6% 9%, transparent 9%),
          repeating-linear-gradient(90deg, rgba(31,54,68,0.86) 0 15px, transparent 15px 26px) 6% 20% / 86% 23% no-repeat,
          linear-gradient(180deg, #f8f2de 0 54%, #2c7ebd 54% 92%, #1d5b89 92% 100%);
        border-radius: 2px 3px 3px 2px;
        box-shadow:
          0 4px 0 #9b8d72, 0 7px 0 #6f6451,
          0 13px 0 rgba(37,78,72,0.34),
          0 20px 28px rgba(20,70,95,0.22);
        -webkit-box-reflect: below 1px linear-gradient(transparent 40%, rgba(0,0,0,0.36));
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-train::before {
        content: ""; position: absolute; right: -1%; bottom: 0; width: 17%; height: 100%; z-index: 1;
        background:
          radial-gradient(circle at 74% 58%, rgba(255,246,200,0.96) 0 2.2%, transparent 4.2%),
          linear-gradient(180deg, transparent 0 18%, rgba(40,65,82,0.88) 18% 34%, transparent 34%) 30% 0 / 60% 100% no-repeat,
          linear-gradient(180deg, #f8f2de 0 54%, #2c7ebd 54% 92%, #1d5b89 92% 100%);
        clip-path: polygon(16% 0, 100% 18%, 100% 100%, 0 100%, 0 20%);
        box-shadow: inset 0 3px 0 rgba(255,255,255,0.55);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-train::after {
        content: ""; position: absolute; left: 2%; right: 2%; bottom: -1%; height: 10%;
        background: radial-gradient(circle at 28px 50%, #15262d 0 4.5px, transparent 5.5px) 0 0 / 68px 100% repeat-x;
        opacity: 0.90;
      }
      /* 后一节车厢：圆尾、车顶空调箱，经车钩与车头连成两节编组 */
      .cwb-imm[data-theme="water-train"] .cwb-imm-train2 {
        opacity: 1; left: 1%; bottom: 25%; width: 20.8%; height: 13%; z-index: 5;
        background:
          linear-gradient(90deg, #b7c5c8 0 100%) 26% 1% / 24% 5% no-repeat,
          linear-gradient(90deg, #a7b6ba 0 100%) 55% 1.6% / 13% 3.6% no-repeat,
          radial-gradient(circle at 24% 31%, rgba(255,224,158,0.84) 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 52% 31%, rgba(255,216,148,0.76) 0 2.6px, transparent 3.6px),
          radial-gradient(circle at 80% 31%, rgba(255,224,158,0.80) 0 2.6px, transparent 3.6px),
          linear-gradient(90deg, transparent 0 45%, rgba(20,50,70,0.16) 45% 46%, transparent 46%),
          linear-gradient(180deg, rgba(255,255,255,0.86) 0 6%, transparent 6% 9%, transparent 9%),
          repeating-linear-gradient(90deg, rgba(31,54,68,0.84) 0 15px, transparent 15px 26px) 6% 20% / 86% 23% no-repeat,
          linear-gradient(180deg, #f8f2de 0 54%, #2c7ebd 54% 92%, #1d5b89 92% 100%);
        border-radius: 8px 2px 2px 8px;
        box-shadow:
          0 4px 0 #9b8d72, 0 7px 0 #6f6451,
          0 13px 0 rgba(37,78,72,0.34),
          0 20px 28px rgba(20,70,95,0.22);
        -webkit-box-reflect: below 1px linear-gradient(transparent 40%, rgba(0,0,0,0.36));
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-train2::before {
        content: ""; position: absolute; right: -5%; bottom: 26%; width: 6%; height: 22%;
        background: #2a3f49; border-radius: 2px;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-train2::after {
        content: ""; position: absolute; left: 2%; right: 2%; bottom: -1%; height: 10%;
        background: radial-gradient(circle at 28px 50%, #15262d 0 4.5px, transparent 5.5px) 0 0 / 68px 100% repeat-x;
        opacity: 0.90;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-foreground {
        opacity: 0.98; height: 16%; z-index: 6;
        background:
          repeating-linear-gradient(82deg, transparent 0 4px, rgba(31,80,48,0.38) 4px 5px, transparent 5px 11px),
          repeating-linear-gradient(98deg, transparent 0 9px, rgba(42,95,51,0.24) 9px 10px, transparent 10px 18px),
          linear-gradient(180deg, transparent 0, rgba(40,92,48,0.58) 38%, #1f4a2c 100%);
        -webkit-mask-image: linear-gradient(180deg, transparent 0 6%, #000 30%);
        mask-image: linear-gradient(180deg, transparent 0 6%, #000 30%);
        box-shadow: inset 0 18px 34px rgba(15,45,25,0.28);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-foreground::before {
        content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 86%; opacity: 0.94;
        background:
          radial-gradient(circle at 6% 44%, #f3a2c0 0 2.6px, transparent 3.6px),
          radial-gradient(circle at 14% 66%, #fff6d6 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 22% 48%, #f1ce55 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 31% 72%, #f7f0da 0 2px, transparent 3px),
          radial-gradient(circle at 39% 52%, #e8739c 0 3px, transparent 4px),
          radial-gradient(circle at 48% 74%, #fff6d6 0 2.4px, transparent 3.4px),
          radial-gradient(circle at 57% 46%, #f1ce55 0 2.6px, transparent 3.6px),
          radial-gradient(circle at 66% 68%, #f3a2c0 0 3px, transparent 4px),
          radial-gradient(circle at 75% 50%, #fff6d6 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 84% 72%, #f1ce55 0 2.8px, transparent 3.8px),
          radial-gradient(circle at 93% 48%, #f3a2c0 0 2.4px, transparent 3.4px);
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-weather {
        opacity: 0.28;
        background:
          linear-gradient(174deg, transparent 0 26%, rgba(32,62,78,0.34) 26% 26.2%, transparent 26.2% 100%),
          linear-gradient(176deg, transparent 0 34%, rgba(32,62,78,0.26) 34% 34.2%, transparent 34.2% 100%),
          linear-gradient(178deg, transparent 0 42%, rgba(32,62,78,0.18) 42% 42.2%, transparent 42.2% 100%);
        filter: none; animation: none;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-haze {
        opacity: 0.34; bottom: 28%; height: 8%;
        background: linear-gradient(180deg, transparent, rgba(255,255,255,0.50) 58%, rgba(210,245,240,0.06));
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-shine {
        opacity: 0.50; right: 17%; bottom: 0; width: 20%; height: 30%;
        background: linear-gradient(180deg, rgba(255,248,208,0.62), transparent 80%);
        filter: blur(16px); transform: skewX(-8deg); z-index: 5;
      }
      .cwb-imm[data-theme="water-train"] .cwb-imm-birds,
      .cwb-imm[data-theme="water-train"] .cwb-imm-bokeh { opacity: 0; }
      .cwb-imm[data-theme="water-train"] .cwb-imm-particles i { opacity: 0; }

      /* 极光雪原：极夜星空、流动极光、雪丘与飘雪 */
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-sun { opacity: 0; }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-wall::before { background-size: 140% 140%; }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-moon {
        opacity: 0.90; right: 17%; top: 10%; width: 70px; height: 70px;
        filter: drop-shadow(0 0 20px rgba(190,225,255,0.45)) drop-shadow(0 0 54px rgba(110,220,210,0.20));
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-cloud { filter: blur(30px); }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-cloud.c1 {
        opacity: 0.22; top: 20%; left: 4%; width: 340px; height: 72px;
        background: rgba(110,220,210,0.26);
        animation: cwb-imm-cloud 120s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-cloud.c2 {
        opacity: 0.18; top: 30%; right: 6%; width: 300px; height: 66px;
        background: rgba(140,150,245,0.24);
        animation: cwb-imm-cloud 140s ease-in-out -42s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-cloud.c3 { opacity: 0; }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-hill.h1 {
        opacity: 0.92; height: 34%; bottom: -2%;
        clip-path: polygon(0 100%, 0 64%, 10% 42%, 20% 58%, 32% 26%, 44% 52%, 55% 34%, 68% 60%, 80% 30%, 92% 54%, 100% 44%, 100% 100%);
        background: linear-gradient(180deg, #d5e4f6 0%, #8aa7cc 34%, #45628f 72%, #2c456d 100%);
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-hill.h2 {
        opacity: 0.96; height: 24%; bottom: -6%;
        clip-path: polygon(0 100%, 0 70%, 16% 48%, 32% 66%, 48% 38%, 64% 62%, 80% 46%, 92% 64%, 100% 54%, 100% 100%);
        background: linear-gradient(180deg, #eef6ff 0%, #b6cdea 48%, #7693bb 100%);
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-hill.h3 {
        opacity: 0.98; height: 13%; bottom: -7%;
        clip-path: polygon(0 100%, 0 56%, 14% 38%, 30% 54%, 46% 30%, 62% 50%, 78% 36%, 92% 52%, 100% 44%, 100% 100%);
        background: linear-gradient(180deg, #ffffff 0%, #dbe9f8 52%, #adc6e2 100%);
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-haze {
        opacity: 0.50; bottom: 11%; height: 18%;
        background: linear-gradient(180deg, transparent, rgba(180,225,250,0.34) 56%, rgba(220,240,255,0.08));
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-weather {
        opacity: 0.62;
        background:
          radial-gradient(circle, rgba(255,255,255,0.88) 0 1.2px, transparent 1.8px) 0 0 / 92px 112px,
          radial-gradient(circle, rgba(235,246,255,0.72) 0 1px, transparent 1.6px) 44px 56px / 134px 156px;
        filter: none; animation: cwb-imm-snowfall 19s linear infinite;
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-shine {
        opacity: 0.36; right: 9%; bottom: 8%; width: 17%; height: 28%;
        background: linear-gradient(180deg, rgba(120,235,215,0.30), transparent 78%);
        filter: blur(20px); transform: skewX(-8deg);
      }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-birds,
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-bokeh { opacity: 0; }
      .cwb-imm[data-theme="aurora-snow"] .cwb-imm-particles i {
        opacity: 0.78; border-radius: 50%; background: #fff;
        box-shadow: 0 0 6px rgba(190,235,255,0.90);
        animation: cwb-imm-twinkle var(--d) ease-in-out var(--delay) infinite;
      }

      /* 麦浪黄昏：低垂落日、暖云、远丘与金色麦浪 */
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-wall { background-size: 100% 165%; }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-sun {
        opacity: 0.96; right: 21%; top: 38%; width: 230px; height: 230px;
        background: radial-gradient(circle at 46% 46%, #fff6d2 0 8%, #ffc466 28%, rgba(255,138,58,0.50) 56%, transparent 72%);
        filter: blur(1px); box-shadow: 0 0 170px rgba(255,160,70,0.46);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-moon { opacity: 0; }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-cloud { filter: blur(14px); }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-cloud.c1 {
        opacity: 0.52; top: 12%; left: 2%; width: 360px; height: 92px;
        background: rgba(255,222,180,0.60);
        animation: cwb-imm-cloud 100s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-cloud.c2 {
        opacity: 0.42; top: 26%; right: 4%; width: 300px; height: 84px;
        background: rgba(255,190,150,0.46);
        animation: cwb-imm-cloud 124s ease-in-out -36s infinite alternate-reverse;
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-cloud.c3 {
        opacity: 0.30; top: 6%; left: 48%; width: 240px; height: 64px;
        background: rgba(255,236,208,0.42);
        animation: cwb-imm-cloud 142s ease-in-out -58s infinite alternate;
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-hill.h1 {
        opacity: 0.62; height: 28%; bottom: 6%;
        clip-path: polygon(0 100%, 0 62%, 14% 44%, 30% 58%, 46% 34%, 62% 54%, 78% 40%, 92% 56%, 100% 46%, 100% 100%);
        background: linear-gradient(180deg, #b9845e, #86604a 70%, #6f4f3f 100%);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-hill.h2 {
        opacity: 0.74; height: 22%; bottom: -4%;
        clip-path: polygon(0 100%, 0 70%, 18% 50%, 34% 66%, 52% 42%, 68% 62%, 84% 46%, 100% 64%, 100% 100%);
        background: linear-gradient(180deg, #9c6e3c, #6e4c2a);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-hill.h3 { opacity: 0; }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-haze {
        opacity: 0.50; bottom: 12%; height: 24%;
        background: linear-gradient(180deg, transparent, rgba(255,205,140,0.42) 52%, rgba(255,160,90,0.08));
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-birds {
        opacity: 0.42; color: rgba(70,40,24,0.72); left: 14%; top: 16%; transform: scale(0.80);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-birds i { opacity: 0.55; }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-shine {
        opacity: 0.50; right: 18%; bottom: 16%; width: 22%; height: 34%;
        background: linear-gradient(180deg, rgba(255,226,160,0.44), transparent 80%);
        filter: blur(20px); transform: skewX(-8deg);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-foreground {
        opacity: 0.96; height: 26%; bottom: -2%; z-index: 6;
        clip-path: polygon(0 34%, 8% 24%, 17% 32%, 27% 18%, 38% 30%, 49% 20%, 60% 32%, 71% 16%, 82% 28%, 92% 22%, 100% 30%, 100% 100%, 0 100%);
        background:
          repeating-linear-gradient(86deg, transparent 0 5px, rgba(120,72,24,0.45) 5px 6px, transparent 6px 12px),
          repeating-linear-gradient(96deg, transparent 0 8px, rgba(158,102,36,0.42) 8px 9px, transparent 9px 17px),
          linear-gradient(180deg, rgba(233,178,86,0.92) 0%, #d59a45 34%, #a8702f 72%, #7c5126 100%);
        transform-origin: bottom center;
        animation: cwb-imm-wheat 9s ease-in-out infinite alternate;
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-foreground::before {
        content: ""; position: absolute; left: 0; right: 0; top: 12%; height: 52%; opacity: 0.86;
        background:
          radial-gradient(circle at 5% 34%, #ffe4a0 0 2px, transparent 3px),
          radial-gradient(circle at 13% 52%, #ffd27a 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 21% 30%, #ffe9b0 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 30% 48%, #ffd27a 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 39% 28%, #ffe4a0 0 2px, transparent 3px),
          radial-gradient(circle at 48% 46%, #ffe9b0 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 57% 30%, #ffd27a 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 66% 50%, #ffe4a0 0 2px, transparent 3px),
          radial-gradient(circle at 75% 28%, #ffe9b0 0 1.8px, transparent 2.8px),
          radial-gradient(circle at 84% 46%, #ffd27a 0 2.2px, transparent 3.2px),
          radial-gradient(circle at 93% 32%, #ffe4a0 0 2px, transparent 3px);
      }
      .cwb-imm[data-theme="wheat-dusk"] .cwb-imm-particles i {
        opacity: 0.78; width: calc(var(--s) * 0.9); height: calc(var(--s) * 0.9);
        border-radius: 50%; background: rgba(255,236,180,0.94);
        box-shadow: 0 0 8px rgba(255,205,120,0.75);
        animation: cwb-imm-wind calc(var(--d) * 1.25) linear var(--delay) infinite;
      }

      .cwb-imm-top {
        position: absolute; z-index: 4; top: 22px; left: 50%; transform: translateX(-50%);
        width: min(1320px, calc(100% - 56px)); display: flex; align-items: center;
        justify-content: space-between; gap: 16px; opacity: 0.68; transition: opacity 0.5s ease;
      }
      .cwb-imm-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .cwb-imm-mark {
        width: 17px; height: 17px; border: 1px solid var(--imm-accent); border-radius: 50%;
        position: relative; flex: none; box-shadow: 0 0 18px var(--imm-accent-soft);
      }
      .cwb-imm-mark::before {
        content: ""; position: absolute; inset: 4px; border-radius: 50%;
        background: var(--imm-accent); box-shadow: 0 0 10px var(--imm-accent);
      }
      .cwb-imm-brand b {
        display: block; font-size: 10px; line-height: 1.2; font-weight: 600;
        letter-spacing: 0.24em; color: var(--imm-ink); white-space: nowrap;
      }
      .cwb-imm-brand span {
        display: block; margin-top: 3px; font-size: 8px; letter-spacing: 0.16em;
        color: var(--imm-muted); white-space: nowrap;
      }
      .cwb-imm-topmeta { display: flex; align-items: center; gap: 10px; flex: none; }
      .cwb-imm-live {
        display: inline-flex; align-items: center; gap: 6px; font-size: 8px;
        letter-spacing: 0.14em; color: var(--imm-muted); white-space: nowrap;
      }
      .cwb-imm-live i {
        width: 5px; height: 5px; border-radius: 50%; background: var(--imm-accent-2);
        box-shadow: 0 0 10px var(--imm-accent-2); animation: cwb-imm-pulse 2.4s ease-in-out infinite;
      }
      .cwb-imm-theme-now {
        display: inline-block; max-width: 96px; overflow: hidden; text-overflow: ellipsis;
        font-size: 8.5px; line-height: 1; letter-spacing: 0.08em; white-space: nowrap;
        padding: 5px 9px; border-radius: 999px; border: 1px solid var(--imm-line);
        background: var(--imm-card); color: var(--imm-ink);
      }
      .cwb-imm-auto {
        font: inherit; font-size: 8.5px; line-height: 1; letter-spacing: 0.08em; cursor: pointer;
        display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
        padding: 5px 9px; border-radius: 999px; border: 1px solid var(--imm-line);
        background: var(--imm-card); color: var(--imm-muted);
        transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
      }
      .cwb-imm-auto i {
        width: 5px; height: 5px; border-radius: 50%; background: var(--imm-faint);
        transition: background 0.2s ease, box-shadow 0.2s ease;
      }
      .cwb-imm-auto.is-on { color: var(--imm-ink); border-color: var(--imm-accent-soft); }
      .cwb-imm-auto.is-on i {
        background: var(--imm-accent); box-shadow: 0 0 8px var(--imm-accent);
        animation: cwb-imm-pulse 2.4s ease-in-out infinite;
      }
      .cwb-imm-auto:hover { background: var(--imm-card-strong); }
      .cwb-imm-themes {
        display: flex; align-items: center; gap: 5px; padding: 4px;
        border: 1px solid var(--imm-line); border-radius: 999px; background: var(--imm-card);
      }
      .cwb-imm-theme {
        position: relative; width: 12px; height: 12px; padding: 0; border-radius: 50%; cursor: pointer;
        border: 1px solid var(--imm-line); transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .cwb-imm-theme::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; }
      .cwb-imm-theme[data-theme="dusk"] { background: #0c1e2e; }
      .cwb-imm-theme[data-theme="paper"] { background: #f3e4d1; }
      .cwb-imm-theme[data-theme="mist"] { background: #dce9ee; }
      .cwb-imm-theme[data-theme="forest"] { background: linear-gradient(145deg, #eaf4e4 0 45%, #5f8f68 46% 100%); }
      .cwb-imm-theme[data-theme="sakura"] { background: linear-gradient(145deg, #fff4f6 0 42%, #eb9fb8 43% 100%); }
      .cwb-imm-theme[data-theme="anime"] { background: linear-gradient(145deg, #1b1c42 0 40%, #ff9c6e 60% 100%); }
      .cwb-imm-theme[data-theme="ocean"] { background: linear-gradient(145deg, #ffe2b8 0 42%, #4f9aa8 43% 100%); }
      .cwb-imm-theme[data-theme="starry"] { background: radial-gradient(circle at 32% 30%, #fff 0 12%, transparent 13%), #0b1428; }
      .cwb-imm-theme[data-theme="shinkai-sky"] { background: linear-gradient(145deg, #bce8f6 0 45%, #f07a4f 46% 100%); }
      .cwb-imm-theme[data-theme="shinkai-rain"] { background: linear-gradient(145deg, #0b1430 0 45%, #ff7fa8 46% 100%); }
      .cwb-imm-theme[data-theme="ghibli-meadow"] { background: linear-gradient(145deg, #d9eef2 0 45%, #6fa15a 46% 100%); }
      .cwb-imm-theme[data-theme="ghibli-dusk"] { background: linear-gradient(145deg, #f7d7b8 0 42%, #c9644b 43% 100%); }
      .cwb-imm-theme[data-theme="seaside-town"] { background: linear-gradient(145deg, #2f8dcf 0 38%, #f6f0df 38% 70%, #c96a45 71% 100%); }
      .cwb-imm-theme[data-theme="water-train"] { background: linear-gradient(145deg, #a8e3f2 0 42%, #2f7fbe 43% 70%, #4e8b5f 71% 100%); }
      .cwb-imm-theme[data-theme="aurora-snow"] { background: linear-gradient(145deg, #081a33 0 40%, #6ee7cf 41% 68%, #eef7ff 69% 100%); }
      .cwb-imm-theme[data-theme="wheat-dusk"] { background: linear-gradient(145deg, #f9dfa8 0 38%, #e5a146 39% 70%, #8a6a3c 71% 100%); }
      .cwb-imm-theme:hover { transform: scale(1.16); }
      .cwb-imm-theme.is-on { box-shadow: 0 0 0 2px var(--imm-accent), 0 0 10px var(--imm-accent-soft); }
      .cwb-imm-theme.is-dynamic.is-on { box-shadow: 0 0 0 2px var(--imm-accent), 0 0 14px var(--imm-accent); }
      .cwb-imm-exit {
        font: inherit; font-size: 9px; line-height: 1; border-radius: 999px; cursor: pointer;
        border: 1px solid var(--imm-line); background: transparent; color: var(--imm-muted);
        padding: 7px 11px; white-space: nowrap; transition: background 0.2s ease, color 0.2s ease;
      }
      .cwb-imm-exit:hover { background: var(--imm-card); color: var(--imm-ink); }
      .cwb-imm-layout {
        position: absolute; z-index: 2; top: 84px; bottom: 44px; left: 50%;
        transform: translateX(-50%); width: min(1320px, calc(100% - 56px));
        display: grid; grid-template-columns: 232px minmax(0, 1fr) 238px;
        gap: 18px; align-items: stretch; min-height: 0;
      }
      .cwb-imm-side { display: flex; flex-direction: column; gap: 14px; min-height: 0; }
      .cwb-imm-card {
        position: relative; overflow: hidden; border: 1px solid var(--imm-line);
        border-radius: 20px; background: var(--imm-card); box-shadow: var(--imm-shadow);
        backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
        padding: 16px 16px 15px; min-width: 0;
      }
      .cwb-imm-card::before {
        content: ""; position: absolute; inset: 0; pointer-events: none;
        background: linear-gradient(135deg, rgba(255,255,255,0.08), transparent 48%);
      }
      .cwb-imm-card > * { position: relative; z-index: 1; }
      .cwb-imm-card-label {
        font-size: 7.5px; line-height: 1; letter-spacing: 0.22em;
        text-transform: uppercase; color: var(--imm-faint);
      }
      .cwb-imm-calendar { flex: 0 0 auto; }
      .cwb-imm-datebig { display: flex; align-items: flex-end; gap: 10px; margin-top: 13px; }
      .cwb-imm-datebig b {
        font-size: 62px; line-height: 0.78; font-weight: 300;
        letter-spacing: -0.07em; color: var(--imm-ink);
      }
      .cwb-imm-datebig span {
        font-size: 11px; line-height: 1.45; color: var(--imm-muted); padding-bottom: 3px;
      }
      .cwb-imm-year {
        margin-top: 11px; font-size: 8px; letter-spacing: 0.18em;
        color: var(--imm-faint); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-streak {
        display: flex; align-items: baseline; gap: 5px; margin-top: 18px; padding-top: 12px;
        border-top: 1px solid var(--imm-line); font-size: 9px; color: var(--imm-muted);
      }
      .cwb-imm-streak b { font-size: 18px; line-height: 1; font-weight: 400; color: var(--imm-accent); }
      .cwb-imm-calendar-foot {
        margin-top: 9px; font-size: 7.5px; letter-spacing: 0.16em; color: var(--imm-faint);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .cwb-imm-phase { flex: 0 0 auto; display: flex; flex-direction: column; }
      .cwb-imm-phase-title { display: flex; align-items: baseline; gap: 8px; margin-top: 13px; }
      .cwb-imm-phase-title b { font-size: 27px; line-height: 1; font-weight: 300; letter-spacing: -0.04em; }
      .cwb-imm-phase-title span { font-size: 12px; color: var(--imm-muted); }
      .cwb-imm-phase-meta {
        margin-top: 8px; font-size: 8px; letter-spacing: 0.16em;
        color: var(--imm-muted); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-bar { height: 3px; margin-top: 10px; border-radius: 999px; overflow: hidden; background: var(--imm-line); }
      .cwb-imm-bar i { display: block; height: 100%; border-radius: inherit; background: var(--imm-accent); }
      .cwb-imm-phase-topic {
        margin-top: 12px; font-size: 10px; line-height: 1.75; color: var(--imm-muted);
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
        text-wrap: balance;
      }
      .cwb-imm-phase-dates {
        margin-top: 10px; font-size: 7.5px; letter-spacing: 0.08em;
        color: var(--imm-faint); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-nextphase {
        margin-top: auto; padding-top: 14px; border-top: 1px solid var(--imm-line);
        display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
        font-size: 8.5px; color: var(--imm-muted);
      }
      .cwb-imm-nextphase b { font-weight: 500; color: var(--imm-ink); }
      .cwb-imm-nextphase span { color: var(--imm-faint); white-space: nowrap; }
      .cwb-imm-today { flex: 0 0 auto; display: flex; flex-direction: column; }
      .cwb-imm-today-num { display: flex; align-items: baseline; gap: 5px; margin-top: 13px; }
      .cwb-imm-today-num b {
        font-size: 42px; line-height: 0.9; font-weight: 300;
        letter-spacing: -0.06em; color: var(--imm-ink); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-today-num span { font-size: 10px; color: var(--imm-muted); }
      .cwb-imm-today-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        margin-top: 11px; font-size: 8.5px; color: var(--imm-muted); white-space: nowrap;
      }
      .cwb-imm-weektotal {
        display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
        margin-top: 18px; padding-top: 11px; border-top: 1px solid var(--imm-line);
        font-size: 8px; color: var(--imm-faint);
      }
      .cwb-imm-weektotal b { font-weight: 500; color: var(--imm-ink); font-variant-numeric: tabular-nums; }
      .cwb-imm-weekbars { display: flex; align-items: flex-end; gap: 6px; height: 64px; margin-top: 2px; padding-top: 8px; }
      .cwb-imm-bar-col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 5px; min-width: 0; }
      .cwb-imm-bar-col i {
        width: 100%; max-width: 14px; min-height: 3px; border-radius: 4px 4px 2px 2px;
        background: var(--imm-line); transition: height 0.3s ease;
      }
      .cwb-imm-bar-col.has-data i { background: var(--imm-accent); opacity: 0.8; }
      .cwb-imm-bar-col.is-today i { background: var(--imm-line); outline: 1px solid var(--imm-accent); outline-offset: 2px; }
      .cwb-imm-bar-col.is-today.has-data i { background: var(--imm-accent); opacity: 1; box-shadow: 0 0 10px var(--imm-accent-soft); }
      .cwb-imm-bar-col span { font-size: 7px; color: var(--imm-faint); }
      .cwb-imm-exam-card { flex: 0 0 auto; }
      .cwb-imm-exam-big { display: flex; align-items: baseline; gap: 5px; margin-top: 11px; }
      .cwb-imm-exam-big b {
        font-size: 46px; line-height: 0.9; font-weight: 300;
        letter-spacing: -0.06em; color: var(--imm-ink); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-exam-big span { font-size: 8px; letter-spacing: 0.16em; color: var(--imm-muted); }
      .cwb-imm-exam-date { margin-top: 8px; font-size: 8.5px; color: var(--imm-faint); font-variant-numeric: tabular-nums; }
      .cwb-imm-next { flex: 0 0 auto; }
      .cwb-imm-next-title {
        margin-top: 12px; font-size: 14px; line-height: 1.5; font-weight: 500; color: var(--imm-ink);
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .cwb-imm-next-action {
        margin-top: 5px; font-size: 8.5px; line-height: 1.65; color: var(--imm-muted);
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
      }
      .cwb-imm-hero {
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        min-height: 0; padding: 4px 10px 0; text-align: center;
      }
      .cwb-imm-kicker { font-size: 8px; letter-spacing: 0.3em; color: var(--imm-faint); }
      .cwb-imm-clock {
        display: flex; align-items: flex-start; justify-content: center; margin-top: 9px;
        font-size: clamp(72px, 9.4vw, 118px); line-height: 0.8; font-weight: 200;
        letter-spacing: -0.08em; font-variant-numeric: tabular-nums;
        text-shadow: var(--imm-clock-shadow);
      }
      .cwb-imm-clock b { font-weight: inherit; }
      .cwb-imm-clock span {
        margin-top: 0.14em; margin-left: 0.08em; font-size: 0.23em; font-weight: 400;
        letter-spacing: 0; color: var(--imm-accent); opacity: 0.9;
      }
      .cwb-imm-date {
        margin-top: 9px; font-size: 10px; letter-spacing: 0.18em;
        color: var(--imm-muted); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-focus-shell { display: flex; flex-direction: column; align-items: center; margin-top: 17px; }
      .cwb-imm-ring {
        position: relative; width: clamp(214px, 21.5vw, 268px); aspect-ratio: 1;
        display: grid; place-items: center;
      }
      .cwb-imm-ring svg {
        position: absolute; inset: 0; width: 100%; height: 100%;
        transform: rotate(-90deg); overflow: visible;
      }
      .cwb-imm-ring-track { fill: none; stroke: var(--imm-ring-track); stroke-width: 3.5; }
      .cwb-imm-ring-fill {
        fill: none; stroke: var(--imm-accent); stroke-width: 3.5; stroke-linecap: round;
        transition: stroke-dashoffset 0.35s linear;
      }
      .cwb-imm-ring-inner {
        position: relative; z-index: 1; display: flex; flex-direction: column;
        align-items: center; gap: 5px; transform: translateY(1px);
      }
      .cwb-imm-ring-label {
        font-size: 7.5px; letter-spacing: 0.26em; color: var(--imm-accent);
        text-transform: uppercase;
      }
      .cwb-imm-ring-time {
        font-size: clamp(36px, 3.5vw, 44px); line-height: 1; font-weight: 300;
        letter-spacing: -0.05em; color: var(--imm-ink); font-variant-numeric: tabular-nums;
      }
      .cwb-imm-ring-sub { font-size: 8.5px; color: var(--imm-muted); letter-spacing: 0.04em; }
      .cwb-imm-controls {
        display: flex; align-items: center; justify-content: center; gap: 8px;
        margin-top: 12px; flex-wrap: wrap; max-width: 100%;
      }
      .cwb-imm-presets {
        display: flex; align-items: center; gap: 2px; padding: 3px;
        border: 1px solid var(--imm-line); border-radius: 999px; background: var(--imm-card);
      }
      .cwb-imm-preset, .cwb-imm-ghost {
        font: inherit; font-size: 9px; line-height: 1; border-radius: 999px; cursor: pointer;
        border: 1px solid transparent; background: transparent; color: var(--imm-muted);
        padding: 6px 9px; white-space: nowrap; transition: background 0.2s ease, color 0.2s ease;
      }
      .cwb-imm-preset:hover, .cwb-imm-ghost:hover { background: var(--imm-card-strong); color: var(--imm-ink); }
      .cwb-imm-preset.is-on { background: var(--imm-accent-soft); color: var(--imm-ink); }
      .cwb-imm-custom {
        display: flex; align-items: center; gap: 5px; padding: 3px 5px 3px 9px;
        border: 1px solid var(--imm-line); border-radius: 999px; background: var(--imm-card);
      }
      .cwb-imm-custom-input {
        width: 48px; font: inherit; font-size: 9px; line-height: 1; text-align: center;
        border: 0; border-bottom: 1px solid var(--imm-line); background: transparent;
        color: var(--imm-ink); padding: 5px 2px; outline: none;
        font-variant-numeric: tabular-nums; appearance: textfield; -moz-appearance: textfield;
      }
      .cwb-imm-custom-input:focus { border-color: var(--imm-accent); }
      .cwb-imm-custom-input::-webkit-outer-spin-button,
      .cwb-imm-custom-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      .cwb-imm-custom-unit { font-size: 8px; color: var(--imm-faint); }
      .cwb-imm-custom-ok, .cwb-imm-custom-cancel {
        font: inherit; font-size: 8.5px; line-height: 1; border-radius: 999px; cursor: pointer;
        border: 1px solid transparent; padding: 5px 7px; background: transparent; color: var(--imm-muted);
      }
      .cwb-imm-custom-ok { background: var(--imm-accent); color: var(--imm-on-accent); border-color: var(--imm-accent); }
      .cwb-imm-custom-ok:hover { filter: brightness(1.06); }
      .cwb-imm-custom-cancel:hover { background: var(--imm-card-strong); color: var(--imm-ink); }
      .cwb-imm-custom-error { font-size: 8px; color: #e05a5a; white-space: nowrap; }
      .cwb-imm-primary {
        font: inherit; font-size: 9.5px; line-height: 1; border-radius: 999px; cursor: pointer;
        border: 1px solid var(--imm-accent); background: var(--imm-accent); color: var(--imm-on-accent);
        padding: 9px 17px; white-space: nowrap; font-weight: 600;
        box-shadow: 0 0 0 4px var(--imm-accent-soft); transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .cwb-imm-primary:hover { transform: translateY(-1px); box-shadow: 0 0 0 6px var(--imm-accent-soft); }
      .cwb-imm-ghost { border-color: var(--imm-line); }
      .cwb-imm-quote { margin-top: 15px; font-size: 9px; letter-spacing: 0.08em; color: var(--imm-faint); }
      .cwb-imm-hint {
        position: absolute; z-index: 3; left: 50%; bottom: 15px; transform: translateX(-50%);
        font-size: 7.5px; letter-spacing: 0.14em; color: var(--imm-faint);
        white-space: nowrap; transition: opacity 0.45s ease;
      }
      .cwb-imm.is-idle .cwb-imm-side,
      .cwb-imm.is-idle .cwb-imm-controls,
      .cwb-imm.is-idle .cwb-imm-quote,
      .cwb-imm.is-idle .cwb-imm-hint,
      .cwb-imm.is-idle .cwb-imm-live,
      .cwb-imm.is-idle .cwb-imm-auto,
      .cwb-imm.is-idle .cwb-imm-themes,
      .cwb-imm.is-idle .cwb-imm-exit {
        opacity: 0; pointer-events: none; transform: translateY(6px);
      }
      .cwb-imm.is-idle .cwb-imm-top { opacity: 0.2; }
      .cwb-imm.is-running .cwb-imm-side { opacity: 0.9; }
      .cwb-imm.is-running .cwb-imm-ring { filter: drop-shadow(0 0 20px var(--imm-accent-soft)); }
      .cwb-imm-side, .cwb-imm-controls, .cwb-imm-quote, .cwb-imm-live,
      .cwb-imm-auto, .cwb-imm-themes, .cwb-imm-exit, .cwb-imm-hint {
        transition: opacity 0.45s ease, transform 0.45s ease;
      }

      @keyframes cwb-imm-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes cwb-imm-scroll { from { background-position: 50% 0%; } to { background-position: 50% 100%; } }
      @keyframes cwb-imm-breathe { from { transform: scale(1); } to { transform: scale(1.055); } }
      @keyframes cwb-imm-aurora {
        0% { transform: translate3d(-2%, -1%, 0) scale(1); }
        50% { transform: translate3d(2%, 2%, 0) scale(1.04); }
        100% { transform: translate3d(-1%, 3%, 0) scale(1.02); }
      }
      @keyframes cwb-imm-grid { from { background-position: 0 0; } to { background-position: 10px 10px; } }
      @keyframes cwb-imm-pulse { 0%, 100% { opacity: 0.45; transform: scale(0.9); } 50% { opacity: 1; transform: scale(1); } }
      @keyframes cwb-imm-cloud {
        from { transform: translate3d(-5%, 0, 0) scale(0.98); }
        to { transform: translate3d(6%, 2%, 0) scale(1.04); }
      }
      @keyframes cwb-imm-firefly {
        0%, 100% { opacity: 0.18; transform: translate3d(0, 0, 0) scale(0.75); }
        50% { opacity: 0.9; transform: translate3d(14px, -20px, 0) scale(1.15); }
      }
      @keyframes cwb-imm-petal {
        0% { opacity: 0; transform: translate3d(0, -18vh, 0) rotate(0deg); }
        12% { opacity: 0.7; }
        100% { opacity: 0; transform: translate3d(13vw, 110vh, 0) rotate(520deg); }
      }
      @keyframes cwb-imm-twinkle {
        0%, 100% { opacity: 0.18; transform: scale(0.7); }
        50% { opacity: 0.95; transform: scale(1.2); }
      }
      @keyframes cwb-imm-wave {
        from { background-position: 0 0; }
        to { background-position: 80px 0; }
      }
      @keyframes cwb-imm-drift {
        0% { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.8); }
        20% { opacity: 0.75; }
        100% { opacity: 0; transform: translate3d(6vw, -18vh, 0) scale(1.1); }
      }
      @keyframes cwb-imm-rain {
        0% { opacity: 0; transform: translate3d(0, -20vh, 0); }
        8% { opacity: 0.55; }
        100% { opacity: 0; transform: translate3d(-3vw, 110vh, 0); }
      }
      @keyframes cwb-imm-wind {
        0% { opacity: 0; transform: translate3d(-8vw, 0, 0) scale(0.7); }
        15% { opacity: 0.60; }
        100% { opacity: 0; transform: translate3d(14vw, -8vh, 0) scale(1.1); }
      }
      @keyframes cwb-imm-snowfall {
        from { background-position: 0 -112px, 44px -156px; }
        to { background-position: 26px 112px, 78px 156px; }
      }
      @keyframes cwb-imm-wheat {
        from { transform: skewX(-0.6deg) scaleY(1); }
        to { transform: skewX(0.8deg) scaleY(1.012); }
      }
      @keyframes cwb-imm-rays {
        0%, 100% { opacity: 0.30; transform: translate3d(-2%, 0, 0) rotate(-2deg) scale(1); }
        50% { opacity: 0.52; transform: translate3d(1%, -1%, 0) rotate(1deg) scale(1.04); }
      }
      @keyframes cwb-imm-birds {
        from { transform: translate3d(-8px, 2px, 0); }
        to { transform: translate3d(12px, -4px, 0); }
      }
      @keyframes cwb-imm-rainsheet {
        from { background-position: 0 0; }
        to { background-position: -90px 520px; }
      }
      @keyframes cwb-imm-windsheet {
        from { background-position: 0 0; }
        to { background-position: 280px 0; }
      }
      @keyframes cwb-imm-bokeh {
        0%, 100% { opacity: 0.56; transform: translate3d(0, 0, 0) scale(1); }
        50% { opacity: 0.82; transform: translate3d(4px, -6px, 0) scale(1.02); }
      }

      @media (max-width: 1180px) {
        .cwb-imm-layout { width: calc(100% - 36px); grid-template-columns: 208px minmax(0, 1fr) 212px; gap: 14px; }
        .cwb-imm-card { padding: 14px 14px 13px; border-radius: 18px; }
        .cwb-imm-datebig b { font-size: 54px; }
        .cwb-imm-clock { font-size: clamp(64px, 9vw, 100px); }
        .cwb-imm-ring { width: clamp(200px, 20vw, 238px); }
        .cwb-imm-ring-time { font-size: 38px; }
        .cwb-imm-today-num b { font-size: 36px; }
        .cwb-imm-exam-big b { font-size: 40px; }
      }
      @media (max-width: 1060px) {
        .cwb-imm-top { width: calc(100% - 32px); top: 16px; }
        .cwb-imm-layout {
          top: 72px; bottom: 18px; width: calc(100% - 32px);
          grid-template-columns: 220px minmax(0, 1fr);
          grid-template-rows: minmax(0, 1fr) auto; gap: 12px;
        }
        .cwb-imm-side.is-left { grid-column: 1; grid-row: 1; }
        .cwb-imm-hero { grid-column: 2; grid-row: 1; }
        .cwb-imm-side.is-right {
          grid-column: 1 / -1; grid-row: 2; display: grid;
          grid-template-columns: 1.2fr 1fr 1fr; gap: 10px;
        }
        .cwb-imm-calendar { flex: 0 0 auto; }
        .cwb-imm-datebig b { font-size: 48px; }
        .cwb-imm-streak { margin-top: 12px; padding-top: 9px; }
        .cwb-imm-calendar-foot { display: none; }
        .cwb-imm-today, .cwb-imm-exam-card, .cwb-imm-next { min-height: 0; }
        .cwb-imm-weekbars, .cwb-imm-weektotal, .cwb-imm-hint { display: none; }
        .cwb-imm-clock { font-size: clamp(58px, 8.8vw, 88px); }
        .cwb-imm-focus-shell { margin-top: 12px; }
        .cwb-imm-ring { width: clamp(178px, 22vw, 206px); }
        .cwb-imm-ring-time { font-size: 34px; }
        .cwb-imm-quote { margin-top: 10px; }
      }
      @media (max-width: 860px) {
        .cwb-imm-top { width: calc(100% - 24px); top: 12px; }
        .cwb-imm-brand span { display: none; }
        .cwb-imm-live { display: none; }
        .cwb-imm-theme-now { display: none; }
        .cwb-imm-themes { gap: 4px; padding: 3px; max-width: 46vw; overflow-x: auto; scrollbar-width: none; }
        .cwb-imm-themes::-webkit-scrollbar { display: none; }
        .cwb-imm-theme { width: 10px; height: 10px; flex: none; }
        .cwb-imm-theme::after { inset: -5px; }
        .cwb-imm-layout {
          top: 58px; bottom: 8px; width: calc(100% - 24px);
          display: flex; flex-direction: column; overflow-y: auto; gap: 10px;
          scrollbar-width: none;
        }
        .cwb-imm-layout::-webkit-scrollbar { display: none; }
        .cwb-imm-hero { order: 1; flex: 0 0 auto; padding-top: 0; }
        .cwb-imm-side.is-left { order: 2; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .cwb-imm-side.is-right { order: 3; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .cwb-imm-next { display: none; }
        .cwb-imm-today { min-height: 140px; }
        .cwb-imm-exam-card { min-height: 140px; }
        .cwb-imm-calendar, .cwb-imm-phase { min-height: 150px; }
        .cwb-imm-clock { font-size: clamp(64px, 10vw, 84px); }
        .cwb-imm-ring { width: clamp(184px, 26vw, 210px); }
        .cwb-imm-ring-time { font-size: 32px; }
        .cwb-imm-quote { display: none; }
        .cwb-imm-hint { display: none; }
        .cwb-imm-exit { padding: 6px 9px; }
      }
      @media (max-width: 860px) and (orientation: portrait) {
        .cwb-imm[data-theme="water-train"] .cwb-imm-town { width: 34%; height: 32%; bottom: 15%; }
        .cwb-imm[data-theme="water-train"] .cwb-imm-train { left: 33%; width: 35%; height: 10%; bottom: 24%; }
        .cwb-imm[data-theme="water-train"] .cwb-imm-train2 { left: 1.5%; width: 31%; height: 10%; bottom: 24%; }
        .cwb-imm[data-theme="seaside-town"] .cwb-imm-town { right: 18%; width: 20.5%; height: 32%; bottom: 18%; }
        .cwb-imm[data-theme="seaside-town"] .cwb-imm-town2 { width: 19%; height: 24.5%; bottom: 18%; }
        .cwb-imm[data-theme="seaside-town"] .cwb-imm-foreground { height: 22%; }
      }
      @media (max-height: 700px) and (min-width: 1061px) {
        .cwb-imm-layout { top: 70px; bottom: 20px; }
        .cwb-imm-clock { font-size: clamp(56px, 7.6vw, 88px); }
        .cwb-imm-focus-shell { margin-top: 10px; }
        .cwb-imm-ring { width: 196px; }
        .cwb-imm-ring-time { font-size: 32px; }
        .cwb-imm-card { padding: 12px 13px; }
        .cwb-imm-quote { margin-top: 8px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-imm, .cwb-imm-wall, .cwb-imm-wall::before, .cwb-imm-wall::after,
        .cwb-imm-live i, .cwb-imm-auto i, .cwb-imm-scene, .cwb-imm-scene *,
        .cwb-imm-sea::before, .cwb-imm-sea::after { animation: none; }
      }
      @container (max-width: 600px) {
        .cwb-board-inner { padding: 12px 12px 28px; }
        .cwb-board-head { margin-bottom: 12px; gap: 8px; }
        .cwb-board-title { font-size: 19px; }
        .cwb-hero { padding: 13px 14px; border-radius: 12px; }
        .cwb-hero-top { gap: 8px; }
        .cwb-hero-exam { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; text-align: left; width: 100%; margin-top: 0; }
        .cwb-hero-exam b { font-size: 22px; }
        .cwb-hero-exam span { margin-top: 0; }
        .cwb-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
        .cwb-kpi { padding: 9px 11px; border-radius: 10px; }
        .cwb-kpi-value { font-size: 21px; }
        .cwb-grid { grid-template-columns: 1fr; gap: 10px; margin-top: 10px; }
        .cwb-card { padding: 13px 13px; border-radius: 12px; }
        .cwb-tutor { margin-top: 10px; padding: 12px 13px; border-radius: 12px; }
        .cwb-tutor-title { font-size: 15px; }
        .cwb-tutor-input { min-height: 48px; }
        .cwb-tutor-actions { gap: 6px; }
        .cwb-tutor-actions .cwb-btn { flex: 1 1 auto; }
        .cwb-form-grid { grid-template-columns: 1fr; }
        .cwb-row { gap: 7px; }
        .cwb-row-side { font-size: 11px; }
        .cwb-foot { display: block; line-height: 1.7; }
      }
      .cwb-heat { display: flex; gap: 3px; overflow-x: auto; padding: 2px 0 6px; }
      .cwb-heat-col { display: flex; flex-direction: column; gap: 3px; flex: none; }
      .cwb-heat-cell { width: 12px; height: 12px; border-radius: 3px; background: rgba(127,127,127,0.10); }
      .cwb-heat-cell.lv1 { background: rgba(245,158,11,0.38); }
      .cwb-heat-cell.lv2 { background: rgba(76,141,255,0.42); }
      .cwb-heat-cell.lv3 { background: #4c8dff; }
      .cwb-heat-cell.lv-1 { background: transparent; }
      .cwb-heat-legend { display: flex; align-items: center; gap: 10px; margin-top: 6px; font-size: 11px; opacity: 0.55; flex-wrap: wrap; }
      .cwb-heat-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; background: rgba(127,127,127,0.14); }
      .cwb-heat-legend i.lv1 { background: rgba(245,158,11,0.38); }
      .cwb-heat-legend i.lv2 { background: rgba(76,141,255,0.42); }
      .cwb-heat-legend i.lv3 { background: #4c8dff; }
      .cwb-subject { padding: 9px 0; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-subject:last-child { border-bottom: none; }
      .cwb-subject.paused { opacity: 0.72; }
      .cwb-subject-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
      .cwb-subject-name { font-size: 13.5px; font-weight: 550; }
      .cwb-subject-num { font-size: 12px; opacity: 0.68; white-space: nowrap; }
      .cwb-subject-hint { margin-top: 5px; font-size: 11.5px; opacity: 0.56; display: flex; justify-content: space-between; gap: 8px; }
      .cwb-subject-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
      .cwb-subject-ctrl { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
      .cwb-plan-summary { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
      .cwb-plan-summary .cwb-row-sub { margin-top: 0; }
      .cwb-plan-auto { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; font-size: 11px; opacity: .9; }
      .cwb-plan-auto-label { opacity: .66; white-space: nowrap; }
      .cwb-plan-cap {
        margin: 4px 0 10px; padding: 9px 10px;
        border: 1px solid rgba(127,127,127,0.16); border-radius: 9px; background: rgba(127,127,127,0.05);
      }
      .cwb-plan-cap-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; font-size: 11px; opacity: 0.72; }
      .cwb-plan-cap-row b { font-size: 11.5px; font-weight: 600; opacity: 1; color: inherit; }
      .cwb-plan-cap-bar { margin-top: 6px; height: 6px; border-radius: 999px; background: rgba(127,127,127,0.18); overflow: hidden; }
      .cwb-plan-cap-bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #4c8dff, #34d399); transition: width 0.25s ease; }
      .cwb-plan-cap-bar i.is-off { background: rgba(127,127,127,0.5); }
      .cwb-plan-cap-legend { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 6px; font-size: 10.5px; opacity: 0.56; }
      .cwb-plan-switch {
        position: relative; width: 38px; height: 20px; padding: 0; flex: none;
        border-radius: 10px; border: 1px solid rgba(128,128,128,0.45);
        background: rgba(128,128,128,0.22); cursor: pointer;
        transition: background .16s ease, border-color .16s ease;
      }
      .cwb-plan-switch::after {
        content: ""; position: absolute; top: 1px; left: 1px; width: 16px; height: 16px;
        border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.28);
        transition: left .16s ease;
      }
      .cwb-plan-switch[aria-checked="true"] { background: #4c8dff; border-color: #4c8dff; }
      .cwb-plan-switch[aria-checked="true"]::after { left: 19px; }
      .cwb-plan-switch:disabled { opacity: .45; cursor: not-allowed; }
      .cwb-plan-switch:focus-visible { outline: 2px solid rgba(76,141,255,.8); outline-offset: 2px; }
      .cwb-plan { padding: 10px 0; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-plan:last-of-type { border-bottom: none; }
      .cwb-plan.is-on { margin: 0 -4px; padding: 10px 8px; border: 1px solid rgba(34,197,94,0.20); border-radius: 9px; background: rgba(34,197,94,0.045); }
      .cwb-plan-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .cwb-plan-title { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
      .cwb-plan-name { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-plan-kind { flex: none; font-size: 10px; opacity: 0.5; }
      .cwb-plan-meta { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 5px; font-size: 11px; opacity: 0.60; }
      .cwb-plan-note { margin-top: 5px; font-size: 11.5px; opacity: 0.55; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-plan-ctrl { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
      .cwb-plan-empty { border: 1px dashed rgba(245,158,11,0.32); border-radius: 9px; padding: 9px 10px; margin: 6px 0 2px; font-size: 12px; line-height: 1.65; color: #b45309; background: rgba(245,158,11,0.05); }
      .cwb-plan-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
      .cwb-plan-form .cwb-form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .cwb-form-hint { margin-top: 7px; font-size: 11px; line-height: 1.55; opacity: 0.56; }
      .cwb-explain-intro { margin: 0 0 10px; font-size: 11.5px; line-height: 1.65; opacity: 0.62; }
      .cwb-explain-grid { display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 7px; margin-bottom: 8px; }
      .cwb-explain-grid .cwb-field-label { font-size: 10.5px; }
      .cwb-explain-text { min-height: 118px; resize: vertical; line-height: 1.65; font-size: 12px; }
      .cwb-explain-actions { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
      .cwb-explain-last { margin-top: 9px; padding: 8px 9px; border: 1px solid rgba(34,197,94,0.28); background: rgba(34,197,94,0.055); border-radius: 8px; font-size: 11.5px; line-height: 1.6; }
      .cwb-explain-last a { color: #4c8dff; text-decoration: none; font-weight: 600; }
      .cwb-explain-list { margin-top: 10px; border-top: 1px solid rgba(127,127,127,0.12); padding-top: 7px; }
      .cwb-explain-item { display: flex; align-items: baseline; gap: 8px; padding: 4px 0; border-bottom: 1px solid rgba(127,127,127,0.09); font-size: 11.5px; }
      .cwb-explain-item:last-child { border-bottom: none; }
      .cwb-explain-item a { flex: 1; min-width: 0; color: inherit; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-explain-item a:hover { color: #4c8dff; }
      .cwb-explain-item span { flex: none; font-size: 10.5px; opacity: 0.45; }
      @container (max-width: 520px) {
        .cwb-explain-grid { grid-template-columns: 1fr; }
      }
      .cwb-mini { font: inherit; font-size: 11.5px; line-height: 1.4; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(127,127,127,0.28); background: transparent; color: inherit; cursor: pointer; }
      .cwb-mini:hover { background: rgba(127,127,127,0.10); }
      .cwb-mini:disabled { opacity: 0.45; cursor: not-allowed; }
      .cwb-mini.danger { color: #e5484d; border-color: rgba(229,72,77,0.35); }
      .cwb-mini.danger:hover { background: rgba(229,72,77,0.08); }
      .cwb-mini.primary { color: #4c8dff; border-color: rgba(76,141,255,0.45); background: rgba(76,141,255,0.08); }
      .cwb-mini.primary:hover { background: rgba(76,141,255,0.16); }
      .cwb-form { border: 1px solid rgba(76,141,255,0.28); background: rgba(76,141,255,0.05); border-radius: 10px; padding: 12px; margin: 10px 0; }
      .cwb-form-title { font-size: 13px; font-weight: 600; margin-bottom: 9px; }
      .cwb-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; }
      .cwb-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .cwb-field-label { font-size: 11.5px; opacity: 0.62; }
      .cwb-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px; padding: 6px 8px; border-radius: 7px; border: 1px solid rgba(127,127,127,0.28); background: rgba(127,127,127,0.06); color: inherit; }
      .cwb-input:focus { outline: 2px solid rgba(76,141,255,0.38); outline-offset: 1px; }
      .cwb-form-static { font-size: 12.5px; opacity: 0.72; padding: 6px 0; }
      .cwb-form-actions { display: flex; gap: 8px; margin-top: 11px; }
      .cwb-msg { margin: 8px 0; border: 1px solid rgba(34,197,94,0.32); background: rgba(34,197,94,0.08); border-radius: 9px; padding: 8px 10px; font-size: 12px; color: #15803d; }
      .cwb-bar.paused > i { background: rgba(127,127,127,0.6); }
      .cwb-note-tools { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; margin-bottom: 10px; }
      .cwb-note-tools .cwb-input { width: auto; min-width: 112px; }
      .cwb-note-tools .cwb-note-search { flex: 1 1 160px; min-width: 140px; }
      .cwb-note-chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 2px 0 8px; }
      .cwb-chip { font: inherit; font-size: 11.5px; line-height: 1.5; padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(127,127,127,0.24); background: transparent; color: inherit; cursor: pointer; opacity: 0.78; }
      .cwb-chip:hover { background: rgba(127,127,127,0.10); }
      .cwb-chip.active { border-color: #4c8dff; background: rgba(76,141,255,0.14); color: #4c8dff; opacity: 1; }
      .cwb-note-list { max-height: 430px; overflow: auto; padding-right: 2px; }
      .cwb-note { padding: 9px 0; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-note:last-child { border-bottom: none; }
      .cwb-note-button { display: block; width: 100%; border: 0; border-bottom: 1px solid rgba(127,127,127,0.14); background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
      .cwb-note-button:last-child { border-bottom: none; }
      .cwb-note-button:hover { background: rgba(76,141,255,0.06); }
      .cwb-note-dialog-mask { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(4,8,18,0.78); backdrop-filter: blur(8px); }
      .cwb-note-dialog { display: flex; flex-direction: column; width: min(860px, 94vw); max-height: 88vh; overflow: hidden; border: 1px solid rgba(127,127,127,0.24); border-radius: 14px; background: #101827; box-shadow: 0 24px 80px rgba(0,0,0,0.5); }
      .cwb-note-dialog-head { display: flex; align-items: flex-start; gap: 10px; flex-wrap: wrap; padding: 11px 13px; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-note-dialog-title { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 3px; }
      .cwb-note-dialog-title b { font-size: 15px; line-height: 1.35; }
      .cwb-note-dialog-title span { font-size: 10px; opacity: 0.48; }
      .cwb-note-dialog-body { min-height: 0; overflow: auto; padding: 14px 16px 18px; }
      .cwb-note-dialog-body .cwb-md { max-width: 760px; margin: 0 auto; }
      .cwb-note-editor { width: 100%; min-height: 48vh; max-height: 62vh; box-sizing: border-box; resize: vertical; padding: 12px 14px; border: 1px solid rgba(127,127,127,0.28); border-radius: 9px; background: #0b1220; color: #e6edf7; font: 13px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; outline: none; }
      .cwb-note-editor:focus { border-color: rgba(76,141,255,0.70); box-shadow: 0 0 0 2px rgba(76,141,255,0.16); }
      .cwb-note-editor:disabled { opacity: 0.65; }
      .cwb-note-save { background: rgba(76,141,255,0.16); border-color: rgba(76,141,255,0.45); }
      .cwb-note-dialog-foot { display: flex; justify-content: flex-end; gap: 6px; padding: 9px 13px 11px; border-top: 1px solid rgba(127,127,127,0.12); background: #0d1421; }
      .cwb-note-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
      .cwb-note-title { flex: 1 1 150px; min-width: 0; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-note-date { margin-left: auto; font-size: 11px; opacity: 0.48; white-space: nowrap; }
      .cwb-note-excerpt { margin-top: 4px; font-size: 12px; line-height: 1.55; opacity: 0.7; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .cwb-note-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 5px; font-size: 10.5px; opacity: 0.5; }
      .cwb-mini-tag { padding: 1px 6px; border-radius: 999px; background: rgba(127,127,127,0.12); font-size: 10.5px; }
      .cwb-span2 { grid-column: 1 / -1; }
      .cwb-textarea { min-height: 96px; resize: vertical; line-height: 1.6; }
      .cwb-notes-wrap { margin-top: 10px; }
      .cwb-daily-kpi-wrap { container-type: inline-size; }
      .cwb-daily-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 9px 0 10px; }
      .cwb-daily-kpi { box-sizing: border-box; border: 1px solid rgba(150,180,220,0.18); border-radius: 9px; padding: 8px 9px; background: rgba(12,22,38,0.55); }
      .cwb-daily-kpi b { display: block; font-size: 17px; line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; }
      .cwb-daily-kpi span { display: block; margin-top: 2px; font-size: 10px; line-height: 1.35; opacity: 0.58; }
      @container (max-width: 500px) {
        .cwb-daily-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
      }
      .cwb-daily-progress { height: 6px; border-radius: 999px; background: rgba(127,127,127,0.16); overflow: hidden; margin: 2px 0 10px; }
      .cwb-daily-progress > i { display: block; height: 100%; border-radius: inherit; background: #4c8dff; }
      .cwb-daily-tools { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; margin: 6px 0 10px; }
      .cwb-daily-tools .cwb-input { width: auto; min-width: 108px; }
      .cwb-daily-tools .cwb-note-search { flex: 1 1 150px; min-width: 130px; }
      .cwb-cal { margin-top: 2px; }
      .cwb-cal-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 3px; }
      .cwb-cal-month-title { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
      .cwb-cal-month-title b { font-size: 16px; line-height: 1.25; font-weight: 650; letter-spacing: -0.02em; }
      .cwb-cal-month-title span { font-size: 9.5px; opacity: 0.42; white-space: nowrap; }
      .cwb-cal-head-actions { display: flex; align-items: center; gap: 3px; margin-left: auto; }
      .cwb-cal-head-actions button { height: 22px; min-width: 22px; padding: 0 5px; border: 1px solid rgba(127,127,127,0.16); border-radius: 6px; background: rgba(15,23,38,0.6); color: inherit; font: 12px/20px inherit; cursor: pointer; opacity: 0.78; }
      .cwb-cal-head-actions button:hover { opacity: 1; border-color: rgba(76,141,255,0.4); background: rgba(76,141,255,0.10); }
      .cwb-cal-head-actions .cwb-cal-today { font-size: 9.5px; font-family: inherit; opacity: 0.62; }
      .cwb-cal-hint { margin: 0 0 5px; font-size: 9px; line-height: 1.4; opacity: 0.38; display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
      .cwb-cal-month-stats { margin-left: auto; opacity: 0.95; color: #7fb4ff; font-weight: 600; white-space: nowrap; }
      .cwb-cal-weekdays { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; padding: 0 1px; margin: 1px 0 2px; }
      .cwb-cal-weekdays span { text-align: center; font-size: 9px; line-height: 1.4; opacity: 0.4; }
      .cwb-cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; touch-action: pan-y; user-select: none; }
      .cwb-cal-day { position: relative; min-width: 0; min-height: 64px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 1px; padding: 5px 2px 4px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: inherit; font: inherit; text-align: center; cursor: pointer; transition: background .15s ease, border-color .15s ease; }
      .cwb-cal-day:hover { background: rgba(76,141,255,0.09); border-color: rgba(76,141,255,0.18); }
      .cwb-cal-day.is-out { opacity: 0.25; }
      .cwb-cal-day.is-on { border-color: rgba(76,141,255,0.55); background: rgba(76,141,255,0.12); }
      .cwb-cal-day.is-today .cwb-cal-daynum { background: #4c8dff; color: #fff; box-shadow: 0 3px 10px rgba(76,141,255,0.28); }
      .cwb-cal-day.is-on .cwb-cal-daynum { color: #a8c7ff; }
      .cwb-cal-day.is-today .cwb-cal-daynum { color: #fff; }
      .cwb-cal-daynum { width: 27px; height: 27px; display: flex; align-items: center; justify-content: center; border-radius: 50%; font-size: 14px; line-height: 1; font-weight: 600; font-variant-numeric: tabular-nums; }
      .cwb-cal-dots { display: flex; align-items: center; justify-content: center; gap: 2px; height: 5px; margin-top: 1px; }
      .cwb-cal-dot { width: 5px; height: 5px; border-radius: 50%; background: #4c8dff; }
      .cwb-cal-dot.is-study { background: #f59e0b; }
      .cwb-cal-lunar { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8px; line-height: 1.2; opacity: 0.42; }
      .cwb-cal-panel { margin-top: 7px; padding: 8px; border: 1px solid rgba(127,127,127,0.13); border-radius: 10px; background: rgba(12,22,38,0.42); }
      .cwb-cal-panel-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; margin-bottom: 7px; }
      .cwb-cal-panel-head b { font-size: 12.5px; font-weight: 600; }
      .cwb-cal-panel-head span { font-size: 9.5px; opacity: 0.46; }
      .cwb-cal-panel-head em { margin-left: auto; font-style: normal; font-size: 9.5px; opacity: 0.5; }
      .cwb-cal-notes { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 5px; }
      .cwb-cal-empty { padding: 8px 4px; font-size: 10.5px; line-height: 1.55; opacity: 0.45; }
      .cwb-daily-note { width: 100%; border: 1px solid rgba(150,180,220,0.16); border-radius: 8px; background: rgba(12,22,38,0.42); color: inherit; text-align: left; padding: 7px 8px; cursor: pointer; font: inherit; }
      .cwb-daily-note:hover { border-color: rgba(76,141,255,0.42); background: rgba(76,141,255,0.06); }
      .cwb-daily-note-title { display: block; font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-daily-note-meta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 3px; font-size: 10.5px; opacity: 0.5; }
      .cwb-daily-detail { padding-top: 2px; }
      .cwb-daily-detail-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 9px; }
      .cwb-daily-detail h3 { margin: 8px 0 4px; font-size: 17px; line-height: 1.35; }
      .cwb-daily-detail-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 10.5px; opacity: 0.5; margin-bottom: 10px; }
      .cwb-file-input { display: none; }
      .cwb-daily-import-ok { margin: 8px 0; padding: 7px 9px; border-radius: 7px; background: rgba(46,160,67,0.10); border: 1px solid rgba(46,160,67,0.22); color: #2e9e4f; font-size: 11.5px; }
      .cwb-daily-attachment { margin: 4px 0 12px; border: 1px solid rgba(127,127,127,0.18); border-radius: 9px; overflow: hidden; background: rgba(127,127,127,0.035); }
      .cwb-daily-attachment-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 7px 9px; border-bottom: 1px solid rgba(127,127,127,0.14); font-size: 11px; opacity: 0.7; }
      .cwb-daily-attachment-head a { margin-left: auto; color: #4c8dff; text-decoration: none; }
      .cwb-daily-attachment-img { display: block; width: 100%; max-height: 430px; object-fit: contain; background: rgba(0,0,0,0.06); }
      .cwb-daily-pdf { display: block; width: 100%; height: 430px; border: 0; background: #fff; }
      .cwb-daily-attachment-hint { padding: 6px 9px; font-size: 10.5px; opacity: 0.45; }
      .cwb-resource-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 4px 0 10px; }
      .cwb-resource-kpi { border: 1px solid rgba(127,127,127,0.16); border-radius: 8px; padding: 7px 6px; text-align: center; background: rgba(127,127,127,0.025); }
      .cwb-resource-kpi b { display: block; font-size: 17px; line-height: 1.15; }
      .cwb-resource-kpi span { display: block; margin-top: 2px; font-size: 10px; opacity: 0.5; }
      .cwb-resource-tools { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin: 2px 0 12px; }
      .cwb-resource-tools a.cwb-btn { text-decoration: none; display: inline-flex; align-items: center; }
      .cwb-resource-section { margin: 14px 0 4px; }
      .cwb-resource-section-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 7px; }
      .cwb-resource-section-head h4 { margin: 0; font-size: 12.5px; }
      .cwb-resource-section-head span { margin-left: auto; font-size: 10px; opacity: 0.42; }
      .cwb-resource-group { margin: 0 0 10px; }
      .cwb-resource-group-name { margin: 0 0 5px; font-size: 10.5px; opacity: 0.48; }
      .cwb-resource-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
      .cwb-resource-card { position: relative; display: block; width: 100%; padding: 0; overflow: hidden; border: 1px solid rgba(127,127,127,0.16); border-radius: 8px; background: rgba(127,127,127,0.025); color: inherit; text-align: left; cursor: pointer; font: inherit; }
      .cwb-resource-card:hover { border-color: rgba(76,141,255,0.45); }
      .cwb-resource-card img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: rgba(127,127,127,0.06); }
      .cwb-resource-card-title { display: block; padding: 5px 6px 6px; font-size: 10.5px; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-resource-card-index { position: absolute; top: 4px; left: 4px; padding: 1px 4px; border-radius: 4px; background: rgba(0,0,0,0.55); color: #fff; font-size: 9px; }
      .cwb-resource-preview { margin: 0 0 12px; padding: 7px; border: 1px solid rgba(76,141,255,0.28); border-radius: 9px; background: rgba(76,141,255,0.045); }
      .cwb-resource-preview-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 12px; }
      .cwb-resource-preview-head .cwb-mini { margin-left: auto; }
      .cwb-resource-preview img { display: block; width: 100%; max-height: 380px; object-fit: contain; border-radius: 5px; background: rgba(0,0,0,0.05); }
      .cwb-resource-preview-path { margin-top: 5px; font-size: 9.5px; opacity: 0.38; overflow-wrap: anywhere; }
      .cwb-resource-doc-row { display: flex; align-items: flex-start; gap: 8px; padding: 7px 0; border-bottom: 1px solid rgba(127,127,127,0.12); }
      .cwb-resource-doc-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .cwb-resource-doc-info b { font-size: 12px; }
      .cwb-resource-doc-info span { font-size: 10.5px; opacity: 0.56; }
      .cwb-resource-doc-info .cwb-resource-doc-hint { opacity: 0.38; font-size: 10px; }
      .cwb-resource-doc-row > .cwb-mini, .cwb-resource-doc-row > a.cwb-mini { flex: none; text-decoration: none; }
      .cwb-resource-doc-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
      .cwb-resource-doc-head .cwb-mini { flex: none; }
      .cwb-resource-md { max-height: 640px; overflow: auto; padding-right: 4px; }
      .cwb-resource-formula { max-height: 520px; overflow: auto; }
      .cwb-resource-formula table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
      .cwb-resource-formula th, .cwb-resource-formula td { border-bottom: 1px solid rgba(127,127,127,0.14); padding: 5px 4px; text-align: left; vertical-align: top; }
      .cwb-resource-formula th { position: sticky; top: 0; background: rgba(20,28,44,0.92); font-weight: 600; }
      .cwb-resource-note { padding: 7px 0; font-size: 11.5px; line-height: 1.6; }
      .cwb-resource-note p { margin: 0 0 7px; }
      .cwb-resource-note a { color: #4c8dff; text-decoration: none; }
      .cwb-resource-note code { display: inline-block; padding: 3px 6px; border-radius: 5px; background: rgba(127,127,127,0.12); font-size: 10.5px; overflow-wrap: anywhere; }
      .cwb-tutor {
        margin-top: 14px; padding: 16px 18px; border-radius: 14px;
        border: 1px solid rgba(96,158,255,0.42);
        background: linear-gradient(135deg, rgba(17,28,48,0.94), rgba(21,35,60,0.90));
        box-shadow: 0 10px 26px rgba(0,0,0,0.16);
        backdrop-filter: blur(12px);
      }
      .cwb-tutor-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .cwb-tutor-eyebrow { font-size: 10px; letter-spacing: 0.14em; opacity: 0.66; font-weight: 600; }
      .cwb-tutor-title { margin-top: 3px; font-size: 16px; line-height: 1.4; font-weight: 650; }
      .cwb-tutor-sub { margin-top: 4px; font-size: 11.5px; line-height: 1.6; opacity: 0.78; }
      .cwb-tutor-input { margin-top: 10px; min-height: 58px; line-height: 1.6; resize: vertical; background: rgba(8,14,26,0.56); border-color: rgba(126,156,196,0.34); }
      .cwb-tutor-input::placeholder { color: rgba(218,228,244,0.48); }
      .cwb-tutor-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
      .cwb-tutor-actions .cwb-btn { font-size: 12px; padding: 5px 11px; background: rgba(255,255,255,0.07); border-color: rgba(160,184,216,0.28); }
      .cwb-tutor-actions .cwb-btn:hover { background: rgba(255,255,255,0.13); }
      .cwb-tutor-actions .cwb-btn.primary { background: #4c8dff; border-color: #4c8dff; color: #fff; }
      .cwb-tutor-actions .cwb-btn.primary:hover { background: #3f7ce8; }
      .cwb-tutor-hint { margin-top: 7px; font-size: 10.5px; line-height: 1.6; opacity: 0.64; }
      .cwb-tutor-weak { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(127,127,127,0.18); }
      .cwb-tutor-weak > summary { list-style: none; cursor: pointer; }
      .cwb-tutor-weak > summary::-webkit-details-marker { display: none; }
      .cwb-tutor-weak > summary::before { content: "▸"; margin-right: 4px; opacity: 0.55; }
      .cwb-tutor-weak[open] > summary::before { content: "▾"; }
      .cwb-tutor-weak-head { display: flex; align-items: center; margin-bottom: 2px; font-size: 10.5px; letter-spacing: 0.04em; opacity: 0.66; }
      .cwb-weak-row {
        display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 0;
        border: 0; border-bottom: 1px dashed rgba(127,127,127,0.15);
        background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer;
      }
      .cwb-weak-row:last-child { border-bottom: 0; }
      .cwb-weak-row:hover .cwb-weak-title { color: #4c8dff; }
      .cwb-weak-rank {
        flex: none; width: 18px; height: 18px; border-radius: 5px; text-align: center;
        font-size: 10px; line-height: 18px; background: rgba(76,141,255,0.14); color: #4c8dff;
      }
      .cwb-weak-title { min-width: 0; font-size: 12.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-weak-meta { margin-left: auto; flex: none; font-size: 10.5px; opacity: 0.55; white-space: nowrap; }
      .cwb-tutor-weak-empty { padding: 5px 0 2px; font-size: 11.5px; line-height: 1.6; opacity: 0.55; }
      .cwb-resource-banner { display: flex; align-items: center; gap: 10px; margin: 12px 0 4px; padding: 9px 11px; border: 1px solid rgba(76,141,255,0.24); border-radius: 10px; background: linear-gradient(120deg, rgba(30,54,92,0.58), rgba(12,22,38,0.42)); }
      .cwb-resource-banner-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .cwb-resource-banner-copy b { font-size: 12.5px; }
      .cwb-resource-banner-copy span { font-size: 10.5px; opacity: 0.55; overflow-wrap: anywhere; }
      .cwb-resource-banner .cwb-btn { flex: none; margin-left: auto; }

      /* ── 学习资源库（分类 / 搜索 / 收藏 / 掌握状态） ── */
      .cwb-rl { display: flex; flex-direction: column; gap: 10px; padding: 10px; border: 1px solid rgba(127,127,127,0.14); border-radius: 16px; background: linear-gradient(180deg, rgba(10,16,28,0.82), rgba(10,16,28,0.66)); backdrop-filter: blur(14px); }
      .cwb-resource-board { padding: 8px; }
      .cwb-resource-board > .cwb-card { margin: 0; }
      .cwb-daily-board { padding: 8px; }
      .cwb-daily-board > .cwb-card { margin: 0; }
      .cwb-rl * { box-sizing: border-box; }
      .cwb-rl-hero { position: relative; overflow: hidden; display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 16px 16px 15px; border: 1px solid rgba(76,141,255,0.26); border-radius: 14px; background: radial-gradient(120% 180% at 0% 0%, rgba(76,141,255,0.24), transparent 55%), radial-gradient(100% 160% at 100% 0%, rgba(124,92,255,0.18), transparent 55%), linear-gradient(180deg, rgba(21,32,53,0.94), rgba(13,21,36,0.92)); }
      .cwb-rl-hero::after { content: ""; position: absolute; right: -30px; top: -40px; width: 120px; height: 120px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.08); }
      .cwb-rl-hero-copy { position: relative; z-index: 1; min-width: 0; }
      .cwb-rl-kicker { display: block; font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.5; }
      .cwb-rl-hero h3 { margin: 5px 0 4px; font-size: 17px; line-height: 1.35; font-weight: 650; letter-spacing: -0.01em; }
      .cwb-rl-hero p { margin: 0; font-size: 10.5px; line-height: 1.55; opacity: 0.58; max-width: 300px; }
      .cwb-rl-progress { position: relative; z-index: 1; flex: none; width: 92px; text-align: right; }
      .cwb-rl-progress-num b { display: block; font-size: 20px; line-height: 1.05; font-variant-numeric: tabular-nums; }
      .cwb-rl-progress-num span { font-size: 9.5px; opacity: 0.5; }
      .cwb-rl-progress-bar { height: 5px; margin-top: 7px; border-radius: 999px; background: rgba(127,127,127,0.18); overflow: hidden; }
      .cwb-rl-progress-bar i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #4c8dff, #7c5cff); transition: width .2s ease; }
      .cwb-rl-resume { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 11px; border: 1px solid rgba(76,141,255,0.22); border-radius: 10px; background: rgba(76,141,255,0.06); color: inherit; text-align: left; cursor: pointer; font: inherit; }
      .cwb-rl-resume:hover { background: rgba(76,141,255,0.10); }
      .cwb-rl-resume-kicker { flex: none; font-size: 9.5px; opacity: 0.5; }
      .cwb-rl-resume b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; font-weight: 600; }
      .cwb-rl-resume-go { margin-left: auto; color: #6b9cff; font-size: 15px; }
      .cwb-rl-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
      .cwb-rl-stat { box-sizing: border-box; padding: 7px 6px; border: 1px solid rgba(127,127,127,0.13); border-radius: 8px; background: rgba(15,23,38,0.72); text-align: center; }
      .cwb-rl-stat b { display: block; font-size: 17px; line-height: 1.1; font-weight: 650; font-variant-numeric: tabular-nums; }
      .cwb-rl-stat span { display: block; margin-top: 1px; font-size: 9.5px; opacity: 0.55; }
      .cwb-rl-stat em { display: none; }
      .cwb-rl-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .cwb-rl-tool-btn { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border: 1px solid rgba(127,127,127,0.20); border-radius: 7px; background: transparent; color: inherit; text-decoration: none; font: inherit; font-size: 10.5px; cursor: pointer; }
      .cwb-rl-tool-btn:hover { background: rgba(127,127,127,0.08); border-color: rgba(76,141,255,0.35); }
      .cwb-rl-tools-note { margin-left: auto; font-size: 9.5px; opacity: 0.4; }
      .cwb-rl-tabs { display: flex; gap: 3px; padding: 3px; border: 1px solid rgba(127,127,127,0.13); border-radius: 10px; background: rgba(15,23,38,0.66); }
      .cwb-rl-tab { flex: 1; display: flex; align-items: center; justify-content: center; gap: 5px; padding: 6px 4px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; font-size: 10.5px; cursor: pointer; opacity: 0.58; }
      .cwb-rl-tab:hover { opacity: 0.85; background: rgba(127,127,127,0.06); }
      .cwb-rl-tab.is-on { opacity: 1; background: rgba(76,141,255,0.14); color: #cfe0ff; box-shadow: inset 0 0 0 1px rgba(76,141,255,0.24); }
      .cwb-rl-tab em { font-style: normal; min-width: 17px; padding: 0 4px; border-radius: 999px; background: rgba(127,127,127,0.14); font-size: 9px; line-height: 16px; text-align: center; opacity: 0.8; }
      .cwb-rl-tab.is-on em { background: rgba(76,141,255,0.22); color: #dceaff; }
      .cwb-rl-view { display: flex; flex-direction: column; gap: 8px; }
      .cwb-rl-filter { display: flex; flex-direction: column; gap: 7px; }
      .cwb-rl-toolbar { display: flex; gap: 6px; align-items: center; }
      .cwb-rl-search { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 8px; border: 1px solid rgba(127,127,127,0.18); border-radius: 8px; background: rgba(15,23,38,0.72); }
      .cwb-rl-search:focus-within { border-color: rgba(76,141,255,0.5); background: rgba(76,141,255,0.06); }
      .cwb-rl-search-icon { font-size: 15px; opacity: 0.45; transform: translateY(-1px); }
      .cwb-rl-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; font-size: 11px; }
      .cwb-rl-search input::placeholder { color: currentColor; opacity: 0.38; }
      .cwb-rl-clear { flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: rgba(127,127,127,0.14); color: inherit; font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; opacity: 0.7; }
      .cwb-rl-sort { flex: none; display: flex; gap: 2px; padding: 2px; border: 1px solid rgba(127,127,127,0.13); border-radius: 8px; background: rgba(15,23,38,0.66); }
      .cwb-rl-sort button { padding: 4px 6px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 9.5px; cursor: pointer; opacity: 0.5; }
      .cwb-rl-sort button:hover { opacity: 0.8; }
      .cwb-rl-sort button.is-on { opacity: 1; background: rgba(76,141,255,0.16); color: #d5e4ff; }
      .cwb-rl-filter-row { display: flex; align-items: flex-start; gap: 6px; }
      .cwb-rl-filter-label { flex: none; width: 24px; padding-top: 5px; font-size: 9.5px; opacity: 0.38; }
      .cwb-rl-chips { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
      .cwb-rl-chip-btn { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border: 1px solid rgba(127,127,127,0.15); border-radius: 999px; background: rgba(15,23,38,0.55); color: inherit; font: inherit; font-size: 9.5px; line-height: 16px; cursor: pointer; opacity: 0.62; }
      .cwb-rl-chip-btn:hover { opacity: 0.9; border-color: rgba(76,141,255,0.32); }
      .cwb-rl-chip-btn.is-on { opacity: 1; border-color: rgba(76,141,255,0.42); background: rgba(76,141,255,0.13); color: #dbe8ff; }
      .cwb-rl-chip-btn em { font-style: normal; font-size: 8.5px; opacity: 0.55; }
      .cwb-rl-result { display: flex; align-items: baseline; gap: 5px; padding: 1px 1px 0; font-size: 9.5px; opacity: 0.55; }
      .cwb-rl-result b { font-size: 11px; opacity: 1; }
      .cwb-rl-result span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-rl-clear-result { margin-left: auto; padding: 0; border: 0; background: transparent; color: #6b9cff; font: inherit; font-size: 9.5px; cursor: pointer; }
      .cwb-rl-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .cwb-rl-card { box-sizing: border-box; position: relative; overflow: hidden; border: 1px solid rgba(127,127,127,0.15); border-radius: 10px; background: rgba(15,23,38,0.9); color: inherit; cursor: pointer; transition: transform .15s ease, border-color .15s ease, box-shadow .15s ease; }
      .cwb-rl-card:hover { transform: translateY(-1px); border-color: rgba(76,141,255,0.45); box-shadow: 0 6px 18px rgba(0,0,0,0.16); }
      .cwb-rl-thumb { position: relative; overflow: hidden; background: #f5f7fb; }
      .cwb-rl-thumb img { display: block; width: 100%; aspect-ratio: 4 / 5; object-fit: cover; object-position: center 55%; background: #fff; }
      .cwb-rl-order { position: absolute; top: 5px; left: 5px; min-width: 19px; padding: 1px 4px; border-radius: 4px; background: rgba(8,14,26,0.72); color: #fff; font-size: 8.5px; line-height: 15px; text-align: center; letter-spacing: 0.03em; backdrop-filter: blur(4px); }
      .cwb-rl-fav { position: absolute; top: 4px; right: 4px; width: 21px; height: 21px; padding: 0; border: 0; border-radius: 50%; background: rgba(8,14,26,0.56); color: rgba(255,255,255,0.72); font-size: 13px; line-height: 21px; text-align: center; cursor: pointer; opacity: 0.35; transition: opacity .15s ease, color .15s ease, background .15s ease; }
      .cwb-rl-card:hover .cwb-rl-fav, .cwb-rl-fav.is-on { opacity: 1; }
      .cwb-rl-fav:hover { background: rgba(8,14,26,0.82); color: #ffd166; }
      .cwb-rl-fav.is-on { color: #ffd166; }
      .cwb-rl-state { position: absolute; left: 5px; bottom: 5px; padding: 1px 5px; border-radius: 999px; font-size: 8px; line-height: 14px; color: #fff; background: rgba(8,14,26,0.58); backdrop-filter: blur(4px); }
      .cwb-rl-state.is-mastered { background: rgba(34,150,94,0.82); }
      .cwb-rl-state.is-learning { background: rgba(56,120,230,0.82); }
      .cwb-rl-state.is-new { color: rgba(255,255,255,0.72); }
      .cwb-rl-card-body { padding: 6px 7px 7px; }
      .cwb-rl-card-title { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 11px; line-height: 1.35; font-weight: 600; }
      .cwb-rl-card-meta { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
      .cwb-rl-chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: rgba(76,141,255,0.10); color: #8fb6ff; font-size: 8.5px; line-height: 14px; }
      .cwb-rl-chapter { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; opacity: 0.38; }
      .cwb-rl-topics { display: flex; gap: 3px; flex-wrap: wrap; margin-top: 4px; }
      .cwb-rl-topics span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 4px; border-radius: 3px; background: rgba(127,127,127,0.08); font-size: 8px; line-height: 13px; opacity: 0.55; }
      .cwb-rl-empty { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 26px 16px; border: 1px dashed rgba(127,127,127,0.2); border-radius: 10px; text-align: center; }
      .cwb-rl-empty b { font-size: 12px; }
      .cwb-rl-empty span { font-size: 10.5px; line-height: 1.55; opacity: 0.5; }
      .cwb-rl-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; margin: 2px 0 2px; }
      .cwb-rl-section-head h4 { margin: 0; font-size: 12px; }
      .cwb-rl-section-head span { display: block; margin-top: 2px; font-size: 9.5px; opacity: 0.42; }
      .cwb-rl-section-count { flex: none; font-size: 9.5px; opacity: 0.4; }
      .cwb-rl-doc-row { display: flex; align-items: center; gap: 8px; padding: 8px 2px; border-bottom: 1px solid rgba(127,127,127,0.11); }
      .cwb-rl-doc-row:last-child { border-bottom: 0; }
      .cwb-rl-doc-icon { flex: none; width: 27px; height: 27px; border-radius: 7px; background: rgba(76,141,255,0.10); color: #8fb6ff; font-size: 11px; line-height: 27px; text-align: center; }
      .cwb-rl-doc-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .cwb-rl-doc-info b { font-size: 11.5px; }
      .cwb-rl-doc-info span { font-size: 9.5px; opacity: 0.52; }
      .cwb-rl-doc-info em { font-size: 9px; font-style: normal; opacity: 0.35; }
      .cwb-rl-doc-row > .cwb-mini, .cwb-rl-doc-row > a.cwb-mini { flex: none; text-decoration: none; }
      .cwb-quiz-run {
        margin: 4px 0 14px; padding: 12px; border-radius: 12px;
        border: 1px solid rgba(76,141,255,0.26);
        background: linear-gradient(160deg, rgba(20,34,60,0.78), rgba(10,18,34,0.66));
      }
      .cwb-quiz-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .cwb-quiz-head > div:first-child { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .cwb-quiz-head b { font-size: 13px; }
      .cwb-quiz-head span { font-size: 10px; opacity: 0.52; }
      .cwb-quiz-head-actions { display: flex; gap: 5px; flex-wrap: wrap; }
      .cwb-quiz-filters { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 9px; }
      .cwb-quiz-chip {
        font: inherit; font-size: 10px; line-height: 1.4; padding: 3px 8px; border-radius: 999px; cursor: pointer;
        border: 1px solid rgba(127,127,127,0.25); background: transparent; color: inherit; opacity: 0.62; white-space: nowrap;
      }
      .cwb-quiz-chip:hover { opacity: 0.95; background: rgba(255,255,255,0.06); }
      .cwb-quiz-chip.is-on { opacity: 1; color: #cfe0ff; border-color: rgba(76,141,255,0.6); background: rgba(76,141,255,0.18); }
      .cwb-quiz-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 9px; font-size: 10px; opacity: 0.72; }
      .cwb-quiz-only { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
      .cwb-quiz-only input { width: 12px; height: 12px; margin: 0; accent-color: #5b8cff; }
      .cwb-quiz-count { margin-left: auto; opacity: 0.72; }
      .cwb-quiz-keys { opacity: 0.62; font-size: 10px; white-space: nowrap; }
      .cwb-quiz-card { margin-top: 9px; padding: 11px 12px; border-radius: 10px; background: rgba(8,14,26,0.46); border: 1px solid rgba(127,127,127,0.14); }
      .cwb-quiz-question { font-size: 13px; line-height: 1.6; font-weight: 600; }
      .cwb-quiz-options { display: flex; flex-direction: column; gap: 6px; margin-top: 9px; }
      .cwb-quiz-option {
        display: flex; align-items: flex-start; gap: 8px; width: 100%; text-align: left; font: inherit; font-size: 12px; line-height: 1.55;
        padding: 7px 9px; border-radius: 8px; cursor: pointer; color: inherit;
        border: 1px solid rgba(127,127,127,0.22); background: rgba(255,255,255,0.03);
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .cwb-quiz-option:hover:not(:disabled) { border-color: rgba(76,141,255,0.55); background: rgba(76,141,255,0.10); }
      .cwb-quiz-option:disabled { cursor: default; }
      .cwb-quiz-option b { flex: none; width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; border: 1px solid rgba(127,127,127,0.35); opacity: 0.72; }
      .cwb-quiz-option.is-answer { border-color: rgba(46,196,166,0.70); background: rgba(46,196,166,0.14); }
      .cwb-quiz-option.is-answer b { color: #063c31; background: #5fe0c4; border-color: #5fe0c4; opacity: 1; }
      .cwb-quiz-option.is-wrong { border-color: rgba(255,99,99,0.65); background: rgba(255,99,99,0.12); }
      .cwb-quiz-option.is-wrong b { color: #4a0b0b; background: #ff8b8b; border-color: #ff8b8b; opacity: 1; }
      .cwb-quiz-explain { margin-top: 9px; padding: 8px 10px; border-radius: 8px; font-size: 11px; line-height: 1.65; }
      .cwb-quiz-explain.is-ok { border: 1px solid rgba(46,196,166,0.36); background: rgba(46,196,166,0.08); }
      .cwb-quiz-explain.is-bad { border: 1px solid rgba(255,99,99,0.36); background: rgba(255,99,99,0.08); }
      .cwb-quiz-verdict { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; font-weight: 600; margin-bottom: 3px; }
      .cwb-quiz-verdict span { font-weight: 400; opacity: 0.75; }
      .cwb-quiz-note { opacity: 0.82; }
      .cwb-quiz-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
      .cwb-quiz-nav { display: flex; gap: 6px; flex-wrap: wrap; }
      .cwb-quiz-session { font-size: 10px; opacity: 0.55; }
      .cwb-quiz-empty { margin-top: 9px; padding: 10px; border-radius: 9px; border: 1px dashed rgba(127,127,127,0.3); font-size: 11.5px; opacity: 0.7; line-height: 1.6; }
      .cwb-rl-modal { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(4,8,18,0.86); backdrop-filter: blur(10px); }
      .cwb-rl-dialog { display: flex; flex-direction: column; width: min(900px, 94vw); max-height: 92vh; overflow: hidden; border: 1px solid rgba(127,127,127,0.24); border-radius: 14px; background: #101827; box-shadow: 0 24px 80px rgba(0,0,0,0.5); }
      .cwb-rl-dialog-head { display: flex; align-items: flex-start; gap: 10px; flex-wrap: wrap; padding: 11px 13px; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-rl-dialog-title { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 3px; }
      .cwb-rl-dialog-title b { font-size: 15px; line-height: 1.35; }
      .cwb-rl-dialog-sub { font-size: 10px; opacity: 0.48; }
      .cwb-rl-dialog-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .cwb-rl-pill { padding: 4px 8px; border: 1px solid rgba(127,127,127,0.22); border-radius: 7px; background: transparent; color: inherit; text-decoration: none; font: inherit; font-size: 10px; line-height: 16px; cursor: pointer; white-space: nowrap; }
      .cwb-rl-pill:hover { background: rgba(127,127,127,0.08); border-color: rgba(76,141,255,0.36); }
      .cwb-rl-pill.is-on { border-color: rgba(76,141,255,0.45); background: rgba(76,141,255,0.14); color: #dbe8ff; }
      .cwb-rl-pill:disabled { opacity: 0.3; cursor: not-allowed; }
      .cwb-rl-close { padding: 4px 7px; font-size: 12px; }
      .cwb-rl-dialog-body { display: flex; flex-direction: column; min-height: 0; }
      .cwb-rl-dialog-img { display: flex; align-items: center; justify-content: center; min-height: 120px; overflow: auto; background: #fff; }
      .cwb-rl-dialog-img img { display: block; max-width: 100%; max-height: 66vh; object-fit: contain; }
      .cwb-rl-dialog-foot { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; padding: 9px 13px 11px; border-top: 1px solid rgba(127,127,127,0.12); background: #0d1421; }
      .cwb-rl-dialog-meta { flex: 1; min-width: 200px; }
      .cwb-rl-dialog-meta p { margin: 0 0 4px; font-size: 10.5px; line-height: 1.5; opacity: 0.55; }
      .cwb-rl-dialog-topics { display: flex; gap: 4px; flex-wrap: wrap; margin: 3px 0 4px; }
      .cwb-rl-dialog-topics span { padding: 1px 5px; border-radius: 4px; background: rgba(76,141,255,0.10); color: #9fc1ff; font-size: 8.5px; line-height: 15px; }
      .cwb-rl-path { font-size: 8.5px; opacity: 0.28; overflow-wrap: anywhere; }
      .cwb-rl-dialog-nav { display: flex; align-items: center; gap: 6px; flex: none; }
      .cwb-rl-dialog-nav span { min-width: 48px; text-align: center; font-size: 9.5px; opacity: 0.5; font-variant-numeric: tabular-nums; }
      @media (max-width: 420px) {
        .cwb-rl-hero { align-items: flex-start; }
        .cwb-rl-progress { width: 74px; }
        .cwb-rl-grid { gap: 6px; }
        .cwb-rl-card-title { font-size: 10.5px; }
        .cwb-rl-topics { display: none; }
      }
      /* ── 知识地图 2.0：分类导航 / 列表 / 关系图谱 ── */
      .cwb-rl { gap: 8px; padding: 8px; }
      .cwb-rl-detail { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .cwb-rl-detail-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 1px 2px; }
      .cwb-rl-detail-back { height: 24px; padding: 0 8px; border: 1px solid rgba(127,127,127,0.18); border-radius: 6px; background: rgba(15,23,38,0.7); color: inherit; font: inherit; font-size: 9px; cursor: pointer; opacity: 0.72; }
      .cwb-rl-detail-back:hover { opacity: 1; border-color: rgba(76,141,255,0.45); }
      .cwb-rl-detail-bar > span { font-size: 8px; opacity: 0.36; }
      .cwb-rl-detail .cwb-rl-dialog { width: 100%; max-height: none; border-radius: 10px; }
      .cwb-rl-detail .cwb-rl-dialog-img { max-height: 46vh; }
      .cwb-rl-detail .cwb-rl-dialog-foot { align-items: flex-start; }
      /* ── 知识地图 2.1：沉浸查看 / 结构大纲 / Mermaid 源码 ── */
      .cwb-rl-detail.is-focus {
        position: fixed; inset: 0; z-index: 99999; box-sizing: border-box; overflow: hidden;
        padding: 18px; gap: 10px; background: rgba(4,8,18,0.94); backdrop-filter: blur(14px);
      }
      .cwb-rl.cwb-rl-focusing { backdrop-filter: none !important; }
      .cwb-rl-detail.is-focus .cwb-rl-detail-bar { flex: none; padding: 0 2px; color: #e8f0ff; }
      .cwb-rl-detail.is-focus .cwb-rl-dialog { flex: 1; min-height: 0; width: min(1440px, 96vw); height: calc(100vh - 70px); max-height: none; margin: 0 auto; border-radius: 14px; }
      .cwb-rl-detail.is-focus .cwb-rl-dialog-body { flex: 1; min-height: 0; overflow: hidden; }
      .cwb-rl-detail.is-focus .cwb-rl-dialog-foot { flex: none; }
      .cwb-rl-dialog-tabs {
        display: flex; align-items: center; gap: 3px; padding: 6px 10px 0;
        border-bottom: 1px solid rgba(127,127,127,0.12); background: #0d1421;
      }
      .cwb-rl-dialog-tabs > button {
        padding: 5px 9px; border: 0; border-bottom: 2px solid transparent;
        border-radius: 6px 6px 0 0; background: transparent; color: inherit;
        font: inherit; font-size: 10px; cursor: pointer; opacity: 0.5;
      }
      .cwb-rl-dialog-tabs > button:hover { opacity: 0.85; background: rgba(127,127,127,0.08); }
      .cwb-rl-dialog-tabs > button.is-on { opacity: 1; border-bottom-color: #5b8cff; color: #dbe8ff; }
      .cwb-rl-dialog-tabs em { margin-left: 4px; font-style: normal; font-size: 8px; opacity: 0.4; }
      .cwb-rl-mm-tools { display: flex; align-items: center; gap: 3px; margin-left: auto; padding-bottom: 4px; }
      .cwb-rl-mm-tools button {
        min-width: 19px; height: 20px; padding: 0 5px; border: 1px solid rgba(127,127,127,0.16);
        border-radius: 5px; background: rgba(15,23,38,0.7); color: inherit; font: inherit;
        font-size: 9px; line-height: 18px; cursor: pointer; opacity: 0.72;
      }
      .cwb-rl-mm-tools button:hover { opacity: 1; border-color: rgba(76,141,255,0.4); }
      .cwb-rl-mm-tools span { min-width: 34px; text-align: center; font-size: 8px; opacity: 0.5; font-variant-numeric: tabular-nums; }
      .cwb-rl-mm-tools i { font-style: normal; font-size: 8px; opacity: 0.32; margin: 0 2px; }
      .cwb-rl-mm-canvas {
        position: relative; flex: 1; min-height: 0; overflow: auto; background: #fff;
        cursor: grab; overscroll-behavior: contain; touch-action: none;
      }
      .cwb-rl-mm-canvas.is-dragging { cursor: grabbing; }
      .cwb-rl-mm-canvas img { display: block; width: 100%; max-width: none; height: auto; margin: 0 auto; user-select: none; -webkit-user-drag: none; }
      .cwb-rl-detail .cwb-rl-mm-canvas { height: 46vh; flex: none; }
      .cwb-rl-detail.is-focus .cwb-rl-mm-canvas { height: auto; flex: 1; }
      .cwb-rl-mm-zoom-hint { position: sticky; left: 0; bottom: 0; display: flex; justify-content: center; padding: 3px; pointer-events: none; }
      .cwb-rl-mm-zoom-hint span { padding: 2px 7px; border-radius: 999px; background: rgba(8,14,26,0.68); color: rgba(255,255,255,0.72); font-size: 8px; backdrop-filter: blur(4px); }
      .cwb-rl-mm-scroll { flex: 1; min-height: 0; overflow: auto; padding: 10px 12px 14px; background: #0b1220; }
      .cwb-rl-detail .cwb-rl-mm-scroll { max-height: 46vh; }
      .cwb-rl-detail.is-focus .cwb-rl-mm-scroll { max-height: none; }
      .cwb-rl-mm-outline-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 2px 2px 9px; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-rl-mm-outline-head b { font-size: 14px; }
      .cwb-rl-mm-outline-head span { font-size: 9px; opacity: 0.42; }
      .cwb-rl-mm-quiz-summary {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        margin: 6px 0 2px; padding: 6px 8px; border-radius: 7px;
        background: rgba(76,141,255,0.06); border: 1px solid rgba(76,141,255,0.12);
      }
      .cwb-rl-mm-quiz-summary span { font-size: 8.5px; opacity: 0.55; }
      .cwb-rl-mm-outline-tree { padding-top: 5px; }
      .cwb-rl-mm-node { position: relative; }
      .cwb-rl-mm-node-row {
        display: flex; align-items: flex-start; gap: 5px; width: 100%; padding: 4px 6px;
        border: 0; border-radius: 5px; background: transparent; color: inherit;
        font: inherit; text-align: left; cursor: default;
      }
      .cwb-rl-mm-node-row.is-branch { cursor: pointer; }
      .cwb-rl-mm-node-row.is-branch:hover { background: rgba(127,127,127,0.08); }
      .cwb-rl-mm-node-caret { flex: none; width: 10px; padding-top: 1px; font-size: 8px; opacity: 0.55; transition: transform .12s ease; }
      .cwb-rl-mm-node-caret.is-open { transform: rotate(90deg); }
      .cwb-rl-mm-node-dot { flex: none; width: 5px; height: 5px; margin: 6px 2px 0; border-radius: 50%; background: var(--mm-accent, #5b8cff); opacity: 0.82; }
      .cwb-rl-mm-node-text { flex: 1; min-width: 0; font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
      .cwb-rl-mm-node[data-depth="0"] .cwb-rl-mm-node-text { font-size: 11.5px; font-weight: 650; }
      .cwb-rl-mm-node-count { flex: none; min-width: 15px; text-align: right; font-size: 8px; font-style: normal; opacity: 0.35; }
      .cwb-rl-mm-node-mastery {
        flex: none; margin: 1px 2px 0 0; padding: 1px 5px; border-radius: 999px;
        font-size: 8px; font-style: normal; line-height: 1.35; white-space: nowrap;
      }
      .cwb-rl-mm-node-mastery.is-learning { background: rgba(91,140,255,0.14); color: #bcd4ff; }
      .cwb-rl-mm-node-mastery.is-mastered { background: rgba(46,196,166,0.16); color: #9ff0d8; }
      .cwb-rl-mm-node-mastery.is-weak { background: rgba(255,99,99,0.14); color: #ffb3b3; }
      .cwb-rl-mm-node-children { border-left: 1px solid rgba(127,127,127,0.12); }
      .cwb-rl-mm-source-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-bottom: 7px; }
      .cwb-rl-mm-source-tools span { font-size: 8.5px; opacity: 0.38; margin-right: auto; overflow-wrap: anywhere; }
      .cwb-rl-mm-source { margin: 0; padding: 10px 11px; overflow: auto; border: 1px solid rgba(127,127,127,0.14); border-radius: 8px; background: rgba(8,14,26,0.72); color: #cfdcf3; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10.5px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
      .cwb-rl-mm-source-note { margin: 7px 0 0; font-size: 9px; line-height: 1.6; opacity: 0.38; }
      .cwb-rl-mm-empty { padding: 26px 10px; text-align: center; font-size: 10.5px; opacity: 0.45; }
      .cwb-rl-quiz { display: flex; flex-direction: column; gap: 8px; }
      .cwb-rl-quiz-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .cwb-rl-quiz-head > div:first-child { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .cwb-rl-quiz-head b { font-size: 13px; }
      .cwb-rl-quiz-head span { font-size: 9px; opacity: 0.42; }
      .cwb-rl-quiz-actions { display: flex; gap: 4px; flex-wrap: wrap; }
      .cwb-rl-quiz-toggle { display: flex; align-items: center; gap: 5px; font-size: 9px; opacity: 0.6; cursor: pointer; }
      .cwb-rl-quiz-toggles { display: flex; align-items: center; gap: 6px 12px; flex-wrap: wrap; }
      .cwb-rl-mm-outline-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 0 2px 8px; }
      .cwb-rl-mm-outline-tools .cwb-rl-mm-search { flex: 1 1 160px; min-width: 120px; font-size: 10.5px; padding: 5px 9px; border-radius: 8px; }
      .cwb-rl-mm-outline-tools .cwb-rl-pill { flex: none; }
      .cwb-rl-quiz-toggle input { width: 12px; height: 12px; margin: 0; accent-color: #5b8cff; }
      .cwb-rl-quiz-card {
        flex: 1; min-height: 255px; display: flex; flex-direction: column; justify-content: flex-start; gap: 11px;
        padding: 18px; border: 1px solid rgba(76,141,255,0.24); border-radius: 12px;
        background: radial-gradient(120% 140% at 0% 0%, rgba(76,141,255,0.14), transparent 58%), rgba(12,20,35,0.78);
      }
      .cwb-rl-quiz-body { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 11px; min-height: 0; }
      .cwb-rl-detail .cwb-rl-quiz-card { min-height: 220px; }
      .cwb-rl-detail.is-focus .cwb-rl-quiz-card { min-height: 0; }
      .cwb-rl-quiz-meta { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; font-size: 8.5px; opacity: 0.45; }
      .cwb-rl-quiz-meta em { font-style: normal; padding: 1px 5px; border-radius: 999px; background: rgba(76,141,255,0.16); color: #bcd4ff; }
      .cwb-rl-quiz-meta b { margin-left: auto; font-weight: 500; color: #ffd38a; opacity: 1; }
      .cwb-rl-quiz-front { font-size: 17px; line-height: 1.55; font-weight: 600; letter-spacing: -0.01em; }
      .cwb-rl-quiz-answer {
        padding: 10px 12px; border-left: 2px solid #5b8cff; border-radius: 0 8px 8px 0;
        background: rgba(76,141,255,0.10); font-size: 12px; line-height: 1.7; color: #dbe8ff;
      }
      .cwb-rl-quiz-reveal {
        align-self: flex-start; padding: 7px 12px; border: 1px solid rgba(76,141,255,0.34); border-radius: 8px;
        background: rgba(76,141,255,0.12); color: #cfe0ff; font: inherit; font-size: 10.5px; cursor: pointer;
      }
      .cwb-rl-quiz-reveal:hover { background: rgba(76,141,255,0.2); }
      .cwb-rl-quiz-rate { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
      .cwb-rl-quiz-rate span { font-size: 8.5px; opacity: 0.42; margin-right: 2px; }
      .cwb-rl-quiz-rate button {
        padding: 5px 10px; border-radius: 7px; border: 1px solid rgba(127,127,127,0.18);
        background: rgba(15,23,38,0.72); color: inherit; font: inherit; font-size: 9.5px; cursor: pointer;
      }
      .cwb-rl-quiz-rate .is-again:hover { border-color: rgba(255,99,99,0.55); color: #ffb3b3; }
      .cwb-rl-quiz-rate .is-hard:hover { border-color: rgba(245,158,11,0.55); color: #ffd38a; }
      .cwb-rl-quiz-rate .is-good:hover { border-color: rgba(46,196,166,0.55); color: #9ff0d8; }
      .cwb-rl-quiz-nav { display: flex; gap: 5px; flex-wrap: wrap; margin-top: auto; }
      .cwb-rl-quiz-note { margin: 0; font-size: 8.5px; line-height: 1.6; opacity: 0.35; }
      .cwb-rl-hero { padding: 13px 13px 12px; }
      .cwb-rl-hero h3 { font-size: 18px; letter-spacing: -0.02em; }
      .cwb-rl-hero p { max-width: 360px; }
      .cwb-rl-workspace { display: grid; grid-template-columns: minmax(88px, 108px) minmax(0, 1fr); gap: 7px; align-items: start; }
      .cwb-rl-rail { position: sticky; top: 6px; z-index: 2; display: flex; flex-direction: column; gap: 1px; min-width: 0; max-height: 620px; overflow: auto; padding: 5px 4px; border: 1px solid rgba(127,127,127,0.14); border-radius: 10px; background: rgba(11,18,31,0.86); }
      .cwb-rl-rail::-webkit-scrollbar { width: 4px; }
      .cwb-rl-rail::-webkit-scrollbar-thumb { border-radius: 4px; background: rgba(127,127,127,0.22); }
      .cwb-rl-rail-head { display: flex; align-items: center; gap: 5px; padding: 2px 4px 5px; font-size: 9px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.48; }
      .cwb-rl-rail-head em { margin-left: auto; font-style: normal; letter-spacing: 0; }
      .cwb-rl-rail-smart { display: flex; flex-direction: column; gap: 1px; margin: 3px 0 4px; padding: 3px 0; border-top: 1px solid rgba(127,127,127,0.10); border-bottom: 1px solid rgba(127,127,127,0.10); }
      .cwb-rl-tree-group { display: flex; flex-direction: column; gap: 1px; margin-top: 4px; padding-top: 4px; border-top: 1px solid rgba(127,127,127,0.10); }
      .cwb-rl-tree-group-head { display: flex; align-items: center; gap: 4px; width: 100%; min-width: 0; padding: 4px 4px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 10px; text-align: left; cursor: pointer; opacity: 0.82; }
      .cwb-rl-tree-group-head:hover { background: rgba(127,127,127,0.08); opacity: 1; }
      .cwb-rl-tree-group-head.is-on { background: rgba(76,141,255,0.10); opacity: 1; }
      .cwb-rl-tree-group-head i { flex: none; width: 5px; height: 5px; border-radius: 50%; }
      .cwb-rl-tree-group-head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
      .cwb-rl-tree-group-head em { flex: none; font-style: normal; font-size: 8px; opacity: 0.4; }
      .cwb-rl-tree-cats { display: flex; flex-direction: column; gap: 1px; padding-left: 3px; }
      .cwb-rl-tree-item { position: relative; display: flex; align-items: center; gap: 4px; width: 100%; min-width: 0; padding: 4px 5px 5px 6px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 9.5px; line-height: 1.3; text-align: left; cursor: pointer; opacity: 0.6; }
      .cwb-rl-tree-item:hover { background: rgba(127,127,127,0.08); opacity: 0.9; }
      .cwb-rl-tree-item.is-on { background: rgba(76,141,255,0.13); opacity: 1; box-shadow: inset 2px 0 0 #5b8cff; }
      .cwb-rl-tree-item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-rl-tree-item em { flex: none; font-style: normal; font-size: 8px; opacity: 0.42; }
      .cwb-rl-tree-bar { position: absolute; left: 6px; right: 6px; bottom: 1px; height: 2px; overflow: hidden; border-radius: 2px; background: rgba(127,127,127,0.10); }
      .cwb-rl-tree-bar b { display: block; height: 100%; border-radius: inherit; opacity: 0.75; }
      .cwb-rl-main { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .cwb-rl-toolbar { flex-wrap: wrap; }
      .cwb-rl-search { flex: 1 1 150px; height: 28px; }
      .cwb-rl-sort { flex: none; }
      .cwb-rl-sort button { padding: 3px 5px; }
      .cwb-rl-view-switch { flex: none; display: flex; gap: 1px; padding: 2px; border: 1px solid rgba(127,127,127,0.13); border-radius: 8px; background: rgba(15,23,38,0.66); }
      .cwb-rl-view-switch button { width: 22px; height: 22px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: inherit; font: inherit; font-size: 12px; line-height: 22px; text-align: center; cursor: pointer; opacity: 0.42; }
      .cwb-rl-view-switch button:hover { opacity: 0.8; background: rgba(127,127,127,0.08); }
      .cwb-rl-view-switch button.is-on { opacity: 1; background: rgba(76,141,255,0.16); color: #d5e4ff; }
      .cwb-rl-result { padding-top: 0; }
      .cwb-rl-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
      .cwb-rl-card { border-top: 2px solid var(--cwb-rl-accent, #5b8cff); }
      .cwb-rl-card:hover { border-color: var(--cwb-rl-accent, #5b8cff); }
      .cwb-rl-thumb img { aspect-ratio: 4 / 3; object-position: center; }
      .cwb-rl-card-body { padding: 7px 8px 8px; }
      .cwb-rl-card-title { font-size: 12px; line-height: 1.4; }
      .cwb-rl-custom { flex: none; padding: 1px 4px; border-radius: 4px; background: rgba(255,209,102,0.12); color: #ffd166; font-size: 8px; line-height: 14px; }
      .cwb-rl-list { display: flex; flex-direction: column; gap: 4px; }
      .cwb-rl-list-row { display: flex; align-items: center; gap: 7px; min-width: 0; padding: 5px 6px; border: 1px solid rgba(127,127,127,0.14); border-left: 2px solid var(--cwb-rl-accent, #5b8cff); border-radius: 8px; background: rgba(15,23,38,0.82); color: inherit; cursor: pointer; transition: background .15s ease, border-color .15s ease; }
      .cwb-rl-list-row:hover { background: rgba(76,141,255,0.08); border-color: rgba(76,141,255,0.32); }
      .cwb-rl-list-thumb { flex: none; width: 47px; height: 40px; object-fit: cover; border-radius: 5px; background: #fff; }
      .cwb-rl-list-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .cwb-rl-list-main b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; font-weight: 600; }
      .cwb-rl-list-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; opacity: 0.46; }
      .cwb-rl-list-tags { display: flex; gap: 3px; flex-wrap: wrap; margin-top: 1px; }
      .cwb-rl-list-tags em { max-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 4px; border-radius: 3px; background: rgba(127,127,127,0.08); font-style: normal; font-size: 7.5px; line-height: 13px; opacity: 0.55; }
      .cwb-rl-list-side { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
      .cwb-rl-mini-state { padding: 0 4px; border-radius: 999px; background: rgba(34,150,94,0.72); color: #fff; font-size: 7.5px; line-height: 13px; }
      .cwb-rl-list-fav { width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; font-size: 11px; line-height: 18px; cursor: pointer; opacity: 0.3; }
      .cwb-rl-list-fav:hover, .cwb-rl-list-fav.is-on { opacity: 1; color: #ffd166; }
      .cwb-rl-graph { overflow: auto; padding: 3px; border: 1px solid rgba(127,127,127,0.14); border-radius: 10px; background: radial-gradient(120% 100% at 50% 0%, rgba(76,141,255,0.10), transparent 55%), #0a1220; color: #dfe9ff; }
      .cwb-rl-graph svg { display: block; width: 100%; min-width: 420px; height: auto; }
      .cwb-rl-graph-line { stroke: rgba(127,127,127,0.18); stroke-width: 1; }
      .cwb-rl-graph-root rect { fill: rgba(76,141,255,0.16); stroke: rgba(76,141,255,0.55); stroke-width: 1; }
      .cwb-rl-graph-root text { fill: #dbe8ff; font-size: 10.5px; font-weight: 650; text-anchor: middle; }
      .cwb-rl-gnode rect { fill: rgba(15,23,38,0.92); stroke: var(--cwb-rl-accent); stroke-width: 1.2; }
      .cwb-rl-gnode text { fill: #e6efff; font-size: 9.5px; font-weight: 600; }
      .cwb-rl-gnode.is-on rect { fill: rgba(76,141,255,0.14); stroke-width: 2; }
      .cwb-rl-cnode rect { fill: rgba(15,23,38,0.92); stroke: rgba(127,127,127,0.22); stroke-width: 1; }
      .cwb-rl-cnode text { fill: #cfdcf3; font-size: 8.5px; }
      .cwb-rl-cnode.is-on rect { fill: rgba(76,141,255,0.12); stroke: var(--cwb-rl-accent); stroke-width: 2; }
      .cwb-rl-graph-count { fill: rgba(207,220,243,0.42) !important; font-size: 7.5px !important; text-anchor: end; font-weight: 400 !important; }
      .cwb-rl-graph-legend { display: flex; justify-content: space-between; gap: 8px; padding: 3px 6px 4px; font-size: 8px; opacity: 0.36; }
      .cwb-rl-zoom { position: absolute; top: 7px; right: 7px; z-index: 2; display: flex; align-items: center; gap: 2px; padding: 2px; border: 1px solid rgba(255,255,255,0.14); border-radius: 7px; background: rgba(8,14,26,0.78); color: #e8f0ff; backdrop-filter: blur(6px); }
      .cwb-rl-zoom button { min-width: 19px; height: 19px; padding: 0 4px; border: 0; border-radius: 4px; background: transparent; color: inherit; font: inherit; font-size: 10px; line-height: 19px; cursor: pointer; }
      .cwb-rl-zoom button:hover { background: rgba(255,255,255,0.12); }
      .cwb-rl-zoom span { min-width: 34px; text-align: center; font-size: 8px; opacity: 0.7; font-variant-numeric: tabular-nums; }
      .cwb-rl-dialog-img { position: relative; align-items: flex-start; justify-content: center; max-height: 62vh; padding: 12px; }
      .cwb-rl-dialog-img img { transform-origin: center top; transition: transform .12s ease; }
      .cwb-rl-edit { display: grid; grid-template-columns: minmax(100px, 1fr) minmax(120px, 1.4fr) auto; gap: 5px; align-items: end; margin: 0 0 6px; }
      .cwb-rl-edit label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .cwb-rl-edit label span { font-size: 8px; letter-spacing: 0.08em; opacity: 0.4; }
      .cwb-rl-edit input { width: 100%; height: 24px; padding: 0 6px; border: 1px solid rgba(127,127,127,0.2); border-radius: 5px; outline: 0; background: rgba(15,23,38,0.8); color: inherit; font: inherit; font-size: 9.5px; }
      .cwb-rl-edit input:focus { border-color: rgba(76,141,255,0.5); }
      .cwb-rl-reset-cat { height: 24px; padding: 0 6px; border: 1px solid rgba(127,127,127,0.2); border-radius: 5px; background: transparent; color: inherit; font: inherit; font-size: 8px; cursor: pointer; opacity: 0.55; white-space: nowrap; }
      .cwb-rl-reset-cat:hover { opacity: 1; border-color: rgba(76,141,255,0.4); }
      @media (max-width: 420px) {
        .cwb-rl { padding: 6px; }
        .cwb-rl-hero h3 { font-size: 16px; }
        .cwb-rl-workspace { grid-template-columns: 84px minmax(0, 1fr); gap: 5px; }
        .cwb-rl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
        .cwb-rl-sort { display: none; }
        .cwb-rl-edit { grid-template-columns: 1fr 1fr; }
        .cwb-rl-reset-cat { grid-column: 1 / -1; }
      }
      .cwb-md { font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; }
      .cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4 { margin: 14px 0 6px; line-height: 1.35; }
      .cwb-md h1 { font-size: 18px; } .cwb-md h2 { font-size: 16px; } .cwb-md h3 { font-size: 14px; }
      .cwb-md p { margin: 7px 0; }
      .cwb-md ul, .cwb-md ol { margin: 7px 0; padding-left: 20px; }
      .cwb-md li { margin: 2px 0; }
      .cwb-md blockquote { margin: 8px 0; padding: 6px 10px; border-left: 3px solid rgba(127,127,127,0.3); background: rgba(127,127,127,0.05); opacity: 0.82; }
      .cwb-md pre { margin: 8px 0; padding: 9px 10px; overflow: auto; border-radius: 8px; background: rgba(127,127,127,0.10); font-size: 11.5px; line-height: 1.55; }
      .cwb-md code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.92em; padding: 1px 4px; border-radius: 4px; background: rgba(127,127,127,0.12); }
      .cwb-md pre code { padding: 0; background: transparent; }
      .cwb-md table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; line-height: 1.55; }
      .cwb-md th, .cwb-md td { border: 1px solid rgba(127,127,127,0.24); padding: 5px 7px; text-align: left; vertical-align: top; }
      .cwb-md th { background: rgba(127,127,127,0.10); font-weight: 650; white-space: normal; }
      .cwb-md tbody tr:nth-child(even) td { background: rgba(127,127,127,0.035); }
      .cwb-md hr { border: 0; border-top: 1px solid rgba(127,127,127,0.18); margin: 12px 0; }
      .cwb-stats { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 10px; font-size: 12px; opacity: 0.65; }

      /* ── 学习模式：计划 / 自由学习 ── */
      .cwb-modebar {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        margin: 10px 0 12px; padding: 10px 12px;
        border: 1px solid rgba(127,127,127,0.18); border-radius: 12px;
        background: linear-gradient(120deg, rgba(18,30,50,0.72), rgba(10,17,30,0.56));
      }
      .cwb-modebar-copy { min-width: 0; }
      .cwb-modebar-copy b { display: block; font-size: 12.5px; }
      .cwb-modebar-copy span { display: block; margin-top: 2px; font-size: 10.5px; line-height: 1.5; opacity: 0.62; }
      .cwb-mode-seg {
        display: flex; flex: none; gap: 3px; padding: 3px; border-radius: 9px;
        border: 1px solid rgba(127,127,127,0.16); background: rgba(255,255,255,0.045);
      }
      .cwb-mode-seg button {
        border: 0; border-radius: 7px; padding: 5px 10px; background: transparent;
        color: inherit; font: inherit; font-size: 11.5px; cursor: pointer; opacity: 0.66;
      }
      .cwb-mode-seg button:hover { opacity: 1; background: rgba(255,255,255,0.07); }
      .cwb-mode-seg button.is-on { opacity: 1; color: #fff; background: #4c8dff; box-shadow: 0 2px 8px rgba(76,141,255,0.28); }
      .cwb-mode-seg button:disabled { opacity: 0.4; cursor: wait; }
      .cwb-quicknav {
        position: sticky; top: 0; z-index: 30; margin: 0 -2px 12px;
        padding: 7px 2px 6px;
        background: linear-gradient(180deg, rgba(11,18,32,0.94) 0%, rgba(11,18,32,0.82) 70%, rgba(11,18,32,0) 100%);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      }
      .cwb-quicknav-track {
        display: flex; align-items: center; gap: 5px; overflow-x: auto; padding: 1px 0 2px;
        scrollbar-width: none;
      }
      .cwb-quicknav-track::-webkit-scrollbar { display: none; }
      .cwb-quicknav-chip {
        flex: none; font: inherit; font-size: 11px; line-height: 1.3; white-space: nowrap; cursor: pointer;
        padding: 4px 9px; border-radius: 999px; color: inherit; opacity: 0.68;
        border: 1px solid rgba(127,127,127,0.22); background: rgba(255,255,255,0.035);
        transition: opacity 0.15s ease, background 0.15s ease, border-color 0.15s ease;
      }
      .cwb-quicknav-chip:hover { opacity: 1; background: rgba(76,141,255,0.16); border-color: rgba(76,141,255,0.45); }
      .cwb-quicknav-chip.is-active {
        opacity: 1; color: #fff; font-weight: 650;
        background: rgba(76,141,255,0.30); border-color: rgba(76,141,255,0.72);
        box-shadow: 0 0 0 1px rgba(76,141,255,0.22), 0 2px 10px rgba(76,141,255,0.20);
      }
      .cwb-quicknav-chip:focus-visible { outline: 2px solid rgba(76,141,255,0.7); outline-offset: 1px; }
      .cwb-quicknav-top { margin-left: auto; opacity: 0.58; }
      .cwb-quicknav-progress {
        height: 2px; margin-top: 3px; border-radius: 999px; overflow: hidden;
        background: rgba(127,127,127,0.16);
      }
      .cwb-quicknav-progress i {
        display: block; height: 100%; border-radius: inherit;
        background: linear-gradient(90deg, #4c8dff, #6fd6ff);
        transition: width 0.12s linear;
      }
      .cwb-board [data-layout-id] { scroll-margin-top: 48px; }
      .cwb-free {
        position: relative; overflow: hidden; margin: 12px 0;
        padding: 16px; border: 1px solid rgba(76,141,255,0.28); border-radius: 14px;
        background:
          radial-gradient(120% 180% at 0% 0%, rgba(76,141,255,0.20), transparent 55%),
          radial-gradient(100% 160% at 100% 0%, rgba(124,92,255,0.15), transparent 55%),
          linear-gradient(180deg, rgba(20,31,52,0.94), rgba(12,21,36,0.9));
      }
      .cwb-free-kicker { font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.5; }
      .cwb-free-title { margin-top: 4px; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
      .cwb-free-sub { margin-top: 5px; max-width: 46em; font-size: 11.5px; line-height: 1.65; opacity: 0.66; }
      .cwb-free-input {
        width: 100%; min-height: 56px; margin-top: 12px; padding: 9px 10px;
        border: 1px solid rgba(126,156,196,0.32); border-radius: 9px;
        background: rgba(8,14,26,0.56); color: inherit; font: inherit; font-size: 12.5px;
        line-height: 1.6; resize: vertical; outline: 0; box-sizing: border-box;
      }
      .cwb-free-input:focus { border-color: rgba(76,141,255,0.62); }
      .cwb-free-input::placeholder { color: rgba(218,228,244,0.46); }
      .cwb-free-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 9px; }
      .cwb-free-actions button {
        border: 1px solid rgba(160,184,216,0.28); border-radius: 8px;
        padding: 6px 11px; background: rgba(255,255,255,0.06); color: inherit;
        font: inherit; font-size: 11.5px; cursor: pointer;
      }
      .cwb-free-actions button:hover { background: rgba(255,255,255,0.12); border-color: rgba(76,141,255,0.45); }
      .cwb-free-actions button.primary { background: #4c8dff; border-color: #4c8dff; color: #fff; }
      .cwb-free-actions button.primary:hover { background: #3f7ce8; }
      .cwb-free-actions button:disabled { opacity: 0.42; cursor: not-allowed; }
      .cwb-free-note { margin-top: 8px; font-size: 10.5px; line-height: 1.6; opacity: 0.52; }
      .cwb-free-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
      .cwb-free-chip {
        max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        border: 1px dashed rgba(126,156,196,0.34); border-radius: 999px;
        padding: 3px 9px; background: rgba(255,255,255,0.035); color: inherit;
        font: inherit; font-size: 10.5px; opacity: 0.75; cursor: pointer;
      }
      .cwb-free-chip:hover { opacity: 1; border-color: rgba(76,141,255,0.55); }

      /* ── 网课：分类、视频库、播放器与重点笔记 ── */
      .cwb-video-page { display: flex; flex-direction: column; gap: 10px; }
      .cwb-video-hero {
        display: flex; align-items: flex-end; justify-content: space-between; gap: 12px;
        padding: 15px 15px 14px; border: 1px solid rgba(76,141,255,0.24); border-radius: 14px;
        background:
          radial-gradient(130% 180% at 0% 0%, rgba(76,141,255,0.22), transparent 55%),
          radial-gradient(110% 160% at 100% 0%, rgba(34,197,94,0.12), transparent 55%),
          linear-gradient(180deg, rgba(18,29,48,0.94), rgba(10,18,32,0.9));
      }
      .cwb-video-kicker { font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.5; }
      .cwb-video-hero h3 { margin: 5px 0 4px; font-size: 18px; line-height: 1.35; font-weight: 680; }
      .cwb-video-hero p { margin: 0; max-width: 40em; font-size: 11px; line-height: 1.6; opacity: 0.6; }
      .cwb-video-stats { display: flex; gap: 13px; flex: none; text-align: right; }
      .cwb-video-stats b { display: block; font-size: 19px; line-height: 1.1; font-variant-numeric: tabular-nums; }
      .cwb-video-stats span { display: block; margin-top: 2px; font-size: 9.5px; opacity: 0.5; }
      .cwb-video-resume {
        display: flex; align-items: center; gap: 9px; width: 100%; padding: 9px 11px;
        border: 1px solid rgba(76,141,255,0.25); border-radius: 10px; background: rgba(76,141,255,0.07);
        color: inherit; text-align: left; font: inherit; cursor: pointer;
      }
      .cwb-video-resume:hover { background: rgba(76,141,255,0.12); border-color: rgba(76,141,255,0.45); }
      .cwb-video-resume b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
      .cwb-video-resume em { margin-left: auto; flex: none; font-style: normal; font-size: 10px; opacity: 0.6; }
      .cwb-video-toolbar { display: flex; gap: 6px; align-items: center; }
      .cwb-video-search { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; height: 31px; padding: 0 8px; border: 1px solid rgba(127,127,127,0.2); border-radius: 8px; background: rgba(15,23,38,0.72); }
      .cwb-video-search:focus-within { border-color: rgba(76,141,255,0.55); }
      .cwb-video-search input { width: 100%; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; font-size: 11px; }
      .cwb-video-search span { opacity: 0.42; font-size: 14px; }
      .cwb-video-select { height: 31px; max-width: 106px; border: 1px solid rgba(127,127,127,0.2); border-radius: 8px; background: rgba(15,23,38,0.9); color: inherit; font: inherit; font-size: 10.5px; padding: 0 5px; }
      .cwb-video-tool {
        height: 31px; padding: 0 9px; border: 1px solid rgba(76,141,255,0.35); border-radius: 8px;
        background: rgba(76,141,255,0.12); color: #cfe0ff; font: inherit; font-size: 10.5px; cursor: pointer; white-space: nowrap;
      }
      .cwb-video-tool:hover { background: rgba(76,141,255,0.22); }
      .cwb-video-statuschips {
        display: flex; gap: 5px; flex-wrap: wrap; margin-top: 8px; padding-top: 8px;
        border-top: 1px dashed rgba(127,127,127,0.14);
      }
      .cwb-video-statuschip {
        display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px;
        border: 1px solid rgba(127,127,127,0.16); border-radius: 6px;
        background: transparent; color: inherit; font: inherit; font-size: 10px; cursor: pointer; opacity: 0.64;
      }
      .cwb-video-statuschip:hover { opacity: 1; border-color: rgba(111,214,255,0.4); }
      .cwb-video-statuschip.is-on { opacity: 1; color: #d9f4ff; font-weight: 600; border-color: rgba(111,214,255,0.55); background: rgba(111,214,255,0.14); }
      .cwb-video-statuschip em { font-style: normal; font-size: 9px; opacity: 0.6; }
      .cwb-video-cats { display: flex; gap: 5px; flex-wrap: wrap; }
      .cwb-video-chip {
        display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px;
        border: 1px solid rgba(127,127,127,0.18); border-radius: 999px;
        background: rgba(15,23,38,0.58); color: inherit; font: inherit; font-size: 10.5px; cursor: pointer; opacity: 0.7;
      }
      .cwb-video-chip:hover { opacity: 1; border-color: rgba(76,141,255,0.4); }
      .cwb-video-chip.is-on { opacity: 1; border-color: rgba(76,141,255,0.55); background: rgba(76,141,255,0.16); color: #dceaff; }
      .cwb-video-chip em { font-style: normal; font-size: 9px; opacity: 0.55; }
      .cwb-video-list { display: flex; flex-direction: column; gap: 6px; }
      .cwb-video-item {
        display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; gap: 9px; align-items: center;
        padding: 8px; border: 1px solid rgba(127,127,127,0.14); border-radius: 11px;
        background: rgba(12,20,34,0.68); cursor: pointer; color: inherit; text-align: left; font: inherit;
      }
      .cwb-video-item:hover { border-color: rgba(76,141,255,0.45); background: rgba(76,141,255,0.07); }
      .cwb-video-thumb {
        position: relative; display: flex; align-items: center; justify-content: center;
        width: 76px; height: 46px; border-radius: 7px; overflow: hidden;
        background: linear-gradient(135deg, rgba(76,141,255,0.34), rgba(124,92,255,0.24)); color: #fff;
      }
      .cwb-video-thumb::before { content: ""; width: 0; height: 0; border-top: 7px solid transparent; border-bottom: 7px solid transparent; border-left: 11px solid rgba(255,255,255,0.9); margin-left: 3px; }
      .cwb-video-thumb span { position: absolute; right: 4px; bottom: 3px; padding: 0 4px; border-radius: 4px; background: rgba(0,0,0,0.55); font-size: 8.5px; line-height: 14px; }
      .cwb-video-thumb.is-url { background: linear-gradient(135deg, rgba(34,197,94,0.34), rgba(76,141,255,0.24)); }
      .cwb-video-main { min-width: 0; }
      .cwb-video-title { font-size: 12.5px; font-weight: 620; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-video-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 3px; font-size: 9.5px; opacity: 0.58; }
      .cwb-video-ext-link { display: inline-block; margin-top: 4px; color: #9fc1ff; font-size: 9.5px; text-decoration: none; opacity: 0.9; }
      .cwb-video-ext-link:hover { text-decoration: underline; }
      .cwb-video-tag { padding: 0 5px; border-radius: 4px; background: rgba(76,141,255,0.12); color: #9fc1ff; opacity: 0.95; }
      .cwb-video-progress { height: 3px; margin-top: 6px; border-radius: 999px; background: rgba(127,127,127,0.18); overflow: hidden; }
      .cwb-video-progress i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #4c8dff, #22c55e); }
      .cwb-video-side { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; }
      .cwb-video-side b { font-size: 10px; font-weight: 500; opacity: 0.55; white-space: nowrap; }
      .cwb-video-mini {
        padding: 3px 7px; border: 1px solid rgba(127,127,127,0.2); border-radius: 6px;
        background: transparent; color: inherit; font: inherit; font-size: 9.5px; cursor: pointer;
      }
      .cwb-video-mini:hover { border-color: rgba(229,72,77,0.45); color: #ff9a9d; }
      .cwb-video-empty { padding: 18px 12px; border: 1px dashed rgba(127,127,127,0.28); border-radius: 11px; font-size: 11.5px; line-height: 1.75; opacity: 0.65; text-align: center; }
      .cwb-video-empty code { font-size: 10.5px; opacity: 0.9; }
      .cwb-video-modal {
        position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center;
        padding: 18px; background: rgba(4,8,18,0.86); backdrop-filter: blur(10px);
      }
      .cwb-video-modal-card {
        display: flex; flex-direction: column; width: min(980px, 95vw); max-height: 92vh; overflow: auto;
        border: 1px solid rgba(127,127,127,0.26); border-radius: 15px; background: #101827;
        box-shadow: 0 24px 80px rgba(0,0,0,0.55);
      }
      .cwb-video-modal-head { display: flex; align-items: flex-start; gap: 9px; padding: 11px 13px 9px; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-video-modal-title { flex: 1; min-width: 0; }
      .cwb-video-modal-title b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
      .cwb-video-modal-title span { display: block; margin-top: 3px; font-size: 10px; opacity: 0.5; }
      .cwb-video-modal-close { flex: none; width: 28px; height: 28px; border: 1px solid rgba(127,127,127,0.24); border-radius: 8px; background: transparent; color: inherit; font-size: 17px; line-height: 1; cursor: pointer; }
      .cwb-video-modal-close:hover { background: rgba(127,127,127,0.1); }
      .cwb-video-stage { background: #000; }
      .cwb-video-stage video { display: block; width: 100%; max-height: min(52vh, 520px); aspect-ratio: 16 / 9; background: #000; outline: 0; }
      .cwb-video-head-cat { display: flex; align-items: center; gap: 5px; margin-top: 5px; font-size: 9.5px; opacity: 0.65; }
      .cwb-video-head-cat select { height: 22px; max-width: 150px; border: 1px solid rgba(127,127,127,0.24); border-radius: 5px; background: rgba(8,14,26,0.8); color: inherit; font: inherit; font-size: 9.5px; padding: 0 4px; }
      .cwb-vplayer { position: relative; background: #070b12; }
      .cwb-vplayer-bigplay {
        position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%);
        width: 54px; height: 54px; border: 1px solid rgba(255,255,255,0.35); border-radius: 50%;
        background: rgba(0,0,0,0.5); color: #fff; font-size: 19px; line-height: 1; cursor: pointer;
        backdrop-filter: blur(6px);
      }
      .cwb-vplayer-bigplay:hover { background: rgba(76,141,255,0.55); border-color: rgba(255,255,255,0.7); }
      .cwb-vplayer-bar { position: relative; height: 15px; margin: 5px 13px 0; cursor: pointer; touch-action: none; outline: 0; }
      .cwb-vplayer-bar::before { content: ""; position: absolute; left: 0; right: 0; top: 6px; height: 3px; border-radius: 999px; background: rgba(255,255,255,0.16); }
      .cwb-vplayer-buffer { position: absolute; left: 0; top: 6px; height: 3px; border-radius: 999px; background: rgba(255,255,255,0.3); }
      .cwb-vplayer-fill { position: absolute; left: 0; top: 6px; height: 3px; border-radius: 999px; background: linear-gradient(90deg, #4c8dff, #7c5cff); }
      .cwb-vplayer-knob { position: absolute; top: 2px; width: 11px; height: 11px; margin-left: -5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px rgba(76,141,255,0.4); pointer-events: none; }
      .cwb-vplayer-mark { position: absolute; top: 0; width: 3px; height: 15px; margin-left: -1px; padding: 0; border: 0; border-radius: 2px; background: #fbbf24; cursor: pointer; opacity: 0.9; }
      .cwb-vplayer-mark:hover { background: #fde68a; }
      .cwb-vplayer-row { display: flex; align-items: center; gap: 5px; padding: 3px 11px 2px; color: #dbe7ff; }
      .cwb-vplayer-btn { min-width: 25px; height: 23px; padding: 0 4px; border: 0; border-radius: 5px; background: transparent; color: inherit; font: inherit; font-size: 10px; cursor: pointer; }
      .cwb-vplayer-btn:hover { background: rgba(255,255,255,0.08); }
      .cwb-vplayer-btn.is-on { color: #8db7ff; }
      .cwb-vplayer-btn.has-sub { color: #fcd34d; }
      .cwb-vplayer-time { font-size: 10px; opacity: 0.75; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .cwb-vplayer-spacer { flex: 1; }
      .cwb-vplayer-rate { height: 22px; border: 1px solid rgba(127,127,127,0.2); border-radius: 5px; background: rgba(255,255,255,0.07); color: inherit; font: inherit; font-size: 9.5px; padding: 0 3px; }
      .cwb-vplayer-settings { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; padding: 2px 11px 4px; }
      .cwb-vplayer-toggle { height: 22px; padding: 0 7px; border: 1px solid rgba(127,127,127,0.2); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 9px; opacity: 0.58; cursor: pointer; }
      .cwb-vplayer-toggle:hover { opacity: 1; border-color: rgba(76,141,255,0.4); }
      .cwb-vplayer-toggle.is-on { opacity: 1; border-color: rgba(76,141,255,0.65); background: rgba(76,141,255,0.18); color: #cfe0ff; }
      .cwb-vplayer-toggle.cwb-vplayer-bg { margin-left: auto; border-color: rgba(34,197,94,0.32); color: #a7f3d0; }
      .cwb-vplayer-settings-tip { font-size: 8.5px; opacity: 0.35; margin-left: 3px; }
      .cwb-vplayer-markrow { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 3px 11px 8px; border-top: 1px solid rgba(127,127,127,0.12); }
      .cwb-vplayer-marklabel { font-size: 9px; opacity: 0.45; }
      .cwb-vplayer-markchip { display: inline-flex; align-items: center; border: 1px solid rgba(251,191,36,0.3); border-radius: 999px; background: rgba(251,191,36,0.08); }
      .cwb-vplayer-markjump { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 5px 2px 7px; border: 0; background: transparent; color: #fcd34d; font: inherit; font-size: 9px; cursor: pointer; }
      .cwb-vplayer-markdel { padding: 2px 5px 2px 2px; border: 0; background: transparent; color: inherit; font: inherit; font-size: 10px; opacity: 0.55; cursor: pointer; }
      .cwb-vplayer-markdel:hover { color: #ff9a9d; opacity: 1; }
      .cwb-vplayer-markempty { font-size: 9px; opacity: 0.35; }
      .cwb-vplayer-addmark { margin-left: auto; height: 22px; padding: 0 7px; border: 1px solid rgba(251,191,36,0.35); border-radius: 6px; background: rgba(251,191,36,0.08); color: #fcd34d; font: inherit; font-size: 9px; cursor: pointer; }
      .cwb-vplayer-addmark:disabled { opacity: 0.35; cursor: not-allowed; }
      .cwb-vplayer-markedit { display: flex; flex: 1; min-width: 170px; gap: 4px; align-items: center; }
      .cwb-vplayer-markedit input { flex: 1; min-width: 70px; height: 24px; padding: 0 6px; border: 1px solid rgba(251,191,36,0.35); border-radius: 5px; background: rgba(8,14,26,0.7); color: inherit; font: inherit; font-size: 9.5px; outline: 0; }
      .cwb-vplayer-markedit-save, .cwb-vplayer-markedit-cancel { height: 24px; padding: 0 7px; border: 1px solid rgba(127,127,127,0.25); border-radius: 5px; background: transparent; color: inherit; font: inherit; font-size: 9px; cursor: pointer; }
      .cwb-vplayer-markedit-save { border-color: rgba(251,191,36,0.4); color: #fcd34d; }
      .cwb-vplayer-pop {
        position: absolute; right: 12px; bottom: 94px; z-index: 6; display: flex; flex-direction: column; gap: 6px;
        width: min(280px, calc(100% - 24px)); padding: 10px; border: 1px solid rgba(76,141,255,0.35);
        border-radius: 9px; background: #121d30; box-shadow: 0 12px 38px rgba(0,0,0,0.5);
      }
      .cwb-vplayer-pop b { font-size: 10.5px; line-height: 1.4; }
      .cwb-vplayer-pop-btn { height: 27px; border: 1px solid rgba(127,127,127,0.24); border-radius: 6px; background: rgba(255,255,255,0.04); color: inherit; font: inherit; font-size: 10px; cursor: pointer; }
      .cwb-vplayer-pop-btn:hover { border-color: rgba(76,141,255,0.5); }
      .cwb-vplayer-pop-btn.is-danger { color: #ff9a9d; }
      .cwb-vplayer-pop-tip { font-size: 9px; line-height: 1.5; opacity: 0.45; }
      .cwb-vplayer-pop-error { color: #ff9a9d; font-size: 9px; line-height: 1.5; }
      .cwb-vplayer-check { display: flex; align-items: center; gap: 5px; font-size: 10px; opacity: 0.8; }
      .cwb-video-modal.is-minimized { display: none; }
      .cwb-video-mini-player {
        position: fixed; right: 18px; bottom: 18px; z-index: 10000; display: flex; align-items: center; gap: 7px;
        width: min(410px, calc(100vw - 36px)); padding: 8px 9px; border: 1px solid rgba(76,141,255,0.45);
        border-radius: 12px; background: rgba(10,18,32,0.97); color: #e6efff; box-shadow: 0 14px 45px rgba(0,0,0,0.55);
        cursor: pointer;
      }
      .cwb-video-mini-badge { flex: none; padding: 2px 5px; border-radius: 4px; background: rgba(76,141,255,0.2); color: #9fc1ff; font-size: 8.5px; }
      .cwb-video-mini-info { flex: 1; min-width: 0; }
      .cwb-video-mini-info b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
      .cwb-video-mini-info span { display: block; margin-top: 2px; font-size: 9px; opacity: 0.5; }
      .cwb-video-mini-btn { flex: none; height: 24px; padding: 0 6px; border: 1px solid rgba(127,127,127,0.24); border-radius: 5px; background: transparent; color: inherit; font: inherit; font-size: 9px; cursor: pointer; }
      .cwb-video-mini-btn:hover { border-color: rgba(76,141,255,0.5); }
      .cwb-video-mini-btn.is-close { color: #ff9a9d; }
      .cwb-bg-player {
        position: fixed; right: 250px; bottom: 24px; z-index: 10050;
        width: min(430px, calc(100vw - 48px)); padding: 9px 11px 8px;
        border: 1px solid rgba(76,141,255,0.5); border-radius: 12px;
        background: rgba(8,15,27,0.97); color: #e7efff;
        box-shadow: 0 16px 48px rgba(0,0,0,0.6); backdrop-filter: blur(14px);
        font-family: inherit;
      }
      .cwb-bg-player audio { display: none; }
      .cwb-bg-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .cwb-bg-badge { flex: none; padding: 2px 5px; border-radius: 4px; background: rgba(34,197,94,0.18); color: #86efac; font-size: 8.5px; }
      .cwb-bg-head b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
      .cwb-bg-close { flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: rgba(255,255,255,0.48); font: inherit; font-size: 14px; line-height: 20px; cursor: pointer; }
      .cwb-bg-close:hover { background: rgba(255,255,255,0.08); color: #fff; }
      .cwb-bg-sub { margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; opacity: 0.56; }
      .cwb-bg-progress { height: 3px; margin: 6px 0 5px; overflow: hidden; border-radius: 999px; background: rgba(255,255,255,0.11); }
      .cwb-bg-progress i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #4c8dff, #8db7ff); }
      .cwb-bg-actions { display: flex; align-items: center; gap: 6px; }
      .cwb-bg-btn { height: 24px; padding: 0 8px; border: 1px solid rgba(127,127,127,0.28); border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 9.5px; cursor: pointer; }
      .cwb-bg-btn:hover { border-color: rgba(76,141,255,0.6); }
      .cwb-bg-btn.is-primary { margin-left: auto; border-color: rgba(76,141,255,0.5); color: #b9d2ff; }
      .cwb-bg-tip { font-size: 8.5px; opacity: 0.4; }
      @media (max-width: 1100px) {
        .cwb-bg-player { right: 16px; bottom: 82px; }
      }
      .cwb-video-category-card { width: min(560px, 94vw); }
      .cwb-video-category-body { display: flex; flex-direction: column; gap: 9px; padding: 12px 14px 4px; max-height: 62vh; overflow: auto; }
      .cwb-video-category-add { display: flex; gap: 6px; }
      .cwb-video-category-add input { flex: 1; min-width: 0; height: 31px; padding: 0 9px; border: 1px solid rgba(127,127,127,0.24); border-radius: 7px; background: rgba(8,14,26,0.66); color: inherit; font: inherit; font-size: 11px; outline: 0; }
      .cwb-video-category-add input:focus { border-color: rgba(76,141,255,0.6); }
      .cwb-video-category-list { display: flex; flex-direction: column; gap: 4px; }
      .cwb-video-category-row { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border: 1px solid rgba(127,127,127,0.15); border-radius: 8px; background: rgba(12,20,34,0.5); }
      .cwb-video-category-name { flex: 1; min-width: 0; }
      .cwb-video-category-name b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
      .cwb-video-category-name span { display: block; margin-top: 2px; font-size: 9px; opacity: 0.48; }
      .cwb-video-category-name input { width: 100%; height: 27px; padding: 0 7px; border: 1px solid rgba(76,141,255,0.5); border-radius: 6px; background: rgba(8,14,26,0.7); color: inherit; font: inherit; font-size: 10.5px; outline: 0; }
      .cwb-video-category-actions { display: flex; gap: 4px; flex: none; }
      .cwb-video-category-actions .cwb-video-mini:disabled { opacity: 0.3; cursor: not-allowed; }
      .cwb-video-category-actions .cwb-video-mini.is-danger { color: #ff9a9d; }
      .cwb-video-category-tip { padding-bottom: 8px; font-size: 9px; line-height: 1.6; opacity: 0.45; }
      .cwb-video-loading { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 220px; aspect-ratio: 16 / 9; padding: 22px; box-sizing: border-box; background: #000; color: rgba(255,255,255,0.72); font-size: 12px; text-align: center; }
      .cwb-video-loading.is-error { color: #ff9b9b; }
      .cwb-video-toast { padding: 5px 13px; font-size: 10px; color: #9fc1ff; background: rgba(76,141,255,0.08); }
      .cwb-video-ask { margin: 12px 14px 0; padding: 11px 12px 10px; border: 1px solid rgba(76,141,255,0.24); border-radius: 11px; background: rgba(76,141,255,0.055); }
      .cwb-video-ask-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .cwb-video-ask-head b { display: block; font-size: 12.5px; }
      .cwb-video-ask-head span { display: block; margin-top: 2px; font-size: 9.5px; opacity: 0.5; }
      .cwb-video-ask-tip { flex: none; font-size: 9px !important; opacity: 0.42 !important; }
      .cwb-video-ask-hints { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
      .cwb-video-ask-chip { padding: 3px 8px; border: 1px solid rgba(127,127,127,0.22); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 9.5px; opacity: 0.7; cursor: pointer; }
      .cwb-video-ask-chip:hover { border-color: rgba(76,141,255,0.45); color: #9fc1ff; opacity: 1; }
      .cwb-video-ask-row { display: flex; align-items: stretch; gap: 7px; margin-top: 7px; }
      .cwb-video-ask-input { flex: 1; min-width: 0; min-height: 52px; max-height: 130px; padding: 7px 9px; border: 1px solid rgba(126,156,196,0.3); border-radius: 8px; background: rgba(8,14,26,0.6); color: inherit; font: inherit; font-size: 11px; line-height: 1.6; resize: vertical; outline: 0; box-sizing: border-box; }
      .cwb-video-ask-input:focus { border-color: rgba(76,141,255,0.62); }
      .cwb-video-ask-send { flex: none; align-self: stretch; min-width: 72px; }
      .cwb-video-ask-foot { margin-top: 6px; font-size: 9px; line-height: 1.55; opacity: 0.42; }
      .cwb-video-notes { padding: 13px 15px 18px; }
      .cwb-video-notes-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
      .cwb-video-notes-head b { font-size: 13px; }
      .cwb-video-notes-head span { font-size: 9.5px; opacity: 0.48; }
      .cwb-video-notes-body { font-size: 12px; line-height: 1.75; }
      .cwb-video-notes-body .cwb-md { max-width: none; }
      .cwb-video-notes-body .cwb-md h1, .cwb-video-notes-body .cwb-md h2, .cwb-video-notes-body .cwb-md h3 { margin: 10px 0 5px; }
      .cwb-video-notes-body .cwb-md h2 { font-size: 14px; }
      .cwb-video-notes-body .cwb-md h3 { font-size: 12.5px; }
      .cwb-video-notes-body .cwb-md p { margin: 4px 0; }
      .cwb-video-notes-body .cwb-md ul, .cwb-video-notes-body .cwb-md ol { margin: 4px 0; padding-left: 20px; }
      .cwb-video-note-empty { padding: 12px; border: 1px dashed rgba(127,127,127,0.24); border-radius: 8px; font-size: 11px; line-height: 1.7; opacity: 0.58; }
      .cwb-video-note-input { width: 100%; min-height: 150px; padding: 9px 10px; border: 1px solid rgba(126,156,196,0.3); border-radius: 8px; background: rgba(8,14,26,0.6); color: inherit; font: inherit; font-size: 11.5px; line-height: 1.65; resize: vertical; outline: 0; }
      .cwb-video-note-input:focus { border-color: rgba(76,141,255,0.6); }
      .cwb-video-note-actions { display: flex; gap: 6px; justify-content: flex-end; margin-top: 7px; }
      .cwb-video-import-card { width: min(480px, 94vw); }
      .cwb-video-import-body { padding: 12px 14px 16px; display: flex; flex-direction: column; gap: 9px; }
      .cwb-video-field { display: flex; flex-direction: column; gap: 4px; }
      .cwb-video-field label { font-size: 10px; opacity: 0.58; }
      .cwb-video-field input, .cwb-video-field select, .cwb-video-field textarea {
        width: 100%; box-sizing: border-box; padding: 7px 8px; border: 1px solid rgba(127,127,127,0.24);
        border-radius: 7px; background: rgba(8,14,26,0.66); color: inherit; font: inherit; font-size: 11px; outline: 0;
      }
      .cwb-video-field input:focus, .cwb-video-field select:focus, .cwb-video-field textarea:focus { border-color: rgba(76,141,255,0.6); }
      .cwb-video-import-tabs { display: flex; gap: 3px; padding: 3px; border: 1px solid rgba(127,127,127,0.16); border-radius: 8px; background: rgba(15,23,38,0.6); }
      .cwb-video-import-tabs button { flex: 1; padding: 5px 4px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 10.5px; cursor: pointer; opacity: 0.6; }
      .cwb-video-import-tabs button.is-on { opacity: 1; background: rgba(76,141,255,0.16); color: #dceaff; }
      .cwb-video-import-hint { font-size: 9.5px; line-height: 1.65; opacity: 0.5; }
      .cwb-video-import-error { font-size: 10.5px; color: #ff9a9d; line-height: 1.6; }
      @media (max-width: 620px) {
        .cwb-video-hero { align-items: flex-start; flex-direction: column; }
        .cwb-video-stats { text-align: left; }
        .cwb-video-toolbar { flex-wrap: wrap; }
        .cwb-video-search { flex-basis: 100%; }
        .cwb-video-item { grid-template-columns: 64px minmax(0, 1fr); }
        .cwb-video-thumb { width: 64px; height: 40px; }
        .cwb-video-side { grid-column: 2; flex-direction: row; align-items: center; justify-content: flex-end; }
        .cwb-video-modal { padding: 0; align-items: stretch; }
        .cwb-video-modal-card { width: 100%; max-height: 100vh; border-radius: 0; }
      }
      /* ── Vibe Learning：可视化微课、划词追问与复述检查 ── */
      .cwb-vibe-page {
        height: 100%; overflow: auto; box-sizing: border-box; color: inherit;
        padding: 0; container-type: inline-size;
        background:
          radial-gradient(120% 80% at 0% 0%, rgba(139,124,255,0.12), transparent 55%),
          linear-gradient(180deg, rgba(8,14,26,0.74), rgba(8,14,26,0.52));
      }
      .cwb-vibe-page * { box-sizing: border-box; }
      .cwb-vibe-inner { max-width: 1080px; margin: 0 auto; padding: 18px 20px 46px; }
      .cwb-vibe-hero {
        display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
        padding: 17px 18px 16px; border: 1px solid rgba(139,124,255,0.26); border-radius: 16px;
        background:
          radial-gradient(130% 180% at 0% 0%, rgba(139,124,255,0.24), transparent 58%),
          radial-gradient(110% 160% at 100% 0%, rgba(76,141,255,0.12), transparent 55%),
          linear-gradient(180deg, rgba(18,29,48,0.94), rgba(10,18,32,0.9));
      }
      .cwb-vibe-kicker { font-size: 9.5px; letter-spacing: 0.18em; text-transform: uppercase; opacity: 0.54; }
      .cwb-vibe-hero h3 { margin: 6px 0 5px; font-size: 22px; line-height: 1.3; font-weight: 680; letter-spacing: 0.01em; }
      .cwb-vibe-hero p { margin: 0; max-width: 42em; font-size: 11.5px; line-height: 1.7; opacity: 0.62; }
      .cwb-vibe-hero-mark {
        flex: none; width: 68px; height: 68px; border-radius: 21px;
        display: grid; place-items: center; align-content: center; gap: 1px;
        border: 1px solid rgba(139,124,255,0.42); background: rgba(139,124,255,0.12);
        color: #cfc6ff; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
        font-size: 9px; letter-spacing: 0.12em;
      }
      .cwb-vibe-hero-mark b { font-size: 20px; line-height: 1.1; letter-spacing: 0; }
      .cwb-vibe-statrow { display: flex; gap: 14px; margin-top: 11px; flex-wrap: wrap; }
      .cwb-vibe-statrow span { font-size: 10px; opacity: 0.54; }
      .cwb-vibe-statrow b { font-size: 14px; font-weight: 650; opacity: 0.92; margin-right: 3px; font-variant-numeric: tabular-nums; }
      .cwb-vibe-library { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; margin: 11px 0 14px; }
      .cwb-vibe-lesson-card {
        position: relative; min-width: 0; padding: 9px 9px 8px; border: 1px solid rgba(127,127,127,0.17);
        border-radius: 11px; background: rgba(12,20,34,0.6); color: inherit; text-align: left;
        font: inherit; cursor: pointer; overflow: hidden;
      }
      .cwb-vibe-lesson-card::before {
        content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--vibe-accent, #8b7cff); opacity: 0.5;
      }
      .cwb-vibe-lesson-card:hover { border-color: rgba(139,124,255,0.45); background: rgba(139,124,255,0.07); }
      .cwb-vibe-lesson-card.is-on { border-color: rgba(139,124,255,0.62); background: rgba(139,124,255,0.13); box-shadow: inset 0 0 0 1px rgba(139,124,255,0.18); }
      .cwb-vibe-lesson-card .num { display: block; font-size: 9px; opacity: 0.45; font-variant-numeric: tabular-nums; }
      .cwb-vibe-lesson-card .subj { display: block; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; opacity: 0.48; }
      .cwb-vibe-lesson-card b { display: block; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; font-weight: 620; }
      .cwb-vibe-lesson-card em { display: block; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-style: normal; font-size: 9px; opacity: 0.42; }
      .cwb-vibe-lesson-card .done { position: absolute; right: 6px; top: 6px; width: 7px; height: 7px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 3px rgba(34,197,94,0.16); }
      .cwb-vibe-card-progress { display: block; height: 3px; margin-top: 6px; border-radius: 999px; overflow: hidden; background: rgba(127,127,127,0.16); }
      .cwb-vibe-card-progress i { display: block; height: 100%; border-radius: inherit; background: var(--vibe-accent, #8b7cff); opacity: 0.9; }
      .cwb-vibe-toolbar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 9px; }
      .cwb-vibe-toolbar .spacer { flex: 1; }
      .cwb-vibe-mini {
        height: 28px; padding: 0 9px; border: 1px solid rgba(127,127,127,0.22); border-radius: 7px;
        background: rgba(15,23,38,0.64); color: inherit; font: inherit; font-size: 10px; cursor: pointer; opacity: 0.78;
      }
      .cwb-vibe-mini:hover { opacity: 1; border-color: rgba(139,124,255,0.5); }
      .cwb-vibe-mini.primary { border-color: rgba(139,124,255,0.55); background: rgba(139,124,255,0.16); color: #e3ddff; }
      .cwb-vibe-status { font-size: 10px; opacity: 0.48; }
      .cwb-vibe-topic { display: flex; align-items: center; gap: 4px; max-width: 310px; }
      .cwb-vibe-topic input {
        width: 180px; height: 28px; padding: 0 8px; border: 1px solid rgba(127,127,127,0.22);
        border-radius: 7px; background: rgba(15,23,38,0.64); color: inherit; font: inherit;
        font-size: 10px; outline: 0;
      }
      .cwb-vibe-topic input:focus { border-color: rgba(139,124,255,0.55); }
      .cwb-vibe-topic input::placeholder { opacity: 0.45; }
      .cwb-vibe-empty {
        padding: 22px 14px; border: 1px dashed rgba(127,127,127,0.28); border-radius: 12px;
        font-size: 11.5px; line-height: 1.75; opacity: 0.64; text-align: center;
      }
      .cwb-vibe-toast {
        margin-top: 10px; padding: 7px 9px; border: 1px solid rgba(139,124,255,0.28);
        border-radius: 8px; background: rgba(139,124,255,0.08); color: #d8d0ff;
        font-size: 10px; line-height: 1.6;
      }
      .cwb-vibe-stage {
        border: 1px solid rgba(150,180,220,0.18); border-radius: 15px; overflow: hidden;
        background: linear-gradient(180deg, rgba(8,14,26,0.88), rgba(8,14,26,0.72));
      }
      .cwb-vibe-stage-head { padding: 13px 15px 0; }
      .cwb-vibe-stage-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
      .cwb-vibe-subject { padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(139,124,255,0.36); background: rgba(139,124,255,0.1); color: #d8d0ff; font-size: 9.5px; }
      .cwb-vibe-stage-title { margin: 7px 0 0; font-size: 18px; line-height: 1.36; font-weight: 660; }
      .cwb-vibe-goal { margin: 5px 0 0; font-size: 10.5px; line-height: 1.65; opacity: 0.56; }
      .cwb-vibe-progress { display: flex; align-items: center; gap: 9px; margin-top: 12px; }
      .cwb-vibe-progress-bar { flex: 1; height: 4px; border-radius: 999px; background: rgba(127,127,127,0.16); overflow: hidden; }
      .cwb-vibe-progress-bar i { display: block; height: 100%; border-radius: inherit; background: var(--vibe-accent, #8b7cff); transition: width 0.25s ease; }
      .cwb-vibe-progress-label { flex: none; font-size: 9.5px; opacity: 0.55; font-variant-numeric: tabular-nums; }
      .cwb-vibe-dots { display: flex; gap: 4px; flex: none; }
      .cwb-vibe-dot { width: 5px; height: 5px; border-radius: 50%; background: rgba(127,127,127,0.26); }
      button.cwb-vibe-dot { position: relative; border: 0; padding: 0; cursor: pointer; }
      button.cwb-vibe-dot::after { content: ""; position: absolute; inset: -5px; }
      button.cwb-vibe-dot:hover { transform: scale(1.35); }
      button.cwb-vibe-dot:focus-visible { outline: 2px solid rgba(139,124,255,0.75); outline-offset: 2px; }
      .cwb-vibe-dot.is-done { background: rgba(34,197,94,0.8); }
      .cwb-vibe-dot.is-now { background: var(--vibe-accent, #8b7cff); box-shadow: 0 0 0 2px rgba(139,124,255,0.18); }
      .cwb-vibe-body-grid { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr); gap: 18px; padding: 14px 15px 16px; align-items: start; }
      .cwb-vibe-copy { position: relative; min-width: 0; }
      .cwb-vibe-step-kicker { font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.45; }
      .cwb-vibe-copy h4 { margin: 5px 0 8px; font-size: 16px; line-height: 1.45; font-weight: 630; }
      .cwb-vibe-text {
        margin: 0; font-size: 12.5px; line-height: 1.95; opacity: 0.86; white-space: pre-wrap;
        cursor: text; border-radius: 4px;
      }
      .cwb-vibe-text::selection { background: rgba(139,124,255,0.42); color: #fff; }
      .cwb-vibe-hint { display: flex; align-items: center; gap: 5px; margin-top: 9px; font-size: 9px; line-height: 1.5; opacity: 0.38; }
      .cwb-vibe-hint i { width: 5px; height: 5px; border-radius: 50%; background: #8b7cff; flex: none; }
      .cwb-vibe-selection {
        position: absolute; z-index: 8; display: flex; align-items: center; gap: 5px;
        padding: 4px 5px 4px 8px; border: 1px solid rgba(139,124,255,0.6); border-radius: 8px;
        background: #1a2140; color: #e8e2ff; box-shadow: 0 8px 24px rgba(0,0,0,0.45);
        font-size: 9.5px; white-space: nowrap;
      }
      .cwb-vibe-selection button {
        height: 22px; padding: 0 7px; border: 0; border-radius: 5px; background: #8b7cff; color: #fff;
        font: inherit; font-size: 9.5px; cursor: pointer;
      }
      .cwb-vibe-selection button:hover { background: #7667e8; }
      .cwb-vibe-aside {
        margin-top: 11px; padding: 8px 9px; border-left: 2px solid rgba(139,124,255,0.5);
        border-radius: 0 7px 7px 0; background: rgba(139,124,255,0.06); font-size: 10px; line-height: 1.7; opacity: 0.62;
      }
      .cwb-vibe-takeaway {
        display: flex; gap: 6px; align-items: flex-start; margin-top: 9px;
        padding: 7px 9px; border: 1px dashed rgba(34,197,94,0.28); border-radius: 8px;
        background: rgba(34,197,94,0.05); font-size: 10px; line-height: 1.65; color: #a7e9be;
      }
      .cwb-vibe-takeaway b { flex: none; opacity: 0.75; }
      .cwb-vibe-visual {
        min-height: 228px; padding: 11px 12px 9px; border: 1px solid rgba(150,180,220,0.14);
        border-radius: 11px; background:
          radial-gradient(90% 100% at 50% 0%, rgba(139,124,255,0.08), transparent 70%),
          rgba(5,10,20,0.48);
        display: flex; flex-direction: column; justify-content: center; overflow: hidden;
      }
      .cwb-vibe-visual svg { display: block; width: 100%; height: auto; overflow: visible; }
      .cwb-vibe-visual-cap { margin-top: 7px; text-align: center; font-size: 9px; line-height: 1.55; opacity: 0.42; }
      .cwb-vibe-note { margin-top: 7px; font-size: 9px; line-height: 1.55; opacity: 0.46; text-align: center; }
      .cwb-vibe-flow { display: flex; align-items: center; justify-content: center; gap: 7px; flex-wrap: wrap; padding: 8px 0; }
      .cwb-vibe-flow-node {
        min-width: 78px; max-width: 150px; padding: 9px 8px; border: 1px solid rgba(127,127,127,0.22);
        border-radius: 9px; text-align: center; background: rgba(18,29,48,0.82);
      }
      .cwb-vibe-flow-node b { display: block; font-size: 11px; font-weight: 620; line-height: 1.45; }
      .cwb-vibe-flow-node em { display: block; margin-top: 3px; font-style: normal; font-size: 8.5px; opacity: 0.5; }
      .cwb-vibe-flow-node.tone-blue { border-color: rgba(76,141,255,0.42); background: rgba(76,141,255,0.09); }
      .cwb-vibe-flow-node.tone-purple { border-color: rgba(139,124,255,0.45); background: rgba(139,124,255,0.10); }
      .cwb-vibe-flow-node.tone-green { border-color: rgba(34,197,94,0.38); background: rgba(34,197,94,0.08); }
      .cwb-vibe-flow-node.tone-amber { border-color: rgba(245,158,11,0.38); background: rgba(245,158,11,0.08); }
      .cwb-vibe-flow-node.tone-red { border-color: rgba(239,68,68,0.38); background: rgba(239,68,68,0.08); }
      .cwb-vibe-flow-arrow { color: rgba(207,224,255,0.46); font-size: 15px; line-height: 1; }
      .cwb-vibe-formula { text-align: center; padding: 6px 0 2px; }
      .cwb-vibe-formula .big { font-family: ui-serif, Georgia, "Times New Roman", serif; font-size: clamp(18px, 3.6cqw, 28px); line-height: 1.45; letter-spacing: 0.01em; color: #f2efff; }
      .cwb-vibe-formula .sub { margin-top: 7px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10.5px; line-height: 1.65; color: #b9d2ff; opacity: 0.82; }
      .cwb-vibe-compare { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 7px; align-items: stretch; }
      .cwb-vibe-compare-col { padding: 8px; border: 1px solid rgba(127,127,127,0.18); border-radius: 9px; background: rgba(18,29,48,0.62); min-width: 0; }
      .cwb-vibe-compare-col.tone-blue { border-color: rgba(76,141,255,0.36); }
      .cwb-vibe-compare-col.tone-green { border-color: rgba(34,197,94,0.34); }
      .cwb-vibe-compare-col.tone-amber { border-color: rgba(245,158,11,0.34); }
      .cwb-vibe-compare-col.tone-red { border-color: rgba(239,68,68,0.34); }
      .cwb-vibe-compare-col b { display: block; font-size: 10.5px; line-height: 1.4; }
      .cwb-vibe-compare-col ul { margin: 6px 0 0; padding-left: 13px; font-size: 9px; line-height: 1.65; opacity: 0.65; }
      .cwb-vibe-compare-col li { margin: 2px 0; }
      .cwb-vibe-table { width: 100%; border-collapse: collapse; font-size: 9.5px; line-height: 1.45; }
      .cwb-vibe-table th, .cwb-vibe-table td { padding: 6px 5px; border-bottom: 1px solid rgba(127,127,127,0.14); text-align: left; vertical-align: top; }
      .cwb-vibe-table th { font-weight: 600; color: #cfc6ff; opacity: 0.9; }
      .cwb-vibe-table td { opacity: 0.72; }
      .cwb-vibe-table tr:last-child td { border-bottom: 0; }
      .cwb-vibe-table td:first-child { color: #dceaff; opacity: 0.9; }
      .cwb-vibe-stage-foot { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; padding: 0 15px 14px; }
      .cwb-vibe-stage-foot .spacer { flex: 1; }
      .cwb-vibe-btn {
        height: 30px; padding: 0 12px; border: 1px solid rgba(127,127,127,0.26); border-radius: 7px;
        background: transparent; color: inherit; font: inherit; font-size: 10.5px; cursor: pointer;
      }
      .cwb-vibe-btn:hover { border-color: rgba(139,124,255,0.55); background: rgba(139,124,255,0.08); }
      .cwb-vibe-btn:disabled { opacity: 0.35; cursor: not-allowed; }
      .cwb-vibe-btn.primary { border-color: #8b7cff; background: #8b7cff; color: #fff; }
      .cwb-vibe-btn.primary:hover { background: #7667e8; }
      .cwb-vibe-btn.ghost { border-color: transparent; opacity: 0.55; }
      .cwb-vibe-btn.ghost:hover { opacity: 0.9; background: rgba(127,127,127,0.08); }
      .cwb-vibe-teach {
        margin-top: 12px; padding: 13px 14px; border: 1px solid rgba(139,124,255,0.26); border-radius: 13px;
        background: linear-gradient(180deg, rgba(26,33,64,0.82), rgba(13,20,36,0.78));
      }
      .cwb-vibe-teach-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .cwb-vibe-teach-head b { font-size: 13px; }
      .cwb-vibe-teach-head span { display: block; margin-top: 3px; font-size: 9.5px; line-height: 1.6; opacity: 0.5; }
      .cwb-vibe-teach textarea {
        width: 100%; min-height: 86px; margin-top: 9px; padding: 8px 9px; border: 1px solid rgba(127,127,127,0.26);
        border-radius: 8px; background: rgba(5,10,20,0.58); color: inherit; font: inherit; font-size: 11px;
        line-height: 1.7; resize: vertical; outline: 0;
      }
      .cwb-vibe-teach textarea:focus { border-color: rgba(139,124,255,0.62); }
      .cwb-vibe-teach-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
      .cwb-vibe-teach-actions .spacer { flex: 1; }
      .cwb-vibe-check { margin-top: 9px; padding: 9px 10px; border-radius: 8px; background: rgba(5,10,20,0.46); border: 1px solid rgba(127,127,127,0.16); }
      .cwb-vibe-check-top { display: flex; align-items: baseline; gap: 8px; }
      .cwb-vibe-check-top b { font-size: 20px; line-height: 1; font-weight: 680; font-variant-numeric: tabular-nums; }
      .cwb-vibe-check-top b.good { color: #86efac; }
      .cwb-vibe-check-top b.mid { color: #fcd34d; }
      .cwb-vibe-check-top b.low { color: #ff9a9d; }
      .cwb-vibe-check-top span { font-size: 9.5px; opacity: 0.48; }
      .cwb-vibe-chips { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 7px; }
      .cwb-vibe-chip { padding: 2px 6px; border-radius: 999px; border: 1px solid rgba(127,127,127,0.18); font-size: 9px; opacity: 0.6; }
      .cwb-vibe-chip.ok { border-color: rgba(34,197,94,0.36); background: rgba(34,197,94,0.08); color: #a7e9be; opacity: 0.95; }
      .cwb-vibe-chip.miss { border-color: rgba(245,158,11,0.38); background: rgba(245,158,11,0.08); color: #fcd34d; opacity: 0.95; }
      .cwb-vibe-chip small { display: block; margin-top: 1px; font-size: 8px; opacity: 0.65; }
      .cwb-vibe-teach-note { margin-top: 7px; font-size: 9px; line-height: 1.6; opacity: 0.42; }
      .cwb-vibe-complete { margin-top: 12px; padding: 12px 13px; border: 1px solid rgba(34,197,94,0.3); border-radius: 11px; background: rgba(34,197,94,0.06); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .cwb-vibe-complete b { font-size: 12px; color: #a7e9be; }
      .cwb-vibe-complete span { font-size: 9.5px; opacity: 0.55; }
      .cwb-vibe-complete .spacer { flex: 1; }
      .cwb-vibe-modal {
        position: fixed; inset: 0; z-index: 10060; display: flex; align-items: center; justify-content: center;
        padding: 16px; background: rgba(4,8,18,0.84); backdrop-filter: blur(9px);
      }
      .cwb-vibe-modal-card {
        width: min(560px, 95vw); max-height: 90vh; overflow: auto; border: 1px solid rgba(139,124,255,0.3);
        border-radius: 14px; background: #101827; box-shadow: 0 24px 80px rgba(0,0,0,0.6);
      }
      .cwb-vibe-modal-head { display: flex; align-items: flex-start; gap: 9px; padding: 12px 13px 10px; border-bottom: 1px solid rgba(127,127,127,0.14); }
      .cwb-vibe-modal-head b { flex: 1; font-size: 13px; }
      .cwb-vibe-modal-head button { flex: none; width: 26px; height: 26px; border: 0; border-radius: 6px; background: transparent; color: inherit; font-size: 17px; cursor: pointer; opacity: 0.6; }
      .cwb-vibe-modal-head button:hover { background: rgba(127,127,127,0.12); opacity: 1; }
      .cwb-vibe-modal-body { padding: 12px 13px 14px; display: flex; flex-direction: column; gap: 8px; }
      .cwb-vibe-quote { padding: 7px 8px; border-left: 2px solid rgba(139,124,255,0.6); border-radius: 0 6px 6px 0; background: rgba(139,124,255,0.08); font-size: 10.5px; line-height: 1.7; opacity: 0.72; }
      .cwb-vibe-field-label { font-size: 9px; opacity: 0.48; }
      .cwb-vibe-modal textarea {
        width: 100%; min-height: 76px; padding: 8px 9px; border: 1px solid rgba(127,127,127,0.26);
        border-radius: 7px; background: rgba(8,14,26,0.7); color: inherit; font: inherit; font-size: 11px; line-height: 1.65; resize: vertical; outline: 0;
      }
      .cwb-vibe-modal textarea:focus { border-color: rgba(139,124,255,0.62); }
      .cwb-vibe-quick { display: flex; gap: 4px; flex-wrap: wrap; }
      .cwb-vibe-quick button { padding: 3px 7px; border: 1px dashed rgba(127,127,127,0.3); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 9px; opacity: 0.65; cursor: pointer; }
      .cwb-vibe-quick button:hover { opacity: 1; border-color: rgba(139,124,255,0.55); }
      .cwb-vibe-modal-actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
      .cwb-vibe-modal-hint { font-size: 9px; line-height: 1.6; opacity: 0.42; }
      .cwb-vibe-modal-ok { padding: 7px 8px; border: 1px solid rgba(34,197,94,0.3); border-radius: 7px; background: rgba(34,197,94,0.07); color: #a7e9be; font-size: 10px; line-height: 1.65; }
      .cwb-vibe-modal-err { color: #ff9a9d; font-size: 10px; line-height: 1.6; }
      @container (max-width: 760px) {
        .cwb-vibe-inner { padding: 12px 11px 34px; }
        .cwb-vibe-hero { padding: 13px 13px; align-items: flex-start; }
        .cwb-vibe-hero h3 { font-size: 18px; }
        .cwb-vibe-hero-mark { width: 54px; height: 54px; border-radius: 16px; }
        .cwb-vibe-hero-mark b { font-size: 16px; }
        .cwb-vibe-library { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
        .cwb-vibe-lesson-card { padding: 8px 8px 7px; }
        .cwb-vibe-stage-head { padding: 11px 11px 0; }
        .cwb-vibe-stage-title { font-size: 16px; }
        .cwb-vibe-body-grid { grid-template-columns: 1fr; gap: 12px; padding: 11px 11px 12px; }
        .cwb-vibe-copy h4 { font-size: 15px; }
        .cwb-vibe-visual { min-height: 190px; }
        .cwb-vibe-stage-foot { padding: 0 11px 12px; }
        .cwb-vibe-teach { padding: 11px 11px; }
        .cwb-vibe-topic { flex: 1 1 100%; max-width: none; }
        .cwb-vibe-topic input { flex: 1; width: auto; min-width: 0; }
        .cwb-vibe-toolbar .spacer { display: none; }
      }
      @container (max-width: 480px) {
        .cwb-vibe-hero { flex-direction: column; }
        .cwb-vibe-hero-mark { display: none; }
        .cwb-vibe-library { grid-template-columns: 1fr 1fr; }
        .cwb-vibe-flow { flex-direction: column; }
        .cwb-vibe-flow-arrow { transform: rotate(90deg); }
        .cwb-vibe-stage-foot .spacer { display: none; }
      }
      @media (max-width: 560px) {
        .cwb-modebar { align-items: flex-start; flex-direction: column; }
        .cwb-mode-seg { width: 100%; }
        .cwb-mode-seg button { flex: 1; }
        .cwb-free { padding: 13px; }
      }

      /* ══════════════════════════════════════════════════════════════
         Claude × ChatGPT 主题（v0.25.0）
         暖纸底色 + 陶土强调（Claude） × 黑白极简、胶囊分段与留白（ChatGPT）
         仅作用于学习工作台主界面；沉浸学习场景主题保持原样
         ══════════════════════════════════════════════════════════════ */
      .cwb-board, .cwb-vibe-page {
        --cw-paper: #F7F5F0;
        --cw-paper-deep: #F0ECE4;
        --cw-surface: #FFFFFF;
        --cw-surface-soft: #FBF9F5;
        --cw-ink: #1F1E1D;
        --cw-ink-2: #4A4742;
        --cw-muted: #6F6A62;
        --cw-faint: #9A948A;
        --cw-line: #E6E1D8;
        --cw-line-strong: #D8D0C4;
        --cw-clay: #C96442;
        --cw-clay-deep: #A84F31;
        --cw-clay-soft: #F7E8E0;
        --cw-clay-line: #E7C7B7;
        --cw-sage: #2F7D62;
        --cw-sage-soft: #EAF5F0;
        --cw-amber: #B7791F;
        --cw-amber-soft: #FBF2E4;
        --cw-red: #B5412F;
        --cw-red-soft: #FBEDE9;
        --cw-ink-soft: #F1EDE6;
        --cw-shadow-sm: 0 1px 2px rgba(31,30,29,0.04);
        --cw-shadow-md: 0 1px 2px rgba(31,30,29,0.04), 0 10px 28px rgba(31,30,29,0.05);
        --cw-font: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
        --cw-serif: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif;
        color-scheme: light;
        color: var(--cw-ink);
        background: var(--cw-paper);
        font-family: var(--cw-font);
        -webkit-font-smoothing: antialiased;
        scrollbar-color: #D8D0C4 transparent;
        scrollbar-width: thin;
      }
      .cwb-board *, .cwb-vibe-page * { border-color: var(--cw-line); }
      .cwb-board ::selection, .cwb-vibe-page ::selection { background: rgba(201,100,66,0.22); color: var(--cw-ink); }
      .cwb-board ::-webkit-scrollbar, .cwb-vibe-page ::-webkit-scrollbar { width: 8px; height: 8px; }
      .cwb-board ::-webkit-scrollbar-track, .cwb-vibe-page ::-webkit-scrollbar-track { background: transparent; }
      .cwb-board ::-webkit-scrollbar-thumb, .cwb-vibe-page ::-webkit-scrollbar-thumb { border-radius: 999px; background: #D8D0C4; }
      .cwb-board-inner { max-width: 1080px; padding: 22px 24px 48px; }
      .cwb-vibe-inner { max-width: 1050px; padding: 22px 24px 52px; }
      
      /* ── 页头与通用控件 ── */
      .cwb-board-head { align-items: center; padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--cw-line); }
      .cwb-board-title { font-family: var(--cw-serif); font-size: 25px; font-weight: 600; letter-spacing: -0.015em; color: var(--cw-ink); }
      .cwb-board-sub { margin-top: 5px; font-size: 12.5px; line-height: 1.65; color: var(--cw-muted); opacity: 1; }
      .cwb-board-actions { gap: 8px; }
      .cwb-btn {
        border: 1px solid var(--cw-line-strong); border-radius: 10px; padding: 7px 14px;
        background: var(--cw-surface); color: var(--cw-ink); font-weight: 500;
        box-shadow: var(--cw-shadow-sm); transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
      }
      .cwb-btn:hover { background: #F3EFE8; border-color: #CDC4B6; }
      .cwb-btn.primary { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-btn.primary:hover { background: #34322F; border-color: #34322F; }
      .cwb-btn.primary:disabled, .cwb-btn:disabled { opacity: 0.45; box-shadow: none; }
      .cwb-btn-immersive { border-color: #2B2A27; background: #1F1E1D; color: #F7F5F0; }
      .cwb-btn-immersive:hover { border-color: #3A3834; background: #34322F; }
      .cwb-btn:focus-visible, .cwb-mini:focus-visible, .cwb-chip:focus-visible, .cwb-quicknav-chip:focus-visible,
      .cwb-video-btn:focus-visible, .cwb-rl-tool-btn:focus-visible, .cwb-rl-pill:focus-visible, .cwb-vibe-btn:focus-visible {
        outline: 2px solid rgba(201,100,66,0.65); outline-offset: 2px;
      }
      .cwb-mini {
        border: 1px solid var(--cw-line-strong); border-radius: 8px; padding: 4px 9px;
        background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500;
        transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
      }
      .cwb-mini:hover { background: #F3EFE8; border-color: #CDC4B6; color: var(--cw-ink); }
      .cwb-mini.primary { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-mini.primary:hover { background: #F2DCD1; border-color: #DDB7A3; }
      .cwb-mini.danger { border-color: #E7C0B6; color: var(--cw-red); background: var(--cw-surface); }
      .cwb-mini.danger:hover { background: var(--cw-red-soft); }
      .cwb-chip { border: 1px solid var(--cw-line); background: var(--cw-surface); color: var(--cw-muted); opacity: 1; padding: 3px 10px; font-size: 11.5px; }
      .cwb-chip:hover { background: #F3EFE8; color: var(--cw-ink); }
      .cwb-chip.active { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-tag { border-color: var(--cw-line); background: #F7F4EE; color: var(--cw-muted); opacity: 1; padding: 1px 9px; font-weight: 500; }
      .cwb-tag.blue { border-color: #D6E0EA; background: #EEF3F8; color: #3D5A80; }
      .cwb-tag.red { border-color: #EBCBC1; background: #FBEDE9; color: #B5432F; }
      .cwb-tag.green { border-color: #C4E5DA; background: var(--cw-sage-soft); color: #1B7054; }
      .cwb-tag.amber { border-color: #ECD5B4; background: var(--cw-amber-soft); color: #955817; }
      .cwb-tag.purple, .cwb-tag.violet { border-color: #DCD3EA; background: #F3EFF9; color: #674C87; }
      
      /* 输入框统一 */
      .cwb-input, .cwb-textarea, .cwb-topic input, .cwb-note-dialog input, .cwb-note-dialog textarea,
      .cwb-rl-search, .cwb-rl-edit input, .cwb-rl-mm-search, .cwb-video-search, .cwb-video-select,
      .cwb-video-category-add input, .cwb-video-category-name input, .cwb-video-field input,
      .cwb-video-field select, .cwb-video-field textarea, .cwb-video-ask input, .cwb-video-ask textarea,
      .cwb-video-note-input, .cwb-vplayer-markedit input, .cwb-vibe-topic input, .cwb-vibe-teach textarea,
      .cwb-vibe-modal textarea, .cwb-free-input {
        border-color: var(--cw-line-strong); background: var(--cw-surface); color: var(--cw-ink);
      }
      .cwb-input::placeholder, .cwb-textarea::placeholder, .cwb-rl-search input::placeholder,
      .cwb-video-search input::placeholder, .cwb-video-ask-input::placeholder, .cwb-video-note-input::placeholder,
      .cwb-vibe-topic input::placeholder, .cwb-vibe-teach textarea::placeholder, .cwb-vibe-modal textarea::placeholder,
      .cwb-free-input::placeholder, .cwb-tutor-input::placeholder { color: #9A948A; opacity: 1; }
      .cwb-input:focus, .cwb-textarea:focus, .cwb-rl-search:focus-within, .cwb-video-search:focus-within,
      .cwb-video-select:focus, .cwb-video-category-add input:focus, .cwb-video-category-name input:focus,
      .cwb-video-field input:focus, .cwb-video-field select:focus, .cwb-video-field textarea:focus,
      .cwb-video-ask-input:focus, .cwb-video-note-input:focus, .cwb-vibe-topic input:focus,
      .cwb-vibe-teach textarea:focus, .cwb-vibe-modal textarea:focus, .cwb-free-input:focus,
      .cwb-tutor-input:focus, .cwb-rl-edit input:focus {
        outline: 0; border-color: var(--cw-clay); box-shadow: 0 0 0 3px rgba(201,100,66,0.14);
      }
      
      /* ── 卡片、空态与通用行 ── */
      .cwb-card {
        border: 1px solid var(--cw-line); border-radius: 16px; padding: 18px 20px;
        background: var(--cw-surface); box-shadow: var(--cw-shadow-md); color: var(--cw-ink);
      }
      .cwb-card.cwb-page-dark { border-color: var(--cw-line); background: var(--cw-surface); }
      .cwb-card-title { font-size: 15.5px; font-weight: 650; letter-spacing: -0.005em; color: var(--cw-ink); }
      .cwb-card-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-row { border-bottom-color: #EFEAE2; }
      .cwb-row-sub { color: var(--cw-muted); opacity: 1; }
      .cwb-row-side { color: var(--cw-muted); opacity: 1; }
      .cwb-empty { border: 1px dashed var(--cw-line-strong); background: var(--cw-surface-soft); color: var(--cw-muted); opacity: 1; border-radius: 12px; }
      .cwb-warn { border-color: #ECD5B4; background: var(--cw-amber-soft); color: #8A5218; border-radius: 12px; }
      .cwb-msg { border-color: #C4E5DA; background: var(--cw-sage-soft); color: #1B7054; border-radius: 10px; }
      .cwb-foot { color: var(--cw-muted); opacity: 1; }
      .cwb-ledger-all { border-top-color: #E9E4DB; }
      .cwb-ledger-all > summary { color: var(--cw-muted); opacity: 1; }
      .cwb-ledger-all > summary:hover { color: var(--cw-clay-deep); opacity: 1; }
      
      /* 可移动布局编辑态 */
      .cwb-layout-item.is-editing { outline-color: rgba(201,100,66,0.55); }
      .cwb-layout-item.is-drop-target { outline-color: var(--cw-clay); background: rgba(201,100,66,0.06); }
      .cwb-layout-handle { border-color: var(--cw-clay-line); background: var(--cw-surface); color: var(--cw-clay-deep); box-shadow: var(--cw-shadow-sm); }
      .cwb-layout-handle:hover { background: var(--cw-clay-soft); }
      .cwb-layout-hint { border-color: var(--cw-clay-line); background: #FBF4EF; color: var(--cw-muted); opacity: 1; }
      .cwb-layout-hint b { color: var(--cw-clay-deep); }
      
      /* ── 看板：Hero / KPI / 进度条 / 热力图 / 科目 / 计划 / 家教 ── */
      .cwb-hero {
        border: 1px solid var(--cw-line); border-radius: 18px; padding: 20px 22px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FBF6EF 100%);
        box-shadow: var(--cw-shadow-md);
      }
      .cwb-hero-date { font-family: var(--cw-serif); font-size: 20px; font-weight: 600; letter-spacing: -0.01em; color: var(--cw-ink); }
      .cwb-hero-topic { color: var(--cw-muted); opacity: 1; line-height: 1.65; }
      .cwb-hero-exam b { font-family: var(--cw-serif); font-size: 32px; font-weight: 600; color: var(--cw-clay); letter-spacing: -0.02em; }
      .cwb-hero-exam span { color: var(--cw-muted); opacity: 1; }
      .cwb-kpi {
        border: 1px solid var(--cw-line); border-radius: 14px; padding: 14px 16px;
        background: var(--cw-surface); box-shadow: var(--cw-shadow-sm);
      }
      .cwb-kpi-label { color: var(--cw-muted); opacity: 1; font-size: 11.5px; }
      .cwb-kpi-value { font-size: 27px; font-weight: 680; color: var(--cw-ink); letter-spacing: -0.02em; }
      .cwb-kpi-value small { color: var(--cw-muted); opacity: 1; }
      .cwb-kpi-sub { color: var(--cw-faint); opacity: 1; }
      .cwb-bar { background: #EEE9E0; height: 6px; }
      .cwb-bar > i { background: var(--cw-clay); }
      .cwb-bar.green > i { background: #4E9076; }
      .cwb-bar.amber > i { background: #C9933C; }
      .cwb-bar.red > i { background: #C25644; }
      .cwb-bar.paused > i { background: #C9C1B5; }
      .cwb-heat-cell { background: #EEE9E0; border-radius: 4px; }
      .cwb-heat-cell.lv1, .cwb-heat-legend i.lv1 { background: #F0D3A4; }
      .cwb-heat-cell.lv2, .cwb-heat-legend i.lv2 { background: #E4A17E; }
      .cwb-heat-cell.lv3, .cwb-heat-legend i.lv3 { background: var(--cw-clay); }
      .cwb-heat-legend i { background: #EEE9E0; }
      .cwb-heat-legend { color: var(--cw-muted); opacity: 1; }
      .cwb-subject { border-bottom-color: #EFEAE2; }
      .cwb-subject.paused { opacity: 0.68; }
      .cwb-subject-hint { color: var(--cw-muted); opacity: 1; }
      .cwb-subject-num { color: var(--cw-muted); opacity: 1; }
      .cwb-modebar {
        border: 1px solid var(--cw-line); border-radius: 14px;
        background: var(--cw-surface); box-shadow: var(--cw-shadow-sm);
      }
      .cwb-modebar-copy span { color: var(--cw-muted); opacity: 1; }
      .cwb-mode-seg { border: 1px solid var(--cw-line); background: #EFEAE2; border-radius: 10px; }
      .cwb-mode-seg button { color: var(--cw-muted); opacity: 1; border-radius: 7px; font-weight: 500; }
      .cwb-mode-seg button:hover { background: rgba(255,255,255,0.72); color: var(--cw-ink); }
      .cwb-mode-seg button.is-on { background: var(--cw-surface); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); font-weight: 600; }
      .cwb-quicknav {
        top: 0; margin: 0 -4px 14px; padding: 8px 4px 7px;
        background: linear-gradient(180deg, rgba(247,245,240,0.98) 0%, rgba(247,245,240,0.92) 76%, rgba(247,245,240,0) 100%);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      }
      .cwb-quicknav-chip {
        padding: 5px 11px; font-size: 11.5px; color: var(--cw-muted); opacity: 1;
        border: 1px solid transparent; background: transparent; font-weight: 500;
      }
      .cwb-quicknav-chip:hover { background: #ECE7DE; border-color: transparent; color: var(--cw-ink); }
      .cwb-quicknav-chip.is-active {
        color: #FFFFFF; background: var(--cw-ink); border-color: var(--cw-ink);
        box-shadow: 0 2px 8px rgba(31,30,29,0.18); font-weight: 600;
      }
      .cwb-quicknav-top { color: var(--cw-muted); }
      .cwb-quicknav-progress { height: 2px; background: #E8E2D8; }
      .cwb-quicknav-progress i { background: linear-gradient(90deg, var(--cw-clay), #D9A441); }
      .cwb-plan-summary .cwb-row-sub { color: var(--cw-muted); }
      .cwb-plan-auto-label { color: var(--cw-muted); opacity: 1; }
      .cwb-plan-cap { border: 1px solid var(--cw-line); border-radius: 12px; background: #FAF8F3; }
      .cwb-plan-cap-row { color: var(--cw-muted); opacity: 1; }
      .cwb-plan-cap-row b { color: var(--cw-ink); }
      .cwb-plan-cap-bar { background: #EAE4DA; }
      .cwb-plan-cap-bar i { background: linear-gradient(90deg, var(--cw-clay), #D9A441); }
      .cwb-plan-cap-bar i.is-off { background: #C9C1B5; }
      .cwb-plan-cap-legend { color: var(--cw-faint); opacity: 1; }
      .cwb-plan-switch { border-color: #D5CEC2; background: #D5CEC2; }
      .cwb-plan-switch::after { background: #FFFFFF; box-shadow: 0 1px 3px rgba(31,30,29,0.24); }
      .cwb-plan-switch[aria-checked="true"] { background: var(--cw-clay); border-color: var(--cw-clay); }
      .cwb-plan-switch:focus-visible { outline-color: rgba(201,100,66,0.6); }
      .cwb-plan { border-bottom-color: #EFEAE2; }
      .cwb-plan.is-on { border-color: #D5E5DC; border-radius: 12px; background: #F4F9F6; }
      .cwb-plan-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-plan-note { color: var(--cw-muted); opacity: 1; }
      .cwb-plan-empty { border: 1px dashed #E6C99F; background: var(--cw-amber-soft); color: #8A5218; border-radius: 10px; }
      .cwb-form { border: 1px solid var(--cw-line); background: var(--cw-surface-soft); border-radius: 12px; }
      .cwb-form-hint { color: var(--cw-muted); opacity: 1; }
      .cwb-field-label { color: var(--cw-muted); opacity: 1; }
      .cwb-form-static { color: var(--cw-muted); opacity: 1; }
      .cwb-tutor {
        border: 1px solid #E0D9CE; border-radius: 18px;
        background: linear-gradient(180deg, #FFFFFF 0%, #FDFBF7 100%);
        box-shadow: 0 1px 2px rgba(31,30,29,0.04), 0 12px 32px rgba(31,30,29,0.06);
        backdrop-filter: none;
      }
      .cwb-tutor-eyebrow { color: var(--cw-clay-deep); opacity: 1; letter-spacing: 0.14em; }
      .cwb-tutor-title { font-family: var(--cw-serif); font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
      .cwb-tutor-sub { color: var(--cw-muted); opacity: 1; }
      .cwb-tutor-input { background: #F8F6F1; border-color: #E2DBD0; border-radius: 12px; padding: 10px 12px; }
      .cwb-tutor-actions .cwb-btn { background: var(--cw-surface); border-color: var(--cw-line-strong); color: var(--cw-ink-2); box-shadow: none; }
      .cwb-tutor-actions .cwb-btn:hover { background: #F3EFE8; border-color: #CDC4B6; color: var(--cw-ink); }
      .cwb-tutor-actions .cwb-btn.primary { background: var(--cw-clay); border-color: var(--cw-clay); color: #FFFFFF; }
      .cwb-tutor-actions .cwb-btn.primary:hover { background: var(--cw-clay-deep); border-color: var(--cw-clay-deep); }
      .cwb-tutor-hint { color: var(--cw-faint); opacity: 1; }
      .cwb-tutor-weak { border-top-color: #EDE7DD; }
      .cwb-tutor-weak-head { color: var(--cw-muted); opacity: 1; }
      .cwb-weak-row { border-bottom-color: #F0EBE3; }
      .cwb-weak-row:hover .cwb-weak-title { color: var(--cw-clay-deep); }
      .cwb-weak-rank { background: var(--cw-clay-soft); color: var(--cw-clay-deep); border-radius: 6px; font-weight: 600; }
      .cwb-weak-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-tutor-weak-empty { color: var(--cw-muted); opacity: 1; }
      .cwb-explain-intro { color: var(--cw-muted); opacity: 1; }
      .cwb-explain-last { border-color: #C4E5DA; background: var(--cw-sage-soft); border-radius: 10px; }
      .cwb-explain-last a { color: var(--cw-clay-deep); }
      .cwb-explain-list { border-top-color: #EFEAE2; }
      .cwb-explain-item { border-bottom-color: #F2EEE7; }
      .cwb-explain-item a:hover { color: var(--cw-clay-deep); }
      .cwb-resource-banner { border: 1px solid var(--cw-line); border-radius: 14px; background: linear-gradient(120deg, #FFFFFF, #FBF5EE); box-shadow: var(--cw-shadow-sm); }
      .cwb-resource-banner-copy span { color: var(--cw-muted); opacity: 1; }
      .cwb-resource-kpi { border-color: var(--cw-line); background: var(--cw-surface); border-radius: 10px; }
      .cwb-resource-kpi span { color: var(--cw-muted); opacity: 1; }
      .cwb-resource-card { border-color: var(--cw-line); background: var(--cw-surface); border-radius: 10px; }
      .cwb-resource-card:hover { border-color: var(--cw-clay-line); }
      .cwb-resource-preview { border-color: var(--cw-clay-line); background: #FBF5EF; border-radius: 11px; }
      .cwb-resource-preview img { background: #F3EFE8; }
      .cwb-resource-doc-row { border-bottom-color: #EFEAE2; }
      .cwb-resource-md { color: var(--cw-ink); }
      .cwb-resource-formula th { background: #FAF7F1; }
      .cwb-resource-note a { color: var(--cw-clay-deep); }
      .cwb-resource-note code { background: var(--cw-ink-soft); }
      
      /* ── 笔记列表与弹窗 ── */
      .cwb-note-tools .cwb-note-search { background: var(--cw-surface); }
      .cwb-note { border-bottom-color: #EFEAE2; }
      .cwb-note-button { border-bottom-color: #EFEAE2; }
      .cwb-note-button:hover { background: #FAF4EE; }
      .cwb-note-date, .cwb-note-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-note-excerpt { color: var(--cw-ink-2); opacity: 1; }
      .cwb-mini-tag { background: var(--cw-ink-soft); color: var(--cw-muted); }
      .cwb-note-dialog-mask, .cwb-rl-modal, .cwb-video-modal, .cwb-vibe-modal {
        background: rgba(31,30,29,0.42); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      }
      .cwb-note-dialog, .cwb-rl-dialog, .cwb-video-modal-card, .cwb-vibe-modal-card {
        border: 1px solid var(--cw-line); border-radius: 18px; background: var(--cw-surface); color: var(--cw-ink);
        box-shadow: 0 24px 70px rgba(31,30,29,0.22);
      }
      .cwb-note-dialog-head, .cwb-rl-dialog-head, .cwb-video-modal-head, .cwb-vibe-modal-head {
        border-bottom-color: #ECE7DE; background: var(--cw-surface);
      }
      .cwb-note-dialog-title span, .cwb-rl-dialog-sub, .cwb-video-modal-title span { color: var(--cw-muted); opacity: 1; }
      .cwb-note-dialog-foot, .cwb-rl-dialog-foot { border-top-color: #ECE7DE; background: #FAF8F4; }
      .cwb-note-editor {
        border: 1px solid var(--cw-line-strong); border-radius: 12px; background: #FAF8F4; color: var(--cw-ink);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .cwb-note-editor:focus { border-color: var(--cw-clay); box-shadow: 0 0 0 3px rgba(201,100,66,0.14); }
      .cwb-note-save { background: var(--cw-clay); border-color: var(--cw-clay); color: #FFFFFF; }
      
      /* ── 每日学习：KPI / 整月日历 / 当日面板 / 详情 ── */
      .cwb-daily-kpi { border: 1px solid var(--cw-line); border-radius: 12px; background: var(--cw-surface); box-shadow: var(--cw-shadow-sm); }
      .cwb-daily-kpi b { color: var(--cw-ink); }
      .cwb-daily-kpi span { color: var(--cw-muted); opacity: 1; }
      .cwb-daily-progress { background: #EEE9E0; }
      .cwb-daily-progress > i { background: var(--cw-clay); }
      .cwb-cal-month-title b { font-family: var(--cw-serif); font-size: 18px; font-weight: 600; letter-spacing: -0.01em; color: var(--cw-ink); }
      .cwb-cal-month-title span { color: var(--cw-muted); opacity: 1; }
      .cwb-cal-head-actions button { border: 1px solid var(--cw-line); border-radius: 8px; background: var(--cw-surface); color: var(--cw-ink-2); opacity: 1; box-shadow: var(--cw-shadow-sm); }
      .cwb-cal-head-actions button:hover { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-cal-head-actions .cwb-cal-today { color: var(--cw-ink-2); opacity: 1; }
      .cwb-cal-hint { color: var(--cw-faint); opacity: 1; }
      .cwb-cal-month-stats { color: var(--cw-clay-deep); opacity: 1; }
      .cwb-cal-weekdays span { color: var(--cw-faint); opacity: 1; }
      .cwb-cal-day { border-radius: 10px; }
      .cwb-cal-day:hover { background: #F5F1EA; border-color: var(--cw-line); }
      .cwb-cal-day.is-on { border-color: var(--cw-clay-line); background: #FBF1EC; }
      .cwb-cal-day.is-on .cwb-cal-daynum { color: var(--cw-clay-deep); }
      .cwb-cal-day.is-today .cwb-cal-daynum { background: var(--cw-clay); color: #FFFFFF; box-shadow: 0 3px 10px rgba(201,100,66,0.28); }
      .cwb-cal-day.is-today .cwb-cal-daynum { color: #FFFFFF; }
      .cwb-cal-dot { background: var(--cw-clay); }
      .cwb-cal-dot.is-study { background: #D9A441; }
      .cwb-cal-lunar { color: var(--cw-faint); opacity: 1; }
      .cwb-cal-panel { border: 1px solid var(--cw-line); border-radius: 12px; background: #FAF8F4; }
      .cwb-cal-panel-head span, .cwb-cal-panel-head em { color: var(--cw-muted); opacity: 1; }
      .cwb-cal-empty { color: var(--cw-muted); opacity: 1; }
      .cwb-daily-note { border: 1px solid var(--cw-line); border-radius: 10px; background: var(--cw-surface); }
      .cwb-daily-note:hover { border-color: var(--cw-clay-line); background: #FDF6F2; }
      .cwb-daily-note-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-daily-detail h3 { font-family: var(--cw-serif); font-size: 19px; font-weight: 600; }
      .cwb-daily-detail-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-daily-import-ok { border-color: #C4E5DA; background: var(--cw-sage-soft); color: #1B7054; }
      .cwb-daily-attachment { border-color: var(--cw-line); background: var(--cw-surface-soft); border-radius: 10px; }
      .cwb-daily-attachment-head { border-bottom-color: #ECE7DE; color: var(--cw-muted); opacity: 1; }
      .cwb-daily-attachment-head a { color: var(--cw-clay-deep); }
      .cwb-daily-attachment-img { background: #F3EFE8; }
      .cwb-daily-attachment-hint { color: var(--cw-faint); opacity: 1; }
      
      /* ── 学习资源（知识地图 / 模型卡 / 自测） ── */
      .cwb-rl {
        border: 0; border-radius: 0; background: transparent; backdrop-filter: none; gap: 10px; padding: 0;
      }
      .cwb-rl-hero {
        border: 1px solid var(--cw-line); border-radius: 18px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FBF4EC 100%);
        box-shadow: var(--cw-shadow-md); padding: 18px 18px 16px;
      }
      .cwb-rl-hero::after { border-color: rgba(201,100,66,0.14); }
      .cwb-rl-kicker { color: var(--cw-clay-deep); opacity: 1; font-weight: 600; }
      .cwb-rl-hero h3 { font-family: var(--cw-serif); font-size: 23px; font-weight: 600; letter-spacing: -0.015em; color: var(--cw-ink); }
      .cwb-rl-hero p { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-progress-num b { color: var(--cw-ink); }
      .cwb-rl-progress-num span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-progress-bar { background: #EAE4DA; }
      .cwb-rl-progress-bar i { background: linear-gradient(90deg, var(--cw-clay), #D9A441); }
      .cwb-rl-resume { border: 1px solid var(--cw-clay-line); border-radius: 12px; background: #FBF2ED; }
      .cwb-rl-resume:hover { background: #F7E8DF; border-color: #DDB7A3; }
      .cwb-rl-resume-kicker { color: var(--cw-clay-deep); opacity: 1; }
      .cwb-rl-resume-go { color: var(--cw-clay-deep); }
      .cwb-rl-stat { border: 1px solid var(--cw-line); border-radius: 11px; background: var(--cw-surface); box-shadow: var(--cw-shadow-sm); }
      .cwb-rl-stat span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-tool-btn { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-ink-2); }
      .cwb-rl-tool-btn:hover { background: #F3EFE8; border-color: #CDC4B6; }
      .cwb-rl-tools-note { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-tabs { border: 1px solid var(--cw-line); border-radius: 11px; background: #EFEAE2; }
      .cwb-rl-tab { border-radius: 8px; color: var(--cw-muted); opacity: 1; font-weight: 500; }
      .cwb-rl-tab:hover { background: rgba(255,255,255,0.65); opacity: 1; color: var(--cw-ink); }
      .cwb-rl-tab.is-on { background: var(--cw-surface); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); font-weight: 650; }
      .cwb-rl-tab em { background: #E4DED3; color: var(--cw-muted); opacity: 1; }
      .cwb-rl-tab.is-on em { background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-rl-search { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); }
      .cwb-rl-search-icon { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-search input::placeholder { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-clear { background: var(--cw-ink-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-rl-sort, .cwb-rl-view-switch { border: 1px solid var(--cw-line); border-radius: 10px; background: #EFEAE2; }
      .cwb-rl-sort button, .cwb-rl-view-switch button { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-sort button:hover, .cwb-rl-view-switch button:hover { opacity: 1; color: var(--cw-ink); }
      .cwb-rl-sort button.is-on, .cwb-rl-view-switch button.is-on { background: var(--cw-surface); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); opacity: 1; font-weight: 600; }
      .cwb-rl-filter-label { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-chip-btn { border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-rl-chip-btn:hover { color: var(--cw-ink); border-color: var(--cw-line-strong); opacity: 1; }
      .cwb-rl-chip-btn.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; opacity: 1; }
      .cwb-rl-chip-btn.is-on em { color: #E8E2D8; }
      .cwb-rl-result { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-clear-result { color: var(--cw-clay-deep); }
      .cwb-rl-rail { border: 1px solid var(--cw-line); border-radius: 13px; background: var(--cw-surface-soft); }
      .cwb-rl-rail-head { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-rail-smart, .cwb-rl-tree-group { border-top-color: #EFEAE2; border-bottom-color: #EFEAE2; }
      .cwb-rl-tree-group-head { color: var(--cw-ink-2); opacity: 1; }
      .cwb-rl-tree-group-head:hover { background: #F1EDE6; opacity: 1; }
      .cwb-rl-tree-group-head.is-on { background: var(--cw-clay-soft); }
      .cwb-rl-tree-item { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-tree-item:hover { background: #F1EDE6; opacity: 1; color: var(--cw-ink); }
      .cwb-rl-tree-item.is-on { background: var(--cw-clay-soft); color: var(--cw-ink); font-weight: 600; box-shadow: inset 2px 0 0 var(--cw-clay); }
      .cwb-rl-tree-bar { background: #E8E2D8; }
      .cwb-rl-card {
        border: 1px solid var(--cw-line); border-radius: 14px; background: var(--cw-surface);
        box-shadow: var(--cw-shadow-sm); transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .cwb-rl-card:hover { transform: translateY(-1px); border-color: #D6B7A6; box-shadow: 0 8px 22px rgba(31,30,29,0.08); }
      .cwb-rl-thumb { background: #F4F1EA; }
      .cwb-rl-thumb img { background: #FFFFFF; }
      .cwb-rl-card-title { color: var(--cw-ink); }
      .cwb-rl-card-meta .cwb-rl-chip, .cwb-rl-chip { background: var(--cw-clay-soft); color: var(--cw-clay-deep); border-radius: 5px; }
      .cwb-rl-chapter { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-topics span { background: var(--cw-ink-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-rl-card-body { padding: 9px 10px 10px; }
      .cwb-rl-card-title { font-size: 12px; line-height: 1.45; font-weight: 600; }
      .cwb-rl-list-row { border: 1px solid var(--cw-line); border-left: 3px solid var(--cwb-rl-accent, var(--cw-clay)); border-radius: 11px; background: var(--cw-surface); box-shadow: var(--cw-shadow-sm); }
      .cwb-rl-list-row:hover { background: #FBF7F2; border-color: #D6B7A6; border-left-color: var(--cwb-rl-accent, var(--cw-clay)); }
      .cwb-rl-list-main span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-list-tags em { background: var(--cw-ink-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-rl-list-thumb { background: #FFFFFF; }
      .cwb-rl-mini-state { background: var(--cw-sage); color: #FFFFFF; }
      .cwb-rl-list-fav:hover, .cwb-rl-list-fav.is-on { color: #C98A2E; opacity: 1; }
      .cwb-rl-custom { background: var(--cw-amber-soft); color: #955817; }
      .cwb-rl-empty { border-color: var(--cw-line-strong); border-radius: 12px; background: var(--cw-surface-soft); color: var(--cw-muted); }
      .cwb-rl-empty span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-section-head span, .cwb-rl-section-count { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-doc-row { border-bottom-color: #EFEAE2; }
      .cwb-rl-doc-icon { background: var(--cw-clay-soft); color: var(--cw-clay-deep); border-radius: 8px; }
      .cwb-rl-doc-info span, .cwb-rl-doc-info em { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-graph {
        border: 1px solid var(--cw-line); border-radius: 14px; background: #FBF9F5; color: var(--cw-ink);
      }
      .cwb-rl-graph-line { stroke: #DCD4C8; }
      .cwb-rl-graph-root rect { fill: var(--cw-clay-soft); stroke: var(--cw-clay); }
      .cwb-rl-graph-root text { fill: var(--cw-clay-deep); }
      .cwb-rl-gnode rect { fill: #FFFFFF; stroke: var(--cwb-rl-accent, var(--cw-clay)); }
      .cwb-rl-gnode text { fill: var(--cw-ink); }
      .cwb-rl-gnode.is-on rect { fill: var(--cw-clay-soft); }
      .cwb-rl-cnode rect { fill: #FFFFFF; stroke: #D9D1C4; }
      .cwb-rl-cnode text { fill: var(--cw-ink-2); }
      .cwb-rl-cnode.is-on rect { fill: var(--cw-clay-soft); stroke: var(--cw-clay); }
      .cwb-rl-graph-count { fill: #8E887E !important; }
      .cwb-rl-graph-legend { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-zoom { border: 1px solid var(--cw-line); border-radius: 9px; background: rgba(255,255,255,0.94); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); }
      .cwb-rl-zoom button:hover { background: #F1EDE6; }
      .cwb-rl-detail-back { border: 1px solid var(--cw-line-strong); border-radius: 8px; background: var(--cw-surface); color: var(--cw-ink-2); opacity: 1; }
      .cwb-rl-detail-back:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); opacity: 1; }
      .cwb-rl-detail-bar > span { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-detail.is-focus { background: rgba(247,245,240,0.97); backdrop-filter: blur(12px); }
      .cwb-rl-detail.is-focus .cwb-rl-detail-bar { color: var(--cw-ink); }
      .cwb-rl-dialog-tabs { border-bottom: 1px solid var(--cw-line); background: #FAF8F4; }
      .cwb-rl-dialog-tabs > button { color: var(--cw-muted); opacity: 1; font-weight: 500; }
      .cwb-rl-dialog-tabs > button:hover { background: #F1EDE6; opacity: 1; color: var(--cw-ink); }
      .cwb-rl-dialog-tabs > button.is-on { color: var(--cw-ink); border-bottom-color: var(--cw-clay); font-weight: 650; }
      .cwb-rl-dialog-tabs em { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-pill { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500; }
      .cwb-rl-pill:hover { background: #F3EFE8; border-color: #CDC4B6; }
      .cwb-rl-pill.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-rl-dialog-foot { background: #FAF8F4; }
      .cwb-rl-dialog-meta p { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-dialog-topics span { background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-rl-path { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-dialog-nav span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-dialog-img { background: #F7F5F0; }
      .cwb-rl-mm-tools button { border: 1px solid var(--cw-line-strong); border-radius: 7px; background: var(--cw-surface); color: var(--cw-ink-2); opacity: 1; }
      .cwb-rl-mm-tools button:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); }
      .cwb-rl-mm-tools span, .cwb-rl-mm-tools i { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-mm-canvas { background: #FFFFFF; }
      .cwb-rl-mm-zoom-hint span { background: rgba(31,30,29,0.72); color: #F7F5F0; }
      .cwb-rl-mm-scroll { background: var(--cw-surface); padding: 12px 14px 16px; }
      .cwb-rl-mm-outline-head { border-bottom-color: #EFEAE2; }
      .cwb-rl-mm-outline-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-mm-quiz-summary { background: #FAF8F4; border: 1px solid var(--cw-line); border-radius: 10px; }
      .cwb-rl-mm-quiz-summary span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-mm-node-row.is-branch:hover { background: #F5F1EA; }
      .cwb-rl-mm-node-caret, .cwb-rl-mm-node-count { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-mm-node-mastery.is-learning { background: #EEF3F8; color: #3D5A80; }
      .cwb-rl-mm-node-mastery.is-mastered { background: var(--cw-sage-soft); color: #1B7054; }
      .cwb-rl-mm-node-mastery.is-weak { background: var(--cw-red-soft); color: var(--cw-red); }
      .cwb-rl-mm-node-children { border-left-color: #ECE7DE; }
      .cwb-rl-mm-source-tools span { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-mm-source { border: 1px solid var(--cw-line); border-radius: 10px; background: #FAF8F4; color: #3A3631; }
      .cwb-rl-mm-source-note { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-mm-empty { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-mm-outline-tools .cwb-rl-mm-search { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); }
      .cwb-rl-quiz-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-quiz-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-quiz-meta em { background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-rl-quiz-meta b { color: var(--cw-amber); }
      .cwb-rl-quiz-card {
        border: 1px solid var(--cw-line); border-radius: 14px;
        background: linear-gradient(160deg, #FFFFFF 0%, #FBF7F1 100%);
        box-shadow: var(--cw-shadow-sm);
      }
      .cwb-rl-quiz-front { font-family: var(--cw-serif); font-weight: 600; letter-spacing: -0.005em; color: var(--cw-ink); }
      .cwb-rl-quiz-answer { border-left: 3px solid var(--cw-clay); border-radius: 0 10px 10px 0; background: #FBF2ED; color: var(--cw-ink); }
      .cwb-rl-quiz-reveal { border: 1px solid var(--cw-clay); border-radius: 9px; background: var(--cw-clay); color: #FFFFFF; font-weight: 500; }
      .cwb-rl-quiz-reveal:hover { background: var(--cw-clay-deep); }
      .cwb-rl-quiz-rate span { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-quiz-rate button { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500; }
      .cwb-rl-quiz-rate button:hover { border-color: #CDC4B6; background: #F3EFE8; color: var(--cw-ink); }
      .cwb-rl-quiz-rate .is-again:hover { border-color: #E3B6AB; background: var(--cw-red-soft); color: var(--cw-red); }
      .cwb-rl-quiz-rate .is-hard:hover { border-color: #E6C99F; background: var(--cw-amber-soft); color: var(--cw-amber); }
      .cwb-rl-quiz-rate .is-good:hover { border-color: #B4DACA; background: var(--cw-sage-soft); color: var(--cw-sage); }
      .cwb-rl-quiz-note { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-quiz-toggle { color: var(--cw-muted); opacity: 1; }
      .cwb-rl-quiz-toggle input, .cwb-quiz-only input { accent-color: var(--cw-clay); }
      .cwb-rl-edit label span { color: var(--cw-faint); opacity: 1; }
      .cwb-rl-edit input { border: 1px solid var(--cw-line-strong); border-radius: 7px; background: var(--cw-surface); }
      .cwb-rl-reset-cat { border: 1px solid var(--cw-line-strong); border-radius: 7px; color: var(--cw-muted); opacity: 1; }
      .cwb-rl-reset-cat:hover { opacity: 1; border-color: var(--cw-clay-line); color: var(--cw-clay-deep); }
      
      /* 题库自测（资源面板） */
      .cwb-quiz-run {
        border: 1px solid var(--cw-line); border-radius: 16px;
        background: linear-gradient(160deg, #FFFFFF 0%, #FAF7F2 100%);
        box-shadow: var(--cw-shadow-sm); padding: 14px;
      }
      .cwb-quiz-head b { font-size: 14px; color: var(--cw-ink); }
      .cwb-quiz-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-quiz-chip { border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-quiz-chip:hover { background: #F3EFE8; color: var(--cw-ink); opacity: 1; }
      .cwb-quiz-chip.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-quiz-bar { color: var(--cw-muted); opacity: 1; }
      .cwb-quiz-keys { color: var(--cw-faint); opacity: 1; }
      .cwb-quiz-card { border: 1px solid var(--cw-line); border-radius: 12px; background: var(--cw-surface); }
      .cwb-quiz-question { font-size: 13.5px; color: var(--cw-ink); }
      .cwb-quiz-option { border: 1px solid var(--cw-line); border-radius: 10px; background: #FCFBF8; color: var(--cw-ink); }
      .cwb-quiz-option:hover:not(:disabled) { border-color: #D8B09A; background: #FBF2ED; }
      .cwb-quiz-option b { border: 1px solid var(--cw-line-strong); color: var(--cw-muted); opacity: 1; }
      .cwb-quiz-option.is-answer { border-color: #9FCDBB; background: var(--cw-sage-soft); }
      .cwb-quiz-option.is-answer b { background: var(--cw-sage); border-color: var(--cw-sage); color: #FFFFFF; }
      .cwb-quiz-option.is-wrong { border-color: #E3B4A8; background: var(--cw-red-soft); }
      .cwb-quiz-option.is-wrong b { background: var(--cw-red); border-color: var(--cw-red); color: #FFFFFF; }
      .cwb-quiz-explain.is-ok { border: 1px solid #B9DACA; background: var(--cw-sage-soft); }
      .cwb-quiz-explain.is-bad { border: 1px solid #E7BEB3; background: var(--cw-red-soft); }
      .cwb-quiz-empty { border: 1px dashed var(--cw-line-strong); color: var(--cw-muted); opacity: 1; border-radius: 10px; }
      .cwb-quiz-session { color: var(--cw-muted); opacity: 1; }
      
      /* Markdown 正文 */
      .cwb-md { color: var(--cw-ink); }
      .cwb-md blockquote { border-left: 3px solid var(--cw-clay-line); background: #FAF6F0; color: var(--cw-ink-2); opacity: 1; }
      .cwb-md pre { border: 1px solid #2A2927; border-radius: 12px; background: #1F1E1D; color: #F2EFE9; }
      .cwb-md code { background: var(--cw-ink-soft); color: #5A4437; border-radius: 5px; padding: 1px 5px; }
      .cwb-md pre code { background: transparent; color: inherit; }
      .cwb-md th, .cwb-md td { border-color: #E8E2D8; }
      .cwb-md th { background: #FAF8F4; }
      .cwb-md tbody tr:nth-child(even) td { background: #FCFBF8; }
      .cwb-md hr { border-top-color: var(--cw-line); }
      
      /* ── 自由学习 ── */
      .cwb-free {
        border: 1px solid var(--cw-line); border-radius: 18px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FBF5EE 100%);
        box-shadow: var(--cw-shadow-md);
      }
      .cwb-free-kicker { color: var(--cw-clay-deep); opacity: 1; font-weight: 600; }
      .cwb-free-title { font-family: var(--cw-serif); font-size: 22px; font-weight: 600; letter-spacing: -0.015em; }
      .cwb-free-sub { color: var(--cw-muted); opacity: 1; }
      .cwb-free-input { background: #FAF8F4; border-color: var(--cw-line-strong); border-radius: 12px; }
      .cwb-free-actions button { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500; }
      .cwb-free-actions button:hover { background: #F3EFE8; border-color: #CDC4B6; color: var(--cw-ink); }
      .cwb-free-actions button.primary { background: var(--cw-clay); border-color: var(--cw-clay); color: #FFFFFF; }
      .cwb-free-actions button.primary:hover { background: var(--cw-clay-deep); border-color: var(--cw-clay-deep); }
      .cwb-free-note { color: var(--cw-faint); opacity: 1; }
      .cwb-free-chip { border: 1px dashed var(--cw-line-strong); background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-free-chip:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); opacity: 1; }
      
      /* ── 网课 ── */
      .cwb-video-page { gap: 12px; }
      .cwb-video-hero {
        border: 1px solid var(--cw-line); border-radius: 18px; padding: 18px 18px 16px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FBF4EC 100%);
        box-shadow: var(--cw-shadow-md);
      }
      .cwb-video-kicker { color: var(--cw-clay-deep); opacity: 1; font-weight: 600; }
      .cwb-video-hero h3 { font-family: var(--cw-serif); font-size: 23px; font-weight: 600; letter-spacing: -0.015em; color: var(--cw-ink); }
      .cwb-video-hero p { color: var(--cw-muted); opacity: 1; }
      .cwb-video-stats b { color: var(--cw-ink); }
      .cwb-video-stats span { color: var(--cw-muted); opacity: 1; }
      .cwb-video-resume { border: 1px solid var(--cw-clay-line); border-radius: 12px; background: #FBF2ED; }
      .cwb-video-resume:hover { background: #F7E8DF; border-color: #DDB7A3; }
      .cwb-video-resume em { color: var(--cw-muted); opacity: 1; }
      .cwb-video-search { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); }
      .cwb-video-search span { color: var(--cw-faint); opacity: 1; }
      .cwb-video-select { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); color: var(--cw-ink); }
      .cwb-video-tool { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500; }
      .cwb-video-tool:hover { background: #F3EFE8; border-color: #CDC4B6; color: var(--cw-ink); }
      .cwb-video-statuschips { border-top: 1px dashed var(--cw-line-strong); }
      .cwb-video-statuschip { border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); opacity: 1; padding: 4px 10px; }
      .cwb-video-statuschip:hover { border-color: var(--cw-line-strong); color: var(--cw-ink); opacity: 1; }
      .cwb-video-statuschip.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; font-weight: 600; }
      .cwb-video-chip { border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-video-chip:hover { border-color: var(--cw-line-strong); color: var(--cw-ink); opacity: 1; }
      .cwb-video-chip.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-video-item {
        border: 1px solid var(--cw-line); border-radius: 14px; padding: 9px 10px;
        background: var(--cw-surface); box-shadow: var(--cw-shadow-sm);
        transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .cwb-video-item:hover { border-color: #D6B7A6; background: #FDFAF6; box-shadow: 0 6px 18px rgba(31,30,29,0.06); }
      .cwb-video-thumb { border-radius: 9px; background: linear-gradient(135deg, #2B2A27, #4A4640); color: #F7F5F0; }
      .cwb-video-thumb.is-url { background: linear-gradient(135deg, #2F7D62, #3D5A80); }
      .cwb-video-thumb span { background: rgba(31,30,29,0.64); color: #FFFFFF; }
      .cwb-video-title { color: var(--cw-ink); }
      .cwb-video-meta { color: var(--cw-muted); opacity: 1; }
      .cwb-video-ext-link { color: var(--cw-clay-deep); opacity: 1; }
      .cwb-video-tag { background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-video-progress { background: #EAE4DA; }
      .cwb-video-progress i { background: linear-gradient(90deg, var(--cw-clay), #D9A441); }
      .cwb-video-side b { color: var(--cw-muted); opacity: 1; }
      .cwb-video-mini { border: 1px solid var(--cw-line); border-radius: 8px; background: var(--cw-surface); color: var(--cw-muted); }
      .cwb-video-mini:hover { border-color: #E3B6AB; background: var(--cw-red-soft); color: var(--cw-red); }
      .cwb-video-empty { border: 1px dashed var(--cw-line-strong); border-radius: 14px; background: var(--cw-surface-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-video-toast { color: var(--cw-clay-deep); background: var(--cw-clay-soft); border-radius: 8px; padding: 6px 9px; }
      .cwb-video-modal-close { border: 1px solid var(--cw-line-strong); border-radius: 9px; color: var(--cw-muted); }
      .cwb-video-modal-close:hover { background: #F3EFE8; color: var(--cw-ink); }
      .cwb-video-head-cat { color: var(--cw-muted); opacity: 1; }
      .cwb-video-head-cat select { border: 1px solid var(--cw-line-strong); border-radius: 7px; background: var(--cw-surface); color: var(--cw-ink); }
      .cwb-video-ask { border: 1px solid var(--cw-line); border-radius: 14px; background: #FAF8F4; margin: 14px 14px 0; }
      .cwb-video-ask-head b { color: var(--cw-ink); }
      .cwb-video-ask-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-video-ask-tip { color: var(--cw-faint) !important; opacity: 1 !important; }
      .cwb-video-ask-chip { border: 1px dashed var(--cw-line-strong); background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-video-ask-chip:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); opacity: 1; }
      .cwb-video-ask-input { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); }
      .cwb-video-ask-foot { color: var(--cw-faint); opacity: 1; }
      .cwb-video-notes { background: var(--cw-surface); }
      .cwb-video-notes-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-video-note-empty { border: 1px dashed var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-video-note-input { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: #FAF8F4; }
      .cwb-video-category-row { border: 1px solid var(--cw-line); border-radius: 10px; background: var(--cw-surface-soft); }
      .cwb-video-category-name span { color: var(--cw-muted); opacity: 1; }
      .cwb-video-category-actions .cwb-video-mini.is-danger { color: var(--cw-red); }
      .cwb-video-category-tip { color: var(--cw-faint); opacity: 1; }
      .cwb-video-import-tabs { border: 1px solid var(--cw-line); border-radius: 10px; background: #EFEAE2; }
      .cwb-video-import-tabs button { color: var(--cw-muted); opacity: 1; }
      .cwb-video-import-tabs button.is-on { background: var(--cw-surface); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); font-weight: 600; }
      .cwb-video-field label { color: var(--cw-muted); opacity: 1; }
      .cwb-video-import-hint { color: var(--cw-muted); opacity: 1; }
      .cwb-video-import-error, .cwb-video-category-actions .cwb-video-mini.is-danger { color: var(--cw-red); }
      
      /* 播放器保留深色影院感，只把强调色换成陶土 */
      .cwb-vplayer { color: #EDE9E2; }
      .cwb-vplayer-fill { background: linear-gradient(90deg, var(--cw-clay), #E0A45A); }
      .cwb-vplayer-knob { box-shadow: 0 0 0 2px rgba(201,100,66,0.5); }
      .cwb-vplayer-btn.is-on { color: #E9A184; }
      .cwb-vplayer-toggle.is-on { border-color: rgba(201,100,66,0.7); background: rgba(201,100,66,0.22); color: #F2D2C5; }
      .cwb-vplayer-toggle.cwb-vplayer-bg { border-color: rgba(120,180,150,0.36); color: #B7E0CF; }
      .cwb-vplayer-bigplay:hover { background: rgba(201,100,66,0.72); }
      .cwb-vplayer-pop { border-color: #4A4038; background: #262320; box-shadow: 0 14px 40px rgba(0,0,0,0.5); }
      .cwb-vplayer-pop-btn { border-color: #4C443C; background: rgba(255,255,255,0.05); }
      .cwb-vplayer-pop-btn:hover { border-color: var(--cw-clay); }
      .cwb-video-mini-player {
        border: 1px solid #4A4038; border-radius: 14px; background: rgba(31,30,29,0.97); color: #F7F3EC;
        box-shadow: 0 16px 46px rgba(0,0,0,0.4);
      }
      .cwb-video-mini-badge { background: var(--cw-clay); color: #FFFFFF; }
      .cwb-video-mini-btn { border-color: #4C443C; color: #EDE7DD; }
      .cwb-video-mini-btn:hover { border-color: var(--cw-clay); }
      .cwb-video-mini-btn.is-close { color: #FFA79A; }
      .cwb-bg-player {
        border: 1px solid #4A4038; border-radius: 14px; background: rgba(31,30,29,0.97); color: #F7F3EC;
        box-shadow: 0 16px 46px rgba(0,0,0,0.4);
      }
      .cwb-bg-badge { background: rgba(47,125,98,0.28); color: #B7E0CF; }
      .cwb-bg-progress { background: rgba(255,255,255,0.14); }
      .cwb-bg-progress i { background: linear-gradient(90deg, var(--cw-clay), #E0A45A); }
      .cwb-bg-close { color: rgba(247,243,236,0.6); }
      .cwb-bg-close:hover { background: rgba(255,255,255,0.1); color: #FFFFFF; }
      .cwb-bg-btn { border-color: #4C443C; }
      .cwb-bg-btn:hover { border-color: var(--cw-clay); }
      .cwb-bg-btn.is-primary { border-color: var(--cw-clay); color: #F2D2C5; }
      
      /* ── Vibe 学习 ── */
      .cwb-vibe-page { background: var(--cw-paper); }
      .cwb-vibe-hero {
        border: 1px solid var(--cw-line); border-radius: 18px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FBF4EC 100%);
        box-shadow: var(--cw-shadow-md); padding: 19px 20px 17px;
      }
      .cwb-vibe-kicker { color: var(--cw-clay-deep); opacity: 1; font-weight: 600; letter-spacing: 0.14em; }
      .cwb-vibe-hero h3 { font-family: var(--cw-serif); font-size: 26px; font-weight: 600; letter-spacing: -0.015em; color: var(--cw-ink); }
      .cwb-vibe-hero p { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-hero-mark {
        border: 1px solid #2B2A27; border-radius: 18px; background: #1F1E1D; color: #F7F5F0;
        box-shadow: 0 8px 22px rgba(31,30,29,0.16);
        font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      .cwb-vibe-statrow span { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-statrow b { color: var(--cw-ink); opacity: 1; }
      .cwb-vibe-library { gap: 8px; margin: 12px 0 14px; }
      .cwb-vibe-lesson-card {
        --vibe-accent: var(--cw-clay) !important;
        border: 1px solid var(--cw-line); border-radius: 13px; background: var(--cw-surface);
        box-shadow: var(--cw-shadow-sm); padding: 10px 10px 9px;
        transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .cwb-vibe-lesson-card::before { width: 3px; opacity: 0.85; border-radius: 0 3px 3px 0; }
      .cwb-vibe-lesson-card:hover { border-color: #D6B7A6; background: #FDFAF6; box-shadow: 0 6px 16px rgba(31,30,29,0.06); }
      .cwb-vibe-lesson-card.is-on { border-color: var(--cw-ink); background: #FFFFFF; box-shadow: 0 0 0 1px var(--cw-ink), 0 8px 20px rgba(31,30,29,0.08); }
      .cwb-vibe-lesson-card .num { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-lesson-card .subj { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-lesson-card em { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-lesson-card .done { background: var(--cw-sage); box-shadow: 0 0 0 3px rgba(47,125,98,0.16); }
      .cwb-vibe-card-progress { background: #EAE4DA; }
      .cwb-vibe-card-progress i { background: var(--cw-clay); }
      .cwb-vibe-mini { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-ink-2); opacity: 1; font-weight: 500; }
      .cwb-vibe-mini:hover { opacity: 1; border-color: #CDC4B6; background: #F3EFE8; color: var(--cw-ink); }
      .cwb-vibe-mini.primary { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-vibe-mini.primary:hover { background: #34322F; border-color: #34322F; }
      .cwb-vibe-status { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-topic input { border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-ink); }
      .cwb-vibe-empty { border: 1px dashed var(--cw-line-strong); border-radius: 14px; background: var(--cw-surface-soft); color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-toast { border: 1px solid var(--cw-clay-line); border-radius: 10px; background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-vibe-stage {
        --vibe-accent: var(--cw-clay) !important;
        border: 1px solid var(--cw-line); border-radius: 18px; background: var(--cw-surface);
        box-shadow: var(--cw-shadow-md);
      }
      .cwb-vibe-stage-head { padding: 16px 18px 0; }
      .cwb-vibe-subject { border: 1px solid var(--cw-clay-line); border-radius: 999px; background: var(--cw-clay-soft); color: var(--cw-clay-deep); font-weight: 500; }
      .cwb-vibe-stage-title { font-family: var(--cw-serif); font-size: 21px; font-weight: 600; letter-spacing: -0.01em; color: var(--cw-ink); }
      .cwb-vibe-goal { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-progress-bar { background: #EAE4DA; height: 5px; }
      .cwb-vibe-progress-bar i { background: var(--cw-clay); }
      .cwb-vibe-progress-label { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-dot { background: #D9D1C4; }
      .cwb-vibe-dot.is-done { background: var(--cw-sage); }
      .cwb-vibe-dot.is-now { background: var(--cw-clay); box-shadow: 0 0 0 2px rgba(201,100,66,0.2); }
      button.cwb-vibe-dot:focus-visible { outline-color: rgba(201,100,66,0.7); }
      .cwb-vibe-body-grid { padding: 16px 18px 18px; gap: 20px; }
      .cwb-vibe-step-kicker { color: var(--cw-clay-deep); opacity: 1; font-weight: 600; }
      .cwb-vibe-copy h4 { font-size: 17px; color: var(--cw-ink); font-weight: 650; }
      .cwb-vibe-text { color: var(--cw-ink-2); opacity: 1; line-height: 2.0; font-size: 13px; }
      .cwb-vibe-text::selection { background: rgba(201,100,66,0.24); color: var(--cw-ink); }
      .cwb-vibe-hint { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-hint i { background: var(--cw-clay); }
      .cwb-vibe-selection { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); color: var(--cw-ink); box-shadow: 0 10px 28px rgba(31,30,29,0.18); }
      .cwb-vibe-selection button { border-radius: 6px; background: var(--cw-clay); color: #FFFFFF; }
      .cwb-vibe-selection button:hover { background: var(--cw-clay-deep); }
      .cwb-vibe-aside { border-left: 3px solid var(--cw-clay-line); border-radius: 0 9px 9px 0; background: #FAF5EF; color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-takeaway { border: 1px dashed #B4DACA; border-radius: 10px; background: var(--cw-sage-soft); color: #1B6B50; }
      .cwb-vibe-visual {
        border: 1px solid #EBE5DA; border-radius: 14px; background: #FAF8F4;
      }
      .cwb-vibe-visual-cap, .cwb-vibe-note { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-flow-node { border: 1px solid var(--cw-line-strong); border-radius: 11px; background: var(--cw-surface); color: var(--cw-ink); box-shadow: var(--cw-shadow-sm); }
      .cwb-vibe-flow-node em { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-flow-node.tone-blue, .cwb-vibe-compare-col.tone-blue { border-color: #C9D8E8; background: #F1F5FA; }
      .cwb-vibe-flow-node.tone-purple { border-color: #DDD3EA; background: #F5F1FA; }
      .cwb-vibe-flow-node.tone-green, .cwb-vibe-compare-col.tone-green { border-color: #B9DACA; background: var(--cw-sage-soft); }
      .cwb-vibe-flow-node.tone-amber, .cwb-vibe-compare-col.tone-amber { border-color: #E6C99F; background: var(--cw-amber-soft); }
      .cwb-vibe-flow-node.tone-red, .cwb-vibe-compare-col.tone-red { border-color: #E3B6AB; background: var(--cw-red-soft); }
      .cwb-vibe-flow-arrow { color: #A69F94; }
      .cwb-vibe-formula .big { color: var(--cw-ink); }
      .cwb-vibe-formula .sub { color: var(--cw-clay-deep); opacity: 1; }
      .cwb-vibe-compare-col { border: 1px solid var(--cw-line); border-radius: 11px; background: var(--cw-surface); }
      .cwb-vibe-compare-col ul { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-table th, .cwb-vibe-table td { border-bottom-color: #E9E3D9; color: var(--cw-ink-2); }
      .cwb-vibe-table th { color: var(--cw-clay-deep); opacity: 1; }
      .cwb-vibe-table td { opacity: 1; }
      .cwb-vibe-table td:first-child { color: var(--cw-ink); opacity: 1; font-weight: 500; }
      .cwb-vibe-stage-foot { padding: 0 18px 16px; }
      .cwb-vibe-btn { border: 1px solid var(--cw-line-strong); border-radius: 10px; background: var(--cw-surface); color: var(--cw-ink-2); font-weight: 500; height: 32px; }
      .cwb-vibe-btn:hover { border-color: #CDC4B6; background: #F3EFE8; color: var(--cw-ink); }
      .cwb-vibe-btn.primary { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      .cwb-vibe-btn.primary:hover { background: #34322F; border-color: #34322F; }
      .cwb-vibe-btn.ghost { border-color: transparent; background: transparent; color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-btn.ghost:hover { background: #F1EDE6; color: var(--cw-ink); }
      .cwb-vibe-teach {
        border: 1px solid var(--cw-line); border-radius: 16px; background: var(--cw-surface);
        box-shadow: var(--cw-shadow-sm); padding: 15px 16px;
      }
      .cwb-vibe-teach-head b { font-family: var(--cw-serif); font-size: 16px; font-weight: 600; }
      .cwb-vibe-teach-head span { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-teach textarea { border: 1px solid var(--cw-line-strong); border-radius: 12px; background: #FAF8F4; color: var(--cw-ink); }
      .cwb-vibe-check { border: 1px solid var(--cw-line); border-radius: 11px; background: #FAF8F4; }
      .cwb-vibe-check-top b.good { color: var(--cw-sage); }
      .cwb-vibe-check-top b.mid { color: var(--cw-amber); }
      .cwb-vibe-check-top b.low { color: var(--cw-red); }
      .cwb-vibe-check-top span { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-chip { border: 1px solid var(--cw-line); color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-chip.ok { border-color: #B4DACA; background: var(--cw-sage-soft); color: #1B7054; }
      .cwb-vibe-chip.miss { border-color: #E6C99F; background: var(--cw-amber-soft); color: #8A5218; }
      .cwb-vibe-teach-note { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-complete { border: 1px solid #B9DACA; border-radius: 13px; background: var(--cw-sage-soft); }
      .cwb-vibe-complete b { color: #1B7054; }
      .cwb-vibe-complete span { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-modal-card { border: 1px solid var(--cw-line); background: var(--cw-surface); }
      .cwb-vibe-modal-head button:hover { background: #F1EDE6; }
      .cwb-vibe-quote { border-left: 3px solid var(--cw-clay); border-radius: 0 9px 9px 0; background: #FAF5EF; color: var(--cw-ink-2); opacity: 1; }
      .cwb-vibe-field-label { color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-quick button { border: 1px dashed var(--cw-line-strong); background: var(--cw-surface); color: var(--cw-muted); opacity: 1; }
      .cwb-vibe-quick button:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); opacity: 1; }
      .cwb-vibe-modal-hint { color: var(--cw-faint); opacity: 1; }
      .cwb-vibe-modal-ok { border: 1px solid #B4DACA; border-radius: 9px; background: var(--cw-sage-soft); color: #1B7054; }
      .cwb-vibe-modal-err { color: var(--cw-red); }
      
      /* Vibe 示意图 SVG：把原来面向深色底的硬编码颜色改写成浅纸底可读的暖色 */
      .cwb-vibe-visual svg text { fill: #6F6A62; }
      .cwb-vibe-visual svg text[fill="#eaf1ff"] { fill: #1F1E1D; }
      .cwb-vibe-visual svg text[fill^="rgba(134,239,172"] { fill: #2F7D62; }
      .cwb-vibe-visual svg text[fill^="rgba(255,154,157"] { fill: #B5412F; }
      .cwb-vibe-visual svg line[stroke^="rgba(180,205,235"] { stroke: #D8D0C4; }
      .cwb-vibe-visual svg path[stroke^="rgba(180,205,235"] { stroke: #B9B1A5; }
      .cwb-vibe-visual svg path[fill^="rgba(207,224,255"] { fill: #8C857B; }
      .cwb-vibe-visual svg rect[fill^="rgba(18,29,48"] { fill: #FFFFFF; }
      .cwb-vibe-visual svg rect[fill^="rgba(34,197,94"] { fill: #EAF5F0; }
      .cwb-vibe-visual svg circle[fill="#0b1322"] { fill: #FFFFFF; }
      .cwb-vibe-visual svg circle[fill^="rgba(8,14,26"] { fill: #FFFFFF; stroke: #B7791F; }
      .cwb-vibe-visual svg g[stroke="#ff9a9d"] line { stroke: #B5412F; }
      
      /* 设置页开关保持随宿主，只把强调色统一为陶土 */
      .cwb-settings .cwb-switch[aria-checked="true"] { background: var(--cw-clay, #C96442); border-color: var(--cw-clay, #C96442); }
      
      /* ── 窄容器（右侧栏）适配 ── */
      @container (max-width: 600px) {
        .cwb-board-inner { padding: 14px 14px 32px; }
        .cwb-vibe-inner { padding: 14px 14px 36px; }
        .cwb-board-head { padding-bottom: 11px; margin-bottom: 12px; }
        .cwb-board-title { font-size: 21px; }
        .cwb-board-sub { font-size: 11.5px; }
        .cwb-hero { padding: 15px 16px; border-radius: 16px; }
        .cwb-hero-date { font-size: 18px; }
        .cwb-hero-exam b { font-size: 25px; }
        .cwb-kpi { padding: 11px 12px; border-radius: 12px; }
        .cwb-kpi-value { font-size: 22px; }
        .cwb-card { padding: 14px 14px; border-radius: 14px; }
        .cwb-tutor { padding: 14px 14px; border-radius: 16px; }
        .cwb-tutor-title { font-size: 16px; }
        .cwb-rl-hero, .cwb-video-hero, .cwb-vibe-hero { padding: 15px 15px 14px; border-radius: 16px; }
        .cwb-rl-hero h3, .cwb-video-hero h3 { font-size: 20px; }
        .cwb-vibe-hero h3 { font-size: 21px; }
        .cwb-vibe-stage-title { font-size: 18px; }
        .cwb-vibe-body-grid { padding: 12px 13px 14px; gap: 14px; }
        .cwb-vibe-stage-head { padding: 13px 13px 0; }
        .cwb-vibe-stage-foot { padding: 0 13px 13px; }
        .cwb-vibe-teach { padding: 12px 13px; }
        .cwb-quicknav { margin: 0 -2px 12px; padding: 7px 2px 6px; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         排版与阅读增强（v0.26.0）
         字号 / 密度 / 阅读字体偏好 + Markdown 阅读排版 + 工具弹层
         ══════════════════════════════════════════════════════════════ */
      .cwb-board, .cwb-vibe-page {
        --cw-read-size: 14.5px;
        --cw-read-leading: 1.88;
        --cw-read-font: var(--cw-font);
        --cw-density-pad-y: 18px;
        --cw-density-pad-x: 20px;
        --cw-density-gap: 14px;
        font-variant-numeric: tabular-nums;
        text-rendering: optimizeLegibility;
      }
      .cwb-board[data-cw-font="sm"], .cwb-vibe-page[data-cw-font="sm"] { --cw-read-size: 13.5px; }
      .cwb-board[data-cw-font="lg"], .cwb-vibe-page[data-cw-font="lg"] { --cw-read-size: 16.5px; }
      .cwb-board[data-cw-read="serif"], .cwb-vibe-page[data-cw-read="serif"] { --cw-read-font: var(--cw-serif); }
      .cwb-board[data-cw-space="tight"], .cwb-vibe-page[data-cw-space="tight"] { --cw-density-pad-y: 14px; --cw-density-pad-x: 16px; --cw-density-gap: 10px; }
      .cwb-board[data-cw-space="loose"], .cwb-vibe-page[data-cw-space="loose"] { --cw-density-pad-y: 22px; --cw-density-pad-x: 26px; --cw-density-gap: 18px; }
      
      /* 密度：三档统一卡片、页边与模块节奏 */
      .cwb-board[data-cw-space="tight"] .cwb-board-inner { padding: 16px 18px 36px; }
      .cwb-board[data-cw-space="loose"] .cwb-board-inner { padding: 26px 28px 56px; }
      .cwb-vibe-page[data-cw-space="tight"] .cwb-vibe-inner { padding: 16px 18px 38px; }
      .cwb-vibe-page[data-cw-space="loose"] .cwb-vibe-inner { padding: 26px 28px 60px; }
      .cwb-board[data-cw-space] .cwb-card, .cwb-vibe-page[data-cw-space] .cwb-card { padding: var(--cw-density-pad-y) var(--cw-density-pad-x); }
      .cwb-board[data-cw-space="tight"] .cwb-card-head, .cwb-vibe-page[data-cw-space="tight"] .cwb-card-head { margin-bottom: 9px; }
      .cwb-board[data-cw-space="loose"] .cwb-card-head, .cwb-vibe-page[data-cw-space="loose"] .cwb-card-head { margin-bottom: 15px; }
      .cwb-board[data-cw-space="tight"] .cwb-hero { padding: 16px 18px; }
      .cwb-board[data-cw-space="loose"] .cwb-hero { padding: 24px 26px; }
      .cwb-board[data-cw-space="tight"] .cwb-kpi { padding: 11px 13px; }
      .cwb-board[data-cw-space="loose"] .cwb-kpi { padding: 17px 19px; }
      .cwb-board[data-cw-space="tight"] .cwb-grid { gap: 10px; margin-top: 10px; }
      .cwb-board[data-cw-space="loose"] .cwb-grid { gap: 18px; margin-top: 18px; }
      .cwb-board[data-cw-space="tight"] .cwb-kpis { gap: 9px; margin-top: 10px; }
      .cwb-board[data-cw-space="loose"] .cwb-kpis { gap: 15px; margin-top: 18px; }
      .cwb-board[data-cw-space="tight"] .cwb-tutor { padding: 15px 17px; }
      .cwb-board[data-cw-space="loose"] .cwb-tutor { padding: 23px 25px; }
      .cwb-board[data-cw-space="tight"] .cwb-tutor-input { padding: 8px 10px; }
      .cwb-board[data-cw-space="loose"] .cwb-tutor-input { padding: 13px 15px; }
      .cwb-board[data-cw-space="tight"] .cwb-plan, .cwb-board[data-cw-space="tight"] .cwb-subject { padding-top: 7px; padding-bottom: 7px; }
      .cwb-board[data-cw-space="loose"] .cwb-plan, .cwb-board[data-cw-space="loose"] .cwb-subject { padding-top: 12px; padding-bottom: 12px; }
      .cwb-board[data-cw-space="tight"] .cwb-daily-timeline .cwb-cal-grid { gap: 5px; }
      .cwb-board[data-cw-space="loose"] .cwb-daily-timeline .cwb-cal-grid { gap: 9px; }
      .cwb-board[data-cw-space="tight"] .cwb-rl-hero, .cwb-board[data-cw-space="tight"] .cwb-video-hero { padding: 14px 15px 13px; }
      .cwb-board[data-cw-space="loose"] .cwb-rl-hero, .cwb-board[data-cw-space="loose"] .cwb-video-hero { padding: 23px 23px 20px; }
      .cwb-vibe-page[data-cw-space="tight"] .cwb-vibe-hero { padding: 14px 15px; }
      .cwb-vibe-page[data-cw-space="loose"] .cwb-vibe-hero { padding: 24px 24px 22px; }
      .cwb-vibe-page[data-cw-space] .cwb-vibe-stage-head { padding-left: var(--cw-density-pad-x); padding-right: var(--cw-density-pad-x); }
      .cwb-vibe-page[data-cw-space] .cwb-vibe-stage-foot { padding-left: var(--cw-density-pad-x); padding-right: var(--cw-density-pad-x); padding-bottom: var(--cw-density-pad-y); }
      
      /* 标题与辅助文字节奏 */
      .cwb-card-title { line-height: 1.35; }
      .cwb-card-meta { font-size: 12px; line-height: 1.5; }
      .cwb-board-sub { max-width: 64ch; }
      .cwb-hero-topic { max-width: 76ch; }
      .cwb-foot { font-size: 11.5px; line-height: 1.65; }
      .cwb-note-dialog-title b { font-family: var(--cw-serif); font-size: 17px; font-weight: 600; line-height: 1.4; }
      .cwb-rl-card-title { line-height: 1.55; }
      .cwb-video-list .cwb-video-title, .cwb-video-title { line-height: 1.45; }
      .cwb-vibe-goal { line-height: 1.7; }
      .cwb-vibe-copy h4 { line-height: 1.5; }
      
      /* Markdown 阅读排版：字号 / 行高 / 行宽 / 标题层级 / 表格与代码 */
      .cwb-md {
        font-family: var(--cw-read-font);
        font-size: var(--cw-read-size);
        line-height: var(--cw-read-leading);
        max-width: 74ch;
        overflow-wrap: anywhere;
      }
      .cwb-note-dialog-body .cwb-md { max-width: 74ch; }
      .cwb-daily-detail .cwb-md { max-width: 74ch; }
      .cwb-video-notes-body .cwb-md { max-width: none; }
      .cwb-md > :first-child { margin-top: 0; }
      .cwb-md > :last-child { margin-bottom: 0; }
      .cwb-md p { margin: 0.72em 0; }
      .cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4, .cwb-md h5 {
        font-family: var(--cw-serif);
        color: var(--cw-ink);
        line-height: 1.35;
        margin: 1.25em 0 0.5em;
        font-weight: 600;
      }
      .cwb-md h1 { font-size: 1.58em; letter-spacing: -0.015em; }
      .cwb-md h2 { font-size: 1.32em; letter-spacing: -0.01em; padding-bottom: 0.28em; border-bottom: 1px solid var(--cw-line); }
      .cwb-md h3 { font-size: 1.14em; }
      .cwb-md h4, .cwb-md h5 { font-size: 1em; }
      .cwb-md ul, .cwb-md ol { margin: 0.65em 0; padding-left: 1.45em; }
      .cwb-md li { margin: 0.28em 0; }
      .cwb-md li > p { margin: 0.25em 0; }
      .cwb-md blockquote { margin: 0.9em 0; padding: 8px 14px; border-left: 3px solid var(--cw-clay-line); border-radius: 0 10px 10px 0; background: #FAF6F0; color: var(--cw-ink-2); }
      .cwb-md blockquote p { margin: 0.35em 0; }
      .cwb-md code { font-size: 0.9em; border-radius: 5px; padding: 1px 5px; }
      .cwb-md pre { margin: 0.9em 0; padding: 13px 15px; border-radius: 12px; font-size: 0.88em; line-height: 1.65; overflow: auto; }
      .cwb-md pre code { padding: 0; font-size: inherit; }
      .cwb-md table { width: 100%; margin: 0.9em 0; border-collapse: collapse; font-size: 0.94em; }
      .cwb-md th, .cwb-md td { padding: 7px 10px; text-align: left; vertical-align: top; }
      .cwb-md img { max-width: 100%; border-radius: 10px; }
      .cwb-md hr { margin: 1.4em 0; }
      .cwb-vibe-text { font-family: var(--cw-read-font); font-size: var(--cw-read-size); line-height: var(--cw-read-leading); max-width: 68ch; }
      
      /* 排版控制按钮与弹层 */
      .cwb-typemenu { position: relative; display: inline-flex; }
      .cwb-typemenu-btn { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
      .cwb-typemenu-pop {
        position: absolute; top: calc(100% + 8px); right: 0; z-index: 80;
        width: 276px; max-width: calc(100vw - 32px); padding: 14px 14px 12px;
        border: 1px solid var(--cw-line); border-radius: 14px;
        background: var(--cw-surface); color: var(--cw-ink); box-shadow: 0 16px 44px rgba(31,30,29,0.16);
        animation: cwb-pop-in 0.14s ease-out; transform-origin: top right;
      }
      @keyframes cwb-pop-in {
        from { opacity: 0; transform: translateY(-4px) scale(0.98); }
        to { opacity: 1; transform: none; }
      }
      @media (prefers-reduced-motion: reduce) { .cwb-typemenu-pop { animation: none; } }
      .cwb-typemenu-pop::before { content: "阅读排版"; display: block; margin-bottom: 10px; font-family: var(--cw-serif); font-size: 14px; font-weight: 600; color: var(--cw-ink); }
      .cwb-typemenu-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 8px 0; }
      .cwb-typemenu-label { font-size: 12px; color: var(--cw-muted); white-space: nowrap; }
      .cwb-typemenu-seg { display: inline-flex; align-items: center; gap: 2px; padding: 2px; border: 1px solid var(--cw-line); border-radius: 9px; background: #EFEAE2; }
      .cwb-typemenu-seg button { border: 0; border-radius: 7px; padding: 4px 9px; background: transparent; color: var(--cw-muted); font: inherit; font-size: 11.5px; line-height: 1.4; cursor: pointer; white-space: nowrap; }
      .cwb-typemenu-seg button:hover { color: var(--cw-ink); }
      .cwb-typemenu-seg button.is-on { background: var(--cw-surface); color: var(--cw-ink); font-weight: 600; box-shadow: var(--cw-shadow-sm); }
      .cwb-typemenu-seg button:focus-visible { outline: 2px solid rgba(201,100,66,0.6); outline-offset: 1px; }
      .cwb-typemenu-hint { margin-top: 10px; padding-top: 9px; border-top: 1px solid #EFEAE2; font-size: 11px; line-height: 1.55; color: var(--cw-faint); }
      
      /* 阅读工具条（笔记弹窗 / 每日详情） */
      .cwb-readtools {
        display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; flex-shrink: 0;
        padding: 8px 12px; border-bottom: 1px solid #ECE7DE; background: #FAF8F4; color: var(--cw-muted);
      }
      .cwb-readtools-stat { margin-right: auto; font-size: 11.5px; color: var(--cw-muted); white-space: nowrap; }
      .cwb-readtools-group { display: inline-flex; align-items: center; gap: 4px; }
      .cwb-readtools-level { min-width: 34px; text-align: center; font-size: 11.5px; color: var(--cw-muted); }
      .cwb-readtools .cwb-mini { padding: 4px 8px; font-size: 11.5px; }
      .cwb-readtools .cwb-mini.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; }
      
      /* 首页简报按钮 */
      .cwb-hero-copy { margin-top: 6px; }
      .cwb-hero-copy.is-done { border-color: #C4E5DA; background: var(--cw-sage-soft); color: #1B7054; }
      
      @media (max-width: 600px) {
        .cwb-typemenu-pop { right: auto; left: 0; transform-origin: top left; }
        .cwb-readtools { padding: 7px 10px; }
        .cwb-readtools-stat { flex-basis: 100%; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         快捷操作与深度阅读（v0.27.0）
         看板快捷命令面板 + 笔记文内目录 + Vibe 课程筛选与键盘导航
         ══════════════════════════════════════════════════════════════ */
      .cwb-board-actions { flex-wrap: wrap; justify-content: flex-end; row-gap: 6px; }
      .cwb-cmdk-trigger { white-space: nowrap; }
      .cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4 { scroll-margin-top: 14px; }
      
      /* 笔记文内目录条（位于工具条下方、正文滚动区之外） */
      .cwb-readtoc {
        display: flex; align-items: center; gap: 8px; flex-shrink: 0;
        padding: 6px 12px; border-bottom: 1px solid #ECE7DE; background: #FDFCFA;
        min-width: 0;
      }
      .cwb-readtoc-label {
        flex: none; font-size: 10.5px; letter-spacing: 0.1em; color: var(--cw-faint);
        text-transform: uppercase; white-space: nowrap;
      }
      .cwb-readtoc-list {
        display: flex; align-items: center; gap: 3px; min-width: 0;
        overflow-x: auto; scrollbar-width: thin; padding: 1px 0 2px;
      }
      .cwb-readtoc-item {
        flex: none; border: 0; border-radius: 999px; padding: 4px 9px;
        background: transparent; color: var(--cw-muted);
        font: inherit; font-size: 11.5px; line-height: 1.4; white-space: nowrap; cursor: pointer;
        max-width: 220px; overflow: hidden; text-overflow: ellipsis;
      }
      .cwb-readtoc-item:hover { background: #F2EDE5; color: var(--cw-ink); }
      .cwb-readtoc-item.is-l1 { color: var(--cw-ink); font-weight: 600; }
      .cwb-readtoc-item.is-l3, .cwb-readtoc-item.is-l4 { font-size: 11px; }
      .cwb-readtoc-item.is-on { background: var(--cw-ink); color: #FFFFFF; font-weight: 600; }
      .cwb-readtoc-item:focus-visible { outline: 2px solid rgba(201,100,66,0.6); outline-offset: 1px; }
      
      /* 看板快捷命令面板 */
      .cwb-cmdk-mask {
        position: fixed; inset: 0; z-index: 240;
        display: flex; align-items: flex-start; justify-content: center;
        padding: 11vh 16px 20px; background: rgba(31,30,29,0.34);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        --cw-surface: #FFFFFF; --cw-ink: #1F1E1D; --cw-muted: #6F6A62; --cw-faint: #9A948A;
        --cw-line: #E6E1D8; --cw-clay: #C96442; --cw-clay-line: #E7C7B7; --cw-clay-deep: #A84F31;
        font-family: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
      }
      .cwb-cmdk {
        width: min(580px, 100%); max-height: 72vh; display: flex; flex-direction: column;
        overflow: hidden; border: 1px solid var(--cw-line); border-radius: 16px;
        background: var(--cw-surface); color: var(--cw-ink);
        box-shadow: 0 26px 80px rgba(31,30,29,0.30);
        animation: cwb-pop-in 0.16s ease-out; transform-origin: 50% 0;
      }
      .cwb-cmdk-input {
        display: flex; align-items: center; gap: 10px; flex: none;
        padding: 14px 16px; border-bottom: 1px solid #ECE7DE;
      }
      .cwb-cmdk-icon { flex: none; font-size: 12px; color: var(--cw-clay); letter-spacing: 0.02em; }
      .cwb-cmdk-input input {
        flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
        color: var(--cw-ink); font: inherit; font-size: 15px; line-height: 1.6;
      }
      .cwb-cmdk-input input::placeholder { color: var(--cw-faint); }
      .cwb-cmdk-input kbd {
        flex: none; font: inherit; font-size: 10.5px; color: var(--cw-muted);
        padding: 2px 6px; border: 1px solid var(--cw-line); border-radius: 6px; background: #FAF8F4;
      }
      .cwb-cmdk-list { min-height: 0; overflow: auto; padding: 6px 8px 8px; }
      .cwb-cmdk-group {
        padding: 8px 10px 4px; font-size: 10.5px; letter-spacing: 0.1em;
        color: var(--cw-faint); text-transform: uppercase;
      }
      .cwb-cmdk-item {
        width: 100%; display: flex; align-items: center; gap: 10px;
        border: 0; border-radius: 10px; padding: 9px 10px;
        background: transparent; color: var(--cw-ink); font: inherit; text-align: left; cursor: pointer;
      }
      .cwb-cmdk-item.is-on { background: #F5EFE7; }
      .cwb-cmdk-item:focus-visible { outline: 2px solid rgba(201,100,66,0.6); outline-offset: -2px; }
      .cwb-cmdk-item .label { flex: 1; min-width: 0; font-size: 13px; font-weight: 550; line-height: 1.45; }
      .cwb-cmdk-item .hint {
        flex: none; max-width: 44%; font-size: 11px; color: var(--cw-muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .cwb-cmdk-item .key {
        flex: none; font-size: 10.5px; color: var(--cw-faint);
        padding: 1px 6px; border: 1px solid var(--cw-line); border-radius: 5px; background: #FAF8F4;
      }
      .cwb-cmdk-item.is-on .key { border-color: var(--cw-clay-line); background: #FFFFFF; color: var(--cw-clay-deep); }
      .cwb-cmdk-empty { padding: 26px 16px; text-align: center; font-size: 12.5px; color: var(--cw-muted); }
      .cwb-cmdk-foot {
        flex: none; display: flex; align-items: center; gap: 14px;
        padding: 8px 15px; border-top: 1px solid #ECE7DE; background: #FAF8F4;
        font-size: 11px; color: var(--cw-faint);
      }
      
      /* Vibe 课程筛选与键盘提示 */
      .cwb-vibe-filter {
        display: flex; align-items: center; flex-wrap: wrap; gap: 7px;
        margin: 0 0 9px;
      }
      .cwb-vibe-filter .cwb-input {
        flex: 1; min-width: 160px; max-width: 460px; padding: 7px 11px; border-radius: 10px;
        font: inherit; font-size: 12px;
      }
      .cwb-vibe-filter-count { font-size: 11px; color: var(--cw-muted); white-space: nowrap; }
      .cwb-vibe-keys {
        font-size: 10.5px; color: var(--cw-faint); white-space: nowrap;
        padding: 2px 7px; border: 1px solid var(--cw-line); border-radius: 999px; background: #FAF8F4;
      }
      @container (max-width: 700px) {
        .cwb-board-head { flex-wrap: wrap; row-gap: 10px; }
        .cwb-board-actions { width: 100%; justify-content: flex-start; }
      }
      @media (max-width: 600px) {
        .cwb-cmdk-mask { padding: 8vh 10px 14px; }
        .cwb-cmdk-item .hint { max-width: 36%; }
        .cwb-cmdk-foot { gap: 10px; font-size: 10.5px; }
        .cwb-readtoc { padding: 5px 10px; }
        .cwb-readtoc-item { max-width: 160px; font-size: 11px; }
        .cwb-vibe-keys { display: none; }
        .cwb-vibe-filter .cwb-input { min-width: 130px; }
      }
      /* ══════════════════════════════════════════════════════════════
         键盘效率与每日阅读（v0.28.0）
         月历键盘导航 + 每日详情文内目录 + 筛选反馈 + 资源搜索 /
         ══════════════════════════════════════════════════════════════ */
      .cwb-cal-hint { font-size: 10.5px; line-height: 1.55; gap: 4px 10px; }
      .cwb-cal-hint-keys { color: var(--cw-faint); }
      .cwb-cal-filter-hit {
        color: var(--cw-clay-deep); font-weight: 600;
        padding: 1px 7px; border: 1px solid var(--cw-clay-line); border-radius: 999px;
        background: var(--cw-clay-soft); white-space: nowrap;
      }
      .cwb-cal-back-today { flex: none; white-space: nowrap; }
      .cwb-cal-day:focus-visible {
        outline: 2px solid rgba(201,100,66,0.65); outline-offset: 1px;
        border-color: var(--cw-clay-line); background: #FBF1EC;
      }
      .cwb-cal-day.is-today:focus-visible { background: #FBF1EC; }
      .cwb-filter-clear { white-space: nowrap; color: var(--cw-clay-deep); border-color: var(--cw-clay-line); background: var(--cw-clay-soft); }
      .cwb-filter-clear:hover { background: #F2DCD1; border-color: #DDB7A3; }
      
      .cwb-note-filterbar {
        display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px;
        margin: 0 0 9px; padding: 6px 10px;
        border: 1px solid var(--cw-line); border-radius: 10px; background: var(--cw-surface-soft);
        font-size: 11px; color: var(--cw-muted);
      }
      .cwb-note-filterbar-count { color: var(--cw-ink-2); font-weight: 600; }
      .cwb-note-filterbar-hint { color: var(--cw-faint); }
      
      .cwb-daily-detail .cwb-readtoc.cwb-daily-readtoc {
        margin: 10px 0 6px; border: 1px solid var(--cw-line); border-radius: 12px;
        background: #FDFCFA; padding: 6px 10px;
      }
      .cwb-daily-readtoc .cwb-readtoc-list { max-width: 100%; }
      .cwb-daily-detail .cwb-md { margin-top: 10px; }
      
      .cwb-rl-result .cwb-rl-shortcut-hint {
        margin-left: auto; flex: none; max-width: none;
        color: var(--cw-faint); font-size: 10px; white-space: nowrap;
      }
      @media (max-width: 600px) {
        .cwb-rl-result .cwb-rl-shortcut-hint { display: none; }
        .cwb-cal-hint-keys { flex-basis: 100%; }
        .cwb-daily-detail .cwb-readtoc.cwb-daily-readtoc { padding: 5px 8px; }
      }
      
      /* ============================================================
         赛博朋克图表（v0.29.0）· 赛博数据舱
         保留暖纸主界面，只在图表区使用霓虹暗色仪表风格
         ============================================================ */
      .cwb-viz-wrap { margin-top: 14px; }
      .cwb-viz {
        --neon-bg: #070812;
        --neon-panel: #0c1020;
        --neon-cyan: #00e5ff;
        --neon-magenta: #ff2bd6;
        --neon-violet: #8b5cf6;
        --neon-lime: #c8ff4d;
        --neon-amber: #ffbe6b;
        position: relative;
        overflow: hidden;
        isolation: isolate;
        padding: 18px;
        border-radius: 16px;
        background:
          radial-gradient(circle at 10% 0%, rgba(0, 229, 255, .17), transparent 40%),
          radial-gradient(circle at 92% 4%, rgba(255, 43, 214, .16), transparent 44%),
          radial-gradient(circle at 50% 112%, rgba(139, 92, 246, .16), transparent 48%),
          linear-gradient(135deg, #070812 0%, #0a0d1c 52%, #090713 100%);
        border: 1px solid rgba(0, 229, 255, .28);
        box-shadow: inset 0 0 0 1px rgba(255, 43, 214, .07), 0 18px 44px rgba(5, 7, 18, .28), 0 0 32px rgba(0, 229, 255, .08);
        color: #e8f4ff;
        font-family: "JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, "Microsoft YaHei", monospace;
      }
      .cwb-viz::before {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        background-image:
          linear-gradient(rgba(0, 229, 255, .06) 1px, transparent 1px),
          linear-gradient(90deg, rgba(0, 229, 255, .06) 1px, transparent 1px);
        background-size: 28px 28px;
        -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, .95), rgba(0, 0, 0, .28));
        mask-image: linear-gradient(180deg, rgba(0, 0, 0, .95), rgba(0, 0, 0, .28));
      }
      .cwb-viz::after {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        opacity: .8;
        background: repeating-linear-gradient(0deg, rgba(255, 255, 255, .025) 0 1px, transparent 1px 3px);
      }
      .cwb-viz > * { position: relative; z-index: 1; }
      .cwb-viz-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
      .cwb-viz-kicker { display: flex; align-items: center; gap: 7px; font-size: 10px; letter-spacing: .16em; color: var(--neon-cyan); text-transform: uppercase; }
      .cwb-viz-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--neon-magenta); box-shadow: 0 0 10px var(--neon-magenta), 0 0 20px rgba(255, 43, 214, .6); animation: cwbNeonPulse 1.8s ease-in-out infinite; }
      @keyframes cwbNeonPulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
      .cwb-viz-title { margin: 5px 0 2px; font-family: "Noto Serif SC", "Songti SC", Georgia, serif; font-size: 24px; font-weight: 800; letter-spacing: .05em; color: #fff; text-shadow: 0 0 18px rgba(0, 229, 255, .45), 2px 0 0 rgba(255, 43, 214, .55), -2px 0 0 rgba(0, 229, 255, .45); }
      .cwb-viz-sub { margin: 0; max-width: 700px; color: #8fa3ba; font-size: 11.5px; line-height: 1.65; }
      .cwb-viz-badge { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; padding: 7px 11px; border: 1px solid rgba(0, 229, 255, .32); border-radius: 4px; background: rgba(0, 229, 255, .06); font-size: 9.5px; letter-spacing: .14em; color: #8fa3ba; clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px)); }
      .cwb-viz-badge span { color: var(--neon-lime); font-weight: 700; }
      .cwb-viz-badge b { color: #dff7ff; font-weight: 600; font-size: 11px; letter-spacing: .04em; }
      
      .cwb-neon-rings { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
      .cwb-neon-ring-card {
        display: flex; align-items: center; gap: 12px; min-width: 0; padding: 12px;
        background: linear-gradient(145deg, rgba(16, 22, 44, .92), rgba(8, 10, 22, .94));
        border: 1px solid rgba(0, 229, 255, .18);
        border-radius: 6px;
        clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px));
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, .05);
      }
      .cwb-neon-ring { position: relative; width: 86px; height: 86px; flex: none; }
      .cwb-neon-ring::before { content: ""; position: absolute; inset: -5px; border-radius: 50%; border: 1px dashed rgba(0, 229, 255, .26); pointer-events: none; }
      .cwb-neon-ring::after { content: ""; position: absolute; inset: 6px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, .06); pointer-events: none; }
      .cwb-neon-ring-dial {
        position: absolute; inset: 0; border-radius: 50%;
        background: conic-gradient(from -90deg, var(--c1, #00e5ff) 0deg, var(--c2, #8b5cf6) calc(var(--pct, 0) * 3.6deg), rgba(255, 255, 255, .08) calc(var(--pct, 0) * 3.6deg) 360deg);
        -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px));
        mask: radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px));
        filter: drop-shadow(0 0 6px var(--c1, #00e5ff));
        transition: background .45s ease;
      }
      .cwb-neon-ring-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; pointer-events: none; }
      .cwb-neon-ring-center b { font-size: 19px; font-weight: 800; color: #fff; letter-spacing: -.02em; line-height: 1; text-shadow: 0 0 12px var(--c2, #8b5cf6); font-variant-numeric: tabular-nums; }
      .cwb-neon-ring-center small { font-size: 8px; letter-spacing: .12em; color: #7f95ae; }
      .cwb-neon-ring-card[data-tone="violet"] { --c1: #8b5cf6; --c2: #00e5ff; }
      .cwb-neon-ring-card[data-tone="cyan"] { --c1: #00e5ff; --c2: #8b5cf6; }
      .cwb-neon-ring-card[data-tone="magenta"] { --c1: #ff2bd6; --c2: #ffbe6b; }
      .cwb-neon-ring-card[data-tone="lime"] { --c1: #c8ff4d; --c2: #00e5ff; }
      .cwb-neon-ring-card.is-empty .cwb-neon-ring-dial { opacity: .35; filter: none; }
      .cwb-neon-ring-card.is-empty .cwb-neon-ring-center b { color: #7f95ae; text-shadow: none; }
      .cwb-neon-ring-meta { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .cwb-neon-ring-meta b { font-size: 12px; color: #eaf6ff; letter-spacing: .02em; }
      .cwb-neon-ring-meta span { font-size: 10px; color: #8499b2; line-height: 1.45; overflow-wrap: anywhere; }
      
      .cwb-viz-grid { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); gap: 10px; }
      .cwb-neon-card {
        position: relative; min-width: 0; padding: 13px 14px 12px;
        background: linear-gradient(160deg, rgba(15, 21, 43, .94), rgba(7, 9, 20, .96));
        border: 1px solid rgba(0, 229, 255, .16);
        border-radius: 6px;
        clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px));
      }
      .cwb-neon-card::before { content: ""; position: absolute; left: 0; top: 0; width: 52px; height: 2px; background: linear-gradient(90deg, var(--neon-cyan), transparent); box-shadow: 0 0 8px var(--neon-cyan); }
      .cwb-neon-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
      .cwb-neon-eyebrow { display: block; margin-bottom: 3px; font-size: 9px; letter-spacing: .14em; color: #7f95ae; text-transform: uppercase; }
      .cwb-neon-card-head h3 { margin: 0; font-size: 13.5px; font-weight: 700; color: #eef8ff; letter-spacing: .02em; }
      .cwb-neon-big { text-align: right; line-height: 1.1; }
      .cwb-neon-big b { display: block; font-size: 24px; font-weight: 800; color: #fff; text-shadow: 0 0 14px rgba(255, 43, 214, .55); font-variant-numeric: tabular-nums; }
      .cwb-neon-big small { font-size: 9px; color: #7f95ae; letter-spacing: .04em; }
      .cwb-neon-count { flex: none; padding: 3px 7px; font-size: 10px; color: #a9bdd4; white-space: nowrap; border: 1px solid rgba(139, 92, 246, .35); background: rgba(139, 92, 246, .12); border-radius: 3px; }
      
      .cwb-neon-plot { padding-top: 4px; }
      .cwb-neon-plot-area { position: relative; height: 142px; margin: 6px 2px 0; }
      .cwb-neon-grid { position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(to top, rgba(0, 229, 255, .16) 1px, transparent 1px); background-size: 100% 25%; border-bottom: 1px solid rgba(0, 229, 255, .22); }
      .cwb-neon-goal { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed rgba(200, 255, 77, .55); pointer-events: none; z-index: 2; }
      .cwb-neon-goal span { position: absolute; right: 0; top: -16px; padding: 1px 5px; font-size: 9px; line-height: 1.4; color: #c8ff4d; background: rgba(7, 8, 18, .88); border: 1px solid rgba(200, 255, 77, .3); border-radius: 2px; white-space: nowrap; }
      .cwb-neon-bars { position: absolute; inset: 0; z-index: 1; display: flex; align-items: flex-end; gap: 6px; padding: 0 4px; }
      .cwb-neon-col { position: relative; flex: 1 1 0; min-width: 0; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
      .cwb-neon-col-bar { position: relative; width: min(26px, 62%); height: var(--h, 0%); min-height: 3px; border-radius: 3px 3px 0 0; background: linear-gradient(180deg, #00e5ff 0%, #7c5cff 48%, #ff2bd6 100%); box-shadow: 0 0 10px rgba(0, 229, 255, .45), 0 0 18px rgba(255, 43, 214, .28); transition: height .45s cubic-bezier(.2, .8, .2, 1); }
      .cwb-neon-col-bar::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 2px; border-radius: 2px; background: #dffcff; box-shadow: 0 0 6px #00e5ff; }
      .cwb-neon-col-val { position: absolute; left: 50%; bottom: calc(100% + 4px); transform: translateX(-50%); font-size: 10px; font-weight: 700; color: #bdf4ff; text-shadow: 0 0 8px rgba(0, 229, 255, .6); font-variant-numeric: tabular-nums; white-space: nowrap; }
      .cwb-neon-col.is-zero .cwb-neon-col-bar { min-height: 2px; background: rgba(0, 229, 255, .24); box-shadow: none; }
      .cwb-neon-col.is-zero .cwb-neon-col-bar::before { background: rgba(0, 229, 255, .4); box-shadow: none; }
      .cwb-neon-col.is-zero .cwb-neon-col-val { color: #5e738b; font-weight: 600; text-shadow: none; }
      .cwb-neon-axis { display: flex; gap: 6px; padding: 6px 4px 0; }
      .cwb-neon-axis span { flex: 1 1 0; min-width: 0; text-align: center; font-size: 9.5px; color: #8499b2; white-space: nowrap; }
      .cwb-neon-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(0, 229, 255, .1); font-size: 9.5px; color: #8499b2; }
      .cwb-neon-swatch { display: inline-block; width: 9px; height: 9px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
      .cwb-neon-swatch.is-actual { background: linear-gradient(135deg, #00e5ff, #ff2bd6); box-shadow: 0 0 6px rgba(0, 229, 255, .5); }
      .cwb-neon-swatch.is-target { background: repeating-linear-gradient(135deg, rgba(0, 229, 255, .65) 0 2px, rgba(0, 229, 255, .2) 2px 4px); }
      .cwb-neon-swatch.is-goal { width: 12px; height: 0; border-top: 1px dashed #c8ff4d; border-radius: 0; vertical-align: 3px; }
      .cwb-neon-note { margin-top: 10px; padding: 6px 8px; border: 1px dashed rgba(255, 190, 107, .35); border-radius: 3px; background: rgba(255, 190, 107, .07); color: #ffcf94; font-size: 10px; line-height: 1.5; }
      .cwb-neon-empty { padding: 18px 10px; border: 1px dashed rgba(0, 229, 255, .2); color: #7f95ae; font-size: 11px; text-align: center; }
      
      .cwb-neon-hrows { display: flex; flex-direction: column; gap: 11px; }
      .cwb-neon-group { display: flex; flex-direction: column; gap: 9px; }
      .cwb-neon-group + .cwb-neon-group { margin-top: 2px; padding-top: 11px; border-top: 1px solid rgba(0, 229, 255, .1); }
      .cwb-neon-group-title { margin-bottom: 1px; font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: #6f86a0; }
      .cwb-neon-hrow { display: flex; flex-direction: column; gap: 4px; }
      .cwb-neon-hrow-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; }
      .cwb-neon-hrow-head b { font-size: 11.5px; font-weight: 600; color: #e8f4ff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-neon-hrow-meta { flex: none; font-size: 9.5px; color: #8fa3ba; white-space: nowrap; }
      .cwb-neon-track { position: relative; height: 8px; overflow: hidden; border-radius: 2px; border: 1px solid rgba(0, 229, 255, .1); background: rgba(255, 255, 255, .05); }
      .cwb-neon-track-target { position: absolute; left: 0; top: 0; bottom: 0; background: repeating-linear-gradient(135deg, rgba(0, 229, 255, .42) 0 3px, rgba(0, 229, 255, .12) 3px 6px); border-right: 1px solid rgba(0, 229, 255, .55); }
      .cwb-neon-track-target.is-full { border-right: none; opacity: .55; }
      .cwb-neon-track-actual { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 1px; background: linear-gradient(90deg, #00e5ff, #8b5cf6 55%, #ff2bd6); box-shadow: 0 0 10px rgba(255, 43, 214, .55); }
      .cwb-neon-hrow.is-paused .cwb-neon-hrow-head b { color: #93a2b5; }
      .cwb-neon-hrow.is-paused .cwb-neon-track-target { opacity: .45; }
      .cwb-neon-hrow.is-paused .cwb-neon-hrow-meta { color: #c79a66; }
      .cwb-neon-sprint .cwb-neon-track-actual { background: linear-gradient(90deg, #c8ff4d, #00e5ff); box-shadow: 0 0 10px rgba(200, 255, 77, .45); }
      
      .cwb-viz-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(0, 229, 255, .12); font-size: 9.5px; color: #71869e; line-height: 1.5; }
      
      @container (max-width: 820px) {
        .cwb-viz { padding: 14px; }
        .cwb-neon-rings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .cwb-viz-grid { grid-template-columns: 1fr; }
      }
      @container (max-width: 460px) {
        .cwb-viz { padding: 12px; }
        .cwb-neon-rings { grid-template-columns: 1fr; }
        .cwb-viz-head { flex-direction: column; }
        .cwb-viz-badge { align-items: flex-start; }
        .cwb-viz-title { font-size: 21px; }
        .cwb-neon-big b { font-size: 20px; }
        .cwb-neon-axis span { font-size: 8.5px; }
        .cwb-viz-foot { flex-direction: column; align-items: flex-start; }
      }
      @media (max-width: 820px) {
        .cwb-viz { padding: 14px; }
        .cwb-neon-rings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .cwb-viz-grid { grid-template-columns: 1fr; }
      }
      @media (max-width: 460px) {
        .cwb-viz { padding: 12px; }
        .cwb-neon-rings { grid-template-columns: 1fr; }
        .cwb-viz-head { flex-direction: column; }
        .cwb-viz-badge { align-items: flex-start; }
        .cwb-viz-title { font-size: 21px; }
        .cwb-neon-big b { font-size: 20px; }
        .cwb-neon-axis span { font-size: 8.5px; }
        .cwb-viz-foot { flex-direction: column; align-items: flex-start; }
      }
      
      /* v0.29 图表卡等高时让柱状图区填满可用高度 */
      .cwb-neon-card { display: flex; flex-direction: column; }
      .cwb-neon-bars-card .cwb-neon-plot { flex: 1 1 auto; display: flex; flex-direction: column; }
      .cwb-neon-bars-card .cwb-neon-plot-area { flex: 1 1 auto; height: auto; min-height: 142px; }
      .cwb-neon-bars-card .cwb-neon-legend,
      .cwb-neon-bars-card .cwb-neon-note { margin-top: auto; }
      
      /* ============================================================
         赛博数据舱 2.0（v0.30.0）· 7天/4周切换 + 科目目标配比环形图
         ============================================================ */
      .cwb-neon-bars-head-right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: none; }
      .cwb-neon-range { display: inline-flex; align-items: center; gap: 2px; padding: 2px; border: 1px solid rgba(0, 229, 255, .24); border-radius: 4px; background: rgba(2, 5, 14, .55); }
      .cwb-neon-range button { appearance: none; border: 0; background: transparent; color: #7f95ae; font: inherit; font-size: 9px; line-height: 1.4; padding: 2px 7px; border-radius: 2px; cursor: pointer; white-space: nowrap; transition: color .15s ease, background .15s ease; }
      .cwb-neon-range button:hover { color: #dff7ff; }
      .cwb-neon-range button.is-on { color: #f2ffff; background: linear-gradient(90deg, rgba(0, 229, 255, .26), rgba(255, 43, 214, .26)); box-shadow: inset 0 0 8px rgba(0, 229, 255, .22), 0 0 8px rgba(255, 43, 214, .18); text-shadow: 0 0 8px rgba(0, 229, 255, .55); }
      .cwb-neon-range button:focus-visible { outline: 1px solid #00e5ff; outline-offset: 1px; }
      
      .cwb-viz-grid { grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr) minmax(0, .84fr); }
      .cwb-neon-donut-card { min-width: 0; }
      .cwb-neon-donut-body { display: flex; flex-direction: column; align-items: stretch; min-width: 0; }
      .cwb-neon-donut-wrap { position: relative; width: 132px; height: 132px; margin: 2px auto 10px; flex: none; }
      .cwb-neon-donut-wrap::before { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 1px dashed rgba(0, 229, 255, .25); pointer-events: none; }
      .cwb-neon-donut-wrap::after { content: ""; position: absolute; inset: -2px; border-radius: 50%; box-shadow: 0 0 18px rgba(0, 229, 255, .16); pointer-events: none; }
      .cwb-neon-donut {
        position: absolute; inset: 0; border-radius: 50%;
        -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 17px), #000 calc(100% - 16px));
        mask: radial-gradient(farthest-side, transparent calc(100% - 17px), #000 calc(100% - 16px));
        filter: drop-shadow(0 0 8px rgba(0, 229, 255, .35));
      }
      .cwb-neon-donut-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; pointer-events: none; }
      .cwb-neon-donut-center b { font-size: 24px; font-weight: 800; line-height: 1; color: #fff; letter-spacing: -.02em; text-shadow: 0 0 14px rgba(0, 229, 255, .6); font-variant-numeric: tabular-nums; }
      .cwb-neon-donut-center small { font-size: 8.5px; letter-spacing: .14em; color: #7f95ae; }
      .cwb-neon-donut-legend { display: grid; grid-template-columns: 1fr; gap: 5px; min-width: 0; }
      .cwb-neon-donut-item { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 10px; line-height: 1.45; color: #d5e8fb; }
      .cwb-neon-donut-item i { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--seg, #00e5ff); box-shadow: 0 0 6px var(--seg, #00e5ff); }
      .cwb-neon-donut-item b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-neon-donut-item span { margin-left: auto; flex: none; color: #8fa3ba; font-size: 9px; white-space: nowrap; }
      .cwb-neon-donut-item.is-paused { opacity: .62; }
      .cwb-neon-donut-item.is-paused span::after { content: " · 停"; color: #c79a66; }
      .cwb-neon-donut-foot { margin-top: auto; padding-top: 9px; border-top: 1px solid rgba(0, 229, 255, .1); font-size: 9px; line-height: 1.5; color: #71869e; }
      .cwb-neon-donut-card .cwb-neon-note { margin-top: 8px; }
      
      .cwb-neon-col-bar { transition: height .45s cubic-bezier(.2, .8, .2, 1), filter .15s ease; }
      .cwb-neon-col:hover .cwb-neon-col-bar { filter: brightness(1.16) saturate(1.08); }
      
      @container (max-width: 1040px) {
        .cwb-viz-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .cwb-neon-donut-card { grid-column: 1 / -1; }
        .cwb-neon-donut-body { flex-direction: row; align-items: center; gap: 18px; }
        .cwb-neon-donut-wrap { margin: 0; }
        .cwb-neon-donut-legend { flex: 1 1 auto; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
        .cwb-neon-donut-foot { margin-top: 10px; }
      }
      @media (max-width: 1040px) {
        .cwb-viz-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .cwb-neon-donut-card { grid-column: 1 / -1; }
        .cwb-neon-donut-body { flex-direction: row; align-items: center; gap: 18px; }
        .cwb-neon-donut-wrap { margin: 0; }
        .cwb-neon-donut-legend { flex: 1 1 auto; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
        .cwb-neon-donut-foot { margin-top: 10px; }
      }
      @container (max-width: 820px) {
        .cwb-viz-grid { grid-template-columns: 1fr; }
        .cwb-neon-donut-card { grid-column: auto; }
        .cwb-neon-donut-body { flex-direction: column; align-items: stretch; gap: 0; }
        .cwb-neon-donut-wrap { margin: 2px auto 10px; }
        .cwb-neon-donut-legend { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; }
      }
      @media (max-width: 820px) {
        .cwb-viz-grid { grid-template-columns: 1fr; }
        .cwb-neon-donut-card { grid-column: auto; }
        .cwb-neon-donut-body { flex-direction: column; align-items: stretch; gap: 0; }
        .cwb-neon-donut-wrap { margin: 2px auto 10px; }
        .cwb-neon-donut-legend { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-viz-dot { animation: none; }
        .cwb-neon-col-bar, .cwb-neon-ring-dial, .cwb-neon-range button { transition: none; }
      }
      
      /* ============================================================
         全板块联动优化（v0.31.0）
         本周节奏条 / 笔记排序与加载更多 / 资源随机与记忆 / 网课筛选 / Vibe 状态筛选
         ============================================================ */
      /* 学习看板 · 笔记排序与分页 */
      .cwb-note-tools .cwb-note-sort { flex: 0 0 auto; min-width: 108px; }
      .cwb-note-more {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 12px 2px 2px;
      }
      .cwb-note-more .cwb-btn { flex: none; }
      
      /* 每日学习 · 本周节奏条 */
      .cwb-cal-stack { display: flex; flex-direction: column; gap: 10px; }
      .cwb-week-strip {
        border: 1px solid var(--cw-line); border-radius: 14px;
        background: #FDFCFA; padding: 11px 13px 9px;
      }
      .cwb-week-head {
        display: flex; align-items: baseline; justify-content: space-between;
        flex-wrap: wrap; gap: 4px 12px; margin-bottom: 8px;
      }
      .cwb-week-title { display: flex; align-items: baseline; gap: 8px; }
      .cwb-week-title b { font-family: var(--cw-serif); font-size: 14px; color: var(--cw-ink); }
      .cwb-week-title span { font-size: 10.5px; color: var(--cw-faint); font-variant-numeric: tabular-nums; }
      .cwb-week-stats { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 10px; font-size: 10.5px; color: var(--cw-muted); }
      .cwb-week-stats span { white-space: nowrap; }
      .cwb-week-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
      .cwb-week-day {
        display: flex; flex-direction: column; align-items: center; gap: 4px;
        border: 1px solid transparent; border-radius: 10px; padding: 5px 2px 4px;
        background: transparent; color: var(--cw-muted); cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .cwb-week-day:hover { background: #F6F1E9; border-color: var(--cw-line); }
      .cwb-week-day.is-on { background: var(--cw-clay-soft); border-color: var(--cw-clay-line); }
      .cwb-week-day:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-week-wd { font-size: 10px; line-height: 1.2; color: var(--cw-faint); }
      .cwb-week-day.is-today .cwb-week-wd { color: var(--cw-clay-deep); font-weight: 700; }
      .cwb-week-day.is-on .cwb-week-wd { color: var(--cw-clay-deep); }
      .cwb-week-bar {
        display: flex; align-items: flex-end; justify-content: center;
        width: 100%; height: 34px; border-radius: 5px; background: #F3EFE8; overflow: hidden;
      }
      .cwb-week-bar i {
        display: block; width: 56%; max-width: 18px; min-height: 0; border-radius: 4px 4px 0 0;
        background: linear-gradient(180deg, var(--cw-clay) 0%, #DDA58B 100%);
        transition: height 0.2s ease;
      }
      .cwb-week-day.is-rest .cwb-week-bar { background: repeating-linear-gradient(135deg, #F3EFE8 0 4px, #EAE3D8 4px 8px); }
      .cwb-week-day.is-on .cwb-week-bar i { background: linear-gradient(180deg, #B65536 0%, #C96442 100%); }
      .cwb-week-min { font-size: 10.5px; line-height: 1.2; color: var(--cw-ink-2); font-variant-numeric: tabular-nums; }
      .cwb-week-dot { display: block; width: 4px; height: 4px; border-radius: 50%; background: transparent; }
      .cwb-week-dot.has { background: var(--cw-clay); }
      .cwb-week-legend {
        display: flex; justify-content: space-between; flex-wrap: wrap; gap: 2px 10px;
        margin-top: 7px; font-size: 10px; color: var(--cw-faint);
      }
      
      /* 学习资源 · 随机一张 */
      .cwb-rl-random {
        flex: none; border: 1px solid var(--cw-clay-line); border-radius: 999px;
        background: var(--cw-clay-soft); color: var(--cw-clay-deep);
        padding: 3px 10px; font-size: 10.5px; font-weight: 600; cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .cwb-rl-random:hover { background: #F5E3D9; border-color: #D7A58F; }
      .cwb-rl-random:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      
      /* Vibe 学习 · 状态筛选 */
      .cwb-vibe-statuschips { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 0 0 4px; }
      .cwb-vibe-statuschip {
        display: inline-flex; align-items: center; gap: 5px;
        border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface);
        color: var(--cw-muted); padding: 4px 10px; font-size: 11px; line-height: 1.3; cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
      }
      .cwb-vibe-statuschip em { font-style: normal; font-size: 10px; color: var(--cw-faint); font-variant-numeric: tabular-nums; }
      .cwb-vibe-statuschip:hover { border-color: var(--cw-line-strong); color: var(--cw-ink); }
      .cwb-vibe-statuschip.is-on { border-color: var(--cw-ink); background: var(--cw-ink); color: #FFFFFF; font-weight: 600; }
      .cwb-vibe-statuschip.is-on em { color: rgba(255,255,255,0.72); }
      .cwb-vibe-statuschip:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-vibe-empty .cwb-vibe-mini { margin-left: 8px; }
      
      @media (max-width: 600px) {
        .cwb-week-strip { padding: 9px 9px 7px; }
        .cwb-week-days { gap: 3px; }
        .cwb-week-bar { height: 28px; }
        .cwb-week-stats { font-size: 10px; gap: 2px 7px; }
        .cwb-week-legend { font-size: 9.5px; }
        .cwb-note-more { flex-wrap: wrap; }
        .cwb-rl-result .cwb-rl-random { margin-left: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-week-day, .cwb-week-bar i, .cwb-rl-random, .cwb-vibe-statuschip { transition: none; }
      }
      
      /* 全板块联动优化（v0.32.0） */
      .cwb-kpi-link { cursor: pointer; transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease; }
      .cwb-kpi-link:hover { border-color: var(--cw-clay-line); box-shadow: var(--cw-shadow); transform: translateY(-1px); }
      .cwb-kpi-link:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 2px; }
      .cwb-kpi-arrow { margin-left: 5px; color: var(--cw-clay); font-size: 10.5px; opacity: 0.75; }
      .cwb-kpi-link:hover .cwb-kpi-arrow { opacity: 1; }
      
      .cwb-cal-copy { flex: none; }
      
      .cwb-rl-listcopy { flex: none; border: 1px solid var(--cw-line-strong); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); padding: 3px 10px; font-size: 10.5px; font-weight: 600; cursor: pointer; transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease; }
      .cwb-rl-listcopy:hover { border-color: var(--cw-ink); color: var(--cw-ink); }
      .cwb-rl-listcopy.is-done { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-rl-listcopy:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-rl-detail-bar { flex-wrap: wrap; row-gap: 5px; }
      .cwb-rl-detail-hint { flex: 1 1 100%; order: 3; text-align: center; font-size: 10.5px; color: var(--cw-faint); opacity: 1; letter-spacing: 0.01em; }
      .cwb-rl-detail.is-focus .cwb-rl-detail-hint { color: var(--cw-muted); }
      
      .cwb-video-tool { flex: none; border: 1px solid var(--cw-clay-line); border-radius: 8px; background: var(--cw-clay-soft); color: var(--cw-clay-deep); padding: 5px 10px; font-size: 11px; font-weight: 600; cursor: pointer; font-variant-numeric: tabular-nums; }
      .cwb-video-tool:hover { background: #F5E3D9; border-color: #D7A58F; }
      .cwb-video-tool:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-video-stamps { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin: 0 0 8px; padding: 0 1px; }
      .cwb-video-stamps > span { font-size: 10.5px; color: var(--cw-faint); margin-right: 2px; }
      .cwb-video-stamp { border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface); color: var(--cw-clay-deep); padding: 2px 8px; font-size: 10.5px; font-weight: 600; cursor: pointer; font-variant-numeric: tabular-nums; }
      .cwb-video-stamp:hover { border-color: var(--cw-clay); background: var(--cw-clay-soft); }
      .cwb-video-stamp:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      
      .cwb-vibe-stage-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; }
      .cwb-vibe-copybtn { margin-left: auto; }
      
      @media (max-width: 600px) {
        .cwb-rl-detail-hint { font-size: 10px; }
        .cwb-rl-listcopy { padding: 3px 8px; }
        .cwb-vibe-copybtn { margin-left: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-kpi-link, .cwb-rl-listcopy, .cwb-video-tool, .cwb-video-stamp { transition: none; }
      }
      
      /* 学习效率增强（v0.33.0） */
      .cwb-sc-trigger { flex: none; }
      
      .cwb-sc-mask { position: fixed; inset: 0; z-index: 9998; display: flex; align-items: flex-start; justify-content: center; padding: 7vh 16px 24px; background: rgba(31,30,29,0.42); backdrop-filter: blur(3px); box-sizing: border-box; }
      .cwb-sc { width: min(780px, 100%); max-height: 84vh; overflow: auto; box-sizing: border-box; padding: 18px 20px 12px; border: 1px solid var(--cw-line); border-radius: 18px; background: var(--cw-surface); color: var(--cw-ink); box-shadow: 0 26px 80px rgba(31,30,29,0.30); animation: cwb-pop-in 0.16s ease-out; }
      .cwb-sc-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
      .cwb-sc-head b { display: block; font-family: var(--cw-serif); font-size: 18px; font-weight: 650; letter-spacing: -0.01em; }
      .cwb-sc-head span { display: block; margin-top: 3px; font-size: 11.5px; color: var(--cw-muted); }
      .cwb-sc-close { flex: none; width: 30px; height: 30px; border: 1px solid var(--cw-line-strong); border-radius: 9px; background: var(--cw-surface); color: var(--cw-muted); font-size: 16px; line-height: 1; cursor: pointer; }
      .cwb-sc-close:hover { background: #F3EFE8; color: var(--cw-ink); }
      .cwb-sc-close:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 2px; }
      .cwb-sc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; }
      .cwb-sc-group { border: 1px solid var(--cw-line); border-radius: 12px; background: #FAF8F4; padding: 9px 12px 6px; }
      .cwb-sc-group h4 { margin: 0 0 5px; font-family: var(--cw-serif); font-size: 13px; font-weight: 650; color: var(--cw-ink); }
      .cwb-sc-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 4px 0; border-bottom: 1px dashed var(--cw-line); font-size: 11.5px; color: var(--cw-muted); }
      .cwb-sc-row:last-child { border-bottom: 0; }
      .cwb-sc-row kbd { flex: none; border: 1px solid var(--cw-line-strong); border-radius: 6px; background: var(--cw-surface); color: var(--cw-ink); padding: 1px 6px; font: 600 10.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; }
      .cwb-sc-foot { margin-top: 11px; text-align: center; font-size: 10.5px; color: var(--cw-faint); }
      
      .cwb-week-copy { flex: none; border: 1px solid var(--cw-line-strong); border-radius: 999px; background: var(--cw-surface); color: var(--cw-muted); padding: 2px 9px; font-size: 10.5px; font-weight: 600; line-height: 1.5; cursor: pointer; transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease; }
      .cwb-week-copy:hover { border-color: var(--cw-ink); color: var(--cw-ink); }
      .cwb-week-copy.is-done { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-week-copy:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      
      .cwb-video-modal-nav { display: flex; align-items: center; gap: 4px; margin-left: auto; flex: none; }
      .cwb-video-navbtn { white-space: nowrap; }
      .cwb-video-navbtn:disabled { opacity: 0.42; cursor: default; }
      
      .cwb-vibe-statuschips .cwb-vibe-random { margin-left: auto; border-style: dashed; }
      .cwb-vibe-statuschips .cwb-vibe-random:hover { border-color: var(--cw-clay); color: var(--cw-clay-deep); }
      
      @media (max-width: 640px) {
        .cwb-sc-mask { padding: 4vh 10px 16px; }
        .cwb-sc { padding: 14px 12px 10px; border-radius: 14px; }
        .cwb-sc-grid { grid-template-columns: 1fr; gap: 8px; }
        .cwb-video-modal-nav { margin-left: 0; }
        .cwb-vibe-statuschips .cwb-vibe-random { margin-left: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-sc { animation: none; }
        .cwb-week-copy { transition: none; }
      }
      
      /* 网课学习体验升级（v0.34.0） */
      .cwb-video-badge {
        display: inline-flex; align-items: center; padding: 1px 6px; border: 1px solid var(--cw-line);
        border-radius: 999px; background: var(--cw-surface-soft); color: var(--cw-muted);
        font-size: 9.5px; line-height: 1.5; white-space: nowrap;
      }
      .cwb-video-badge.is-note {
        border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); font-weight: 600;
      }
      .cwb-video-note-preview {
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        margin-top: 4px; font-size: 10.5px; line-height: 1.55; color: var(--cw-muted);
      }
      .cwb-video-note-preview b { margin-right: 4px; font-weight: 600; color: var(--cw-clay-deep); }
      
      .cwb-video-star {
        display: inline-flex; align-items: center; justify-content: center;
        width: 24px; height: 24px; padding: 0; border: 1px solid var(--cw-line); border-radius: 8px;
        background: var(--cw-surface); color: var(--cw-faint); font-size: 13px; line-height: 1;
        cursor: pointer; transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease;
      }
      .cwb-video-star:hover { border-color: #D7A58F; background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-video-star.is-on { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay); }
      .cwb-video-star:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      
      .cwb-video-favbtn { white-space: nowrap; }
      .cwb-video-favbtn.is-on { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-video-favbtn.is-on:hover { border-color: var(--cw-clay); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-video-navbtn:disabled:hover { border-color: var(--cw-line); background: var(--cw-surface); color: var(--cw-muted); }
      .cwb-video-copynote { white-space: nowrap; }
      .cwb-video-notes-head { justify-content: flex-start; flex-wrap: wrap; }
      .cwb-video-notes-head > span { margin-right: auto; }
      
      @media (max-width: 640px) {
        .cwb-video-modal-nav { flex-wrap: wrap; justify-content: flex-end; }
        .cwb-video-note-preview { font-size: 10px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-video-star { transition: none; }
      }
      
      /* 网课选集与筛选完善（v0.35.0） */
      .cwb-video-listbtn { white-space: nowrap; }
      .cwb-video-listbtn.is-on { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-video-listbtn.is-on:hover { border-color: var(--cw-clay); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      
      .cwb-vplayer-queue {
        border-bottom: 1px solid #ECE7DE; background: #FAF8F4;
        padding: 10px 14px 12px; max-height: 268px; display: flex; flex-direction: column; min-height: 0;
      }
      .cwb-vplayer-queue-head { display: flex; align-items: center; gap: 8px; flex: none; margin-bottom: 7px; }
      .cwb-vplayer-queue-head b { font-family: var(--cw-serif); font-size: 13px; color: var(--cw-ink); }
      .cwb-vplayer-queue-head span { margin-right: auto; font-size: 10.5px; color: var(--cw-muted); }
      .cwb-vplayer-queue-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; overflow: auto; min-height: 0; padding-right: 2px; }
      .cwb-vplayer-queue-item {
        display: flex; align-items: center; gap: 7px; width: 100%; min-width: 0; text-align: left;
        border: 1px solid var(--cw-line); border-radius: 10px; background: var(--cw-surface);
        padding: 7px 9px; color: var(--cw-ink); font: inherit; cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .cwb-vplayer-queue-item:hover { border-color: #D7A58F; background: #FDFAF6; }
      .cwb-vplayer-queue-item.is-on { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); }
      .cwb-vplayer-queue-item:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-vplayer-queue-idx { flex: none; width: 22px; font-size: 10px; color: var(--cw-faint); font-variant-numeric: tabular-nums; }
      .cwb-vplayer-queue-main { min-width: 0; flex: 1; }
      .cwb-vplayer-queue-main b { display: block; font-size: 11.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-vplayer-queue-main em { display: block; margin-top: 1px; font-style: normal; font-size: 9.5px; color: var(--cw-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-vplayer-queue-now { flex: none; font-style: normal; font-size: 9px; font-weight: 700; color: var(--cw-clay-deep); }
      
      .cwb-video-empty-why { display: block; margin-bottom: 5px; font-size: 10.5px; color: var(--cw-muted); overflow-wrap: anywhere; }
      .cwb-video-empty-msg { display: block; color: var(--cw-ink-2); }
      .cwb-video-empty-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
      
      @media (max-width: 640px) {
        .cwb-vplayer-queue { padding: 9px 10px 10px; max-height: 240px; }
        .cwb-vplayer-queue-list { grid-template-columns: 1fr; }
        .cwb-vplayer-queue-head b { font-size: 12.5px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-vplayer-queue-item { transition: none; }
      }
      
      /* 跨面板检索与导航打磨（v0.36.0） */
      .cwb-vplayer-queue-tools { display: flex; align-items: center; gap: 6px; flex: none; margin-bottom: 7px; }
      .cwb-vplayer-queue-search {
        flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; height: 28px;
        padding: 0 8px; border: 1px solid var(--cw-line-strong); border-radius: 8px;
        background: var(--cw-surface); color: var(--cw-muted);
      }
      .cwb-vplayer-queue-search:focus-within { border-color: var(--cw-clay); box-shadow: 0 0 0 2px rgba(201,100,66,0.12); }
      .cwb-vplayer-queue-search > span { flex: none; font-size: 12px; opacity: 0.65; }
      .cwb-vplayer-queue-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--cw-ink); font: inherit; font-size: 11px; }
      .cwb-vplayer-queue-search input::placeholder { color: var(--cw-faint); opacity: 1; }
      .cwb-vplayer-queue-clear {
        flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%;
        background: var(--cw-surface-soft); color: var(--cw-muted); font-size: 12px; line-height: 1; cursor: pointer;
      }
      .cwb-vplayer-queue-clear:hover { background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-vplayer-queue-favchip {
        flex: none; height: 28px; padding: 0 10px; border: 1px solid var(--cw-line); border-radius: 999px;
        background: var(--cw-surface); color: var(--cw-muted); font: 600 10.5px/1 "Microsoft YaHei", sans-serif;
        cursor: pointer; white-space: nowrap; transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
      }
      .cwb-vplayer-queue-favchip:hover { border-color: #D7A58F; color: var(--cw-clay-deep); }
      .cwb-vplayer-queue-favchip.is-on { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-vplayer-queue-favchip:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-vplayer-queue-empty {
        padding: 14px 10px; border: 1px dashed var(--cw-line); border-radius: 10px;
        background: var(--cw-surface); color: var(--cw-muted); font-size: 11px; line-height: 1.7; text-align: center;
      }
      
      @media (max-width: 640px) {
        .cwb-vplayer-queue-tools { flex-wrap: wrap; }
        .cwb-vplayer-queue-search { flex: 1 1 100%; }
      }
      @media (prefers-reduced-motion: reduce) {
        .cwb-vplayer-queue-favchip { transition: none; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         风格分离 · Claude / ChatGPT 可切换 + 日历日期直达（v0.37.0）
         默认 Claude：暖纸、陶土、衬线标题；
         ChatGPT：纯白极简、黑白灰、无衬线、细边框与轻阴影。
         ══════════════════════════════════════════════════════════════ */
      .cwb-headprefs { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .cwb-style-switch {
        display: inline-flex; align-items: center; gap: 2px; padding: 2px;
        border: 1px solid var(--cw-line); border-radius: 999px; background: #EFEAE2;
      }
      .cwb-style-switch button {
        border: 0; border-radius: 999px; padding: 4px 10px; background: transparent;
        color: var(--cw-muted); font: 500 11px/1.4 var(--cw-font); cursor: pointer; white-space: nowrap;
        transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
      }
      .cwb-style-switch button:hover { color: var(--cw-ink); }
      .cwb-style-switch button.is-on { background: var(--cw-surface); color: var(--cw-ink); font-weight: 650; box-shadow: var(--cw-shadow-sm); }
      .cwb-style-switch button:focus-visible { outline: 2px solid rgba(201,100,66,0.6); outline-offset: 1px; }
      
      /* 日历：日期输入 + 跳转按钮 */
      .cwb-cal-jump { display: inline-flex; align-items: center; gap: 3px; margin-right: 3px; }
      .cwb-cal-head-actions .cwb-cal-jump-input {
        width: 122px; height: 24px; padding: 0 6px; border: 1px solid var(--cw-line);
        border-radius: 8px; background: var(--cw-surface); color: var(--cw-ink-2);
        font: inherit; font-size: 11px; line-height: 22px; box-shadow: var(--cw-shadow-sm);
      }
      .cwb-cal-head-actions .cwb-cal-jump-input:focus { outline: 0; border-color: var(--cw-clay); box-shadow: 0 0 0 2px rgba(201,100,66,0.14); }
      .cwb-cal-head-actions .cwb-cal-jump-go { min-width: 36px; font-size: 10.5px; font-weight: 600; }
      .cwb-cal-head-actions .cwb-cal-jump-go:disabled { opacity: 0.45; cursor: default; }
      @media (max-width: 560px) {
        .cwb-cal-head-actions { flex-wrap: wrap; justify-content: flex-end; row-gap: 5px; }
        .cwb-cal-jump { width: 100%; justify-content: flex-end; margin-right: 0; }
        .cwb-cal-head-actions .cwb-cal-jump-input { width: 148px; height: 28px; }
        .cwb-cal-head-actions .cwb-cal-jump-go { height: 28px; }
      }
      @media (prefers-reduced-motion: reduce) { .cwb-style-switch button { transition: none; } }
      
      /* ── ChatGPT 风格：纯白极简、黑白灰、无衬线、轻量化 ── */
      .cwb-board[data-cw-style="chatgpt"], .cwb-vibe-page[data-cw-style="chatgpt"] {
        --cw-paper: #FFFFFF;
        --cw-paper-deep: #F4F4F5;
        --cw-surface: #FFFFFF;
        --cw-surface-soft: #F7F7F8;
        --cw-ink: #0D0D0D;
        --cw-ink-2: #353535;
        --cw-muted: #6B6B6B;
        --cw-faint: #9B9B9B;
        --cw-line: #E5E5E5;
        --cw-line-strong: #D4D4D4;
        --cw-clay: #0D0D0D;
        --cw-clay-deep: #000000;
        --cw-clay-soft: #F1F1F1;
        --cw-clay-line: #D9D9D9;
        --cw-sage: #10A37F;
        --cw-sage-soft: #E9F7F2;
        --cw-amber: #B45309;
        --cw-amber-soft: #FFF6E8;
        --cw-red: #D92D20;
        --cw-red-soft: #FEF0EE;
        --cw-ink-soft: #F2F2F2;
        --cw-shadow-sm: 0 1px 1px rgba(0,0,0,0.03);
        --cw-shadow-md: 0 1px 2px rgba(0,0,0,0.03), 0 4px 12px rgba(0,0,0,0.04);
        --cw-font: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
        --cw-serif: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
        background: #FFFFFF; color: #0D0D0D; scrollbar-color: #C9C9C9 transparent;
      }
      .cwb-board[data-cw-style="chatgpt"] ::selection, .cwb-vibe-page[data-cw-style="chatgpt"] ::selection { background: rgba(13,13,13,0.12); color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] ::-webkit-scrollbar-thumb, .cwb-vibe-page[data-cw-style="chatgpt"] ::-webkit-scrollbar-thumb { background: #C9C9C9; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-inner { max-width: 1060px; padding: 24px 28px 52px; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-inner { max-width: 1030px; padding: 24px 28px 56px; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-head { border-bottom-color: #ECECEC; padding-bottom: 15px; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-title { font-family: var(--cw-font); font-size: 26px; font-weight: 650; letter-spacing: -0.03em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-sub { color: #6B6B6B; font-size: 13px; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn {
        border-color: #D4D4D4; border-radius: 10px; background: #FFFFFF; color: #0D0D0D; box-shadow: none;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn:hover { background: #F4F4F4; border-color: #BDBDBD; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn.primary,
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn-immersive { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn.primary:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn-immersive:hover { border-color: #2F2F2F; background: #2F2F2F; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mini { border-color: #D4D4D4; background: #FFFFFF; color: #353535; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mini:hover { background: #F4F4F4; border-color: #BDBDBD; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mini.primary { border-color: #D4D4D4; background: #F1F1F1; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mini.primary:hover { background: #E8E8E8; border-color: #BDBDBD; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-mini { border-color: #D4D4D4; background: #FFFFFF; color: #353535; box-shadow: none; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-mini:hover { background: #F4F4F4; border-color: #BDBDBD; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chip,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-chip { border-color: #E5E5E5; background: #FFFFFF; color: #6B6B6B; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chip:hover,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-chip:hover { background: #F4F4F4; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chip.active,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-chip.active { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag { border-color: #E5E5E5; background: #F4F4F4; color: #525252; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.blue,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.blue { border-color: #D6E4FF; background: #EEF4FF; color: #1D4ED8; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.green,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.green { border-color: #BFE8DB; background: #E9F7F2; color: #0B7A5D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.amber,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.amber { border-color: #F3D9B8; background: #FFF6E8; color: #9A4A0B; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.red,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.red { border-color: #F5C7C2; background: #FEF0EE; color: #B42318; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.purple,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tag.violet,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.purple,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-tag.violet { border-color: #E2D9F3; background: #F4F0FB; color: #5B3E96; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn:focus-visible,
      .cwb-board[data-cw-style="chatgpt"] .cwb-mini:focus-visible,
      .cwb-board[data-cw-style="chatgpt"] .cwb-chip:focus-visible,
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-chip:focus-visible,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-mini:focus-visible { outline-color: rgba(13,13,13,0.45); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-style-switch,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-style-switch { border-color: #E5E5E5; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-style-switch button.is-on,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-style-switch button.is-on { background: #FFFFFF; color: #0D0D0D; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-style-switch button:focus-visible,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-style-switch button:focus-visible { outline-color: rgba(13,13,13,0.5); }
      
      /* 卡片 / 空态 / 弹窗：更轻的边框与阴影 */
      .cwb-board[data-cw-style="chatgpt"] .cwb-card,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-card { border-color: #E5E5E5; border-radius: 14px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(0,0,0,0.025); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-card-title { font-weight: 650; letter-spacing: -0.015em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-row,
      .cwb-board[data-cw-style="chatgpt"] .cwb-subject,
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan,
      .cwb-board[data-cw-style="chatgpt"] .cwb-note,
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-button,
      .cwb-board[data-cw-style="chatgpt"] .cwb-resource-doc-row,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-doc-row,
      .cwb-board[data-cw-style="chatgpt"] .cwb-explain-list { border-color: #EFEFEF; border-bottom-color: #EFEFEF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-empty,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-empty { border-color: #D4D4D4; border-radius: 12px; background: #FAFAFA; color: #6B6B6B; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-dialog-mask,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-modal,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-modal,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-modal { background: rgba(0,0,0,0.42); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-dialog,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-modal-card,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-modal-card { border-color: #E5E5E5; border-radius: 16px; background: #FFFFFF; box-shadow: 0 24px 70px rgba(0,0,0,0.2); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-dialog-head,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-head,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-modal-head,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-modal-head { border-bottom-color: #ECECEC; background: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-dialog-foot,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-foot,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-tabs,
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-editor,
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-panel,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-mm-quiz-summary,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-mm-source { background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-editor:focus,
      .cwb-board[data-cw-style="chatgpt"] .cwb-input:focus,
      .cwb-board[data-cw-style="chatgpt"] .cwb-textarea:focus,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-search:focus-within,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-search:focus-within,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-input:focus { border-color: #0D0D0D; box-shadow: 0 0 0 3px rgba(13,13,13,0.08); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-input::placeholder,
      .cwb-board[data-cw-style="chatgpt"] .cwb-textarea::placeholder { color: #9B9B9B; }
      
      /* 看板 Hero / KPI / 模式条 / 快捷导航 */
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero { border-color: #E5E5E5; border-radius: 16px; background: linear-gradient(180deg, #FFFFFF 0%, #FAFAFA 100%); box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero-date { font-family: var(--cw-font); font-weight: 650; letter-spacing: -0.025em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero-exam b { font-family: var(--cw-font); color: #0D0D0D; font-weight: 700; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-kpi { border-color: #E5E5E5; border-radius: 12px; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-kpi-value { font-weight: 700; letter-spacing: -0.03em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar { background: #EDEDED; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar > i { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar.green > i { background: #10A37F; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar.amber > i { background: #D97706; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar.red > i { background: #DC2626; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bar.paused > i { background: #C4C4C4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-cell,
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-legend i { background: #EDEDED; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-cell.lv1,
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-legend i.lv1 { background: #D4D4D4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-cell.lv2,
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-legend i.lv2 { background: #8C8C8C; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-cell.lv3,
      .cwb-board[data-cw-style="chatgpt"] .cwb-heat-legend i.lv3 { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-modebar { border-color: #E5E5E5; border-radius: 14px; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mode-seg { border-color: #E5E5E5; border-radius: 999px; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mode-seg button { border-radius: 999px; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mode-seg button:hover { background: rgba(255,255,255,0.7); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-mode-seg button.is-on { background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav { background: linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.94) 76%, rgba(255,255,255,0) 100%); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-chip:hover { background: #F4F4F4; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-chip.is-active { background: #0D0D0D; border-color: #0D0D0D; color: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-progress { background: #ECECEC; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-progress i { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-cap { border-color: #E5E5E5; border-radius: 12px; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-cap-bar { background: #E8E8E8; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-cap-bar i { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-cap-bar i.is-off { background: #C4C4C4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-switch { border-color: #D4D4D4; background: #D4D4D4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-switch[aria-checked="true"] { border-color: #0D0D0D; background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan.is-on { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-empty,
      .cwb-board[data-cw-style="chatgpt"] .cwb-warn { border-color: #F3D9B8; background: #FFF6E8; color: #9A4A0B; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-msg { border-color: #BFE8DB; background: #E9F7F2; color: #0B7A5D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-layout-hint { border-color: #D9D9D9; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-layout-hint b { color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-layout-handle { border-color: #D4D4D4; color: #0D0D0D; }
      
      /* AI 家教 / 详细解析 / 资源 / 自由学习 */
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor { border-color: #E5E5E5; border-radius: 16px; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-eyebrow,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-kicker { color: #6B6B6B; letter-spacing: 0.14em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-hero h3,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-hero h3,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-hero h3 { font-family: var(--cw-font); font-weight: 650; letter-spacing: -0.025em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-input,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-input,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-teach textarea,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-note-input { border-color: #E5E5E5; background: #F7F7F8; border-radius: 12px; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-actions .cwb-btn.primary,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-actions button.primary { background: #0D0D0D; border-color: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-actions .cwb-btn.primary:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-actions button.primary:hover { background: #2F2F2F; border-color: #2F2F2F; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-weak { border-top-color: #EFEFEF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-weak-row { border-bottom-color: #F1F1F1; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-weak-row:hover .cwb-weak-title { color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-weak-rank { background: #F1F1F1; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-resource-banner,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-hero,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-hero,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-hero,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free { border-color: #E5E5E5; border-radius: 16px; background: linear-gradient(180deg, #FFFFFF 0%, #FAFAFA 100%); box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-resource-preview,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-card,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-list-row,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-graph,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-detail.is-focus { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-card:hover { border-color: #BDBDBD; box-shadow: 0 6px 18px rgba(0,0,0,0.06); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-list-row:hover { background: #FAFAFA; border-color: #BDBDBD; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-thumb,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-img,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-mm-canvas,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-visual { background: #F7F7F8; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tabs,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-sort,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-view-switch,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-import-tabs { border-color: #E5E5E5; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tab.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-sort button.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-view-switch button.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-import-tabs button.is-on { background: #FFFFFF; color: #0D0D0D; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-resume,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-resume { border-color: #D9D9D9; background: #F7F7F8; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-resume:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-resume:hover { border-color: #BDBDBD; background: #F1F1F1; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-progress-bar,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-progress,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-card-progress,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-progress-bar,
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-progress { background: #EDEDED; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-progress-bar i,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-progress i { background: linear-gradient(90deg, #0D0D0D, #737373); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-chip,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-card-meta .cwb-rl-chip,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-tag,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-toast,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-topics span { border-color: #E5E5E5; background: #F1F1F1; color: #353535; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tree-item:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tree-group-head:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-zoom button:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-dialog-tabs > button:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-mm-node-row.is-branch:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtoc-item:hover { background: #F1F1F1; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tree-item.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-tree-group-head.is-on { background: #F1F1F1; color: #0D0D0D; box-shadow: inset 2px 0 0 #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-quiz-card,
      .cwb-board[data-cw-style="chatgpt"] .cwb-quiz-run { border-color: #E5E5E5; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-quiz-front { font-family: var(--cw-font); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-quiz-answer,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-quiz-meta em { border-left-color: #0D0D0D; background: #F7F7F8; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-quiz-reveal { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quiz-option { border-color: #E5E5E5; background: #FAFAFA; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quiz-option:hover:not(:disabled) { border-color: #BDBDBD; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md blockquote { border-left-color: #D4D4D4; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md code { background: #F2F2F2; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md pre { border-color: #27272A; background: #18181B; color: #F4F4F5; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md th { background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md th,
      .cwb-board[data-cw-style="chatgpt"] .cwb-md td { border-color: #E5E5E5; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-md tbody tr:nth-child(even) td { background: #FAFAFA; }
      
      /* 笔记 / 每日学习 / 日历 */
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-button:hover { background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-kpi { border-color: #E5E5E5; border-radius: 12px; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-kpi b { font-weight: 700; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-strip { border-color: #E5E5E5; border-radius: 12px; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-title b { font-family: var(--cw-font); font-weight: 650; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day:hover { background: #F1F1F1; border-color: #E5E5E5; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day.is-on { border-color: #D4D4D4; background: #ECECEC; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day.is-on .cwb-week-wd,
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day.is-today .cwb-week-wd { color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-bar { background: #EDEDED; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-bar i { background: linear-gradient(180deg, #0D0D0D 0%, #737373 100%); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day.is-on .cwb-week-bar i { background: linear-gradient(180deg, #000000 0%, #3F3F46 100%); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-day.is-rest .cwb-week-bar { background: repeating-linear-gradient(135deg, #F1F1F1 0 4px, #E5E5E5 4px 8px); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-week-dot.has,
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-dot { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-dot.is-study { background: #10A37F; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-month-title b { font-family: var(--cw-font); font-weight: 650; letter-spacing: -0.025em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-month-stats { color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-head-actions button { border-color: #E5E5E5; border-radius: 8px; background: #FFFFFF; color: #353535; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-head-actions button:hover:not(:disabled) { border-color: #BDBDBD; background: #F4F4F4; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-head-actions .cwb-cal-jump-input { border-color: #D4D4D4; border-radius: 8px; background: #FFFFFF; color: #0D0D0D; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day:hover { background: #F5F5F5; border-color: #E5E5E5; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-on { border-color: #BDBDBD; background: #F1F1F1; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-on .cwb-cal-daynum { color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-today .cwb-cal-daynum { background: #0D0D0D; color: #FFFFFF; box-shadow: 0 2px 8px rgba(0,0,0,0.18); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day:focus-visible,
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-today:focus-visible { outline-color: rgba(13,13,13,0.55); border-color: #BDBDBD; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-filter-hit { border-color: #D4D4D4; background: #F1F1F1; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-panel,
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-attachment,
      .cwb-board[data-cw-style="chatgpt"] .cwb-note-filterbar { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-note { border-color: #E5E5E5; background: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-note:hover { border-color: #BDBDBD; background: #F7F7F8; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-detail h3 { font-family: var(--cw-font); font-weight: 650; letter-spacing: -0.02em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtools,
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-input { border-bottom-color: #ECECEC; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtoc,
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-detail .cwb-readtoc.cwb-daily-readtoc { border-color: #ECECEC; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtools .cwb-mini.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtoc-item.is-on { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-readtoc-item:focus-visible { outline-color: rgba(13,13,13,0.5); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-typemenu-seg { border-color: #E5E5E5; background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-typemenu-seg button.is-on { background: #FFFFFF; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-typemenu-pop { border-color: #E5E5E5; box-shadow: 0 16px 44px rgba(0,0,0,0.14); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-typemenu-pop::before { font-family: var(--cw-font); font-weight: 650; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-typemenu-hint { border-top-color: #EFEFEF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-mask { --cw-surface: #FFFFFF; --cw-ink: #0D0D0D; --cw-muted: #6B6B6B; --cw-faint: #9B9B9B; --cw-line: #E5E5E5; --cw-clay: #0D0D0D; --cw-clay-line: #D4D4D4; --cw-clay-deep: #000000; background: rgba(0,0,0,0.38); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk { border-color: #E5E5E5; border-radius: 16px; box-shadow: 0 26px 80px rgba(0,0,0,0.24); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-item.is-on { background: #F4F4F4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-input kbd,
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-item .key { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cmdk-foot { border-top-color: #ECECEC; background: #FAFAFA; }
      
      /* 网课：列表更干净，播放器保留深色影院感但改为 ChatGPT 绿强调 */
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-item { border-color: #E5E5E5; background: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-item:hover { border-color: #BDBDBD; background: #FAFAFA; box-shadow: 0 6px 16px rgba(0,0,0,0.05); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-thumb { background: linear-gradient(135deg, #18181B, #3F3F46); color: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-thumb.is-url { background: linear-gradient(135deg, #0F766E, #1D4ED8); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-tool:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-modal-close:hover { background: #F4F4F4; border-color: #BDBDBD; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-statuschip.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-chip.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-statuschip.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-chip-btn.is-on,
      .cwb-board[data-cw-style="chatgpt"] .cwb-quiz-chip.is-on { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-ask { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-notes { background: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-empty,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-note-empty { border-color: #D4D4D4; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-fill { background: linear-gradient(90deg, #10A37F, #5EEAD4); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-knob { box-shadow: 0 0 0 2px rgba(16,163,127,0.55); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-btn.is-on { color: #5EEAD4; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-toggle.is-on { border-color: rgba(16,163,127,0.7); background: rgba(16,163,127,0.22); color: #C7F5EA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-bigplay:hover { background: rgba(16,163,127,0.78); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-pop-btn:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-mini-btn:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-bg-btn:hover { border-color: #10A37F; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-mini-badge { background: #10A37F; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bg-progress i { background: linear-gradient(90deg, #10A37F, #5EEAD4); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-bg-btn.is-primary { border-color: #10A37F; color: #C7F5EA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-queue-item:hover { border-color: #BDBDBD; background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-queue-item.is-on { border-color: #0D0D0D; background: #F1F1F1; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-vplayer-queue-favchip.is-on { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-head-cat select { border-color: #D4D4D4; background: #FFFFFF; color: #0D0D0D; }
      
      /* Vibe 学习 */
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-hero-mark { border-color: #0D0D0D; border-radius: 16px; background: #0D0D0D; color: #FFFFFF; box-shadow: none; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-lesson-card { border-color: #E5E5E5; background: #FFFFFF; box-shadow: none; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-lesson-card:hover { border-color: #BDBDBD; background: #FAFAFA; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-lesson-card.is-on { border-color: #0D0D0D; background: #FFFFFF; box-shadow: 0 0 0 1px #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-stage { border-color: #E5E5E5; border-radius: 16px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(0,0,0,0.025); }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-stage-title { font-family: var(--cw-font); font-weight: 650; letter-spacing: -0.025em; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-subject { border-color: #D4D4D4; background: #F1F1F1; color: #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-stage-title { color: #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-progress-bar,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-card-progress { background: #EDEDED; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-progress-bar i,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-card-progress i { background: #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-dot { background: #D4D4D4; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-dot.is-now { background: #0D0D0D; box-shadow: 0 0 0 2px rgba(13,13,13,0.16); }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-step-kicker { color: #6B6B6B; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-aside,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-quote { border-left-color: #D4D4D4; background: #F7F7F8; color: #525252; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-takeaway { border-color: #BFE8DB; background: #E9F7F2; color: #0B7A5D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-visual { border-color: #E5E5E5; background: #F7F7F8; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-teach { border-color: #E5E5E5; background: #FFFFFF; box-shadow: none; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-check { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-btn:hover { border-color: #BDBDBD; background: #F4F4F4; color: #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-btn.primary { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-btn.primary:hover { border-color: #2F2F2F; background: #2F2F2F; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-btn.ghost:hover { background: #F1F1F1; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-teach textarea { border-color: #E5E5E5; background: #FAFAFA; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-selection { border-color: #D4D4D4; box-shadow: 0 10px 26px rgba(0,0,0,0.14); }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-selection button { background: #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-chip.ok { border-color: #BFE8DB; background: #E9F7F2; color: #0B7A5D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-complete { border-color: #BFE8DB; background: #E9F7F2; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-table th { color: #6B6B6B; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-table th,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-table td { border-bottom-color: #ECECEC; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-meta-key { color: #6B6B6B; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-flow-arrow { color: #9B9B9B; }
      
      /* 窄容器下头部控件与日历日期框 */
      @container (max-width: 600px) {
        .cwb-headprefs { gap: 4px; }
        .cwb-style-switch button { padding: 4px 8px; font-size: 10.5px; }
      }
      @media (max-width: 600px) {
        .cwb-board[data-cw-style="chatgpt"] .cwb-board-inner { padding: 16px 15px 38px; }
        .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-inner { padding: 16px 15px 42px; }
        .cwb-board[data-cw-style="chatgpt"] .cwb-board-title { font-size: 22px; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         v0.37.1 双风格差异强化：Claude 更暖更编辑感，ChatGPT 更冷静更极简
         两套风格各自显式定义，切换时背景、卡片、主按钮、标题、强调色同时变化
         ══════════════════════════════════════════════════════════════ */
      
      /* ── Claude：奶油羊皮纸 + 陶土橙 + 衬线标题 + 柔和暖投影 ── */
      .cwb-board[data-cw-style="claude"], .cwb-vibe-page[data-cw-style="claude"] {
        --cw-paper: #F3EBDD;
        --cw-paper-deep: #EADBC6;
        --cw-surface: #FFFDF8;
        --cw-surface-soft: #FAF3E7;
        --cw-ink: #2A211B;
        --cw-ink-2: #54463C;
        --cw-muted: #7A6A5C;
        --cw-faint: #A39484;
        --cw-line: #E2D1BC;
        --cw-line-strong: #D1BAA0;
        --cw-clay: #C05A36;
        --cw-clay-deep: #9B4527;
        --cw-clay-soft: #F6E0D2;
        --cw-clay-line: #E3BEA8;
        --cw-sage: #2F7D62;
        --cw-sage-soft: #E7F2EC;
        --cw-amber: #A86512;
        --cw-amber-soft: #F8E8D0;
        --cw-red: #AD3B28;
        --cw-red-soft: #F9E4DD;
        --cw-ink-soft: #EFE4D4;
        --cw-shadow-sm: 0 1px 2px rgba(90,54,32,0.07);
        --cw-shadow-md: 0 2px 4px rgba(90,54,32,0.05), 0 14px 34px rgba(90,54,32,0.09);
        --cw-font: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
        --cw-serif: "Palatino Linotype", "Book Antiqua", "Songti SC", "STSong", "SimSun", "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
        background: radial-gradient(1100px 420px at 12% -8%, rgba(192,90,54,0.14), transparent 62%), linear-gradient(180deg, #F6EFE3 0%, #F1E7D7 100%);
        border-top: 3px solid #C05A36;
        color: #2A211B;
        scrollbar-color: #C9AE90 transparent;
      }
      .cwb-board[data-cw-style="claude"] ::selection, .cwb-vibe-page[data-cw-style="claude"] ::selection { background: rgba(192,90,54,0.24); color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-board-head { border-bottom: 1px dashed #D4BDA3; }
      .cwb-board[data-cw-style="claude"] .cwb-board-title { font-family: var(--cw-serif); font-size: 28px; font-weight: 700; letter-spacing: 0.012em; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-board-sub { color: #7A6A5C; }
      .cwb-board[data-cw-style="claude"] .cwb-card,
      .cwb-vibe-page[data-cw-style="claude"] .cwb-card,
      .cwb-board[data-cw-style="claude"] .cwb-kpi,
      .cwb-board[data-cw-style="claude"] .cwb-tutor,
      .cwb-board[data-cw-style="claude"] .cwb-modebar,
      .cwb-board[data-cw-style="claude"] .cwb-rl-hero,
      .cwb-board[data-cw-style="claude"] .cwb-video-hero,
      .cwb-board[data-cw-style="claude"] .cwb-vibe-hero,
      .cwb-board[data-cw-style="claude"] .cwb-free {
        border-color: #E2D1BC; border-radius: 16px; background: #FFFDF8; box-shadow: 0 2px 4px rgba(90,54,32,0.04), 0 10px 26px rgba(90,54,32,0.07);
      }
      .cwb-board[data-cw-style="claude"] .cwb-card-title,
      .cwb-board[data-cw-style="claude"] .cwb-tutor-title,
      .cwb-board[data-cw-style="claude"] .cwb-free-title,
      .cwb-board[data-cw-style="claude"] .cwb-daily-detail h3 { font-family: var(--cw-serif); font-weight: 700; letter-spacing: 0.005em; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-btn { border-radius: 12px; border-color: #D1BAA0; background: #FFFDF8; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-btn:hover { background: #F6EBDD; border-color: #C7A888; }
      .cwb-board[data-cw-style="claude"] .cwb-btn.primary { border-color: #C05A36; background: #C05A36; color: #FFFFFF; box-shadow: 0 4px 12px rgba(192,90,54,0.22); }
      .cwb-board[data-cw-style="claude"] .cwb-btn.primary:hover { border-color: #A84B2C; background: #A84B2C; }
      .cwb-board[data-cw-style="claude"] .cwb-btn-immersive { border-color: #3A2A20; background: #3A2A20; color: #FFF8EF; }
      .cwb-board[data-cw-style="claude"] .cwb-btn-immersive:hover { border-color: #55402F; background: #55402F; }
      .cwb-board[data-cw-style="claude"] .cwb-mini { border-radius: 9px; border-color: #D1BAA0; background: #FFFDF8; color: #54463C; }
      .cwb-board[data-cw-style="claude"] .cwb-mini:hover { background: #F6EBDD; border-color: #C7A888; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-mini.primary { border-color: #E3BEA8; background: #F6E0D2; color: #9B4527; }
      .cwb-board[data-cw-style="claude"] .cwb-style-switch { border-color: #D6BEA2; background: #EADBC7; }
      .cwb-board[data-cw-style="claude"] .cwb-style-switch button.is-on,
      .cwb-vibe-page[data-cw-style="claude"] .cwb-style-switch button.is-on { background: #FFFDF8; color: #9B4527; box-shadow: 0 1px 3px rgba(120,70,40,0.16); }
      .cwb-board[data-cw-style="claude"] .cwb-chip { border-color: #E2D1BC; background: #FFFDF8; color: #7A6A5C; }
      .cwb-board[data-cw-style="claude"] .cwb-chip:hover { background: #F6EBDD; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-chip.active { border-color: #C05A36; background: #C05A36; color: #FFFFFF; }
      .cwb-board[data-cw-style="claude"] .cwb-tag { border-color: #E2D1BC; background: #F5E9DA; color: #7A6A5C; }
      .cwb-board[data-cw-style="claude"] .cwb-tag.blue { border-color: #D8C7B2; background: #F3E8D8; color: #8A5A3C; }
      .cwb-board[data-cw-style="claude"] .cwb-tag.green { border-color: #C4E0D3; background: #E7F2EC; color: #25634F; }
      .cwb-board[data-cw-style="claude"] .cwb-tag.amber { border-color: #EAD0A9; background: #F8E8D0; color: #8E5410; }
      .cwb-board[data-cw-style="claude"] .cwb-mode-seg { border-color: #E2D1BC; background: #F5EADB; }
      .cwb-board[data-cw-style="claude"] .cwb-mode-seg button.is-on { background: #FFFDF8; color: #9B4527; box-shadow: 0 1px 4px rgba(120,70,40,0.14); }
      .cwb-board[data-cw-style="claude"] .cwb-quicknav { background: linear-gradient(180deg, rgba(246,239,227,0.98) 0%, rgba(244,235,222,0.95) 76%, rgba(244,235,222,0) 100%); }
      .cwb-board[data-cw-style="claude"] .cwb-quicknav-chip:hover { background: #F6EBDD; color: #2A211B; }
      .cwb-board[data-cw-style="claude"] .cwb-quicknav-chip.is-active { border-color: #C05A36; background: #C05A36; color: #FFFFFF; box-shadow: 0 3px 10px rgba(192,90,54,0.22); }
      .cwb-board[data-cw-style="claude"] .cwb-quicknav-progress { background: #E7D5BF; }
      .cwb-board[data-cw-style="claude"] .cwb-quicknav-progress i { background: linear-gradient(90deg, #C05A36, #E0A05A); }
      .cwb-board[data-cw-style="claude"] .cwb-hero {
        border-color: #E6C5AB; border-radius: 20px;
        background: linear-gradient(135deg, #FFF7EB 0%, #F9E4D1 100%);
        box-shadow: 0 3px 6px rgba(140,80,45,0.05), 0 18px 40px rgba(140,80,45,0.10);
      }
      .cwb-board[data-cw-style="claude"] .cwb-hero-date { font-family: var(--cw-serif); font-size: 30px; font-weight: 700; color: #2A211B; letter-spacing: 0.01em; }
      .cwb-board[data-cw-style="claude"] .cwb-hero-exam b { font-family: var(--cw-serif); color: #C05A36; }
      .cwb-board[data-cw-style="claude"] .cwb-kpi-value { color: #9B4527; font-family: var(--cw-serif); }
      .cwb-board[data-cw-style="claude"] .cwb-bar { background: #E9D8C4; }
      .cwb-board[data-cw-style="claude"] .cwb-bar > i { background: linear-gradient(90deg, #C05A36, #DE8B55); }
      .cwb-board[data-cw-style="claude"] .cwb-plan-cap { border-color: #E2D1BC; border-radius: 14px; background: #F8EDDF; }
      .cwb-board[data-cw-style="claude"] .cwb-plan-cap-bar { background: #E7D5BF; }
      .cwb-board[data-cw-style="claude"] .cwb-plan-cap-bar i { background: #C05A36; }
      .cwb-board[data-cw-style="claude"] .cwb-plan-switch[aria-checked="true"] { border-color: #C05A36; background: #C05A36; }
      .cwb-board[data-cw-style="claude"] .cwb-plan.is-on { border-color: #E2D1BC; background: #FFF8EE; }
      .cwb-board[data-cw-style="claude"] .cwb-tutor-eyebrow,
      .cwb-board[data-cw-style="claude"] .cwb-free-kicker,
      .cwb-board[data-cw-style="claude"] .cwb-rl-kicker,
      .cwb-board[data-cw-style="claude"] .cwb-video-kicker,
      .cwb-board[data-cw-style="claude"] .cwb-vibe-kicker { color: #B05332; letter-spacing: 0.13em; }
      .cwb-board[data-cw-style="claude"] .cwb-tutor-input,
      .cwb-board[data-cw-style="claude"] .cwb-free-input,
      .cwb-board[data-cw-style="claude"] .cwb-video-note-input { border-color: #E2D1BC; background: #FAF0E2; border-radius: 12px; }
      .cwb-board[data-cw-style="claude"] .cwb-tutor-actions .cwb-btn.primary,
      .cwb-board[data-cw-style="claude"] .cwb-free-actions button.primary { border-color: #C05A36; background: #C05A36; color: #FFFFFF; }
      .cwb-board[data-cw-style="claude"] .cwb-rl-card:hover,
      .cwb-board[data-cw-style="claude"] .cwb-video-item:hover { border-color: #CFAE90; box-shadow: 0 4px 10px rgba(120,70,40,0.08), 0 14px 30px rgba(120,70,40,0.10); }
      .cwb-board[data-cw-style="claude"] .cwb-rl-chip,
      .cwb-board[data-cw-style="claude"] .cwb-video-tag { border-color: #E2D1BC; background: #F5E9DA; color: #7A6A5C; }
      .cwb-board[data-cw-style="claude"] .cwb-vplayer-queue-favchip.is-on { border-color: #C05A36; background: #C05A36; color: #FFFFFF; }
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-hero-mark { border-color: #C05A36; background: #C05A36; color: #FFF8EF; box-shadow: 0 6px 16px rgba(192,90,54,0.25); }
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-lesson-card.is-on { border-color: #C05A36; background: #FFF8EE; box-shadow: 0 0 0 1px #C05A36; }
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-progress-bar i,
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-card-progress i { background: linear-gradient(90deg, #C05A36, #DE8B55); }
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-btn.primary { border-color: #C05A36; background: #C05A36; color: #FFFFFF; }
      .cwb-vibe-page[data-cw-style="claude"] .cwb-vibe-btn.primary:hover { border-color: #A84B2C; background: #A84B2C; }
      .cwb-board[data-cw-style="claude"] .cwb-cal-day.is-today .cwb-cal-daynum { background: #C05A36; color: #FFFFFF; }
      .cwb-board[data-cw-style="claude"] .cwb-cal-day.is-on { border-color: #C05A36; background: #F8E6D8; }
      
      /* ── ChatGPT：纯白画布 + 黑白灰极简 + 无衬线 + 绿色点缀 + 利落小圆角 ── */
      .cwb-board[data-cw-style="chatgpt"], .cwb-vibe-page[data-cw-style="chatgpt"] {
        background: #FFFFFF;
        border-top: 3px solid #10A37F;
        color: #0D0D0D;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-head { border-bottom: 1px solid #ECECEC; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-board-title { font-family: var(--cw-font); font-size: 26px; font-weight: 700; letter-spacing: -0.035em; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-card,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-card,
      .cwb-board[data-cw-style="chatgpt"] .cwb-kpi,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor,
      .cwb-board[data-cw-style="chatgpt"] .cwb-modebar {
        border-color: #E5E5E5; border-radius: 12px; background: #FFFFFF; box-shadow: none;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-card-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-title,
      .cwb-board[data-cw-style="chatgpt"] .cwb-daily-detail h3 { font-family: var(--cw-font); font-weight: 700; letter-spacing: -0.025em; color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero {
        border-color: #E5E5E5; border-radius: 14px; background: #F7F7F8;
        box-shadow: none;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero-date { font-family: var(--cw-font); font-size: 27px; font-weight: 700; color: #0D0D0D; letter-spacing: -0.03em; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-hero-exam b { font-family: var(--cw-font); color: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-kpi-value { color: #0D0D0D; font-family: var(--cw-font); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav { background: linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(255,255,255,0.95) 76%, rgba(255,255,255,0) 100%); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-quicknav-progress i { background: #0D0D0D; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor { background: #FAFAFA; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-input { border-color: #E5E5E5; background: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn.primary,
      .cwb-board[data-cw-style="chatgpt"] .cwb-btn-immersive,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-actions .cwb-btn.primary,
      .cwb-board[data-cw-style="chatgpt"] .cwb-plan-switch[aria-checked="true"] { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-card:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-item:hover { border-color: #C9C9C9; box-shadow: 0 4px 12px rgba(0,0,0,0.04); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-rl-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-video-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-vibe-kicker,
      .cwb-board[data-cw-style="chatgpt"] .cwb-tutor-eyebrow,
      .cwb-board[data-cw-style="chatgpt"] .cwb-free-kicker { color: #6B6B6B; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-today .cwb-cal-daynum { background: #0D0D0D; color: #FFFFFF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-cal-day.is-on { border-color: #0D0D0D; background: #F1F1F1; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-hero-mark { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; box-shadow: none; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-lesson-card.is-on { border-color: #0D0D0D; background: #FAFAFA; box-shadow: 0 0 0 1px #0D0D0D; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-btn.primary { border-color: #0D0D0D; background: #0D0D0D; color: #FFFFFF; }
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-progress-bar i,
      .cwb-vibe-page[data-cw-style="chatgpt"] .cwb-vibe-card-progress i { background: #10A37F; }
      
      /* ══════════════════════════════════════════════════════════════
         v0.38.0 排版精修：网格化页头、留白节奏、Hero 分栏、容器自适应
         所有关键响应式布局都走 @container（按面板宽度而非窗口宽度）
         ══════════════════════════════════════════════════════════════ */
      .cwb-board, .cwb-vibe-page { line-height: 1.6; }
      .cwb-board[data-cw-style] .cwb-board-inner { max-width: 1120px; margin: 0 auto; padding: 26px 30px 64px; }
      .cwb-vibe-page[data-cw-style] .cwb-vibe-inner { max-width: 1080px; margin: 0 auto; padding: 26px 30px 64px; }
      
      /* 标题与正文的换行、行高 */
      .cwb-board-title, .cwb-hero-date, .cwb-card-title, .cwb-tutor-title,
      .cwb-rl-hero h3, .cwb-video-hero h3, .cwb-vibe-hero h3, .cwb-vibe-stage-title,
      .cwb-cal-month-title b { text-wrap: balance; }
      .cwb-board-sub, .cwb-hero-topic, .cwb-tutor-sub, .cwb-row-sub, .cwb-empty { text-wrap: pretty; overflow-wrap: anywhere; }
      
      /* 页头：标题 / 副标题在左，工具栏在右；窄容器自动叠放 */
      .cwb-board-head {
        display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end;
        gap: 16px 24px; padding-bottom: 16px; margin-bottom: 14px;
      }
      .cwb-board-head > div:first-child { min-width: 0; }
      .cwb-board-title { margin: 0; line-height: 1.22; }
      .cwb-board-sub { margin: 6px 0 0; max-width: 60ch; line-height: 1.7; }
      .cwb-board-actions {
        display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap;
        gap: 7px; max-width: 730px; padding-left: 18px; border-left: 1px solid var(--cw-line);
      }
      .cwb-board-actions > * { flex: none; }
      .cwb-board-actions .cwb-mini, .cwb-board-actions .cwb-btn { white-space: nowrap; padding-top: 5px; padding-bottom: 5px; }
      .cwb-headprefs { display: inline-flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
      
      /* 模式条与吸顶导航 */
      .cwb-modebar {
        display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
        gap: 10px 18px; margin: 12px 0; padding: 11px 16px;
      }
      .cwb-modebar-copy { flex: 1 1 300px; min-width: 0; }
      .cwb-modebar-copy b { line-height: 1.4; }
      .cwb-modebar-copy span { line-height: 1.55; }
      .cwb-mode-seg { flex: none; border-radius: 999px; padding: 3px; }
      .cwb-mode-seg button { border-radius: 999px; padding: 5px 12px; }
      .cwb-quicknav { margin: 2px -4px 14px; padding: 8px 4px 6px; }
      .cwb-quicknav-track { gap: 4px; padding: 2px 0 3px; }
      .cwb-quicknav-chip { padding: 5px 12px; line-height: 1.45; }
      
      /* Hero：左侧日期与主题，右侧倒计时独立成列 */
      .cwb-hero { padding: 22px 24px; overflow: hidden; }
      .cwb-hero-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 24px; }
      .cwb-hero-top > div:first-child { min-width: 0; }
      .cwb-hero-date { line-height: 1.24; }
      .cwb-hero-topic { margin-top: 9px; max-width: 62ch; line-height: 1.75; }
      .cwb-hero-exam {
        display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 3px;
        min-width: 178px; padding: 6px 0 6px 24px; border-left: 1px solid var(--cw-line); text-align: right;
      }
      .cwb-hero-exam b { font-size: 38px; line-height: 1; font-variant-numeric: tabular-nums; }
      .cwb-hero-exam span { display: block; margin-top: 0; font-size: 11.5px; line-height: 1.5; white-space: nowrap; }
      .cwb-hero-copy { margin-top: 9px; }
      
      /* KPI：纵向信息层级清晰，小字允许两行而不被截断 */
      .cwb-kpis { gap: 12px; margin-top: 14px; }
      .cwb-kpi { display: flex; flex-direction: column; justify-content: flex-start; gap: 5px; min-width: 0; }
      .cwb-kpi-label { margin: 0; line-height: 1.4; letter-spacing: 0.02em; }
      .cwb-kpi-value { margin-top: 0; line-height: 1.08; font-variant-numeric: tabular-nums; }
      .cwb-kpi-sub {
        margin-top: 0; line-height: 1.5; white-space: normal; overflow: visible; text-overflow: clip;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere;
      }
      
      /* 卡片与长文本：不裁切中文，标题与元信息对齐更稳 */
      .cwb-grid { gap: 14px; margin-top: 14px; }
      .cwb-card { min-width: 0; }
      .cwb-card-head { align-items: center; gap: 6px 10px; margin-bottom: 11px; }
      .cwb-card-title { line-height: 1.4; }
      .cwb-card-head .cwb-card-meta { white-space: normal; line-height: 1.5; text-align: right; font-variant-numeric: tabular-nums; }
      .cwb-card .cwb-row-sub { white-space: normal; overflow: visible; text-overflow: clip; line-height: 1.6; }
      .cwb-card .cwb-row-title {
        line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
        white-space: normal; overflow: hidden; overflow-wrap: anywhere;
      }
      .cwb-card .cwb-stats { gap: 6px 14px; line-height: 1.5; font-variant-numeric: tabular-nums; }
      .cwb-tutor { padding: 20px 22px; }
      .cwb-tutor-top { align-items: flex-start; gap: 12px; flex-wrap: wrap; }
      .cwb-tutor-sub { line-height: 1.7; }
      .cwb-tutor-input { display: block; width: 100%; min-height: 76px; margin-top: 12px; padding: 11px 14px; line-height: 1.7; resize: vertical; }
      .cwb-tutor-actions { gap: 8px; margin-top: 12px; }
      .cwb-tutor-hint { line-height: 1.65; }
      .cwb-rl-result { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; padding: 2px 1px; line-height: 1.5; }
      .cwb-rl-result > b { font-weight: 650; }
      
      /* 日历与本周节奏：头部与控件对齐、换行更自然 */
      .cwb-cal-stack { gap: 12px; }
      .cwb-week-strip { padding: 12px 14px 10px; }
      .cwb-cal-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
      .cwb-cal-head-actions { margin-left: auto; display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
      .cwb-cal-hint { margin: 0 0 6px; line-height: 1.6; }
      
      /* 按面板宽度自适应（而不是只按浏览器窗口） */
      @container (max-width: 900px) {
        .cwb-board-head { grid-template-columns: 1fr; align-items: start; gap: 12px; }
        .cwb-board-actions { max-width: none; justify-content: flex-start; padding-left: 0; border-left: 0; }
      }
      @container (max-width: 860px) {
        .cwb-grid { grid-template-columns: 1fr; }
      }
      @container (max-width: 780px) {
        .cwb-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .cwb-hero-top { grid-template-columns: 1fr; gap: 14px; }
        .cwb-hero-exam {
          flex-direction: row; flex-wrap: wrap; align-items: baseline; justify-content: flex-start;
          gap: 6px 10px; min-width: 0; padding: 12px 0 0; border-left: 0; border-top: 1px solid var(--cw-line); text-align: left;
        }
        .cwb-hero-exam b { font-size: 30px; }
        .cwb-hero-exam .cwb-hero-copy { margin: 0 0 0 auto; }
        .cwb-hero-exam span { white-space: normal; }
      }
      @container (max-width: 680px) {
        .cwb-cal-head { align-items: flex-start; }
        .cwb-cal-head-actions { width: 100%; margin-left: 0; justify-content: flex-start; }
        .cwb-cal-jump { margin-right: auto; }
      }
      @container (max-width: 600px) {
        .cwb-board[data-cw-style] .cwb-board-inner { padding: 16px 15px 40px; }
        .cwb-vibe-page[data-cw-style] .cwb-vibe-inner { padding: 16px 15px 44px; }
        .cwb-board[data-cw-style] .cwb-board-title { font-size: 22px; }
        .cwb-board[data-cw-style] .cwb-board-sub { font-size: 12px; line-height: 1.65; }
        .cwb-board-actions { gap: 6px; }
        .cwb-headprefs { flex-wrap: wrap; }
        .cwb-modebar { padding: 10px 12px; }
        .cwb-hero { padding: 16px 16px; }
        .cwb-board[data-cw-style] .cwb-hero-date { font-size: 23px; }
        .cwb-board[data-cw-style] .cwb-hero-exam b { font-size: 30px; }
        .cwb-hero-topic { line-height: 1.65; }
        .cwb-kpi { padding: 12px 13px; }
        .cwb-kpi-value { font-size: 23px; }
        .cwb-card { padding: 15px 15px; }
        .cwb-tutor { padding: 16px 15px; }
        .cwb-tutor-actions .cwb-btn { flex: 1 1 calc(50% - 4px); justify-content: center; text-align: center; padding: 7px 10px; }
        .cwb-card-head .cwb-card-meta { text-align: left; }
        .cwb-cal-head-actions .cwb-cal-jump-input { width: 140px; height: 28px; }
        .cwb-cal-head-actions .cwb-cal-jump-go { height: 28px; }
        .cwb-quicknav { margin: 0 -2px 12px; padding: 7px 2px 5px; }
        .cwb-quicknav-chip { padding: 5px 11px; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         v0.39.0 统一学习工作台：一个入口 + 五分支按需独立打开
         ══════════════════════════════════════════════════════════════ */
      .cwb-board.cwb-wb-shell {
        display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; padding: 0;
        font-family: var(--cw-font); color: var(--cw-ink);
      }
      .cwb-wb-shell * { box-sizing: border-box; }
      .cwb-wb-top {
        flex: none; display: flex; align-items: center; gap: 8px; min-height: 46px;
        padding: 7px 14px; border-bottom: 1px solid var(--cw-line);
        background: rgba(255,253,248,0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        position: relative; z-index: 5;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-top { background: rgba(255,255,255,0.94); border-bottom-color: #E5E5E5; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-top { border-bottom-color: #E2D1BC; }
      .cwb-wb-brand { flex: none; display: inline-flex; align-items: center; gap: 7px; min-width: 0; font-size: 12.5px; font-weight: 700; letter-spacing: 0.01em; color: var(--cw-ink); }
      .cwb-wb-brand-mark { width: 25px; height: 25px; border-radius: 8px; display: grid; place-items: center; flex: none; background: var(--cw-clay); color: #fff; box-shadow: var(--cw-shadow-sm); }
      .cwb-board[data-cw-style="claude"] .cwb-wb-brand-mark { background: #C05A36; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-brand-label { font-family: var(--cw-serif); font-size: 14px; }
      .cwb-wb-tabs { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 3px; overflow-x: auto; overflow-y: hidden; padding: 2px 0; scrollbar-width: none; }
      .cwb-wb-tabs::-webkit-scrollbar { display: none; }
      .cwb-wb-tab {
        flex: none; display: inline-flex; align-items: center; gap: 5px; border: 1px solid transparent;
        border-radius: 999px; padding: 5px 10px; background: transparent; color: var(--cw-muted);
        font: inherit; font-size: 11.5px; line-height: 1.35; white-space: nowrap; cursor: pointer;
        transition: background .15s ease, color .15s ease, border-color .15s ease;
      }
      .cwb-wb-tab svg { flex: none; opacity: .78; }
      .cwb-wb-tab:hover { background: var(--cw-surface-soft); color: var(--cw-ink); }
      .cwb-wb-tab:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-wb-tab.is-active { background: var(--cw-clay-soft); border-color: var(--cw-clay-line); color: var(--cw-clay-deep); font-weight: 650; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-tab.is-active { background: #F6E0D2; border-color: #E3BEA8; color: #9B4527; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-tab.is-active { background: #F1F1F1; border-color: #D9D9D9; color: #0D0D0D; }
      .cwb-wb-homebtn { gap: 4px; }
      .cwb-wb-tab-glyph { font-size: 13px; line-height: 1; }
      .cwb-wb-solo-entry {
        flex: none; border: 1px solid var(--cw-line); border-radius: 999px; padding: 4px 10px;
        background: var(--cw-surface); color: var(--cw-muted); font: inherit; font-size: 11px; line-height: 1.4;
        white-space: nowrap; cursor: pointer;
      }
      .cwb-wb-solo-entry:hover { border-color: var(--cw-clay-line); color: var(--cw-clay-deep); background: var(--cw-surface-soft); }
      .cwb-wb-solo-bar { display: none; }
      .cwb-wb-body { flex: 1 1 auto; min-height: 0; min-width: 0; position: relative; display: flex; overflow: hidden; }
      .cwb-wb-pane { flex: 1 1 auto; min-height: 0; min-width: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
      .cwb-wb-pane[hidden] { display: none !important; }
      .cwb-wb-pane > .cwb-board[data-cw-style], .cwb-wb-pane > .cwb-vibe-page[data-cw-style] {
        flex: 1 1 auto; min-height: 0; height: 100%; border-top: 0; background: transparent;
      }
      
      /* 工作台总览：五张分支卡 */
      .cwb-wb-home { flex: 1 1 auto; min-height: 0; overflow: auto; }
      .cwb-wb-home-inner { max-width: 1120px; margin: 0 auto; padding: 28px 30px 64px; }
      .cwb-wb-home-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px 24px; flex-wrap: wrap; margin-bottom: 20px; }
      .cwb-wb-home-kicker { font-size: 10px; letter-spacing: .18em; text-transform: uppercase; color: var(--cw-muted); font-weight: 650; }
      .cwb-wb-home-title { margin: 7px 0 8px; font-size: 30px; line-height: 1.18; font-weight: 760; letter-spacing: .005em; color: var(--cw-ink); text-wrap: balance; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-home-title { font-family: var(--cw-serif); font-weight: 700; letter-spacing: .01em; }
      .cwb-wb-home-sub { margin: 0; max-width: 64ch; font-size: 13px; line-height: 1.75; color: var(--cw-muted); text-wrap: pretty; }
      .cwb-wb-home-badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
      .cwb-wb-home-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
      .cwb-wb-branch {
        position: relative; display: flex; flex-direction: column; gap: 10px; min-width: 0; min-height: 186px;
        padding: 18px 18px 15px; text-align: left; border: 1px solid var(--cw-line); border-radius: 16px;
        background: var(--cw-surface); color: var(--cw-ink); cursor: pointer; box-shadow: var(--cw-shadow-sm);
        transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease; outline: none;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-branch { border-radius: 12px; box-shadow: none; }
      .cwb-wb-branch:hover, .cwb-wb-branch:focus-visible { transform: translateY(-2px); border-color: var(--cw-clay-line); box-shadow: var(--cw-shadow-md); }
      .cwb-wb-branch:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 2px; }
      .cwb-wb-branch-top { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .cwb-wb-branch-icon { width: 38px; height: 38px; border-radius: 12px; flex: none; display: grid; place-items: center; background: var(--cw-clay-soft); color: var(--cw-clay-deep); border: 1px solid var(--cw-clay-line); }
      .cwb-wb-branch-names { min-width: 0; flex: 1 1 auto; }
      .cwb-wb-branch-name { font-size: 15px; line-height: 1.35; font-weight: 700; color: var(--cw-ink); }
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch-name { font-family: var(--cw-serif); font-weight: 700; font-size: 16px; }
      .cwb-wb-branch-kicker { margin-top: 2px; font-size: 9px; letter-spacing: .14em; color: var(--cw-muted); opacity: .78; }
      .cwb-wb-key { flex: none; align-self: flex-start; font-size: 10px; line-height: 1.4; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--cw-line); color: var(--cw-muted); background: var(--cw-surface-soft); white-space: nowrap; }
      .cwb-wb-branch-desc { margin: 0; font-size: 12.5px; line-height: 1.68; color: var(--cw-muted); text-wrap: pretty; }
      .cwb-wb-branch-meta { display: flex; flex-wrap: wrap; gap: 5px; margin-top: auto; }
      .cwb-wb-chip { font-size: 10px; line-height: 1.4; padding: 2px 7px; border-radius: 999px; background: var(--cw-surface-soft); border: 1px solid var(--cw-line); color: var(--cw-muted); }
      .cwb-wb-branch-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 4px; }
      .cwb-wb-open { font-size: 11.5px; font-weight: 650; color: var(--cw-clay-deep); display: inline-flex; align-items: center; gap: 4px; }
      .cwb-wb-solo-btn {
        flex: none; border: 1px solid var(--cw-line); border-radius: 999px; padding: 3px 9px; background: transparent;
        color: var(--cw-muted); font: inherit; font-size: 10.5px; line-height: 1.4; cursor: pointer; white-space: nowrap;
      }
      .cwb-wb-solo-btn:hover { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-wb-solo-btn.is-primary { background: var(--cw-clay); border-color: var(--cw-clay); color: #fff; font-weight: 650; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-solo-btn.is-primary { background: #C05A36; border-color: #C05A36; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-solo-btn.is-primary { background: #0D0D0D; border-color: #0D0D0D; color: #fff; }
      .cwb-wb-home-foot { margin-top: 16px; font-size: 11.5px; line-height: 1.6; color: var(--cw-muted); }
      .cwb-wb-home-foot b { color: var(--cw-ink); font-weight: 650; }
      
      /* 独立窗口：当前分支铺满全屏，退出后回到原工作台 */
      .cwb-wb-shell.is-solo {
        position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 9998; border-top: 0;
        box-shadow: 0 0 0 1px rgba(0,0,0,0.12), 0 24px 80px rgba(0,0,0,0.28);
      }
      .cwb-wb-shell.is-solo .cwb-wb-top { display: none; }
      .cwb-wb-shell.is-solo .cwb-wb-solo-bar {
        flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 7px 12px; border-bottom: 1px solid var(--cw-line); background: var(--cw-surface-soft);
        color: var(--cw-ink); font-size: 11.5px;
      }
      .cwb-wb-solo-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .cwb-wb-solo-actions { display: flex; align-items: center; gap: 6px; flex: none; }
      
      @container (max-width: 820px) {
        .cwb-wb-home-inner { padding: 20px 18px 48px; }
        .cwb-wb-home-grid { grid-template-columns: 1fr; }
        .cwb-wb-branch { min-height: 0; }
      }
      @container (max-width: 640px) {
        .cwb-wb-top { padding: 6px 9px; gap: 5px; min-height: 42px; }
        .cwb-wb-brand-label { display: none; }
        .cwb-wb-tab { padding: 5px 8px; font-size: 11px; gap: 4px; }
        .cwb-wb-home-inner { padding: 16px 14px 44px; }
        .cwb-board[data-cw-style] .cwb-wb-home-title { font-size: 24px; }
        .cwb-wb-home-head { gap: 10px; margin-bottom: 14px; }
        .cwb-wb-home-grid { gap: 10px; }
        .cwb-wb-branch { padding: 15px 15px 13px; }
        .cwb-wb-solo-entry { padding: 4px 8px; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         v0.40.0 学习工作台排版与界面精修：主入口聚焦 + 结构层次 + 细节质感
         ══════════════════════════════════════════════════════════════ */
      
      /* 顶部栏：更清晰的品牌锚点与胶囊层级 */
      .cwb-wb-top { min-height: 48px; padding: 8px 16px; gap: 10px; }
      .cwb-wb-brand { gap: 8px; }
      .cwb-wb-brand-mark { width: 26px; height: 26px; border-radius: 9px; }
      .cwb-wb-tabs { gap: 4px; padding: 3px 2px; scroll-snap-type: x proximity; }
      .cwb-wb-tab { padding: 5px 11px; scroll-snap-align: start; }
      .cwb-wb-tab.is-active { box-shadow: 0 1px 3px rgba(42,33,27,0.07); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-tab.is-active { box-shadow: none; }
      .cwb-wb-solo-entry {
        padding: 5px 11px; background: var(--cw-surface-soft); border-color: var(--cw-clay-line);
        color: var(--cw-clay-deep); font-weight: 650; transition: background .15s ease, border-color .15s ease;
      }
      .cwb-wb-solo-entry:hover { background: var(--cw-clay-soft); }
      
      /* 分支视图：顶部工作台栏 + 内嵌看板之间收紧留白 */
      .cwb-wb-pane .cwb-board[data-cw-style] .cwb-board-inner { padding-top: 20px; }
      .cwb-wb-pane .cwb-vibe-page[data-cw-style] .cwb-vibe-inner { padding-top: 20px; }
      
      /* 总览页头：左侧标题文案 + 右侧继续入口与快捷键提示 */
      .cwb-wb-home-inner { max-width: 1080px; padding: 30px 32px 64px; }
      .cwb-wb-home-head { align-items: flex-start; gap: 18px 26px; margin-bottom: 18px; }
      .cwb-wb-home-copy { min-width: 0; flex: 1 1 420px; }
      .cwb-wb-home-title { margin: 7px 0 9px; font-size: 32px; }
      .cwb-wb-home-sub { max-width: 60ch; }
      .cwb-wb-home-side { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 9px; padding-top: 2px; }
      .cwb-wb-resume {
        display: inline-flex; align-items: center; gap: 7px; border: 1px solid var(--cw-clay-line);
        border-radius: 999px; padding: 6px 13px 6px 10px; background: var(--cw-surface);
        color: var(--cw-clay-deep); font: inherit; font-size: 11.5px; font-weight: 650; line-height: 1.35;
        cursor: pointer; white-space: nowrap; box-shadow: var(--cw-shadow-sm);
        transition: background .15s ease, transform .15s ease, border-color .15s ease;
      }
      .cwb-wb-resume:hover { background: var(--cw-clay-soft); transform: translateY(-1px); }
      .cwb-wb-resume-arrow { font-size: 13px; line-height: 1; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-home-title { font-size: 34px; }
      
      /* 核心入口：学习看板大卡，横向信息 + 右侧主操作 */
      .cwb-wb-branch.is-feature {
        width: 100%; display: flex; flex-direction: row; align-items: center; gap: 20px;
        min-height: 178px; padding: 24px 24px 22px; border-radius: 20px; overflow: hidden;
        border-color: var(--cw-clay-line);
        background: radial-gradient(520px 210px at 100% 0%, var(--cw-clay-soft) 0%, transparent 68%), var(--cw-surface);
      }
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch.is-feature {
        background: radial-gradient(520px 210px at 100% 0%, #F6E0D2 0%, rgba(246,224,210,0) 70%), #FFFDF8;
        border-color: #E3BEA8;
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-branch.is-feature {
        border-radius: 14px; border-color: #D9D9D9; box-shadow: none;
        background: radial-gradient(520px 210px at 100% 0%, #F1F1F1 0%, rgba(241,241,241,0) 70%), #FFFFFF;
      }
      .cwb-wb-branch.is-feature::after {
        content: ""; position: absolute; right: -46px; top: -78px; width: 220px; height: 220px;
        border-radius: 50%; border: 1px solid var(--cw-clay-line); opacity: .38; pointer-events: none;
        box-shadow: 0 0 0 28px rgba(192,90,54,0.035), 0 0 0 56px rgba(192,90,54,0.022);
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-branch.is-feature::after {
        border-color: #E5E5E5; opacity: .65; box-shadow: 0 0 0 28px rgba(0,0,0,0.022), 0 0 0 56px rgba(0,0,0,0.014);
      }
      .cwb-wb-branch.is-feature > * { position: relative; z-index: 1; }
      .cwb-wb-branch.is-feature:hover, .cwb-wb-branch.is-feature:focus-visible { transform: translateY(-2px); border-color: var(--cw-clay); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-branch.is-feature:hover,
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-branch.is-feature:focus-visible { border-color: #0D0D0D; }
      .cwb-wb-feature-icon {
        width: 56px; height: 56px; border-radius: 17px; flex: none; display: grid; place-items: center;
        background: var(--cw-clay); color: #fff; box-shadow: 0 7px 18px rgba(192,90,54,0.22);
      }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-feature-icon { background: #0D0D0D; box-shadow: none; }
      .cwb-wb-feature-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
      .cwb-wb-feature-main .cwb-wb-branch-kicker { margin-top: 0; }
      .cwb-wb-feature-main .cwb-wb-branch-name { font-size: 18px; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-feature-main .cwb-wb-branch-name { font-size: 22px; }
      .cwb-wb-feature-main .cwb-wb-branch-desc { max-width: 62ch; font-size: 12.5px; line-height: 1.7; }
      .cwb-wb-feature-main .cwb-wb-branch-meta { margin-top: 5px; }
      .cwb-wb-feature-side { flex: none; display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding-left: 10px; }
      .cwb-wb-feature-side .cwb-wb-key { align-self: flex-end; }
      .cwb-wb-feature-open {
        border: 1px solid var(--cw-clay); border-radius: 12px; padding: 8px 15px;
        background: var(--cw-clay); color: #fff; font: inherit; font-size: 12.5px; font-weight: 650; line-height: 1.35;
        white-space: nowrap; cursor: pointer; text-align: center;
        box-shadow: 0 4px 12px rgba(192,90,54,0.18); transition: filter .15s ease, transform .15s ease;
      }
      .cwb-board[data-cw-style="claude"] .cwb-wb-feature-open { background: #C05A36; border-color: #C05A36; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-feature-open { background: #0D0D0D; border-color: #0D0D0D; box-shadow: none; }
      .cwb-wb-feature-open:hover { filter: brightness(.95); transform: translateY(-1px); }
      .cwb-wb-feature-open:focus-visible, .cwb-wb-solo-btn:focus-visible, .cwb-wb-resume:focus-visible, .cwb-wb-solo-entry:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 2px; }
      .cwb-wb-feature-side .cwb-wb-solo-btn { padding: 5px 10px; text-align: center; font-size: 10.5px; }
      
      /* 其他分支区：标题条 + 2×2 网格 */
      .cwb-wb-home-section { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 20px 2px 10px; }
      .cwb-wb-home-section-title { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; letter-spacing: .02em; color: var(--cw-ink); }
      .cwb-wb-home-section-title::before { content: ""; display: block; width: 3px; height: 12px; border-radius: 999px; background: var(--cw-clay); }
      .cwb-wb-home-section-note { font-size: 10.5px; line-height: 1.4; color: var(--cw-muted); }
      .cwb-wb-home-grid.is-rest { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; }
      .cwb-wb-branch:not(.is-feature) { min-height: 180px; padding: 17px 18px 14px; gap: 9px; }
      .cwb-wb-branch:not(.is-feature) .cwb-wb-branch-desc { flex: 1 1 auto; }
      .cwb-wb-branch:not(.is-feature) .cwb-wb-branch-foot { margin-top: 1px; }
      
      /* Claude 暖纸主题：其他分支用低饱和暖色区分图标，保持整体克制 */
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch.is-daily .cwb-wb-branch-icon { background: #F8E8D0; border-color: #EBD4B1; color: #8E5410; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch.is-resources .cwb-wb-branch-icon { background: #E8F1E9; border-color: #C7DDCD; color: #2F6A50; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch.is-videos .cwb-wb-branch-icon { background: #E8EFF7; border-color: #C7D6E8; color: #365F8C; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-branch.is-vibe .cwb-wb-branch-icon { background: #EFEAF7; border-color: #D8CDE9; color: #5F4A8A; }
      
      /* 页脚状态：虚线分隔，形成完整收尾 */
      .cwb-wb-home-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--cw-line);
        font-size: 11px; line-height: 1.6; color: var(--cw-muted);
      }
      .cwb-wb-home-foot b { color: var(--cw-ink); font-weight: 650; }
      
      /* 独立窗口条：统一按钮尺寸 */
      .cwb-wb-shell.is-solo .cwb-wb-solo-bar { padding: 8px 14px; background: var(--cw-surface); box-shadow: var(--cw-shadow-sm); }
      .cwb-wb-solo-actions .cwb-wb-solo-btn { padding: 4px 11px; font-size: 11px; }
      
      /* 响应式：总览在中窄容器保留两列，更窄才单列 */
      @container (max-width: 820px) {
        .cwb-wb-home-inner { padding: 22px 20px 52px; }
        .cwb-wb-home-side { align-items: flex-start; width: 100%; padding-top: 0; }
        .cwb-wb-home-grid.is-rest { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @container (max-width: 780px) {
        .cwb-wb-branch.is-feature { flex-wrap: wrap; align-items: flex-start; gap: 13px 15px; padding: 19px 18px 17px; }
        .cwb-wb-feature-main { flex: 1 1 calc(100% - 70px); }
        .cwb-wb-feature-side { flex: 1 1 100%; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; padding-left: 0; }
        .cwb-wb-feature-side .cwb-wb-key { align-self: center; }
        .cwb-wb-feature-open { flex: 1 1 140px; }
        .cwb-wb-feature-side .cwb-wb-solo-btn { align-self: stretch; display: inline-flex; align-items: center; justify-content: center; }
      }
      @container (max-width: 760px) {
        .cwb-wb-home-grid, .cwb-wb-home-grid.is-rest { grid-template-columns: 1fr; }
        .cwb-wb-branch:not(.is-feature) { min-height: 0; }
        .cwb-wb-home-section { margin-top: 17px; }
      }
      @container (max-width: 680px) {
        .cwb-wb-pane .cwb-vibe-page[data-cw-style] .cwb-vibe-inner { padding-top: 16px; }
      }
      @container (max-width: 640px) {
        .cwb-wb-top { padding: 7px 10px; gap: 6px; min-height: 44px; }
        .cwb-wb-home-inner { padding: 16px 14px 44px; }
        .cwb-board[data-cw-style] .cwb-wb-home-title,
        .cwb-board[data-cw-style="claude"] .cwb-wb-home-title { font-size: 26px; }
        .cwb-wb-home-head { gap: 11px; margin-bottom: 14px; }
        .cwb-wb-home-side { gap: 7px; }
        .cwb-wb-home-badges { gap: 5px; }
        .cwb-wb-branch.is-feature { gap: 12px; padding: 16px 15px 14px; border-radius: 16px; }
        .cwb-wb-feature-icon { width: 46px; height: 46px; border-radius: 14px; }
        .cwb-board[data-cw-style] .cwb-wb-feature-main .cwb-wb-branch-name { font-size: 20px; }
        .cwb-wb-feature-main { flex-basis: calc(100% - 62px); }
        .cwb-wb-home-grid, .cwb-wb-home-grid.is-rest { gap: 10px; }
        .cwb-wb-branch:not(.is-feature) { padding: 15px 15px 13px; }
        .cwb-wb-home-section-note { display: none; }
        .cwb-wb-home-foot { font-size: 10.5px; margin-top: 13px; padding-top: 10px; }
        .cwb-wb-solo-entry { padding: 4px 9px; font-size: 10.5px; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         v0.41.0 环形图重绘：SVG 圆角进度环 + 分段环形图 + 图表两列重排
         ══════════════════════════════════════════════════════════════ */
      
      /* 四项 KPI 进度环：SVG 圆角描边取代 conic-gradient + mask 的锯齿与硬边 */
      .cwb-neon-rings { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .cwb-neon-ring-card { padding: 12px 13px; gap: 13px; border-color: rgba(0,229,255,.16); }
      .cwb-neon-ring { width: 88px; height: 88px; }
      .cwb-neon-ring::before { inset: -4px; border: 0; border-radius: 50%; background: radial-gradient(circle, rgba(0,229,255,.10) 0%, rgba(0,229,255,0) 68%); }
      .cwb-neon-ring::after { display: none; }
      .cwb-neon-ring-svg { position: relative; z-index: 1; display: block; width: 100%; height: 100%; overflow: visible; }
      .cwb-neon-ring-orbit { stroke: rgba(0,229,255,.20); stroke-dasharray: 1 5; }
      .cwb-neon-ring-inner { stroke: rgba(255,255,255,.06); }
      .cwb-neon-ring-track { stroke: rgba(255,255,255,.085); }
      .cwb-neon-ring-arc { filter: drop-shadow(0 0 4px var(--c1, #00e5ff)); transition: stroke-dashoffset .65s cubic-bezier(.2,.8,.2,1); }
      .cwb-neon-ring-dot { filter: drop-shadow(0 0 4px #fff); }
      .cwb-neon-ring-center { z-index: 2; }
      .cwb-neon-ring-center b { font-size: 20px; letter-spacing: -.01em; }
      .cwb-neon-ring-center small { margin-top: 2px; font-size: 7.5px; letter-spacing: .14em; opacity: .85; }
      .cwb-neon-ring-card[data-tone="violet"] { --c1: #8b5cf6; }
      .cwb-neon-ring-card[data-tone="cyan"] { --c1: #00e5ff; }
      .cwb-neon-ring-card[data-tone="magenta"] { --c1: #ff2bd6; }
      .cwb-neon-ring-card[data-tone="lime"] { --c1: #c8ff4d; }
      .cwb-neon-ring-card.is-empty .cwb-neon-ring-svg { opacity: .42; filter: grayscale(.35); }
      .cwb-neon-ring-card.is-empty .cwb-neon-ring::before { background: none; }
      .cwb-neon-ring-card.is-empty .cwb-neon-ring-center b { color: #8ea4bd; }
      .cwb-neon-ring-meta { gap: 5px; }
      .cwb-neon-ring-meta b { font-size: 12.5px; }
      .cwb-neon-ring-meta span { font-size: 10px; line-height: 1.5; }
      
      /* 图表区两列重排：柱状图与科目进度并排，配比环形图整行展开 */
      .cwb-viz-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .cwb-neon-card { padding: 14px 15px 13px; }
      .cwb-neon-card-head { margin-bottom: 12px; }
      .cwb-neon-card-head h3 { font-size: 14px; }
      .cwb-neon-bars-card .cwb-neon-plot-area { min-height: 150px; }
      .cwb-neon-hrow-head b { font-size: 12px; }
      .cwb-neon-hrow-meta { font-size: 9.5px; }
      .cwb-neon-donut-card { grid-column: 1 / -1; }
      .cwb-neon-donut-body { flex-direction: row; align-items: center; gap: 24px; }
      .cwb-neon-donut-wrap { width: 148px; height: 148px; margin: 0; flex: none; }
      .cwb-neon-donut-wrap::before, .cwb-neon-donut-wrap::after { display: none; }
      .cwb-neon-donut-svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 0 8px rgba(0,229,255,.18)); }
      .cwb-neon-donut-orbit { stroke: rgba(0,229,255,.22); stroke-dasharray: 1 5; }
      .cwb-neon-donut-track { stroke: rgba(255,255,255,.065); }
      .cwb-neon-donut-seg { transition: opacity .2s ease; }
      .cwb-neon-donut-seg.is-paused { opacity: .36; }
      .cwb-neon-donut-center b { font-size: 27px; }
      .cwb-neon-donut-center small { margin-top: 3px; font-size: 9px; }
      .cwb-neon-donut-legend { flex: 1 1 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px 16px; }
      .cwb-neon-donut-item {
        display: flex; flex-direction: column; align-items: stretch; gap: 6px; min-width: 0;
        padding: 8px 10px; border: 1px solid rgba(0,229,255,.12); border-radius: 5px; background: rgba(2,6,18,.36);
        font-size: 10px; line-height: 1.45; color: #d5e8fb;
      }
      .cwb-neon-donut-item.is-paused { opacity: .78; }
      .cwb-neon-donut-item-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
      .cwb-neon-donut-item .cwb-neon-donut-dot {
        width: 8px; height: 8px; margin: 0; flex: none; border-radius: 50%;
        background: var(--seg, #00e5ff); box-shadow: 0 0 7px var(--seg, #00e5ff);
      }
      .cwb-neon-donut-item b { min-width: 0; flex: 0 1 auto; font-size: 11.5px; font-weight: 600; color: #e3f2ff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cwb-neon-donut-item .cwb-neon-donut-val { margin-left: auto; flex: none; font-size: 9.5px; color: #8fa3ba; white-space: nowrap; }
      .cwb-neon-donut-item.is-paused .cwb-neon-donut-val::after { content: " · 停"; color: #c79a66; }
      .cwb-neon-donut-item .cwb-neon-donut-dot::after,
      .cwb-neon-donut-item .cwb-neon-donut-fill::after { content: none !important; display: none !important; }
      .cwb-neon-donut-item-bar { height: 4px; border-radius: 999px; background: rgba(255,255,255,.07); overflow: hidden; }
      .cwb-neon-donut-item .cwb-neon-donut-fill {
        display: block; margin: 0; height: 100%; min-width: 2px; border-radius: 999px;
        background: var(--seg, #00e5ff); box-shadow: 0 0 8px rgba(0,229,255,.18);
      }
      .cwb-neon-donut-item.is-paused .cwb-neon-donut-fill { opacity: .65; }
      .cwb-neon-donut-card .cwb-neon-note { margin-top: 10px; }
      .cwb-neon-donut-foot { margin-top: 10px; padding-top: 9px; }
      
      /* 响应式：环形图 4→2→1，配比卡保持整行、窄屏环图与图例上下排 */
      @container (max-width: 900px) {
        .cwb-neon-rings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @container (max-width: 820px) {
        .cwb-viz-grid { grid-template-columns: 1fr; }
        .cwb-neon-donut-card { grid-column: auto; }
        .cwb-neon-donut-body { flex-direction: row; align-items: center; gap: 18px; }
        .cwb-neon-donut-wrap { width: 132px; height: 132px; margin: 0; }
        .cwb-neon-donut-legend { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px 10px; }
        .cwb-neon-donut-item { padding: 7px 8px; }
      }
      @container (max-width: 560px) {
        .cwb-neon-donut-body { flex-direction: column; align-items: stretch; gap: 0; }
        .cwb-neon-donut-wrap { width: 140px; height: 140px; margin: 2px auto 14px; }
        .cwb-neon-donut-legend { grid-template-columns: 1fr; }
      }
      @container (max-width: 460px) {
        .cwb-neon-rings { grid-template-columns: 1fr; }
      }
      @media (max-width: 900px) {
        .cwb-neon-rings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 820px) {
        .cwb-viz-grid { grid-template-columns: 1fr; }
        .cwb-neon-donut-card { grid-column: auto; }
        .cwb-neon-donut-body { flex-direction: row; align-items: center; gap: 18px; }
        .cwb-neon-donut-wrap { width: 132px; height: 132px; margin: 0; }
        .cwb-neon-donut-legend { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px 10px; }
        .cwb-neon-donut-item { padding: 7px 8px; }
      }
      @media (max-width: 560px) {
        .cwb-neon-donut-body { flex-direction: column; align-items: stretch; gap: 0; }
        .cwb-neon-donut-wrap { width: 140px; height: 140px; margin: 2px auto 14px; }
        .cwb-neon-donut-legend { grid-template-columns: 1fr; }
      }
      @media (max-width: 460px) {
        .cwb-neon-rings { grid-template-columns: 1fr; }
      }
      
      /* ══════════════════════════════════════════════════════════════
         v0.42.0 固定会话对话框 + 第三种风格 DSH（深海蓝白）+ 顶栏风格快切
         ══════════════════════════════════════════════════════════════ */
      
      /* ── 顶栏风格快切：Claude / ChatGPT / DSH 随时可切 ── */
      .cwb-wb-style {
        flex: none; display: inline-flex; align-items: center; gap: 2px; padding: 2px;
        border: 1px solid var(--cw-line); border-radius: 999px; background: var(--cw-surface-soft);
      }
      .cwb-wb-style-btn {
        border: 0; border-radius: 999px; padding: 4px 8px; background: transparent;
        color: var(--cw-muted); font: 500 10.5px/1.35 var(--cw-font); cursor: pointer; white-space: nowrap;
        transition: background .15s ease, color .15s ease, box-shadow .15s ease;
      }
      .cwb-wb-style-btn:hover { color: var(--cw-ink); }
      .cwb-wb-style-btn.is-on { background: var(--cw-surface); color: var(--cw-clay-deep); font-weight: 700; box-shadow: var(--cw-shadow-sm); }
      .cwb-wb-style-btn:focus-visible { outline: 2px solid var(--cw-clay); outline-offset: 1px; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-style { background: #EADBC7; border-color: #D6BEA2; }
      .cwb-board[data-cw-style="claude"] .cwb-wb-style-btn.is-on { background: #FFFDF8; color: #9B4527; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-style { background: #F4F4F4; border-color: #E5E5E5; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-wb-style-btn.is-on { background: #FFFFFF; color: #0D0D0D; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-style { background: #E7EEFF; border-color: #C7D4FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-style-btn.is-on { background: #FFFFFF; color: #2F4FD8; box-shadow: 0 1px 3px rgba(47,79,216,.18); }
      
      /* ── 固定会话对话框：停靠在工作台底部，不随分支内容滚走 ── */
      .cwb-chatdock {
        flex: none; position: relative; z-index: 6; border-top: 1px solid var(--cw-line);
        background: var(--cw-surface); color: var(--cw-ink);
        box-shadow: 0 -8px 24px rgba(32,45,70,.07);
        font-family: var(--cw-font);
      }
      .cwb-chatdock * { box-sizing: border-box; }
      .cwb-chatdock-bar { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 5px 12px; }
      .cwb-chatdock-id { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 0 1 auto; }
      .cwb-chatdock-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--cw-sage); box-shadow: 0 0 0 3px var(--cw-sage-soft); }
      .cwb-chatdock-dot.is-running { background: var(--cw-clay); box-shadow: 0 0 0 3px var(--cw-clay-soft); }
      .cwb-chatdock-dot.is-off { background: var(--cw-faint); box-shadow: 0 0 0 3px var(--cw-ink-soft); }
      .cwb-chatdock-label { flex: none; font-size: 11px; font-weight: 700; letter-spacing: .02em; color: var(--cw-ink); }
      .cwb-chatdock-session {
        min-width: 0; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        padding: 1px 7px; border-radius: 999px; background: var(--cw-surface-soft); border: 1px solid var(--cw-line);
        font-size: 10px; line-height: 1.45; color: var(--cw-muted);
      }
      .cwb-chatdock-status { flex: none; margin-left: auto; font-size: 10px; line-height: 1.4; color: var(--cw-muted); white-space: nowrap; }
      .cwb-chatdock-ghost, .cwb-chatdock-toggle {
        flex: none; border: 1px solid var(--cw-line); border-radius: 999px; background: transparent;
        color: var(--cw-muted); font: inherit; font-size: 10px; line-height: 1.3; padding: 3px 8px; cursor: pointer; white-space: nowrap;
        transition: background .15s ease, border-color .15s ease, color .15s ease;
      }
      .cwb-chatdock-ghost { color: var(--cw-clay-deep); border-color: var(--cw-clay-line); background: var(--cw-clay-soft); }
      .cwb-chatdock-toggle:hover, .cwb-chatdock-ghost:hover { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-chatdock-ghost:focus-visible, .cwb-chatdock-toggle:focus-visible, .cwb-chatdock-chip:focus-visible, .cwb-chatdock-send:focus-visible {
        outline: 2px solid var(--cw-clay); outline-offset: 1px;
      }
      .cwb-chatdock-body { display: flex; flex-direction: column; gap: 6px; padding: 0 12px 9px; }
      .cwb-chatdock-quick { display: flex; align-items: center; gap: 5px; overflow-x: auto; padding-bottom: 1px; scrollbar-width: none; }
      .cwb-chatdock-quick::-webkit-scrollbar { display: none; }
      .cwb-chatdock-chip {
        flex: none; border: 1px solid var(--cw-line); border-radius: 999px; padding: 3px 9px;
        background: var(--cw-surface-soft); color: var(--cw-muted); font: inherit; font-size: 10px; line-height: 1.35;
        cursor: pointer; white-space: nowrap; transition: background .15s ease, border-color .15s ease, color .15s ease;
      }
      .cwb-chatdock-chip:hover { border-color: var(--cw-clay-line); background: var(--cw-clay-soft); color: var(--cw-clay-deep); }
      .cwb-chatdock-compose { display: flex; align-items: flex-end; gap: 7px; }
      .cwb-chatdock-input {
        flex: 1 1 auto; min-width: 0; min-height: 42px; max-height: 116px; resize: none;
        border: 1px solid var(--cw-line-strong); border-radius: 12px; padding: 9px 11px;
        background: var(--cw-surface); color: var(--cw-ink); font: inherit; font-size: 12px; line-height: 1.55;
        outline: 0; box-shadow: var(--cw-shadow-sm); transition: border-color .15s ease, box-shadow .15s ease;
      }
      .cwb-chatdock-input:focus { border-color: var(--cw-clay); box-shadow: 0 0 0 3px var(--cw-clay-soft); }
      .cwb-chatdock-input::placeholder { color: var(--cw-faint); opacity: 1; }
      .cwb-chatdock-send {
        flex: none; height: 36px; padding: 0 15px; border: 1px solid var(--cw-clay); border-radius: 11px;
        background: var(--cw-clay); color: #FFFFFF; font: inherit; font-size: 11.5px; font-weight: 650; line-height: 1;
        cursor: pointer; box-shadow: 0 3px 10px rgba(77,107,254,.18); transition: filter .15s ease, transform .15s ease;
      }
      .cwb-chatdock-send:hover:not(:disabled) { filter: brightness(.95); transform: translateY(-1px); }
      .cwb-chatdock-send:disabled { opacity: .42; cursor: default; box-shadow: none; transform: none; }
      .cwb-chatdock-notice { font-size: 10px; line-height: 1.45; padding: 3px 8px; border-radius: 6px; background: var(--cw-surface-soft); color: var(--cw-muted); }
      .cwb-chatdock-notice.is-ok { background: var(--cw-sage-soft); color: var(--cw-sage); }
      .cwb-chatdock-notice.is-error { background: var(--cw-red-soft); color: var(--cw-red); }
      .cwb-chatdock.is-collapsed .cwb-chatdock-bar { padding-bottom: 6px; }
      .cwb-chatdock.is-collapsed .cwb-chatdock-session { max-width: 180px; }
      
      /* 对话框随三套风格分别着色 */
      .cwb-board[data-cw-style="claude"] .cwb-chatdock { background: #FFFDF8; border-top-color: #E2D1BC; }
      .cwb-board[data-cw-style="claude"] .cwb-chatdock-send { background: #C05A36; border-color: #C05A36; box-shadow: 0 3px 10px rgba(192,90,54,.20); }
      .cwb-board[data-cw-style="claude"] .cwb-chatdock-input { background: #FFFDF8; border-color: #D9C6AF; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chatdock { background: #FFFFFF; border-top-color: #E5E5E5; box-shadow: 0 -4px 16px rgba(0,0,0,.04); }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chatdock-send { background: #0D0D0D; border-color: #0D0D0D; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chatdock-input { border-color: #D4D4D4; border-radius: 10px; box-shadow: none; }
      .cwb-board[data-cw-style="chatgpt"] .cwb-chatdock-toggle { border-radius: 8px; }
      
      /* ── DSH 风格：深海蓝白、科技蓝强调、清透层次、干净无衬线 ── */
      .cwb-board[data-cw-style="dsh"], .cwb-vibe-page[data-cw-style="dsh"] {
        --cw-paper: #F4F7FC;
        --cw-paper-deep: #E8EEF9;
        --cw-surface: #FFFFFF;
        --cw-surface-soft: #F1F5FD;
        --cw-ink: #101C35;
        --cw-ink-2: #2C3E5C;
        --cw-muted: #5F7190;
        --cw-faint: #8C9BB4;
        --cw-line: #DDE7F6;
        --cw-line-strong: #C6D6EF;
        --cw-clay: #4D6BFE;
        --cw-clay-deep: #2F4FD8;
        --cw-clay-soft: #EBF0FF;
        --cw-clay-line: #C7D4FF;
        --cw-sage: #168A6E;
        --cw-sage-soft: #E6F7F2;
        --cw-amber: #B26A0A;
        --cw-amber-soft: #FFF5E4;
        --cw-red: #D93A3A;
        --cw-red-soft: #FEF0F0;
        --cw-ink-soft: #E9EFF9;
        --cw-shadow-sm: 0 1px 2px rgba(32,64,130,.05);
        --cw-shadow-md: 0 2px 4px rgba(32,64,130,.05), 0 10px 28px rgba(45,89,180,.09);
        --cw-font: "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
        --cw-serif: "Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif;
        background: radial-gradient(900px 420px at 100% -10%, rgba(77,107,254,.10) 0%, rgba(77,107,254,0) 62%), #F4F7FC;
        color: #101C35;
        scrollbar-color: #BFCDE6 transparent;
      }
      .cwb-board[data-cw-style="dsh"] ::selection, .cwb-vibe-page[data-cw-style="dsh"] ::selection { background: rgba(77,107,254,.16); color: #101C35; }
      .cwb-board[data-cw-style="dsh"] ::-webkit-scrollbar-thumb, .cwb-vibe-page[data-cw-style="dsh"] ::-webkit-scrollbar-thumb { background: #BFCDE6; }
      .cwb-board[data-cw-style="dsh"] .cwb-board-inner { max-width: 1060px; padding: 24px 28px 52px; }
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-vibe-inner { max-width: 1030px; padding: 24px 28px 56px; }
      .cwb-board[data-cw-style="dsh"] .cwb-board-head { border-bottom-color: #DDE7F6; padding-bottom: 15px; }
      .cwb-board[data-cw-style="dsh"] .cwb-board-title { font-family: var(--cw-font); font-weight: 720; letter-spacing: -.025em; }
      .cwb-board[data-cw-style="dsh"] .cwb-board-sub { color: #5F7190; font-size: 13px; }
      .cwb-board[data-cw-style="dsh"] .cwb-card,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-card {
        border-color: #DDE7F6; border-radius: 14px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(32,64,130,.04);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-card-title, .cwb-vibe-page[data-cw-style="dsh"] .cwb-card-title { font-weight: 680; letter-spacing: -.01em; }
      .cwb-board[data-cw-style="dsh"] .cwb-btn {
        border-color: #C6D6EF; border-radius: 10px; background: #FFFFFF; color: #101C35; box-shadow: none;
      }
      .cwb-board[data-cw-style="dsh"] .cwb-btn:hover { background: #F1F5FD; border-color: #AFC3E6; }
      .cwb-board[data-cw-style="dsh"] .cwb-btn.primary,
      .cwb-board[data-cw-style="dsh"] .cwb-btn-immersive {
        border-color: #4D6BFE; background: linear-gradient(180deg, #5B78FF, #4562F2); color: #FFFFFF;
        box-shadow: 0 4px 12px rgba(77,107,254,.22);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-btn.primary:hover,
      .cwb-board[data-cw-style="dsh"] .cwb-btn-immersive:hover { background: linear-gradient(180deg, #526FF7, #3E5AE8); }
      .cwb-board[data-cw-style="dsh"] .cwb-mini,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-mini { border-color: #C6D6EF; background: #FFFFFF; color: #2C3E5C; box-shadow: none; }
      .cwb-board[data-cw-style="dsh"] .cwb-mini:hover,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-mini:hover { background: #F1F5FD; border-color: #AFC3E6; color: #101C35; }
      .cwb-board[data-cw-style="dsh"] .cwb-mini.primary { border-color: #C7D4FF; background: #EBF0FF; color: #2F4FD8; }
      .cwb-board[data-cw-style="dsh"] .cwb-chip,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-chip { border-color: #DDE7F6; background: #F7FAFF; color: #5F7190; }
      .cwb-board[data-cw-style="dsh"] .cwb-chip:hover,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-chip:hover { background: #EBF0FF; color: #2F4FD8; border-color: #C7D4FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-chip.active,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-chip.active { border-color: #4D6BFE; background: #4D6BFE; color: #FFFFFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-tag { border-color: #DDE7F6; background: #F1F5FD; color: #506484; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag.blue { border-color: #C7D4FF; background: #EBF0FF; color: #2F4FD8; }
      .cwb-board[data-cw-style="dsh"] .cwb-style-switch,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-style-switch { border-color: #C7D4FF; background: #E7EEFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-style-switch button.is-on,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-style-switch button.is-on { background: #FFFFFF; color: #2F4FD8; box-shadow: 0 1px 3px rgba(47,79,216,.18); }
      .cwb-board[data-cw-style="dsh"] .cwb-style-switch button:focus-visible,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-style-switch button:focus-visible { outline-color: rgba(77,107,254,.65); }
      .cwb-board[data-cw-style="dsh"] .cwb-row,
      .cwb-board[data-cw-style="dsh"] .cwb-subject,
      .cwb-board[data-cw-style="dsh"] .cwb-plan,
      .cwb-board[data-cw-style="dsh"] .cwb-note,
      .cwb-board[data-cw-style="dsh"] .cwb-note-button,
      .cwb-board[data-cw-style="dsh"] .cwb-resource-doc-row,
      .cwb-board[data-cw-style="dsh"] .cwb-rl-doc-row,
      .cwb-board[data-cw-style="dsh"] .cwb-explain-list { border-color: #E4ECF8; }
      .cwb-board[data-cw-style="dsh"] .cwb-empty,
      .cwb-vibe-page[data-cw-style="dsh"] .cwb-empty { border-color: #C6D6EF; border-radius: 12px; background: #F7FAFF; color: #5F7190; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag.green { border-color: #BDE6DC; background: #E6F7F2; color: #157A69; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag.amber { border-color: #F3D9B8; background: #FFF5E4; color: #9A4A0B; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag.red { border-color: #F5C7C2; background: #FEF0F0; color: #B42318; }
      .cwb-board[data-cw-style="dsh"] .cwb-tag.purple,
      .cwb-board[data-cw-style="dsh"] .cwb-tag.violet { border-color: #D9D6FF; background: #F0EFFF; color: #4F46B8; }
      .cwb-board[data-cw-style="dsh"] .cwb-btn:focus-visible,
      .cwb-board[data-cw-style="dsh"] .cwb-mini:focus-visible,
      .cwb-board[data-cw-style="dsh"] .cwb-chip:focus-visible { outline-color: rgba(77,107,254,.6); }
      
      /* DSH 工作台专属 */
      .cwb-board[data-cw-style="dsh"] .cwb-wb-top { background: rgba(250,252,255,.92); border-bottom-color: #DDE7F6; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-brand-mark { background: linear-gradient(135deg, #5B7CFF, #3F5EF0); box-shadow: 0 4px 12px rgba(77,107,254,.28); }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-brand-label { font-weight: 720; letter-spacing: .01em; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-tab.is-active { background: #E9EFFF; border-color: #C7D4FF; color: #2F4FD8; box-shadow: 0 1px 3px rgba(47,79,216,.10); }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch {
        border-color: #DDE7F6; border-radius: 14px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(32,64,130,.04);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch:hover,
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch:focus-visible { border-color: #AFC3E6; box-shadow: 0 8px 24px rgba(45,89,180,.10); }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-feature {
        border-color: #C7D4FF; border-radius: 18px;
        background: radial-gradient(520px 210px at 100% 0%, #E9EFFF 0%, rgba(233,239,255,0) 70%), #FFFFFF;
      }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-feature::after {
        border-color: #C7D4FF; opacity: .7; box-shadow: 0 0 0 28px rgba(77,107,254,.05), 0 0 0 56px rgba(77,107,254,.03);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-feature-icon { background: linear-gradient(135deg, #5B7CFF, #3F5EF0); box-shadow: 0 7px 18px rgba(77,107,254,.25); }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-feature-open {
        background: linear-gradient(180deg, #5B78FF, #4562F2); border-color: #4D6BFE; box-shadow: 0 4px 12px rgba(77,107,254,.22);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-resume {
        border-color: #C7D4FF; color: #2F4FD8; box-shadow: 0 2px 8px rgba(77,107,254,.10);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-resume:hover { background: #E9EFFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-solo-entry { border-color: #C7D4FF; background: #EBF0FF; color: #2F4FD8; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-solo-entry:hover { background: #E0E8FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-daily .cwb-wb-branch-icon { background: #EAF3FF; border-color: #C9DDF8; color: #2563B8; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-resources .cwb-wb-branch-icon { background: #E6F8F3; border-color: #BDE6DC; color: #157A69; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-videos .cwb-wb-branch-icon { background: #EEF0FF; border-color: #D3D8FF; color: #4A52C8; }
      .cwb-board[data-cw-style="dsh"] .cwb-wb-branch.is-vibe .cwb-wb-branch-icon { background: #E8F7FB; border-color: #C2E4EF; color: #16718C; }
      .cwb-board[data-cw-style="dsh"] .cwb-chatdock {
        background: linear-gradient(180deg, rgba(255,255,255,.99), rgba(246,249,255,.99));
        border-top-color: #C7D4FF; box-shadow: 0 -8px 26px rgba(45,89,180,.10);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-chatdock-send {
        background: linear-gradient(180deg, #5B78FF, #4562F2); border-color: #4D6BFE; box-shadow: 0 3px 10px rgba(77,107,254,.25);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-chatdock-input { border-color: #C6D6EF; background: #FBFDFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-chatdock-session { border-color: #D3DFF7; background: #F4F8FF; color: #40557A; }
      .cwb-board[data-cw-style="dsh"] .cwb-chatdock-chip:hover { border-color: #C7D4FF; background: #EBF0FF; color: #2F4FD8; }
      
      /* DSH 看板：把暖色遗留面统一收进蓝白体系 */
      .cwb-board[data-cw-style="dsh"] .cwb-hero {
        border-color: #C7D4FF;
        background: radial-gradient(600px 220px at 100% 0%, #E9EFFF 0%, rgba(233,239,255,0) 72%), linear-gradient(135deg, #FFFFFF 0%, #F7FAFF 100%);
        box-shadow: 0 2px 4px rgba(32,64,130,.04), 0 10px 28px rgba(45,89,180,.08);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-hero-exam { border-left-color: #DDE7F6; }
      .cwb-board[data-cw-style="dsh"] .cwb-hero-exam b { color: #4D6BFE; }
      .cwb-board[data-cw-style="dsh"] .cwb-kpi { border-color: #DDE7F6; box-shadow: 0 1px 2px rgba(32,64,130,.04); }
      .cwb-board[data-cw-style="dsh"] .cwb-modebar { border-color: #DDE7F6; background: #FFFFFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-mode-seg { border-color: #C7D4FF; background: #EBF0FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-mode-seg button:hover { background: rgba(255,255,255,.72); color: #101C35; }
      .cwb-board[data-cw-style="dsh"] .cwb-mode-seg button.is-on { background: #FFFFFF; color: #2F4FD8; box-shadow: 0 1px 3px rgba(47,79,216,.16); }
      .cwb-board[data-cw-style="dsh"] .cwb-quicknav {
        background: linear-gradient(180deg, rgba(244,247,252,.98) 0%, rgba(244,247,252,.92) 76%, rgba(244,247,252,0) 100%);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-quicknav-chip:hover { background: #E7EEFF; color: #2F4FD8; }
      .cwb-board[data-cw-style="dsh"] .cwb-quicknav-chip.is-active {
        background: #4D6BFE; border-color: #4D6BFE; color: #FFFFFF; box-shadow: 0 2px 8px rgba(77,107,254,.25);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-quicknav-progress { background: #DDE7F6; }
      .cwb-board[data-cw-style="dsh"] .cwb-quicknav-progress i { background: linear-gradient(90deg, #4D6BFE, #38BDF8); }
      .cwb-board[data-cw-style="dsh"] .cwb-bar { background: #E7EEFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-bar.green > i { background: #1E9E7A; }
      .cwb-board[data-cw-style="dsh"] .cwb-bar.amber > i { background: #D99A2B; }
      .cwb-board[data-cw-style="dsh"] .cwb-bar.red > i { background: #D9534F; }
      .cwb-board[data-cw-style="dsh"] .cwb-bar.paused > i { background: #B9C8E2; }
      .cwb-board[data-cw-style="dsh"] .cwb-heat-cell,
      .cwb-board[data-cw-style="dsh"] .cwb-heat-legend i { background: #E7EEFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-heat-cell.lv1,
      .cwb-board[data-cw-style="dsh"] .cwb-heat-legend i.lv1 { background: #C7D8FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-heat-cell.lv2,
      .cwb-board[data-cw-style="dsh"] .cwb-heat-legend i.lv2 { background: #93AEFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-heat-cell.lv3,
      .cwb-board[data-cw-style="dsh"] .cwb-heat-legend i.lv3 { background: #4D6BFE; }
      .cwb-board[data-cw-style="dsh"] .cwb-subject { border-bottom-color: #E7EEF9; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan { border-bottom-color: #E7EEF9; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan.is-on { border-color: #C7D4FF; background: #F4F8FF; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-cap { border-color: #DDE7F6; background: #F7FAFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-cap-bar { background: #E7EEFF; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-cap-bar i { background: linear-gradient(90deg, #4D6BFE, #38BDF8); }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-switch { border-color: #C6D6EF; background: #C6D6EF; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-switch[aria-checked="true"] { background: #4D6BFE; border-color: #4D6BFE; }
      .cwb-board[data-cw-style="dsh"] .cwb-plan-empty { border-color: #C7D4FF; background: #F1F5FD; color: #40557A; }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor {
        border-color: #DDE7F6; background: linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 100%);
        box-shadow: 0 1px 2px rgba(32,64,130,.04), 0 12px 32px rgba(45,89,180,.07);
      }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-eyebrow { color: #2F4FD8; }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-input { background: #F4F8FF; border-color: #D3DFF7; }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-actions .cwb-btn { border-color: #C6D6EF; background: #FFFFFF; color: #2C3E5C; }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-actions .cwb-btn:hover { background: #F1F5FD; border-color: #AFC3E6; color: #101C35; }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-actions .cwb-btn.primary {
        background: linear-gradient(180deg, #5B78FF, #4562F2); border-color: #4D6BFE; color: #FFFFFF;
      }
      .cwb-board[data-cw-style="dsh"] .cwb-tutor-weak { border-top-color: #E7EEF9; }
      .cwb-board[data-cw-style="dsh"] .cwb-weak-row { border-bottom-color: #EDF2FB; }
      .cwb-board[data-cw-style="dsh"] .cwb-explain-last { border-color: #BDE6DC; background: #E6F7F2; }
      .cwb-board[data-cw-style="dsh"] .cwb-explain-list { border-top-color: #E7EEF9; }
      .cwb-board[data-cw-style="dsh"] .cwb-explain-item { border-bottom-color: #EDF2FB; }
      
      /* 响应式：窄容器下压缩对话框与顶栏风格切换 */
      @container (max-width: 720px) {
        .cwb-wb-style-btn { padding: 4px 6px; font-size: 10px; }
        .cwb-chatdock-session { max-width: 150px; }
      }
      @container (max-width: 580px) {
        .cwb-chatdock-status { display: none; }
        .cwb-chatdock-session { max-width: 126px; }
        .cwb-chatdock-bar { padding: 5px 9px; gap: 5px; }
        .cwb-chatdock-body { padding: 0 9px 8px; }
        .cwb-chatdock-input { padding: 8px 9px; font-size: 11.5px; }
        .cwb-chatdock-send { padding: 0 12px; height: 34px; }
        .cwb-wb-style-btn { padding: 4px 5px; font-size: 9.5px; }
      }
      @media (max-width: 640px) {
        .cwb-wb-style-btn { padding: 4px 6px; font-size: 10px; }
        .cwb-chatdock-status { display: none; }
        .cwb-chatdock-session { max-width: 126px; }
        .cwb-chatdock-bar { padding: 5px 9px; gap: 5px; }
        .cwb-chatdock-body { padding: 0 9px 8px; }
        .cwb-chatdock-send { padding: 0 12px; height: 34px; }
      }
      
    `;

    function useSnapshot(form) {
      return useSyncExternalStore(
        (listener) => form.subscribe(listener),
        () => form.getSnapshot(),
        () => form.getSnapshot(),
      );
    }

    function ToggleRow(props) {
      const form = props.form;
      const reportError = props.reportError;
      const feature = props.feature;
      const snap = useSnapshot(form);
      const ready = snap.status === "ready";
      const writable = ready && snap.writable !== false;
      const on = !!(snap.value && snap.value[feature.id] === true);
      return react.createElement("div", { className: "cwb-row" },
        react.createElement("div", { className: "cwb-main" },
          react.createElement("div", { className: "cwb-name" },
            feature.label,
            react.createElement("span", { className: "cwb-kind" }, feature.kind),
          ),
          react.createElement("div", { className: "cwb-hint" }, feature.hint),
        ),
        react.createElement("button", {
          className: "cwb-switch",
          role: "switch",
          "aria-checked": on,
          disabled: !writable,
          title: writable ? (on ? "点击关闭" : "点击打开") : "设置未就绪，可点右上角「重新加载」",
          onClick: () => {
            reportError(null);
            const next = !(form.getSnapshot().value && form.getSnapshot().value[feature.id] === true);
            void form.set(feature.id, next).then((ok) => {
              if (!ok) reportError(`「${feature.label}」写入失败：宿主拒绝了这次改动，点右上角「重新加载」后重试。`);
            });
          },
        }),
      );
    }

    function Section(props) {
      const form = props.form;
      const describe = props.describe;
      const snap = useSnapshot(form);
      const [error, setError] = useState(null);
      const [busy, setBusy] = useState(false);

      const statusText =
        snap.status === "ready" ? null :
        snap.status === "unavailable" ? "（当前配置里没有本插件条目，检查 DSH 是否已重启加载插件）" :
        "（正在读取配置…）";
      const writable = snap.status === "ready" && snap.writable !== false;
      const value = snap.value || {};
      const onCount = FEATURES.filter((f) => value[f.id] === true).length;

      const setAll = async (target) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        let failed = 0;
        for (const f of FEATURES) {
          if ((value[f.id] === true) === target) continue;
          try {
            const ok = await form.set(f.id, target);
            if (!ok) failed += 1;
          } catch {
            failed += 1;
          }
        }
        if (failed) setError(`有 ${failed} 项写入失败：点「重新加载」后再试；仍失败就完全退出 DSH 重启。`);
        setBusy(false);
      };

      return react.createElement("div", { className: "cwb-settings" },
        react.createElement("div", { className: "cwb-head" },
          react.createElement("span", { className: "cwb-title" }, "学习工作台 · 功能开关"),
          react.createElement("span", { className: "cwb-sub" }, "dsh-control-workbench"),
          react.createElement("span", { className: "cwb-count" }, `开启 ${onCount}/${FEATURES.length}`),
          react.createElement("button", {
            className: "cwb-bulk",
            disabled: !writable || busy,
            onClick: () => { void setAll(true); },
            title: `把 ${FEATURES.length} 个开关全部打开`,
          }, "全部打开"),
          react.createElement("button", {
            className: "cwb-bulk",
            disabled: !writable || busy,
            onClick: () => { void setAll(false); },
            title: `把 ${FEATURES.length} 个开关全部关闭`,
          }, "全部关闭"),
          react.createElement("button", {
            className: "cwb-reload",
            onClick: () => {
              setError(null);
              void describe.load().catch(() => setError("重新加载配置失败，请完全退出 DSH 后重启。"));
            },
          }, "重新加载"),
        ),
        react.createElement("div", { className: "cwb-note" },
          "技能开关=硬开关（重启 DSH 后生效）；行为开关=软开关（人设按 05-工具\\插件开关.yaml 遵守）。" +
          "命令行等效操作：node 05-工具\\toggle_workbench.mjs list | on <id> | off <id> | master on|off"),
        statusText ? react.createElement("div", { className: "cwb-note" }, statusText) : null,
        error ? react.createElement("div", { className: "cwb-error" }, error) : null,
        FEATURES.map((f) => react.createElement(ToggleRow, {
          key: f.id, form: form, feature: f, reportError: setError,
        })),
      );
    }

    /* ── 学习看板：DSH 右侧栏「学习工作台」标签页 ─────────────────────── */

    const h = react.createElement;
    const DASH_URL = "api/control-workbench/status";
    const MODE_URL = "api/control-workbench/mode";
    const SUBJECT_URL = "api/control-workbench/subjects";
    const PLAN_URL = "api/control-workbench/plans";
    const LEDGER_URL = "api/control-workbench/ledger";
    const WRONG_BOOK_SAVE_URL = "api/control-workbench/wrong-book";
    const NOTES_URL = "api/control-workbench/notes";
    const NOTE_CONTENT_URL = "api/control-workbench/note-content";
    const IMPORT_URL = "api/control-workbench/import";
    const ASSET_URL = "api/control-workbench/asset";
    const RESOURCES_URL = "api/control-workbench/resources";
    const RESOURCE_URL = "api/control-workbench/resource";
    const EXPLAIN_URL = "api/control-workbench/explain";
    const VIDEOS_URL = "api/control-workbench/videos";
    const VIDEO_IMPORT_URL = "api/control-workbench/video-import";
    const VIDEO_SUBTITLE_URL = "api/control-workbench/video-subtitle";
    const VIBE_URL = "api/control-workbench/vibe-lessons";
    const VIBE_PROGRESS_KEY = "dsh-control-workbench.vibe.v1";
    const TAB_ID = "dsh-control-workbench/dashboard";
    const TAB_KIND = "control-dashboard";
    const TAB_ID_DAILY = "dsh-control-workbench/daily";
    const TAB_KIND_DAILY = "control-daily";
    const TAB_ID_RESOURCES = "dsh-control-workbench/resources";
    const TAB_KIND_RESOURCES = "control-resources";
    const TAB_ID_VIDEOS = "dsh-control-workbench/videos";
    const TAB_KIND_VIDEOS = "control-videos";
    const TAB_ID_VIBE = "dsh-control-workbench/vibe";
    const TAB_KIND_VIBE = "control-vibe";

    function fmtTime(iso) {
      if (!iso) return "未知";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      const p = (x) => String(x).padStart(2, "0");
      return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    }

    function videoClock(value) {
      const total = Math.max(0, Math.floor(Number(value) || 0));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      const p = (x) => String(x).padStart(2, "0");
      return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
    }

    function videoStampSeconds(text) {
      const parts = String(text || "").replace(/[\[\]]/g, "").split(":").map((part) => Number(part));
      if (!parts.length || parts.some((part) => !Number.isFinite(part) || part < 0)) return 0;
      return parts.reduce((total, part) => total * 60 + part, 0);
    }

    function videoPercent(video) {
      const history = video && video.history ? video.history : null;
      if (!history) return 0;
      if (Number.isFinite(Number(history.percent))) return Math.max(0, Math.min(100, Number(history.percent)));
      const duration = Number(history.duration) || 0;
      return duration > 0 ? Math.min(100, Math.round((Number(history.position) || 0) / duration * 1000) / 10) : 0;
    }

    const VIDEO_PREFS = {
      rate: "dsh-control-workbench.video.rate",
      loop: "dsh-control-workbench.video.loop",
      next: "dsh-control-workbench.video.next",
      background: "dsh-control-workbench.video.background",
      fav: "dsh-control-workbench.video.favorites.v1",
    };
    function readVideoFavorites() {
      try {
        const raw = JSON.parse(window.localStorage.getItem(VIDEO_PREFS.fav) || "[]");
        return Array.isArray(raw) ? raw.filter((id) => typeof id === "string" && id) : [];
      } catch {
        return [];
      }
    }

    function readVideoPref(key, fallback) {
      try {
        const value = window.localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch {
        return fallback;
      }
    }

    function writeVideoPref(key, value) {
      try { window.localStorage.setItem(key, String(value)); } catch { /* 无 localStorage 时只在本轮生效 */ }
    }

    function srtToVtt(text) {
      let value = String(text || "").replace(/\r/g, "").replace(/^\uFEFF/, "");
      if (!value.trim()) return "";
      if (!/^\s*WEBVTT\b/i.test(value)) {
        value = value.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
        value = `WEBVTT\n\n${value.trim()}\n`;
      }
      return value;
    }

    const VIDEO_BG_START = "dsh-control-workbench:video-background-start";
    const VIDEO_BG_STOP = "dsh-control-workbench:video-background-stop";
    const VIDEO_BG_EXPAND = "dsh-control-workbench:video-background-expand";
    const VIDEO_BG_CLOSED = "dsh-control-workbench:video-background-closed";
    const VIDEO_BG_PENDING = "dsh-control-workbench.video.background.pending";

    function isBilibiliVideoUrl(raw) {
      return /^https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(?:BV[0-9A-Za-z]+|av\d+)/i.test(String(raw || ""));
    }

    function videoSourceLabel(video) {
      if (!video || video.source !== "url") return "本地视频";
      return isBilibiliVideoUrl(video.url) ? "B 站课程" : "在线链接";
    }

    function VideoBackgroundPlayer() {
      const [session, setSession] = react.useState(null);
      const [playing, setPlaying] = react.useState(false);
      const [time, setTime] = react.useState(0);
      const [duration, setDuration] = react.useState(0);
      const [loading, setLoading] = react.useState(false);
      const [error, setError] = react.useState("");
      const audioRef = react.useRef(null);
      const blobRef = react.useRef("");
      const sessionRef = react.useRef(null);
      const lastSaveRef = react.useRef(0);

      react.useEffect(() => { sessionRef.current = session; }, [session]);

      const cleanupAudio = react.useCallback(() => {
        const audio = audioRef.current;
        if (audio) {
          try { audio.pause(); } catch { /* 已卸载 */ }
          try { audio.removeAttribute("src"); audio.load(); } catch { /* 部分浏览器不允许 */ }
        }
        if (blobRef.current) {
          try { URL.revokeObjectURL(blobRef.current); } catch { /* 已释放 */ }
          blobRef.current = "";
        }
      }, []);

      const saveHistory = react.useCallback((force) => {
        const current = sessionRef.current;
        const audio = audioRef.current;
        if (!current || !audio || !Number.isFinite(audio.currentTime)) return;
        const now = Date.now();
        if (!force && now - lastSaveRef.current < 8000) return;
        lastSaveRef.current = now;
        const position = Math.max(0, Number(audio.currentTime) || 0);
        const total = Number(audio.duration) || Number(current.duration) || 0;
        void fetch(new URL(VIDEOS_URL, document.baseURI).href, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "history", id: current.id, position, duration: total, start: false }),
        }).catch(() => {});
      }, []);

      react.useEffect(() => {
        const onStart = (event) => {
          const detail = (event && event.detail) || {};
          if (!detail.id) return;
          cleanupAudio();
          const next = {
            id: detail.id,
            title: detail.title || "未命名网课",
            category: detail.category || "未分类",
            src: detail.src || "",
            streamUrl: detail.streamUrl || "",
            local: Boolean(detail.local),
            time: Math.max(0, Number(detail.time) || 0),
            duration: Math.max(0, Number(detail.duration) || 0),
            rate: Math.max(0.25, Number(detail.rate) || 1),
            loop: Boolean(detail.loop),
            muted: Boolean(detail.muted),
            playing: Boolean(detail.playing),
          };
          setSession(next);
          setTime(next.time);
          setDuration(next.duration);
          setPlaying(false);
          setError("");
          setLoading(true);
          void (async () => {
            let src = next.src;
            try {
              if (next.local && next.streamUrl) {
                const res = await fetch(next.streamUrl, { credentials: "include", cache: "no-store" });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();
                src = URL.createObjectURL(blob);
                blobRef.current = src;
              }
              if (!src) throw new Error("没有可播放的视频地址");
              setSession((prev) => (prev && prev.id === next.id ? { ...prev, src } : prev));
              setLoading(false);
            } catch (err) {
              setLoading(false);
              setError(err && err.message ? err.message : String(err));
            }
          })();
        };
        const onStop = () => {
          saveHistory(true);
          cleanupAudio();
          setSession(null);
          setPlaying(false);
        };
        const onClosed = () => {
          saveHistory(true);
          cleanupAudio();
          setSession(null);
          setPlaying(false);
        };
        window.addEventListener(VIDEO_BG_START, onStart);
        window.addEventListener(VIDEO_BG_STOP, onStop);
        window.addEventListener(VIDEO_BG_CLOSED, onClosed);
        return () => {
          window.removeEventListener(VIDEO_BG_START, onStart);
          window.removeEventListener(VIDEO_BG_STOP, onStop);
          window.removeEventListener(VIDEO_BG_CLOSED, onClosed);
          cleanupAudio();
        };
      }, [cleanupAudio, saveHistory]);

      react.useEffect(() => {
        const audio = audioRef.current;
        if (!audio || !session || !session.src) return undefined;
        audio.src = session.src;
        audio.currentTime = Math.max(0, Number(session.time) || 0);
        audio.playbackRate = Number(session.rate) || 1;
        audio.loop = Boolean(session.loop);
        audio.muted = Boolean(session.muted);
        const onTime = () => {
          setTime(audio.currentTime);
          if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
          setPlaying(!audio.paused);
          saveHistory(false);
        };
        const onPlay = () => setPlaying(true);
        const onPause = () => { setPlaying(false); saveHistory(true); };
        const onEnded = () => { setPlaying(false); saveHistory(true); };
        const onError = () => setError("后台音频播放失败，请回到播放器继续");
        audio.addEventListener("timeupdate", onTime);
        audio.addEventListener("play", onPlay);
        audio.addEventListener("pause", onPause);
        audio.addEventListener("ended", onEnded);
        audio.addEventListener("error", onError);
        if (session.playing) {
          void audio.play().catch((err) => setError(err && err.message ? err.message : "自动播放被浏览器拦截"));
        }
        return () => {
          audio.removeEventListener("timeupdate", onTime);
          audio.removeEventListener("play", onPlay);
          audio.removeEventListener("pause", onPause);
          audio.removeEventListener("ended", onEnded);
          audio.removeEventListener("error", onError);
        };
      }, [session && session.id, session && session.src, saveHistory]);

      if (!session) return null;
      const percent = duration > 0 ? Math.max(0, Math.min(100, time / duration * 100)) : 0;
      const toggle = () => {
        const audio = audioRef.current;
        if (!audio) return;
        if (audio.paused) void audio.play().catch((err) => setError(err && err.message ? err.message : "播放失败"));
        else audio.pause();
      };
      const expand = () => {
        const audio = audioRef.current;
        const detail = {
          id: session.id,
          time: Math.max(0, Number(audio && audio.currentTime) || time || session.time),
          rate: Number(audio && audio.playbackRate) || session.rate,
          loop: Boolean(audio && audio.loop),
        };
        try { window.sessionStorage.setItem(VIDEO_BG_PENDING, JSON.stringify(detail)); } catch { /* 无 sessionStorage */ }
        try {
          const tab = Array.from(document.querySelectorAll("[data-sidebar-right-tab]"))
            .find((item) => item.textContent.trim() === "网课");
          if (tab) tab.click();
        } catch { /* 侧栏未打开时只发事件 */ }
        window.dispatchEvent(new CustomEvent(VIDEO_BG_EXPAND, { detail }));
        setError("正在切回播放器…");
      };
      const close = () => {
        saveHistory(true);
        cleanupAudio();
        setSession(null);
        setPlaying(false);
        window.dispatchEvent(new CustomEvent(VIDEO_BG_CLOSED, { detail: { id: session.id } }));
      };

      return h("div", { className: "cwb-bg-player", role: "region", "aria-label": "网课后台播放" },
        h("audio", { ref: audioRef, preload: "auto" }),
        h("div", { className: "cwb-bg-head" },
          h("span", { className: "cwb-bg-badge" }, "后台"),
          h("b", null, session.title),
          h("button", { type: "button", className: "cwb-bg-close", onClick: close, title: "关闭后台播放" }, "×"),
        ),
        h("div", { className: "cwb-bg-sub" },
          `${videoClock(time)} / ${videoClock(duration)} · ${session.category}${loading ? " · 载入中…" : ""}${error ? ` · ${error}` : ""}`,
        ),
        h("div", { className: "cwb-bg-progress" }, h("i", { style: { width: `${percent}%` } })),
        h("div", { className: "cwb-bg-actions" },
          h("button", { type: "button", className: "cwb-bg-btn", onClick: toggle, title: playing ? "暂停" : "播放" }, playing ? "❚❚" : "▶"),
          h("span", { className: "cwb-bg-tip" }, `${session.rate}x${session.loop ? " · 循环" : ""}`),
          h("button", { type: "button", className: "cwb-bg-btn is-primary", onClick: expand }, "展开播放器"),
        ),
      );
    }

    const VIDEO_NOTE_TEMPLATE = [
      "## 本节重点",
      "",
      "- ",
      "",
      "## 关键公式 / 结论",
      "",
      "- ",
      "",
      "## 没听懂 / 回看",
      "",
      "- ",
    ].join("\n");
    const VIDEO_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

    function daysBetween(fromIso, toIso) {
      return Math.round((new Date(`${toIso}T00:00:00`) - new Date(`${fromIso}T00:00:00`)) / 86400000);
    }

    /* ── 可移动布局：拖动模块，交换位置并保存在本机 ───────────────── */
    const LAYOUT_STORE_PREFIX = "dsh-control-workbench.layout.v1";

    function layoutStorageKey(page, group) {
      return `${LAYOUT_STORE_PREFIX}:${page}:${group}`;
    }

    function normalizeLayoutOrder(order, ids) {
      const allowed = new Set(ids);
      const next = [];
      for (const id of Array.isArray(order) ? order : []) {
        if (allowed.has(id) && !next.includes(id)) next.push(id);
      }
      for (const id of ids) {
        if (!next.includes(id)) next.push(id);
      }
      return next;
    }

    function readLayoutOrder(storageKey, ids) {
      try {
        if (typeof localStorage === "undefined") return ids.slice();
        const raw = localStorage.getItem(storageKey);
        if (!raw) return ids.slice();
        return normalizeLayoutOrder(JSON.parse(raw), ids);
      } catch {
        return ids.slice();
      }
    }

    function useLayoutOrder(page, group, ids) {
      const storageKey = layoutStorageKey(page, group);
      const idsKey = ids.join("|");
      const [order, setOrder] = react.useState(() => readLayoutOrder(storageKey, ids));

      react.useEffect(() => {
        setOrder((prev) => {
          const next = normalizeLayoutOrder(prev, ids);
          return next.join("|") === prev.join("|") ? prev : next;
        });
      }, [idsKey]);

      const write = (next) => {
        const normalized = normalizeLayoutOrder(next, ids);
        setOrder(normalized);
        try {
          if (typeof localStorage !== "undefined") {
            localStorage.setItem(storageKey, JSON.stringify(normalized));
          }
        } catch {
          /* 本机存储不可用时只保留本次会话顺序 */
        }
      };

      const reset = () => {
        setOrder(ids.slice());
        try {
          if (typeof localStorage !== "undefined") localStorage.removeItem(storageKey);
        } catch {
          /* 忽略存储不可用 */
        }
      };

      return { order, write, reset };
    }

    function useLayoutMode() {
      const [editing, setEditing] = react.useState(false);
      const [resetSignal, setResetSignal] = react.useState(0);
      return {
        editing,
        setEditing,
        resetSignal,
        reset: () => setResetSignal((value) => value + 1),
      };
    }

    function layoutActions(mode) {
      if (!mode) return null;
      return [
        h("button", {
          key: "toggle",
          className: "cwb-mini",
          type: "button",
          title: "打开或关闭布局编辑；编辑时每个模块角上会出现拖动手柄",
          onClick: () => mode.setEditing((value) => !value),
        }, mode.editing ? "完成" : "布局"),
        mode.editing ? h("button", {
          key: "reset",
          className: "cwb-mini",
          type: "button",
          title: "恢复这个页面所有分组的默认顺序",
          onClick: mode.reset,
        }, "重置") : null,
      ].filter(Boolean);
    }

    function LayoutHint(props) {
      if (!props.editing) return null;
      return h("div", { className: "cwb-layout-hint" },
        h("b", null, "布局模式"),
        h("span", null, "拖动模块角上的 ⠿ 手柄，拖到另一个模块上交换位置；顺序只保存在本机浏览器。"),
      );
    }

    function LayoutGroup(props) {
      const childItems = react.Children.toArray(props.children)
        .filter(Boolean)
        .map((child) => {
          const id = child && child.props ? child.props["data-layout-id"] : null;
          if (!id) return null;
          return {
            id,
            node: child,
            label: (child.props && child.props["data-layout-label"]) || id,
            handleSide: child.props && child.props["data-layout-handle"],
            noHandle: Boolean(child.props && child.props["data-layout-no-handle"]),
          };
        })
        .filter(Boolean);
      const items = Array.isArray(props.items) ? props.items : childItems;
      const ids = items.map((item) => item.id);
      const store = useLayoutOrder(props.page, props.group, ids);
      const [dragId, setDragId] = react.useState(null);
      const [overId, setOverId] = react.useState(null);
      const lastReset = react.useRef(0);

      react.useEffect(() => {
        if (props.resetSignal && props.resetSignal !== lastReset.current) {
          lastReset.current = props.resetSignal;
          store.reset();
        }
      }, [props.resetSignal]);

      const ordered = store.order
        .map((id) => items.find((item) => item.id === id))
        .filter(Boolean);

      const swap = (fromId, toId) => {
        const next = store.order.slice();
        const fromIndex = next.indexOf(fromId);
        const toIndex = next.indexOf(toId);
        if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
        next.splice(fromIndex, 1);
        next.splice(toIndex, 0, fromId);
        store.write(next);
      };

      const startDrag = (event, id) => {
        if (!props.editing) return;
        setDragId(id);
        event.stopPropagation();
        try {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", id);
        } catch {
          /* 某些内嵌视图不提供 dataTransfer */
        }
      };

      const dragOver = (event, id) => {
        if (!props.editing || !dragId || dragId === id) return;
        event.preventDefault();
        event.stopPropagation();
        if (overId !== id) setOverId(id);
      };

      const drop = (event, id) => {
        if (!props.editing || !dragId) return;
        event.preventDefault();
        event.stopPropagation();
        if (dragId !== id) swap(dragId, id);
        setDragId(null);
        setOverId(null);
      };

      const endDrag = () => {
        setDragId(null);
        setOverId(null);
      };

      return h("div", {
        className: ["cwb-layout-group", props.className].filter(Boolean).join(" "),
        "data-layout": `${props.page}:${props.group}`,
        role: props.role,
        "aria-label": props.ariaLabel,
      }, ordered.map((item) => h("div", {
        key: item.id,
        className: [
          "cwb-layout-item",
          item.className || "",
          props.editing && !item.noHandle ? "is-editing" : "",
          props.editing && item.noHandle ? "is-container" : "",
          dragId === item.id ? "is-dragging" : "",
          overId === item.id ? "is-drop-target" : "",
        ].filter(Boolean).join(" "),
        onDragOver: (event) => dragOver(event, item.id),
        onDrop: (event) => drop(event, item.id),
      },
        props.editing && !item.noHandle ? h("button", {
          type: "button",
          className: `cwb-layout-handle${item.handleSide === "left" ? " is-left" : ""}`,
          draggable: true,
          title: `拖动排序：${item.label || item.id}`,
          "aria-label": `拖动排序：${item.label || item.id}`,
          onDragStart: (event) => startDrag(event, item.id),
          onDragEnd: endDrag,
          onClick: (event) => event.preventDefault(),
        }, "⠿") : null,
        item.node,
      )));
    }

    function Card(props) {
      return h("section", { className: ["cwb-card", props.className].filter(Boolean).join(" ") },
        h("div", { className: "cwb-card-head" },
          h("h3", { className: "cwb-card-title" }, props.title),
          props.meta ? h("span", { className: "cwb-card-meta" }, props.meta) : null,
          props.actions && props.actions.length
            ? h("div", { className: "cwb-card-actions" }, props.actions)
            : null,
        ),
        props.children,
      );
    }

    // ── v0.26.0：阅读排版偏好（字号 / 密度 / 阅读字体）与本机工具 ──
    const TYPE_PREF_KEY = "dsh-control-workbench.type-prefs.v1";
    const TYPE_PREF_EVENT = "cwb:type-prefs";
    const TYPE_FONT_OPTIONS = [["sm", "小"], ["md", "标准"], ["lg", "大"]];
    const TYPE_SPACE_OPTIONS = [["tight", "紧凑"], ["normal", "标准"], ["loose", "宽松"]];
    const TYPE_READ_OPTIONS = [["sans", "无衬线"], ["serif", "衬线"]];
    const TYPE_STYLE_OPTIONS = [["claude", "Claude"], ["chatgpt", "ChatGPT"], ["dsh", "DSH"]];

    function normalizeTypePrefs(value) {
      const source = value && typeof value === "object" ? value : {};
      const fontSize = TYPE_FONT_OPTIONS.some(([id]) => id === source.fontSize) ? source.fontSize : "md";
      const density = TYPE_SPACE_OPTIONS.some(([id]) => id === source.density) ? source.density : "normal";
      const reading = TYPE_READ_OPTIONS.some(([id]) => id === source.reading) ? source.reading : "sans";
      const style = TYPE_STYLE_OPTIONS.some(([id]) => id === source.style) ? source.style : "claude";
      return { fontSize, density, reading, style };
    }

    function readTypePrefs() {
      try {
        const raw = window.localStorage.getItem(TYPE_PREF_KEY);
        if (!raw) return normalizeTypePrefs(null);
        return normalizeTypePrefs(JSON.parse(raw));
      } catch {
        return normalizeTypePrefs(null);
      }
    }

    function useTypePrefs() {
      const [prefs, setPrefs] = react.useState(readTypePrefs);
      react.useEffect(() => {
        const sync = (event) => {
          const detail = event && event.type === TYPE_PREF_EVENT && event.detail ? event.detail : null;
          setPrefs(detail ? normalizeTypePrefs(detail) : readTypePrefs());
        };
        window.addEventListener(TYPE_PREF_EVENT, sync);
        window.addEventListener("storage", sync);
        return () => {
          window.removeEventListener(TYPE_PREF_EVENT, sync);
          window.removeEventListener("storage", sync);
        };
      }, []);
      const update = react.useCallback((patch) => {
        const next = normalizeTypePrefs({ ...readTypePrefs(), ...(patch || {}) });
        try { window.localStorage.setItem(TYPE_PREF_KEY, JSON.stringify(next)); } catch { /* 无 localStorage 时只在本次会话生效 */ }
        setPrefs(next);
        try { window.dispatchEvent(new window.CustomEvent(TYPE_PREF_EVENT, { detail: next })); } catch { /* 忽略事件派发失败 */ }
      }, []);
      return [prefs, update];
    }

    function typeRootAttrs(prefs) {
      return {
        "data-cw-font": prefs.fontSize,
        "data-cw-space": prefs.density,
        "data-cw-read": prefs.reading,
        "data-cw-style": prefs.style || "claude",
      };
    }

    async function copyTextToClipboard(text) {
      const value = String(text || "");
      if (!value) return false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(value);
          return true;
        }
      } catch {
        /* 退回到 execCommand */
      }
      try {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "readonly");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        area.style.top = "0";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        return Boolean(ok);
      } catch {
        return false;
      }
    }

    function TypeMenu() {
      const [prefs, updatePrefs] = useTypePrefs();
      const [open, setOpen] = react.useState(false);
      const boxRef = react.useRef(null);
      react.useEffect(() => {
        if (!open) return undefined;
        const onDown = (event) => {
          if (boxRef.current && typeof boxRef.current.contains === "function" && !boxRef.current.contains(event.target)) setOpen(false);
        };
        const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        window.addEventListener("keydown", onKey);
        return () => {
          document.removeEventListener("mousedown", onDown);
          window.removeEventListener("keydown", onKey);
        };
      }, [open]);
      const row = (label, options, key) => h("div", { className: "cwb-typemenu-row", key },
        h("span", { className: "cwb-typemenu-label" }, label),
        h("div", { className: "cwb-typemenu-seg", role: "group", "aria-label": label },
          options.map(([id, text]) => h("button", {
            key: id, type: "button", className: prefs[key] === id ? "is-on" : "",
            "aria-pressed": prefs[key] === id ? "true" : "false",
            onClick: () => updatePrefs({ [key]: id }),
          }, text)),
        ),
      );
      return h("div", { className: "cwb-headprefs", ref: boxRef },
        h("div", { className: "cwb-style-switch", role: "group", "aria-label": "界面风格" },
          TYPE_STYLE_OPTIONS.map(([id, text]) => h("button", {
            key: id, type: "button",
            className: prefs.style === id ? "is-on" : "",
            "aria-pressed": prefs.style === id ? "true" : "false",
            title: id === "claude"
              ? "Claude 风格：暖纸底色、陶土强调、衬线标题"
              : id === "chatgpt"
                ? "ChatGPT 风格：纯白极简、黑白灰、无衬线标题"
                : "DSH 风格：深海蓝白、科技蓝强调、清透层次与轻量蓝调",
            onClick: () => updatePrefs({ style: id }),
          }, text)),
        ),
        h("div", { className: "cwb-typemenu" },
          h("button", {
            type: "button", className: "cwb-mini cwb-typemenu-btn",
            "aria-haspopup": "dialog", "aria-expanded": open ? "true" : "false",
            title: "调整阅读字号、界面密度与阅读字体（只保存在本机）",
            onClick: () => setOpen((value) => !value),
          }, "Aa 排版"),
          open ? h("div", { className: "cwb-typemenu-pop", role: "dialog", "aria-label": "阅读排版设置" },
            row("阅读字号", TYPE_FONT_OPTIONS, "fontSize"),
            row("界面密度", TYPE_SPACE_OPTIONS, "density"),
            row("阅读字体", TYPE_READ_OPTIONS, "reading"),
            h("div", { className: "cwb-typemenu-hint" }, "界面风格与排版偏好只保存在本机浏览器，不写台账；阅读字号作用于笔记、讲义与复述正文。"),
          ) : null,
        ),
      );
    }

    function readingStats(text) {
      const value = String(text || "");
      const chars = value.replace(/\s+/g, "").length;
      return { chars, minutes: chars ? Math.max(1, Math.round(chars / 380)) : 0 };
    }

    function ReadingTools(props) {
      const [prefs, updatePrefs] = useTypePrefs();
      const [copied, setCopied] = react.useState(null);
      const text = String(props && props.text ? props.text : "");
      const stats = readingStats(text);
      const fontIndex = TYPE_FONT_OPTIONS.findIndex(([id]) => id === prefs.fontSize);
      const fontLabel = (TYPE_FONT_OPTIONS[fontIndex] || TYPE_FONT_OPTIONS[1])[1];
      const stepFont = (delta) => {
        const nextIndex = Math.max(0, Math.min(TYPE_FONT_OPTIONS.length - 1, fontIndex + delta));
        if (nextIndex !== fontIndex) updatePrefs({ fontSize: TYPE_FONT_OPTIONS[nextIndex][0] });
      };
      const copy = async () => {
        const ok = await copyTextToClipboard(text);
        setCopied(ok ? "ok" : "fail");
        window.setTimeout(() => setCopied(null), 1600);
      };
      return h("div", { className: "cwb-readtools", role: "toolbar", "aria-label": "阅读工具" },
        h("span", { className: "cwb-readtools-stat" },
          stats.chars ? `${stats.chars} 字 · 约 ${stats.minutes} 分钟` : "暂无正文"),
        h("div", { className: "cwb-readtools-group", role: "group", "aria-label": "阅读字号" },
          h("button", {
            type: "button", className: "cwb-mini", title: "减小阅读字号",
            disabled: fontIndex <= 0, onClick: () => stepFont(-1),
          }, "A−"),
          h("span", { className: "cwb-readtools-level" }, fontLabel),
          h("button", {
            type: "button", className: "cwb-mini", title: "增大阅读字号",
            disabled: fontIndex >= TYPE_FONT_OPTIONS.length - 1, onClick: () => stepFont(1),
          }, "A+"),
        ),
        h("button", {
          type: "button", className: `cwb-mini${prefs.reading === "serif" ? " is-on" : ""}`,
          title: "切换阅读字体：无衬线 / 衬线",
          "aria-pressed": prefs.reading === "serif" ? "true" : "false",
          onClick: () => updatePrefs({ reading: prefs.reading === "serif" ? "sans" : "serif" }),
        }, prefs.reading === "serif" ? "衬线" : "无衬线"),
        text ? h("button", {
          type: "button", className: "cwb-mini", title: "复制当前正文 Markdown",
          onClick: () => { void copy(); },
        }, copied === "ok" ? "已复制" : copied === "fail" ? "复制失败" : "复制正文") : null,
      );
    }

    function extractMarkdownOutline(source) {
      const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
      const items = [];
      let inCode = false;
      for (const raw of lines) {
        const line = raw.replace(/\t/g, "    ");
        if (/^```/.test(line.trim())) { inCode = !inCode; continue; }
        if (inCode) continue;
        const matched = line.match(/^(#{1,4})\s+(.*)$/);
        if (!matched) continue;
        const text = matched[2]
          .replace(/`([^`]+)`/g, "$1")
          .replace(/\*\*([^*]+)\*\*/g, "$1")
          .replace(/\*([^*]+)\*/g, "$1")
          .replace(/~~([^~]+)~~/g, "$1")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .trim();
        if (text) items.push({ level: matched[1].length, text });
        if (items.length >= 40) break;
      }
      return items;
    }

    function CommandPalette(props) {
      const open = Boolean(props && props.open);
      const commands = Array.isArray(props && props.commands) ? props.commands : [];
      const [query, setQuery] = react.useState("");
      const [index, setIndex] = react.useState(0);
      const inputRef = react.useRef(null);
      react.useEffect(() => {
        if (!open) return undefined;
        setQuery("");
        setIndex(0);
        const timer = window.setTimeout(() => {
          if (inputRef.current && typeof inputRef.current.focus === "function") inputRef.current.focus();
        }, 30);
        return () => window.clearTimeout(timer);
      }, [open]);
      react.useEffect(() => {
        if (!open) return undefined;
        const onKey = (event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          if (props && typeof props.onClose === "function") props.onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [open, props && props.onClose]);
      if (!open) return null;
      const needle = query.trim().toLowerCase();
      const items = commands.filter((cmd) => {
        if (!needle) return true;
        const haystack = [cmd.label, cmd.hint, cmd.group, cmd.keywords].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(needle);
      });
      const activeIndex = items.length ? Math.min(index, items.length - 1) : -1;
      const close = () => { if (props && typeof props.onClose === "function") props.onClose(); };
      const run = (cmd) => {
        if (!cmd) return;
        close();
        if (typeof cmd.run === "function") {
          try { cmd.run(); } catch { /* 命令失败不影响面板关闭 */ }
        }
      };
      const onInputKey = (event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setIndex((value) => (items.length ? (Math.min(value, items.length - 1) + 1) % items.length : 0));
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          setIndex((value) => (items.length ? (Math.min(value, items.length - 1) + items.length - 1) % items.length : 0));
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (activeIndex >= 0) run(items[activeIndex]);
        }
      };
      let lastGroup = "";
      const listNodes = [];
      items.forEach((cmd, i) => {
        if (cmd.group && cmd.group !== lastGroup) {
          lastGroup = cmd.group;
          listNodes.push(h("div", { key: `g-${cmd.group}`, className: "cwb-cmdk-group" }, cmd.group));
        }
        listNodes.push(h("button", {
          key: cmd.id || `cmd-${i}`, type: "button",
          className: `cwb-cmdk-item${i === activeIndex ? " is-on" : ""}`,
          onMouseEnter: () => setIndex(i),
          onClick: () => run(cmd),
        },
          h("span", { className: "label" }, cmd.label || ""),
          cmd.hint ? h("span", { className: "hint" }, cmd.hint) : null,
          cmd.key ? h("span", { className: "key" }, cmd.key) : null,
        ));
      });
      return h("div", { className: "cwb-cmdk-mask", onClick: close },
        h("div", {
          className: "cwb-cmdk", role: "dialog", "aria-modal": "true", "aria-label": "快捷命令",
          onClick: (event) => event.stopPropagation(),
        },
          h("div", { className: "cwb-cmdk-input" },
            h("span", { className: "cwb-cmdk-icon", "aria-hidden": "true" }, "⌕"),
            h("input", {
              ref: inputRef, value: query, onChange: (event) => { setQuery(event.target.value); setIndex(0); },
              onKeyDown: onInputKey, placeholder: "搜索页面区块或动作…",
              "aria-label": "搜索页面区块或动作", autoComplete: "off", spellCheck: false,
            }),
            h("kbd", null, "Esc"),
          ),
          h("div", { className: "cwb-cmdk-list", role: "listbox", "aria-label": "命令列表" },
            items.length ? listNodes : h("div", { className: "cwb-cmdk-empty" }, "没有匹配的区块或动作。"),
          ),
          h("div", { className: "cwb-cmdk-foot" },
            h("span", null, "↑↓ 选择"), h("span", null, "Enter 执行"), h("span", null, "Esc 关闭"),
          ),
        ),
      );
    }

    const SHORTCUT_GROUPS = [
      {
        id: "dashboard", title: "学习看板",
        rows: [
          ["Alt + 1–5", "切换到对应工作台分支"],
          ["Alt + 0", "回到工作台总览"],
          ["Ctrl / ⌘ + K", "打开快捷命令面板"],
          ["?", "打开这张快捷键速查表"],
          ["↑ / ↓", "在快捷命令中上下选择"],
          ["Enter", "执行快捷命令"],
          ["Esc", "关闭弹层 / 退出预览"],
        ],
      },
      {
        id: "daily", title: "每日学习",
        rows: [
          ["← / →", "前一天 / 后一天"],
          ["PgUp / PgDn", "上一月 / 下一月"],
          ["Home", "回到今天"],
        ],
      },
      {
        id: "resources", title: "学习资源",
        rows: [
          ["/", "聚焦搜索框"],
          ["← / →", "预览中切换上一张 / 下一张导图"],
          ["F", "预览沉浸看图"],
          ["+ / − / 0", "放大 / 缩小 / 重置缩放"],
          ["S / M", "预览中收藏 / 标记已掌握"],
          ["Esc", "清空搜索 / 返回知识地图"],
        ],
      },
      {
        id: "video", title: "网课",
        rows: [
          ["/", "聚焦搜索框"],
          ["空格", "播放 / 暂停"],
          ["← / →", "快退 / 快进 5 秒"],
          ["[ / ]", "降低 / 提高播放倍速"],
          ["F", "播放器全屏"],
          ["M", "静音 / 取消静音"],
          ["Esc", "清空搜索 / 关闭播放器"],
        ],
      },
      {
        id: "vibe", title: "Vibe 学习",
        rows: [
          ["/", "聚焦课程筛选框"],
          ["Esc", "清空筛选 / 取消聚焦"],
          ["← / →", "上一步 / 下一步"],
          ["1 – 9", "直接跳到第 N 步"],
        ],
      },
      {
        id: "immersive", title: "沉浸学习",
        rows: [
          ["空格", "开始 / 暂停专注计时"],
          ["← / →", "切换上一套 / 下一套主题"],
          ["T", "开关主题自动轮换"],
          ["Esc", "退出沉浸学习"],
        ],
      },
    ];

    function ShortcutSheet(props) {
      const open = Boolean(props && props.open);
      const closeRef = react.useRef(null);
      react.useEffect(() => {
        if (!open) return undefined;
        const onKey = (event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          if (props && typeof props.onClose === "function") props.onClose();
        };
        window.addEventListener("keydown", onKey);
        const timer = window.setTimeout(() => {
          if (closeRef.current && typeof closeRef.current.focus === "function") closeRef.current.focus();
        }, 30);
        return () => {
          window.removeEventListener("keydown", onKey);
          window.clearTimeout(timer);
        };
      }, [open, props && props.onClose]);
      if (!open) return null;
      const close = () => { if (props && typeof props.onClose === "function") props.onClose(); };
      return h("div", { className: "cwb-sc-mask", onClick: close },
        h("div", {
          className: "cwb-sc", role: "dialog", "aria-modal": "true", "aria-label": "快捷键速查",
          onClick: (event) => event.stopPropagation(),
        },
          h("div", { className: "cwb-sc-head" },
            h("div", null,
              h("b", null, "快捷键速查"),
              h("span", null, "按 ? 可随时打开；各面板只在对应标签页生效"),
            ),
            h("button", { ref: closeRef, type: "button", className: "cwb-sc-close", onClick: close, "aria-label": "关闭快捷键速查" }, "×"),
          ),
          h("div", { className: "cwb-sc-grid" },
            SHORTCUT_GROUPS.map((group) => h("section", { key: group.id, className: "cwb-sc-group" },
              h("h4", null, group.title),
              group.rows.map(([keys, desc]) => h("div", { key: `${group.id}-${keys}-${desc}`, className: "cwb-sc-row" },
                h("span", null, desc),
                h("kbd", null, keys),
              )),
            )),
          ),
          h("div", { className: "cwb-sc-foot" }, "输入框聚焦时快捷键暂停生效；Esc 可先退出输入或关闭弹层"),
        ),
      );
    }

    function buildDailyBrief(data, weakPoints) {
      const d = data && typeof data === "object" ? data : {};
      const ck = d.checkin || {};
      const rv = d.review || {};
      const wr = d.wrong || {};
      const ph = d.phase || {};
      const ex = d.exam || {};
      const lines = [`【学习简报】${d.date || ""}${d.weekday ? ` 周${d.weekday}` : ""}`];
      if (ph && ph.id) {
        lines.push(`阶段：${ph.id} ${ph.name || ""} · 第 ${ph.day || 0}/${ph.total || 0} 天（${ph.pct || 0}%）${ex.days != null ? ` · 距考试 ${ex.days} 天` : ""}`);
      }
      lines.push(`打卡：连续 ${ck.streak || 0} 天（最长 ${ck.best || 0} 天）· 今日 ${ck.today_minutes || 0}/${ck.goal || 60} 分钟`);
      lines.push(`到期：复习 ${rv.due || 0} 项（冲刺 ${rv.due_sprint || 0} / 长期 ${rv.due_long || 0}）· 错题 ${wr.due || 0} 道（已过关 ${wr.passed || 0}/${wr.total || 0}）`);
      const top = (Array.isArray(weakPoints) ? weakPoints : []).slice(0, 3);
      if (top.length) {
        lines.push("最该补的 3 章：");
        top.forEach((item, index) => {
          lines.push(`${index + 1}. ${item.chapter || item.name || "未命名"}（${item.status || "未知"}${item.errors ? ` · 错题 ${item.errors}` : ""}）`);
        });
      } else {
        lines.push("最该补的 3 章：暂无薄弱点数据");
      }
      lines.push("（以上来自 05-工具 看板数据；没有记录的项目保持 0，未编造进度）");
      return lines.join("\n");
    }

    function NoteReader(props) {
      const note = props.note || {};
      const editable = Boolean(props.editable);
      const [state, setState] = react.useState({ status: "loading", content: "", error: null, meta: note });
      const [editing, setEditing] = react.useState(false);
      const [draft, setDraft] = react.useState("");
      const [saving, setSaving] = react.useState(false);
      const [saveError, setSaveError] = react.useState(null);
      const [savedMessage, setSavedMessage] = react.useState(null);
      const [activeHeading, setActiveHeading] = react.useState(0);
      const closeRef = react.useRef(null);
      const bodyRef = react.useRef(null);

      react.useEffect(() => {
        let alive = true;
        setState({ status: "loading", content: "", error: null, meta: note });
        setEditing(false);
        setDraft("");
        setSaveError(null);
        setSavedMessage(null);
        setActiveHeading(0);
        (async () => {
          try {
            const url = new URL(`${NOTE_CONTENT_URL}?id=${encodeURIComponent(note.id || "")}`, document.baseURI).href;
            const res = await fetch(url, { credentials: "include", cache: "no-store" });
            const json = await res.json().catch(() => null);
            if (!json) throw new Error(`HTTP ${res.status}：正文接口返回的不是 JSON`);
            if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
            if (alive) {
              const content = json.content || "";
              setState({ status: "ready", content, error: null, meta: { ...note, ...json } });
              if (props.startEditing && content) {
                setDraft(content);
                setEditing(true);
              }
            }
          } catch (error) {
            if (alive) setState({ status: "error", content: "", error: error && error.message ? error.message : String(error), meta: note });
          }
        })();
        return () => { alive = false; };
      }, [note.id, props.startEditing]);

      const requestClose = () => {
        if (saving) return;
        if (editing && draft !== state.content) {
          if (typeof window.confirm !== "function") {
            setSaveError("当前环境不支持确认框，已取消关闭。");
            return;
          }
          if (!window.confirm("放弃未保存的错题本修改？")) return;
        }
        props.onClose();
      };
      closeRef.current = requestClose;

      react.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== "Escape") return;
          if (typeof closeRef.current === "function") closeRef.current();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);

      const startEdit = () => {
        if (!editable || state.status !== "ready") return;
        setDraft(state.content);
        setEditing(true);
        setSaveError(null);
        setSavedMessage(null);
      };

      const cancelEdit = () => {
        if (draft !== state.content) {
          if (typeof window.confirm !== "function") {
            setSaveError("当前环境不支持确认框，已取消编辑。");
            return;
          }
          if (!window.confirm("放弃未保存的修改？")) return;
        }
        setEditing(false);
        setDraft("");
        setSaveError(null);
      };

      const save = async () => {
        if (!editable || saving) return;
        if (!draft.trim()) {
          setSaveError("正文不能为空。");
          return;
        }
        setSaving(true);
        setSaveError(null);
        setSavedMessage(null);
        try {
          const res = await fetch(new URL(WRONG_BOOK_SAVE_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ content: draft }),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：保存接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setState((prev) => ({
            ...prev,
            content: draft,
            meta: { ...prev.meta, updated: json.updated || prev.meta.updated },
          }));
          setEditing(false);
          setDraft("");
          setSavedMessage(json.message || "已保存");
          if (props.onSaved) {
            try { await props.onSaved(json); } catch { /* 面板刷新失败不影响保存结果 */ }
          }
        } catch (error) {
          setSaveError(error && error.message ? error.message : String(error));
        } finally {
          setSaving(false);
        }
      };

      const jumpToHeading = (index) => {
        setActiveHeading(index);
        const body = bodyRef.current;
        if (!body || typeof body.querySelectorAll !== "function") return;
        const nodes = body.querySelectorAll(".cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4");
        const target = nodes[index];
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      };
      const outline = state.status === "ready" && !editing ? extractMarkdownOutline(state.content) : [];
      const showOutline = outline.length >= 2;
      react.useEffect(() => {
        if (!showOutline) return undefined;
        const body = bodyRef.current;
        if (!body) return undefined;
        let raf = 0;
        const update = () => {
          raf = 0;
          const nodes = body.querySelectorAll(".cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4");
          if (!nodes.length) return;
          const bodyTop = body.getBoundingClientRect().top;
          let current = 0;
          nodes.forEach((node, i) => {
            if (node.getBoundingClientRect().top - bodyTop <= 76) current = i;
          });
          setActiveHeading(current);
        };
        const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(update); };
        body.addEventListener("scroll", onScroll, { passive: true });
        update();
        return () => {
          body.removeEventListener("scroll", onScroll);
          if (raf) window.cancelAnimationFrame(raf);
        };
      }, [showOutline, state.content]);

      return h("div", {
        className: "cwb-note-dialog-mask", role: "dialog", "aria-modal": "true",
        onClick: () => requestClose(),
      },
        h("div", { className: "cwb-note-dialog", onClick: (event) => event.stopPropagation() },
          h("div", { className: "cwb-note-dialog-head" },
            h("div", { className: "cwb-note-dialog-title" },
              h("b", null, state.meta.title || note.title || "笔记"),
              h("span", null, [state.meta.subject, state.meta.type, state.meta.path].filter(Boolean).join(" · ")),
            ),
            h("button", { className: "cwb-mini", type: "button", onClick: () => requestClose() }, "关闭"),
          ),
          state.status === "ready" && !editing ? h(ReadingTools, { text: state.content }) : null,
          outline.length >= 2 ? h("nav", { className: "cwb-readtoc", "aria-label": "文内目录" },
            h("span", { className: "cwb-readtoc-label" }, "目录"),
            h("div", { className: "cwb-readtoc-list" },
              outline.map((item, index) => h("button", {
                key: `toc-${index}`, type: "button",
                className: `cwb-readtoc-item is-l${item.level}${activeHeading === index ? " is-on" : ""}`,
                title: item.text,
                "aria-current": activeHeading === index ? "true" : undefined,
                onClick: () => jumpToHeading(index),
              }, item.text)),
            ),
          ) : null,
          h("div", { className: "cwb-note-dialog-body", ref: bodyRef },
            state.status === "loading" ? h("div", { className: "cwb-empty" }, "正在读取正文…") : null,
            state.status === "error" ? h("div", null,
              h("div", { className: "cwb-warn" }, state.error || "正文读取失败"),
              note.excerpt ? h("div", { className: "cwb-note-excerpt" }, note.excerpt) : null,
            ) : null,
            state.status === "ready" && editing ? h("textarea", {
              className: "cwb-note-editor",
              value: draft,
              disabled: saving,
              spellCheck: false,
              onChange: (event) => setDraft(event.target.value),
              onKeyDown: (event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.preventDefault();
                  save();
                }
              },
            }) : null,
            state.status === "ready" && !editing
              ? (state.content
                  ? h("div", { className: "cwb-md", dangerouslySetInnerHTML: { __html: markdownToHtml(state.content) } })
                  : h("div", { className: "cwb-empty" }, "这篇笔记没有正文。"))
              : null,
            saveError ? h("div", { className: "cwb-warn" }, saveError) : null,
            savedMessage && !editing ? h("div", { className: "cwb-msg" }, savedMessage) : null,
          ),
          h("div", { className: "cwb-note-dialog-foot" },
            editing ? [
              h("span", { className: "cwb-card-meta", key: "hint" }, "编辑中 · Ctrl+Enter 保存"),
              h("button", {
                className: "cwb-mini", type: "button", key: "cancel", disabled: saving,
                onClick: cancelEdit,
              }, "取消"),
              h("button", {
                className: "cwb-btn cwb-note-save", type: "button", key: "save", disabled: saving,
                onClick: save,
              }, saving ? "保存中…" : "保存修改"),
            ] : [
              h("span", { className: "cwb-card-meta", key: "hint" },
                editable ? "可编辑台账 · 保存后写回主科目的错题本" : "只读预览 · 修改请编辑原文件"),
              editable && state.status === "ready" ? h("button", {
                className: "cwb-btn", type: "button", key: "edit", onClick: startEdit,
              }, "编辑") : null,
              h("button", { className: "cwb-btn", type: "button", key: "close", onClick: requestClose }, "关闭"),
            ],
          ),
        ),
      );
    }

    function blankSubjectDraft(type) {
      return {
        type: type === "sprint" ? "sprint" : "long",
        name: "", hours_week: "4", from: "", to: "",
        total: "", unit: "章", hours_day: "1.5", note: "",
      };
    }

    function SubjectForm(props) {
      const { draft, editor, busy, setField, setType, onSubmit, onCancel } = props;
      const sprint = draft.type === "sprint";
      const textInput = (key, type, placeholder, step) => h("input", {
        className: "cwb-input", type: type || "text", value: draft[key] ?? "",
        placeholder: placeholder || "", step: step || undefined,
        onChange: (event) => setField(key, event.target.value),
      });
      const field = (label, node) => h("label", { className: "cwb-field" },
        h("span", { className: "cwb-field-label" }, label), node);
      return h("div", { className: "cwb-form" },
        h("div", { className: "cwb-form-title" }, editor.mode === "add" ? "新增科目" : "编辑科目"),
        h("div", { className: "cwb-form-grid" },
          field("类型", editor.mode === "add"
            ? h("select", {
                className: "cwb-input", value: draft.type,
                onChange: (event) => setType(event.target.value),
              },
                h("option", { value: "long" }, "长期"),
                h("option", { value: "sprint" }, "冲刺"),
              )
            : h("span", { className: "cwb-form-static" }, sprint ? "冲刺" : "长期")),
          field("名称", textInput("name", "text", "例如 数学")),
          sprint ? null : field("每周目标（小时）", textInput("hours_week", "number", "4", "0.5")),
          sprint ? field("开始日期", textInput("from", "date")) : null,
          sprint ? field("结束日期", textInput("to", "date")) : null,
          sprint ? field("总量", textInput("total", "number", "12", "1")) : null,
          sprint ? field("单位", textInput("unit", "text", "章")) : null,
          sprint ? field("每天小时", textInput("hours_day", "number", "1.5", "0.5")) : null,
          field("备注", textInput("note", "text", "可选")),
        ),
        h("div", { className: "cwb-form-actions" },
          h("button", {
            className: "cwb-btn primary", type: "button", disabled: busy, onClick: onSubmit,
          }, busy ? "保存中…" : (editor.mode === "add" ? "添加" : "保存")),
          h("button", {
            className: "cwb-btn", type: "button", disabled: busy, onClick: onCancel,
          }, "取消"),
        ),
      );
    }

    const PLAN_KIND_LABELS = { kaoyan: "考研", cet6: "六级", other: "其他" };

    function planKindLabel(kind) {
      return PLAN_KIND_LABELS[kind] || kind || "其他";
    }

    function planHours(value) {
      const n = Number(value || 0);
      return `${Number.isInteger(n) ? n : n.toFixed(1)} h`;
    }

    function planWindowText(plan) {
      const start = String(plan.start || "").trim();
      const end = String(plan.end || "").trim();
      if (start && end) return `${start} ~ ${end}`;
      if (start) return `${start} 起`;
      if (end) return `至 ${end}`;
      return "未设日期";
    }

    function planTone(plan) {
      if (plan.state === "active") return plan.scheduled ? "green" : "amber";
      if (plan.state === "paused") return "amber";
      if (plan.state === "ended") return "";
      return "blue";
    }

    function blankPlanDraft() {
      return { name: "", kind: "other", start: "", end: "", hours: "4", priority: "2", note: "" };
    }

    function PlanForm(props) {
      const { draft, editor, busy, setField, onSubmit, onCancel } = props;
      const adding = editor.mode === "add";
      const textInput = (key, type, placeholder, step, extra) => h("input", {
        className: "cwb-input", type: type || "text", value: draft[key] ?? "",
        placeholder: placeholder || "", step: step || undefined,
        min: extra && extra.min, max: extra && extra.max,
        onChange: (event) => setField(key, event.target.value),
      });
      const field = (label, node) => h("label", { className: "cwb-field" },
        h("span", { className: "cwb-field-label" }, label), node);
      return h("div", { className: "cwb-form cwb-plan-form" },
        h("div", { className: "cwb-form-title" }, adding ? "新增学习计划" : `编辑计划 · ${editor.originalName || ""}`),
        h("div", { className: "cwb-form-grid" },
          field("名称", textInput("name", "text", "例如 六级")),
          field("类型", h("select", {
            className: "cwb-input", value: draft.kind || "other",
            onChange: (event) => setField("kind", event.target.value),
          },
            h("option", { value: "kaoyan" }, "考研"),
            h("option", { value: "cet6" }, "六级"),
            h("option", { value: "other" }, "其他"),
          )),
          field("每周申请（小时）", textInput("hours", "number", "4", "0.5", { min: 0.5 })),
          field("优先级（1–5）", textInput("priority", "number", "3", "1", { min: 1, max: 5 })),
          field("开始日期", textInput("start", "date")),
          field("结束/考试日期", textInput("end", "date")),
          field("备注", textInput("note", "text", "本周要推进的章节、作业或目标")),
        ),
        h("div", { className: "cwb-form-hint" }, adding
          ? "新增后默认「未开启」；填好日期再点开启，才会进入自动规划。"
          : "暂停/结束只影响这个计划；其他计划继续按各自时间窗运行。"),
        h("div", { className: "cwb-form-actions" },
          h("button", { className: "cwb-btn primary", type: "button", disabled: busy, onClick: onSubmit },
            busy ? "保存中…" : (adding ? "创建" : "保存")),
          h("button", { className: "cwb-btn", type: "button", disabled: busy, onClick: onCancel }, "取消"),
        ),
      );
    }

    function PlanPanel() {
      const [state, setState] = react.useState({ status: "loading", data: null, error: null });
      const [refreshing, setRefreshing] = react.useState(false);
      const [editor, setEditor] = react.useState(null);
      const [draft, setDraft] = react.useState(() => blankPlanDraft());
      const [saving, setSaving] = react.useState(false);
      const [message, setMessage] = react.useState(null);
      const [error, setError] = react.useState(null);

      const load = react.useCallback(async (force) => {
        if (force) setRefreshing(true);
        try {
          const res = await fetch(new URL(PLAN_URL, document.baseURI).href, {
            credentials: "include", cache: "no-store",
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：计划接口返回的不是 JSON`);
          if (json.ok === false) throw new Error(json.error || "读取计划失败");
          setState({ status: "ready", data: json, error: null });
        } catch (err) {
          setState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: err && err.message ? err.message : String(err),
          }));
        } finally {
          if (force) setRefreshing(false);
        }
      }, []);

      react.useEffect(() => { void load(false); }, [load]);

      const submit = async (payload) => {
        setSaving(true);
        setError(null);
        setMessage(null);
        try {
          const res = await fetch(new URL(PLAN_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：计划接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setMessage(json.message || "已保存");
          setEditor(null);
          if (json.plans) setState({ status: "ready", data: json, error: null });
          else await load(true);
          return true;
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
          return false;
        } finally {
          setSaving(false);
        }
      };

      const act = (plan, action) => submit({ action, id: plan.id });

      const openEdit = (plan) => {
        setError(null);
        setMessage(null);
        setDraft({
          name: plan.name || "",
          kind: plan.kind || "other",
          start: plan.start || "",
          end: plan.end || "",
          hours: plan.weekly_hours === undefined ? "4" : String(plan.weekly_hours),
          priority: plan.priority === undefined ? "3" : String(plan.priority),
          note: plan.note || "",
        });
        setEditor({ mode: "edit", original: plan.id, originalName: plan.name || "" });
      };

      const openAdd = () => {
        setError(null);
        setMessage(null);
        setDraft(blankPlanDraft());
        setEditor({ mode: "add", original: null, originalName: "" });
      };

      const saveEditor = () => {
        const name = String(draft.name || "").trim();
        if (!name) { setError("计划名不能为空"); return; }
        const hours = Number(draft.hours);
        if (!Number.isFinite(hours) || hours <= 0) { setError("每周申请必须是大于 0 的数字"); return; }
        const priority = Number(draft.priority);
        if (!Number.isInteger(priority) || priority < 1 || priority > 5) { setError("优先级只能是 1–5"); return; }
        if (editor.mode === "add") {
          void submit({
            action: "add", name, kind: draft.kind, start: draft.start, end: draft.end,
            hours, priority, note: draft.note,
          });
        } else {
          void submit({
            action: "update", id: editor.original, name, kind: draft.kind,
            start: draft.start, end: draft.end, hours, priority, note: draft.note,
          });
        }
      };

      const data = state.data || {};
      const plans = Array.isArray(data.plans) ? data.plans : [];
      const capacity = Number(data.settings?.weekly_capacity_hours || 0);
      const reserve = Number(data.coursework_reserve_hours || 0);
      const planCap = Number(data.settings?.plan_capacity_hours ?? Math.max(0, capacity - reserve));
      const allocatedTotal = Number(data.allocated_total || 0);
      const requestedTotal = plans
        .filter((plan) => plan.state === "active")
        .reduce((sum, plan) => sum + (Number(plan.weekly_hours) || 0), 0);
      const capPct = planCap > 0 ? Math.min(100, Math.round((allocatedTotal / planCap) * 100)) : 0;
      const scheduled = Number(data.scheduled_count || 0);
      const activeCount = Number(data.active_count || 0);
      const autoPlan = data.auto_plan !== false;
      const emptyText = !autoPlan
        ? "自动规划已关闭：计划和分配都保留，但不会生成/覆盖周计划，也不会排三件事。打开右侧开关即可恢复。"
        : activeCount
          ? `自动规划已开启，但当前有 ${activeCount} 个计划没有落在本周时间窗内：不会运行；检查开始/结束日期。`
          : "自动规划已开启，但当前没有进行中的计划：不会运行，也不会覆盖周计划文件。点某个计划的「开启」才会开始。";

      const rows = plans.map((plan) => {
        const active = plan.state === "active";
        return h("div", { className: `cwb-plan${plan.scheduled ? " is-on" : ""}`, key: plan.id || plan.name },
          h("div", { className: "cwb-plan-top" },
            h("div", { className: "cwb-plan-title" },
              h("span", { className: "cwb-plan-name" }, plan.name),
              h("span", { className: "cwb-plan-kind" }, planKindLabel(plan.kind)),
            ),
            h("span", { className: `cwb-tag ${planTone(plan)}` }, plan.state_label || plan.state || "未开启"),
          ),
          h("div", { className: "cwb-plan-meta" },
            h("span", null, `${planWindowText(plan)}${typeof plan.days_left === "number" ? (plan.days_left >= 0 ? ` · 剩 ${plan.days_left} 天` : ` · 已过 ${Math.abs(plan.days_left)} 天`) : ""}`),
            h("span", null, `申请 ${planHours(plan.weekly_hours)} · ${!active ? "本周 0h" : !autoPlan ? "自动规划关闭" : plan.scheduled ? `本周 ${planHours(plan.allocated_hours)}` : `本周 0h（${plan.state_label || "未在时间窗"}）`}`),
          ),
          plan.note ? h("div", { className: "cwb-plan-note", title: plan.note }, plan.note) : null,
          h("div", { className: "cwb-plan-ctrl" },
            h("button", { className: "cwb-mini", type: "button", disabled: saving, onClick: () => openEdit(plan) }, "编辑"),
            active
              ? h("button", { className: "cwb-mini", type: "button", disabled: saving, onClick: () => { void act(plan, "pause"); } }, "暂停")
              : h("button", {
                  className: "cwb-mini primary", type: "button", disabled: saving,
                  onClick: () => { void act(plan, plan.state === "paused" ? "reopen" : "start"); },
                }, plan.state === "paused" ? "继续" : plan.state === "ended" ? "重新开启" : "开启"),
            active
              ? h("button", { className: "cwb-mini danger", type: "button", disabled: saving, onClick: () => { void act(plan, "end"); } }, "结束")
              : null,
          ),
        );
      });

      return h(Card, {
        title: "学习计划",
        meta: `本周容量 ${capacity ? planHours(capacity) : "未配置"}${reserve ? ` · 课程保底 ${planHours(reserve)}` : ""}`,
        actions: [h("button", {
          className: "cwb-mini", type: "button", disabled: refreshing,
          onClick: () => { void load(true); },
        }, refreshing ? "刷新中…" : "刷新")],
      },
        h("div", { className: "cwb-plan-summary" },
          h("span", { className: "cwb-row-sub" },
            `已启用 ${Number(data.active_count || 0)} 个 · 已排 ${scheduled} 个`),
          h("div", { className: "cwb-plan-auto" },
            h("span", { className: "cwb-plan-auto-label" }, "自动规划"),
            h("button", {
              className: "cwb-plan-switch", type: "button", role: "switch",
              "aria-checked": autoPlan, "aria-label": "自动规划开关",
              disabled: saving,
              title: autoPlan ? "已开启：按已开启计划自动排程；点此关闭" : "已关闭：保留计划与分配，停止自动排程；点此开启",
              onClick: () => { if (!saving) void submit({ action: "auto", enabled: !autoPlan }); },
            }),
          ),
        ),
        capacity > 0 ? h("div", { className: "cwb-plan-cap" },
          h("div", { className: "cwb-plan-cap-row" },
            h("span", null, `可分配 ${planHours(planCap)}（容量 ${planHours(capacity)} − 课程保底 ${planHours(reserve)}）`),
            h("b", null, !activeCount
              ? "暂无启用计划"
              : autoPlan
                ? `已分配 ${planHours(allocatedTotal)} / ${planHours(planCap)}`
                : `申请 ${planHours(requestedTotal)} · 自动规划关闭，暂不分配`),
          ),
          h("div", { className: "cwb-plan-cap-bar", "aria-hidden": "true" },
            h("i", { className: autoPlan ? "" : "is-off", style: { width: `${autoPlan ? capPct : 0}%` } }),
          ),
          h("div", { className: "cwb-plan-cap-legend" },
            h("span", null, `申请合计 ${planHours(requestedTotal)}`),
            autoPlan && activeCount
              ? h("span", null, requestedTotal > allocatedTotal + 0.001
                ? `按优先级缩放到 ${planHours(allocatedTotal)}`
                : `按申请时长分配 ${planHours(allocatedTotal)}`)
              : h("span", null, activeCount ? "打开自动规划后按申请时长 × 优先级分配" : "开启任一计划后开始分配"),
          ),
        ) : null,
        !data.has_active
          ? h("div", { className: "cwb-plan-empty" }, emptyText)
          : null,
        rows.length ? rows : h("div", { className: "cwb-row-sub" }, "还没有计划配置。"),
        h("div", { className: "cwb-plan-tools" },
          h("button", { className: "cwb-btn", type: "button", disabled: saving, onClick: openAdd }, "+ 新增计划"),
          h("span", { className: "cwb-row-sub" }, "计划状态只写 规划配置.json；不改科目暂停。"),
        ),
        error ? h("div", { className: "cwb-warn" }, error) : null,
        message ? h("div", { className: "cwb-msg" }, message) : null,
        editor ? h(PlanForm, {
          draft, editor, busy: saving,
          setField: (key, value) => setDraft((prev) => ({ ...prev, [key]: value })),
          onSubmit: saveEditor,
          onCancel: () => { setEditor(null); setError(null); },
        }) : null,
        state.error ? h("div", { className: "cwb-warn" }, state.error) : null,
      );
    }

    const NOTE_SUBJECTS = ["未分类", "专业课", "基础课", "数学", "英语", "政治", "科研", "规划", "复盘"];
    const NOTE_TYPES = ["随手笔记", "概念", "方法", "易错", "错题", "实验记录", "阅读", "复盘", "导入文件"];

    function ExplainPanel() {
      const [state, setState] = react.useState({ status: "loading", sources: [], outputs: [], error: null });
      const [source, setSource] = react.useState("");
      const [text, setText] = react.useState("");
      const [title, setTitle] = react.useState("");
      const [subject, setSubject] = react.useState("");
      const [busy, setBusy] = react.useState(false);
      const [error, setError] = react.useState(null);
      const [message, setMessage] = react.useState(null);
      const [last, setLast] = react.useState(null);

      const load = react.useCallback(async () => {
        try {
          const res = await fetch(new URL(EXPLAIN_URL, document.baseURI).href, {
            credentials: "include", cache: "no-store",
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：详解接口返回的不是 JSON`);
          if (json.ok === false) throw new Error(json.error || "读取详解工坊失败");
          setState({
            status: "ready",
            sources: Array.isArray(json.sources) ? json.sources : [],
            outputs: Array.isArray(json.outputs) ? json.outputs : [],
            error: null,
          });
        } catch (err) {
          setState((prev) => ({
            status: prev.sources.length ? "ready" : "error",
            sources: prev.sources,
            outputs: prev.outputs,
            error: err && err.message ? err.message : String(err),
          }));
        }
      }, []);

      react.useEffect(() => { void load(); }, [load]);

      react.useEffect(() => {
        if (!source && state.sources.length) setSource(state.sources[0].path);
      }, [source, state.sources]);

      const generate = async () => {
        const rawText = text.trim();
        if (!rawText && !source) {
          setError("先选一个题库/详解源，或直接把题目粘到下面的文本框。");
          return;
        }
        setBusy(true);
        setError(null);
        setMessage(null);
        try {
          const payload = rawText
            ? { text: rawText, title: title.trim(), subject: subject.trim() }
            : { path: source, title: title.trim(), subject: subject.trim() };
          const res = await fetch(new URL(EXPLAIN_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：详解接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setLast(json);
          setMessage(json.message || "已生成");
          if (!title.trim() && json.title) setTitle(json.title);
          if (!subject.trim() && json.subject) setSubject(json.subject);
          await load();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setBusy(false);
        }
      };

      const sources = state.sources || [];
      const outputs = state.outputs || [];
      const selected = sources.find((item) => item.path === source);

      return h(Card, {
        title: "详细解析工坊",
        meta: "所有科目 · 自动排版",
        actions: [h("button", {
          className: "cwb-mini", type: "button", disabled: busy,
          onClick: () => { void load(); },
        }, busy ? "生成中…" : "刷新")],
      },
        h("div", { className: "cwb-explain-intro" },
          "把题目、选项、答案和步骤交给它：一题一卡，每个选项独立，答案独立，每个步骤独立；有原图就配原图，没有就自动画解题路径图。题库、计算题和任意科目的 Markdown 都能直接用。"),
        h("div", { className: "cwb-explain-grid" },
          h("label", { className: "cwb-field" },
            h("span", { className: "cwb-field-label" }, "现成来源"),
            h("select", {
              className: "cwb-input", value: source,
              onChange: (event) => setSource(event.target.value),
            },
              h("option", { value: "" }, "不用来源，直接粘贴"),
              sources.map((item) => h("option", { key: item.path, value: item.path },
                `${item.title || item.path}${item.subject ? ` · ${item.subject}` : ""}`)),
            ),
          ),
          h("label", { className: "cwb-field" },
            h("span", { className: "cwb-field-label" }, "页面标题（可选）"),
            h("input", {
              className: "cwb-input", value: title, placeholder: selected ? selected.title : "例如：高数极限详解",
              onChange: (event) => setTitle(event.target.value),
            }),
          ),
          h("label", { className: "cwb-field" },
            h("span", { className: "cwb-field-label" }, "科目（可选）"),
            h("input", {
              className: "cwb-input", value: subject, placeholder: "例如：专业课 / 数学 / 英语",
              onChange: (event) => setSubject(event.target.value),
            }),
          ),
        ),
        h("textarea", {
          className: "cwb-input cwb-explain-text",
          value: text,
          placeholder: "也可以直接把题目粘在这里：题干、选项、答案、解题步骤、易错点；支持 Markdown 和 LaTeX 公式。",
          onChange: (event) => setText(event.target.value),
        }),
        h("div", { className: "cwb-explain-actions" },
          h("button", { className: "cwb-btn", type: "button", disabled: busy, onClick: () => { void generate(); } },
            busy ? "正在排版…" : "生成详解"),
          text ? h("button", { className: "cwb-mini", type: "button", disabled: busy, onClick: () => setText("") }, "清空文本") : null,
          h("span", { className: "cwb-row-sub" }, text.trim() ? "用文本框内容生成" : selected ? `用「${selected.title}」生成` : "还没有选来源"),
        ),
        error ? h("div", { className: "cwb-warn" }, error) : null,
        message ? h("div", { className: "cwb-msg" }, message) : null,
        last ? h("div", { className: "cwb-explain-last" },
          "已生成：",
          h("a", { href: last.url || resourceUrl(last.output), target: "_blank", rel: "noreferrer" }, last.title || "打开详解页"),
          typeof last.questions === "number" ? ` · ${last.questions} 题` : "",
          last.output ? h("div", { className: "cwb-resource-preview-path" }, last.output) : null,
        ) : null,
        h("div", { className: "cwb-explain-list" },
          h("div", { className: "cwb-resource-group-name" }, "最近生成"),
          outputs.length
            ? outputs.slice(0, 8).map((item) => h("div", { className: "cwb-explain-item", key: item.path },
                h("a", { href: item.url || resourceUrl(item.path), target: "_blank", rel: "noreferrer" }, item.title),
                h("span", null, `${Math.max(1, Math.round(Number(item.size || 0) / 1024))} KB`),
              ))
            : h("div", { className: "cwb-row-sub" }, "还没有生成过详解页。"),
        ),
        state.error ? h("div", { className: "cwb-warn" }, state.error) : null,
      );
    }

    function blankNoteDraft() {
      return { title: "", subject: "未分类", type: "随手笔记", tags: "", content: "" };
    }

    function NotesPanel() {
      const [state, setState] = react.useState({ status: "loading", data: null, error: null });
      const [subject, setSubject] = react.useState("");
      const [type, setType] = react.useState("");
      const [query, setQuery] = react.useState("");
      const [noteSort, setNoteSort] = react.useState("default");
      const [noteLimit, setNoteLimit] = react.useState(40);
      const [formOpen, setFormOpen] = react.useState(false);
      const [draft, setDraft] = react.useState(() => blankNoteDraft());
      const [saving, setSaving] = react.useState(false);
      const [formError, setFormError] = react.useState(null);
      const [formMessage, setFormMessage] = react.useState(null);
      const [reader, setReader] = react.useState(null);
      const noteSearchRef = react.useRef(null);

      const load = react.useCallback(async (force) => {
        try {
          const url = new URL(NOTES_URL + (force ? "?refresh=1" : ""), document.baseURI).href;
          const res = await fetch(url, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：笔记接口返回的不是 JSON`);
          if (json.ok === false) {
            setState((prev) => ({ status: prev.data ? "ready" : "error", data: prev.data, error: json.error || "读取笔记失败" }));
          } else {
            setState({ status: "ready", data: json, error: json.error || null });
          }
        } catch (error) {
          setState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: error && error.message ? error.message : String(error),
          }));
        }
      }, []);

      react.useEffect(() => {
        void load(false);
        const timer = setInterval(() => { void load(false); }, 60000);
        return () => clearInterval(timer);
      }, [load]);

      react.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
          if (reader) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
          if (target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select")) return;
          const input = noteSearchRef.current;
          if (!input || typeof input.getClientRects !== "function" || input.getClientRects().length === 0) return;
          if (document.querySelector(".cwb-note-dialog-mask, .cwb-rl-detail, .cwb-video-modal, .cwb-cmdk")) return;
          event.preventDefault();
          input.focus();
          if (typeof input.select === "function") input.select();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [reader]);

      const data = state.data || {};
      const notes = Array.isArray(data.notes) ? data.notes : [];
      const subjectCounts = Array.isArray(data.subjects) ? data.subjects : [];
      const typeCounts = Array.isArray(data.types) ? data.types : [];
      const subjectOptions = [...new Set([...NOTE_SUBJECTS, ...subjectCounts.map((x) => x.name)])];
      const typeOptions = [...new Set([...NOTE_TYPES, ...typeCounts.map((x) => x.name)])];
      const needle = query.trim().toLowerCase();
      const filtered = notes.filter((n) => {
        if (subject && n.subject !== subject) return false;
        if (type && n.type !== type) return false;
        if (!needle) return true;
        const hay = `${n.title} ${n.excerpt} ${(n.tags || []).join(" ")}`.toLowerCase();
        return hay.includes(needle);
      });
      const sortedNotes = filtered.slice();
      if (noteSort === "updated") sortedNotes.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
      else if (noteSort === "words") sortedNotes.sort((a, b) => (Number(b.words) || 0) - (Number(a.words) || 0));
      else if (noteSort === "title") sortedNotes.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "zh-CN"));
      const shown = sortedNotes.slice(0, noteLimit);
      const filterActive = Boolean(subject || type || needle);

      const openForm = () => {
        setDraft(blankNoteDraft());
        setFormError(null);
        setFormMessage(null);
        setFormOpen(true);
      };

      const saveNote = async () => {
        if (!draft.title.trim()) { setFormError("标题不能为空"); return; }
        setSaving(true);
        setFormError(null);
        setFormMessage(null);
        try {
          const res = await fetch(new URL(NOTES_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "add", ...draft }),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：笔记接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setFormMessage(json.message || "已添加笔记");
          setFormOpen(false);
          setDraft(blankNoteDraft());
          await load(true);
        } catch (error) {
          setFormError(error && error.message ? error.message : String(error));
        } finally {
          setSaving(false);
        }
      };

      const field = (label, node, full) => h("label", { className: `cwb-field${full ? " cwb-span2" : ""}` },
        h("span", { className: "cwb-field-label" }, label), node);
      const textInput = (key, placeholder) => h("input", {
        className: "cwb-input", value: draft[key] ?? "", placeholder: placeholder || "",
        onChange: (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value })),
      });
      const picker = (key, options) => h("select", {
        className: "cwb-input", value: draft[key],
        onChange: (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value })),
      }, options.map((x) => h("option", { value: x, key: x }, x)));

      const noteRows = shown.map((n) => h("button", {
        className: "cwb-note cwb-note-button", type: "button", key: n.id,
        title: `${n.path} · 点开看正文`,
        onClick: () => setReader(n),
      },
        h("div", { className: "cwb-note-head" },
          h("span", { className: "cwb-note-title" }, n.title),
          h("span", { className: "cwb-tag blue" }, n.subject),
          h("span", { className: "cwb-tag amber" }, n.type),
          h("span", { className: "cwb-note-date" }, n.updated),
        ),
        n.excerpt ? h("div", { className: "cwb-note-excerpt" }, n.excerpt) : null,
        h("div", { className: "cwb-note-meta" },
          h("span", null, `${n.words || 0} 字`),
          n.source ? h("span", null, n.source) : null,
          (n.tags || []).slice(0, 8).map((tag) => h("span", { className: "cwb-mini-tag", key: tag }, tag)),
        ),
      ));

      return h(Card, {
        title: "笔记汇总",
        meta: data.total ? `${data.total} 篇 · ${subjectCounts.length} 个科目` : "工作台 + 06-笔记",
      },
        h("div", { className: "cwb-note-tools" },
          h("select", {
            className: "cwb-input", value: subject,
            onChange: (event) => setSubject(event.target.value),
          },
            h("option", { value: "" }, "全部科目"),
            subjectOptions.map((x) => h("option", { value: x, key: x }, x)),
          ),
          h("select", {
            className: "cwb-input", value: type,
            onChange: (event) => setType(event.target.value),
          },
            h("option", { value: "" }, "全部类型"),
            typeOptions.map((x) => h("option", { value: x, key: x }, x)),
          ),
          h("input", {
            ref: noteSearchRef,
            className: "cwb-input cwb-note-search", value: query,
            placeholder: "搜索标题 / 标签 / 摘要（按 / 聚焦）",
            "aria-keyshortcuts": "/",
            onChange: (event) => { setQuery(event.target.value); setNoteLimit(40); },
            onKeyDown: (event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              if (query) { setQuery(""); setNoteLimit(40); }
              else if (event.currentTarget && typeof event.currentTarget.blur === "function") event.currentTarget.blur();
            },
          }),
          h("select", {
            className: "cwb-input cwb-note-sort", value: noteSort,
            "aria-label": "笔记排序",
            onChange: (event) => { setNoteSort(event.target.value); setNoteLimit(40); },
          },
            h("option", { value: "default" }, "默认顺序"),
            h("option", { value: "updated" }, "最近更新"),
            h("option", { value: "words" }, "字数最多"),
            h("option", { value: "title" }, "按标题"),
          ),
          h("button", {
            className: "cwb-btn", type: "button", disabled: saving,
            onClick: () => { setFormMessage(null); void load(true); },
          }, state.status === "loading" ? "加载中…" : "刷新"),
          h("button", {
            className: "cwb-btn primary", type: "button", disabled: saving,
            onClick: openForm,
          }, "+ 新建笔记"),
        ),
        state.error ? h("div", { className: "cwb-warn" }, state.error) : null,
        formMessage ? h("div", { className: "cwb-msg" }, formMessage) : null,
        formOpen ? h("div", { className: "cwb-form" },
          h("div", { className: "cwb-form-title" }, "新建笔记"),
          h("div", { className: "cwb-form-grid" },
            field("标题", textInput("title", "一句话标题")),
            field("科目", picker("subject", subjectOptions)),
            field("类型", picker("type", typeOptions)),
            field("标签", textInput("tags", "逗号分隔，例如 公式, 易错")),
            field("正文", h("textarea", {
              className: "cwb-input cwb-textarea", value: draft.content,
              placeholder: "可以直接粘贴 Markdown…",
              onChange: (event) => setDraft((prev) => ({ ...prev, content: event.target.value })),
            }), true),
          ),
          formError ? h("div", { className: "cwb-warn" }, formError) : null,
          h("div", { className: "cwb-form-actions" },
            h("button", {
              className: "cwb-btn primary", type: "button", disabled: saving, onClick: saveNote,
            }, saving ? "保存中…" : "保存笔记"),
            h("button", {
              className: "cwb-btn", type: "button", disabled: saving,
              onClick: () => { setFormOpen(false); setFormError(null); },
            }, "取消"),
          ),
        ) : null,
        subjectCounts.length ? h("div", { className: "cwb-note-chips" },
          subjectCounts.map((x) => h("button", {
            className: `cwb-chip${subject === x.name ? " active" : ""}`,
            type: "button", key: x.name,
            onClick: () => setSubject(subject === x.name ? "" : x.name),
          }, `${x.name} ${x.count}`)),
        ) : null,
        state.status === "ready" && notes.length
          ? h("div", { className: "cwb-note-filterbar" },
              h("span", { className: "cwb-note-filterbar-count" },
                filterActive ? `筛选命中 ${filtered.length} / ${notes.length} 篇` : `共 ${notes.length} 篇`),
              filterActive ? h("button", {
                className: "cwb-mini", type: "button",
                onClick: () => { setSubject(""); setType(""); setQuery(""); },
              }, "清除筛选") : null,
              filtered.length > shown.length ? h("span", { className: "cwb-note-filterbar-hint" }, `显示前 ${shown.length} 篇，缩小筛选可看更多`) : null,
            )
          : null,
        state.status === "loading"
          ? h("div", { className: "cwb-empty" }, "正在读取笔记索引…")
          : (notes.length
            ? h("div", { className: "cwb-note-list" },
                noteRows.length ? noteRows : h("div", { className: "cwb-empty" }, "没有匹配的笔记。"),
                filtered.length > shown.length ? h("div", { className: "cwb-note-more" },
                  h("span", { className: "cwb-row-sub" }, `已显示 ${shown.length} / ${filtered.length} 篇`),
                  h("button", {
                    className: "cwb-btn", type: "button",
                    onClick: () => setNoteLimit((value) => value + 40),
                  }, "加载更多"),
                ) : null,
              )
            : h("div", { className: "cwb-empty" }, "还没有笔记。把 Markdown 放进 06-笔记，或点「新建笔记」。")),
        reader ? h(NoteReader, { note: reader, onClose: () => setReader(null) }) : null,
      );
    }

    /* ── 每日学习与进度：按日期看笔记和正文 ───────────────────────── */

    const WEEKDAY_NAMES = ["日", "一", "二", "三", "四", "五", "六"];

    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      }[ch]));
    }

    function inlineMarkdown(text) {
      let out = escapeHtml(text);
      out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
      out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      return out;
    }

    /** 小体量 Markdown 渲染；先转义再套标签，不执行笔记里的 HTML。 */
    function markdownToHtml(source) {
      const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
      const html = [];
      let paragraph = [];
      let listType = null;
      let inCode = false;
      let codeLines = [];
      const flushParagraph = () => {
        if (!paragraph.length) return;
        html.push(`<p>${paragraph.map(inlineMarkdown).join("<br>")}</p>`);
        paragraph = [];
      };
      const closeList = () => {
        if (!listType) return;
        html.push(`</${listType}>`);
        listType = null;
      };
      const flushBlocks = () => { flushParagraph(); closeList(); };
      const tableCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
      const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
      const isTableSep = (line) => isTableRow(line) && tableCells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
      for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const raw = lines[lineIndex];
        const line = raw.replace(/\t/g, "    ");
        if (inCode) {
          if (/^```/.test(line.trim())) {
            html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
            inCode = false;
            codeLines = [];
          } else {
            codeLines.push(raw);
          }
          continue;
        }
        if (/^```/.test(line.trim())) {
          flushBlocks();
          inCode = true;
          codeLines = [];
          continue;
        }
        if (!line.trim()) { flushBlocks(); continue; }
        const heading = line.match(/^(#{1,4})\s+(.*)$/);
        if (heading) {
          flushBlocks();
          const level = heading[1].length;
          html.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
          continue;
        }
        if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
          flushBlocks();
          html.push("<hr>");
          continue;
        }
        if (/^>\s?/.test(line)) {
          flushBlocks();
          html.push(`<blockquote>${inlineMarkdown(line.replace(/^>\s?/, ""))}</blockquote>`);
          continue;
        }
        if (isTableRow(line) && lineIndex + 1 < lines.length && isTableSep(lines[lineIndex + 1])) {
          flushBlocks();
          const tableLines = [];
          while (lineIndex < lines.length && isTableRow(lines[lineIndex])) {
            tableLines.push(lines[lineIndex]);
            lineIndex += 1;
          }
          lineIndex -= 1;
          const rows = tableLines.map(tableCells);
          const header = rows[0] || [];
          const body = rows.slice(2);
          html.push([
            "<table><thead><tr>",
            header.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join(""),
            "</tr></thead><tbody>",
            body.map((row) => `<tr>${row.map((cell) => `<td>${inlineMarkdown(cell)}</td>`).join("")}</tr>`).join(""),
            "</tbody></table>",
          ].join(""));
          continue;
        }
        const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
        const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
        if (ordered || bullet) {
          flushParagraph();
          const nextType = ordered ? "ol" : "ul";
          if (listType && listType !== nextType) closeList();
          if (!listType) {
            listType = nextType;
            html.push(`<${listType}>`);
          }
          html.push(`<li>${inlineMarkdown((ordered || bullet)[1])}</li>`);
          continue;
        }
        closeList();
        paragraph.push(line);
      }
      if (inCode) html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      flushBlocks();
      return html.join("\n");
    }

    function localDateKey() {
      const d = new Date();
      const p = (x) => String(x).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }

    function dateLabel(date) {
      const parts = String(date || "").split("-");
      if (parts.length !== 3) return String(date || "未标注日期");
      return `${Number(parts[1])}月${Number(parts[2])}日`;
    }

    function weekdayLabel(date) {
      const d = new Date(`${date}T00:00:00`);
      return Number.isNaN(d.getTime()) ? "" : `周${WEEKDAY_NAMES[d.getDay()]}`;
    }

    function monthLabel(date) {
      const parts = String(date || "").split("-");
      return parts.length === 3 ? `${Number(parts[1])}月` : "未标注";
    }

    function monthYearLabel(date) {
      const parts = String(date || "").split("-");
      return parts.length === 3 ? parts[0] : "日期";
    }

    function dayNumberLabel(date) {
      const parts = String(date || "").split("-");
      return parts.length === 3 ? parts[2] : "—";
    }

    function isoWeekNumber(date) {
      const parts = String(date || "").split("-").map(Number);
      if (parts.length !== 3 || parts.some((x) => Number.isNaN(x))) return "";
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const weekday = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - weekday);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    }

    const LUNAR_DAY_NAMES = [
      "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
      "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
      "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
    ];
    const LUNAR_FORMATTER = typeof Intl !== "undefined" && Intl.DateTimeFormat
      ? new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "long", day: "numeric" })
      : null;

    function lunarLabel(date) {
      if (!LUNAR_FORMATTER) return "";
      try {
        const parts = LUNAR_FORMATTER.formatToParts(new Date(`${date}T00:00:00`));
        const month = parts.find((part) => part.type === "month")?.value || "";
        const day = Number(parts.find((part) => part.type === "day")?.value || 0);
        return `${month}${LUNAR_DAY_NAMES[day - 1] || ""}`;
      } catch {
        return "";
      }
    }

    function resourceUrl(rel) {
      return new URL(`${RESOURCE_URL}?path=${encodeURIComponent(rel)}`, document.baseURI).href;
    }

    function prepareResourceMarkdown(text) {
      return String(text || "")
        .replace(/<details>\s*<summary>(.*?)<\/summary>/g, "\n\n### $1\n\n")
        .replace(/<\/details>/g, "\n");
    }

    const MAP_META_KEY = "dsh-control-workbench.mindmap-meta.v1";
    const MAP_QUIZ_KEY = "dsh-control-workbench.mindmap-quiz.v1";
    const RESOURCE_PREF_KEY = "dsh-control-workbench.resource-prefs.v1";

    function readResourcePrefs() {
      const fallback = { view: "maps", scope: "all", mode: "grid", sort: "recommended" };
      try {
        if (typeof window === "undefined") return fallback;
        const parsed = JSON.parse(window.localStorage.getItem(RESOURCE_PREF_KEY) || "null");
        if (!parsed || typeof parsed !== "object") return fallback;
        const view = ["maps", "sims", "tools"].includes(parsed.view) ? parsed.view : fallback.view;
        const mode = ["grid", "list", "graph"].includes(parsed.mode) ? parsed.mode : fallback.mode;
        const sort = ["recommended", "recent", "title"].includes(parsed.sort) ? parsed.sort : fallback.sort;
        const scope = typeof parsed.scope === "string" && (["all", "recent", "fav", "mastered"].includes(parsed.scope) || /^(group|category):.+/.test(parsed.scope))
          ? parsed.scope : fallback.scope;
        return { view, scope, mode, sort };
      } catch {
        return fallback;
      }
    }

    function readMapMeta() {
      const empty = { favorites: [], recent: {}, mastered: [], categories: {}, tags: {} };
      try {
        if (typeof window === "undefined") return empty;
        const raw = window.localStorage.getItem(MAP_META_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        const cleanMap = (value) => {
          if (!value || typeof value !== "object" || Array.isArray(value)) return {};
          return Object.fromEntries(Object.entries(value).filter(([key, item]) => key && typeof item === "string" && item.trim()));
        };
        const tagMap = {};
        if (parsed && parsed.tags && typeof parsed.tags === "object" && !Array.isArray(parsed.tags)) {
          for (const [key, value] of Object.entries(parsed.tags)) {
            if (!key) continue;
            const list = Array.isArray(value) ? value : String(value || "").split(/[，,、;；]/);
            const tags = list.map((tag) => String(tag || "").trim()).filter(Boolean).slice(0, 8);
            if (tags.length) tagMap[key] = Array.from(new Set(tags));
          }
        }
        return {
          favorites: Array.isArray(parsed && parsed.favorites) ? parsed.favorites.filter(Boolean) : [],
          recent: parsed && parsed.recent && typeof parsed.recent === "object" ? parsed.recent : {},
          mastered: Array.isArray(parsed && parsed.mastered) ? parsed.mastered.filter(Boolean) : [],
          categories: cleanMap(parsed && parsed.categories),
          tags: tagMap,
        };
      } catch {
        return empty;
      }
    }

    function saveMapMeta(meta) {
      try {
        if (typeof window !== "undefined") window.localStorage.setItem(MAP_META_KEY, JSON.stringify(meta));
      } catch {
        /* 本地存储不可用时只保留本次会话状态 */
      }
    }

    function mapOrderValue(item) {
      const n = Number.parseInt(item && item.order, 10);
      return Number.isFinite(n) ? n : 999;
    }

    function mapSubjectRank(item) {
      return { "全流程": 0 }[item && item.group] ?? 9;
    }

    function localDateKey(date = new Date()) {
      const pad = (value) => String(value).padStart(2, "0");
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function addDaysKey(dateKey, days) {
      const date = new Date(`${dateKey}T00:00:00`);
      date.setDate(date.getDate() + Math.max(0, Number(days) || 0));
      return localDateKey(date);
    }

    function readQuizStore() {
      try {
        if (typeof window === "undefined") return { version: 1, maps: {} };
        const raw = window.localStorage.getItem(MAP_QUIZ_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || typeof parsed !== "object" || !parsed.maps || typeof parsed.maps !== "object") {
          return { version: 1, maps: {} };
        }
        return { version: 1, maps: parsed.maps };
      } catch {
        return { version: 1, maps: {} };
      }
    }

    function readQuizProgress(path) {
      const store = readQuizStore();
      const entry = path ? store.maps[path] : null;
      return entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
    }

    function saveQuizProgress(path, progress) {
      if (!path) return;
      try {
        if (typeof window === "undefined") return;
        const store = readQuizStore();
        store.maps[path] = progress && typeof progress === "object" ? progress : {};
        window.localStorage.setItem(MAP_QUIZ_KEY, JSON.stringify(store));
      } catch {
        /* 本地存储不可用时只保留本次会话状态 */
      }
    }

    function buildMindmapQuizCards(root, includeLeaves) {
      if (!root || !Array.isArray(root.children) || !root.children.length) return [];
      const cards = [{
        id: "root",
        kind: "root",
        kindLabel: "一级框架",
        prompt: "这张导图的一级分支有哪些？",
        answer: root.children.map((child) => child.text).join("、"),
        pathLabel: root.text,
      }];
      const walk = (node, ancestry, isRoot) => {
        const children = Array.isArray(node && node.children) ? node.children : [];
        const nodePath = [...ancestry, node.text];
        if (!isRoot && children.length) {
          cards.push({
            id: `branch:${nodePath.join("/")}`,
            kind: "branch",
            kindLabel: "分支回忆",
            prompt: `「${node.text}」下面包含哪些内容？`,
            answer: children.map((child) => child.text).join("、"),
            pathLabel: nodePath.join(" → "),
          });
        }
        children.forEach((child) => {
          const childChildren = Array.isArray(child.children) ? child.children : [];
          if (includeLeaves && !childChildren.length) {
            cards.push({
              id: `leaf:${[...nodePath, child.text].join("/")}`,
              kind: "leaf",
              kindLabel: "节点归属",
              prompt: `「${child.text}」属于哪条分支？`,
              answer: node.text,
              pathLabel: nodePath.join(" → "),
            });
          }
          walk(child, nodePath, false);
        });
      };
      walk(root, [], true);
      return cards;
    }

    function scheduleQuizCard(entry, rating) {
      const base = entry && typeof entry === "object" ? entry : {};
      const today = localDateKey();
      const reps = Number(base.reps) || 0;
      let interval = Number(base.interval) || 0;
      let ease = Number(base.ease) || 2.5;
      let lapses = Number(base.lapses) || 0;
      if (rating === "again") {
        interval = 0;
        ease = Math.max(1.3, ease - 0.2);
        lapses += 1;
      } else if (rating === "hard") {
        interval = reps ? Math.max(1, Math.round(Math.max(1, interval) * 1.2)) : 1;
        ease = Math.max(1.3, ease - 0.05);
      } else {
        interval = reps ? Math.max(1, Math.round(Math.max(1, interval) * ease)) : 1;
        ease = Math.min(3, ease + 0.05);
      }
      interval = Math.min(60, Math.max(0, interval));
      return {
        interval,
        ease: Number(ease.toFixed(2)),
        reps: reps + 1,
        lapses,
        due: rating === "again" ? today : addDaysKey(today, interval),
        last: today,
        rating,
      };
    }

    function quizDueLabel(entry) {
      if (!entry || !entry.due) return "未学";
      const diff = Math.round((new Date(`${entry.due}T00:00:00`) - new Date(`${localDateKey()}T00:00:00`)) / 86400000);
      if (diff < 0) return `逾期 ${Math.abs(diff)} 天`;
      if (diff === 0) return "今天到期";
      if (diff === 1) return "明天到期";
      return `${diff} 天后到期`;
    }

    function MindmapQuizPanel({ root, title, group, path }) {
      const [includeLeaves, setIncludeLeaves] = react.useState(false);
      const [onlyDue, setOnlyDue] = react.useState(false);
      const [index, setIndex] = react.useState(0);
      const [revealed, setRevealed] = react.useState(false);
      const [progress, setProgress] = react.useState(() => readQuizProgress(path));
      const cards = react.useMemo(() => buildMindmapQuizCards(root, includeLeaves), [root, includeLeaves]);
      const todayKey = localDateKey();
      const isDueCard = (item) => {
        const entry = progress[item.id];
        return !entry || !entry.due || entry.due <= todayKey;
      };
      const dueCount = cards.filter(isDueCard).length;
      const testedCount = cards.filter((item) => Boolean(progress[item.id])).length;
      const masteredCount = cards.filter((item) => {
        const entry = progress[item.id];
        return Boolean(entry) && entry.rating !== "again" && Number(entry.reps) >= 2 && Number(entry.interval) >= 3;
      }).length;
      const pool = onlyDue ? cards.filter(isDueCard) : cards;
      const card = pool.length ? pool[Math.min(index, pool.length - 1)] : null;

      react.useEffect(() => {
        setProgress(readQuizProgress(path));
        setIndex(0);
        setRevealed(false);
      }, [path]);

      react.useEffect(() => {
        setIndex(0);
        setRevealed(false);
      }, [includeLeaves, onlyDue]);

      const rate = (rating) => {
        if (!card) return;
        const next = { ...progress, [card.id]: scheduleQuizCard(progress[card.id], rating) };
        setProgress(next);
        saveQuizProgress(path, next);
        setRevealed(false);
        setIndex((value) => (onlyDue ? value : (pool.length ? (value + 1) % pool.length : 0)));
      };

      const exportCsv = () => {
        if (!cards.length) return;
        const escape = (value) => `"${String(value || "").replace(/"/g, '""')}"`;
        const rows = [["Front", "Back", "Tags"], ...cards.map((item) => [item.prompt, item.answer, `导图::${title}`])];
        const csv = `\uFEFF${rows.map((row) => row.map(escape).join(",")).join("\r\n")}`;
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${String(title || "导图").replace(/[\\/:*?"<>|]/g, "-")}-闪卡.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      const jumpToDue = () => {
        if (onlyDue) {
          setIndex(0);
          setRevealed(false);
          return;
        }
        const nextIndex = cards.findIndex((item) => isDueCard(item));
        if (nextIndex >= 0) {
          setIndex(nextIndex);
          setRevealed(false);
        }
      };

      react.useEffect(() => {
        const onKey = (event) => {
          const tag = event.target && event.target.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA" || (event.target && event.target.isContentEditable)) return;
          if (!card || !pool.length) return;
          if (event.key === " ") {
            if (tag === "BUTTON") return;
            event.preventDefault();
            setRevealed(true);
            return;
          }
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            setRevealed(false);
            setIndex((value) => (value - 1 + pool.length) % pool.length);
            return;
          }
          if (event.key === "ArrowRight") {
            event.preventDefault();
            setRevealed(false);
            setIndex((value) => (value + 1) % pool.length);
            return;
          }
          if (revealed && (event.key === "1" || event.key === "2" || event.key === "3")
            && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            rate(event.key === "1" ? "again" : event.key === "2" ? "hard" : "good");
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [card, revealed, pool.length, progress, onlyDue, includeLeaves, path]);

      return h("div", { className: "cwb-rl-mm-scroll cwb-rl-quiz" },
        h("div", { className: "cwb-rl-quiz-head" },
          h("div", null,
            h("b", null, "导图闪卡"),
            h("span", null, `${cards.length} 张 · 已测 ${testedCount} · 掌握 ${masteredCount} · 今日到期 ${dueCount} · 来自 ${group || "知识地图"}`),
          ),
          h("div", { className: "cwb-rl-quiz-actions" },
            h("button", { type: "button", className: "cwb-rl-pill", onClick: jumpToDue, disabled: !dueCount }, "从到期开始"),
            h("button", { type: "button", className: "cwb-rl-pill", onClick: exportCsv, disabled: !cards.length }, "导出 CSV"),
          ),
        ),
        h("div", { className: "cwb-rl-quiz-toggles" },
          h("label", { className: "cwb-rl-quiz-toggle" },
            h("input", { type: "checkbox", checked: includeLeaves, onChange: (event) => setIncludeLeaves(event.target.checked) }),
            h("span", null, "含叶子节点归属（题量更大，适合二轮）"),
          ),
          h("label", { className: "cwb-rl-quiz-toggle" },
            h("input", { type: "checkbox", checked: onlyDue, onChange: (event) => setOnlyDue(event.target.checked) }),
            h("span", null, `只练到期（${dueCount}）`),
          ),
        ),
        card
          ? h("div", { className: "cwb-rl-quiz-card" },
              h("div", { className: "cwb-rl-quiz-meta" },
                h("span", null, `${Math.min(index, pool.length - 1) + 1} / ${pool.length}`),
                h("em", null, card.kindLabel),
                h("span", null, card.pathLabel),
                h("b", { className: "cwb-rl-quiz-due" }, quizDueLabel(progress[card.id])),
              ),
              h("div", { className: "cwb-rl-quiz-body" },
                h("div", { className: "cwb-rl-quiz-front" }, card.prompt),
                revealed
                  ? h("div", { className: "cwb-rl-quiz-answer" }, card.answer)
                  : h("button", { type: "button", className: "cwb-rl-quiz-reveal", onClick: () => setRevealed(true) }, "显示答案"),
                revealed
                  ? h("div", { className: "cwb-rl-quiz-rate" },
                      h("span", null, "这次记得怎么样？"),
                      h("button", { type: "button", className: "is-again", onClick: () => rate("again") }, "不会"),
                      h("button", { type: "button", className: "is-hard", onClick: () => rate("hard") }, "模糊"),
                      h("button", { type: "button", className: "is-good", onClick: () => rate("good") }, "记得"),
                    )
                  : null,
              ),
              h("div", { className: "cwb-rl-quiz-nav" },
                h("button", { type: "button", className: "cwb-rl-pill", onClick: () => { setIndex((value) => (value - 1 + pool.length) % pool.length); setRevealed(false); } }, "← 上一张"),
                h("button", { type: "button", className: "cwb-rl-pill", onClick: () => { setIndex((value) => (value + 1) % pool.length); setRevealed(false); } }, "下一张 →"),
                h("button", { type: "button", className: "cwb-rl-pill", onClick: () => { setIndex(Math.floor(Math.random() * pool.length)); setRevealed(false); } }, "随机一张"),
              ),
            )
          : h("div", { className: "cwb-rl-mm-empty" }, onlyDue ? "目前没有到期的卡片；取消「只练到期」可继续刷全部。" : "这张导图还没有可生成闪卡的分支。"),
        h("p", { className: "cwb-rl-quiz-note" },
          "自测进度保存在本机浏览器（localStorage），不写复习台账；需要 Anki 时导出 CSV 即可。快捷键：空格 显示答案 · ← → 切卡 · 1 不会 / 2 模糊 / 3 记得。",
        ),
      );
    }

    function MindmapOutlineNode({ node, depth, accent, path = [], quizProgress = {}, forceOpen = false }) {
      const children = node && Array.isArray(node.children) ? node.children : [];
      const hasChildren = children.length > 0;
      const nodePath = [...path, node.text];
      const cardId = nodePath.length > 1 ? `branch:${nodePath.join("/")}` : "root";
      const quizEntry = quizProgress[cardId];
      const mastery = !quizEntry
        ? "unseen"
        : quizEntry.rating === "again"
          ? "weak"
          : Number(quizEntry.reps) >= 2 && Number(quizEntry.interval) >= 3
            ? "mastered"
            : "learning";
      const masteryLabel = { unseen: "未测", weak: "待巩固", learning: "在学", mastered: "已掌握" }[mastery];
      const [open, setOpen] = react.useState(depth < 2);
      const isOpen = forceOpen || open;
      return h("div", {
        className: "cwb-rl-mm-node",
        "data-depth": depth,
        style: { "--mm-accent": accent },
      },
        h("button", {
          type: "button",
          className: `cwb-rl-mm-node-row ${hasChildren ? "is-branch" : ""}`,
          style: { paddingLeft: `${8 + depth * 14}px` },
          onClick: hasChildren && !forceOpen ? () => setOpen((value) => !value) : undefined,
          "aria-expanded": hasChildren ? isOpen : undefined,
        },
          h("span", { className: `cwb-rl-mm-node-caret ${isOpen ? "is-open" : ""}` }, hasChildren ? "▸" : ""),
          h("span", { className: "cwb-rl-mm-node-dot" }),
          h("span", { className: "cwb-rl-mm-node-text" }, node.text),
          hasChildren && quizEntry
            ? h("em", {
                className: `cwb-rl-mm-node-mastery is-${mastery}`,
                title: `自测 ${Number(quizEntry.reps) || 0} 次 · ${quizDueLabel(quizEntry)}`,
              }, masteryLabel)
            : null,
          hasChildren ? h("em", { className: "cwb-rl-mm-node-count" }, children.length) : null,
        ),
        hasChildren && isOpen
          ? h("div", { className: "cwb-rl-mm-node-children", style: { marginLeft: `${12 + depth * 14}px` } },
              children.map((child, index) => h(MindmapOutlineNode, {
                key: `${child.text}-${index}`,
                node: child,
                depth: depth + 1,
                accent,
                path: nodePath,
                quizProgress,
                forceOpen,
              })))
          : null,
      );
    }

    function filterOutlineNode(node, needle) {
      if (!node) return null;
      const text = String(node.text || "").toLowerCase();
      if (text.includes(needle)) return node;
      const children = Array.isArray(node.children) ? node.children : [];
      const kept = children.map((child) => filterOutlineNode(child, needle)).filter(Boolean);
      return kept.length ? { ...node, children: kept } : null;
    }

    function outlineToMarkdown(node) {
      const lines = [];
      const walk = (item, depth) => {
        if (!item) return;
        lines.push(`${"  ".repeat(depth)}- ${item.text}`);
        const children = Array.isArray(item.children) ? item.children : [];
        children.forEach((child) => walk(child, depth + 1));
      };
      walk(node, 0);
      return lines.join("\n");
    }

    const QUIZ_HISTORY_KEY = "cwb-quiz-bank-history-v1";

    function quizSeed(text) {
      let hash = 2166136261;
      const str = String(text || "");
      for (let i = 0; i < str.length; i += 1) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return hash >>> 0;
    }

    function quizShuffle(list, seed) {
      const arr = list.slice();
      let state = (seed || 1) >>> 0;
      for (let i = arr.length - 1; i > 0; i -= 1) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const j = state % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    }

    function loadQuizHistory() {
      try {
        const raw = window.localStorage.getItem(QUIZ_HISTORY_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch { return {}; }
    }

    function saveQuizHistory(history) {
      try { window.localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(history)); } catch { /* 忽略本地存储不可用 */ }
    }

    function QuizRunner(props) {
      const quiz = props.quiz || {};
      const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
      const chapters = Array.isArray(quiz.chapters) ? quiz.chapters : [];
      const [chapter, setChapter] = react.useState("all");
      const [onlyWrong, setOnlyWrong] = react.useState(false);
      const [seed, setSeed] = react.useState(1);
      const [index, setIndex] = react.useState(0);
      const [picked, setPicked] = react.useState(null);
      const [history, setHistory] = react.useState(loadQuizHistory);
      const [session, setSession] = react.useState({ ok: 0, total: 0 });

      const basePool = react.useMemo(() => (
        chapter === "all" ? questions : questions.filter((item) => item.chapter === chapter)
      ), [questions, chapter]);

      const wrongCount = basePool.filter((item) => history[item.id] && history[item.id].ok === false).length;
      const pool = react.useMemo(() => {
        const filtered = onlyWrong ? basePool.filter((item) => history[item.id] && history[item.id].ok === false) : basePool;
        return quizShuffle(filtered, seed + quizSeed(`c${chapter}-${onlyWrong ? 1 : 0}`));
      }, [basePool, onlyWrong, history, seed, chapter]);

      react.useEffect(() => {
        setIndex(0);
        setPicked(null);
      }, [chapter, onlyWrong, seed]);

      const current = pool.length ? pool[Math.min(index, pool.length - 1)] : null;
      react.useEffect(() => {
        setPicked(null);
      }, [current && current.id]);
      const prepared = react.useMemo(() => {
        if (!current) return null;
        const order = quizShuffle(current.options.map((_, i) => i), quizSeed(current.id) || 7);
        return {
          ...current,
          display: order.map((orig) => current.options[orig]),
          correctPos: order.indexOf(current.answerIndex),
        };
      }, [current]);

      const answeredTotal = questions.filter((item) => history[item.id]).length;
      const correctTotal = questions.filter((item) => history[item.id] && history[item.id].ok).length;
      const accuracy = answeredTotal ? Math.round((correctTotal / answeredTotal) * 100) : 0;

      const choose = (pos) => {
        if (!prepared || picked !== null) return;
        setPicked(pos);
        const ok = pos === prepared.correctPos;
        setHistory((prev) => {
          const next = { ...prev, [prepared.id]: { ok, chosen: pos, ts: Date.now() } };
          saveQuizHistory(next);
          return next;
        });
        setSession((prev) => ({ ok: prev.ok + (ok ? 1 : 0), total: prev.total + 1 }));
      };

      const go = (step) => {
        if (!pool.length) return;
        setPicked(null);
        setIndex((prev) => (prev + step + pool.length) % pool.length);
      };

      const randomOne = () => {
        if (!pool.length) return;
        setPicked(null);
        setIndex(Math.floor(Math.random() * pool.length));
      };

      react.useEffect(() => {
        const onKey = (event) => {
          if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
          const target = event.target;
          const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
          if (tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable)) return;
          if (!prepared || !pool.length) return;
          const key = String(event.key || "");
          if (picked === null) {
            const pos = "ABCD".indexOf(key.length === 1 ? key.toUpperCase() : "");
            const choice = pos >= 0 ? pos : (/^[1-4]$/.test(key) ? Number(key) - 1 : -1);
            if (choice >= 0 && choice < prepared.display.length) {
              event.preventDefault();
              choose(choice);
            }
            return;
          }
          if (key === "Enter" || key === "ArrowRight") { event.preventDefault(); go(1); }
          else if (key === "ArrowLeft") { event.preventDefault(); go(-1); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [prepared, picked, pool.length]);

      const resetHistory = () => {
        if (typeof window.confirm === "function" && !window.confirm("清空本机题库练习记录？（不影响错题本和台账）")) return;
        setHistory({});
        saveQuizHistory({});
        setSession({ ok: 0, total: 0 });
        setPicked(null);
      };

      if (!questions.length) return null;

      return h("div", { className: "cwb-quiz-run", "data-layout-id": "quiz-run", "data-layout-label": "题库自测" },
        h("div", { className: "cwb-quiz-head" },
          h("div", null,
            h("b", null, "题库自测"),
            h("span", null, `本地练习记录 ${answeredTotal}/${questions.length} 题${answeredTotal ? ` · 正确率 ${accuracy}%` : ""} · 不写台账`),
          ),
          h("div", { className: "cwb-quiz-head-actions" },
            h("button", {
              className: "cwb-mini", type: "button",
              onClick: () => setSeed((value) => ((value + 1) % 9973) || 1),
              title: "打乱当前题池顺序",
            }, "随机换序"),
            h("button", { className: "cwb-mini", type: "button", onClick: randomOne, title: "从当前题池随机抽一题" }, "随机一题"),
            h("button", { className: "cwb-mini", type: "button", onClick: resetHistory, disabled: !answeredTotal }, "清空记录"),
          ),
        ),
        h("div", { className: "cwb-quiz-filters" },
          h("button", {
            type: "button", className: `cwb-quiz-chip ${chapter === "all" ? "is-on" : ""}`,
            onClick: () => setChapter("all"),
          }, `全部 ${questions.length}`),
          chapters.map((item) => h("button", {
            key: item.chapter, type: "button",
            className: `cwb-quiz-chip ${chapter === item.chapter ? "is-on" : ""}`,
            onClick: () => setChapter(item.chapter),
            title: `第${item.chapter}章 ${item.title}`,
          }, `第${item.chapter}章 · ${item.title}`)),
        ),
        h("div", { className: "cwb-quiz-bar" },
          h("label", { className: "cwb-quiz-only" },
            h("input", {
              type: "checkbox", checked: onlyWrong, disabled: !wrongCount,
              onChange: (event) => setOnlyWrong(event.target.checked),
            }),
            `只练答错的题（${wrongCount}）`,
          ),
          pool.length
            ? h("span", { className: "cwb-quiz-count" }, `第 ${Math.min(index, pool.length - 1) + 1} / ${pool.length} 题 · 第${current.chapter}章 ${current.chapterTitle}`)
            : null,
          h("span", { className: "cwb-quiz-keys" }, "键盘：A–D / 1–4 作答 · ← → 切题"),
        ),
        !pool.length
          ? h("div", { className: "cwb-quiz-empty" },
            onlyWrong ? "这章还没有答错的题，先取消「只练答错的题」刷一轮。" : "没有可用的题库数据（检查 05-工具\\题库.tsv）。")
          : prepared ? h("div", { className: "cwb-quiz-card" },
            h("div", { className: "cwb-quiz-question" }, prepared.question),
            h("div", { className: "cwb-quiz-options" },
              prepared.display.map((opt, pos) => {
                const isAnswer = picked !== null && pos === prepared.correctPos;
                const isWrongPick = picked === pos && pos !== prepared.correctPos;
                return h("button", {
                  key: pos, type: "button", disabled: picked !== null,
                  className: `cwb-quiz-option${isAnswer ? " is-answer" : ""}${isWrongPick ? " is-wrong" : ""}${picked === pos ? " is-picked" : ""}`,
                  onClick: () => choose(pos),
                }, h("b", null, "ABCD"[pos] || "?"), h("span", null, opt.text));
              }),
            ),
            picked !== null ? h("div", { className: `cwb-quiz-explain ${picked === prepared.correctPos ? "is-ok" : "is-bad"}` },
              h("div", { className: "cwb-quiz-verdict" },
                picked === prepared.correctPos ? "答对了" : "没答对",
                h("span", null, `答案 ${"ABCD"[prepared.correctPos]} · ${prepared.display[prepared.correctPos].text}`),
              ),
              prepared.explanation ? h("div", { className: "cwb-quiz-note" }, prepared.explanation) : null,
            ) : null,
            h("div", { className: "cwb-quiz-foot" },
              h("div", { className: "cwb-quiz-nav" },
                h("button", { className: "cwb-mini", type: "button", onClick: () => go(-1) }, "← 上一题"),
                h("button", { className: "cwb-mini primary", type: "button", onClick: () => go(1) }, index + 1 >= pool.length ? "回到第 1 题 →" : "下一题 →"),
              ),
              session.total ? h("span", { className: "cwb-quiz-session" }, `本次 ${session.ok}/${session.total} 正确`) : null,
            ),
          ) : null,
      );
    }

    function ResourcePanel() {
      const [state, setState] = react.useState({ status: "loading", data: null, error: null });
      const [preview, setPreview] = react.useState(null);
      const [previewList, setPreviewList] = react.useState([]);
      const [doc, setDoc] = react.useState(null);
      const initialResourcePrefs = react.useRef(null);
      if (!initialResourcePrefs.current) initialResourcePrefs.current = readResourcePrefs();
      const [view, setView] = react.useState(initialResourcePrefs.current.view);
      const [scope, setScope] = react.useState(initialResourcePrefs.current.scope);
      const [mode, setMode] = react.useState(initialResourcePrefs.current.mode);
      const [query, setQuery] = react.useState("");
      const [sort, setSort] = react.useState(initialResourcePrefs.current.sort);
      const [zoom, setZoom] = react.useState(1);
      const [detailTab, setDetailTab] = react.useState("map");
      const [focus, setFocus] = react.useState(false);
      const [outlineQuery, setOutlineQuery] = react.useState("");
      const [sourceState, setSourceState] = react.useState(null);
      const [copied, setCopied] = react.useState("");
      const [meta, setMeta] = react.useState(readMapMeta);
      const canvasRef = react.useRef(null);
      const dragRef = react.useRef(null);
      const resourceSearchRef = react.useRef(null);
      const layout = useLayoutMode();
      const [typePrefs, setTypePrefs] = useTypePrefs();

      const load = react.useCallback(async () => {
        setState((prev) => ({ ...prev, status: prev.data ? "ready" : "loading", error: null }));
        try {
          const res = await fetch(RESOURCES_URL, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：资源接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setState({ status: "ready", data: json, error: null });
        } catch (err) {
          setState((prev) => ({ status: "error", data: prev.data, error: err && err.message ? err.message : String(err) }));
        }
      }, []);

      react.useEffect(() => { void load(); }, [load]);
      react.useEffect(() => {
        try {
          window.localStorage.setItem(RESOURCE_PREF_KEY, JSON.stringify({ view, scope, mode, sort }));
        } catch {
          /* 本地存储不可用时只保留本次会话状态 */
        }
      }, [view, scope, mode, sort]);
      react.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
          if (preview) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
          if (target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select")) return;
          const input = resourceSearchRef.current;
          const root = input && typeof input.closest === "function" ? input.closest(".cwb-resource-board") : null;
          if (!input || !root || typeof root.getClientRects !== "function" || root.getClientRects().length === 0) return;
          event.preventDefault();
          input.focus();
          if (typeof input.select === "function") input.select();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [preview]);

      const updateMeta = (fn) => {
        setMeta((prev) => {
          const next = fn(prev);
          saveMapMeta(next);
          return next;
        });
      };

      const data = state.data || { stats: {}, mindmaps: [], simulations: [], docs: [], formulaRows: [] };
      const stats = data.stats || {};
      const baseMaps = data.mindmaps || [];
      const sims = data.simulations || [];
      const docs = data.docs || [];
      const favSet = new Set(meta.favorites);
      const masteredSet = new Set(meta.mastered);

      const categoryMeta = new Map();
      for (const item of baseMaps) {
        const name = item.category || item.group || "未分类";
        const current = categoryMeta.get(name) || { rank: item.categoryRank ?? 50, order: mapOrderValue(item) };
        current.rank = Math.min(current.rank, item.categoryRank ?? 50);
        current.order = Math.min(current.order, mapOrderValue(item));
        categoryMeta.set(name, current);
      }

      const maps = baseMaps.map((item) => {
        const defaultCategory = item.category || item.group || "未分类";
        const custom = meta.categories[item.path];
        const category = custom || defaultCategory;
        const customTags = meta.tags[item.path];
        const topics = customTags && customTags.length ? customTags : (item.topics || []);
        const info = categoryMeta.get(category) || {};
        return {
          ...item,
          defaultCategory,
          category,
          topics,
          customCategory: Boolean(custom && custom !== defaultCategory),
          categoryRank: info.rank ?? item.categoryRank ?? 50,
        };
      });

      const groupOrder = ["全流程"];
      const groupColor = {};
      const GROUP_PALETTE = ["#5b8cff", "#2ec4a6", "#a78bfa", "#f59e0b", "#ef4444", "#06b6d4", "#84cc16"];
      const groupNames = Array.from(new Set(maps.map((item) => item.group || "未分类"))).sort((a, b) => {
        const ai = groupOrder.indexOf(a);
        const bi = groupOrder.indexOf(b);
        if (ai < 0 && bi < 0) return a.localeCompare(b, "zh-Hans-CN");
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      });
      groupNames.forEach((name, index) => { groupColor[name] = GROUP_PALETTE[index % GROUP_PALETTE.length]; });
      const groupTree = groupNames.map((group) => {
        const items = maps.filter((item) => (item.group || "未分类") === group);
        const categoryMap = new Map();
        for (const item of items) {
          const current = categoryMap.get(item.category) || {
            id: `${group}::${item.category}`,
            label: item.category,
            count: 0,
            mastered: 0,
            rank: item.categoryRank ?? 50,
            order: mapOrderValue(item),
          };
          current.count += 1;
          if (masteredSet.has(item.path)) current.mastered += 1;
          current.rank = Math.min(current.rank, item.categoryRank ?? 50);
          current.order = Math.min(current.order, mapOrderValue(item));
          categoryMap.set(item.category, current);
        }
        const categories = Array.from(categoryMap.values()).sort((a, b) =>
          (a.rank - b.rank) || (a.order - b.order) || a.label.localeCompare(b.label, "zh-Hans-CN"));
        return {
          id: group,
          label: group,
          color: groupColor[group] || "#7c8aa5",
          count: items.length,
          mastered: items.filter((item) => masteredSet.has(item.path)).length,
          categories,
        };
      });

      const mapCount = maps.length;
      const simCount = sims.length;
      const masteredCount = maps.filter((item) => masteredSet.has(item.path)).length;
      const progressPct = mapCount ? Math.round((masteredCount / mapCount) * 100) : 0;
      const categoryCount = new Set(maps.map((item) => `${item.group}::${item.category}`)).size;
      const allCategories = Array.from(new Set(maps.map((item) => item.category))).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

      const scopeMatch = (item) => {
        if (scope === "all") return true;
        if (scope === "fav") return favSet.has(item.path);
        if (scope === "mastered") return masteredSet.has(item.path);
        if (scope === "recent") return Boolean(meta.recent[item.path]);
        if (scope.startsWith("group:")) return (item.group || "未分类") === scope.slice(6);
        if (scope.startsWith("category:")) {
          const [group, category] = scope.slice(9).split("::");
          return (item.group || "未分类") === group && item.category === category;
        }
        return true;
      };
      const scopeLabel = scope === "all" ? "全部资源"
        : scope === "fav" ? "收藏"
        : scope === "mastered" ? "已掌握"
        : scope === "recent" ? "最近浏览"
        : scope.startsWith("group:") ? scope.slice(6)
        : scope.startsWith("category:") ? scope.slice(9).split("::").join(" / ")
        : "全部资源";

      const q = query.trim().toLowerCase();
      const filteredMaps = maps
        .filter(scopeMatch)
        .filter((item) => {
          if (!q) return true;
          return [
            item.title,
            item.group,
            item.category,
            item.defaultCategory,
            item.chapter,
            item.subtitle,
            Array.isArray(item.topics) ? item.topics.join(" ") : "",
            item.path,
          ].join(" ").toLowerCase().includes(q);
        })
        .sort((a, b) => {
          if (sort === "recent") {
            const ar = Number(meta.recent[a.path] || 0);
            const br = Number(meta.recent[b.path] || 0);
            if (ar || br) return br - ar;
          }
          if (sort === "title") return String(a.title || "").localeCompare(String(b.title || ""), "zh-Hans-CN");
          return (mapSubjectRank(a) - mapSubjectRank(b))
            || ((a.categoryRank ?? 50) - (b.categoryRank ?? 50))
            || (mapOrderValue(a) - mapOrderValue(b))
            || String(a.title || "").localeCompare(String(b.title || ""), "zh-Hans-CN");
        });

      const recentItems = maps
        .filter((item) => meta.recent[item.path])
        .sort((a, b) => Number(meta.recent[b.path] || 0) - Number(meta.recent[a.path] || 0));
      const lastViewed = recentItems[0] || null;

      const openPreview = (item, list) => {
        const wasOpen = Boolean(preview);
        setPreview(item);
        setZoom(1);
        setPreviewList(Array.isArray(list) ? list : []);
        setSourceState(null);
        setCopied("");
        if (!wasOpen || !(item.source || item.nodeCount || item.outline)) {
          setDetailTab("map");
          setFocus(false);
        }
        updateMeta((prev) => ({ ...prev, recent: { ...prev.recent, [item.path]: Date.now() } }));
      };

      const toggleFavorite = (item) => {
        updateMeta((prev) => {
          const has = prev.favorites.includes(item.path);
          return {
            ...prev,
            favorites: has ? prev.favorites.filter((path) => path !== item.path) : [...prev.favorites, item.path],
          };
        });
      };

      const toggleMastered = (item) => {
        updateMeta((prev) => {
          const has = prev.mastered.includes(item.path);
          return {
            ...prev,
            mastered: has ? prev.mastered.filter((path) => path !== item.path) : [...prev.mastered, item.path],
          };
        });
      };

      const setCategory = (item, value) => {
        const nextValue = String(value || "").trim();
        updateMeta((prev) => {
          const categories = { ...prev.categories };
          if (!nextValue || nextValue === item.defaultCategory) delete categories[item.path];
          else categories[item.path] = nextValue;
          return { ...prev, categories };
        });
        setPreview((prev) => prev && prev.path === item.path
          ? { ...prev, category: nextValue || item.defaultCategory, customCategory: Boolean(nextValue && nextValue !== item.defaultCategory) }
          : prev);
      };

      const setTags = (item, value) => {
        const tags = String(value || "")
          .split(/[，,、;；]/)
          .map((tag) => tag.trim())
          .filter(Boolean)
          .slice(0, 8);
        updateMeta((prev) => {
          const tagMap = { ...prev.tags };
          if (tags.length) tagMap[item.path] = Array.from(new Set(tags));
          else delete tagMap[item.path];
          return { ...prev, tags: tagMap };
        });
        setPreview((prev) => prev && prev.path === item.path ? { ...prev, topics: tags } : prev);
      };

      const rawPreviewItems = previewList.length ? previewList : (preview ? [preview] : []);
      const previewItems = rawPreviewItems.map((item) => maps.find((map) => map.path === item.path) || item);
      const previewIndex = preview ? previewItems.findIndex((item) => item.path === preview.path) : -1;
      const previewPrev = previewIndex > 0 ? previewItems[previewIndex - 1] : null;
      const previewNext = previewIndex >= 0 && previewIndex < previewItems.length - 1 ? previewItems[previewIndex + 1] : null;
      const goPreview = (delta) => {
        let index = previewItems.findIndex((item) => preview && item.path === preview.path);
        if (index < 0) index = 0;
        const next = previewItems[index + delta];
        if (next) openPreview(next, previewItems);
      };

      const loadSource = react.useCallback(async (item) => {
        if (!item || !item.source) {
          setSourceState({ path: item ? item.path : "", text: "", loading: false, error: "这张导图没有同名 Markdown 源文件。" });
          return;
        }
        setSourceState({ path: item.path, text: "", loading: true, error: null });
        try {
          const res = await fetch(resourceUrl(item.source), { credentials: "include", cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          setSourceState({ path: item.path, text, loading: false, error: null });
        } catch (err) {
          setSourceState({
            path: item.path,
            text: "",
            loading: false,
            error: err && err.message ? err.message : String(err),
          });
        }
      }, []);

      react.useEffect(() => {
        if (!preview || detailTab !== "source" || !preview.source) return;
        if (sourceState && sourceState.path === preview.path) return;
        void loadSource(preview);
      }, [preview, detailTab, sourceState, loadSource]);

      react.useEffect(() => {
        if (!preview) return undefined;
        const onKey = (event) => {
          const tag = event.target && event.target.tagName;
          const typing = tag === "INPUT" || tag === "TEXTAREA" || (event.target && event.target.isContentEditable);
          if (event.key === "Escape") {
            if (focus) setFocus(false);
            else setPreview(null);
            return;
          }
          if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.key === "ArrowLeft" && previewPrev) {
            event.preventDefault();
            goPreview(-1);
            return;
          }
          if (event.key === "ArrowRight" && previewNext) {
            event.preventDefault();
            goPreview(1);
            return;
          }
          if (event.key.toLowerCase() === "f") {
            event.preventDefault();
            setFocus((value) => !value);
            return;
          }
          if (event.key.toLowerCase() === "s") {
            event.preventDefault();
            toggleFavorite(preview);
            return;
          }
          if (event.key.toLowerCase() === "m") {
            event.preventDefault();
            toggleMastered(preview);
            return;
          }
          if (event.key === "+" || event.key === "=") {
            if (detailTab !== "map") return;
            event.preventDefault();
            setZoom((value) => Math.min(4, Number((value + 0.15).toFixed(2))));
            return;
          }
          if (event.key === "-" || event.key === "_") {
            if (detailTab !== "map") return;
            event.preventDefault();
            setZoom((value) => Math.max(0.5, Number((value - 0.15).toFixed(2))));
            return;
          }
          if (event.key === "0") {
            if (detailTab !== "map") return;
            event.preventDefault();
            setZoom(1);
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [preview, focus, detailTab, previewPrev, previewNext, goPreview]);

      const copyText = async (text, key) => {
        const value = String(text || "");
        if (!value) return;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            await navigator.clipboard.writeText(value);
          } else {
            const area = document.createElement("textarea");
            area.value = value;
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            const ok = document.execCommand("copy");
            document.body.removeChild(area);
            if (!ok) throw new Error("copy failed");
          }
          setCopied(key);
        } catch {
          setCopied("copy-error");
        }
        window.setTimeout(() => setCopied(""), 1500);
      };

      const zoomBy = (delta) => {
        setZoom((value) => Math.min(4, Math.max(0.5, Number((value + delta).toFixed(2)))));
      };
      const startPan = (event) => {
        const canvas = canvasRef.current;
        if (!canvas || event.button !== 0) return;
        dragRef.current = { x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop };
        canvas.classList.add("is-dragging");
        try { canvas.setPointerCapture(event.pointerId); } catch { /* 指针捕获不可用时仍可拖动 */ }
      };
      const movePan = (event) => {
        const canvas = canvasRef.current;
        const drag = dragRef.current;
        if (!canvas || !drag) return;
        canvas.scrollLeft = drag.left - (event.clientX - drag.x);
        canvas.scrollTop = drag.top - (event.clientY - drag.y);
      };
      const endPan = (event) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        dragRef.current = null;
        canvas.classList.remove("is-dragging");
        try { canvas.releasePointerCapture(event.pointerId); } catch { /* 已释放 */ }
      };

      react.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const handleWheel = (event) => {
          if (!(event.ctrlKey || event.metaKey)) return;
          event.preventDefault();
          setZoom((value) => Math.min(4, Math.max(0.5, Number((value + (event.deltaY < 0 ? 0.12 : -0.12)).toFixed(2)))));
        };
        canvas.addEventListener("wheel", handleWheel, { passive: false });
        return () => canvas.removeEventListener("wheel", handleWheel);
      }, [preview, detailTab]);

      const openDoc = async (item) => {
        if (item.kind === "html" || item.kind === "note" || item.kind === "formula") {
          setDoc({ item, text: "", loading: false, error: null });
          return;
        }
        setDoc({ item, text: "", loading: true, error: null });
        try {
          const res = await fetch(resourceUrl(item.path), { credentials: "include", cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          setDoc({ item, text, loading: false, error: null });
        } catch (err) {
          setDoc({ item, text: "", loading: false, error: err && err.message ? err.message : String(err) });
        }
      };

      const stat = (label, value, hint) => h("div", { className: "cwb-rl-stat" },
        h("b", null, value ?? 0),
        h("span", null, label),
        hint ? h("em", null, hint) : null,
      );

      const card = (item, list) => {
        const isFav = favSet.has(item.path);
        const isMastered = masteredSet.has(item.path);
        const isLearning = !isMastered && Boolean(meta.recent[item.path]);
        const stateClass = isMastered ? "is-mastered" : isLearning ? "is-learning" : "is-new";
        const stateLabel = isMastered ? "已掌握" : isLearning ? "学习中" : "未开始";
        const accent = groupColor[item.group] || "#5b8cff";
        return h("div", {
          className: "cwb-rl-card", key: item.path, role: "button", tabIndex: 0,
          title: item.path,
          style: { "--cwb-rl-accent": accent },
          onClick: () => openPreview(item, list),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openPreview(item, list);
            }
          },
        },
          h("div", { className: "cwb-rl-thumb" },
            h("img", { src: resourceUrl(item.path), alt: item.title, loading: "lazy", draggable: false }),
            item.order ? h("span", { className: "cwb-rl-order" }, item.order) : null,
            h("button", {
              className: `cwb-rl-fav ${isFav ? "is-on" : ""}`,
              type: "button",
              title: isFav ? "取消收藏" : "收藏这张导图",
              "aria-label": isFav ? "取消收藏" : "收藏这张导图",
              onClick: (event) => { event.stopPropagation(); toggleFavorite(item); },
            }, isFav ? "★" : "☆"),
            isMastered || isLearning ? h("span", { className: `cwb-rl-state ${stateClass}` }, stateLabel) : null,
          ),
          h("div", { className: "cwb-rl-card-body" },
            h("b", { className: "cwb-rl-card-title" }, item.title),
            h("div", { className: "cwb-rl-card-meta" },
              h("span", { className: "cwb-rl-chip" }, item.category || item.group || "未分类"),
              item.customCategory ? h("span", { className: "cwb-rl-custom" }, "自定义") : null,
              item.chapter ? h("span", { className: "cwb-rl-chapter" }, item.chapter) : null,
            ),
            item.topics && item.topics.length
              ? h("div", { className: "cwb-rl-topics" }, item.topics.slice(0, 3).map((topic, index) => h("span", { key: index }, topic)))
              : null,
          ),
        );
      };

      const listRow = (item, list) => {
        const isFav = favSet.has(item.path);
        const isMastered = masteredSet.has(item.path);
        const accent = groupColor[item.group] || "#5b8cff";
        return h("div", {
          className: "cwb-rl-list-row", key: item.path, role: "button", tabIndex: 0,
          title: item.path,
          style: { "--cwb-rl-accent": accent },
          onClick: () => openPreview(item, list),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openPreview(item, list);
            }
          },
        },
          h("img", { className: "cwb-rl-list-thumb", src: resourceUrl(item.path), alt: "", loading: "lazy", draggable: false }),
          h("div", { className: "cwb-rl-list-main" },
            h("b", null, item.title),
            h("span", null, [item.group, item.category, item.chapter].filter(Boolean).join(" · ")),
            item.topics && item.topics.length
              ? h("div", { className: "cwb-rl-list-tags" }, item.topics.slice(0, 3).map((topic, index) => h("em", { key: index }, topic)))
              : null,
          ),
          h("div", { className: "cwb-rl-list-side" },
            isMastered ? h("span", { className: "cwb-rl-mini-state is-mastered" }, "已掌握") : null,
            h("button", {
              className: `cwb-rl-list-fav ${isFav ? "is-on" : ""}`,
              type: "button",
              title: isFav ? "取消收藏" : "收藏",
              onClick: (event) => { event.stopPropagation(); toggleFavorite(item); },
            }, isFav ? "★" : "☆"),
          ),
        );
      };

      const outlineRoot = preview && preview.outline && preview.outline.text ? preview.outline : null;
      const outlineBranches = outlineRoot && Array.isArray(outlineRoot.children) ? outlineRoot.children : [];
      const outlineColors = ["#5b8cff", "#2ec4a6", "#f59e0b", "#a78bfa", "#f472b6", "#38bdf8", "#84cc16", "#fb7185"];
      const countOutlineNodes = (node) => node
        ? 1 + (Array.isArray(node.children) ? node.children.reduce((sum, child) => sum + countOutlineNodes(child), 0) : 0)
        : 0;
      const outlineDepth = (node) => node
        ? 1 + (Array.isArray(node.children) && node.children.length
          ? Math.max(...node.children.map((child) => outlineDepth(child)))
          : 0)
        : 0;
      const nodeTotal = Number(preview && preview.nodeCount) || countOutlineNodes(outlineRoot);
      const depthTotal = Number(preview && preview.depth) || outlineDepth(outlineRoot);
      const isMindmapPreview = Boolean(preview && (preview.source || nodeTotal || outlineRoot));
      const activeDetailTab = isMindmapPreview ? detailTab : "map";
      const sourceViewState = sourceState && preview && sourceState.path === preview.path ? sourceState : null;
      const structureQuizProgress = preview && outlineRoot ? readQuizProgress(preview.path) : {};
      const structureQuizCards = preview && outlineRoot ? buildMindmapQuizCards(outlineRoot, false) : [];
      const structureQuizTested = structureQuizCards.filter((item) => structureQuizProgress[item.id]).length;
      const structureQuizDue = structureQuizCards.filter((item) => {
        const entry = structureQuizProgress[item.id];
        return !entry || !entry.due || entry.due <= localDateKey();
      }).length;
      const structureQuizMastered = structureQuizCards.filter((item) => {
        const entry = structureQuizProgress[item.id];
        return Boolean(entry) && entry.rating !== "again" && Number(entry.reps) >= 2 && Number(entry.interval) >= 3;
      }).length;
      const outlineNeedle = outlineQuery.trim().toLowerCase();
      const outlineView = outlineRoot ? (outlineNeedle ? filterOutlineNode(outlineRoot, outlineNeedle) : outlineRoot) : null;
      const outlineViewBranches = outlineView && Array.isArray(outlineView.children) ? outlineView.children : [];

      const previewTabContent = !preview ? null : activeDetailTab === "outline"
        ? h("div", { className: "cwb-rl-mm-scroll" },
            outlineRoot
              ? h(react.Fragment, null,
                  h("div", { className: "cwb-rl-mm-outline-head" },
                    h("b", null, outlineRoot.text),
                    h("span", null, `${nodeTotal} 个节点 · ${depthTotal} 层 · ${outlineBranches.length} 个分支`),
                  ),
                  h("div", { className: "cwb-rl-mm-quiz-summary" },
                    h("span", null, structureQuizCards.length
                      ? `导图闪卡 ${structureQuizCards.length} 张 · 已测 ${structureQuizTested} · 掌握 ${structureQuizMastered} · 到期 ${structureQuizDue}`
                      : "这张导图暂时没有可自测的分支"),
                    structureQuizCards.length
                      ? h("button", { type: "button", className: "cwb-rl-pill", onClick: () => setDetailTab("quiz") }, "去自测 →")
                      : null,
                  ),
                  h("div", { className: "cwb-rl-mm-outline-tools" },
                    h("input", {
                      className: "cwb-input cwb-rl-mm-search", type: "search",
                      value: outlineQuery, placeholder: "搜索大纲节点，如：根轨迹、稳态误差",
                      "aria-label": "搜索大纲节点",
                      onChange: (event) => setOutlineQuery(event.target.value),
                    }),
                    outlineQuery.trim()
                      ? h("button", { type: "button", className: "cwb-rl-pill", onClick: () => setOutlineQuery("") }, "清除")
                      : null,
                    h("button", {
                      type: "button", className: "cwb-rl-pill",
                      onClick: () => copyText(outlineToMarkdown(outlineView || outlineRoot), "outline"),
                    }, copied === "outline" ? "✓ 已复制大纲" : outlineNeedle ? "复制匹配大纲" : "复制大纲"),
                  ),
                  h("div", { className: "cwb-rl-mm-outline-tree" },
                    outlineViewBranches.length
                      ? outlineViewBranches.map((child, index) => h(MindmapOutlineNode, {
                          key: `${child.text}-${index}`,
                          node: child,
                          depth: 0,
                          accent: outlineColors[index % outlineColors.length],
                          path: [outlineRoot.text],
                          quizProgress: structureQuizProgress,
                          forceOpen: Boolean(outlineNeedle),
                        }))
                      : h("div", { className: "cwb-rl-mm-empty" }, outlineNeedle ? `没有匹配「${outlineQuery.trim()}」的节点。` : "这张导图只有根节点。"),
                  ),
                )
              : (preview && preview.topics && preview.topics.length
                  ? h("div", { className: "cwb-rl-mm-outline-tree" },
                      preview.topics.map((topic, index) => h("div", { className: "cwb-rl-mm-node-row", key: `${topic}-${index}` },
                        h("span", { className: "cwb-rl-mm-node-dot", style: { "--mm-accent": outlineColors[index % outlineColors.length] } }),
                        h("span", { className: "cwb-rl-mm-node-text" }, topic),
                      )),
                    )
                  : h("div", { className: "cwb-rl-mm-empty" }, "暂时读不到这张导图的 Mermaid 结构。")),
          )
        : activeDetailTab === "source"
          ? h("div", { className: "cwb-rl-mm-scroll" },
              h("div", { className: "cwb-rl-mm-source-tools" },
                h("span", null, (preview && preview.source) || "没有同名 Markdown 源文件"),
                preview && preview.source
                  ? h("button", {
                      className: "cwb-rl-pill",
                      type: "button",
                      disabled: !sourceViewState || sourceViewState.loading || !sourceViewState.text,
                      onClick: () => copyText(sourceViewState && sourceViewState.text, "source"),
                    }, copied === "source" ? "✓ 已复制" : copied === "copy-error" ? "复制失败" : "复制源码")
                  : null,
                preview && preview.source
                  ? h("button", {
                      className: "cwb-rl-pill",
                      type: "button",
                      onClick: () => copyText(preview.source, "path"),
                    }, copied === "path" ? "✓ 路径已复制" : copied === "copy-error" ? "复制失败" : "复制路径")
                  : null,
                preview && preview.source
                  ? h("a", {
                      className: "cwb-rl-pill",
                      href: resourceUrl(preview.source),
                      target: "_blank",
                      rel: "noopener noreferrer",
                    }, "打开源文件 ↗")
                  : null,
              ),
              !preview || !preview.source
                ? h("div", { className: "cwb-rl-mm-empty" }, "这张导图没有可读取的 Mermaid 源文件。")
                : !sourceViewState || sourceViewState.loading
                  ? h("div", { className: "cwb-rl-mm-empty" }, "正在读取 Mermaid 源码…")
                  : sourceViewState.error
                    ? h("div", { className: "cwb-rl-mm-empty" }, `读取失败：${sourceViewState.error}`)
                    : h("pre", { className: "cwb-rl-mm-source" }, sourceViewState.text),
              h("p", { className: "cwb-rl-mm-source-note" },
                "改完源文件后运行 python 05-工具\\build_mindmaps.py，PNG 会按同一棵树重建。"),
            )
        : activeDetailTab === "quiz"
          ? h(MindmapQuizPanel, {
              root: outlineRoot,
              title: preview.title,
              group: preview.group,
              path: preview.path,
            })
          : h("div", {
              className: "cwb-rl-mm-canvas",
              ref: canvasRef,
              onPointerDown: startPan,
              onPointerMove: movePan,
              onPointerUp: endPan,
              onPointerCancel: endPan,
              onDoubleClick: () => {
                setZoom((value) => (value > 1.05 ? 1 : 2));
                const canvas = canvasRef.current;
                if (canvas) { canvas.scrollLeft = 0; canvas.scrollTop = 0; }
              },
            },
              h("img", {
                src: resourceUrl(preview.path),
                alt: preview.title,
                draggable: false,
                style: { width: `${zoom * 100}%` },
              }),
              h("div", { className: "cwb-rl-mm-zoom-hint" },
                h("span", null, "拖拽平移 · Ctrl + 滚轮缩放 · 双击放大"),
              ),
            );

      const previewTabs = isMindmapPreview
        ? [["map", "导图"], ["outline", "结构"], ["source", "源码"], ["quiz", "自测"]]
        : [["map", "图片"]];

      const previewModal = preview ? h("div", { className: `cwb-rl-detail ${focus ? "is-focus" : ""}` },
        h("div", { className: "cwb-rl-detail-bar" },
          h("button", { className: "cwb-rl-detail-back", type: "button", onClick: () => setPreview(null) }, "← 返回知识地图"),
          h("span", { className: "cwb-rl-detail-hint" }, "← / → 切换 · F 沉浸 · + / − 缩放 · S 收藏 · M 掌握 · Esc 返回"),
          h("span", null, `${previewIndex + 1} / ${previewItems.length}`),
        ),
        h("div", { className: "cwb-rl-dialog", role: "region", "aria-label": preview.title },
          h("div", { className: "cwb-rl-dialog-head" },
            h("div", { className: "cwb-rl-dialog-title" },
              h("span", { className: "cwb-rl-kicker" }, `${preview.group || "知识地图"} · ${preview.category || "未分类"}`),
              h("b", null, preview.title),
              h("span", { className: "cwb-rl-dialog-sub" },
                [preview.chapter, preview.subtitle, nodeTotal ? `${nodeTotal} 个节点 · ${depthTotal} 层` : ""]
                  .filter(Boolean).join(" · ") || (isMindmapPreview ? "思维导图" : "仿真结果图"),
              ),
            ),
            h("div", { className: "cwb-rl-dialog-actions" },
              h("button", {
                className: `cwb-rl-pill ${favSet.has(preview.path) ? "is-on" : ""}`,
                type: "button",
                onClick: () => toggleFavorite(preview),
              }, favSet.has(preview.path) ? "★ 已收藏" : "☆ 收藏"),
              h("button", {
                className: `cwb-rl-pill ${masteredSet.has(preview.path) ? "is-on" : ""}`,
                type: "button",
                onClick: () => toggleMastered(preview),
              }, masteredSet.has(preview.path) ? "✓ 已掌握" : "标记掌握"),
              h("button", {
                className: `cwb-rl-pill ${focus ? "is-on" : ""}`,
                type: "button",
                title: "沉浸查看（F）",
                onClick: () => setFocus((value) => !value),
              }, focus ? "⤡ 退出沉浸" : "⛶ 沉浸"),
              h("a", { className: "cwb-rl-pill", href: resourceUrl(preview.path), target: "_blank", rel: "noopener noreferrer" }, "原图 ↗"),
              h("button", { className: "cwb-rl-pill cwb-rl-close", type: "button", onClick: () => setPreview(null), "aria-label": "关闭" }, "✕"),
            ),
          ),
          h("div", { className: "cwb-rl-dialog-tabs" },
            previewTabs.map(([id, label]) => h("button", {
              key: id,
              type: "button",
              className: activeDetailTab === id ? "is-on" : "",
              onClick: () => setDetailTab(id),
            }, label, id === "outline" && nodeTotal ? h("em", null, nodeTotal) : null)),
            activeDetailTab === "map"
              ? h("div", { className: "cwb-rl-mm-tools" },
                  h("button", { type: "button", onClick: () => zoomBy(-0.15), "aria-label": "缩小" }, "−"),
                  h("span", null, `${Math.round(zoom * 100)}%`),
                  h("button", { type: "button", onClick: () => zoomBy(0.15), "aria-label": "放大" }, "+"),
                  h("button", { type: "button", onClick: () => setZoom(1) }, "适应宽度"),
                )
              : null,
          ),
          h("div", { className: "cwb-rl-dialog-body" },
            previewTabContent,
            h("div", { className: "cwb-rl-dialog-foot" },
              h("div", { className: "cwb-rl-dialog-meta" },
                h("div", { className: "cwb-rl-edit" },
                  h("label", null, h("span", null, "分类"),
                    h("input", {
                      key: `cat-${preview.path}-${preview.category}`,
                      type: "text",
                      list: "cwb-rl-cat-options",
                      defaultValue: preview.category,
                      placeholder: "输入或选择分类",
                      onKeyDown: (event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } },
                      onBlur: (event) => setCategory(preview, event.target.value),
                    }),
                  ),
                  h("label", null, h("span", null, "标签"),
                    h("input", {
                      key: `tags-${preview.path}-${(preview.topics || []).join("|")}`,
                      type: "text",
                      defaultValue: (preview.topics || []).join("，"),
                      placeholder: "多个标签用逗号分隔",
                      onKeyDown: (event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } },
                      onBlur: (event) => setTags(preview, event.target.value),
                    }),
                  ),
                  preview.customCategory
                    ? h("button", { className: "cwb-rl-reset-cat", type: "button", onClick: () => setCategory(preview, "") }, "恢复默认分类")
                    : null,
                ),
                h("datalist", { id: "cwb-rl-cat-options" }, allCategories.map((name) => h("option", { key: name, value: name }))),
                preview.topics && preview.topics.length
                  ? h("div", { className: "cwb-rl-dialog-topics" }, preview.topics.map((topic, index) => h("span", { key: index }, topic)))
                  : null,
                h("div", { className: "cwb-rl-path" }, preview.path),
              ),
              h("div", { className: "cwb-rl-dialog-nav" },
                h("button", { className: "cwb-rl-pill", type: "button", disabled: !previewPrev, onClick: () => goPreview(-1) }, "← 上一张"),
                h("span", null, `${previewIndex + 1} / ${previewItems.length}`),
                h("button", { className: "cwb-rl-pill", type: "button", disabled: !previewNext, onClick: () => goPreview(1) }, "下一张 →"),
              ),
            ),
          ),
        ),
      ) : null;

      const docView = doc ? h("div", { className: "cwb-resource-doc" },
        h("div", { className: "cwb-resource-doc-head" },
          h("button", { className: "cwb-mini", type: "button", onClick: () => setDoc(null) }, "← 返回资源库"),
          h("b", null, doc.item.title),
          h("span", { className: "cwb-card-meta" }, doc.item.meta || ""),
        ),
        doc.loading ? h("div", { className: "cwb-empty" }, "正在读取…") : null,
        doc.error ? h("div", { className: "cwb-warn" }, doc.error) : null,
        doc.item.kind === "formula"
          ? h("div", { className: "cwb-resource-formula" },
              (data.formulaRows || []).length
                ? h("table", null,
                    h("thead", null, h("tr", null, h("th", null, "正面"), h("th", null, "背面"), h("th", null, "标签"))),
                    h("tbody", null, (data.formulaRows || []).map((row, index) => h("tr", { key: index },
                      h("td", null, row.front), h("td", null, row.back), h("td", null, row.tag),
                    ))),
                  )
                : h("div", { className: "cwb-empty" }, "公式卡片为空。"),
            )
          : null,
        doc.item.kind === "html"
          ? h("div", { className: "cwb-resource-note" },
              h("p", null, "学习驾驶舱是独立页面，包含总览、章节精华、思维导图、自测、诊断和规划。"),
              h("a", { href: resourceUrl(doc.item.path), target: "_blank", rel: "noopener noreferrer" }, "在新窗口打开学习驾驶舱 →"),
            )
          : null,
        doc.item.kind === "note"
          ? h("div", { className: "cwb-resource-note" },
              h("p", null, "读书档案 → 排薄弱章与逾期复习；需要先在驾驶舱导出学习档案。"),
              h("code", null, doc.item.hint),
            )
          : null,
        doc.item.kind === "markdown" && !doc.loading && !doc.error
          ? h("div", { className: "cwb-md cwb-resource-md", dangerouslySetInnerHTML: { __html: markdownToHtml(prepareResourceMarkdown(doc.text)) } })
          : null,
      ) : null;

      const tabs = [
        { id: "maps", label: "知识地图", count: mapCount },
        { id: "sims", label: "仿真实验", count: simCount },
        { id: "tools", label: "题库与工具", count: docs.length },
      ];

      const hero = h("div", { className: "cwb-rl-hero", "data-layout-id": "hero", "data-layout-label": "资源页标题" },
        h("div", { className: "cwb-rl-hero-copy" },
          h("span", { className: "cwb-rl-kicker" }, "KNOWLEDGE MAP · 学习资源库"),
          h("h3", null, "知识地图"),
          h("p", null, `${mapCount} 张导图 · ${categoryCount} 个分类 · ${groupTree.length} 个科目；先建框架，再按分类复习。`),
        ),
        h("div", { className: "cwb-rl-progress" },
          h("div", { className: "cwb-rl-progress-num" },
            h("b", null, `${masteredCount}/${mapCount}`),
            h("span", null, "已掌握"),
          ),
          h("div", { className: "cwb-rl-progress-bar" }, h("i", { style: { width: `${progressPct}%` } })),
        ),
      );

      const resume = lastViewed ? h("button", {
        className: "cwb-rl-resume", type: "button",
        "data-layout-id": "resume",
        "data-layout-label": "继续上次",
        onClick: () => openPreview(lastViewed, maps),
      },
        h("span", { className: "cwb-rl-resume-kicker" }, "继续上次"),
        h("b", null, lastViewed.title),
        h("span", { className: "cwb-rl-resume-go" }, "→"),
      ) : null;

      const treeItem = (id, label, count, extra) => h("button", {
        key: id,
        type: "button",
        className: `cwb-rl-tree-item ${scope === id ? "is-on" : ""}`,
        onClick: () => setScope(id),
      },
        h("span", null, label),
        h("em", null, count),
        extra || null,
      );

      const rail = h("aside", { className: "cwb-rl-rail" },
        h("div", { className: "cwb-rl-rail-head" },
          h("span", null, "分类"),
          h("em", null, categoryCount),
        ),
        treeItem("all", "全部资源", mapCount),
        h("div", { className: "cwb-rl-rail-smart" },
          treeItem("recent", "最近浏览", recentItems.length),
          treeItem("fav", "收藏", meta.favorites.length),
          treeItem("mastered", "已掌握", masteredCount),
        ),
        groupTree.map((group) => h("div", { className: "cwb-rl-tree-group", key: group.id },
          h("button", {
            type: "button",
            className: `cwb-rl-tree-group-head ${scope === `group:${group.id}` ? "is-on" : ""}`,
            onClick: () => setScope(`group:${group.id}`),
          },
            h("i", { style: { background: group.color } }),
            h("span", null, group.label),
            h("em", null, group.count),
          ),
          h("div", { className: "cwb-rl-tree-cats" },
            group.categories.map((cat) => h("button", {
              type: "button",
              key: cat.id,
              className: `cwb-rl-tree-item ${scope === `category:${cat.id}` ? "is-on" : ""}`,
              onClick: () => setScope(`category:${cat.id}`),
            },
              h("span", null, cat.label),
              h("em", null, cat.count),
              h("i", { className: "cwb-rl-tree-bar" },
                h("b", { style: { width: `${cat.count ? Math.round((cat.mastered / cat.count) * 100) : 0}%`, background: group.color } }),
              ),
            )),
          ),
        )),
      );

      const toolbar = h("div", { className: "cwb-rl-toolbar" },
        h("label", { className: "cwb-rl-search" },
          h("span", { className: "cwb-rl-search-icon" }, "⌕"),
          h("input", {
            ref: resourceSearchRef,
            type: "search",
            value: query,
            placeholder: "搜索标题、章节、标签…（按 / 聚焦）",
            "aria-keyshortcuts": "/",
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: (event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              if (query) setQuery("");
              else if (event.currentTarget && typeof event.currentTarget.blur === "function") event.currentTarget.blur();
            },
          }),
          query ? h("button", { className: "cwb-rl-clear", type: "button", onClick: () => setQuery(""), "aria-label": "清除搜索" }, "×") : null,
        ),
        h("div", { className: "cwb-rl-sort" },
          [["recommended", "推荐"], ["recent", "最近"], ["title", "名称"]].map(([id, label]) => h("button", {
            key: id,
            type: "button",
            className: sort === id ? "is-on" : "",
            onClick: () => setSort(id),
          }, label)),
        ),
        h("div", { className: "cwb-rl-view-switch", role: "group", "aria-label": "视图切换" },
          [["grid", "▦", "卡片视图"], ["list", "☰", "列表视图"], ["graph", "◌", "关系图谱"]].map(([id, icon, label]) => h("button", {
            key: id,
            type: "button",
            className: mode === id ? "is-on" : "",
            title: label,
            "aria-label": label,
            onClick: () => setMode(id),
          }, icon)),
        ),
      );

      const resultLine = h("div", { className: "cwb-rl-result" },
        h("b", null, `${filteredMaps.length} 张`),
        h("span", null, scopeLabel),
        (query || scope !== "all") ? h("button", {
          className: "cwb-rl-clear-result", type: "button",
          title: "清空搜索并把范围恢复为全部资源",
          onClick: () => { setQuery(""); setScope("all"); },
        }, (query && scope !== "all") ? "重置筛选" : query ? "清除搜索" : "重置筛选") : null,
        filteredMaps.length && view === "maps" ? h("button", {
          className: `cwb-rl-listcopy${copied === "map-list" ? " is-done" : ""}`, type: "button",
          title: "复制当前筛选结果的导图清单（Markdown 列表）",
          onClick: () => { void copyText(filteredMaps.map((item) => `- ${item.title}${item.category ? `（${item.category}）` : ""}`).join("\n"), "map-list"); },
        }, copied === "map-list" ? "已复制清单" : "复制清单") : null,
        filteredMaps.length && view === "maps" ? h("button", {
          className: "cwb-rl-random", type: "button",
          title: "从当前筛选结果中随机打开一张导图",
          onClick: () => {
            const pool = filteredMaps.length ? filteredMaps : maps;
            if (!pool.length) return;
            const pick = pool[Math.floor(Math.random() * pool.length)];
            openPreview(pick, pool);
          },
        }, "随机一张") : null,
        h("span", { className: "cwb-rl-shortcut-hint" }, "按 / 快速聚焦搜索 · Esc 清空 · 已记住上次筛选"),
      );

      const graphWidth = Math.max(440, groupTree.length * 140);
      const maxCats = groupTree.reduce((max, group) => Math.max(max, group.categories.length), 0);
      const graphHeight = Math.max(350, maxCats * 44 + 128);
      const graphGroups = groupTree.map((group, index) => {
        const x = (graphWidth / Math.max(1, groupTree.length)) * (index + 0.5);
        return {
          ...group,
          x,
          y: 92,
          cats: group.categories.map((cat, catIndex) => ({ ...cat, x, y: 142 + catIndex * 44 })),
        };
      });
      const shortLabel = (value, max) => {
        const text = String(value || "");
        return text.length > max ? `${text.slice(0, max - 1)}…` : text;
      };
      const graphView = h("div", { className: "cwb-rl-graph" },
        h("svg", { viewBox: `0 0 ${graphWidth} ${graphHeight}`, role: "img", "aria-label": "知识地图分类关系图" },
          graphGroups.map((group) => h("line", {
            key: `root-${group.id}`,
            x1: graphWidth / 2, y1: 50, x2: group.x, y2: group.y - 16,
            className: "cwb-rl-graph-line",
          })),
          graphGroups.map((group) => h("g", { key: `group-${group.id}` },
            group.cats.map((cat) => h("line", {
              key: `cat-${cat.id}`,
              x1: group.x, y1: group.y + 16, x2: cat.x, y2: cat.y - 10,
              className: "cwb-rl-graph-line",
            })),
          )),
          h("g", { className: "cwb-rl-graph-root" },
            h("rect", { x: graphWidth / 2 - 42, y: 20, width: 84, height: 30, rx: 15 }),
            h("text", { x: graphWidth / 2, y: 40 }, "知识地图"),
          ),
          graphGroups.map((group) => h("g", {
            key: `gnode-${group.id}`,
            className: `cwb-rl-gnode ${scope === `group:${group.id}` ? "is-on" : ""}`,
            style: { cursor: "pointer", "--cwb-rl-accent": group.color },
            onClick: () => setScope(`group:${group.id}`),
          },
            h("rect", { x: group.x - 54, y: group.y - 16, width: 108, height: 32, rx: 10 }),
            h("text", { x: group.x - 20, y: group.y + 4 }, shortLabel(group.label, 7)),
            h("text", { x: group.x + 36, y: group.y + 4, className: "cwb-rl-graph-count" }, group.count),
          )),
          graphGroups.map((group) => group.cats.map((cat) => h("g", {
            key: `cnode-${cat.id}`,
            className: `cwb-rl-cnode ${scope === `category:${cat.id}` ? "is-on" : ""}`,
            style: { cursor: "pointer", "--cwb-rl-accent": group.color },
            onClick: () => setScope(`category:${cat.id}`),
          },
            h("rect", { x: cat.x - 53, y: cat.y - 11, width: 106, height: 22, rx: 7 }),
            h("text", { x: cat.x - 45, y: cat.y + 4 }, shortLabel(cat.label, 8)),
            h("text", { x: cat.x + 39, y: cat.y + 4, className: "cwb-rl-graph-count" }, cat.count),
          ))),
        ),
        h("div", { className: "cwb-rl-graph-legend" },
          h("span", null, "点击科目或分类节点即可筛选"),
          h("span", null, `共 ${categoryCount} 个分类`),
        ),
      );

      const emptyTitle = scope === "fav" ? "还没有收藏的导图"
        : scope === "mastered" ? "还没有标记已掌握"
        : scope === "recent" ? "还没有浏览记录"
        : "没有匹配的导图";
      const emptyHint = scope === "fav" ? "点任意卡片右上角的星标，就能在这里集中复习。"
        : scope === "mastered" ? "打开导图后点「标记掌握」，这里会成为你的复习清单。"
        : scope === "recent" ? "打开任意导图后，最近浏览会自动出现在这里。"
        : "试试搜索「第 1 章」「重点」，或切换左侧分类。";
      const mapContent = filteredMaps.length
        ? (mode === "graph" ? graphView
          : mode === "list" ? h("div", { className: "cwb-rl-list" }, filteredMaps.map((item) => listRow(item, filteredMaps)))
          : h(LayoutGroup, {
              className: "cwb-rl-grid",
              page: "resource",
              group: "maps",
              editing: layout.editing,
              resetSignal: layout.resetSignal,
              items: filteredMaps.map((item) => ({
                id: item.path,
                label: item.title,
                handleSide: "left",
                node: card(item, filteredMaps),
              })),
            }))
        : h("div", { className: "cwb-rl-empty" },
            h("b", null, emptyTitle),
            h("span", null, emptyHint),
            scope !== "all" ? h("button", { className: "cwb-btn", type: "button", onClick: () => setScope("all") }, "看全部导图") : null,
          );

      const mapWorkspace = h(LayoutGroup, {
        className: "cwb-rl-workspace",
        page: "resource",
        group: "workspace",
        editing: layout.editing,
        resetSignal: layout.resetSignal,
        items: [
          { id: "rail", node: rail, label: "分类栏", handleSide: "left" },
          {
            id: "main",
            label: "资源列表",
            node: h("section", { className: "cwb-rl-main" },
              toolbar,
              resultLine,
              mapContent,
            ),
          },
        ],
      });

      const simView = h("div", { className: "cwb-rl-view" },
        h("div", { className: "cwb-rl-section-head" },
          h("div", null, h("h4", null, "仿真实验"), h("span", null, "Python 输出，点图放大")),
          h("span", { className: "cwb-rl-section-count" }, `${simCount} 张`),
        ),
        sims.length
          ? h(LayoutGroup, {
              className: "cwb-rl-grid",
              page: "resource",
              group: "sims",
              editing: layout.editing,
              resetSignal: layout.resetSignal,
              items: sims.map((item) => ({
                id: item.path,
                label: item.title,
                handleSide: "left",
                node: card(item, sims),
              })),
            })
          : h("div", { className: "cwb-rl-empty" }, h("b", null, "还没有仿真结果图"), h("span", null, "运行 02-仿真实验 里的脚本后会出现在这里。")),
      );

      const toolsView = h("div", { className: "cwb-rl-view" },
        h("div", { className: "cwb-rl-section-head" },
          h("div", null, h("h4", null, "题库与工具"), h("span", null, "题库可直接自测；文档点「查看」在面板内读")),
          h("span", { className: "cwb-rl-section-count" }, `${docs.length} 项`),
        ),
        h(QuizRunner, { quiz: data.quiz || null }),
        docs.map((item) => h("div", { className: "cwb-rl-doc-row", key: item.id },
          h("div", { className: "cwb-rl-doc-icon" }, item.kind === "html" ? "▶" : item.kind === "formula" ? "fx" : "≡"),
          h("div", { className: "cwb-rl-doc-info" },
            h("b", null, item.title),
            h("span", null, item.meta || ""),
            item.hint ? h("em", null, item.hint) : null,
          ),
          item.kind === "html"
            ? h("a", { className: "cwb-mini", href: resourceUrl(item.path), target: "_blank", rel: "noopener noreferrer" }, "打开")
            : h("button", { className: "cwb-mini", type: "button", onClick: () => { void openDoc(item); } }, item.kind === "note" ? "说明" : "查看"),
        )),
      );

      const workspaceNode = doc ? docView : (view === "maps" ? mapWorkspace : view === "sims" ? simView : toolsView);

      const statsWrap = h("div", {
        className: "cwb-rl-stats-wrap",
        "data-layout-id": "stats",
        "data-layout-label": "四个统计",
        "data-layout-handle": "left",
      },
        h(LayoutGroup, {
          className: "cwb-rl-stats",
          page: "resource",
          group: "stats",
          editing: layout.editing,
          resetSignal: layout.resetSignal,
          items: [
            { id: "mindmaps", label: "思维导图", node: stat("思维导图", stats.mindmaps, "张") },
            { id: "simulations", label: "仿真图", node: stat("仿真图", stats.simulations, "张") },
            { id: "quiz", label: "题库", node: stat("题库", stats.quiz, "题") },
            { id: "calculations", label: "计算题", node: stat("计算题", stats.calculations, "道") },
          ],
        }),
      );

      const resourceTools = h("div", {
        className: "cwb-rl-tools-wrap",
        "data-layout-id": "tools",
        "data-layout-label": "资源工具条",
      },
        h(LayoutGroup, {
          className: "cwb-rl-tools",
          page: "resource",
          group: "tools",
          editing: layout.editing,
          resetSignal: layout.resetSignal,
          items: [
            {
              id: "refresh",
              label: "刷新",
              node: h("button", { className: "cwb-rl-tool-btn", type: "button", onClick: () => { void load(); } }, "↻ 刷新"),
            },
            ...(docs.some((item) => item.id === "cockpit") ? [{
              id: "cockpit",
              label: "学习驾驶舱",
              node: h("a", { className: "cwb-rl-tool-btn", href: resourceUrl("05-工具/学习驾驶舱.html"), target: "_blank", rel: "noopener noreferrer" }, "驾驶舱 ↗"),
            }] : []),
            {
              id: "formulas",
              label: "公式卡计数",
              node: h("span", { className: "cwb-rl-tools-note" }, `公式卡 ${stats.formulas || 0} 张`),
            },
          ],
        }),
      );

      const tabGroup = h("div", {
        className: "cwb-rl-tabs-wrap",
        "data-layout-id": "tabs",
        "data-layout-label": "三个标签",
      },
        h(LayoutGroup, {
          className: "cwb-rl-tabs",
          page: "resource",
          group: "tabs",
          editing: layout.editing,
          resetSignal: layout.resetSignal,
          role: "tablist",
          ariaLabel: "资源标签",
          items: tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            node: h("button", {
              type: "button",
              role: "tab",
              "aria-selected": view === tab.id,
              className: `cwb-rl-tab ${view === tab.id ? "is-on" : ""}`,
              onClick: () => setView(tab.id),
            }, h("span", null, tab.label), h("em", null, tab.count)),
          })),
        }),
      );

      const normalBody = h(Card, {
        title: "学习资源",
        meta: `${mapCount} 导图 · ${categoryCount} 分类`,
        className: "cwb-page-dark",
        actions: [h(TypeMenu, { key: "typemenu" }), ...(layoutActions(layout) || [])],
      },
        h("div", { className: "cwb-rl" },
          h(LayoutHint, { editing: layout.editing }),
          h(LayoutGroup, {
            className: "cwb-rl-top",
            page: "resource",
            group: "top",
            editing: layout.editing,
            resetSignal: layout.resetSignal,
          },
            hero,
            resume,
            statsWrap,
            resourceTools,
            tabGroup,
            h("div", {
              className: "cwb-rl-workspace-block",
              "data-layout-id": "workspace",
              "data-layout-label": "资源工作区",
            }, workspaceNode),
          ),
          state.error ? h("div", { className: "cwb-warn" }, state.error) : null,
        ),
      );

      const board = (node) => h("div", { className: "cwb-board cwb-resource-board", ...typeRootAttrs(typePrefs) }, node);

      return preview
        ? board(h(Card, { title: "学习资源", meta: `${mapCount} 导图 · ${categoryCount} 分类`, className: "cwb-page-dark" },
            h("div", { className: `cwb-rl ${focus ? "cwb-rl-focusing" : ""}` }, previewModal)))
        : board(normalBody);
    }

    function VideoPanel(props) {
      const [state, setState] = react.useState({ status: "loading", data: null, error: null });
      const [query, setQuery] = react.useState("");
      const [category, setCategory] = react.useState("全部");
      const [sort, setSort] = react.useState("added");
      const [statusFilter, setStatusFilter] = react.useState("all");
      const [favoriteIds, setFavoriteIds] = react.useState(() => readVideoFavorites());
      const [playlistOpen, setPlaylistOpen] = react.useState(false);
      const [playlistQuery, setPlaylistQuery] = react.useState("");
      const [playlistFavOnly, setPlaylistFavOnly] = react.useState(false);
      const [selectedId, setSelectedId] = react.useState("");
      const [editingNotes, setEditingNotes] = react.useState(false);
      const [noteDraft, setNoteDraft] = react.useState("");
      const [notice, setNotice] = react.useState(null);
      const [saveBusy, setSaveBusy] = react.useState(false);
      const [askText, setAskText] = react.useState("");
      const [asking, setAsking] = react.useState(false);
      const [markers, setMarkers] = react.useState([]);
      const [markerDraft, setMarkerDraft] = react.useState("");
      const [markerEditing, setMarkerEditing] = react.useState(false);
      const [markerBusy, setMarkerBusy] = react.useState(false);
      const [currentTime, setCurrentTime] = react.useState(0);
      const [duration, setDuration] = react.useState(0);
      const [buffered, setBuffered] = react.useState(0);
      const [playing, setPlaying] = react.useState(false);
      const [muted, setMuted] = react.useState(false);
      const [rate, setRate] = react.useState(() => {
        const value = Number(readVideoPref(VIDEO_PREFS.rate, "1"));
        return VIDEO_RATES.includes(value) ? value : 1;
      });
      const [loop, setLoop] = react.useState(() => readVideoPref(VIDEO_PREFS.loop, "0") === "1");
      const [autoplayNext, setAutoplayNext] = react.useState(() => readVideoPref(VIDEO_PREFS.next, "1") !== "0");
      const [background, setBackground] = react.useState(() => readVideoPref(VIDEO_PREFS.background, "0") === "1");
      const [minimized, setMinimized] = react.useState(false);
      const [subtitleUrl, setSubtitleUrl] = react.useState("");
      const [subtitleLabel, setSubtitleLabel] = react.useState("");
      const [subtitleOn, setSubtitleOn] = react.useState(true);
      const [subtitleBusy, setSubtitleBusy] = react.useState(false);
      const [subtitleError, setSubtitleError] = react.useState("");
      const [subtitleMenu, setSubtitleMenu] = react.useState(false);
      const [categoryOpen, setCategoryOpen] = react.useState(false);
      const [categoryDraft, setCategoryDraft] = react.useState("");
      const [categoryEdit, setCategoryEdit] = react.useState(null);
      const [categoryBusy, setCategoryBusy] = react.useState(false);
      const [importOpen, setImportOpen] = react.useState(false);
      const [importTab, setImportTab] = react.useState("upload");
      const [importForm, setImportForm] = react.useState({ title: "", category: "未分类", url: "", file: null });
      const [importBusy, setImportBusy] = react.useState(false);
      const [importError, setImportError] = react.useState(null);
      const [playSrc, setPlaySrc] = react.useState("");
      const [playLoading, setPlayLoading] = react.useState(false);
      const [playError, setPlayError] = react.useState(null);
      const lastHistoryAt = react.useRef(0);
      const startSent = react.useRef(false);
      const resumeDone = react.useRef(false);
      const resumeTarget = react.useRef(0);
      const closingRef = react.useRef(false);
      const videoRef = react.useRef(null);
      const stageRef = react.useRef(null);
      const videoSearchRef = react.useRef(null);
      const subtitleInputRef = react.useRef(null);
      const autoNextTimer = react.useRef(0);
      const autoNextPlay = react.useRef(false);
      const externalResume = react.useRef(null);
      const [typePrefs, setTypePrefs] = useTypePrefs();

      const load = react.useCallback(async (force) => {
        try {
          const url = new URL(VIDEOS_URL + (force ? "?refresh=1" : ""), document.baseURI).href;
          const res = await fetch(url, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setState({ status: "ready", data: json, error: json.error || null });
        } catch (err) {
          setState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: err && err.message ? err.message : String(err),
          }));
        }
      }, []);

      react.useEffect(() => {
        void load(false);
        const timer = setInterval(() => { void load(false); }, 60000);
        return () => clearInterval(timer);
      }, [load]);

      react.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
          if (target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select")) return;
          const input = videoSearchRef.current;
          const board = input && typeof input.closest === "function" ? input.closest(".cwb-video-board") : null;
          if (!input || !board || typeof board.getClientRects !== "function" || board.getClientRects().length === 0) return;
          if (board.querySelector(".cwb-video-modal")) return;
          event.preventDefault();
          input.focus();
          if (typeof input.select === "function") input.select();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);

      const data = state.data || {};
      const videos = Array.isArray(data.videos) ? data.videos : [];
      const categories = Array.isArray(data.categories) ? data.categories : [];
      const counts = react.useMemo(() => {
        const result = new Map();
        for (const video of videos) {
          const key = video.category || "未分类";
          result.set(key, (result.get(key) || 0) + 1);
        }
        return result;
      }, [videos]);
      const favoriteSet = react.useMemo(() => new Set(favoriteIds), [favoriteIds]);
      const filtered = react.useMemo(() => {
        const needle = query.trim().toLowerCase();
        const list = videos.filter((video) => {
          if (category !== "全部" && (video.category || "未分类") !== category) return false;
          if (statusFilter === "learning" && !(videoPercent(video) > 0 && videoPercent(video) < 95)) return false;
          if (statusFilter === "done" && videoPercent(video) < 95) return false;
          if (statusFilter === "fresh" && videoPercent(video) > 0) return false;
          if (statusFilter === "noted" && !String(video.notes || "").trim()) return false;
          if (statusFilter === "starred" && !favoriteSet.has(video.id)) return false;
          if (!needle) return true;
          return `${video.title || ""} ${video.category || ""} ${video.notes || ""}`.toLowerCase().includes(needle);
        });
        return list.sort((a, b) => {
          if (sort === "title") return String(a.title || "").localeCompare(String(b.title || ""), "zh-CN");
          if (sort === "progress") {
            const rank = (video) => { const p = videoPercent(video); return p > 0 && p < 95 ? 0 : p <= 0 ? 1 : 2; };
            const diff = rank(a) - rank(b);
            if (diff !== 0) return diff;
            if (rank(a) === 0) return videoPercent(b) - videoPercent(a);
            const at = a.history && a.history.updated_at ? new Date(a.history.updated_at).getTime() : 0;
            const bt = b.history && b.history.updated_at ? new Date(b.history.updated_at).getTime() : 0;
            return bt - at;
          }
          if (sort === "watched") {
            const at = a.history && a.history.updated_at ? new Date(a.history.updated_at).getTime() : 0;
            const bt = b.history && b.history.updated_at ? new Date(b.history.updated_at).getTime() : 0;
            return bt - at;
          }
          const at = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bt = b.created_at ? new Date(b.created_at).getTime() : 0;
          return bt - at;
        });
      }, [videos, query, category, sort, statusFilter, favoriteSet]);
      const lastWatched = videos
        .filter((video) => video.history && Number(video.history.position) > 0)
        .sort((a, b) => {
          const at = new Date(a.history.updated_at || 0).getTime();
          const bt = new Date(b.history.updated_at || 0).getTime();
          return bt - at;
        })[0] || null;
      const selected = videos.find((video) => video.id === selectedId) || null;
      const selectedPlayUrl = selected
        ? (String(selected.play_url || "").startsWith("http")
          ? selected.play_url
          : (selected.play_url ? new URL(selected.play_url, document.baseURI).href : ""))
        : "";
      const selectedIsLocal = Boolean(selected && selected.source === "local");
      const selectedSubtitleUrl = selected ? String(selected.subtitle_url || "") : "";
      const selectedNoteStamps = Array.from(new Set(String((selected && selected.notes) || "").match(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g) || []));
      const watchedCount = videos.filter((video) => video.history && Number(video.history.position) > 0).length;
      const statusCounts = react.useMemo(() => ({
        all: videos.length,
        learning: videos.filter((video) => { const p = videoPercent(video); return p > 0 && p < 95; }).length,
        fresh: videos.filter((video) => videoPercent(video) <= 0).length,
        done: videos.filter((video) => videoPercent(video) >= 95).length,
        noted: videos.filter((video) => String(video.notes || "").trim().length > 0).length,
        starred: videos.filter((video) => favoriteSet.has(video.id)).length,
      }), [videos, favoriteSet]);
      const toggleFavoriteVideo = (video) => {
        if (!video || !video.id) return;
        const has = favoriteIds.includes(video.id);
        setFavoriteIds(has ? favoriteIds.filter((id) => id !== video.id) : [...favoriteIds, video.id]);
        setNotice(has ? "已取消收藏" : "已收藏：之后点「收藏」筛选就能快速找到");
      };

      react.useEffect(() => {
        let cancelled = false;
        let objectUrl = "";
        setPlaySrc("");
        setPlayError(null);
        setPlayLoading(false);
        if (!selected || !selectedPlayUrl) return undefined;
        if (!selectedIsLocal) {
          setPlaySrc(selectedPlayUrl);
          return undefined;
        }
        // 本地视频先整段取成 Blob：dsh-app 协议下 <video> 的 seekable 是 [0,0]，
        // 直接挂流地址会导致进度条拖不动、断点续播也跳不过去；Blob 的 seekable 正常。
        setPlayLoading(true);
        void (async () => {
          try {
            const res = await fetch(selectedPlayUrl, { credentials: "include", cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            if (cancelled) return;
            objectUrl = URL.createObjectURL(blob);
            setPlaySrc(objectUrl);
          } catch (error) {
            if (!cancelled) setPlayError(`视频载入失败：${error && error.message ? error.message : error}`);
          } finally {
            if (!cancelled) setPlayLoading(false);
          }
        })();
        return () => {
          cancelled = true;
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
      }, [selectedId, selectedPlayUrl, selectedIsLocal]);

      react.useEffect(() => {
        setEditingNotes(false);
        setNoteDraft(selected ? (selected.notes || VIDEO_NOTE_TEMPLATE) : "");
        setNotice(null);
        setAskText("");
        setAsking(false);
        setMarkers(selected && Array.isArray(selected.markers) ? selected.markers : []);
        setMarkerDraft("");
        setMarkerEditing(false);
        setMarkerBusy(false);
        setDuration(Number(selected && selected.history && selected.history.duration) || 0);
        setCurrentTime(Number(selected && selected.history && selected.history.position) || 0);
        setBuffered(0);
        setPlaying(false);
        setMinimized(false);
        setSubtitleMenu(false);
        setSubtitleError("");
        setSubtitleOn(true);
        lastHistoryAt.current = 0;
        startSent.current = false;
        resumeDone.current = false;
        resumeTarget.current = 0;
        if (autoNextTimer.current) {
          window.clearTimeout(autoNextTimer.current);
          autoNextTimer.current = 0;
        }
        if (selectedId) closingRef.current = false;
      }, [selectedId]);

      react.useEffect(() => { writeVideoPref(VIDEO_PREFS.rate, rate); }, [rate]);
      react.useEffect(() => { writeVideoPref(VIDEO_PREFS.loop, loop ? "1" : "0"); }, [loop]);
      react.useEffect(() => { writeVideoPref(VIDEO_PREFS.next, autoplayNext ? "1" : "0"); }, [autoplayNext]);
      react.useEffect(() => { writeVideoPref(VIDEO_PREFS.background, background ? "1" : "0"); }, [background]);
      react.useEffect(() => { writeVideoPref(VIDEO_PREFS.fav, JSON.stringify(favoriteIds)); }, [favoriteIds]);

      react.useEffect(() => {
        let cancelled = false;
        let objectUrl = "";
        setSubtitleUrl("");
        setSubtitleLabel("");
        setSubtitleError("");
        if (!selected || !selectedSubtitleUrl) {
          setSubtitleBusy(false);
          return undefined;
        }
        setSubtitleBusy(true);
        void (async () => {
          try {
            const res = await fetch(new URL(selectedSubtitleUrl, document.baseURI).href, { credentials: "include", cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const raw = await res.text();
            if (cancelled) return;
            const vtt = srtToVtt(raw);
            if (!vtt) throw new Error("字幕内容为空");
            objectUrl = URL.createObjectURL(new Blob([vtt], { type: "text/vtt;charset=utf-8" }));
            setSubtitleUrl(objectUrl);
            setSubtitleLabel(selected.subtitle_name || "中文字幕");
          } catch (error) {
            if (!cancelled) setSubtitleError(`字幕载入失败：${error && error.message ? error.message : error}`);
          } finally {
            if (!cancelled) setSubtitleBusy(false);
          }
        })();
        return () => {
          cancelled = true;
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
      }, [selectedId, selectedSubtitleUrl]);

      react.useEffect(() => {
        const player = videoRef.current;
        if (!player) return undefined;
        const applyMode = () => {
          const tracks = player.textTracks ? Array.from(player.textTracks) : [];
          for (const track of tracks) track.mode = subtitleOn && subtitleUrl ? "showing" : "hidden";
        };
        applyMode();
        const timer = window.setTimeout(applyMode, 150);
        return () => window.clearTimeout(timer);
      }, [subtitleOn, subtitleUrl, selectedId]);

      react.useEffect(() => {
        const openFromBackground = (detail) => {
          if (!detail || !detail.id) return;
          const video = videos.find((item) => item.id === detail.id);
          if (!video) return;
          const time = Math.max(0, Number(detail.time) || 0);
          try { window.sessionStorage.removeItem(VIDEO_BG_PENDING); } catch { /* 无 sessionStorage */ }
          externalResume.current = { id: video.id, time, rate: Number(detail.rate) || rate, play: true };
          setMinimized(false);
          if (selectedId === video.id && videoRef.current) {
            const player = videoRef.current;
            try { player.currentTime = Math.min(time, Number(player.duration) || time); } catch { /* 还没加载完 */ }
            setCurrentTime(time);
            void player.play()
              .then(() => window.dispatchEvent(new CustomEvent(VIDEO_BG_STOP)))
              .catch(() => {});
          } else {
            setSelectedId(video.id);
          }
        };
        const onExpand = (event) => openFromBackground(event && event.detail);
        const onClosed = () => {
          if (selectedId && minimized) closeVideo();
        };
        window.addEventListener(VIDEO_BG_EXPAND, onExpand);
        window.addEventListener(VIDEO_BG_CLOSED, onClosed);
        return () => {
          window.removeEventListener(VIDEO_BG_EXPAND, onExpand);
          window.removeEventListener(VIDEO_BG_CLOSED, onClosed);
        };
      }, [videos, selectedId, rate, minimized]);

      react.useEffect(() => {
        if (selectedId || !videos.length) return;
        let pending = null;
        try { pending = JSON.parse(window.sessionStorage.getItem(VIDEO_BG_PENDING) || "null"); } catch { pending = null; }
        if (!pending || !pending.id) return;
        const video = videos.find((item) => item.id === pending.id);
        if (!video) return;
        try { window.sessionStorage.removeItem(VIDEO_BG_PENDING); } catch { /* 无 sessionStorage */ }
        externalResume.current = { id: video.id, time: Math.max(0, Number(pending.time) || 0), rate: Number(pending.rate) || rate, play: true };
        setMinimized(false);
        setSelectedId(video.id);
      }, [videos, selectedId, rate]);

      const openVideo = (video, autoplay = false) => {
        if (isBilibiliVideoUrl(video && video.url)) {
          const win = window.open(video.url, "_blank");
          if (!win) setNotice("浏览器拦截了新窗口，请复制 B 站链接手动打开");
          return;
        }
        if (autoNextTimer.current) {
          window.clearTimeout(autoNextTimer.current);
          autoNextTimer.current = 0;
        }
        autoNextPlay.current = Boolean(autoplay);
        externalResume.current = null;
        setSelectedId(video.id);
        setMinimized(false);
        setPlaylistOpen(false);
        setPlaylistQuery("");
        setPlaylistFavOnly(false);
        setSubtitleMenu(false);
        setCategoryOpen(false);
        setImportError(null);
      };

      const closeVideo = () => {
        closingRef.current = true;
        if (autoNextTimer.current) {
          window.clearTimeout(autoNextTimer.current);
          autoNextTimer.current = 0;
        }
        const player = videoRef.current;
        if (player) {
          try { player.pause(); } catch { /* 已卸载 */ }
          if (selected) saveHistory(selected, player.currentTime, player.duration, false);
        }
        setSelectedId("");
        setMinimized(false);
        setPlaylistOpen(false);
        setPlaylistQuery("");
        setPlaylistFavOnly(false);
        setSubtitleMenu(false);
        window.dispatchEvent(new CustomEvent(VIDEO_BG_STOP));
      };

      const minimizePlayer = () => {
        if (!selected || !selectedPlayUrl) return;
        const player = videoRef.current;
        const time = Math.max(0, Number(player && player.currentTime) || currentTime || 0);
        const total = Math.max(0, Number(player && player.duration) || duration || 0);
        const wasPlaying = player ? !player.paused : playing;
        if (player) {
          try { player.pause(); } catch { /* 已卸载 */ }
          saveHistory(selected, time, total, false);
        }
        setBackground(true);
        setMinimized(true);
        setPlaylistOpen(false);
        setPlaylistQuery("");
        setPlaylistFavOnly(false);
        setSubtitleMenu(false);
        setCategoryOpen(false);
        window.dispatchEvent(new CustomEvent(VIDEO_BG_START, {
          detail: {
            id: selected.id,
            title: selected.title || "未命名网课",
            category: selected.category || "未分类",
            local: selectedIsLocal,
            src: selectedIsLocal ? "" : playSrc,
            streamUrl: selectedPlayUrl,
            time,
            duration: total,
            rate,
            loop,
            muted,
            playing: wasPlaying,
          },
        }));
        setNotice("已切到后台播放，切换标签也会继续；点悬浮条可展开");
      };

      const togglePlay = () => {
        const player = videoRef.current;
        if (!player) return;
        if (player.paused) {
          player.play().catch((error) => setNotice(`播放失败：${error && error.message ? error.message : error}`));
        } else {
          player.pause();
        }
      };

      const seekTo = (value) => {
        const player = videoRef.current;
        if (!player) return;
        const total = Number(player.duration) || duration || 0;
        const next = Math.max(0, Math.min(total || Number.MAX_SAFE_INTEGER, Number(value) || 0));
        try { player.currentTime = next; } catch { /* 还没加载完 */ }
        setCurrentTime(next);
      };

      const seekFromClientX = (clientX, bar) => {
        if (!bar) return;
        const rect = bar.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        seekTo(ratio * (Number(videoRef.current && videoRef.current.duration) || duration || 0));
      };

      const changeRate = (value) => {
        const next = Number(value) || 1;
        setRate(next);
        if (videoRef.current) videoRef.current.playbackRate = next;
      };

      const toggleLoop = () => {
        const next = !loop;
        setLoop(next);
        if (next && autoplayNext) setAutoplayNext(false);
        if (videoRef.current) videoRef.current.loop = next;
        setNotice(next ? "循环播放已开：播完自动重播" : "循环播放已关");
      };

      const toggleAutoplayNext = () => {
        const next = !autoplayNext;
        setAutoplayNext(next);
        if (next && loop) {
          setLoop(false);
          if (videoRef.current) videoRef.current.loop = false;
        }
        setNotice(next ? "自动连播已开：播完接当前列表的下一个" : "自动连播已关");
      };

      const toggleMute = () => {
        const player = videoRef.current;
        if (!player) return;
        player.muted = !player.muted;
        setMuted(player.muted);
      };

      const toggleFullscreen = () => {
        const node = stageRef.current;
        if (!node) return;
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
        } else if (node.requestFullscreen) {
          void node.requestFullscreen().catch((error) => setNotice(`全屏失败：${error && error.message ? error.message : error}`));
        }
      };

      react.useEffect(() => {
        if (!selectedId || categoryOpen || importOpen) return undefined;
        const onKey = (event) => {
          if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
          const target = event.target;
          const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
          if (tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable)) return;
          if (event.code === "Space" || event.key === " ") {
            if (tag === "button" || tag === "a") return;
            event.preventDefault();
            togglePlay();
            return;
          }
          const player = videoRef.current;
          if (!player) return;
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            seekTo((Number(player.currentTime) || 0) - 5);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            seekTo((Number(player.currentTime) || 0) + 5);
          } else if (event.key.toLowerCase() === "f") {
            event.preventDefault();
            toggleFullscreen();
          } else if (event.key.toLowerCase() === "m") {
            event.preventDefault();
            toggleMute();
          } else if (event.key === "[" || event.key === "]") {
            event.preventDefault();
            const curIdx = VIDEO_RATES.indexOf(rate);
            const baseIdx = curIdx < 0 ? 2 : curIdx;
            const nextIdx = Math.max(0, Math.min(VIDEO_RATES.length - 1, baseIdx + (event.key === "]" ? 1 : -1)));
            if (nextIdx !== curIdx) {
              changeRate(VIDEO_RATES[nextIdx]);
              setNotice(`倍速 ${VIDEO_RATES[nextIdx]}x`);
            }
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [selectedId, categoryOpen, importOpen, duration, rate]);

      const saveHistory = (video, position, duration, start) => {
        if (!video || !video.id) return;
        const pos = Math.max(0, Number(position) || 0);
        const dur = Math.max(0, Number(duration) || 0);
        const percent = dur > 0 ? Math.min(100, Math.round((pos / dur) * 1000) / 10) : 0;
        setState((prev) => {
          if (!prev.data) return prev;
          return {
            ...prev,
            data: {
              ...prev.data,
              videos: prev.data.videos.map((item) => item.id === video.id
                ? {
                  ...item,
                  history: {
                    position: pos,
                    duration: dur,
                    percent,
                    plays: Math.max(1, Number(item.history && item.history.plays) || 0),
                    updated_at: new Date().toISOString(),
                  },
                }
                : item),
            },
          };
        });
        void fetch(new URL(VIDEOS_URL, document.baseURI).href, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "history", id: video.id, position: pos, duration: dur, start: Boolean(start) }),
        }).catch(() => {});
      };

      const postVideoAction = async (body) => {
        const res = await fetch(new URL(VIDEOS_URL, document.baseURI).href, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || `HTTP ${res.status}`);
        return json;
      };

      const saveMarkerList = async (next, message) => {
        if (!selected) return false;
        setMarkerBusy(true);
        try {
          const json = await postVideoAction({ action: "update", id: selected.id, markers: next });
          const saved = Array.isArray(json.video && json.video.markers) ? json.video.markers : next;
          setMarkers(saved);
          setState((prev) => {
            if (!prev.data) return prev;
            return {
              ...prev,
              data: {
                ...prev.data,
                videos: prev.data.videos.map((item) => item.id === selected.id ? { ...item, markers: saved } : item),
              },
            };
          });
          setNotice(message);
          return true;
        } catch (error) {
          setNotice(`节点保存失败：${error && error.message ? error.message : error}`);
          return false;
        } finally {
          setMarkerBusy(false);
        }
      };

      const startMarker = () => {
        if (!selected) return;
        setMarkerDraft(`节点 ${videoClock(currentTime)}`);
        setMarkerEditing(true);
      };

      const addMarker = async () => {
        if (!selected || markerBusy) return;
        const player = videoRef.current;
        const time = Math.max(0, Number(player && player.currentTime) || currentTime || 0);
        if (markers.some((marker) => Math.abs(Number(marker.time) - time) < 0.35)) {
          setNotice("这个时间点已经有节点了");
          setMarkerEditing(false);
          return;
        }
        const label = markerDraft.trim() || `节点 ${videoClock(time)}`;
        const next = [...markers, {
          id: `m-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 5)}`,
          time,
          label: label.slice(0, 80),
          created_at: new Date().toISOString(),
        }].sort((a, b) => a.time - b.time);
        const saved = await saveMarkerList(next, `已在 ${videoClock(time)} 标记「${label.slice(0, 80)}」`);
        if (saved) {
          setMarkerEditing(false);
          setMarkerDraft("");
        }
      };

      const removeMarker = async (markerId) => {
        if (!selected || markerBusy) return;
        const next = markers.filter((marker) => marker.id !== markerId);
        await saveMarkerList(next, "节点已删除");
      };

      const changeVideoCategory = async (video, value) => {
        if (!video || !value || value === video.category) return;
        try {
          await postVideoAction({ action: "update", id: video.id, category: value });
          if (category !== "全部" && category !== value) setCategory(value);
          await load(true);
          setNotice(`已移到「${value}」`);
        } catch (error) {
          setNotice(`改分类失败：${error && error.message ? error.message : error}`);
        }
      };

      const createCategory = async () => {
        const name = categoryDraft.trim();
        if (!name || categoryBusy) return;
        setCategoryBusy(true);
        try {
          const json = await postVideoAction({ action: "category-add", name });
          setCategoryDraft("");
          await load(true);
          setNotice(json.message || "分类已新建");
        } catch (error) {
          setNotice(`新建失败：${error && error.message ? error.message : error}`);
        } finally {
          setCategoryBusy(false);
        }
      };

      const renameCategory = async () => {
        if (!categoryEdit || categoryBusy) return;
        const from = categoryEdit.from;
        const to = categoryEdit.to.trim();
        if (!to || to === from) {
          setCategoryEdit(null);
          return;
        }
        setCategoryBusy(true);
        try {
          const json = await postVideoAction({ action: "category-rename", from, to });
          if (category === from) setCategory(to);
          setCategoryEdit(null);
          await load(true);
          setNotice(json.message || "分类已改名");
        } catch (error) {
          setNotice(`改名失败：${error && error.message ? error.message : error}`);
        } finally {
          setCategoryBusy(false);
        }
      };

      const deleteCategory = async (name) => {
        if (!name || categoryBusy) return;
        const ok = window.confirm(`删除分类「${name}」？\n这个分类下的视频不会删除，会移到「未分类」。`);
        if (!ok) return;
        setCategoryBusy(true);
        try {
          const json = await postVideoAction({ action: "category-delete", name });
          if (category === name) setCategory("全部");
          await load(true);
          setNotice(json.message || "分类已删除");
        } catch (error) {
          setNotice(`删除失败：${error && error.message ? error.message : error}`);
        } finally {
          setCategoryBusy(false);
        }
      };

      const uploadSubtitle = async (event) => {
        const file = event.target.files && event.target.files[0];
        if (event.target) event.target.value = "";
        if (!file || !selected) return;
        if (file.size > 5 * 1024 * 1024) {
          setNotice("字幕文件不能超过 5 MB");
          return;
        }
        setSubtitleBusy(true);
        setSubtitleError("");
        try {
          const url = new URL(VIDEO_SUBTITLE_URL, document.baseURI);
          url.searchParams.set("id", selected.id);
          url.searchParams.set("name", file.name);
          const res = await fetch(url.href, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": file.type || "text/plain" },
            body: file,
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || `HTTP ${res.status}`);
          await load(true);
          setSubtitleMenu(false);
          setNotice(json.message || "字幕已挂上");
        } catch (error) {
          const message = error && error.message ? error.message : String(error);
          setSubtitleError(message);
          setNotice(`字幕上传失败：${message}`);
        } finally {
          setSubtitleBusy(false);
        }
      };

      const clearSubtitle = async () => {
        if (!selected || subtitleBusy) return;
        setSubtitleBusy(true);
        try {
          await postVideoAction({ action: "subtitle-clear", id: selected.id });
          await load(true);
          setSubtitleMenu(false);
          setNotice("字幕已移除");
        } catch (error) {
          setNotice(`移除字幕失败：${error && error.message ? error.message : error}`);
        } finally {
          setSubtitleBusy(false);
        }
      };

      const playNext = () => {
        if (!selected) return false;
        const list = filtered.length ? filtered : videos;
        const index = list.findIndex((video) => video.id === selected.id);
        const next = index >= 0 ? list[index + 1] : null;
        if (!next) {
          setNotice("已经是当前列表的最后一个视频");
          return false;
        }
        setNotice(`即将连播：${next.title || "下一个视频"}`);
        autoNextTimer.current = window.setTimeout(() => {
          autoNextTimer.current = 0;
          if (!closingRef.current) openVideo(next, true);
        }, 1200);
        return true;
      };


      const onTimeUpdate = (event) => {
        if (!selected || closingRef.current) return;
        const now = Date.now();
        const player = event.currentTarget;
        setCurrentTime(player.currentTime);
        if (Number.isFinite(player.duration) && player.duration > 0) setDuration(player.duration);
        if (now - lastHistoryAt.current < 12000) return;
        lastHistoryAt.current = now;
        saveHistory(selected, player.currentTime, player.duration, false);
      };

      const onLoadedMetadata = (event) => {
        if (!selected || closingRef.current) return;
        const player = event.currentTarget;
        const total = Number(player.duration) || 0;
        if (total > 0) setDuration(total);
        player.playbackRate = rate;
        player.loop = loop;
        player.muted = muted;
        const external = externalResume.current;
        if (external && external.id === selected.id) {
          externalResume.current = null;
          resumeDone.current = true;
          const target = Math.max(0, Math.min(total > 0 ? total : external.time, Number(external.time) || 0));
          try {
            resumeTarget.current = 0;
            player.currentTime = target;
            setCurrentTime(target);
          } catch { /* 浏览器不允许跳转时从头播 */ }
          if (Number.isFinite(Number(external.rate)) && Number(external.rate) > 0) {
            player.playbackRate = Number(external.rate);
            setRate(Number(external.rate));
          }
          if (external.play) {
            void player.play()
              .then(() => window.dispatchEvent(new CustomEvent(VIDEO_BG_STOP)))
              .catch(() => { /* 自动播放被拦截时保留悬浮条 */ });
          }
          return;
        }
        if (resumeDone.current) {
          if (autoNextPlay.current) {
            autoNextPlay.current = false;
            void player.play().catch(() => {});
          }
          return;
        }
        resumeDone.current = true;
        const resume = Number(selected.history && selected.history.position) || 0;
        const percent = total > 0 ? resume / total * 100 : 0;
        if (resume > 1 && percent < 95 && (!Number.isFinite(total) || resume < total - 1)) {
          try {
            resumeTarget.current = resume;
            player.currentTime = resume;
            setCurrentTime(resume);
          } catch { /* 浏览器不允许跳转时从头播 */ }
        }
        if (autoNextPlay.current) {
          autoNextPlay.current = false;
          void player.play().catch(() => {});
        }
      };

      const onSeeked = (event) => {
        const player = event.currentTarget;
        setCurrentTime(player.currentTime);
        if (Number.isFinite(player.duration) && player.duration > 0) setDuration(player.duration);
        const target = Number(resumeTarget.current) || 0;
        if (!target || closingRef.current) return;
        if (Math.abs(player.currentTime - target) <= 1.5) {
          resumeTarget.current = 0;
          setNotice(`已续播 ${videoClock(target)}`);
        }
      };

      const onProgress = (event) => {
        const player = event.currentTarget;
        try {
          const ranges = player.buffered;
          setBuffered(ranges && ranges.length ? ranges.end(ranges.length - 1) : 0);
        } catch {
          setBuffered(0);
        }
      };

      const saveNotes = async () => {
        if (!selected) return;
        setSaveBusy(true);
        setNotice(null);
        try {
          const res = await fetch(new URL(VIDEOS_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "update", id: selected.id, notes: noteDraft }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || `HTTP ${res.status}`);
          await load(true);
          setEditingNotes(false);
          setNotice("重点笔记已保存，视频下方会显示这一版");
        } catch (error) {
          setNotice(`保存失败：${error && error.message ? error.message : error}`);
        } finally {
          setSaveBusy(false);
        }
      };

      const copySelectedNotes = async () => {
        if (!selected) return;
        const text = String(selected.notes || "").trim();
        if (!text) {
          setNotice("还没有重点笔记可复制");
          return;
        }
        const payload = [
          `《${selected.title || "未命名网课"}》重点笔记`,
          `分类：${selected.category || "未分类"} · ${videoSourceLabel(selected)}`,
          "",
          text,
        ].join("\n");
        const ok = await copyTextToClipboard(payload);
        setNotice(ok ? "已复制本课重点笔记" : "复制失败，请检查剪贴板权限");
      };

      const resetVideoProgress = () => {
        if (!selected) return;
        if (typeof window.confirm === "function" && !window.confirm("清除这个视频的观看进度并从头开始？只重置观看进度，不影响重点笔记和节点。")) return;
        const player = videoRef.current;
        if (player) {
          try { player.pause(); } catch { /* 播放器未就绪 */ }
          try { player.currentTime = 0; } catch { /* 尚未加载完 */ }
        }
        setPlaying(false);
        setCurrentTime(0);
        resumeTarget.current = 0;
        resumeDone.current = true;
        startSent.current = false;
        saveHistory(selected, 0, 0, false);
        setNotice("已清除观看进度，回到开头");
      };

      const askVideoAI = () => {
        const question = askText.trim();
        if (!selected || !question || asking) return;
        const player = document.querySelector(".cwb-video-stage video");
        const position = player && Number.isFinite(player.currentTime) ? player.currentTime : 0;
        const duration = player && Number.isFinite(player.duration) ? player.duration : 0;
        const noteText = String(selected.notes || "").trim() || "（还没有重点笔记）";
        const prompt = [
          `我在看网课《${selected.title || "未命名网课"}》（分类：${selected.category || "未分类"}，${videoSourceLabel(selected)}）。`,
          `当前播放到 ${videoClock(position)}${duration ? ` / ${videoClock(duration)}` : ""}。`,
          "",
          "视频下方的重点笔记：",
          noteText,
          "",
          `我的问题：${question}`,
          "",
          "请结合视频标题、分类、当前时间和重点笔记回答；先给结论，再解释。信息不足时直接说明需要我看哪一段，不要编造视频内容。",
        ].join("\n");
        setAsking(true);
        let result = false;
        try {
          result = props && typeof props.onAskAI === "function" ? props.onAskAI({ prompt, video: selected, position }) : false;
        } catch (error) {
          console.warn("[dsh-control-workbench] 发送网课提问失败：", error);
        }
        setAsking(false);
        if (result === true) {
          setNotice("已发送给 AI，回答在当前对话里；播放器会暂停并保存进度");
          window.setTimeout(() => { if (!closingRef.current) closeVideo(); }, 600);
          return;
        }
        if (result === "draft") {
          setNotice("问题已填入当前对话输入框，按 Enter 发送");
          return;
        }
        setNotice("没能发送，请关闭播放器后直接在对话里提问");
      };

      const deleteVideo = async (video) => {
        if (!video) return;
        const ok = window.confirm(`从网课库移除「${video.title}」？\n视频文件不会删除，仍留在 06-笔记\\网课 目录。`);
        if (!ok) return;
        try {
          const res = await fetch(new URL(VIDEOS_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "delete", id: video.id }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || `HTTP ${res.status}`);
          if (selectedId === video.id) setSelectedId("");
          await load(true);
          setNotice("已从网课库移除，原视频文件保留");
        } catch (error) {
          setNotice(`移除失败：${error && error.message ? error.message : error}`);
        }
      };

      const submitImport = async () => {
        setImportBusy(true);
        setImportError(null);
        try {
          let result
          if (importTab === "upload") {
            const file = importForm.file;
            if (!file) throw new Error("先选择一个视频文件");
            if (file.size > 300 * 1024 * 1024) throw new Error("单个视频不能超过 300 MB；更大的文件放进 06-笔记\\网课 后点「扫描目录」");
            const url = new URL(VIDEO_IMPORT_URL, document.baseURI);
            url.searchParams.set("name", file.name);
            url.searchParams.set("title", importForm.title || file.name.replace(/\.[^.]+$/, ""));
            url.searchParams.set("category", importForm.category || "未分类");
            const res = await fetch(url.href, {
              method: "POST",
              credentials: "include",
              headers: { "content-type": file.type || "application/octet-stream" },
              body: file,
            });
            result = await res.json().catch(() => null);
            if (!res.ok || !result || result.ok === false) throw new Error((result && result.error) || `HTTP ${res.status}`);
          } else if (importTab === "link") {
            if (!importForm.url.trim()) throw new Error("先填入视频链接");
            const res = await fetch(new URL(VIDEOS_URL, document.baseURI).href, {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                action: "add-url",
                url: importForm.url.trim(),
                title: importForm.title.trim(),
                category: importForm.category || "未分类",
              }),
            });
            result = await res.json().catch(() => null);
            if (!res.ok || !result || result.ok === false) throw new Error((result && result.error) || `HTTP ${res.status}`);
          } else {
            const res = await fetch(new URL(VIDEOS_URL, document.baseURI).href, {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action: "scan" }),
            });
            result = await res.json().catch(() => null);
            if (!res.ok || !result || result.ok === false) throw new Error((result && result.error) || `HTTP ${res.status}`);
          }
          await load(true);
          setImportOpen(false);
          setImportForm({ title: "", category: importForm.category || "未分类", url: "", file: null });
          setNotice(result.message || "已加入网课库");
        } catch (error) {
          setImportError(error && error.message ? error.message : String(error));
        } finally {
          setImportBusy(false);
        }
      };

      const statNode = (value, label) => h("div", null,
        h("b", null, value),
        h("span", null, label),
      );

      const videoItem = (video) => {
        const percent = videoPercent(video);
        const duration = Number((video.history && video.history.duration) || video.duration) || 0;
        const starred = favoriteSet.has(video.id);
        const noteRaw = String(video.notes || "").trim();
        const noteExcerpt = noteRaw
          ? noteRaw.replace(/^#{1,6}\s*/gm, "").replace(/^\s*[-*+>]\s+/gm, "").replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, "").replace(/\s+/g, " ").trim()
          : "";
        const markerCount = Array.isArray(video.markers) ? video.markers.length : 0;
        return h("div", {
          key: video.id,
          className: "cwb-video-item",
          role: "button",
          tabIndex: 0,
          title: isBilibiliVideoUrl(video.url) ? "点击在浏览器打开 B 站课程" : "",
          onClick: () => openVideo(video),
          onKeyDown: (event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openVideo(video);
            }
          },
        },
          h("div", { className: `cwb-video-thumb${video.source === "url" ? " is-url" : ""}` },
            h("span", null, duration ? videoClock(duration) : "视频"),
          ),
          h("div", { className: "cwb-video-main" },
            h("div", { className: "cwb-video-title" }, video.title || "未命名网课"),
            h("div", { className: "cwb-video-meta" },
              h("span", { className: "cwb-video-tag" }, video.category || "未分类"),
              h("span", null, videoSourceLabel(video)),
              video.history ? h("span", null, `上次 ${fmtTime(video.history.updated_at)}`) : h("span", null, "还没看过"),
              noteRaw ? h("span", { className: "cwb-video-badge is-note" }, "有笔记") : null,
              markerCount > 0 ? h("span", { className: "cwb-video-badge" }, `节点 ${markerCount}`) : null,
            ),
            noteExcerpt ? h("div", { className: "cwb-video-note-preview", title: noteExcerpt },
              h("b", null, "笔记"),
              noteExcerpt,
            ) : null,
            isBilibiliVideoUrl(video.url) ? h("a", {
              className: "cwb-video-ext-link",
              href: video.url,
              target: "_blank",
              rel: "noopener noreferrer",
              onClick: (event) => event.stopPropagation(),
              title: "在浏览器打开 B 站课程",
            }, "在 B 站打开 ↗") : null,
            percent > 0 ? h("div", { className: "cwb-video-progress" }, h("i", { style: { width: `${percent}%` } })) : null,
          ),
          h("div", { className: "cwb-video-side" },
            h("button", {
              type: "button",
              className: `cwb-video-star${starred ? " is-on" : ""}`,
              "aria-pressed": starred,
              "aria-label": starred ? "取消收藏" : "收藏",
              title: starred ? "取消收藏" : "收藏（稍后再看）",
              onClick: (event) => { event.stopPropagation(); toggleFavoriteVideo(video); },
            }, starred ? "★" : "☆"),
            h("b", null, percent > 0 ? `${Math.round(percent)}%` : "未看"),
            h("button", {
              type: "button",
              className: "cwb-video-mini",
              onClick: (event) => { event.stopPropagation(); void deleteVideo(video); },
            }, "移除"),
          ),
        );
      };

      const importModal = importOpen ? h("div", {
        className: "cwb-video-modal",
        role: "dialog",
        "aria-modal": "true",
        onClick: () => { if (!importBusy) setImportOpen(false); },
      },
        h("div", { className: "cwb-video-modal-card cwb-video-import-card", onClick: (event) => event.stopPropagation() },
          h("div", { className: "cwb-video-modal-head" },
            h("div", { className: "cwb-video-modal-title" },
              h("b", null, "导入网课"),
              h("span", null, "视频库在 06-笔记\\网课，大文件可直接放进目录后扫描"),
            ),
            h("button", { type: "button", className: "cwb-video-modal-close", onClick: () => setImportOpen(false), "aria-label": "关闭" }, "×"),
          ),
          h("div", { className: "cwb-video-import-body" },
            h("div", { className: "cwb-video-import-tabs" },
              [["upload", "上传视频"], ["link", "添加链接"], ["scan", "扫描目录"]].map(([id, label]) =>
                h("button", {
                  key: id,
                  type: "button",
                  className: importTab === id ? "is-on" : "",
                  onClick: () => { setImportTab(id); setImportError(null); },
                }, label),
              ),
            ),
            importTab === "upload" ? h("div", { className: "cwb-video-field" },
              h("label", null, "视频文件（MP4 / WebM / OGG / M4V / MOV，≤300 MB）"),
              h("input", {
                type: "file",
                accept: ".mp4,.webm,.ogg,.ogv,.m4v,.mov,video/*",
                onChange: (event) => {
                  const file = event.target.files && event.target.files[0];
                  setImportForm((prev) => ({ ...prev, file: file || null }));
                },
              }),
              importForm.file ? h("div", { className: "cwb-video-import-hint" }, `${importForm.file.name} · ${Math.round(importForm.file.size / 1024)} KB`) : null,
            ) : null,
            importTab === "link" ? h("div", { className: "cwb-video-field" },
              h("label", null, "视频直链（MP4 / WebM 等可直接播放的 URL）"),
              h("input", {
                type: "url",
                placeholder: "https://.../lesson-01.mp4",
                value: importForm.url,
                onChange: (event) => setImportForm((prev) => ({ ...prev, url: event.target.value })),
              }),
            ) : null,
            importTab === "scan" ? h("div", { className: "cwb-video-import-hint" },
              "扫描 06-笔记\\网课 及其子目录：子目录名会自动作为分类。把大视频放进去后点下面的按钮即可。",
            ) : null,
            importTab !== "scan" ? h("div", { className: "cwb-video-field" },
              h("label", null, "标题（可留空）"),
              h("input", {
                type: "text",
                placeholder: "例如：专业课 第 3 讲",
                value: importForm.title,
                onChange: (event) => setImportForm((prev) => ({ ...prev, title: event.target.value })),
              }),
            ) : null,
            importTab !== "scan" ? h("div", { className: "cwb-video-field" },
              h("label", null, "分类"),
              h("input", {
                type: "text",
                list: "cwb-video-categories",
                placeholder: "专业课 / 基础课 / 新分类",
                value: importForm.category,
                onChange: (event) => setImportForm((prev) => ({ ...prev, category: event.target.value })),
              }),
              h("datalist", { id: "cwb-video-categories" }, categories.map((name) => h("option", { key: name, value: name }))),
            ) : null,
            importError ? h("div", { className: "cwb-video-import-error" }, importError) : null,
          ),
          h("div", { className: "cwb-note-dialog-foot" },
            h("button", { type: "button", className: "cwb-btn", disabled: importBusy, onClick: () => setImportOpen(false) }, "取消"),
            h("button", { type: "button", className: "cwb-btn primary", disabled: importBusy, onClick: () => void submitImport() },
              importBusy ? "处理中…" : (importTab === "scan" ? "扫描目录" : "导入"),
            ),
          ),
        ),
      ) : null;

      const categoryModal = categoryOpen ? h("div", {
        className: "cwb-video-modal",
        role: "dialog",
        "aria-modal": "true",
        onClick: () => { if (!categoryBusy) setCategoryOpen(false); },
      },
        h("div", { className: "cwb-video-modal-card cwb-video-import-card cwb-video-category-card", onClick: (event) => event.stopPropagation() },
          h("div", { className: "cwb-video-modal-head" },
            h("div", { className: "cwb-video-modal-title" },
              h("b", null, "分类管理"),
              h("span", null, "新建、改名、删除；删除分类不会删视频，视频会移到「未分类」"),
            ),
            h("button", { type: "button", className: "cwb-video-modal-close", onClick: () => setCategoryOpen(false), "aria-label": "关闭" }, "×"),
          ),
          h("div", { className: "cwb-video-category-body" },
            h("div", { className: "cwb-video-category-add" },
              h("input", {
                value: categoryDraft,
                onChange: (event) => setCategoryDraft(event.target.value),
                onKeyDown: (event) => { if (event.key === "Enter") { event.preventDefault(); void createCategory(); } },
                placeholder: "新分类名，例如：专业课",
                "aria-label": "新分类名",
              }),
              h("button", { type: "button", className: "cwb-btn primary", disabled: categoryBusy || !categoryDraft.trim(), onClick: () => void createCategory() }, categoryBusy ? "处理中…" : "新建"),
            ),
            h("div", { className: "cwb-video-category-list" },
              categories.map((name) => {
                const count = counts.get(name) || 0;
                const editing = categoryEdit && categoryEdit.from === name;
                const fixed = name === "未分类";
                return h("div", { key: name, className: "cwb-video-category-row" },
                  h("div", { className: "cwb-video-category-name" },
                    editing
                      ? h("input", {
                        autoFocus: true,
                        value: categoryEdit.to,
                        onChange: (event) => setCategoryEdit((prev) => prev ? { ...prev, to: event.target.value } : prev),
                        onKeyDown: (event) => {
                          if (event.key === "Enter") { event.preventDefault(); void renameCategory(); }
                          if (event.key === "Escape") setCategoryEdit(null);
                        },
                        "aria-label": "分类新名称",
                      })
                      : h("b", null, name),
                    h("span", null, `${fixed ? "系统兜底 · " : ""}${count} 个视频`),
                  ),
                  h("div", { className: "cwb-video-category-actions" },
                    editing
                      ? h(react.Fragment, null,
                        h("button", { type: "button", className: "cwb-video-mini", disabled: categoryBusy, onClick: () => void renameCategory() }, "保存"),
                        h("button", { type: "button", className: "cwb-video-mini", disabled: categoryBusy, onClick: () => setCategoryEdit(null) }, "取消"),
                      )
                      : h(react.Fragment, null,
                        h("button", { type: "button", className: "cwb-video-mini", disabled: fixed || categoryBusy, onClick: () => setCategoryEdit({ from: name, to: name }) }, "改名"),
                        h("button", { type: "button", className: "cwb-video-mini is-danger", disabled: fixed || categoryBusy, onClick: () => void deleteCategory(name) }, "删除"),
                      ),
                  ),
                );
              }),
            ),
            h("div", { className: "cwb-video-category-tip" }, "分类会保存到网课库；播放器标题下方也可以直接改当前视频的分类。"),
          ),
          h("div", { className: "cwb-note-dialog-foot" },
            h("button", { type: "button", className: "cwb-btn", onClick: () => setCategoryOpen(false) }, "关闭"),
          ),
        ),
      ) : null;

      const progressPercent = duration > 0 ? Math.max(0, Math.min(100, currentTime / duration * 100)) : 0;
      const bufferedPercent = duration > 0 ? Math.max(0, Math.min(100, buffered / duration * 100)) : 0;
      const playerList = filtered.length ? filtered : videos;
      const selectedIndex = selected ? playerList.findIndex((video) => video.id === selected.id) : -1;
      const prevVideo = selectedIndex > 0 ? playerList[selectedIndex - 1] : null;
      const nextVideo = selectedIndex >= 0 ? playerList[selectedIndex + 1] : null;
      const playlistNeedle = playlistQuery.trim().toLowerCase();
      const queueRows = playerList.map((video, index) => ({ video, index })).filter(({ video }) => {
        if (playlistFavOnly && !favoriteSet.has(video.id)) return false;
        if (!playlistNeedle) return true;
        return `${video.title || ""} ${video.category || ""} ${video.notes || ""}`.toLowerCase().includes(playlistNeedle);
      });
      const videoStatusLabels = { all: "全部", learning: "在看", fresh: "未开始", done: "已看完", noted: "有笔记", starred: "收藏" };
      const activeFilterParts = [];
      if (query.trim()) activeFilterParts.push(`搜索「${query.trim()}」`);
      if (category !== "全部") activeFilterParts.push(`分类「${category}」`);
      if (statusFilter !== "all") activeFilterParts.push(`状态「${videoStatusLabels[statusFilter] || statusFilter}」`);
      const activeFilterSummary = activeFilterParts.join(" · ");

      const playerModal = selected ? h("div", {
        className: `cwb-video-modal${minimized ? " is-minimized" : ""}`,
        role: "dialog",
        "aria-modal": "true",
        onClick: () => closeVideo(),
      },
        h("div", { className: "cwb-video-modal-card", onClick: (event) => event.stopPropagation() },
          h("div", { className: "cwb-video-modal-head" },
            h("div", { className: "cwb-video-modal-title" },
              h("b", null, selected.title || "未命名网课"),
              h("span", null, `${selected.category || "未分类"} · ${videoSourceLabel(selected)}${selected.history ? ` · 上次 ${fmtTime(selected.history.updated_at)}` : ""}`),
              h("label", { className: "cwb-video-head-cat" },
                h("span", null, "分类"),
                h("select", {
                  value: selected.category || "未分类",
                  onChange: (event) => void changeVideoCategory(selected, event.target.value),
                  "aria-label": "修改视频分类",
                }, categories.map((name) => h("option", { key: name, value: name }, name))),
              ),
            ),
            h("div", { className: "cwb-video-modal-nav" },
              h("button", {
                type: "button",
                className: `cwb-video-mini cwb-video-listbtn${playlistOpen ? " is-on" : ""}`,
                "aria-expanded": playlistOpen,
                title: playlistOpen ? "收起播放列表" : `打开当前播放列表（${playerList.length} 节）`,
                onClick: () => setPlaylistOpen((value) => !value),
              }, "☰ 选集"),
              h("button", {
                type: "button",
                className: `cwb-video-mini cwb-video-favbtn${favoriteSet.has(selected.id) ? " is-on" : ""}`,
                "aria-pressed": favoriteSet.has(selected.id),
                title: favoriteSet.has(selected.id) ? "取消收藏" : "收藏（稍后再看）",
                onClick: () => toggleFavoriteVideo(selected),
              }, favoriteSet.has(selected.id) ? "★ 已收藏" : "☆ 收藏"),
              h("button", {
                type: "button", className: "cwb-video-mini cwb-video-navbtn", disabled: !prevVideo,
                title: prevVideo ? `上一节：${prevVideo.title || "未命名"}` : "已经是当前列表的第一节",
                onClick: () => { if (prevVideo) openVideo(prevVideo, true); },
              }, "‹ 上一节"),
              h("button", {
                type: "button", className: "cwb-video-mini cwb-video-navbtn", disabled: !nextVideo,
                title: nextVideo ? `下一节：${nextVideo.title || "未命名"}` : "已经是当前列表的最后一节",
                onClick: () => { if (nextVideo) openVideo(nextVideo, true); },
              }, "下一节 ›"),
            ),
            h("button", { type: "button", className: "cwb-video-modal-close", onClick: () => closeVideo(), "aria-label": "关闭" }, "×"),
          ),
          playlistOpen ? h("div", { className: "cwb-vplayer-queue" },
            h("div", { className: "cwb-vplayer-queue-head" },
              h("b", null, "当前播放列表"),
              h("span", null, `${queueRows.length} / ${playerList.length} 节 · ${filtered.length ? "按当前筛选" : "全部视频"}`),
              h("button", { type: "button", className: "cwb-video-mini", onClick: () => setPlaylistOpen(false) }, "收起"),
            ),
            h("div", { className: "cwb-vplayer-queue-tools" },
              h("label", { className: "cwb-vplayer-queue-search" },
                h("span", null, "⌕"),
                h("input", {
                  value: playlistQuery,
                  onChange: (event) => setPlaylistQuery(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key !== "Escape") return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (playlistQuery) setPlaylistQuery("");
                    else if (event.currentTarget && typeof event.currentTarget.blur === "function") event.currentTarget.blur();
                  },
                  placeholder: "在选集里搜标题 / 分类 / 笔记",
                  "aria-label": "搜索播放列表课时",
                }),
                playlistQuery ? h("button", {
                  type: "button", className: "cwb-vplayer-queue-clear", "aria-label": "清空选集搜索",
                  onClick: () => setPlaylistQuery(""),
                }, "×") : null,
              ),
              h("button", {
                type: "button",
                className: `cwb-vplayer-queue-favchip${playlistFavOnly ? " is-on" : ""}`,
                "aria-pressed": playlistFavOnly ? "true" : "false",
                title: "只显示收藏的课时",
                onClick: () => setPlaylistFavOnly((value) => !value),
              }, `★ 只看收藏${playlistFavOnly ? ` ${queueRows.length}` : ""}`),
            ),
            queueRows.length ? h("div", { className: "cwb-vplayer-queue-list", role: "group", "aria-label": "当前播放列表" },
              queueRows.map(({ video, index: idx }) => {
                const pct = videoPercent(video);
                const active = video.id === selected.id;
                return h("button", {
                  key: video.id,
                  type: "button",
                  className: `cwb-vplayer-queue-item${active ? " is-on" : ""}`,
                  "aria-current": active ? "true" : undefined,
                  title: video.title || "未命名网课",
                  onClick: () => { if (active) setPlaylistOpen(false); else openVideo(video, true); },
                },
                  h("span", { className: "cwb-vplayer-queue-idx" }, String(idx + 1).padStart(2, "0")),
                  h("span", { className: "cwb-vplayer-queue-main" },
                    h("b", null, video.title || "未命名网课"),
                    h("em", null, `${video.category || "未分类"} · ${pct > 0 ? `${Math.round(pct)}%` : "未看"}${favoriteSet.has(video.id) ? " · ★ 收藏" : ""}`),
                  ),
                  active ? h("i", { className: "cwb-vplayer-queue-now" }, "播放中") : null,
                );
              }),
            ) : h("div", { className: "cwb-vplayer-queue-empty" },
              playlistFavOnly && !playlistNeedle ? "当前列表里还没有收藏课时；先点课时卡片右侧的 ☆。" : "没有匹配的课时，换个关键词或清空选集筛选。",
            ),
          ) : null,
          h("div", { className: "cwb-video-stage", ref: stageRef },
            playLoading
              ? h("div", { className: "cwb-video-loading" }, "正在载入视频…")
              : (playError
                ? h("div", { className: "cwb-video-loading is-error" }, playError)
                : (playSrc
                  ? h("div", { className: "cwb-vplayer" },
                    h("video", {
                      key: selected.id,
                      ref: videoRef,
                      src: playSrc,
                      controls: false,
                      playsInline: true,
                      preload: "auto",
                      onClick: togglePlay,
                      onDoubleClick: toggleFullscreen,
                      onLoadedMetadata,
                      onSeeked,
                      onTimeUpdate,
                      onProgress,
                      onVolumeChange: (event) => setMuted(Boolean(event.currentTarget.muted)),
                      onPlay: (event) => {
                        setPlaying(true);
                        if (selected && !closingRef.current && !startSent.current) {
                          startSent.current = true;
                          saveHistory(selected, event.currentTarget.currentTime, event.currentTarget.duration, true);
                        }
                      },
                      onPause: (event) => {
                        setPlaying(false);
                        if (selected && !closingRef.current) saveHistory(selected, event.currentTarget.currentTime, event.currentTarget.duration, false);
                      },
                      onEnded: (event) => {
                        setPlaying(false);
                        if (selected && !closingRef.current) saveHistory(selected, event.currentTarget.duration, event.currentTarget.duration, false);
                        if (loop) return;
                        if (autoplayNext) playNext();
                      },
                    },
                      subtitleUrl ? h("track", {
                        key: subtitleUrl,
                        kind: "subtitles",
                        src: subtitleUrl,
                        srcLang: "zh",
                        label: subtitleLabel || "中文字幕",
                        default: true,
                        onLoad: () => {
                          const player = videoRef.current;
                          if (!player || !player.textTracks) return;
                          for (const track of Array.from(player.textTracks)) {
                            track.mode = subtitleOn ? "showing" : "hidden";
                          }
                        },
                      }) : null,
                    ),
                    !playing ? h("button", {
                      type: "button",
                      className: "cwb-vplayer-bigplay",
                      onClick: (event) => { event.stopPropagation(); togglePlay(); },
                      "aria-label": "播放",
                    }, "▶") : null,
                    h("div", {
                      className: "cwb-vplayer-bar",
                      role: "slider",
                      tabIndex: 0,
                      "aria-label": "播放进度",
                      "aria-valuemin": 0,
                      "aria-valuemax": Math.round(duration || 0),
                      "aria-valuenow": Math.round(currentTime || 0),
                      onPointerDown: (event) => {
                        event.preventDefault();
                        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* 老浏览器不支持 */ }
                        seekFromClientX(event.clientX, event.currentTarget);
                      },
                      onPointerMove: (event) => {
                        if (event.buttons === 1) seekFromClientX(event.clientX, event.currentTarget);
                      },
                      onKeyDown: (event) => {
                        if (event.key === "ArrowLeft") { event.preventDefault(); seekTo(currentTime - 5); }
                        if (event.key === "ArrowRight") { event.preventDefault(); seekTo(currentTime + 5); }
                        if (event.key === "Home") { event.preventDefault(); seekTo(0); }
                        if (event.key === "End") { event.preventDefault(); seekTo(duration); }
                      },
                    },
                      h("div", { className: "cwb-vplayer-buffer", style: { width: `${bufferedPercent}%` } }),
                      h("div", { className: "cwb-vplayer-fill", style: { width: `${progressPercent}%` } }),
                      duration > 0 ? markers.map((marker) => h("button", {
                        key: marker.id,
                        type: "button",
                        className: "cwb-vplayer-mark",
                        style: { left: `${Math.max(0, Math.min(100, Number(marker.time) / duration * 100))}%` },
                        title: `${videoClock(marker.time)} · ${marker.label || "节点"}`,
                        "aria-label": `跳到 ${videoClock(marker.time)} ${marker.label || "节点"}`,
                        onPointerDown: (event) => event.stopPropagation(),
                        onClick: (event) => { event.stopPropagation(); seekTo(marker.time); },
                      })) : null,
                      h("i", { className: "cwb-vplayer-knob", style: { left: `${progressPercent}%` } }),
                    ),
                    h("div", { className: "cwb-vplayer-row" },
                      h("button", { type: "button", className: "cwb-vplayer-btn", onClick: togglePlay, title: playing ? "暂停" : "播放" }, playing ? "❚❚" : "▶"),
                      h("span", { className: "cwb-vplayer-time" }, `${videoClock(currentTime)} / ${videoClock(duration)}`),
                      h("span", { className: "cwb-vplayer-spacer" }),
                      h("button", { type: "button", className: `cwb-vplayer-btn${muted ? " is-on" : ""}`, onClick: toggleMute, title: muted ? "取消静音" : "静音" }, muted ? "🔇" : "🔊"),
                      h("select", {
                        className: "cwb-vplayer-rate",
                        value: rate,
                        onChange: (event) => changeRate(event.target.value),
                        title: "播放速度",
                        "aria-label": "播放速度",
                      }, VIDEO_RATES.map((value) => h("option", { key: value, value }, `${value}x`))),
                      h("button", {
                        type: "button",
                        className: `cwb-vplayer-btn${subtitleUrl ? " has-sub" : ""}${subtitleOn ? " is-on" : ""}`,
                        onClick: () => setSubtitleMenu((value) => !value),
                        title: "字幕",
                      }, "CC"),
                      h("button", { type: "button", className: "cwb-vplayer-btn", onClick: toggleFullscreen, title: "全屏" }, "⛶"),
                    ),
                    h("div", { className: "cwb-vplayer-settings" },
                      h("button", { type: "button", className: "cwb-vplayer-toggle", onClick: resetVideoProgress, title: "清除本视频观看进度并回到开头（不影响笔记和节点）" }, "↺ 重看"),
                      h("button", { type: "button", className: `cwb-vplayer-toggle${loop ? " is-on" : ""}`, onClick: toggleLoop, title: "循环播放" }, "↻ 循环"),
                      h("button", { type: "button", className: `cwb-vplayer-toggle${autoplayNext ? " is-on" : ""}`, onClick: toggleAutoplayNext, title: "自动连播" }, "⏭ 连播"),
                      h("button", { type: "button", className: `cwb-vplayer-toggle cwb-vplayer-bg${background ? " is-on" : ""}`, onClick: minimizePlayer, title: "后台播放：收起为悬浮音频条，切换标签也会继续" }, "🎧 后台播放"),
                      h("span", { className: "cwb-vplayer-settings-tip" }, `${rate}x · ${loop ? "循环" : autoplayNext ? "连播" : "单集"} · 空格 播放/暂停 · ← → ±5s · [ ] 倍速 · F 全屏 · M 静音`),
                    ),
                    h("div", { className: "cwb-vplayer-markrow" },
                      h("span", { className: "cwb-vplayer-marklabel" }, "节点"),
                      markers.length
                        ? markers.map((marker) => h("span", { key: marker.id, className: "cwb-vplayer-markchip" },
                          h("button", { type: "button", className: "cwb-vplayer-markjump", onClick: () => seekTo(marker.time), title: marker.label || "回到这个节点" },
                            `${videoClock(marker.time)} ${marker.label || "节点"}`,
                          ),
                          h("button", { type: "button", className: "cwb-vplayer-markdel", onClick: () => void removeMarker(marker.id), disabled: markerBusy, title: "删除节点" }, "×"),
                        ))
                        : h("span", { className: "cwb-vplayer-markempty" }, "在进度条上标记重点，下次点节点直接跳"),
                      markerEditing
                        ? h("div", { className: "cwb-vplayer-markedit" },
                          h("input", {
                            autoFocus: true,
                            value: markerDraft,
                            onChange: (event) => setMarkerDraft(event.target.value),
                            onKeyDown: (event) => {
                              if (event.key === "Enter") { event.preventDefault(); void addMarker(); }
                              if (event.key === "Escape") { setMarkerEditing(false); setMarkerDraft(""); }
                            },
                            placeholder: "节点名称，例如：定义 3.2",
                            "aria-label": "节点名称",
                          }),
                          h("button", { type: "button", className: "cwb-vplayer-markedit-save", onClick: () => void addMarker(), disabled: markerBusy }, markerBusy ? "…" : "保存"),
                          h("button", { type: "button", className: "cwb-vplayer-markedit-cancel", onClick: () => { setMarkerEditing(false); setMarkerDraft(""); } }, "取消"),
                        )
                        : h("button", { type: "button", className: "cwb-vplayer-addmark", onClick: startMarker, disabled: !duration, title: "在当前时间加一个节点" }, "＋ 标记此刻"),
                    ),
                    subtitleMenu ? h("div", { className: "cwb-vplayer-pop" },
                      h("b", null, subtitleUrl ? `字幕：${subtitleLabel}` : "还没有字幕"),
                      subtitleBusy ? h("span", { className: "cwb-vplayer-pop-tip" }, "字幕处理中…") : null,
                      subtitleError ? h("span", { className: "cwb-vplayer-pop-error" }, subtitleError) : null,
                      subtitleUrl ? h("label", { className: "cwb-vplayer-check" },
                        h("input", { type: "checkbox", checked: subtitleOn, onChange: (event) => setSubtitleOn(event.target.checked) }),
                        "显示字幕",
                      ) : null,
                      h("button", { type: "button", className: "cwb-vplayer-pop-btn", disabled: subtitleBusy, onClick: () => subtitleInputRef.current && subtitleInputRef.current.click() }, "上传 .srt / .vtt"),
                      subtitleUrl ? h("button", { type: "button", className: "cwb-vplayer-pop-btn is-danger", disabled: subtitleBusy, onClick: () => void clearSubtitle() }, "移除字幕") : null,
                      h("span", { className: "cwb-vplayer-pop-tip" }, "扫描目录时，和视频同名的 .srt / .vtt 会自动挂上。"),
                    ) : null,
                  )
                  : h("div", { className: "cwb-video-loading" }, "准备播放…"))),
          ),
          notice ? h("div", { className: "cwb-video-toast" }, notice) : null,
          h("div", { className: "cwb-video-ask" },
            h("div", { className: "cwb-video-ask-head" },
              h("div", null,
                h("b", null, "边看边问 AI"),
                h("span", null, "自动带上当前播放时间、分类和重点笔记"),
              ),
              h("span", { className: "cwb-video-ask-tip" }, "Ctrl + Enter 发送"),
            ),
            h("div", { className: "cwb-video-ask-hints" },
              ["这段在讲什么？", "解释当前这一步", "举个例子"].map((text) => h("button", {
                key: text,
                type: "button",
                className: "cwb-video-ask-chip",
                onClick: () => setAskText(text),
              }, text)),
            ),
            h("div", { className: "cwb-video-ask-row" },
              h("textarea", {
                className: "cwb-video-ask-input",
                value: askText,
                placeholder: "有没听懂的地方，直接问；例如：为什么这里要令导数为 0？",
                onChange: (event) => setAskText(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault();
                    askVideoAI();
                  }
                },
              }),
              h("button", {
                type: "button",
                className: "cwb-btn primary cwb-video-ask-send",
                disabled: asking || !askText.trim(),
                onClick: () => askVideoAI(),
              }, asking ? "发送中…" : "问 AI"),
            ),
            h("div", { className: "cwb-video-ask-foot" }, "会替换当前对话输入框的草稿；发送后播放器暂停并保存进度，回答在对话里。"),
          ),
          h("div", { className: "cwb-video-notes" },
            h("div", { className: "cwb-video-notes-head" },
              h("b", null, "重点笔记"),
              h("span", null, editingNotes ? "保存后显示在视频下方" : "从视频里提炼，不要抄整段"),
              h("button", {
                type: "button",
                className: "cwb-video-tool",
                onClick: () => {
                  if (editingNotes) { setEditingNotes(false); return; }
                  setNoteDraft(selected.notes || VIDEO_NOTE_TEMPLATE);
                  setEditingNotes(true);
                },
              }, editingNotes ? "取消" : "编辑笔记"),
              !editingNotes && String(selected.notes || "").trim()
                ? h("button", { type: "button", className: "cwb-video-tool cwb-video-copynote", onClick: () => { void copySelectedNotes(); }, title: "复制标题、分类和重点笔记（Markdown 原文）" }, "复制笔记")
                : null,
            ),
            editingNotes
              ? h("div", null,
                h("textarea", {
                  className: "cwb-video-note-input",
                  value: noteDraft,
                  onChange: (event) => setNoteDraft(event.target.value),
                  placeholder: "写本节重点、公式、没听懂的地方…",
                }),
                h("div", { className: "cwb-video-note-actions" },
                  h("button", {
                    type: "button", className: "cwb-video-tool",
                    title: "在笔记末尾插入当前播放时间；保存后点时间戳可直接跳转",
                    onClick: () => setNoteDraft((prev) => {
                      const stamp = `[${videoClock(currentTime)}]`;
                      const trimmed = String(prev || "").replace(/\s+$/, "");
                      return `${trimmed}${trimmed ? "\n" : ""}- ${stamp} `;
                    }),
                  }, `＋ 时间戳 ${videoClock(currentTime)}`),
                  h("button", { type: "button", className: "cwb-btn primary", disabled: saveBusy, onClick: () => void saveNotes() }, saveBusy ? "保存中…" : "保存笔记"),
                ),
              )
              : (String(selected.notes || "").trim()
                ? h(react.Fragment, null,
                    selectedNoteStamps.length ? h("div", { className: "cwb-video-stamps" },
                      h("span", null, "时间点"),
                      selectedNoteStamps.map((stamp) => h("button", {
                        key: stamp, type: "button", className: "cwb-video-stamp",
                        title: `跳到 ${stamp}`,
                        onClick: () => seekTo(videoStampSeconds(stamp)),
                      }, stamp)),
                    ) : null,
                    h("div", { className: "cwb-video-notes-body cwb-md", dangerouslySetInnerHTML: { __html: markdownToHtml(selected.notes) } }),
                  )
                : h("div", { className: "cwb-video-note-empty" }, "还没有重点笔记。点右上角「编辑笔记」，按「本节重点 / 关键公式 / 没听懂」三段写，保存后会固定显示在视频下方。")),
          ),
          h("input", {
            ref: subtitleInputRef,
            type: "file",
            accept: ".vtt,.srt,text/vtt,application/x-subrip",
            style: { display: "none" },
            onChange: (event) => void uploadSubtitle(event),
          }),
        ),
      ) : null;

      return h("div", { className: "cwb-board cwb-video-board", ...typeRootAttrs(typePrefs) },
        h("div", { className: "cwb-video-page" },
          h("section", { className: "cwb-card cwb-page-dark" },
            h("div", { className: "cwb-video-hero" },
              h("div", null,
                h("span", { className: "cwb-video-kicker" }, "VIDEO LIBRARY"),
                h("h3", null, "网课"),
                h("p", null, "按分类整理课程视频，接着上次的位置看；视频下方固定放本节重点笔记。"),
              ),
              h("div", { className: "cwb-video-stats" },
                statNode(videos.length, "视频"),
                statNode(watchedCount, "看过"),
                statNode(data.stats ? data.stats.notes || 0 : 0, "有笔记"),
                statNode(favoriteIds.length, "收藏"),
              ),
            ),
            lastWatched ? h("button", { type: "button", className: "cwb-video-resume", onClick: () => openVideo(lastWatched) },
              h("span", null, "继续上次"),
              h("b", null, lastWatched.title),
              h("em", null, `${Math.round(videoPercent(lastWatched))}% · ${videoClock(lastWatched.history && lastWatched.history.position)}`),
            ) : null,
            state.error ? h("div", { className: "cwb-warn" }, state.error) : null,
            notice ? h("div", { className: "cwb-video-toast" }, notice) : null,
            h("div", { className: "cwb-video-toolbar" },
              h("label", { className: "cwb-video-search" },
                h("span", null, "⌕"),
                h("input", {
                  ref: videoSearchRef,
                  value: query,
                  onChange: (event) => setQuery(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key !== "Escape") return;
                    event.preventDefault();
                    if (query) setQuery("");
                    else if (event.currentTarget && typeof event.currentTarget.blur === "function") event.currentTarget.blur();
                  },
                  placeholder: "搜标题 / 分类 / 笔记（按 / 聚焦）",
                  "aria-keyshortcuts": "/",
                  "aria-label": "搜索网课",
                }),
              ),
              h("select", {
                className: "cwb-video-select",
                value: sort,
                onChange: (event) => setSort(event.target.value),
                "aria-label": "排序",
              },
                h("option", { value: "added" }, "最近添加"),
                h("option", { value: "progress" }, "进度优先"),
                h("option", { value: "watched" }, "最近观看"),
                h("option", { value: "title" }, "按标题"),
              ),
              h(TypeMenu, { key: "typemenu" }),
              h("button", { type: "button", className: "cwb-video-tool", onClick: () => setCategoryOpen(true) }, "分类"),
              h("button", { type: "button", className: "cwb-video-tool", onClick: () => { setImportError(null); setImportOpen(true); } }, "＋ 导入"),
            ),
            h("div", { className: "cwb-video-statuschips", role: "group", "aria-label": "观看状态筛选" },
              [
                ["all", "全部"],
                ["learning", "在看"],
                ["fresh", "未开始"],
                ["done", "已看完"],
                ["noted", "有笔记"],
                ["starred", "收藏"],
              ].map(([id, label]) => h("button", {
                key: id,
                type: "button",
                className: `cwb-video-statuschip${statusFilter === id ? " is-on" : ""}`,
                "aria-pressed": statusFilter === id ? "true" : "false",
                onClick: () => setStatusFilter(id),
              }, label, h("em", null, statusCounts[id]))),
            ),
            h("div", { className: "cwb-video-cats" },
              h("button", {
                type: "button",
                className: `cwb-video-chip${category === "全部" ? " is-on" : ""}`,
                onClick: () => setCategory("全部"),
              }, "全部", h("em", null, videos.length)),
              categories.filter((name) => (counts.get(name) || 0) > 0 || category === name).map((name) => h("button", {
                key: name,
                type: "button",
                className: `cwb-video-chip${category === name ? " is-on" : ""}`,
                onClick: () => setCategory(name),
              }, name, h("em", null, counts.get(name) || 0))),
            ),
            filtered.length
              ? h("div", { className: "cwb-video-list" }, filtered.map(videoItem))
              : h("div", { className: "cwb-video-empty" },
                videos.length
                  ? h(react.Fragment, null,
                    activeFilterSummary ? h("span", { className: "cwb-video-empty-why" }, `当前筛选：${activeFilterSummary}`) : null,
                    h("span", { className: "cwb-video-empty-msg" }, statusFilter === "starred" ? "收藏夹里还没有视频。点任意视频右侧的 ☆ 就能收藏到这里。" : "这个筛选下没有视频。"),
                    h("div", { className: "cwb-video-empty-actions" },
                      h("button", {
                        type: "button",
                        className: "cwb-video-tool",
                        onClick: () => { setQuery(""); setCategory("全部"); setStatusFilter("all"); },
                      }, "清空筛选"),
                      statusFilter === "starred" ? h("button", {
                        type: "button",
                        className: "cwb-video-tool",
                        onClick: () => setStatusFilter("all"),
                      }, "看全部视频") : null,
                    ),
                  )
                  : "网课库还是空的。点右上角「＋ 导入」上传视频、添加链接，或把视频放进 06-笔记\\网课 后点「扫描目录」。",
              ),
          ),
        ),
        playerModal,
        categoryModal,
        importModal,
      );
    }

    function vibeReadProgress() {
      try {
        const value = JSON.parse(window.localStorage.getItem(VIBE_PROGRESS_KEY) || "{}");
        if (!value || typeof value !== "object" || Array.isArray(value)) return {};
        return value;
      } catch {
        return {};
      }
    }

    function vibeWriteProgress(value) {
      try { window.localStorage.setItem(VIBE_PROGRESS_KEY, JSON.stringify(value)); } catch { /* 无 localStorage 时只在本轮生效 */ }
    }

    function vibeMatches(text, words) {
      const source = String(text || "").toLowerCase();
      return (Array.isArray(words) ? words : []).some((word) => {
        const needle = String(word || "").toLowerCase().trim();
        return needle && source.includes(needle);
      });
    }

    function vibeTone(tone) {
      return ["blue", "purple", "green", "amber", "red"].includes(String(tone)) ? `tone-${tone}` : "";
    }

    function VibeVisual(props) {
      const visual = props.visual && typeof props.visual === "object" ? props.visual : {};
      const type = String(visual.type || "flow");
      const accent = "#C96442";
      const uid = String(props.uid || "vibe").replace(/[^a-zA-Z0-9_-]/g, "");
      const caption = visual.caption ? h("div", { className: "cwb-vibe-visual-cap" }, visual.caption) : null;
      const note = visual.note ? h("div", { className: "cwb-vibe-note" }, visual.note) : null;
      let content = null;

      if (type === "formula") {
        content = h("div", { className: "cwb-vibe-formula" },
          h("div", { className: "big" }, String(visual.formula || "")),
          visual.sub ? h("div", { className: "sub" }, String(visual.sub)) : null,
        );
      } else if (type === "compare") {
        const columns = Array.isArray(visual.columns) ? visual.columns : [];
        content = h("div", { className: "cwb-vibe-compare" },
          columns.map((col, index) => h("div", {
            key: `col-${index}`,
            className: `cwb-vibe-compare-col ${vibeTone(col.tone)}`,
          },
            h("b", null, String(col.title || `方案 ${index + 1}`)),
            h("ul", null, (Array.isArray(col.bullets) ? col.bullets : []).map((item, i) => h("li", { key: `b-${i}` }, String(item)))),
          )),
        );
      } else if (type === "table") {
        const headers = Array.isArray(visual.headers) ? visual.headers : [];
        const rows = Array.isArray(visual.rows) ? visual.rows : [];
        content = h("table", { className: "cwb-vibe-table" },
          headers.length ? h("thead", null, h("tr", null, headers.map((head, index) => h("th", { key: `h-${index}` }, String(head))))) : null,
          h("tbody", null, rows.map((row, index) => h("tr", { key: `r-${index}` },
            (Array.isArray(row) ? row : []).map((cell, cellIndex) => h("td", { key: `c-${cellIndex}` }, String(cell))),
          ))),
        );
      } else if (type === "curve") {
        const markers = Array.isArray(visual.markers) ? visual.markers : [];
        content = h("svg", { viewBox: "0 0 400 220", role: "img", "aria-label": visual.caption || "曲线图" },
          h("defs", null,
            h("marker", { id: `cwb-vibe-arrow-${uid}`, markerWidth: "7", markerHeight: "7", refX: "6", refY: "3.5", orient: "auto" },
              h("path", { d: "M0,0 L7,3.5 L0,7 Z", fill: accent }),
            ),
          ),
          h("line", { x1: "32", y1: "182", x2: "382", y2: "182", stroke: "rgba(180,205,235,0.28)", strokeWidth: "1" }),
          h("line", { x1: "32", y1: "182", x2: "32", y2: "22", stroke: "rgba(180,205,235,0.28)", strokeWidth: "1" }),
          h("path", { d: "M32 182 L382 182", stroke: accent, strokeWidth: "1.4", markerEnd: `url(#cwb-vibe-arrow-${uid})`, opacity: "0.55" }),
          h("path", { d: "M32 182 L32 22", stroke: accent, strokeWidth: "1.4", markerEnd: `url(#cwb-vibe-arrow-${uid})`, opacity: "0.55" }),
          visual.xLabel ? h("text", { x: "350", y: "207", fill: "rgba(220,234,255,0.55)", fontSize: "9", textAnchor: "end" }, String(visual.xLabel)) : null,
          visual.yLabel ? h("text", { x: "14", y: "30", fill: "rgba(220,234,255,0.55)", fontSize: "9" }, String(visual.yLabel)) : null,
          h("path", { d: String(visual.d || ""), fill: "none", stroke: accent, strokeWidth: "2.6", strokeLinecap: "round", strokeLinejoin: "round" }),
          markers.map((marker, index) => h("g", { key: `m-${index}` },
            h("circle", { cx: marker.x, cy: marker.y, r: "3.4", fill: "#0b1322", stroke: accent, strokeWidth: "1.6" }),
            h("text", { x: marker.x, y: Math.max(12, Number(marker.y) - 7), fill: "rgba(235,243,255,0.78)", fontSize: "8.5", textAnchor: "middle" }, String(marker.label || "")),
          )),
        );
      } else if (type === "pole") {
        const points = Array.isArray(visual.points) ? visual.points : [];
        const mapX = (value) => Number(value) * 400;
        const mapY = (value) => Number(value) * 220;
        content = h("svg", { viewBox: "0 0 400 220", role: "img", "aria-label": visual.caption || "s 平面极点图" },
          h("rect", { x: "0", y: "0", width: "200", height: "220", fill: "rgba(34,197,94,0.045)" }),
          h("line", { x1: "200", y1: "0", x2: "200", y2: "220", stroke: "rgba(180,205,235,0.3)", strokeDasharray: "4 4" }),
          h("line", { x1: "0", y1: "110", x2: "400", y2: "110", stroke: "rgba(180,205,235,0.3)" }),
          h("text", { x: "8", y: "14", fill: "rgba(134,239,172,0.7)", fontSize: "8.5" }, "稳定区"),
          h("text", { x: "392", y: "14", fill: "rgba(255,154,157,0.7)", fontSize: "8.5", textAnchor: "end" }, "不稳定区"),
          h("text", { x: "206", y: "13", fill: "rgba(220,234,255,0.42)", fontSize: "8" }, "jω"),
          h("text", { x: "386", y: "106", fill: "rgba(220,234,255,0.42)", fontSize: "8", textAnchor: "end" }, "σ"),
          visual.locus ? h("path", { d: String(visual.locus), fill: "none", stroke: accent, strokeWidth: "2", strokeDasharray: "5 4", opacity: "0.8" }) : null,
          points.map((point, index) => {
            const x = mapX(point.x);
            const y = mapY(point.y);
            const isZero = String(point.kind) === "zero";
            return h("g", { key: `p-${index}` },
              isZero
                ? h("circle", { cx: x, cy: y, r: "5", fill: "rgba(8,14,26,0.9)", stroke: "#fcd34d", strokeWidth: "1.8" })
                : h("g", { stroke: "#ff9a9d", strokeWidth: "1.8", strokeLinecap: "round" },
                  h("line", { x1: x - 4, y1: y - 4, x2: x + 4, y2: y + 4 }),
                  h("line", { x1: x + 4, y1: y - 4, x2: x - 4, y2: y + 4 }),
                ),
              point.label ? h("text", { x: x + 7, y: y - 6, fill: "rgba(235,243,255,0.7)", fontSize: "8.5" }, String(point.label)) : null,
            );
          }),
        );
      } else if (type === "diagram") {
        const nodes = Array.isArray(visual.nodes) ? visual.nodes : [];
        const edges = Array.isArray(visual.edges) ? visual.edges : [];
        const nodeMap = new Map(nodes.map((node) => [String(node.id), node]));
        const edgeColor = "rgba(180,205,235,0.45)";
        content = h("svg", { viewBox: "0 0 400 220", role: "img", "aria-label": visual.caption || "结构图" },
          h("defs", null,
            h("marker", { id: `cwb-vibe-arrow-${uid}`, markerWidth: "7", markerHeight: "7", refX: "6", refY: "3.5", orient: "auto" },
              h("path", { d: "M0,0 L7,3.5 L0,7 Z", fill: "rgba(207,224,255,0.7)" }),
            ),
          ),
          edges.map((edge, index) => {
            const from = nodeMap.get(String(edge.from));
            const to = nodeMap.get(String(edge.to));
            if (!from || !to) return null;
            const start = edge.via
              ? { x: Number(from.x) + Number(from.w) / 2, y: Number(from.y) + Number(from.h) }
              : { x: Number(from.x) + Number(from.w), y: Number(from.y) + Number(from.h) / 2 };
            const end = edge.via
              ? { x: Number(to.x) + Number(to.w) / 2, y: Number(to.y) + Number(to.h) }
              : { x: Number(to.x), y: Number(to.y) + Number(to.h) / 2 };
            const via = Array.isArray(edge.via) ? edge.via : [];
            const d = via.length
              ? `M${start.x} ${start.y} ${via.map((point) => `L${point.x} ${point.y}`).join(" ")} L${end.x} ${end.y}`
              : `M${start.x} ${start.y} L${end.x} ${end.y}`;
            const labelX = via.length ? Number(via[0].x) : (start.x + end.x) / 2;
            const labelY = via.length ? Number(via[0].y) - 5 : (start.y + end.y) / 2 - 4;
            return h("g", { key: `e-${index}` },
              h("path", { d, fill: "none", stroke: edgeColor, strokeWidth: "1.2", markerEnd: `url(#cwb-vibe-arrow-${uid})` }),
              edge.label ? h("text", { x: labelX, y: labelY, fill: "rgba(220,234,255,0.55)", fontSize: "8", textAnchor: "middle" }, String(edge.label)) : null,
            );
          }),
          nodes.map((node) => {
            const title = String(node.title || "");
            const sub = String(node.sub || "");
            const cx = Number(node.x) + Number(node.w) / 2;
            const cy = Number(node.y) + Number(node.h) / 2;
            return h("g", { key: `n-${node.id}` },
              h("rect", {
                x: Number(node.x), y: Number(node.y), width: Number(node.w), height: Number(node.h), rx: "8",
                fill: "rgba(18,29,48,0.9)", stroke: accent, strokeWidth: "1.25", opacity: "0.96",
              }),
              h("text", { x: cx, y: cy - (sub ? 2 : 0), fill: "#eaf1ff", fontSize: "10.5", fontWeight: "600", textAnchor: "middle" }, title.length > 12 ? title.slice(0, 12) : title),
              sub ? h("text", { x: cx, y: cy + 12, fill: "rgba(220,234,255,0.5)", fontSize: "8", textAnchor: "middle" }, sub) : null,
            );
          }),
        );
      } else {
        const nodes = Array.isArray(visual.nodes) ? visual.nodes : [];
        const parts = [];
        nodes.forEach((node, index) => {
          parts.push(h("div", { key: `n-${index}`, className: `cwb-vibe-flow-node ${vibeTone(node.tone)}` },
            h("b", null, String(node.title || "")),
            node.sub ? h("em", null, String(node.sub)) : null,
          ));
          if (index < nodes.length - 1) parts.push(h("span", { key: `a-${index}`, className: "cwb-vibe-flow-arrow" }, "→"));
        });
        content = h("div", { className: "cwb-vibe-flow" }, parts);
      }

      return h("div", { className: "cwb-vibe-visual" }, content, caption, note);
    }

    function VibeLearningPanel(props) {
      const onAskAI = props && props.onAskAI;
      const [state, setState] = react.useState({ status: "loading", lessons: [], errors: [], error: null });
      const [lessonId, setLessonId] = react.useState("");
      const [step, setStep] = react.useState(0);
      const [progress, setProgress] = react.useState(() => vibeReadProgress());
      const [teachText, setTeachText] = react.useState("");
      const [teachResult, setTeachResult] = react.useState(null);
      const [selection, setSelection] = react.useState(null);
      const [ask, setAsk] = react.useState(null);
      const [askText, setAskText] = react.useState("");
      const [askStatus, setAskStatus] = react.useState("idle");
      const [topic, setTopic] = react.useState("");
      const [lessonQuery, setLessonQuery] = react.useState("");
      const [lessonStatus, setLessonStatus] = react.useState("all");
      const [notice, setNotice] = react.useState("");
      const lessonSearchRef = react.useRef(null);
      const bodyRef = react.useRef(null);
      const stageRef = react.useRef(null);
      const teachRef = react.useRef(null);
      const [typePrefs, setTypePrefs] = useTypePrefs();

      const commitProgress = (next) => {
        setProgress(next);
        vibeWriteProgress(next);
      };

      const loadLessons = async (silent) => {
        if (!silent) setState((prev) => ({ ...prev, status: "loading", error: null }));
        try {
          const response = await fetch(VIBE_URL, { cache: "no-store" });
          const json = await response.json().catch(() => null);
          if (!response.ok || !json || json.ok === false) {
            throw new Error((json && json.error) || `HTTP ${response.status}`);
          }
          const lessons = Array.isArray(json.lessons) ? json.lessons.filter((item) => item && item.id && Array.isArray(item.steps) && item.steps.length) : [];
          const saved = vibeReadProgress();
          const validId = lessons.some((item) => item.id === saved.last) ? saved.last : (lessons[0] ? lessons[0].id : "");
          const active = lessons.find((item) => item.id === validId);
          const savedStep = saved.positions && Number.isFinite(Number(saved.positions[validId]))
            ? Number(saved.positions[validId])
            : 0;
          const nextStep = Math.max(0, Math.min(savedStep, active ? active.steps.length - 1 : 0));
          setProgress(saved);
          setLessonId(validId);
          setStep(nextStep);
          setState({ status: "ready", lessons, errors: Array.isArray(json.errors) ? json.errors : [], error: null });
          return lessons.length;
        } catch (error) {
          setState({
            status: "error",
            lessons: [],
            errors: [],
            error: `读取可视化课程失败：${error && error.message ? error.message : error}`,
          });
          return 0;
        }
      };

      react.useEffect(() => {
        void loadLessons(false);
      }, []);

      react.useEffect(() => {
        if (!notice) return undefined;
        const timer = window.setTimeout(() => setNotice(""), 6500);
        return () => window.clearTimeout(timer);
      }, [notice]);

      const lesson = state.lessons.find((item) => item.id === lessonId) || state.lessons[0] || null;
      const steps = lesson ? lesson.steps : [];
      const safeStep = steps.length ? Math.max(0, Math.min(step, steps.length - 1)) : 0;
      const current = steps[safeStep] || null;
      const accent = (lesson && lesson.accent) || "#8b7cff";

      react.useEffect(() => {
        if (!lesson) return;
        const latest = vibeReadProgress();
        const savedText = latest.teach && typeof latest.teach[lesson.id] === "string" ? latest.teach[lesson.id] : "";
        setTeachText(savedText);
        setTeachResult(null);
        setSelection(null);
        setAsk(null);
        setAskStatus("idle");
      }, [lessonId]);

      const completedCount = state.lessons.filter((item) => progress.completed && progress.completed[item.id]).length;
      const totalSteps = state.lessons.reduce((sum, item) => sum + (Array.isArray(item.steps) ? item.steps.length : 0), 0);

      const goLesson = (nextId) => {
        const target = state.lessons.find((item) => item.id === nextId);
        if (!target) return;
        const nextStep = Math.max(0, Math.min(
          progress.positions && Number.isFinite(Number(progress.positions[nextId])) ? Number(progress.positions[nextId]) : 0,
          target.steps.length - 1,
        ));
        setLessonId(nextId);
        setStep(nextStep);
        setSelection(null);
        commitProgress({ ...progress, last: nextId });
      };

      const goStep = (next) => {
        if (!lesson || !steps.length) return;
        const value = Math.max(0, Math.min(steps.length - 1, next));
        setStep(value);
        setSelection(null);
        const positions = { ...(progress.positions || {}), [lesson.id]: value };
        commitProgress({ ...progress, last: lesson.id, positions });
      };

      const copyLessonPoints = async () => {
        if (!lesson) return;
        const points = Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [];
        const lines = [`《${lesson.title || "未命名课程"}》${lesson.subject ? ` · ${lesson.subject}` : ""}`];
        if (lesson.goal) lines.push(`本课目标：${lesson.goal}`);
        if (steps.length) {
          lines.push("", "步骤：");
          steps.forEach((step, index) => {
            lines.push(`${index + 1}. ${step.title || `第 ${index + 1} 步`}${step.takeaway ? ` — ${step.takeaway}` : ""}`);
          });
        }
        if (points.length) {
          lines.push("", "关键点：");
          points.forEach((point, index) => {
            lines.push(`${index + 1}. ${point.label || ""}${point.hint ? `（${point.hint}）` : ""}`);
          });
        }
        const ok = await copyTextToClipboard(lines.join("\n"));
        setNotice(ok ? "已复制本课要点：步骤与关键点。" : "复制失败，请检查剪贴板权限。");
      };

      const handleSelect = () => {
        const sel = typeof window !== "undefined" && window.getSelection ? window.getSelection() : null;
        if (!sel || sel.isCollapsed || !sel.rangeCount || !bodyRef.current) {
          setSelection(null);
          return;
        }
        const range = sel.getRangeAt(0);
        if (!bodyRef.current.contains(range.commonAncestorContainer)) return;
        const text = String(sel).replace(/\s+/g, " ").trim();
        if (!text || text.length > 180) {
          setSelection(null);
          return;
        }
        const rect = range.getBoundingClientRect();
        const base = bodyRef.current.getBoundingClientRect();
        const left = Math.max(0, Math.min(rect.left - base.left, Math.max(0, base.width - 170)));
        const top = Math.max(0, Math.min(rect.top - base.top - 33, Math.max(0, base.height - 28)));
        setSelection({ text, left, top });
      };

      const openAsk = () => {
        if (!selection || !current) return;
        setAsk({ text: selection.text, stepNo: safeStep + 1, stepTitle: current.title });
        setAskText("");
        setAskStatus("idle");
        setSelection(null);
      };

      const saveFollowup = () => {
        if (!lesson || !ask) return;
        const entry = {
          step: ask.stepNo,
          selected: ask.text,
          question: askText.trim(),
          at: new Date().toISOString(),
        };
        const followups = { ...(progress.followups || {}) };
        followups[lesson.id] = [...(followups[lesson.id] || []), entry].slice(-30);
        commitProgress({ ...progress, last: lesson.id, followups });
      };

      const submitAsk = () => {
        if (!ask || !askText.trim()) {
          setAskStatus("error");
          return;
        }
        if (!onAskAI) {
          setAskStatus("error");
          return;
        }
        const prompt = [
          `我在用 Vibe Learning 学习《${lesson ? lesson.title : ""}》。`,
          `当前是第 ${ask.stepNo} 步：${ask.stepTitle}`,
          `我划出的内容是：「${ask.text}」`,
          `我的追问：${askText.trim()}`,
          "请只回答这个追问，不要重新讲整节课；回答控制在 300 字内。",
          `回答的最后加一句：「可以回到主线第 ${ask.stepNo} 步」。`,
        ].join("\n");
        const ok = onAskAI({ prompt });
        setAskStatus(ok ? "sent" : "error");
        if (ok) saveFollowup();
      };

      const checkTeach = () => {
        if (!lesson) return;
        const text = teachText.trim();
        if (!text) {
          setNotice("先用两三句话讲一遍，再检查。");
          return;
        }
        const points = Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [];
        const covered = [];
        const missing = [];
        for (const point of points) {
          if (vibeMatches(text, point.words)) covered.push(point);
          else missing.push(point);
        }
        const score = points.length ? Math.min(100, Math.round(covered.length / points.length * 100)) : 100;
        const result = { score, covered, missing, length: text.length };
        setTeachResult(result);
        const teach = { ...(progress.teach || {}), [lesson.id]: text };
        commitProgress({ ...progress, last: lesson.id, teach });
        if (score >= 80) setNotice("复述覆盖了大部分关键点；可以点「完成这一课」。");
      };

      const askTeachReview = () => {
        if (!lesson) return;
        if (!onAskAI) {
          setNotice("当前对话输入框不可用，先把复述写在面板里。");
          return;
        }
        const prompt = [
          `请按 Vibe Learning 的复述检查方式，评价我对《${lesson.title}》的复述。`,
          `我的复述：${teachText.trim() || "（还没有写）"}`,
          "请只做三件事：1）指出我讲对的部分；2）指出漏掉或讲错的关键点；3）用一个问题引导我补上。",
          "不要直接重讲整节课，控制在 400 字内。",
        ].join("\n");
        const ok = onAskAI({ prompt });
        setNotice(ok ? "已把复述发到对话，等 AI 点评。" : "发送失败，请先在对话里发一条消息。");
      };

      const markComplete = () => {
        if (!lesson) return;
        const completed = { ...(progress.completed || {}), [lesson.id]: true };
        commitProgress({ ...progress, last: lesson.id, completed });
        setNotice("这一课已标记完成。");
      };

      const resetLesson = () => {
        if (!lesson) return;
        if (typeof window.confirm === "function" && !window.confirm("重学这一课？只清空本机这节课的步骤进度、复述草稿和完成标记，不影响其他课。")) return;
        const completed = { ...(progress.completed || {}) };
        delete completed[lesson.id];
        const positions = { ...(progress.positions || {}) };
        delete positions[lesson.id];
        const teach = { ...(progress.teach || {}) };
        delete teach[lesson.id];
        commitProgress({ ...progress, last: lesson.id, completed, positions, teach });
        setTeachText("");
        setTeachResult(null);
        setStep(0);
        setSelection(null);
        setNotice("已重学这一课：步骤进度、复述草稿和完成标记已清空。");
      };

      const lessonCardInfo = (item) => {
        const total = item.steps.length;
        const doneFlag = Boolean(progress.completed && progress.completed[item.id]);
        const rawPos = progress.positions && progress.positions[item.id];
        const hasPos = rawPos !== undefined && rawPos !== null && Number.isFinite(Number(rawPos));
        const stepNo = hasPos ? Math.max(0, Math.min(Number(rawPos), Math.max(0, total - 1))) : -1;
        const pct = doneFlag ? 100 : (hasPos && total ? Math.round((stepNo + 1) / total * 100) : 0);
        return {
          done: doneFlag,
          pct,
          label: doneFlag ? "已完成 · 可重学" : pct > 0 ? `已学 ${stepNo + 1}/${total} 步 · ${pct}%` : `${item.steps.length} 步 · ${item.keyPoints.length} 个关键点`,
        };
      };

      const nextLesson = () => {
        if (!lesson) return;
        const index = state.lessons.findIndex((item) => item.id === lesson.id);
        const next = state.lessons[(index + 1) % state.lessons.length];
        if (next) goLesson(next.id);
      };

      const createLesson = () => {
        if (!onAskAI) {
          setNotice("当前对话输入框不可用，无法发起 AI 备课。");
          return;
        }
        const subject = topic.trim() || "一个新主题";
        const prompt = [
          "请按 Vibe Learning 的「可视化微步骤」方式，为我备一节新的微课。",
          `主题：${subject}`,
          "先不要直接开讲；先用一句话确认我的基础和目标。",
          "确认后，把课程写成 JSON 文件：D:\\学习工作台\\05-工具\\可视化课程\\<slug>.json",
          "结构：{ format:'control-workbench-vibe-lessons', version:1, lessons:[{ id, subject, title, subtitle, accent:'#8b7cff', goal, steps:[{ kicker, title, body, aside, takeaway, visual }], keyPoints:[{ label, words, hint }] }] }",
          "每步只讲一个概念，body 控制在 80-120 字；建议 4-6 步。",
          "visual 只能用这几种：flow（nodes）、formula（formula/sub）、compare（columns）、table（headers/rows）、curve（d/markers）、diagram（nodes/edges）、pole（points）。",
          "写完后告诉我：回到工作台点「刷新课程库」。",
        ].join("\n");
        const ok = onAskAI({ prompt });
        setNotice(ok ? "已把备课要求发到对话；回答并写好 JSON 后点「刷新课程库」。" : "发送失败，请先在对话里发一条消息。");
      };

      const refresh = async () => {
        setNotice("正在刷新课程库…");
        const count = await loadLessons(true);
        setNotice(count ? `课程库已刷新：${count} 节。` : "刷新失败，检查 05-工具\\可视化课程 下的 JSON。");
      };

      const totalPercent = steps.length ? Math.round((safeStep + 1) / steps.length * 100) : 0;
      const done = Boolean(progress.completed && lesson && progress.completed[lesson.id]);
      const lessonNeedle = lessonQuery.trim().toLowerCase();
      const lessonStatusCounts = { all: state.lessons.length, doing: 0, done: 0, fresh: 0 };
      state.lessons.forEach((item) => {
        const info = lessonCardInfo(item);
        if (info.done) lessonStatusCounts.done += 1;
        else if (info.pct > 0) lessonStatusCounts.doing += 1;
        else lessonStatusCounts.fresh += 1;
      });
      const lessonRows = state.lessons
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => {
          const info = lessonCardInfo(item);
          if (lessonStatus === "doing" && !(!info.done && info.pct > 0)) return false;
          if (lessonStatus === "done" && !info.done) return false;
          if (lessonStatus === "fresh" && (info.done || info.pct > 0)) return false;
          if (!lessonNeedle) return true;
          return [item.title, item.subject, item.subtitle].filter(Boolean).join(" ").toLowerCase().includes(lessonNeedle);
        });

      const pickRandomLesson = () => {
        const pool = lessonRows.length ? lessonRows.map(({ item }) => item) : state.lessons;
        if (!pool.length) return;
        const choices = pool.length > 1 ? pool.filter((item) => !lesson || item.id !== lesson.id) : pool;
        const pick = choices[Math.floor(Math.random() * choices.length)] || pool[0];
        goLesson(pick.id);
        setNotice(`随机打开：《${pick.title || "未命名课程"}》`);
      };

      react.useEffect(() => {
        const onKey = (event) => {
          if (!lesson || !steps.length || ask) return;
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
          if (target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select")) return;
          if (event.key === "/") {
            const input = lessonSearchRef.current;
            const root = input && typeof input.closest === "function" ? input.closest(".cwb-vibe-page") : null;
            if (!input || !root || typeof root.getClientRects !== "function" || root.getClientRects().length === 0) return;
            event.preventDefault();
            input.focus();
            if (typeof input.select === "function") input.select();
            return;
          }
          if (event.key === "ArrowRight") {
            if (safeStep >= steps.length - 1) return;
            event.preventDefault();
            goStep(safeStep + 1);
          } else if (event.key === "ArrowLeft") {
            if (safeStep <= 0) return;
            event.preventDefault();
            goStep(safeStep - 1);
          } else if (/^[1-9]$/.test(event.key)) {
            const next = Number(event.key) - 1;
            if (next >= steps.length || next === safeStep) return;
            event.preventDefault();
            goStep(next);
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [lessonId, safeStep, steps.length, ask, progress, state.lessons.length]);

      return h("div", { className: "cwb-vibe-page", ...typeRootAttrs(typePrefs) },
        h("div", { className: "cwb-vibe-inner" },
          h("div", { className: "cwb-vibe-hero" },
            h("div", null,
              h("div", { className: "cwb-vibe-kicker" }, "VIBE LEARNING · 可视化微课"),
              h("h3", null, "一次只讲一步，边讲边画"),
              h("p", null, "选一个主题，先看一张图，再用自己的话讲回来。遇到不懂的地方，划出来就能追问，主线不会丢。"),
              h("div", { className: "cwb-vibe-statrow" },
                h("span", null, h("b", null, state.lessons.length), "节微课"),
                h("span", null, h("b", null, totalSteps), "个微步骤"),
                h("span", null, h("b", null, completedCount), "节已完成"),
              ),
            ),
            h("div", { className: "cwb-vibe-hero-mark", "aria-hidden": "true" },
              h("b", null, "V"),
              h("span", null, "LEARN"),
            ),
          ),
          state.lessons.length > 1 ? h("div", { className: "cwb-vibe-filter" },
            h("input", {
              ref: lessonSearchRef,
              className: "cwb-input",
              value: lessonQuery,
              onChange: (event) => setLessonQuery(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                if (lessonQuery) setLessonQuery("");
                else if (event.currentTarget && typeof event.currentTarget.blur === "function") event.currentTarget.blur();
              },
              placeholder: "筛选课程：标题 / 学科 / 状态（按 / 聚焦）",
              "aria-keyshortcuts": "/",
              "aria-label": "筛选课程",
            }),
            lessonQuery ? h("button", { type: "button", className: "cwb-vibe-mini", onClick: () => setLessonQuery("") }, "清除") : null,
            h("span", { className: "cwb-vibe-filter-count" }, `${lessonRows.length}/${state.lessons.length} 节`),
          ) : null,
          state.lessons.length ? h("div", { className: "cwb-vibe-statuschips", role: "group", "aria-label": "课程状态筛选" },
            [
              ["all", "全部"],
              ["doing", "进行中"],
              ["fresh", "未开始"],
              ["done", "已完成"],
            ].map(([id, label]) => h("button", {
              key: id,
              type: "button",
              className: `cwb-vibe-statuschip${lessonStatus === id ? " is-on" : ""}`,
              "aria-pressed": lessonStatus === id ? "true" : "false",
              onClick: () => setLessonStatus(id),
            }, label, h("em", null, lessonStatusCounts[id]))),
            state.lessons.length > 1 ? h("button", {
              type: "button", className: "cwb-vibe-statuschip cwb-vibe-random",
              title: "从当前筛选结果中随机打开一课",
              onClick: pickRandomLesson,
            }, "随机一课") : null,
          ) : null,
          h("div", { className: "cwb-vibe-library" }, lessonRows.map(({ item, index }) => {
            const cardInfo = lessonCardInfo(item);
            return h("button", {
              key: item.id,
              type: "button",
              className: `cwb-vibe-lesson-card${lesson && lesson.id === item.id ? " is-on" : ""}`,
              style: { "--vibe-accent": item.accent || "#8b7cff" },
              onClick: () => goLesson(item.id),
            },
              h("span", { className: "num" }, String(index + 1).padStart(2, "0")),
              h("span", { className: "subj" }, item.subject || "未分类"),
              h("b", null, item.title),
              h("em", null, cardInfo.label),
              cardInfo.pct > 0 ? h("span", { className: "cwb-vibe-card-progress", "aria-hidden": "true" },
                h("i", { style: { width: `${cardInfo.pct}%` } }),
              ) : null,
              cardInfo.done ? h("i", { className: "done", "aria-label": "已完成" }) : null,
            );
          })),
          state.status === "ready" && state.lessons.length > 0 && !lessonRows.length
            ? h("div", { className: "cwb-vibe-empty" },
                "没有匹配的课程，换个关键词或状态。",
                h("button", {
                  type: "button", className: "cwb-vibe-mini",
                  onClick: () => { setLessonQuery(""); setLessonStatus("all"); },
                }, "清除筛选"),
              )
            : null,
          h("div", { className: "cwb-vibe-toolbar" },
            h("span", { className: "cwb-vibe-status" }, state.errors.length ? `课程库有 ${state.errors.length} 个文件提示` : "读到本地课程库 · 进度自动保存"),
            h("span", { className: "spacer" }),
            h("label", { className: "cwb-vibe-topic" },
              h("input", {
                value: topic,
                onChange: (event) => setTopic(event.target.value),
                placeholder: "想学什么？例如：二阶系统超调",
                "aria-label": "新微课主题",
              }),
              h("button", { type: "button", className: "cwb-vibe-mini primary", onClick: createLesson }, "AI 备课"),
            ),
            h(TypeMenu, { key: "typemenu" }),
            h("button", { type: "button", className: "cwb-vibe-mini", onClick: refresh }, "刷新课程库"),
          ),
          state.status === "loading" ? h("div", { className: "cwb-vibe-empty" }, "正在读取 05-工具\\可视化课程…") : null,
          state.status === "error" ? h("div", { className: "cwb-vibe-empty" }, state.error || "课程库读取失败。") : null,
          state.status === "ready" && !lesson ? h("div", { className: "cwb-vibe-empty" }, "课程库是空的。点「AI 备课」让 AI 写第一节，或往 05-工具\\可视化课程 放 JSON。") : null,
          lesson && current ? h("div", { ref: stageRef, className: "cwb-vibe-stage", style: { "--vibe-accent": accent } },
            h("div", { className: "cwb-vibe-stage-head" },
              h("div", { className: "cwb-vibe-stage-meta" },
                h("span", { className: "cwb-vibe-subject" }, lesson.subject || "未分类"),
                h("span", { className: "cwb-vibe-status" }, lesson.subtitle || ""),
                h("button", {
                  type: "button", className: "cwb-vibe-mini cwb-vibe-copybtn",
                  title: "复制本课目标、步骤与关键点（纯文本）",
                  onClick: () => { void copyLessonPoints(); },
                }, "复制本课要点"),
              ),
              h("h2", { className: "cwb-vibe-stage-title" }, lesson.title),
              lesson.goal ? h("p", { className: "cwb-vibe-goal" }, `本课目标：${lesson.goal}`) : null,
              h("div", { className: "cwb-vibe-progress" },
                h("div", { className: "cwb-vibe-progress-bar" }, h("i", { style: { width: `${totalPercent}%` } })),
                h("span", { className: "cwb-vibe-progress-label" }, `STEP ${String(safeStep + 1).padStart(2, "0")} / ${String(steps.length).padStart(2, "0")}`),
                h("div", { className: "cwb-vibe-dots" }, steps.map((_, index) => h("button", {
                  key: `dot-${index}`,
                  type: "button",
                  title: `第 ${index + 1} 步`,
                  "aria-label": `跳到第 ${index + 1} 步`,
                  "aria-current": index === safeStep ? "step" : undefined,
                  className: `cwb-vibe-dot${index < safeStep ? " is-done" : ""}${index === safeStep ? " is-now" : ""}`,
                  onClick: () => goStep(index),
                }))),
              ),
            ),
            h("div", { className: "cwb-vibe-body-grid" },
              h("div", { className: "cwb-vibe-copy", ref: bodyRef, onMouseUp: handleSelect, onTouchEnd: handleSelect, onKeyUp: handleSelect },
                h("div", { className: "cwb-vibe-step-kicker" }, current.kicker || `第 ${safeStep + 1} 步`),
                h("h4", null, current.title),
                h("p", { className: "cwb-vibe-text", tabIndex: 0 }, current.body),
                h("div", { className: "cwb-vibe-hint" }, h("i"), "选中正文里的任意一句，可以就地追问；追问不会打断主线。"),
                selection ? h("div", {
                  className: "cwb-vibe-selection",
                  style: { top: `${selection.top}px`, left: `${selection.left}px` },
                },
                  h("span", null, `已选 ${selection.text.length} 字`),
                  h("button", { type: "button", onMouseDown: (event) => event.preventDefault(), onClick: openAsk }, "追问这段"),
                ) : null,
                current.aside ? h("div", { className: "cwb-vibe-aside" }, current.aside) : null,
                current.takeaway ? h("div", { className: "cwb-vibe-takeaway" }, h("b", null, "一句话"), h("span", null, current.takeaway)) : null,
              ),
              h(VibeVisual, { visual: current.visual, accent, uid: `${lesson.id}-${safeStep}` }),
            ),
            h("div", { className: "cwb-vibe-stage-foot" },
              h("button", { type: "button", className: "cwb-vibe-btn ghost", disabled: safeStep === 0, onClick: () => goStep(safeStep - 1) }, "← 上一步"),
              h("span", { className: "cwb-vibe-keys", title: "键盘：← → 切换步骤，数字键 1–9 直达" }, "← → 切步骤 · 1–9 直达"),
              h("span", { className: "spacer" }),
              safeStep === steps.length - 1
                ? h("button", { type: "button", className: "cwb-vibe-btn primary", onClick: () => { setNotice("下面就是第 3 关：换你讲一遍。"); if (teachRef.current) teachRef.current.scrollIntoView({ behavior: "smooth", block: "center" }); } }, "我学完了 · 换我讲")
                : h("button", { type: "button", className: "cwb-vibe-btn primary", onClick: () => goStep(safeStep + 1) }, "下一步 →"),
              h("button", { type: "button", className: "cwb-vibe-btn ghost", onClick: nextLesson }, "下一课"),
            ),
          ) : null,
          lesson && (safeStep === steps.length - 1 || teachResult) ? h("div", { className: "cwb-vibe-teach", ref: teachRef },
            h("div", { className: "cwb-vibe-teach-head" },
              h("div", null,
                h("b", null, "第 3 关 · 换你讲一遍"),
                h("span", null, "不要背原文。用你自己的话，把这一课讲给一个没学过的人听。"),
              ),
              h("span", { className: "cwb-vibe-status" }, `${lesson.keyPoints.length} 个关键点`),
            ),
            h("textarea", {
              value: teachText,
              onChange: (event) => { setTeachText(event.target.value); setTeachResult(null); },
              placeholder: "例如：传递函数是在零初始条件下，输出拉氏变换和输入拉氏变换的比值……",
              "aria-label": "复述这一课",
            }),
            h("div", { className: "cwb-vibe-teach-actions" },
              h("button", { type: "button", className: "cwb-vibe-btn primary", onClick: checkTeach }, "检查我的理解"),
              h("button", { type: "button", className: "cwb-vibe-btn", onClick: askTeachReview }, "让 AI 深评"),
              h("span", { className: "spacer" }),
              h("span", { className: "cwb-vibe-modal-hint" }, "本地先查关键词，AI 深评再发到对话"),
            ),
            teachResult ? h("div", { className: "cwb-vibe-check" },
              h("div", { className: "cwb-vibe-check-top" },
                h("b", { className: teachResult.score >= 80 ? "good" : teachResult.score >= 50 ? "mid" : "low" }, `${teachResult.score}%`),
                h("span", null, `覆盖 ${teachResult.covered.length}/${lesson.keyPoints.length} 个关键点 · 复述 ${teachResult.length} 字`),
              ),
              h("div", { className: "cwb-vibe-chips" },
                teachResult.covered.map((point) => h("span", { key: `ok-${point.label}`, className: "cwb-vibe-chip ok" }, `✓ ${point.label}`)),
                teachResult.missing.map((point) => h("span", { key: `miss-${point.label}`, className: "cwb-vibe-chip miss" }, `补 ${point.label}`, point.hint ? h("small", null, point.hint) : null)),
              ),
              teachResult.missing.length ? h("div", { className: "cwb-vibe-teach-note" }, "不是让你背关键词；缺的点，试着用自己的因果链补上，再讲一次。") : h("div", { className: "cwb-vibe-teach-note" }, "关键点都覆盖到了。再检查一下因果顺序，就可以完成这一课。"),
            ) : h("div", { className: "cwb-vibe-teach-note" }, "检查只做关键词覆盖，不会替你编造掌握程度；想听更细的点评，点「让 AI 深评」。"),
            h("div", { className: "cwb-vibe-complete" },
              h("b", null, done ? "✓ 这一课已完成" : "学完不等于讲得出来"),
              h("span", null, done ? "进度已保存在本机。" : "复述达标后，点右侧完成；也可以先标记，之后再回来重讲。"),
              h("span", { className: "spacer" }),
              done ? h("button", { type: "button", className: "cwb-vibe-btn ghost", onClick: resetLesson, title: "清空本课步骤进度、复述草稿和完成标记" }, "重学本课") : null,
              done ? h("button", { type: "button", className: "cwb-vibe-btn", onClick: nextLesson }, "下一课 →") : h("button", { type: "button", className: "cwb-vibe-btn primary", onClick: markComplete }, "完成这一课"),
            ),
          ) : null,
          notice ? h("div", { className: "cwb-vibe-toast" }, notice) : null,
        ),
        ask ? h("div", { className: "cwb-vibe-modal", role: "dialog", "aria-modal": "true", onClick: () => setAsk(null) },
          h("div", { className: "cwb-vibe-modal-card", onClick: (event) => event.stopPropagation() },
            h("div", { className: "cwb-vibe-modal-head" },
              h("b", null, `追问 · 第 ${ask.stepNo} 步`),
              h("button", { type: "button", onClick: () => setAsk(null), "aria-label": "关闭" }, "×"),
            ),
            h("div", { className: "cwb-vibe-modal-body" },
              h("div", { className: "cwb-vibe-quote" }, `「${ask.text}」`),
              h("div", { className: "cwb-vibe-field-label" }, "你想问什么？"),
              h("textarea", {
                value: askText,
                onChange: (event) => { setAskText(event.target.value); setAskStatus("idle"); },
                placeholder: "例如：为什么这里一定要零初始条件？换个例子呢？",
                autoFocus: true,
              }),
              h("div", { className: "cwb-vibe-quick" },
                ["换个例子", "为什么要这一步", "和上一节什么关系"].map((text) => h("button", {
                  key: text,
                  type: "button",
                  onClick: () => { setAskText(text); setAskStatus("idle"); },
                }, text)),
              ),
              askStatus === "sent" ? h("div", { className: "cwb-vibe-modal-ok" }, "已发到当前对话。回答最后会提醒你回到主线；看完点「回到主线」继续。") : null,
              askStatus === "error" ? h("div", { className: "cwb-vibe-modal-err" }, "发送失败：先把问题写在上面，或先在对话里发一条消息再试。") : null,
              h("div", { className: "cwb-vibe-modal-hint" }, "追问会带上课程、步骤和你划出的原句；主线进度不会丢。"),
              h("div", { className: "cwb-vibe-modal-actions" },
                h("button", { type: "button", className: "cwb-vibe-btn ghost", onClick: () => setAsk(null) }, askStatus === "sent" ? "回到主线" : "先不追问"),
                h("button", { type: "button", className: "cwb-vibe-btn primary", disabled: askStatus === "sent", onClick: submitAsk }, askStatus === "sent" ? "已发送" : "发到 AI 对话"),
              ),
            ),
          ),
        ) : null,
      );
    }

    function DailyTimeline(props) {
      const embedded = Boolean(props && props.embedded);
      const [notesState, setNotesState] = react.useState({ status: "loading", data: null, error: null });
      const [dashState, setDashState] = react.useState({ status: "loading", data: null, error: null });
      const [query, setQuery] = react.useState("");
      const [subject, setSubject] = react.useState("");
      const [type, setType] = react.useState("");
      const [openDate, setOpenDate] = react.useState(null);
      const [selected, setSelected] = react.useState(null);
      const [refreshing, setRefreshing] = react.useState(false);
      const [error, setError] = react.useState(null);
      const [importing, setImporting] = react.useState(false);
      const [importMessage, setImportMessage] = react.useState(null);
      const [dayCopy, setDayCopy] = react.useState(null);
      const [weekCopy, setWeekCopy] = react.useState(null);
      const [detailHeading, setDetailHeading] = react.useState(0);
      const fileInputRef = react.useRef(null);
      const monthSwipeRef = react.useRef(null);
      const calendarSuppressClickRef = react.useRef(false);
      const calendarGridRef = react.useRef(null);
      const detailBodyRef = react.useRef(null);
      const [monthCursor, setMonthCursor] = react.useState(() => localDateKey().slice(0, 7));
      const [jumpDate, setJumpDate] = react.useState(() => localDateKey());
      const localLayout = useLayoutMode();
      const [typePrefs, setTypePrefs] = useTypePrefs();
      const layoutEditing = embedded ? Boolean(props && props.layoutEditing) : localLayout.editing;
      const layoutResetSignal = embedded ? Number(props && props.layoutResetSignal) || 0 : localLayout.resetSignal;

      const load = react.useCallback(async (force) => {
        if (force) setRefreshing(true);
        setError(null);
        const readJson = async (url) => {
          const res = await fetch(url, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          return json;
        };
        try {
          const url = new URL(NOTES_URL + (force ? "?refresh=1" : ""), document.baseURI).href;
          const data = await readJson(url);
          setNotesState({ status: "ready", data, error: data.error || null });
        } catch (err) {
          setNotesState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: err && err.message ? err.message : String(err),
          }));
          setError((prev) => prev || (err && err.message ? err.message : String(err)));
        }
        try {
          const url = new URL(DASH_URL + (force ? "?refresh=1" : ""), document.baseURI).href;
          const data = await readJson(url);
          setDashState({ status: "ready", data, error: data.error || null });
        } catch (err) {
          setDashState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: err && err.message ? err.message : String(err),
          }));
          setError((prev) => prev || (err && err.message ? err.message : String(err)));
        }
        setRefreshing(false);
      }, []);

      react.useEffect(() => {
        void load(false);
        const timer = setInterval(() => { void load(false); }, 60000);
        return () => clearInterval(timer);
      }, [load]);

      const notesData = notesState.data || {};
      const notes = Array.isArray(notesData.notes) ? notesData.notes : [];
      const subjects = Array.isArray(notesData.subjects) ? notesData.subjects : [];
      const subjectOptions = [...new Set(subjects.map((x) => x.name).filter(Boolean))];
      const types = Array.isArray(notesData.types) ? notesData.types : [];
      const typeOptions = [...new Set(types.map((x) => x.name).filter(Boolean))];
      const dash = dashState.data || {};
      const checkin = dash.checkin || {};
      const phase = dash.phase || {};
      const today = /^\d{4}-\d{2}-\d{2}$/.test(String(dash.date || ""))
        ? dash.date
        : localDateKey();
      const todayNotes = notes.filter((n) => String(n.updated || "").slice(0, 10) === today).length;
      const needle = query.trim().toLowerCase();
      const filtered = notes.filter((n) => {
        if (subject && n.subject !== subject) return false;
        if (type && n.type !== type) return false;
        if (!needle) return true;
        const hay = `${n.title} ${n.excerpt} ${(n.tags || []).join(" ")}`.toLowerCase();
        return hay.includes(needle);
      });
      const filterActive = Boolean(subject || type || needle);

      const dayMap = new Map();
      const ensureDay = (date) => {
        if (!dayMap.has(date)) dayMap.set(date, { date, notes: [], minutes: 0, rest: false, level: 0 });
        return dayMap.get(date);
      };
      filtered.forEach((note) => {
        const date = String(note.updated || "").slice(0, 10) || "未标注日期";
        ensureDay(date).notes.push(note);
      });
      (checkin.weeks || []).flat().forEach((cell) => {
        if (!cell || !cell.date || cell.level < 0) return;
        if (cell.minutes > 0 || cell.level === 1 || cell.date === today) {
          const day = ensureDay(cell.date);
          day.minutes = Number(cell.minutes) || 0;
          day.rest = cell.level === 1;
          day.level = Number(cell.level) || 0;
        }
      });
      const groups = [...dayMap.values()]
        .filter((day) => day.notes.length || day.minutes > 0 || day.rest || day.date === today)
        .sort((a, b) => {
          const aValid = /^\d{4}-\d{2}-\d{2}$/.test(a.date);
          const bValid = /^\d{4}-\d{2}-\d{2}$/.test(b.date);
          if (aValid !== bValid) return aValid ? -1 : 1;
          return String(b.date).localeCompare(String(a.date));
        });
      groups.forEach((day) => {
        day.notes.sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || String(a.title).localeCompare(String(b.title)));
      });
      const activeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(openDate || ""))
        ? openDate
        : today;
      react.useEffect(() => { setJumpDate(activeDate); }, [activeDate]);
      const weekPad = (value) => String(value).padStart(2, "0");
      const weekAnchor = new Date(`${today}T00:00:00`);
      const weekStart = new Date(weekAnchor.getTime());
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      const weekDays = Array.from({ length: 7 }, (_, index) => {
        const dayDate = new Date(weekStart.getTime());
        dayDate.setDate(weekStart.getDate() + index);
        const key = `${dayDate.getFullYear()}-${weekPad(dayDate.getMonth() + 1)}-${weekPad(dayDate.getDate())}`;
        const entry = dayMap.get(key);
        return {
          date: key,
          weekday: "一二三四五六日"[index],
          day: dayDate.getDate(),
          minutes: entry ? Number(entry.minutes) || 0 : 0,
          notes: entry ? entry.notes.length : 0,
          rest: Boolean(entry && entry.rest),
          active: key === activeDate,
          today: key === today,
        };
      });
      const weekEnd = weekDays[weekDays.length - 1].date;
      const weekTotalMinutes = weekDays.reduce((sum, day) => sum + day.minutes, 0);
      const weekTotalNotes = weekDays.reduce((sum, day) => sum + day.notes, 0);
      const weekGoal = Number(checkin.goal) || 60;
      const weekGoalDays = weekDays.filter((day) => !day.rest).length;
      const weekHitDays = weekDays.filter((day) => !day.rest && day.minutes >= weekGoal).length;
      const weekMaxMinutes = Math.max(1, weekGoal, ...weekDays.map((day) => day.minutes));
      const copyWeekSummary = async () => {
        const lines = [
          `本周学习小结（${weekDays[0].date} ~ ${weekEnd}）`,
          `学习 ${weekTotalMinutes} 分钟 · 笔记 ${weekTotalNotes} 篇 · 达标 ${weekHitDays}/${weekGoalDays} 天（目标 ${weekGoal} 分钟/天）`,
          "",
        ];
        weekDays.forEach((day) => {
          const entry = dayMap.get(day.date);
          const noteList = entry ? entry.notes : [];
          lines.push(`- 周${day.weekday} ${day.date.slice(5)}：${day.rest ? "休息日" : `${day.minutes} 分钟`} · ${noteList.length} 篇笔记`);
          noteList.forEach((note) => {
            lines.push(`  - ${note.title}${note.subject ? `（${note.subject}）` : ""}`);
          });
        });
        if (filterActive) lines.push("", `（当前笔记筛选：${[subject, type, query.trim()].filter(Boolean).join(" / ")}；笔记清单按当前筛选统计）`);
        const ok = await copyTextToClipboard(lines.join("\n"));
        setWeekCopy(ok ? "ok" : "fail");
        window.setTimeout(() => setWeekCopy(null), 1800);
      };
      const weekStrip = h("div", { className: "cwb-week-strip" },
        h("div", { className: "cwb-week-head" },
          h("div", { className: "cwb-week-title" },
            h("b", null, "本周节奏"),
            h("span", null, `${weekDays[0].date.slice(5)} ~ ${weekEnd.slice(5)}`),
          ),
          h("div", { className: "cwb-week-stats" },
            h("span", null, `合计 ${weekTotalMinutes} 分钟`),
            h("span", null, `${weekTotalNotes} 篇笔记`),
            h("span", null, `达标 ${weekHitDays}/${weekGoalDays} 天`),
          ),
          h("button", {
            type: "button", className: `cwb-week-copy${weekCopy === "ok" ? " is-done" : ""}`,
            title: "复制本周学习分钟与笔记清单（Markdown，可直接贴进周复盘）",
            onClick: () => { void copyWeekSummary(); },
          }, weekCopy === "ok" ? "已复制本周" : weekCopy === "fail" ? "复制失败" : "复制本周小结"),
        ),
        h("div", { className: "cwb-week-days" }, weekDays.map((day) => h("button", {
          key: day.date,
          type: "button",
          className: `cwb-week-day${day.active ? " is-on" : ""}${day.today ? " is-today" : ""}${day.rest ? " is-rest" : ""}`,
          title: `${day.date} · ${day.rest ? "休息日" : `${day.minutes} 分钟`} · ${day.notes} 篇笔记`,
          "aria-pressed": day.active ? "true" : "false",
          onClick: () => pickDate(day.date),
        },
          h("span", { className: "cwb-week-wd" }, day.today ? "今" : day.weekday),
          h("span", { className: "cwb-week-bar" },
            h("i", { style: { height: `${day.minutes > 0 ? Math.max(8, Math.round(day.minutes / weekMaxMinutes * 100)) : 0}%` } })),
          h("b", { className: "cwb-week-min" }, day.rest ? "休" : (day.minutes > 0 ? day.minutes : "—")),
          h("em", { className: `cwb-week-dot${day.notes > 0 ? " has" : ""}`, title: `${day.notes} 篇笔记` }),
        ))),
        h("div", { className: "cwb-week-legend" },
          h("span", null, `柱高 = 学习分钟（满格 ${weekMaxMinutes}）`),
          h("span", null, "点某一天可在日历中定位"),
        ),
      );

      const monthKey = /^\d{4}-\d{2}$/.test(String(monthCursor || ""))
        ? monthCursor
        : today.slice(0, 7);
      const monthParts = monthKey.split("-");
      const monthYear = Number(monthParts[0]);
      const monthIndex = Number(monthParts[1]) - 1;
      const monthPrefix = `${monthParts[0]}-${monthParts[1]}`;
      const monthFirst = new Date(monthYear, monthIndex, 1);
      const monthDayCount = new Date(monthYear, monthIndex + 1, 0).getDate();
      const leadingCells = monthFirst.getDay();
      const cellCount = Math.ceil((leadingCells + monthDayCount) / 7) * 7;
      const pad2 = (value) => String(value).padStart(2, "0");
      const monthCells = [];
      for (let index = 0; index < cellCount; index += 1) {
        const date = new Date(monthYear, monthIndex, 1 - leadingCells + index);
        const key = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
        monthCells.push({
          date: key,
          day: date.getDate(),
          inMonth: date.getMonth() === monthIndex,
          lunar: date.getMonth() === monthIndex ? lunarLabel(key) : "",
          data: dayMap.get(key) || null,
        });
      }
      const weekNo = isoWeekNumber(activeDate || `${monthPrefix}-01`);

      const shiftMonth = (delta) => {
        const next = new Date(monthYear, monthIndex + delta, 1);
        const key = `${next.getFullYear()}-${pad2(next.getMonth() + 1)}`;
        setMonthCursor(key);
        setSelected(null);
        const candidates = groups
          .filter((day) => String(day.date).startsWith(key))
          .sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const target = String(today).startsWith(key)
          ? today
          : (candidates[0]?.date || `${key}-01`);
        setOpenDate(target);
      };

      const jumpToToday = () => {
        const key = String(today).slice(0, 7);
        setMonthCursor(key);
        setOpenDate(today);
        setSelected(null);
      };

      const pickDate = (date) => {
        setOpenDate(date);
        setSelected(null);
        if (String(date).slice(0, 7) !== monthKey) setMonthCursor(String(date).slice(0, 7));
      };

      const focusCalendarDay = () => {
        window.requestAnimationFrame(() => {
          const grid = calendarGridRef.current;
          const node = grid && typeof grid.querySelector === "function" ? grid.querySelector(".cwb-cal-day.is-on") : null;
          if (node && typeof node.focus === "function") node.focus({ preventScroll: true });
        });
      };

      const jumpToDate = (value) => {
        const key = String(value || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
        const parts = key.split("-").map(Number);
        const parsed = new Date(parts[0], parts[1] - 1, parts[2]);
        if (parsed.getFullYear() !== parts[0] || parsed.getMonth() !== parts[1] - 1 || parsed.getDate() !== parts[2]) return false;
        pickDate(key);
        focusCalendarDay();
        return true;
      };

      const stepActiveDate = (days) => {
        const base = /^\d{4}-\d{2}-\d{2}$/.test(activeDate) ? activeDate : today;
        const parts = base.split("-").map(Number);
        const next = new Date(parts[0], parts[1] - 1, parts[2] + days);
        const key = `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`;
        pickDate(key);
        focusCalendarDay();
      };

      const stepActiveMonth = (deltaMonths) => {
        const base = /^\d{4}-\d{2}-\d{2}$/.test(activeDate) ? activeDate : today;
        const parts = base.split("-").map(Number);
        const first = new Date(parts[0], parts[1] - 1 + deltaMonths, 1);
        const maxDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        const key = `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(Math.min(parts[2], maxDay))}`;
        pickDate(key);
        focusCalendarDay();
      };

      const onCalendarKeyDown = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          stepActiveDate(-1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          stepActiveDate(1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          stepActiveDate(-7);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          stepActiveDate(7);
        } else if (event.key === "PageUp") {
          event.preventDefault();
          stepActiveMonth(-1);
        } else if (event.key === "PageDown") {
          event.preventDefault();
          stepActiveMonth(1);
        } else if (event.key === "Home") {
          event.preventDefault();
          jumpToToday();
          focusCalendarDay();
        }
      };

      const startMonthSwipe = (event) => {
        if (event.pointerType !== "touch" && event.button !== 0) return;
        monthSwipeRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          moved: false,
        };
      };

      const moveMonthSwipe = (event) => {
        const swipe = monthSwipeRef.current;
        if (!swipe || event.pointerId !== swipe.pointerId) return;
        const dx = event.clientX - swipe.startX;
        const dy = event.clientY - swipe.startY;
        if (!swipe.moved) {
          if (Math.abs(dx) < 12) return;
          if (Math.abs(dx) <= Math.abs(dy)) return;
          swipe.moved = true;
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* 没有捕获时忽略 */ }
        }
        event.preventDefault();
      };

      const endMonthSwipe = (event) => {
        const swipe = monthSwipeRef.current;
        if (!swipe) return;
        const dx = event.clientX - swipe.startX;
        monthSwipeRef.current = null;
        if (!swipe.moved) return;
        calendarSuppressClickRef.current = true;
        window.setTimeout(() => { calendarSuppressClickRef.current = false; }, 180);
        if (dx <= -40) shiftMonth(1);
        else if (dx >= 40) shiftMonth(-1);
      };

      const cancelMonthSwipe = () => {
        monthSwipeRef.current = null;
      };

      const suppressCalendarClick = (event) => {
        if (!calendarSuppressClickRef.current) return;
        calendarSuppressClickRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      };

      const openNote = async (note) => {
        setDetailHeading(0);
        setSelected({ note, status: "loading", content: "", error: null });
        try {
          const url = new URL(`${NOTE_CONTENT_URL}?id=${encodeURIComponent(note.id)}`, document.baseURI).href;
          const res = await fetch(url, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：正文接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setSelected({
            note: { ...note, ...json },
            status: "ready",
            content: json.content || "",
            error: null,
          });
        } catch (err) {
          setSelected({
            note, status: "error", content: "",
            error: err && err.message ? err.message : String(err),
          });
        }
      };

      const importFiles = async (event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        if (!files.length) return;
        setImporting(true);
        setError(null);
        setImportMessage(null);
        let done = 0;
        const failures = [];
        for (const file of files) {
          try {
            const params = new URLSearchParams({
              name: file.name,
              subject: subject || "未分类",
            });
            const url = new URL(`${IMPORT_URL}?${params.toString()}`, document.baseURI).href;
            const res = await fetch(url, {
              method: "POST",
              credentials: "include",
              cache: "no-store",
              headers: { "content-type": file.type || "application/octet-stream" },
              body: file,
            });
            const json = await res.json().catch(() => null);
            if (!json) throw new Error(`HTTP ${res.status}：导入接口返回的不是 JSON`);
            if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
            done += 1;
          } catch (err) {
            failures.push(`${file.name}：${err && err.message ? err.message : String(err)}`);
          }
        }
        await load(true);
        setImporting(false);
        if (failures.length) {
          setError(`有 ${failures.length} 个文件未导入：${failures.slice(0, 3).join("；")}`);
          if (done) setImportMessage(`已导入 ${done} 个文件，另有 ${failures.length} 个失败。`);
        } else {
          setImportMessage(`已导入 ${done} 个文件。`);
        }
      };

      const monthCell = (cell) => {
        const day = cell.data;
        const isOpen = activeDate === cell.date;
        const isToday = cell.date === today;
        const noteCount = day?.notes.length || 0;
        const minutes = day?.minutes || 0;
        const rest = Boolean(day?.rest);
        const hasCheckin = minutes > 0 || rest;
        return h("button", {
          className: `cwb-cal-day${cell.inMonth ? "" : " is-out"}${isOpen ? " is-on" : ""}${isToday ? " is-today" : ""}`,
          type: "button",
          key: cell.date,
          title: `${cell.date} · ${noteCount} 篇 · ${minutes} 分钟${rest ? " · 休息" : ""}`,
          "aria-pressed": isOpen ? "true" : "false",
          tabIndex: isOpen ? 0 : -1,
          onClick: () => pickDate(cell.date),
        },
          h("span", { className: "cwb-cal-daynum" }, String(cell.day)),
          h("span", { className: "cwb-cal-dots" },
            noteCount ? h("i", { className: "cwb-cal-dot" }) : null,
            hasCheckin ? h("i", { className: "cwb-cal-dot is-study" }) : null,
          ),
          cell.lunar ? h("span", { className: "cwb-cal-lunar" }, cell.lunar) : null,
        );
      };

      const activeDay = groups.find((day) => day.date === activeDate) || {
        date: activeDate,
        notes: [],
        minutes: 0,
        rest: false,
      };
      const copyDaySummary = async () => {
        const lines = [
          `${dateLabel(activeDay.date)} · ${weekdayLabel(activeDay.date)}`,
          `学习 ${Number(activeDay.minutes) || 0} 分钟 · ${activeDay.notes.length} 篇笔记${activeDay.rest ? " · 休息日" : ""}`,
        ];
        if (activeDay.notes.length) {
          lines.push("");
          activeDay.notes.forEach((note) => {
            lines.push(`- ${note.title}（${note.subject || "未分类"} · ${note.type || "笔记"} · ${note.words || 0} 字）`);
          });
        }
        const ok = await copyTextToClipboard(lines.join("\n"));
        setDayCopy(ok ? "ok" : "fail");
        window.setTimeout(() => setDayCopy(null), 1800);
      };
      const dayPanel = h("div", { className: "cwb-cal-panel" },
        h("div", { className: "cwb-cal-panel-head" },
          h("b", null, dateLabel(activeDay.date)),
          h("span", null, weekdayLabel(activeDay.date)),
          h("em", null, `${activeDay.notes.length} 篇 · ${activeDay.minutes} 分钟${activeDay.rest ? " · 休息" : ""}`),
          h("button", {
            className: "cwb-mini cwb-cal-copy", type: "button",
            title: "复制这一天的学习分钟与笔记清单",
            onClick: () => { void copyDaySummary(); },
          }, dayCopy === "ok" ? "已复制" : dayCopy === "fail" ? "复制失败" : "复制当天"),
          activeDate !== today ? h("button", {
            className: "cwb-mini cwb-cal-back-today", type: "button",
            title: "回到今天并查看今天的笔记",
            onClick: jumpToToday,
          }, "回到今天") : null,
        ),
        activeDay.notes.length
          ? h("div", { className: "cwb-cal-notes" },
              activeDay.notes.map((note) => h("button", {
                className: "cwb-daily-note", type: "button", key: note.id,
                title: note.path,
                onClick: () => { void openNote(note); },
              },
                h("span", { className: "cwb-daily-note-title" }, note.title),
                h("span", { className: "cwb-daily-note-meta" },
                  h("span", null, note.subject || "未分类"),
                  h("span", null, note.type || "笔记"),
                  h("span", null, `${note.words || 0} 字`),
                ),
              )),
            )
          : h("div", { className: "cwb-cal-empty" }, activeDate === today
              ? "今天还没有笔记，写一条或休息一下。"
              : "这一天没有笔记。"),
      );

      const monthDays = groups.filter((day) => String(day.date).startsWith(`${monthKey}-`));
      const monthNoteCount = monthDays.reduce((sum, day) => sum + day.notes.length, 0);
      const monthMinutes = monthDays.reduce((sum, day) => sum + (Number(day.minutes) || 0), 0);
      const monthStudyDays = monthDays.filter((day) => day.notes.length > 0 || Number(day.minutes) > 0).length;
      const calendarNode = h("div", { className: "cwb-cal" },
        h("div", { className: "cwb-cal-head" },
          h("div", { className: "cwb-cal-month-title" },
            h("b", null, `${monthYear}年${monthIndex + 1}月`),
            h("span", null, weekNo ? `第${weekNo}周` : ""),
          ),
          h("div", { className: "cwb-cal-head-actions" },
            h("div", { className: "cwb-cal-jump", title: "输入或选择日期，直接跳到那一天" },
              h("input", {
                type: "date", className: "cwb-cal-jump-input", value: jumpDate,
                "aria-label": "选择要跳转的日期",
                onChange: (event) => {
                  const value = event.target.value;
                  setJumpDate(value);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) jumpToDate(value);
                },
                onKeyDown: (event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  if (!jumpToDate(jumpDate)) setJumpDate(activeDate);
                },
              }),
              h("button", {
                type: "button", className: "cwb-cal-jump-go",
                title: "跳到所选日期",
                disabled: !/^\d{4}-\d{2}-\d{2}$/.test(jumpDate),
                onClick: () => { if (!jumpToDate(jumpDate)) setJumpDate(activeDate); },
              }, "跳转"),
            ),
            h("button", { className: "cwb-cal-today", type: "button", onClick: jumpToToday }, "今天"),
            h("button", { type: "button", title: "上个月", "aria-label": "上个月", onClick: () => shiftMonth(-1) }, "‹"),
            h("button", { type: "button", title: "下个月", "aria-label": "下个月", onClick: () => shiftMonth(1) }, "›"),
          ),
        ),
        h("div", { className: "cwb-cal-hint" },
          h("span", { className: "cwb-cal-hint-keys" }, "方向键换日 · PgUp/PgDn 换月 · Home 回今天 · 日期框直达任意一天 · 左右滑动换月"),
          filterActive ? h("span", { className: "cwb-cal-filter-hit" }, `筛选命中 ${filtered.length} 篇`) : null,
          h("span", { className: "cwb-cal-month-stats" },
            monthStudyDays || monthNoteCount || monthMinutes
              ? `本月 ${monthStudyDays} 天有记录 · ${monthNoteCount} 篇笔记 · ${monthMinutes} 分钟`
              : "本月暂无学习记录",
          ),
        ),
        h("div", { className: "cwb-cal-weekdays" },
          WEEKDAY_NAMES.map((name) => h("span", { key: name }, name)),
        ),
        h("div", {
          className: "cwb-cal-grid",
          ref: calendarGridRef,
          role: "group",
          "aria-label": "学习月历：方向键切换日期，PageUp / PageDown 切换月份，Home 回到今天",
          onKeyDown: onCalendarKeyDown,
          onPointerDown: startMonthSwipe,
          onPointerMove: moveMonthSwipe,
          onPointerUp: endMonthSwipe,
          onPointerCancel: cancelMonthSwipe,
          onClickCapture: suppressCalendarClick,
        }, monthCells.map(monthCell)),
        dayPanel,
      );

      const detailOutline = selected && selected.status === "ready" && selected.content
        ? extractMarkdownOutline(selected.content)
        : [];
      const detailShowOutline = detailOutline.length >= 2;
      const jumpToDetailHeading = (index) => {
        setDetailHeading(index);
        const wrap = detailBodyRef.current;
        if (!wrap || typeof wrap.querySelectorAll !== "function") return;
        const nodes = wrap.querySelectorAll(".cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4");
        const target = nodes[index];
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      };
      react.useEffect(() => {
        if (!detailShowOutline) return undefined;
        const wrap = detailBodyRef.current;
        if (!wrap) return undefined;
        const scroller = wrap.closest(".cwb-board") || wrap.closest(".cwb-daily-detail");
        if (!scroller) return undefined;
        let raf = 0;
        const update = () => {
          raf = 0;
          const nodes = wrap.querySelectorAll(".cwb-md h1, .cwb-md h2, .cwb-md h3, .cwb-md h4");
          if (!nodes.length) return;
          const top = scroller.getBoundingClientRect().top;
          let current = 0;
          nodes.forEach((node, i) => {
            if (node.getBoundingClientRect().top - top <= 130) current = i;
          });
          setDetailHeading(current);
        };
        const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(update); };
        scroller.addEventListener("scroll", onScroll, { passive: true });
        update();
        return () => {
          scroller.removeEventListener("scroll", onScroll);
          if (raf) window.cancelAnimationFrame(raf);
        };
      }, [detailShowOutline, selected?.note?.id, selected?.content]);

      const selectedAttachment = selected?.note?.attachment || "";
      const selectedAttachmentKind = selected?.note?.attachment_kind || "";
      const selectedAttachmentName = selected?.note?.attachment_name || "附件";
      const selectedAssetUrl = selectedAttachment
        ? new URL(`${ASSET_URL}?path=${encodeURIComponent(selectedAttachment)}`, document.baseURI).href
        : "";
      const detail = selected ? h("div", { className: "cwb-daily-detail" },
        h("div", { className: "cwb-daily-detail-head" },
          h("button", {
            className: "cwb-mini", type: "button",
            onClick: () => setSelected(null),
          }, "← 返回学习日历"),
          h("span", { className: "cwb-card-meta" }, selected.note.subject || "未分类"),
        ),
        h("h3", null, selected.note.title || "笔记"),
        h("div", { className: "cwb-daily-detail-meta" },
          h("span", null, selected.note.type || "笔记"),
          h("span", null, selected.note.updated || ""),
          h("span", null, selected.note.path || ""),
        ),
        selected.status === "loading" ? h("div", { className: "cwb-empty" }, "正在读取正文…") : null,
        selected.status === "error" ? h("div", { className: "cwb-warn" }, selected.error || "正文读取失败") : null,
        selected.status === "ready" && selectedAssetUrl
          ? h("div", { className: "cwb-daily-attachment" },
              h("div", { className: "cwb-daily-attachment-head" },
                h("span", null, `${selectedAttachmentKind === "pdf" ? "PDF" : "图片"} · ${selectedAttachmentName}`),
                h("a", { href: selectedAssetUrl, target: "_blank", rel: "noopener noreferrer" }, "新窗口打开"),
              ),
              selectedAttachmentKind === "image"
                ? h("img", {
                    className: "cwb-daily-attachment-img",
                    src: selectedAssetUrl,
                    alt: selectedAttachmentName,
                    loading: "lazy",
                  })
                : null,
              selectedAttachmentKind === "pdf"
                ? h("iframe", {
                    className: "cwb-daily-pdf",
                    src: selectedAssetUrl,
                    title: selectedAttachmentName,
                  })
                : null,
              selectedAttachmentKind === "pdf"
                ? h("div", { className: "cwb-daily-attachment-hint" }, "若预览空白，可用上方“新窗口打开”查看 PDF。")
                : null,
            )
          : null,
        selected.status === "ready" && selected.content ? h(ReadingTools, { text: selected.content }) : null,
        detailShowOutline ? h("nav", { className: "cwb-readtoc cwb-daily-readtoc", "aria-label": "文内目录" },
          h("span", { className: "cwb-readtoc-label" }, "目录"),
          h("div", { className: "cwb-readtoc-list" },
            detailOutline.map((item, index) => h("button", {
              key: `daily-toc-${index}`, type: "button",
              className: `cwb-readtoc-item is-l${item.level}${detailHeading === index ? " is-on" : ""}`,
              title: item.text,
              "aria-current": detailHeading === index ? "true" : undefined,
              onClick: () => jumpToDetailHeading(index),
            }, item.text)),
          ),
        ) : null,
        selected.status === "ready"
          ? (selected.content
              ? h("div", { className: "cwb-md", ref: detailBodyRef, dangerouslySetInnerHTML: { __html: markdownToHtml(selected.content) } })
              : h("div", { className: "cwb-empty" }, "这篇笔记没有正文。"))
          : null,
        selected.status === "error" && selected.note.excerpt
          ? h("div", { className: "cwb-note-excerpt" }, selected.note.excerpt)
          : null,
      ) : null;

      const timelineNode = detail || (notesState.status === "loading" && !notes.length
        ? h("div", { className: "cwb-empty" }, "正在读取笔记与进度…")
        : h("div", { className: "cwb-cal-stack" }, weekStrip, calendarNode));

      const card = h(Card, {
        title: "每日学习与进度",
        meta: `${notes.length} 篇 · ${groups.length} 个学习日`,
        className: embedded ? "" : "cwb-page-dark",
        actions: embedded ? null : [h(TypeMenu, { key: "typemenu" }), ...(layoutActions(localLayout) || [])],
      },
        h(LayoutHint, { editing: embedded ? false : layoutEditing }),
        h(LayoutGroup, {
          className: "cwb-daily-layout",
          page: "daily",
          group: "main",
          editing: layoutEditing,
          resetSignal: layoutResetSignal,
        },
          h("div", {
            className: "cwb-daily-kpi-wrap",
            "data-layout-id": "kpis",
            "data-layout-label": "四个 KPI",
            "data-layout-handle": "left",
          },
            h(LayoutGroup, {
              className: "cwb-daily-kpis",
              page: "daily",
              group: "kpis",
              editing: layoutEditing,
              resetSignal: layoutResetSignal,
            },
              h("div", { className: "cwb-daily-kpi", "data-layout-id": "notes", "data-layout-label": "笔记数" },
                h("b", null, notes.length), h("span", null, "笔记")),
              h("div", { className: "cwb-daily-kpi", "data-layout-id": "days", "data-layout-label": "学习日" },
                h("b", null, groups.length), h("span", null, "有记录的学习日")),
              h("div", { className: "cwb-daily-kpi", "data-layout-id": "minutes", "data-layout-label": "今日分钟" },
                h("b", null, `${checkin.today_minutes || 0}/${checkin.goal || 60}`),
                h("span", null, `今日分钟 · ${todayNotes} 篇笔记`)),
              h("div", { className: "cwb-daily-kpi", "data-layout-id": "phase", "data-layout-label": "阶段进度" },
                h("b", null, `${phase.day || 0}/${phase.total || 0}`),
                h("span", null, phase.name ? `阶段 ${phase.id} · ${phase.name}` : "阶段进度")),
            ),
          ),
          h("div", {
            className: "cwb-daily-progress",
            "data-layout-id": "progress",
            "data-layout-label": "阶段进度条",
            "data-layout-handle": "left",
            title: `阶段进度 ${phase.pct || 0}%`,
          },
            h("i", { style: { width: `${Math.max(0, Math.min(100, Number(phase.pct) || 0))}%` } })),
          h("div", {
            className: "cwb-card-meta",
            "data-layout-id": "meta",
            "data-layout-label": "阶段摘要",
            "data-layout-handle": "left",
          },
            `第 ${phase.day || 0}/${phase.total || 0} 天 · ${phase.pct || 0}%`,
            phase.next ? ` · 下一阶段 ${phase.next.in_days} 天后` : "",
            dash.exam ? ` · 距考试 ${dash.exam.days} 天` : "",
            dash.review ? ` · 到期复习 ${dash.review.due || 0}` : "",
            dash.wrong ? ` · 到期错题 ${dash.wrong.due || 0}` : "",
          ),
          h("div", {
            className: "cwb-daily-tools",
            "data-layout-id": "tools",
            "data-layout-label": "筛选与导入",
            "data-layout-handle": "left",
          },
            h("select", {
              className: "cwb-input", value: subject,
              onChange: (event) => setSubject(event.target.value),
            },
              h("option", { value: "" }, "全部科目"),
              subjectOptions.map((name) => h("option", { value: name, key: name }, name)),
            ),
            h("select", {
              className: "cwb-input", value: type,
              onChange: (event) => setType(event.target.value),
            },
              h("option", { value: "" }, "全部类型"),
              typeOptions.map((name) => h("option", { value: name, key: name }, name)),
            ),
            h("input", {
              className: "cwb-input cwb-note-search", value: query,
              placeholder: "搜索标题 / 标签 / 摘要",
              onChange: (event) => setQuery(event.target.value),
            }),
            filterActive ? h("button", {
              className: "cwb-btn cwb-filter-clear", type: "button",
              onClick: () => { setSubject(""); setType(""); setQuery(""); },
            }, "清除筛选") : null,
            h("button", {
              className: "cwb-btn", type: "button", disabled: refreshing,
              onClick: () => { void load(true); },
            }, refreshing ? "刷新中…" : "刷新"),
            h("input", {
              ref: fileInputRef, type: "file", multiple: true,
              className: "cwb-file-input",
              accept: ".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.md,.markdown,.txt",
              onChange: importFiles,
            }),
            h("button", {
              className: "cwb-btn", type: "button", disabled: importing,
              title: "支持 PDF、图片、Markdown 和 TXT，单个文件不超过 50 MB",
              onClick: () => fileInputRef.current?.click(),
            }, importing ? "导入中…" : "导入文件"),
          ),
          h("div", {
            className: "cwb-daily-timeline",
            "data-layout-id": "timeline",
            "data-layout-label": "学习月历",
          }, timelineNode),
        ),
        error ? h("div", { className: "cwb-warn" }, error) : null,
        importMessage ? h("div", { className: "cwb-daily-import-ok" }, importMessage) : null,
        h("div", { className: "cwb-foot" },
          h("span", null, "按笔记最后更新日期归档；学习分钟来自打卡记录"),
          h("span", null, "每 60 秒自动刷新"),
        ),
      );
      return embedded
        ? card
        : h("div", { className: "cwb-board cwb-daily-board", ...typeRootAttrs(typePrefs) }, card);
    }

    function Heatmap(props) {
      const weeks = Array.isArray(props.weeks) ? props.weeks : [];
      if (!weeks.length) return h("div", { className: "cwb-empty" }, "还没有热力图数据。");
      const legend = (cls, text) => h("span", { key: cls },
        h("i", { className: cls }), text);
      return h("div", null,
        h("div", { className: "cwb-heat" },
          weeks.map((col, wi) => h("div", { className: "cwb-heat-col", key: wi },
            col.map((cell, di) => {
              const label = cell.level === -1 ? "未来"
                : cell.level === 1 ? "休息日"
                : cell.level === 0 ? "无记录"
                : `${cell.minutes} 分钟${cell.level === 3 ? "（达标）" : ""}`;
              return h("span", {
                key: di,
                className: `cwb-heat-cell lv${cell.level}`,
                title: `${cell.date} ${label}`,
              });
            }),
          )),
        ),
        h("div", { className: "cwb-heat-legend" },
          legend("", "无记录"), legend("lv1", "休息"),
          legend("lv2", "学过未达标"), legend("lv3", "达标"),
        ),
      );
    }

    function buildTutorPrompt(request) {
      const mode = request && request.mode ? request.mode : "problem";
      const text = request && request.text ? String(request.text).trim() : "";
      const item = request && request.item ? request.item : null;
      const base = [
        "请使用 socratic-tutor 技能，按「模式 F：拍题诊断与错题归档」带我。",
        "不要直接给完整答案；先让我说思路或卡点，再按七段诊断，最后归档。",
        "只处理这一道题/这一件事，不要一次铺开多章。",
        "公式用 LaTeX；结论要点名适用条件。",
      ].join("\n");
      if (mode === "photo") {
        return [
          base,
          "我接下来会在这个对话里上传题目截图。请先等我发图，不要先给答案。",
          "收到图后：先用一句话确认题目考什么；再问我“第一步会怎么做”；等我回答后再找最早出错的一步。",
          "诊断完成后，把这道题追加到 主科目的错题本 的「## 记录表」（7 列，不抄整题），并运行：",
          "python 05-工具/薄弱点.py --out 05-工具/薄弱点清单.md",
          "最后告诉我写了哪一行、薄弱点清单更新了什么。",
        ].join("\n");
      }
      if (mode === "review") {
        return [
          base,
          "现在做「复盘已有错题」，不是讲新知识。",
          "先读 主科目的错题本，并运行 python 05-工具/错题重做.py due 取今天到期的题。",
          "一次只问一道：先让我重做，不要先给答案；我答完再指出第一处错误、给一句提醒。",
          "做对后运行 python 05-工具/错题重做.py tick <序号>；做错就保留队列并补记错因。",
          "复盘结束运行 python 05-工具/薄弱点.py --out 05-工具/薄弱点清单.md，用三行话说清最该补哪章、为什么、下一步做什么。",
        ].join("\n");
      }
      if (mode === "plan") {
        return [
          "请使用 study-coach 技能，按工作台真实台账给我今天的学习安排。",
          "先运行 python 05-工具/规划.py list --json：如果没有进行中的计划（has_active=false），不要生成三件事，也不要运行动态规划.py，只告诉我先去右侧栏「学习计划」开启一个计划。",
          "有进行中计划时，读 00-规划/动态周计划.md、主科目的知识地图.md、主科目的错题本，并运行 python 05-工具/科目.py list、python 05-工具/复习调度.py due、python 05-工具/错题重做.py due。",
          "只给「进行中」计划分别三件事（复习 / 新学 / 输出），每个计划合计不超过 90 分钟，按动态周计划的分配取舍；每件事带验收标准。",
          "不要按理想六小时排，不要把长期和冲刺混成一张清单；暂停/结束/未开启的计划不要排。",
        ].join("\n");
      }
      if (mode === "explain") {
        return [
          "请使用 socratic-tutor 技能，按「模式 G：详细解析排版」处理下面这道题，适用于所有科目。",
          "先读 05-工具/详解规范.md，不要凭记忆手写 HTML。",
          "把题目整理成规范 Markdown：## 题 N：标题；### 题干；### 选项（每个选项单独一行）；### 答案；### 解题步骤（1. 2. 3. 每步独立）；### 图示；### 易错；### 考点。",
          "公式用 LaTeX；有原题图就写 ![](相对路径) 或让我补图，没有图就由脚本自动生成解题路径图，不要伪造学科示意图。",
          "把 Markdown 写到 06-笔记/详解源/<简短英文或拼音 slug>.md；如果同名文件已存在，先读再决定追加或换名，不要覆盖旧文件。",
          "然后运行：python \"D:\\学习工作台\\05-工具\\详解.py\" \"D:\\学习工作台\\06-笔记\\详解源\\<slug>.md\" --out \"D:\\学习工作台\\06-笔记\\详解\\<slug>-详解.html\" --title \"页面标题\" --subject \"科目\" --json",
          "最后只报告：生成了几题、HTML 路径、有没有缺图/缺答案；不要粘贴整页 HTML。",
          "",
          "题目 / 现有解析：",
          text || "（我还没贴题目；先问我题目、选项、答案和步骤，或让我发题目截图。）",
        ].join("\n");
      }
      if (mode === "quiz") {
        return [
          "请使用 study-coach 技能，从 05-工具/题库.md 抽 5 道当前章节的题考我。",
          "一次只发题目，不发答案；等我作答后再逐题判分。",
          "判分给三样：正确答案、错在哪一步、下次识别特征；错题按 C/M/J/A/R/T 归类。",
          "如果正确率低于 60%，停止推新章，告诉我回补哪一节。",
        ].join("\n");
      }
      if (mode === "weak" && item) {
        return [
          base,
          `现在补强「${item.chapter || "当前薄弱章"}」。当前状态：${item.status || "未知"}，错题 ${item.errors || 0} 道，主要错因 ${item.main_label || "未归类"}。`,
          "先读知识地图、错题本和该章题库，给我 7 天补强计划；第 1/3/5 天看导图 + 教材 + 5 行摘要，第 2/4/6 天做题 + 对应仿真，第 7 天混章 8 题 + 复述框架。",
          "不要一次补十章；不要替我改知识地图状态；每次只推进一层。",
        ].join("\n");
      }
      return [
        base,
        "请按这个顺序带我：先让我说思路；我只说“不会”时给一个最小入口提示；我作答后找出最早出错的一步；按 C/M/J/A/R/T 归一个主因；再做七段诊断。",
        "七段：考点 → 入口 → 标准解法（关键步骤）→ 关键变形 → 易错点 → 迁移信号 → 一道变式（先不给答案）。",
        "诊断完成后，把这道题追加到 主科目的错题本 的「## 记录表」（7 列，不抄整题），并运行：",
        "python 05-工具/薄弱点.py --out 05-工具/薄弱点清单.md",
        "最后告诉我写了哪一行、薄弱点清单更新了什么。",
        "",
        "题目 / 卡点：",
        text || "（我还没贴题目，先问我卡在哪里。）",
      ].join("\n");
    }

    function FreeLearningPanel(props) {
      const [topic, setTopic] = useState("");
      const suggestions = Array.isArray(props && props.suggestions) ? props.suggestions.filter(Boolean).slice(0, 3) : [];
      const start = (kind) => {
        const text = topic.trim();
        if (!text) return;
        if (props && typeof props.onStart === "function") props.onStart(kind, text);
      };
      return h("div", { className: "cwb-free", "data-layout-id": "free", "data-layout-label": "自由学习" },
        h("div", { className: "cwb-free-kicker" }, "FREE MODE · 自由学习"),
        h("div", { className: "cwb-free-title" }, "不排计划，先学你此刻想学的"),
        h("div", { className: "cwb-free-sub" },
          "输入一个概念、一道题或一个章节；我按「讲清 → 自测 → 留一条」带你走。",
          h("br"),
          "不自动排三件事，不催你开计划，也不改你的计划配置。",
        ),
        suggestions.length
          ? h("div", { className: "cwb-free-chips" },
            suggestions.map((item) => h("button", {
              key: item, type: "button", className: "cwb-free-chip",
              onClick: () => setTopic(item),
            }, item)),
          )
          : null,
        h("textarea", {
          className: "cwb-free-input",
          value: topic,
          onChange: (event) => setTopic(event.target.value),
          placeholder: "例：第 3 章的核心概念怎么理解 / 这道课后题卡在第一步 / 随便讲讲这个模型",
        }),
        h("div", { className: "cwb-free-actions" },
          h("button", { className: "primary", type: "button", disabled: !topic.trim(), onClick: () => start("explain") }, "讲清楚"),
          h("button", { type: "button", disabled: !topic.trim(), onClick: () => start("quiz") }, "考考我"),
          h("button", { type: "button", disabled: !topic.trim(), onClick: () => start("diagnose") }, "诊断我"),
        ),
        h("div", { className: "cwb-free-note" }, "只有你明确说「记一下 / 打卡」，才会写笔记或打卡；默认只讲、只问，不动台账。"),
      );
    }

    function padClock(value) {
      return String(value).padStart(2, "0");
    }

    function formatImmersiveDate(date) {
      const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
      return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 · 星期${weekdays[date.getDay()]}`;
    }

    function formatFocusClock(seconds) {
      const value = Math.max(0, Math.floor(Number(seconds) || 0));
      return `${padClock(Math.floor(value / 60))}:${padClock(value % 60)}`;
    }

    function immersiveDateKey(date) {
      return `${date.getFullYear()}-${padClock(date.getMonth() + 1)}-${padClock(date.getDate())}`;
    }

    function immersiveWeekday(dateKey) {
      const date = new Date(`${dateKey}T00:00:00`);
      if (Number.isNaN(date.getTime())) return "·";
      return "日一二三四五六"[date.getDay()];
    }

    function immersiveRecentDays(weeks, now) {
      const byDate = {};
      (Array.isArray(weeks) ? weeks : []).forEach((week) => {
        (Array.isArray(week) ? week : []).forEach((day) => {
          if (day && typeof day.date === "string") byDate[day.date] = day;
        });
      });
      const result = [];
      for (let offset = 6; offset >= 0; offset -= 1) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
        const key = immersiveDateKey(date);
        result.push(byDate[key] || { date: key, level: 0, minutes: 0 });
      }
      return result;
    }

    const IMMERSIVE_THEME_KEY = "dsh-control-workbench.immersive-theme.v1";
    const IMMERSIVE_AUTO_KEY = "dsh-control-workbench.immersive-auto.v1";
    const IMMERSIVE_FOCUS_KEY = "dsh-control-workbench.immersive-focus.v1";
    const IMMERSIVE_FOCUS_MIN = 1;
    const IMMERSIVE_FOCUS_MAX = 180;
    const IMMERSIVE_THEMES = [
      { id: "dusk", label: "夜航书桌" },
      { id: "paper", label: "奶油纸感" },
      { id: "mist", label: "雾蓝清晨" },
      { id: "forest", label: "晨雾森林", dynamic: true },
      { id: "sakura", label: "樱花晴空", dynamic: true },
      { id: "anime", label: "动漫晚霞", dynamic: true },
      { id: "ocean", label: "海边黄昏", dynamic: true },
      { id: "starry", label: "星河夜航", dynamic: true },
      { id: "shinkai-sky", label: "晴空列车", dynamic: true },
      { id: "shinkai-rain", label: "雨夜霓虹", dynamic: true },
      { id: "ghibli-meadow", label: "夏云原野", dynamic: true },
      { id: "ghibli-dusk", label: "风之丘", dynamic: true },
      { id: "seaside-town", label: "海街晴日", dynamic: true },
      { id: "water-train", label: "水镜列车", dynamic: true },
      { id: "aurora-snow", label: "极光雪原", dynamic: true },
      { id: "wheat-dusk", label: "麦浪黄昏", dynamic: true },
    ];
    const IMMERSIVE_DYNAMIC_IDS = IMMERSIVE_THEMES.filter((item) => item.dynamic).map((item) => item.id);
    const IMMERSIVE_AUTO_MS = 75000;
    const IMMERSIVE_PARTICLES = Array.from({ length: 32 }, (_, index) => ({
      "--x": `${(index * 37 + 7) % 100}%`,
      "--y": `${(index * 53 + 11) % 100}%`,
      "--d": `${9 + (index % 6) * 2.4}s`,
      "--delay": `${-(index % 13) * 0.9}s`,
      "--s": `${2 + (index % 4)}px`,
    }));
    const IMMERSIVE_QUOTES = [
      "把今天过好，就已经在靠近。",
      "先做这一页，再看下一章。",
      "专注不是用力，是把噪音关小。",
      "今天的这一轮，会留在明天。",
      "慢一点，也是在往前走。",
    ];

    function readImmersiveTheme() {
      try {
        const saved = window.localStorage.getItem(IMMERSIVE_THEME_KEY);
        if (IMMERSIVE_THEMES.some((item) => item.id === saved)) return saved;
      } catch {
        /* 本地存储不可用时使用默认主题 */
      }
      return "dusk";
    }

    function readImmersiveAuto() {
      try {
        return window.localStorage.getItem(IMMERSIVE_AUTO_KEY) !== "off";
      } catch {
        return true;
      }
    }

    function parseImmersiveFocus(value) {
      const minutes = Math.round(Number(value));
      if (!Number.isFinite(minutes) || minutes < IMMERSIVE_FOCUS_MIN || minutes > IMMERSIVE_FOCUS_MAX) return null;
      return minutes;
    }

    function readImmersiveFocus() {
      try {
        const saved = parseImmersiveFocus(window.localStorage.getItem(IMMERSIVE_FOCUS_KEY));
        if (saved) return saved;
      } catch {
        /* 本地存储不可用时使用默认 45 分钟 */
      }
      return 45;
    }

    function saveImmersiveFocus(minutes) {
      try {
        window.localStorage.setItem(IMMERSIVE_FOCUS_KEY, String(minutes));
      } catch {
        /* 专注时长偏好写不进去也不影响当前沉浸层 */
      }
    }

    function ImmersiveStudy({ data, onExit }) {
      const [now, setNow] = react.useState(() => new Date());
      const [idle, setIdle] = react.useState(false);
      const [theme, setTheme] = react.useState(readImmersiveTheme);
      const [autoTheme, setAutoTheme] = react.useState(readImmersiveAuto);
      const [focusTotal, setFocusTotal] = react.useState(() => readImmersiveFocus() * 60);
      const [focusLeft, setFocusLeft] = react.useState(focusTotal);
      const [focusRunning, setFocusRunning] = react.useState(false);
      const [focusDone, setFocusDone] = react.useState(false);
      const [customOpen, setCustomOpen] = react.useState(false);
      const [customDraft, setCustomDraft] = react.useState(() => String(Math.round(focusTotal / 60)));
      const [customError, setCustomError] = react.useState("");
      const onExitRef = react.useRef(onExit);
      onExitRef.current = onExit;

      react.useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(timer);
      }, []);

      react.useEffect(() => {
        try {
          window.localStorage.setItem(IMMERSIVE_THEME_KEY, theme);
        } catch {
          /* 主题偏好写不进去也不影响当前沉浸层 */
        }
      }, [theme]);

      react.useEffect(() => {
        try {
          window.localStorage.setItem(IMMERSIVE_AUTO_KEY, autoTheme ? "on" : "off");
        } catch {
          /* 自动轮换偏好写不进去也不影响当前沉浸层 */
        }
      }, [autoTheme]);

      react.useEffect(() => {
        if (!autoTheme) return undefined;
        const timer = window.setTimeout(() => {
          setTheme((current) => {
            const index = IMMERSIVE_DYNAMIC_IDS.indexOf(current);
            return IMMERSIVE_DYNAMIC_IDS[(index + 1) % IMMERSIVE_DYNAMIC_IDS.length];
          });
        }, IMMERSIVE_AUTO_MS);
        return () => window.clearTimeout(timer);
      }, [autoTheme, theme]);

      const chooseTheme = (id) => {
        setTheme(id);
        setAutoTheme(false);
      };

      react.useEffect(() => {
        let idleTimer = 0;
        const wake = () => {
          setIdle(false);
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(() => setIdle(true), 4200);
        };
        wake();
        window.addEventListener("mousemove", wake);
        window.addEventListener("pointerdown", wake);
        window.addEventListener("keydown", wake);
        return () => {
          window.clearTimeout(idleTimer);
          window.removeEventListener("mousemove", wake);
          window.removeEventListener("pointerdown", wake);
          window.removeEventListener("keydown", wake);
        };
      }, []);

      react.useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
      }, []);

      react.useEffect(() => {
        const onChange = () => {
          if (!document.fullscreenElement) onExitRef.current();
        };
        document.addEventListener("fullscreenchange", onChange);
        return () => document.removeEventListener("fullscreenchange", onChange);
      }, []);

      react.useEffect(() => {
        const onKey = (event) => {
          const tag = event.target && event.target.tagName;
          const typing = tag === "INPUT" || tag === "TEXTAREA" || !!(event.target && event.target.isContentEditable);
          if (event.key === "Escape") {
            if (typing) return;
            event.preventDefault();
            onExitRef.current();
            return;
          }
          if (typing) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            event.preventDefault();
            setAutoTheme(false);
            setTheme((current) => {
              const index = IMMERSIVE_THEMES.findIndex((item) => item.id === current);
              const step = event.key === "ArrowRight" ? 1 : -1;
              return IMMERSIVE_THEMES[(index + step + IMMERSIVE_THEMES.length) % IMMERSIVE_THEMES.length].id;
            });
            return;
          }
          if ((event.key === "t" || event.key === "T") && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            setAutoTheme((value) => !value);
            return;
          }
          if (event.key === " " && tag !== "BUTTON") {
            event.preventDefault();
            setFocusDone(false);
            setFocusLeft((value) => (value <= 0 ? focusTotal : value));
            setFocusRunning((value) => !value);
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [focusTotal]);

      react.useEffect(() => {
        if (!focusRunning) return undefined;
        const startedAt = Date.now();
        const startLeft = focusLeft;
        const timer = window.setInterval(() => {
          const remain = Math.max(0, startLeft - Math.floor((Date.now() - startedAt) / 1000));
          setFocusLeft(remain);
          if (remain <= 0) {
            setFocusRunning(false);
            setFocusDone(true);
          }
        }, 250);
        return () => window.clearInterval(timer);
      }, [focusRunning]);

      const chooseFocus = (minutes) => {
        setFocusTotal(minutes * 60);
        setFocusLeft(minutes * 60);
        setFocusRunning(false);
        setFocusDone(false);
        setCustomOpen(false);
        setCustomError("");
        saveImmersiveFocus(minutes);
      };

      const toggleCustomFocus = () => {
        setCustomDraft(String(Math.round(focusTotal / 60)));
        setCustomError("");
        setCustomOpen((value) => !value);
      };

      const applyCustomFocus = () => {
        const minutes = parseImmersiveFocus(customDraft);
        if (!minutes) {
          setCustomError(`请输入 ${IMMERSIVE_FOCUS_MIN}–${IMMERSIVE_FOCUS_MAX} 分钟`);
          return;
        }
        chooseFocus(minutes);
      };

      const onCustomKeyDown = (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          applyCustomFocus();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setCustomOpen(false);
          setCustomError("");
        }
      };

      const toggleFocus = () => {
        setFocusDone(false);
        setFocusLeft((value) => (value <= 0 ? focusTotal : value));
        setFocusRunning((value) => !value);
      };

      const resetFocus = () => {
        setFocusRunning(false);
        setFocusLeft(focusTotal);
        setFocusDone(false);
      };

      const d = data || {};
      const exam = d.exam || {};
      const phase = d.phase || {};
      const ck = d.checkin || {};
      const rv = d.review || {};
      const wrong = d.wrong || {};
      const weak = d.weak_points && Array.isArray(d.weak_points.top) ? d.weak_points.top[0] : null;
      const recentDays = immersiveRecentDays(ck.weeks, now);
      const goal = Number(ck.goal) || 60;
      const todayMinutes = Number(ck.today_minutes) || 0;
      const maxWeekMinutes = Math.max(goal, ...recentDays.map((day) => Number(day.minutes) || 0), 1);
      const weekMinutes = recentDays.reduce((sum, day) => sum + (Number(day.minutes) || 0), 0);
      const examDays = Number.isFinite(Number(exam.days))
        ? Number(exam.days)
        : (exam.date ? Math.max(0, Math.ceil((new Date(`${exam.date}T00:00:00`) - now) / 86400000)) : null);
      const focusPct = focusTotal ? Math.min(100, Math.max(0, (1 - focusLeft / focusTotal) * 100)) : 0;
      const focusMinutes = Math.round(focusTotal / 60);
      const isCustomFocus = ![25, 45, 60].includes(focusMinutes);
      const ringCircumference = 2 * Math.PI * 112;
      const ringOffset = ringCircumference * (1 - focusPct / 100);
      const phasePct = Math.max(0, Math.min(100, Number(phase.pct) || 0));
      const todayPct = Math.max(0, Math.min(100, Math.round((todayMinutes / goal) * 100)));
      const clock = `${padClock(now.getHours())}:${padClock(now.getMinutes())}`;
      const weekday = "日一二三四五六"[now.getDay()];
      const quote = IMMERSIVE_QUOTES[now.getDate() % IMMERSIVE_QUOTES.length];
      const themeMeta = IMMERSIVE_THEMES.find((item) => item.id === theme) || IMMERSIVE_THEMES[0];

      return h("div", {
        className: `cwb-imm ${idle ? "is-idle" : ""} ${focusRunning ? "is-running" : ""}`,
        "data-theme": theme,
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "沉浸学习",
      },
        h("div", { className: "cwb-imm-wall", "aria-hidden": "true" }),
        h("div", { className: "cwb-imm-scene", "aria-hidden": "true" },
          h("i", { className: "cwb-imm-sun" }),
          h("i", { className: "cwb-imm-moon" }),
          h("i", { className: "cwb-imm-cloud c1" }),
          h("i", { className: "cwb-imm-cloud c2" }),
          h("i", { className: "cwb-imm-cloud c3" }),
          h("i", { className: "cwb-imm-haze" }),
          h("i", { className: "cwb-imm-weather" }),
          h("i", { className: "cwb-imm-hill h1" }),
          h("i", { className: "cwb-imm-hill h2" }),
          h("i", { className: "cwb-imm-hill h3" }),
          h("i", { className: "cwb-imm-city" }),
          h("i", { className: "cwb-imm-sea" }),
          h("i", { className: "cwb-imm-town" }),
          h("i", { className: "cwb-imm-town2" }),
          h("i", { className: "cwb-imm-train" }),
          h("i", { className: "cwb-imm-train2" }),
          h("i", { className: "cwb-imm-bokeh" }),
          h("i", { className: "cwb-imm-foreground" }),
          h("i", { className: "cwb-imm-birds" },
            h("i"), h("i"), h("i"), h("i"),
          ),
          h("i", { className: "cwb-imm-shine" }),
          h("div", { className: "cwb-imm-particles" },
            IMMERSIVE_PARTICLES.map((style, index) => h("i", { key: index, style })),
          ),
        ),
        h("div", { className: "cwb-imm-top" },
          h("div", { className: "cwb-imm-brand" },
            h("i", { className: "cwb-imm-mark", "aria-hidden": "true" }),
            h("div", null,
              h("b", null, "DEEP STUDY"),
              h("span", null, `沉浸学习 · STUDY WITH ME · DAY ${phase.day || 0}`),
            ),
          ),
          h("div", { className: "cwb-imm-topmeta" },
            h("span", { className: "cwb-imm-live" },
              h("i", null),
              focusRunning ? "专注中" : focusDone ? "已完成" : "准备开始",
            ),
            h("span", { className: "cwb-imm-theme-now", title: "← / → 切换主题 · T 自动轮换" }, themeMeta.label),
            h("button", {
              type: "button",
              className: `cwb-imm-auto ${autoTheme ? "is-on" : ""}`,
              title: autoTheme ? "动态主题自动轮换中，点击暂停（快捷键 T）" : "点击开启动态主题自动轮换（快捷键 T）",
              "aria-label": autoTheme ? "暂停自动轮换" : "开启自动轮换",
              "aria-pressed": autoTheme,
              onClick: () => {
                const next = !autoTheme;
                setAutoTheme(next);
                if (next && !IMMERSIVE_DYNAMIC_IDS.includes(theme)) setTheme(IMMERSIVE_DYNAMIC_IDS[0]);
              },
            },
              h("i", null),
              autoTheme ? "自动" : "手动",
            ),
            h("div", { className: "cwb-imm-themes", role: "group", "aria-label": "沉浸主题" },
              IMMERSIVE_THEMES.map((item) => h("button", {
                key: item.id,
                type: "button",
                title: item.label,
                "aria-label": `主题：${item.label}`,
                className: `cwb-imm-theme ${theme === item.id ? "is-on" : ""} ${item.dynamic ? "is-dynamic" : ""}`,
                "data-theme": item.id,
                onClick: () => chooseTheme(item.id),
              })),
            ),
            h("button", { type: "button", className: "cwb-imm-exit", onClick: () => onExitRef.current() }, "退出沉浸 · Esc"),
          ),
        ),
        h("div", { className: "cwb-imm-layout" },
          h("aside", { className: "cwb-imm-side is-left" },
            h("section", { className: "cwb-imm-card cwb-imm-calendar" },
              h("div", { className: "cwb-imm-card-label" }, "TODAY"),
              h("div", { className: "cwb-imm-datebig" },
                h("b", null, padClock(now.getDate())),
                h("span", null, `${now.getMonth() + 1} 月`, h("br"), `星期${weekday}`),
              ),
              h("div", { className: "cwb-imm-year" }, `${now.getFullYear()} / ${padClock(now.getMonth() + 1)} / ${padClock(now.getDate())}`),
              h("div", { className: "cwb-imm-streak" },
                h("span", null, "连续学习"),
                h("b", null, ck.streak || 0),
                h("span", null, "天"),
              ),
              h("div", { className: "cwb-imm-calendar-foot" }, `STUDY WITH ME · DAY ${phase.day || 0}`),
            ),
            h("section", { className: "cwb-imm-card cwb-imm-phase" },
              h("div", { className: "cwb-imm-card-label" }, "PHASE"),
              h("div", { className: "cwb-imm-phase-title" },
                h("b", null, phase.id || "—"),
                h("span", null, phase.name || "阶段"),
              ),
              h("div", { className: "cwb-imm-phase-meta" },
                `DAY ${phase.day || 0} / ${phase.total || 0}${phase.total ? ` · 剩余 ${Math.max(0, (Number(phase.total) || 0) - (Number(phase.day) || 0))} 天` : ""}`,
              ),
              h("div", { className: "cwb-imm-bar" }, h("i", { style: { width: `${phasePct}%` } })),
              h("div", { className: "cwb-imm-phase-topic" }, phase.topic || "把今天过好，就已经在靠近。"),
              h("div", { className: "cwb-imm-phase-dates" }, `${phase.from || "—"} → ${phase.to || "—"}`),
              h("div", { className: "cwb-imm-nextphase" },
                h("span", null, "下一阶段"),
                h("b", null, phase.next ? `${phase.next.id || ""} ${phase.next.name || ""}`.trim() : "—"),
                h("span", null, phase.next && Number.isFinite(Number(phase.next.in_days)) ? `${phase.next.in_days} 天后` : ""),
              ),
            ),
          ),
          h("main", { className: "cwb-imm-hero" },
            h("div", { className: "cwb-imm-kicker" }, "KEEP THE RHYTHM"),
            h("div", { className: "cwb-imm-clock" },
              h("b", null, clock),
              h("span", null, padClock(now.getSeconds())),
            ),
            h("div", { className: "cwb-imm-date" }, formatImmersiveDate(now)),
            h("div", { className: "cwb-imm-focus-shell" },
              h("div", { className: "cwb-imm-ring" },
                h("svg", { viewBox: "0 0 260 260", "aria-hidden": "true" },
                  h("defs", null,
                    h("linearGradient", { id: "cwb-imm-ring-grad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" },
                      h("stop", { offset: "0%", stopColor: "var(--imm-accent)" }),
                      h("stop", { offset: "100%", stopColor: "var(--imm-accent-2)" }),
                    ),
                  ),
                  h("circle", { className: "cwb-imm-ring-track", cx: 130, cy: 130, r: 112 }),
                  h("circle", {
                    className: "cwb-imm-ring-fill",
                    cx: 130,
                    cy: 130,
                    r: 112,
                    style: {
                      stroke: "url(#cwb-imm-ring-grad)",
                      strokeDasharray: `${ringCircumference}`,
                      strokeDashoffset: `${ringOffset}`,
                    },
                  }),
                ),
                h("div", { className: "cwb-imm-ring-inner" },
                  h("span", { className: "cwb-imm-ring-label" }, focusDone ? "COMPLETE" : focusRunning ? "FOCUS" : "READY"),
                  h("b", { className: "cwb-imm-ring-time cwb-imm-focus-time" }, formatFocusClock(focusLeft)),
                  h("span", { className: "cwb-imm-ring-sub" },
                    focusDone ? "这一轮完成了，去休息一下" : focusRunning ? "先只做这一件事" : "按空格开始这一轮",
                  ),
                ),
              ),
              h("div", { className: "cwb-imm-controls" },
                h("div", { className: "cwb-imm-presets" },
                  [25, 45, 60].map((minutes) => h("button", {
                    key: minutes,
                    type: "button",
                    className: `cwb-imm-preset ${focusTotal === minutes * 60 ? "is-on" : ""}`,
                    onClick: () => chooseFocus(minutes),
                  }, `${minutes}m`)),
                  h("button", {
                    type: "button",
                    className: `cwb-imm-preset ${isCustomFocus ? "is-on" : ""}`,
                    title: `自定义专注时长（${IMMERSIVE_FOCUS_MIN}–${IMMERSIVE_FOCUS_MAX} 分钟）`,
                    "aria-expanded": customOpen,
                    onClick: toggleCustomFocus,
                  }, "自定义"),
                ),
                customOpen ? h("div", { className: "cwb-imm-custom" },
                  h("input", {
                    className: "cwb-imm-custom-input",
                    type: "number",
                    min: IMMERSIVE_FOCUS_MIN,
                    max: IMMERSIVE_FOCUS_MAX,
                    step: 5,
                    inputMode: "numeric",
                    value: customDraft,
                    autoFocus: true,
                    "aria-label": `自定义专注分钟数，${IMMERSIVE_FOCUS_MIN} 到 ${IMMERSIVE_FOCUS_MAX} 分钟`,
                    onChange: (event) => {
                      setCustomDraft(event.target.value);
                      setCustomError("");
                    },
                    onKeyDown: onCustomKeyDown,
                  }),
                  h("span", { className: "cwb-imm-custom-unit" }, "分钟"),
                  h("button", { type: "button", className: "cwb-imm-custom-ok", onClick: applyCustomFocus }, "应用"),
                  h("button", {
                    type: "button",
                    className: "cwb-imm-custom-cancel",
                    onClick: () => { setCustomOpen(false); setCustomError(""); },
                  }, "取消"),
                  customError ? h("span", { className: "cwb-imm-custom-error" }, customError) : null,
                ) : null,
                h("button", { type: "button", className: "cwb-imm-primary", onClick: toggleFocus },
                  focusRunning ? "暂停" : focusLeft <= 0 ? "再来一轮" : "开始专注",
                ),
                h("button", { type: "button", className: "cwb-imm-ghost", onClick: resetFocus }, "重置"),
              ),
            ),
            h("div", { className: "cwb-imm-quote" }, quote),
          ),
          h("aside", { className: "cwb-imm-side is-right" },
            h("section", { className: "cwb-imm-card cwb-imm-today" },
              h("div", { className: "cwb-imm-card-label" }, "TODAY FOCUS"),
              h("div", { className: "cwb-imm-today-num" },
                h("b", null, todayMinutes),
                h("span", null, `/ ${goal} min`),
              ),
              h("div", { className: "cwb-imm-bar" }, h("i", { style: { width: `${todayPct}%` } })),
              h("div", { className: "cwb-imm-today-foot" },
                h("span", null, `连续 ${ck.streak || 0} 天`),
                h("span", null, `复习 ${rv.due || 0} · 错题 ${wrong.due || 0}`),
              ),
              h("div", { className: "cwb-imm-weektotal" },
                h("span", null, "近 7 天"),
                h("b", null, `${weekMinutes} / ${goal * 7} min`),
              ),
              h("div", { className: "cwb-imm-weekbars" },
                recentDays.map((day) => {
                  const minutes = Number(day.minutes) || 0;
                  const height = minutes > 0 ? Math.max(12, Math.round((minutes / maxWeekMinutes) * 100)) : 4;
                  return h("div", {
                    key: day.date,
                    className: `cwb-imm-bar-col ${minutes > 0 ? "has-data" : ""} ${day.date === d.date ? "is-today" : ""}`,
                    title: `${day.date} · ${minutes} 分钟`,
                  },
                    h("i", { style: { height: `${height}%` } }),
                    h("span", null, immersiveWeekday(day.date)),
                  );
                }),
              ),
            ),
            h("section", { className: "cwb-imm-card cwb-imm-exam-card" },
              h("div", { className: "cwb-imm-card-label" }, "EXAM COUNTDOWN"),
              h("div", { className: "cwb-imm-exam-big" },
                h("b", null, examDays === null ? "—" : examDays),
                h("span", null, "DAYS"),
              ),
              h("div", { className: "cwb-imm-exam-date" }, `${exam.date || "未设置日期"} · 考试`),
            ),
            h("section", { className: "cwb-imm-card cwb-imm-next" },
              h("div", { className: "cwb-imm-card-label" }, "NEXT UP"),
              h("div", { className: "cwb-imm-next-title" }, weak ? weak.name : "从这一轮专注开始"),
              h("div", { className: "cwb-imm-next-action" },
                weak ? `${weak.status || "待学"} · ${weak.action || "先看导图，再做基础题"}` : `按下空格，先做 ${focusMinutes} 分钟。`,
              ),
            ),
          ),
        ),
        h("div", { className: "cwb-imm-hint" }, "空格 开始 / 暂停 · ← / → 切换主题 · T 自动轮换 · Esc 退出 · 自定义 1–180 分钟 · 鼠标移动唤出信息"),
      );
    }


    function NeonCharts(props) {
      const d = (props && props.data) || {};
      const [chartRange, setChartRange] = react.useState("7d");
      const ck = d.checkin || {};
      const rv = d.review || {};
      const wr = d.wrong || {};
      const ph = d.phase || {};
      const longSubs = d.subjects && Array.isArray(d.subjects.long) ? d.subjects.long : [];
      const sprintSubs = d.subjects && Array.isArray(d.subjects.sprint) ? d.subjects.sprint : [];
      const num = (value) => { const n = Number(value); return Number.isFinite(n) ? n : 0; };
      const clampPct = (value) => Math.max(0, Math.min(100, Math.round(num(value))));
      const phasePct = clampPct(ph.pct);
      const todayPct = clampPct(ck.day_pct);
      const reviewPct = num(rv.total) > 0 ? clampPct(num(rv.mastered) / num(rv.total) * 100) : 0;
      const wrongPct = num(wr.total) > 0 ? clampPct(num(wr.passed) / num(wr.total) * 100) : 0;
      const ringToneColors = { violet: ["#8b5cf6", "#00e5ff"], cyan: ["#00e5ff", "#8b5cf6"], magenta: ["#ff2bd6", "#ffbe6b"], lime: ["#c8ff4d", "#00e5ff"] };
      const ringR = 31;
      const ringCirc = 2 * Math.PI * ringR;
      const rings = [
        { key: "phase", label: "阶段进度", en: "PHASE", tone: "violet", pct: phasePct, value: `${phasePct}%`, sub: ph.id ? `${ph.id} ${ph.name || ""} · ${num(ph.day)}/${num(ph.total)} 天` : "阶段未知", empty: false },
        { key: "today", label: "今日目标", en: "TODAY", tone: "cyan", pct: todayPct, value: `${todayPct}%`, sub: `${num(ck.today_minutes)} / ${num(ck.goal) || 60} 分钟`, empty: false },
        { key: "review", label: "复习掌握", en: "REVIEW", tone: "magenta", pct: reviewPct, value: num(rv.total) > 0 ? `${reviewPct}%` : "—", sub: num(rv.total) > 0 ? `${num(rv.mastered)} / ${num(rv.total)} 项` : "暂无复习项", empty: num(rv.total) <= 0 },
        { key: "wrong", label: "错题过关", en: "ERRORS", tone: "lime", pct: wrongPct, value: num(wr.total) > 0 ? `${wrongPct}%` : "—", sub: num(wr.total) > 0 ? `${num(wr.passed)} / ${num(wr.total)} 道` : "暂无错题记录", empty: num(wr.total) <= 0 },
      ];
      const weekNames = ["日", "一", "二", "三", "四", "五", "六"];
      const rawWeeks = Array.isArray(ck.weeks) ? ck.weeks.filter((w) => Array.isArray(w)) : [];
      const rawLastWeek = rawWeeks.length ? rawWeeks[rawWeeks.length - 1] : [];
      const week = Array.isArray(rawLastWeek) ? rawLastWeek.slice(0, 7) : [];
      const flatDays = [];
      rawWeeks.forEach((w) => w.forEach((item) => { if (item && item.date) flatDays.push(item); }));
      const last7 = flatDays.slice(-7);
      const last4Weeks = rawWeeks.slice(-4).map((w, idx) => {
        const valid = w.filter((item) => item && item.date);
        const total = valid.reduce((sum, item) => sum + num(item.minutes), 0);
        const firstDate = valid.length ? String(valid[0].date) : "";
        const lastDate = valid.length ? String(valid[valid.length - 1].date) : "";
        let label = `第 ${rawWeeks.length - Math.min(4, rawWeeks.length) + idx + 1} 周`;
        if (firstDate) {
          const dt = new Date(`${firstDate}T00:00:00`);
          if (!Number.isNaN(dt.getTime())) label = `${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")} 周`;
        }
        return { date: firstDate || `week-${idx}`, label, minutes: total, rangeText: firstDate ? `${firstDate.slice(5)} ~ ${lastDate.slice(5)}` : "—" };
      });
      const dayLabel = (dateText) => {
        if (!dateText) return "—";
        const dt = new Date(`${dateText}T00:00:00`);
        if (Number.isNaN(dt.getTime())) return String(dateText).slice(5);
        return `周${weekNames[dt.getDay()]} ${String(dateText).slice(8, 10)}`;
      };
      const goal = Math.max(1, num(ck.goal) || 60);
      const isFourWeek = chartRange === "4w";
      const chartItems = isFourWeek
        ? last4Weeks.map((w) => ({ key: w.date, label: w.label, minutes: w.minutes, title: `${w.rangeText} · 合计 ${w.minutes} 分钟` }))
        : (last7.length ? last7 : week).map((item) => ({ key: item.date, label: dayLabel(item.date), minutes: num(item.minutes), title: `${item.date} · ${num(item.minutes)} 分钟` }));
      const chartTotal = chartItems.reduce((sum, item) => sum + item.minutes, 0);
      const chartPeak = chartItems.length ? Math.max(...chartItems.map((item) => item.minutes)) : 0;
      const chartGoal = isFourWeek ? goal * 7 : goal;
      const axisMax = Math.max(chartGoal, chartPeak, 1);
      const goalLinePct = Math.max(0, Math.min(100, chartGoal / axisMax * 100));
      const chartHit = chartItems.filter((item) => item.minutes >= chartGoal).length;
      const chartEmpty = chartItems.length === 0;
      const chartUnit = isFourWeek ? `分钟 / ${chartItems.length} 周` : `分钟 / ${chartItems.length} 天`;
      const chartLead = isFourWeek ? `近 ${chartItems.length} 周` : "近 7 天";
      const chartAria = isFourWeek ? `近 ${chartItems.length} 周每周学习分钟柱状图，合计 ${chartTotal} 分钟` : `近 ${chartItems.length} 天学习分钟柱状图，合计 ${chartTotal} 分钟`;
      const chartPeakUnit = isFourWeek ? "单周峰值" : "单日峰值";
      const donutColors = ["#00e5ff", "#ff2bd6", "#8b5cf6", "#c8ff4d", "#ffbe6b"];
      const longTargetTotal = longSubs.reduce((sum, s) => sum + num(s && s.hours_per_week), 0);
      let donutCursor = 0;
      const donutSegments = longSubs.map((s, idx) => {
        const hours = num(s.hours_per_week);
        const frac = longTargetTotal > 0 ? hours / longTargetTotal : 0;
        const startFrac = donutCursor;
        donutCursor += frac;
        return { name: s.name || "未命名科目", hours, pct: longTargetTotal > 0 ? Math.round(hours / longTargetTotal * 100) : 0, paused: Boolean(s.paused), color: donutColors[idx % donutColors.length], startFrac, frac };
      });
      const donutGap = donutSegments.length > 1 ? 0.9 : 0;
      const totalHoursText = Number.isInteger(longTargetTotal) ? String(longTargetTotal) : longTargetTotal.toFixed(1);
      const allLongPaused = longSubs.length > 0 && longSubs.every((s) => s.paused);
      const targetMax = Math.max(1, ...longSubs.map((s) => num(s && s.hours_per_week)));
      const longRows = longSubs.map((s) => {
        const target = num(s.hours_per_week);
        const actual = num(s.hours_week);
        const targetPct = Math.max(0, Math.min(100, target / targetMax * 100));
        const actualPct = Math.max(0, Math.min(100, actual / targetMax * 100));
        return h("div", { className: `cwb-neon-hrow${s.paused ? " is-paused" : ""}`, key: `neon-long-${s.name}` },
          h("div", { className: "cwb-neon-hrow-head" },
            h("b", null, s.name || "未命名科目"),
            h("span", { className: "cwb-neon-hrow-meta" }, `${s.paused ? "已暂停 · " : ""}目标 ${target}h · 本周 ${actual.toFixed(1)}h`),
          ),
          h("div", { className: "cwb-neon-track", title: `${s.name || "科目"}：本周 ${actual.toFixed(1)} 小时 / 目标 ${target} 小时` },
            h("div", { className: "cwb-neon-track-target", style: { width: `${targetPct}%` } }),
            h("div", { className: "cwb-neon-track-actual", style: { width: `${actualPct}%` } }),
          ),
        );
      });
      const sprintRows = sprintSubs.map((s) => {
        const pct = clampPct(s.pct);
        return h("div", { className: `cwb-neon-hrow cwb-neon-sprint${s.paused ? " is-paused" : ""}`, key: `neon-sprint-${s.name}` },
          h("div", { className: "cwb-neon-hrow-head" },
            h("b", null, s.name || "未命名冲刺"),
            h("span", { className: "cwb-neon-hrow-meta" }, `${s.state || "未设置"} · ${num(s.done)}/${num(s.total)} ${s.unit || ""} · ${pct}%`),
          ),
          h("div", { className: "cwb-neon-track", title: `${s.name || "冲刺"}：${num(s.done)}/${num(s.total)} ${s.unit || ""}` },
            h("div", { className: "cwb-neon-track-target is-full", style: { width: "100%" } }),
            h("div", { className: "cwb-neon-track-actual", style: { width: `${pct}%` } }),
          ),
        );
      });
      const weekEmpty = week.length === 0;
      return h("section", { className: "cwb-viz", "aria-label": "赛博数据舱：学习图表" },
        h("div", { className: "cwb-viz-head" },
          h("div", null,
            h("div", { className: "cwb-viz-kicker" }, h("i", { className: "cwb-viz-dot", "aria-hidden": "true" }), "NEON STUDY PULSE // DATA DECK"),
            h("h2", { className: "cwb-viz-title" }, "赛博数据舱"),
            h("p", { className: "cwb-viz-sub" }, "把阶段、打卡、复习与科目进度做成一眼能看懂的霓虹图表；支持 7 天 / 4 周切换与科目目标配比，数字全部来自真实台账，没有记录就显示 0 / 暂无。"),
          ),
          h("div", { className: "cwb-viz-badge" }, h("span", null, "SNAPSHOT"), h("b", null, "只读快照")),
        ),
        h("div", { className: "cwb-neon-rings" },
          rings.map((r) => {
            const tone = ringToneColors[r.tone] || ringToneColors.cyan;
            const gradId = `cwb-ring-grad-${r.key}`;
            const pct = Math.max(0, Math.min(100, num(r.pct)));
            const angle = (-90 + pct * 3.6) * Math.PI / 180;
            const dotX = 42 + ringR * Math.cos(angle);
            const dotY = 42 + ringR * Math.sin(angle);
            return h("div", { className: `cwb-neon-ring-card${r.empty ? " is-empty" : ""}`, "data-tone": r.tone, key: r.key },
              h("div", { className: "cwb-neon-ring", style: { "--pct": String(pct) }, role: "img", "aria-label": `${r.label} ${r.value}，${r.sub}` },
                h("svg", { className: "cwb-neon-ring-svg", viewBox: "0 0 84 84", "aria-hidden": "true" },
                  h("defs", null,
                    h("linearGradient", { id: gradId, x1: "0%", y1: "0%", x2: "100%", y2: "100%" },
                      h("stop", { offset: "0%", stopColor: tone[0] }),
                      h("stop", { offset: "100%", stopColor: tone[1] }),
                    ),
                  ),
                  h("circle", { className: "cwb-neon-ring-orbit", cx: 42, cy: 42, r: 37, fill: "none", strokeWidth: 1 }),
                  h("circle", { className: "cwb-neon-ring-inner", cx: 42, cy: 42, r: 22, fill: "none", strokeWidth: 1 }),
                  h("circle", { className: "cwb-neon-ring-track", cx: 42, cy: 42, r: ringR, fill: "none", strokeWidth: 6 }),
                  pct > 0 ? h("circle", {
                    className: "cwb-neon-ring-arc", cx: 42, cy: 42, r: ringR, fill: "none",
                    stroke: `url(#${gradId})`, strokeWidth: 6, strokeLinecap: pct >= 100 ? "butt" : "round",
                    strokeDasharray: `${ringCirc.toFixed(2)} ${ringCirc.toFixed(2)}`,
                    strokeDashoffset: (ringCirc * (1 - pct / 100)).toFixed(2),
                    transform: "rotate(-90 42 42)",
                  }) : null,
                  pct > 0 && pct < 100 ? h("circle", { className: "cwb-neon-ring-dot", cx: dotX.toFixed(2), cy: dotY.toFixed(2), r: 2.1, fill: "#ffffff" }) : null,
                ),
                h("div", { className: "cwb-neon-ring-center" }, h("b", null, r.value), h("small", null, r.en)),
              ),
              h("div", { className: "cwb-neon-ring-meta" }, h("b", null, r.label), h("span", null, r.sub)),
            );
          }),
        ),
        h("div", { className: "cwb-viz-grid" },
          h("div", { className: "cwb-neon-card cwb-neon-bars-card" },
            h("div", { className: "cwb-neon-card-head" },
              h("div", null,
                h("span", { className: "cwb-neon-eyebrow" }, "ACTIVITY PULSE // 学习分钟"),
                h("h3", null, "学习时长柱状图"),
              ),
              h("div", { className: "cwb-neon-bars-head-right" },
                h("div", { className: "cwb-neon-big" }, h("b", null, String(chartTotal)), h("small", null, chartUnit)),
                h("div", { className: "cwb-neon-range", role: "group", "aria-label": "柱状图时间范围" },
                  h("button", { type: "button", className: chartRange === "7d" ? "is-on" : "", "aria-pressed": chartRange === "7d", onClick: () => setChartRange("7d") }, "7 天"),
                  h("button", { type: "button", className: chartRange === "4w" ? "is-on" : "", "aria-pressed": chartRange === "4w", onClick: () => setChartRange("4w") }, "4 周"),
                ),
              ),
            ),
            chartEmpty
              ? h("div", { className: "cwb-neon-empty" }, "周表暂无日期数据；先运行一次看板数据脚本。")
              : h("div", { className: "cwb-neon-plot" },
                h("div", { className: "cwb-neon-plot-area" },
                  h("div", { className: "cwb-neon-grid", "aria-hidden": "true" }),
                  h("div", { className: "cwb-neon-goal", style: { bottom: `${goalLinePct}%` } }, h("span", null, `${isFourWeek ? "周目标" : "目标"} ${chartGoal}m`)),
                  h("div", { className: "cwb-neon-bars", role: "img", "aria-label": chartAria },
                    chartItems.map((item, idx) => {
                      const heightPct = Math.max(0, Math.min(100, item.minutes / axisMax * 100));
                      return h("div", { className: `cwb-neon-col${item.minutes <= 0 ? " is-zero" : ""}`, key: item.key || `col-${idx}`, title: item.title },
                        h("div", { className: "cwb-neon-col-bar", style: { "--h": `${heightPct}%` } },
                          h("span", { className: "cwb-neon-col-val" }, String(item.minutes)),
                        ),
                      );
                    }),
                  ),
                ),
                h("div", { className: "cwb-neon-axis", "aria-hidden": "true" },
                  chartItems.map((item, idx) => h("span", { key: item.key || `axis-${idx}` }, item.label)),
                ),
              ),
            chartTotal <= 0 && !chartEmpty
              ? h("div", { className: "cwb-neon-note" }, `${chartLead}暂无学习分钟记录：柱体按 0 显示，打卡后自动更新。`)
              : h("div", { className: "cwb-neon-legend" },
                h("span", null, h("i", { className: "cwb-neon-swatch is-actual" }), "实际分钟"),
                h("span", null, h("i", { className: "cwb-neon-swatch is-goal" }), `${isFourWeek ? "周目标" : "每日目标"} ${chartGoal} 分钟`),
                h("span", null, `${chartPeakUnit} ${chartPeak} 分钟`),
                h("span", null, `达标 ${chartHit} ${isFourWeek ? "周" : "天"}`),
              ),
          ),
          h("div", { className: "cwb-neon-card cwb-neon-subjects-card" },
            h("div", { className: "cwb-neon-card-head" },
              h("div", null,
                h("span", { className: "cwb-neon-eyebrow" }, "SUBJECT LOAD // 科目配比"),
                h("h3", null, "科目周时长与冲刺进度"),
              ),
              h("span", { className: "cwb-neon-count" }, `${longSubs.length} 长期 · ${sprintSubs.length} 冲刺`),
            ),
            longRows.length || sprintRows.length
              ? h("div", { className: "cwb-neon-hrows" },
                longRows.length
                  ? h("div", { className: "cwb-neon-group" }, h("div", { className: "cwb-neon-group-title" }, "长期科目 · 目标 vs 本周"), longRows)
                  : null,
                sprintRows.length
                  ? h("div", { className: "cwb-neon-group" }, h("div", { className: "cwb-neon-group-title" }, "冲刺科目 · 完成进度"), sprintRows)
                  : null,
              )
              : h("div", { className: "cwb-neon-empty" }, "还没有配置长期或冲刺科目。"),
            longRows.length
              ? h("div", { className: "cwb-neon-legend" },
                h("span", null, h("i", { className: "cwb-neon-swatch is-target" }), "周目标时长"),
                h("span", null, h("i", { className: "cwb-neon-swatch is-actual" }), "本周已完成"),
              )
              : null,
          ),
          h("div", { className: "cwb-neon-card cwb-neon-donut-card" },
            h("div", { className: "cwb-neon-card-head" },
              h("div", null,
                h("span", { className: "cwb-neon-eyebrow" }, "SUBJECT MIX // 周目标配比"),
                h("h3", null, "科目目标占比"),
              ),
              h("span", { className: "cwb-neon-count" }, `${longSubs.length} 门长期`),
            ),
            longTargetTotal > 0
              ? h("div", { className: "cwb-neon-donut-body" },
                h("div", { className: "cwb-neon-donut-wrap", role: "img", "aria-label": `长期科目周目标配比：${donutSegments.map((seg) => `${seg.name} ${seg.pct}%`).join("，")}` },
                  h("svg", { className: "cwb-neon-donut-svg", viewBox: "0 0 164 164", "aria-hidden": "true" },
                    h("circle", { className: "cwb-neon-donut-orbit", cx: 82, cy: 82, r: 75, fill: "none", strokeWidth: 1 }),
                    h("circle", { className: "cwb-neon-donut-track", cx: 82, cy: 82, r: 58, fill: "none", strokeWidth: 18 }),
                    h("g", { transform: "rotate(-90 82 82)" },
                      donutSegments.map((seg) => {
                        if (seg.frac <= 0) return null;
                        const dash = Math.max(0.35, seg.frac * 100 - donutGap);
                        return h("circle", {
                          key: `donut-seg-${seg.name}`,
                          className: `cwb-neon-donut-seg${seg.paused ? " is-paused" : ""}`,
                          cx: 82, cy: 82, r: 58, fill: "none", stroke: seg.color, strokeWidth: 18,
                          pathLength: 100,
                          strokeDasharray: `${dash.toFixed(2)} ${(100 - dash).toFixed(2)}`,
                          strokeDashoffset: (-seg.startFrac * 100).toFixed(2),
                        });
                      }),
                    ),
                  ),
                  h("div", { className: "cwb-neon-donut-center" }, h("b", null, `${totalHoursText}h`), h("small", null, "周目标")),
                ),
                h("div", { className: "cwb-neon-donut-legend" },
                  donutSegments.map((seg) => h("div", { className: `cwb-neon-donut-item${seg.paused ? " is-paused" : ""}`, key: `donut-${seg.name}`, title: `${seg.name}：周目标 ${seg.hours}h${seg.paused ? " · 已暂停" : ""}` },
                    h("div", { className: "cwb-neon-donut-item-top" },
                      h("span", { className: "cwb-neon-donut-dot", style: { "--seg": seg.color }, "aria-hidden": "true" }),
                      h("b", null, seg.name),
                      h("span", { className: "cwb-neon-donut-val" }, `${seg.hours}h · ${seg.pct}%`),
                    ),
                    h("div", { className: "cwb-neon-donut-item-bar", "aria-hidden": "true" },
                      h("span", { className: "cwb-neon-donut-fill", style: { width: `${seg.pct}%`, "--seg": seg.color } }),
                    ),
                  )),
                ),
              )
              : h("div", { className: "cwb-neon-empty" }, "尚未配置长期科目的周目标时长。"),
            allLongPaused ? h("div", { className: "cwb-neon-note" }, "长期科目均已暂停：配比仅反映周目标配置，不代表实际投入。") : null,
            h("div", { className: "cwb-neon-donut-foot" }, "按周目标时长拆分 · 实际投入见相邻条形图"),
          ),
        ),
        h("div", { className: "cwb-viz-foot" },
          h("span", null, `数据源：看板数据.json · 阶段 ${ph.id || "—"} · 累计学习日 ${num(ck.days_total)} 天 · 复习项 ${num(rv.total)} · 错题 ${num(wr.total)}`),
          h("span", null, "只读展示，不改任何台账或计划"),
        ),
      );
    }

    function Dashboard(props) {
      const [state, setState] = react.useState({ status: "loading", data: null, error: null });
      const [refreshing, setRefreshing] = react.useState(false);
      const [editor, setEditor] = react.useState(null);
      const [draft, setDraft] = react.useState(() => blankSubjectDraft("long"));
      const [savingSubject, setSavingSubject] = react.useState(false);
      const [subjectError, setSubjectError] = react.useState(null);
      const [subjectMessage, setSubjectMessage] = react.useState(null);
      const [savingLedger, setSavingLedger] = react.useState(false);
      const [ledgerError, setLedgerError] = react.useState(null);
      const [ledgerMessage, setLedgerMessage] = react.useState(null);
      const [wrongBookOpen, setWrongBookOpen] = react.useState(false);
      const [wrongBookEdit, setWrongBookEdit] = react.useState(false);
      const [tutorText, setTutorText] = react.useState("");
      const [immersive, setImmersive] = react.useState(false);
      const [learnMode, setLearnMode] = react.useState("plan");
      const [modeBusy, setModeBusy] = react.useState(false);
      const [modeError, setModeError] = react.useState(null);
      const layout = useLayoutMode();
      const [typePrefs, setTypePrefs] = useTypePrefs();
      const [briefState, setBriefState] = react.useState(null);
      const [paletteOpen, setPaletteOpen] = react.useState(false);
      const [shortcutsOpen, setShortcutsOpen] = react.useState(false);
      const quickNavRef = react.useRef(null);
      const [quickNavActive, setQuickNavActive] = react.useState("hero");
      const [quickScrollPct, setQuickScrollPct] = react.useState(0);
      react.useEffect(() => {
        const onKey = (event) => {
          if ((event.ctrlKey || event.metaKey) && !event.altKey && String(event.key).toLowerCase() === "k") {
            if (event.repeat) return;
            const target = event.target;
            const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
            const typing = Boolean(target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select"));
            const insidePalette = Boolean(target && typeof target.closest === "function" && target.closest(".cwb-cmdk"));
            if (typing && !insidePalette) return;
            if (document.querySelector(".cwb-note-dialog-mask") || document.querySelector(".cwb-imm")) return;
            event.preventDefault();
            setPaletteOpen((value) => !value);
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);
      react.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== "?" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toLowerCase() : "";
          if (target && (target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select")) return;
          if (document.querySelector(".cwb-note-dialog-mask") || document.querySelector(".cwb-imm") || document.querySelector(".cwb-video-modal") || document.querySelector(".cwb-rl-detail") || document.querySelector(".cwb-cmdk")) return;
          event.preventDefault();
          setShortcutsOpen((value) => !value);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);
      react.useEffect(() => {
        if (layout.editing || state.status !== "ready") return undefined;
        const nav = quickNavRef.current;
        const board = nav && typeof nav.closest === "function" ? nav.closest(".cwb-board") : null;
        if (!nav || !board) return undefined;
        let raf = 0;
        const measure = () => {
          raf = 0;
          const max = Math.max(1, board.scrollHeight - board.clientHeight);
          setQuickScrollPct(Math.max(0, Math.min(100, Math.round(board.scrollTop / max * 100))));
          const boardTop = board.getBoundingClientRect().top;
          const probe = board.scrollTop + Math.min(120, board.clientHeight * 0.28);
          const chips = nav.querySelectorAll(".cwb-quicknav-chip[data-target]");
          let current = chips.length ? chips[0].getAttribute("data-target") || "hero" : "hero";
          chips.forEach((chip) => {
            const id = chip.getAttribute("data-target");
            const node = board.querySelector(`[data-layout-id="${id}"]`);
            if (!node) return;
            const top = node.getBoundingClientRect().top - boardTop + board.scrollTop;
            if (top <= probe) current = id;
          });
          if (board.scrollTop + board.clientHeight >= board.scrollHeight - 6 && chips.length) {
            current = chips[chips.length - 1].getAttribute("data-target") || current;
          }
          setQuickNavActive(current);
        };
        const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(measure); };
        measure();
        board.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
          if (raf) window.cancelAnimationFrame(raf);
          board.removeEventListener("scroll", onScroll);
          window.removeEventListener("resize", onScroll);
        };
      }, [layout.editing, state.status, learnMode]);
      const exitImmersive = react.useCallback(() => {
        setImmersive(false);
        const leaveFullscreen = () => {
          try {
            if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
              const request = document.exitFullscreen();
              if (request && typeof request.catch === "function") request.catch(() => {});
            }
          } catch {
            /* 退出全屏失败不影响关闭覆盖层 */
          }
        };
        leaveFullscreen();
        // requestFullscreen 可能还在异步生效；稍后补两次，避免“看板关了但窗口仍全屏”。
        window.setTimeout(() => { if (!document.querySelector(".cwb-imm")) leaveFullscreen(); }, 120);
        window.setTimeout(() => { if (!document.querySelector(".cwb-imm")) leaveFullscreen(); }, 700);
      }, []);

      const load = react.useCallback(async (force) => {
        if (force) setRefreshing(true);
        try {
          const url = new URL(DASH_URL + (force ? "?refresh=1" : ""), document.baseURI).href;
          const res = await fetch(url, { credentials: "include", cache: "no-store" });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：看板数据不是 JSON`);
          if (json.ok === false) {
            setState((prev) => ({ status: prev.data ? "ready" : "error", data: prev.data, error: json.error || "读取看板数据失败" }));
          } else {
            setState({ status: "ready", data: json, error: json.error || null });
          }
        } catch (error) {
          setState((prev) => ({
            status: prev.data ? "ready" : "error",
            data: prev.data,
            error: error && error.message ? error.message : String(error),
          }));
        } finally {
          if (force) setRefreshing(false);
        }
      }, []);

      const loadMode = react.useCallback(async () => {
        try {
          const res = await fetch(new URL(MODE_URL, document.baseURI).href, {
            credentials: "include",
            cache: "no-store",
          });
          const json = await res.json().catch(() => null);
          if (json && (json.mode === "plan" || json.mode === "free")) setLearnMode(json.mode);
        } catch {
          /* 老版本插件没有 mode 路由时保持计划模式 */
        }
      }, []);

      react.useEffect(() => { void loadMode(); }, [loadMode]);

      const switchMode = react.useCallback(async (next) => {
        if (next === learnMode || modeBusy) return;
        setModeBusy(true);
        setModeError(null);
        try {
          const res = await fetch(new URL(MODE_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mode: next }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || (json && json.ok === false)) {
            throw new Error((json && json.error) || `HTTP ${res.status}`);
          }
          setLearnMode(json && json.mode === "free" ? "free" : "plan");
        } catch (error) {
          setModeError(error && error.message ? error.message : String(error));
        } finally {
          setModeBusy(false);
        }
      }, [learnMode, modeBusy]);

      const submitSubject = react.useCallback(async (payload) => {
        setSavingSubject(true);
        setSubjectError(null);
        setSubjectMessage(null);
        try {
          const res = await fetch(new URL(SUBJECT_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：科目接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setSubjectMessage(json.message || "已保存");
          setEditor(null);
          await load(true);
          return true;
        } catch (error) {
          setSubjectError(error && error.message ? error.message : String(error));
          return false;
        } finally {
          setSavingSubject(false);
        }
      }, [load]);

      const deleteLedger = react.useCallback(async (kind, payload, label) => {
        const question = kind === "wrong"
          ? `删除错题「${label}」？只删错题本里的这一行和它的复习进度，不删知识地图状态。`
          : `删除复习项「${label}」？只删复习台账，不删笔记和错题本。`;
        if (typeof window.confirm !== "function") {
          setLedgerError("当前环境不支持确认框，已取消删除。");
          return false;
        }
        const confirmed = window.confirm(question);
        if (!confirmed) return false;
        setSavingLedger(true);
        setLedgerError(null);
        setLedgerMessage(null);
        try {
          const res = await fetch(new URL(LEDGER_URL, document.baseURI).href, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind, ...payload }),
          });
          const json = await res.json().catch(() => null);
          if (!json) throw new Error(`HTTP ${res.status}：台账接口返回的不是 JSON`);
          if (!res.ok || json.ok === false) throw new Error(json.error || `HTTP ${res.status}`);
          setLedgerMessage(json.message || "已删除");
          await load(true);
          return true;
        } catch (error) {
          setLedgerError(error && error.message ? error.message : String(error));
          return false;
        } finally {
          setSavingLedger(false);
        }
      }, [load]);

      const openAddSubject = () => {
        setSubjectError(null);
        setSubjectMessage(null);
        setDraft(blankSubjectDraft("long"));
        setEditor({ mode: "add", type: "long", original: null });
      };

      const openEditSubject = (subject, type) => {
        setSubjectError(null);
        setSubjectMessage(null);
        setDraft({
          type,
          name: subject.name || "",
          hours_week: subject.hours_per_week === undefined ? "" : String(subject.hours_per_week),
          from: subject.from || "", to: subject.to || "",
          total: subject.total === undefined ? "" : String(subject.total),
          unit: subject.unit || "章",
          hours_day: subject.hours_per_day === undefined ? "1.5" : String(subject.hours_per_day),
          note: subject.note || "",
        });
        setEditor({ mode: "edit", type, original: subject.name });
      };

      const closeSubjectEditor = () => {
        setEditor(null);
        setSubjectError(null);
      };

      const changeSubjectType = (type) => {
        setDraft(blankSubjectDraft(type));
        setEditor((prev) => (prev && prev.mode === "add" ? { ...prev, type } : prev));
      };

      const setDraftField = (key, value) => {
        setDraft((prev) => ({ ...prev, [key]: value }));
      };

      const saveSubjectEditor = () => {
        if (!editor) return;
        const name = draft.name.trim();
        if (!name) { setSubjectError("科目名不能为空"); return; }
        if (draft.type === "long") {
          const hours = Number(draft.hours_week);
          if (!Number.isFinite(hours) || hours <= 0) { setSubjectError("每周目标必须是大于 0 的数字"); return; }
        } else {
          if (!draft.from || !draft.to) { setSubjectError("冲刺科目要填开始和结束日期"); return; }
          const total = Number(draft.total);
          if (!Number.isFinite(total) || total <= 0) { setSubjectError("总量必须是大于 0 的整数"); return; }
        }
        const payload = {
          action: editor.mode === "add" ? "add" : "update",
          type: draft.type,
          name,
          note: draft.note.trim(),
        };
        if (editor.mode === "update") payload.original = editor.original;
        if (draft.type === "long") {
          payload.hours_week = draft.hours_week;
        } else {
          payload.from = draft.from;
          payload.to = draft.to;
          payload.total = draft.total;
          payload.unit = draft.unit || "章";
          payload.hours_day = draft.hours_day;
        }
        void submitSubject(payload);
      };

      const toggleSubjectPaused = (subject) => {
        void submitSubject({ action: subject.paused ? "resume" : "pause", name: subject.name });
      };

      const deleteSubject = (subject) => {
        const question = `删除科目「${subject.name}」？只删配置，不删复习/打卡/错题记录。`;
        const confirmed = typeof window.confirm === "function" ? window.confirm(question) : true;
        if (!confirmed) return;
        void submitSubject({ action: "remove", name: subject.name });
      };

      react.useEffect(() => {
        void load(false);
        const timer = window.setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          void load(false);
        }, 60000);
        return () => window.clearInterval(timer);
      }, [load]);

      if (state.status === "loading") {
        return h("div", { className: "cwb-board" },
          h("div", { className: "cwb-board-inner" },
            h("div", { className: "cwb-empty" }, "正在读取看板数据…（宿主正在聚合 05-工具 里的台账）"),
          ),
        );
      }

      if (state.status === "error" || !state.data) {
        return h("div", { className: "cwb-board" },
          h("div", { className: "cwb-board-inner" },
            h("div", { className: "cwb-board-head" },
              h("div", null,
                h("h1", { className: "cwb-board-title" }, "学习 · 今日看板"),
                h("p", { className: "cwb-board-sub" }, "长期靠间隔重复，冲刺靠每日配额。"),
              ),
              h("div", { className: "cwb-board-actions" },
                h("button", { className: "cwb-btn primary", onClick: () => { void load(true); }, disabled: refreshing },
                  refreshing ? "正在重试…" : "重试"),
              ),
            ),
            h("div", { className: "cwb-empty" },
              h("div", null, "看板数据读不到：", state.error || "未知错误"),
              h("div", { style: { marginTop: 8 } }, "先在 PowerShell 跑一次："),
              h("div", { style: { marginTop: 6 } },
                h("code", null, "python \"D:\\学习工作台\\05-工具\\看板数据.py\" --out \"D:\\学习工作台\\05-工具\\看板数据.json\""),
              ),
              h("div", { style: { marginTop: 8 } }, "如果是插件刚更新：完全退出 DSH（窗口 + 托盘）再启动。"),
            ),
          ),
        );
      }

      const d = state.data;
      const ck = d.checkin || {};
      const rv = d.review || {};
      const wr = d.wrong || {};
      const ph = d.phase;
      const dateObj = new Date(`${d.date}T00:00:00`);
      const month = dateObj.getMonth() + 1;
      const day = dateObj.getDate();
      const warnings = Array.isArray(d.warnings) ? d.warnings : [];
      const weakPoints = d.weak_points && Array.isArray(d.weak_points.top) ? d.weak_points.top.slice(0, 3) : [];
      const startTutor = (mode, item) => {
        if (!props || typeof props.onStartTutor !== "function") return;
        props.onStartTutor({ mode, text: tutorText.trim(), item: item || null });
      };

      const copyBrief = async () => {
        const ok = await copyTextToClipboard(buildDailyBrief(d, weakPoints));
        setBriefState(ok ? "ok" : "fail");
        window.setTimeout(() => setBriefState(null), 1800);
      };

      const startFreeLearning = (kind, topic) => {
        if (!props || typeof props.onStartTutor !== "function") return;
        const text = String(topic || "").trim();
        if (!text) return;
        const prompts = {
          explain: `请使用 socratic-tutor 技能，按「模式 A：详细解读」详细讲讲「${text}」，讲完用 3 个问题考我。`,
          quiz: `请使用 socratic-tutor 技能，按「模式 B：主动提问」围绕「${text}」先问我 3 个递进问题，不要先给答案。`,
          diagnose: `请使用 socratic-tutor 技能，按「模式 E：掌握诊断与补强」诊断我对「${text}」的掌握程度，先用 3 个问题探测，再给补强顺序。`,
        };
        setTutorText(text);
        props.onStartTutor({ mode: `free-${kind}`, text: prompts[kind] || prompts.explain, item: null });
      };

      const enterImmersive = () => {
        setImmersive(true);
        try {
          const root = document.documentElement;
          if (root && typeof root.requestFullscreen === "function" && !document.fullscreenElement) {
            const request = root.requestFullscreen();
            if (request && typeof request.catch === "function") request.catch(() => {});
          }
        } catch {
          /* 浏览器拒绝全屏时，仍然使用 fixed 覆盖层 */
        }
      };

      const jumpToBlock = (id) => {
        if (layout.editing) return;
        const board = quickNavRef.current && typeof quickNavRef.current.closest === "function"
          ? quickNavRef.current.closest(".cwb-board") : null;
        const node = board && typeof board.querySelector === "function" ? board.querySelector(`[data-layout-id="${id}"]`) : null;
        if (node && typeof node.scrollIntoView === "function") node.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      const kpi = (label, value, unit, sub, target) => h("div", {
        className: `cwb-kpi${target ? " cwb-kpi-link" : ""}`, key: label,
        role: target ? "button" : undefined,
        tabIndex: target ? 0 : undefined,
        title: target ? `点击跳到「${label}」明细` : undefined,
        onClick: target ? () => jumpToBlock(target) : undefined,
        onKeyDown: target ? (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          jumpToBlock(target);
        } : undefined,
      },
        h("div", { className: "cwb-kpi-label" }, label, target ? h("span", { className: "cwb-kpi-arrow", "aria-hidden": "true" }, "↓") : null),
        h("div", { className: "cwb-kpi-value" }, String(value), unit ? h("small", null, unit) : null),
        h("div", { className: "cwb-kpi-sub", title: sub }, sub),
      );

      const reviewRows = (rv.items || []).map((it) => h("div", { className: "cwb-row", key: `${it.mode}-${it.topic}` },
        h("span", { className: `cwb-tag ${it.mode === "sprint" ? "red" : "blue"}` }, it.mode === "sprint" ? "冲刺" : "长期"),
        h("div", { className: "cwb-row-main" },
          h("div", { className: "cwb-row-title", title: it.topic }, it.topic),
          h("div", { className: "cwb-row-sub" },
            it.late > 0 ? `逾期 ${it.late} 天` : "今天到期",
            it.mode === "sprint" ? ` · 第 ${it.stage} 档` : ` · 第 ${it.stage} 轮 · 间隔 ${it.ivl} 天`,
            it.lapses ? ` · 遗忘 ${it.lapses} 次` : "",
          ),
        ),
        h("span", { className: "cwb-row-side" }, it.mode === "long" && it.ease ? `ease ${it.ease}` : ""),
        h("button", {
          className: "cwb-mini danger", type: "button", disabled: savingLedger,
          title: "删除这条复习记录",
          onClick: () => { void deleteLedger("review", { topic: it.topic, mode: it.mode }, it.topic); },
        }, "删除"),
      ));

      const wrongRows = (wr.items || []).map((it) => h("div", { className: "cwb-row", key: it.key || `${it.date}-${it.title}` },
        h("span", { className: "cwb-tag amber" }, `第 ${it.round} 次`),
        h("div", { className: "cwb-row-main" },
          h("div", { className: "cwb-row-title", title: it.title }, it.title),
          h("div", { className: "cwb-row-sub" },
            it.late > 0 ? `逾期 ${it.late} 天` : "今天到期",
            it.reason ? ` · 错因 ${it.reason}` : "",
            it.first ? ` · 先做 ${it.first}` : "",
          ),
        ),
        h("button", {
          className: "cwb-mini danger", type: "button", disabled: savingLedger || !it.key,
          title: it.key ? "删除这道错题" : "刷新看板后可删除",
          onClick: () => { if (it.key) void deleteLedger("wrong", { key: it.key }, it.title); },
        }, "删除"),
      ));

      const allReviewRows = (rv.all || []).map((it) => h("div", { className: "cwb-row", key: `all-${it.mode}-${it.topic}` },
        h("span", { className: `cwb-tag ${it.mode === "sprint" ? "red" : "blue"}` }, it.mode === "sprint" ? "冲刺" : "长期"),
        h("div", { className: "cwb-row-main" },
          h("div", { className: "cwb-row-title", title: it.topic }, it.topic),
          h("div", { className: "cwb-row-sub" },
            `到期 ${it.due}`,
            it.mode === "sprint" ? ` · 第 ${it.stage} 档` : ` · 第 ${it.stage} 轮 · 间隔 ${it.ivl} 天`,
            it.lapses ? ` · 遗忘 ${it.lapses} 次` : "",
          ),
        ),
        h("button", {
          className: "cwb-mini danger", type: "button", disabled: savingLedger,
          title: "删除这条复习记录",
          onClick: () => { void deleteLedger("review", { topic: it.topic, mode: it.mode }, it.topic); },
        }, "删除"),
      ));

      const allWrongRows = (wr.all || []).map((it) => h("div", { className: "cwb-row", key: `all-${it.key || `${it.date}-${it.title}`}` },
        h("span", { className: `cwb-tag ${it.passed ? "green" : "amber"}` }, it.passed ? "已过关" : `第 ${it.round} 次`),
        h("div", { className: "cwb-row-main" },
          h("div", { className: "cwb-row-title", title: it.title }, it.title),
          h("div", { className: "cwb-row-sub" },
            `记录 ${it.date}`,
            it.passed ? " · 已过关" : ` · 下次 ${it.next}`,
            it.reason ? ` · 错因 ${it.reason}` : "",
          ),
        ),
        h("button", {
          className: "cwb-mini danger", type: "button", disabled: savingLedger || !it.key,
          title: it.key ? "删除这道错题" : "刷新看板后可删除",
          onClick: () => { if (it.key) void deleteLedger("wrong", { key: it.key }, it.title); },
        }, "删除"),
      ));

      const subjectControls = (s, type) => h("div", { className: "cwb-subject-ctrl" },
        h("button", {
          className: "cwb-mini", type: "button", disabled: savingSubject,
          onClick: () => openEditSubject(s, type),
        }, "编辑"),
        h("button", {
          className: "cwb-mini", type: "button", disabled: savingSubject,
          onClick: () => toggleSubjectPaused(s),
        }, s.paused ? "恢复" : "暂停"),
        h("button", {
          className: "cwb-mini danger", type: "button", disabled: savingSubject,
          onClick: () => deleteSubject(s),
        }, "删除"),
      );

      const longRows = ((d.subjects || {}).long || []).map((s) => {
        const paused = Boolean(s.paused);
        return h("div", { className: `cwb-subject${paused ? " paused" : ""}`, key: `long-${s.name}` },
          h("div", { className: "cwb-subject-top" },
            h("span", { className: "cwb-subject-name" }, s.name),
            paused
              ? h("span", { className: "cwb-tag amber" }, "已暂停")
              : h("span", { className: "cwb-subject-num" }, `${s.hours_week}h / ${s.hours_per_week}h`),
          ),
          h("div", { className: `cwb-bar${paused ? " paused" : ""}` },
            h("i", { style: { width: `${Math.min(100, s.pct || 0)}%` } })),
          h("div", { className: "cwb-subject-hint" },
            h("span", null, paused ? `目标 ${s.hours_per_week}h/周 · 暂停中` : `本周 ${s.pct}%`),
            h("span", { title: s.note }, s.note || ""),
          ),
          subjectControls(s, "long"),
        );
      });

      const sprintRows = ((d.subjects || {}).sprint || []).map((s) => {
        const paused = Boolean(s.paused);
        const startIn = typeof s.start_in_days === "number" ? s.start_in_days : (s.from ? daysBetween(d.date, s.from) : 0);
        const left = paused ? "已暂停"
          : s.not_started ? `${startIn} 天后开始`
          : s.ended ? "已结束 → 回长期"
          : `剩 ${s.days_left} 天`;
        const quota = paused ? "配额冻结"
          : (s.not_started || s.ended) ? ""
          : `今日配额 ${s.quota}${s.unit || ""}${s.lag ? ` · 欠 ${s.lag}` : ""}`;
        const tone = paused ? "" : s.lag ? "red" : s.pct >= 80 ? "green" : "";
        return h("div", { className: `cwb-subject${paused ? " paused" : ""}`, key: `sprint-${s.name}` },
          h("div", { className: "cwb-subject-top" },
            h("span", { className: "cwb-subject-name" }, s.name),
            h("span", { className: `cwb-tag ${paused ? "amber" : s.ended ? "" : s.not_started ? "blue" : "red"}` }, s.state),
          ),
          h("div", { className: `cwb-bar ${tone}${paused ? " paused" : ""}` },
            h("i", { style: { width: `${Math.min(100, s.pct || 0)}%` } })),
          h("div", { className: "cwb-subject-hint" },
            h("span", null, `${s.done}/${s.total}${s.unit || ""} · ${left}`),
            h("span", null, quota || `${s.pct}%`),
          ),
          subjectControls(s, "sprint"),
        );
      });

      const quickNavItems = [
        { id: "hero", label: "概览" },
        { id: "viz", label: "图表" },
        { id: "plans", label: learnMode === "free" ? "自由学习" : "计划" },
        { id: "explain", label: "解析" },
        { id: "tutor", label: "家教" },
        { id: "resource", label: "资源" },
        { id: "grid-ledger", label: "打卡复习" },
        { id: "grid-subjects", label: "科目错题" },
        { id: "daily-notes", label: "日历" },
        { id: "notes-panel", label: "笔记" },
      ];
      const jumpToSection = (id) => {
        setQuickNavActive(id);
        const nav = quickNavRef.current;
        const board = nav && typeof nav.closest === "function" ? nav.closest(".cwb-board") : null;
        const node = board && typeof board.querySelector === "function" ? board.querySelector(`[data-layout-id="${id}"]`) : null;
        if (node && typeof node.scrollIntoView === "function") node.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      const paletteCommands = [
        ...quickNavItems.map((item) => ({
          id: `jump-${item.id}`, group: "跳转区块", label: `跳到「${item.label}」`, hint: `看板 · ${item.label}`,
          keywords: `jump scroll section ${item.id} 区块 跳转`, key: "↵",
          run: () => jumpToSection(item.id),
        })),
        { id: "copy-brief", group: "动作", label: "复制今日简报", hint: "阶段 / 打卡 / 到期 / 薄弱点", keywords: "brief summary copy 简报 复制 摘要", key: "↵", run: () => { void copyBrief(); } },
        { id: "immersive", group: "动作", label: "进入沉浸学习", hint: "全屏时钟与专注主题", keywords: "immersive focus fullscreen 沉浸 全屏 专注", key: "↵", run: () => enterImmersive() },
        { id: "refresh", group: "动作", label: "刷新看板数据", hint: "重跑看板脚本并重读台账", keywords: "refresh reload 刷新 数据", key: "↵", run: () => { void load(true); } },
        { id: "mode", group: "动作", label: learnMode === "free" ? "切换到计划学习模式" : "切换到自由学习模式", hint: "不写台账，只切换学习模式", keywords: "mode plan free 计划 自由 模式 切换", key: "↵", run: () => { void switchMode(learnMode === "free" ? "plan" : "free"); } },
        { id: "shortcuts", group: "动作", label: "快捷键速查", hint: "六个面板的键盘快捷键 · 也可按 ?", keywords: "shortcut keyboard help cheatsheet 快捷键 速查 帮助 ?", key: "?", run: () => setShortcutsOpen(true) },
      ];

      return h("div", { className: "cwb-board", ...typeRootAttrs(typePrefs) },
        h("div", { className: "cwb-board-inner" },
          h("div", { className: "cwb-board-head" },
            h("div", null,
              h("h1", { className: "cwb-board-title" }, learnMode === "free" ? "学习 · 自由学习" : "学习 · 今日看板"),
              h("p", { className: "cwb-board-sub" }, learnMode === "free"
                ? "不排计划，不催进度；你说学什么，就学什么。"
                : "长期靠间隔重复，冲刺靠每日配额；数据直接来自 05-工具 台账。"),
            ),
            h("div", { className: "cwb-board-actions" },
              h(TypeMenu, { key: "typemenu" }),
              h("button", {
                className: "cwb-mini cwb-cmdk-trigger", type: "button", key: "cmdk",
                title: "打开快捷命令（Ctrl/⌘+K）",
                onClick: () => setPaletteOpen(true),
              }, "Ctrl K 快捷"),
              h("button", {
                className: "cwb-mini cwb-sc-trigger", type: "button", key: "shortcuts",
                title: "快捷键速查（?）",
                onClick: () => setShortcutsOpen(true),
              }, "? 快捷键"),
              layoutActions(layout),
              h("button", {
                className: "cwb-btn cwb-btn-immersive", type: "button", onClick: enterImmersive,
                title: "全屏时钟、考试倒计时与专注计时",
              }, "⛶ 沉浸学习"),
              h("button", { className: "cwb-btn", onClick: () => { void load(true); }, disabled: refreshing, title: "重跑 看板数据.py 并刷新" },
                refreshing ? "刷新中…" : "刷新"),
            ),
          ),

          h("div", { className: "cwb-modebar" },
            h("div", { className: "cwb-modebar-copy" },
              h("b", null, learnMode === "free" ? "自由学习模式" : "计划模式"),
              h("span", null, learnMode === "free"
                ? "不自动排三件事，不检查计划；你给主题，我按「讲—练—收」带你走。"
                : "按已开启的学习计划排三件事；没有启用计划时只提示开启，不自动排。"),
            ),
            h("div", { className: "cwb-mode-seg" },
              h("button", {
                type: "button", className: learnMode === "plan" ? "is-on" : "", disabled: modeBusy,
                onClick: () => { void switchMode("plan"); },
              }, "计划模式"),
              h("button", {
                type: "button", className: learnMode === "free" ? "is-on" : "", disabled: modeBusy,
                onClick: () => { void switchMode("free"); },
              }, "自由学习"),
            ),
          ),
          modeError ? h("div", { className: "cwb-warn" }, `学习模式切换失败：${modeError}`) : null,

          layout.editing ? null : h("nav", { className: "cwb-quicknav", "aria-label": "页面快捷导航", ref: quickNavRef },
            h("div", { className: "cwb-quicknav-track" },
              quickNavItems.map((item) => h("button", {
                key: item.id, type: "button",
                className: `cwb-quicknav-chip${quickNavActive === item.id ? " is-active" : ""}`,
                "data-target": item.id,
                "aria-current": quickNavActive === item.id ? "true" : undefined,
                title: `跳到「${item.label}」`,
                onClick: (event) => {
                  const board = event.currentTarget.closest(".cwb-board");
                  const node = board ? board.querySelector(`[data-layout-id="${item.id}"]`) : null;
                  setQuickNavActive(item.id);
                  if (node && typeof node.scrollIntoView === "function") node.scrollIntoView({ behavior: "smooth", block: "start" });
                },
              }, item.label)),
              h("button", {
                type: "button", className: "cwb-quicknav-chip cwb-quicknav-top", title: "回到顶部",
                onClick: (event) => {
                  const board = event.currentTarget.closest(".cwb-board");
                  setQuickNavActive("hero");
                  if (board && typeof board.scrollTo === "function") board.scrollTo({ top: 0, behavior: "smooth" });
                },
              }, "↑ 顶部"),
            ),
            h("div", { className: "cwb-quicknav-progress", "aria-hidden": "true" },
              h("i", { style: { width: `${quickScrollPct}%` } }),
            ),
          ),

          h(LayoutHint, { editing: layout.editing }),
          h(LayoutGroup, {
            className: "cwb-board-layout",
            page: "dashboard",
            group: "main",
            editing: layout.editing,
            resetSignal: layout.resetSignal,
          },
          h("div", { className: "cwb-hero", "data-layout-id": "hero", "data-layout-label": "日期与阶段" },
            h("div", { className: "cwb-hero-top" },
              h("div", null,
                h("div", { className: "cwb-hero-date" }, `${month} 月 ${day} 日 · 星期${d.weekday}`),
                h("div", { style: { marginTop: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
                  ph ? h("span", { className: "cwb-tag blue" }, `${ph.id} ${ph.name}`) : h("span", { className: "cwb-tag amber" }, "阶段未知"),
                  ph ? h("span", { className: "cwb-card-meta" }, `第 ${ph.day}/${ph.total} 天 · ${ph.pct}%`) : null,
                  ph && ph.next ? h("span", { className: "cwb-card-meta" }, `下一阶段 ${ph.next.id} ${ph.next.in_days} 天后`) : null,
                ),
                ph && ph.topic ? h("div", { className: "cwb-hero-topic" }, ph.topic) : null,
              ),
              h("div", { className: "cwb-hero-exam" },
                h("b", null, String((d.exam || {}).days ?? "—")),
                h("span", null, `距考试 · 基准 ${(d.exam || {}).date || "未设置"}`),
                h("button", {
                  type: "button",
                  className: `cwb-mini cwb-hero-copy${briefState === "ok" ? " is-done" : ""}`,
                  title: "复制今日看板摘要（阶段 / 打卡 / 到期 / 薄弱点），只含真实数据",
                  onClick: () => { void copyBrief(); },
                }, briefState === "ok" ? "已复制简报" : briefState === "fail" ? "复制失败" : "复制今日简报"),
              ),
            ),
          ),

          h("div", {
            className: "cwb-kpis-wrap",
            "data-layout-id": "kpis",
            "data-layout-label": "四个 KPI",
          },
            h(LayoutGroup, {
              className: "cwb-kpis",
              page: "dashboard",
              group: "kpis",
              editing: layout.editing,
              resetSignal: layout.resetSignal,
              items: [
                { id: "streak", label: "连续打卡", node: kpi("连续打卡", ck.streak || 0, "天", `最长 ${ck.best || 0} 天 · ${ck.is_rest ? "今天休息日" : ck.done_today ? "今天已打卡" : "今天还没打卡"}`, "checkin") },
                { id: "study", label: "今日学习", node: kpi("今日学习", ck.today_minutes || 0, "分钟", `目标 ${ck.goal || 60} 分钟 · 近 30 天达标 ${ck.hit30 || 0}/30`, "checkin") },
                { id: "review", label: "到期复习", node: kpi("到期复习", rv.due || 0, "项", rv.due ? `冲刺 ${rv.due_sprint || 0} · 长期 ${rv.due_long || 0}` : "今天没有到期复习", "review") },
                { id: "wrong", label: "到期错题", node: kpi("到期错题", wr.due || 0, "道", `已过关 ${wr.passed || 0} / 共 ${wr.total || 0}`, "wrong") },
              ],
            }),
          ),

          h("div", {
            className: "cwb-viz-wrap",
            "data-layout-id": "viz",
            "data-layout-label": "赛博数据舱",
          }, h(NeonCharts, { data: d })),

          learnMode === "free"
            ? h("div", { "data-layout-id": "plans", "data-layout-label": "自由学习" },
              h(FreeLearningPanel, {
                suggestions: weakPoints.map((item) => item.chapter),
                onStart: startFreeLearning,
              }),
            )
            : h(PlanPanel, {
              "data-layout-id": "plans",
              "data-layout-label": "学习计划",
            }),

          h(ExplainPanel, {
            "data-layout-id": "explain",
            "data-layout-label": "详细解析工坊",
          }),

          h("div", { className: "cwb-tutor", "data-layout-id": "tutor", "data-layout-label": "AI 家教" },
            h("div", { className: "cwb-tutor-top" },
              h("div", null,
                h("div", { className: "cwb-tutor-eyebrow" }, "AI TUTOR · 拍题问诊"),
                h("div", { className: "cwb-tutor-title" }, "先说出卡点，再让 AI 追问"),
                h("div", { className: "cwb-tutor-sub" }, "不直接给答案；诊断后自动写错题本和薄弱点清单。"),
              ),
              h("span", { className: "cwb-tag blue" }, "Socratic"),
            ),
            h("textarea", {
              className: "cwb-input cwb-tutor-input",
              value: tutorText,
              onChange: (event) => setTutorText(event.target.value),
              placeholder: "粘贴题目文字，或写：第 4 章这道题，我卡在第一步…",
            }),
            h("div", { className: "cwb-tutor-actions" },
              h("button", {
                className: "cwb-btn primary", type: "button", disabled: !tutorText.trim(),
                onClick: () => startTutor("problem"),
              }, "开始引导"),
              h("button", { className: "cwb-btn", type: "button", onClick: () => startTutor("photo") }, "拍题后问"),
              h("button", { className: "cwb-btn", type: "button", onClick: () => startTutor("review") }, "复盘错题"),
              h("button", { className: "cwb-btn", type: "button", onClick: () => startTutor("plan") }, "今天学什么"),
              h("button", { className: "cwb-btn", type: "button", onClick: () => startTutor("quiz") }, "考考我"),
              h("button", {
                className: "cwb-btn", type: "button", disabled: !tutorText.trim(),
                onClick: () => startTutor("explain"),
              }, "生成详解"),
            ),
            h("div", { className: "cwb-tutor-hint" }, "会把结构化任务填入当前对话输入框，确认后发送；截图可在输入框直接粘贴。"),
            weakPoints.length
              ? h("details", { className: "cwb-tutor-weak" },
                h("summary", { className: "cwb-tutor-weak-head" }, `最该补的 ${weakPoints.length} 个（来自知识地图 + 错题本）`),
                weakPoints.map((item) => h("button", {
                  key: `${item.chapter}-${item.rank}`, className: "cwb-weak-row", type: "button",
                  onClick: () => startTutor("weak", item),
                },
                  h("span", { className: "cwb-weak-rank" }, String(item.rank || "")),
                  h("span", { className: "cwb-weak-title" }, item.chapter || "未命名章节"),
                  h("span", { className: "cwb-weak-meta" }, `${item.status || "未知"}${item.errors ? ` · 错题 ${item.errors}` : ""}`),
                )),
              )
              : h("div", { className: "cwb-tutor-weak-empty" }, "还没有薄弱点数据；先让 AI 诊断一道错题，或补全知识地图状态。"),
          ),

          ledgerError ? h("div", { className: "cwb-warn" }, ledgerError) : null,
          ledgerMessage ? h("div", { className: "cwb-msg" }, ledgerMessage) : null,

          h("div", { className: "cwb-resource-banner", "data-layout-id": "resource", "data-layout-label": "学习资源入口" },
            h("div", { className: "cwb-resource-banner-copy" },
              h("b", null, "学习资源"),
              h("span", null, "思维导图 · 仿真图 · 题库 · 计算题 · 公式卡 · 驾驶舱"),
            ),
            h("button", {
              className: "cwb-btn", type: "button",
              onClick: props && props.onOpenResources ? props.onOpenResources : undefined,
            }, "打开资源栏"),
          ),

          h("div", {
            className: "cwb-grid-wrap",
            "data-layout-id": "grid-ledger",
            "data-layout-label": "打卡与复习",
          },
            h(LayoutGroup, {
              className: "cwb-grid",
              page: "dashboard",
              group: "ledger",
              editing: layout.editing,
              resetSignal: layout.resetSignal,
            },
            h(Card, {
              title: "打卡与热力图",
              meta: `累计 ${ck.days_total || 0} 个学习日`,
              "data-layout-id": "checkin",
              "data-layout-label": "打卡与热力图",
            },
              h(Heatmap, { weeks: ck.weeks }),
              h("div", { className: "cwb-stats" },
                h("span", null, `今日 ${ck.today_minutes || 0} / ${ck.goal || 60} 分钟（${ck.day_pct || 0}%）`),
                h("span", null, `最长连续 ${ck.best || 0} 天`),
              ),
              (ck.by_subject || []).length
                ? h("div", { className: "cwb-row-sub", style: { marginTop: 8 } },
                  "按科目：" + ck.by_subject.map((x) => `${x.name} ${x.minutes} 分钟`).join("，"))
                : null,
            ),

            h(Card, {
              title: "复习队列",
              meta: `长期 ${rv.long || 0} · 冲刺 ${rv.sprint || 0}`,
              "data-layout-id": "review",
              "data-layout-label": "复习队列",
            },
              rv.empty
                ? h("div", { className: "cwb-empty" },
                  "复习台账为空。先加第一个知识点：",
                  h("div", { style: { marginTop: 6 } }, h("code", null, "python 05-工具\\复习调度.py add \"二阶指标\"")))
                : (reviewRows.length ? reviewRows : h("div", { className: "cwb-empty" }, "今天没有到期复习。")),
              !rv.empty && rv.more ? h("div", { className: "cwb-row-sub", style: { marginTop: 6 } }, `还有 ${rv.more} 项未显示`) : null,
              !rv.empty ? h("div", { className: "cwb-stats" },
                h("span", null, `已掌握 ${rv.mastered || 0}`),
                h("span", null, `平均 ease ${rv.avg_ease || 2.5}`),
                h("span", null, `长期遗忘率 ${rv.forget_rate || 0}%`),
                h("span", null, `累计复习 ${rv.reps || 0} 次`),
              ) : null,
              (rv.weak || []).length
                ? h("div", { className: "cwb-row-sub", style: { marginTop: 8 } },
                  "最该重讲：" + rv.weak.map((x) => `${x.topic}（遗忘 ${x.lapses} 次）`).join("、"))
                : null,
              rv.next ? h("div", { className: "cwb-row-sub", style: { marginTop: 6 } },
                `最近一项：${rv.next.topic} → ${rv.next.due}（${rv.next.in_days} 天后）`) : null,
              rv.all_total ? h("details", { className: "cwb-ledger-all" },
                h("summary", null, `管理全部复习项（${rv.all_total}）`),
                allReviewRows.length ? allReviewRows : h("div", { className: "cwb-empty" }, "没有复习项。"),
              ) : null,
            ),
            ),
          ),

          h("div", {
            className: "cwb-grid-wrap",
            "data-layout-id": "grid-subjects",
            "data-layout-label": "科目与错题",
          },
            h(LayoutGroup, {
              className: "cwb-grid",
              page: "dashboard",
              group: "subjects",
              editing: layout.editing,
              resetSignal: layout.resetSignal,
            },
            h(Card, {
              title: "科目分流",
              meta: `长期 ${((d.subjects || {}).long || []).length} 门 · 冲刺 ${((d.subjects || {}).sprint || []).length} 个`,
              "data-layout-id": "subjects",
              "data-layout-label": "科目分流",
            },
              ((d.subjects || {}).missing)
                ? h("div", { className: "cwb-empty" }, "没有 科目配置.json。先跑：", h("div", { style: { marginTop: 6 } }, h("code", null, "python 05-工具\\科目.py init")))
                : h("div", null,
                  h("div", { className: "cwb-subject-tools" },
                    h("button", {
                      className: "cwb-btn primary", type: "button", disabled: savingSubject,
                      onClick: openAddSubject,
                    }, "+ 添加科目"),
                    h("span", { className: "cwb-row-sub" }, "增删改只动 科目配置.json"),
                  ),
                  subjectError ? h("div", { className: "cwb-warn" }, subjectError) : null,
                  subjectMessage ? h("div", { className: "cwb-msg" }, subjectMessage) : null,
                  editor ? h(SubjectForm, {
                    draft, editor, busy: savingSubject,
                    setField: setDraftField,
                    setType: changeSubjectType,
                    onSubmit: saveSubjectEditor,
                    onCancel: closeSubjectEditor,
                  }) : null,
                  h("div", { className: "cwb-card-meta", style: { marginBottom: 2 } }, "长期：间隔重复 + 每周整块"),
                  longRows.length ? longRows : h("div", { className: "cwb-row-sub" }, "未配置长期科目"),
                  h("div", { className: "cwb-card-meta", style: { margin: "14px 0 2px" } }, "冲刺：每日配额 + 3 天轮转"),
                  sprintRows.length ? sprintRows : h("div", { className: "cwb-row-sub" }, "未配置冲刺科目"),
                ),
            ),

            h(Card, {
              title: "错题重做",
              meta: `共 ${wr.total || 0} 道 · 已过关 ${wr.passed || 0}`,
              "data-layout-id": "wrong",
              "data-layout-label": "错题重做",
            },
              h("div", { className: "cwb-card-tools" },
                h("button", {
                  className: "cwb-btn", type: "button",
                  onClick: () => { setWrongBookEdit(false); setWrongBookOpen(true); },
                }, "打开错题本"),
                h("button", {
                  className: "cwb-btn", type: "button",
                  onClick: () => { setWrongBookEdit(true); setWrongBookOpen(true); },
                }, "编辑错题本"),
                h("span", { className: "cwb-row-sub" }, "独立台账 · 不计入笔记"),
              ),
              wr.empty
                ? h("div", { className: "cwb-empty" },
                  "错题本记录表为空。做题错了就在主科目的错题本「## 记录表」添一行。")
                : (wrongRows.length ? wrongRows : h("div", { className: "cwb-empty" }, "今天没有要重做的错题。")),
              !wr.empty && wr.more ? h("div", { className: "cwb-row-sub", style: { marginTop: 6 } }, `还有 ${wr.more} 道未显示`) : null,
              wr.next ? h("div", { className: "cwb-row-sub", style: { marginTop: 6 } },
                `最近一道：${wr.next.title} → ${wr.next.due}（${wr.next.in_days} 天后）`) : null,
              wr.all_total ? h("details", { className: "cwb-ledger-all" },
                h("summary", null, `管理全部错题（${wr.all_total}）`),
                allWrongRows.length ? allWrongRows : h("div", { className: "cwb-empty" }, "错题本记录表为空。"),
              ) : null,
            ),
            ),
          ),

          h("div", {
            className: "cwb-notes-wrap",
            "data-layout-id": "daily-notes",
            "data-layout-label": "每日学习时间线",
          }, h(DailyTimeline, {
            embedded: true,
            layoutEditing: layout.editing,
            layoutResetSignal: layout.resetSignal,
          })),
          h("div", {
            className: "cwb-notes-wrap",
            "data-layout-id": "notes-panel",
            "data-layout-label": "笔记",
          }, h(NotesPanel)),
          ),

          wrongBookOpen ? h(NoteReader, {
            note: (() => {
              const subject = (d.workbench && d.workbench.subjects && d.workbench.subjects[0]) || {};
              const id = subject.wrong_book || "01-专业课/错题本.md";
              return { id, title: "错题本", subject: subject.name || "专业课", type: "错题", path: id };
            })(),
            editable: true,
            startEditing: wrongBookEdit,
            onSaved: async () => { await load(true); },
            onClose: () => { setWrongBookOpen(false); setWrongBookEdit(false); },
          }) : null,

          warnings.length ? h("div", { className: "cwb-warn" }, warnings.join("；")) : null,
          state.error ? h("div", { className: "cwb-warn" }, `本次刷新失败，显示上次数据：${state.error}`) : null,

          h("div", { className: "cwb-foot" },
            h("span", null,
              `数据 ${fmtTime(d.generated_at)}`,
              d.stale ? "（脚本刷新失败，显示上次数据）" : "",
              ` · 开关 ${(d.switches || {}).on || 0}/${(d.switches || {}).total || 14}`),
            h("span", null, "面板每 60 秒自动刷新；点「刷新」会重跑看板脚本"),
          ),
        ),
        immersive
          ? reactDom.createPortal(h(ImmersiveStudy, { data: d, onExit: exitImmersive }), document.body)
          : null,
        paletteOpen
          ? reactDom.createPortal(h(CommandPalette, { open: true, commands: paletteCommands, onClose: () => setPaletteOpen(false) }), document.body)
          : null,
        shortcutsOpen
          ? reactDom.createPortal(h(ShortcutSheet, { open: true, onClose: () => setShortcutsOpen(false) }), document.body)
          : null,
      );
    }

    function DailyIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("rect", { x: 4, y: 5, width: 16, height: 15, rx: 2 }),
        h("path", { d: "M4 9h16M8 3v4M16 3v4" }),
        h("path", { d: "M8 13h3M8 16h6" }),
      );
    }

    function BoardIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("path", { d: "M4 20V4" }),
        h("path", { d: "M4 20h16" }),
        h("rect", { x: 7, y: 12, width: 3, height: 4, rx: 1 }),
        h("rect", { x: 12, y: 8, width: 3, height: 8, rx: 1 }),
        h("rect", { x: 17, y: 14, width: 3, height: 2, rx: 1 }),
      );
    }

    function ResourceIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("circle", { cx: 6, cy: 12, r: 2.2 }),
        h("circle", { cx: 18, cy: 6, r: 2.2 }),
        h("circle", { cx: 18, cy: 18, r: 2.2 }),
        h("path", { d: "M8.2 11.2 15.8 6.8M8.2 12.8l7.6 4.4" }),
      );
    }

    function VideoIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2.4 }),
        h("path", { d: "m10 9 5 3-5 3z", fill: "currentColor", stroke: "none" }),
      );
    }

    function VibeIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("path", { d: "M4 5.5 12 12l8-6.5" }),
        h("path", { d: "M4 12.5 12 19l8-6.5" }),
        h("circle", { cx: 12, cy: 12, r: 1.4, fill: "currentColor", stroke: "none" }),
      );
    }

    function WorkbenchIcon(props) {
      const size = props && props.size ? props.size : 18;
      return h("svg", {
        width: size, height: size, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": "true",
      },
        h("rect", { x: 3.5, y: 3.5, width: 7, height: 7, rx: 1.8 }),
        h("rect", { x: 13.5, y: 3.5, width: 7, height: 7, rx: 1.8 }),
        h("rect", { x: 3.5, y: 13.5, width: 7, height: 7, rx: 1.8 }),
        h("rect", { x: 13.5, y: 13.5, width: 7, height: 7, rx: 1.8 }),
      );
    }

    // ── v0.39.0：统一学习工作台（五个分支收进一个入口，按需独立打开） ──
    const WB_BRANCH_KEY = "dsh-control-workbench.workbench-branch.v1";
    const WB_LAST_BRANCH_KEY = "dsh-control-workbench.last-branch.v1";
    const WB_BRANCHES = [
      {
        id: "dashboard", label: "学习", kicker: "DASHBOARD", icon: BoardIcon,
        desc: "今日看板、打卡与复习队列、错题本、科目配额、学习计划与赛博数据舱。",
        tags: ["看板", "计划", "错题", "图表"],
      },
      {
        id: "daily", label: "每日学习", kicker: "DAILY TIMELINE", icon: DailyIcon,
        desc: "整月学习日历、本周节奏、按日期查看当天笔记正文、学习分钟与阶段进度。",
        tags: ["月历", "笔记正文", "本周节奏", "导入"],
      },
      {
        id: "resources", label: "学习资源", kicker: "KNOWLEDGE MAP", icon: ResourceIcon,
        desc: "知识地图与导图沉浸预览、闪卡自测、题库在线作答、计算题、公式卡与驾驶舱。",
        tags: ["导图", "闪卡", "题库", "公式卡"],
      },
      {
        id: "videos", label: "网课", kicker: "VIDEO LIBRARY", icon: VideoIcon,
        desc: "本地视频库与分类管理、选集队列、倍速与字幕、重点笔记时间戳、边看边问 AI。",
        tags: ["本地视频", "选集", "笔记", "AI 提问"],
      },
      {
        id: "vibe", label: "Vibe 学习", kicker: "VIBE LEARNING", icon: VibeIcon,
        desc: "一次只讲一步的可视化微课、划词追问、复述关键词检查与本地学习进度。",
        tags: ["微课", "可视化", "复述", "追问"],
      },
    ];

    function readWorkbenchBranch() {
      try {
        const raw = window.localStorage.getItem(WB_BRANCH_KEY);
        if (raw === "home" || WB_BRANCHES.some((item) => item.id === raw)) return raw;
      } catch { /* 本机不可写时退回总览 */ }
      return "home";
    }

    // ── v0.42.0：固定会话对话框（始终对应工作台当前打开的会话） ──
    const WB_CHAT_DOCK_KEY = "dsh-control-workbench.chatdock-collapsed.v1";
    const WB_CHAT_QUICK = [
      { label: "总结当前进度", text: "请结合学习工作台当前数据，总结我的学习进度，并指出今天最值得推进的一件事。" },
      { label: "出 3 道题", text: "请根据我当前学习的专业课进度，出 3 道由易到难的练习题，先不要给答案。" },
      { label: "规划今日复习", text: "请结合我的学习计划、错题和复习队列，帮我安排今天的复习顺序与时间。" },
    ];

    function readChatSnapshot(chat) {
      if (!chat || typeof chat.getSnapshot !== "function") {
        return { sessionId: "", title: "", running: false, draft: "", phase: "plain" };
      }
      try { return chat.getSnapshot() || { sessionId: "", title: "", running: false, draft: "", phase: "plain" }; }
      catch { return { sessionId: "", title: "", running: false, draft: "", phase: "plain" }; }
    }

    function WorkbenchChatDock(props) {
      const chat = props && props.chat;
      const [snap, setSnap] = react.useState(() => readChatSnapshot(chat));
      const [text, setText] = react.useState("");
      const [collapsed, setCollapsed] = react.useState(() => {
        try { return window.localStorage.getItem(WB_CHAT_DOCK_KEY) === "1"; } catch { return false; }
      });
      const [notice, setNotice] = react.useState(null);
      const areaRef = react.useRef(null);
      const timerRef = react.useRef(null);

      react.useEffect(() => {
        if (!chat || typeof chat.subscribe !== "function") return undefined;
        const sync = () => setSnap(readChatSnapshot(chat));
        const off = chat.subscribe(sync);
        sync();
        return () => { if (typeof off === "function") off(); };
      }, [chat]);
      react.useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);
      react.useEffect(() => {
        try { window.localStorage.setItem(WB_CHAT_DOCK_KEY, collapsed ? "1" : "0"); } catch { /* 本机不可写时保持当前状态 */ }
      }, [collapsed]);
      react.useEffect(() => {
        if (collapsed) return;
        const el = areaRef.current;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = Math.min(116, Math.max(42, el.scrollHeight)) + "px";
      }, [text, collapsed]);

      const flash = (message, tone) => {
        setNotice({ message, tone: tone || "info" });
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setNotice(null), 3200);
      };
      const send = () => {
        const value = text.trim();
        if (!value) { flash("先写点什么，再发送给当前会话。", "info"); return; }
        if (!chat || typeof chat.send !== "function") { flash("当前环境无法发送消息。", "error"); return; }
        const result = chat.send(value);
        if (result && result.ok) {
          setText("");
          flash(`已发送到「${String(snap.title || "当前会话").slice(0, 22)}」`, "ok");
        } else {
          flash((result && result.reason) || "发送失败，请稍后再试。", "error");
        }
      };
      const useQuick = (item) => {
        setText(item.text);
        setCollapsed(false);
        window.setTimeout(() => { if (areaRef.current) areaRef.current.focus(); }, 0);
      };
      const bringHostDraft = () => {
        const draft = String(snap.draft || "").trim();
        if (!draft) { flash("当前会话输入框里没有草稿。", "info"); return; }
        setText(draft);
        window.setTimeout(() => { if (areaRef.current) areaRef.current.focus(); }, 0);
      };

      const title = snap.sessionId ? (snap.title || "当前会话") : "尚未打开会话";
      const running = !!snap.running;
      const busy = snap.phase === "sending" || snap.phase === "submitting" || snap.phase === "adjudicating";
      const statusText = !snap.sessionId ? "未连接会话" : busy ? "发送中…" : running ? "会话进行中" : "已连接当前会话";
      const hostDraft = String(snap.draft || "").trim();

      return h("section", {
        className: `cwb-chatdock${collapsed ? " is-collapsed" : ""}`,
        "data-state": snap.sessionId ? "ready" : "idle",
        "aria-label": "当前会话对话框",
      },
        h("div", { className: "cwb-chatdock-bar" },
          h("div", { className: "cwb-chatdock-id" },
            h("span", { className: `cwb-chatdock-dot${running ? " is-running" : ""}${!snap.sessionId ? " is-off" : ""}`, "aria-hidden": "true" }),
            h("span", { className: "cwb-chatdock-label" }, "会话对话框"),
            h("span", { className: "cwb-chatdock-session", title }, title),
          ),
          h("span", { className: "cwb-chatdock-status" }, statusText),
          hostDraft && !collapsed
            ? h("button", { type: "button", className: "cwb-chatdock-ghost", onClick: bringHostDraft, title: "把当前会话输入框里的草稿带入这里" }, "带入草稿")
            : null,
          h("button", {
            type: "button", className: "cwb-chatdock-toggle", "aria-expanded": !collapsed,
            title: collapsed ? "展开对话框" : "收起对话框",
            onClick: () => setCollapsed((value) => !value),
          }, collapsed ? "⌃ 展开" : "⌄ 收起"),
        ),
        !collapsed ? h("div", { className: "cwb-chatdock-body" },
          h("div", { className: "cwb-chatdock-quick", role: "group", "aria-label": "快捷提问" },
            WB_CHAT_QUICK.map((item) => h("button", {
              key: item.label, type: "button", className: "cwb-chatdock-chip", title: item.text,
              onClick: () => useQuick(item),
            }, item.label)),
          ),
          h("div", { className: "cwb-chatdock-compose" },
            h("textarea", {
              ref: areaRef, className: "cwb-chatdock-input", rows: 1, value: text,
              placeholder: snap.sessionId ? "给当前会话发消息…（Enter 发送，Shift+Enter 换行）" : "请先在主界面打开一个会话",
              "aria-label": "发送到当前会话", spellCheck: false,
              onChange: (event) => setText(event.target.value),
              onKeyDown: (event) => {
                if (event.key !== "Enter" || event.shiftKey) return;
                if (event.nativeEvent && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) return;
                event.preventDefault();
                send();
              },
            }),
            h("button", {
              type: "button", className: "cwb-chatdock-send",
              disabled: !snap.sessionId || busy || !text.trim(), onClick: send,
              title: busy ? "当前会话正在发送" : "发送到当前会话（Enter）",
            }, busy ? "…" : "发送"),
          ),
          notice ? h("div", { className: `cwb-chatdock-notice is-${notice.tone || "info"}`, role: "status" }, notice.message) : null,
        ) : null,
      );
    }

    function WorkbenchShell(props) {
      const onStartTutor = props && props.onStartTutor;
      const onAskAI = props && props.onAskAI;
      const chat = props && props.chat;
      const [typePrefs, updateTypePrefs] = useTypePrefs();
      const initialRef = react.useRef(null);
      if (initialRef.current === null) initialRef.current = readWorkbenchBranch();
      const [active, setActive] = react.useState(initialRef.current);
      const [lastBranch, setLastBranch] = react.useState(() => {
        try {
          const saved = window.localStorage.getItem(WB_LAST_BRANCH_KEY);
          if (saved && WB_BRANCHES.some((item) => item.id === saved)) return saved;
        } catch { /* 忽略本机存储失败 */ }
        return initialRef.current === "home" ? null : initialRef.current;
      });
      const [visited, setVisited] = react.useState(() => (initialRef.current === "home" ? [] : [initialRef.current]));
      const [solo, setSolo] = react.useState(false);

      const openBranch = (id, independent) => {
        if (!WB_BRANCHES.some((item) => item.id === id)) return;
        setActive(id);
        setLastBranch(id);
        setVisited((prev) => (prev.includes(id) ? prev : prev.concat(id)));
        if (independent) setSolo(true);
      };
      const goHome = () => {
        setActive("home");
        setSolo(false);
      };

      react.useEffect(() => {
        try { window.localStorage.setItem(WB_BRANCH_KEY, active); } catch { /* 忽略本机存储失败 */ }
      }, [active]);
      react.useEffect(() => {
        if (!lastBranch) return;
        try { window.localStorage.setItem(WB_LAST_BRANCH_KEY, lastBranch); } catch { /* 忽略本机存储失败 */ }
      }, [lastBranch]);
      react.useEffect(() => {
        const onKey = (event) => {
          if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
          const target = event.target;
          if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
          if (event.key === "0") { event.preventDefault(); goHome(); return; }
          const index = "12345".indexOf(event.key);
          if (index >= 0) {
            event.preventDefault();
            openBranch(WB_BRANCHES[index].id, false);
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);

      const current = WB_BRANCHES.find((item) => item.id === active) || null;
      const renderBranch = (id) => {
        if (id === "dashboard") return h(Dashboard, { onOpenResources: () => openBranch("resources", false), onStartTutor });
        if (id === "daily") return h(DailyTimeline, {});
        if (id === "resources") return h(ResourcePanel, {});
        if (id === "videos") return h(VideoPanel, { onAskAI });
        if (id === "vibe") return h(VibeLearningPanel, { onAskAI });
        return null;
      };

      const lastBranchInfo = lastBranch ? WB_BRANCHES.find((item) => item.id === lastBranch) : null;
      const featureBranch = WB_BRANCHES[0];
      const restBranches = WB_BRANCHES.slice(1);
      const renderBranchCard = (branch, index) => h("div", {
        key: branch.id,
        className: `cwb-wb-branch is-${branch.id}`,
        "data-branch": branch.id,
        role: "button",
        tabIndex: 0,
        "aria-label": `打开${branch.label}`,
        onClick: () => openBranch(branch.id, false),
        onKeyDown: (event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openBranch(branch.id, false);
          }
        },
      },
        h("div", { className: "cwb-wb-branch-top" },
          h("span", { className: "cwb-wb-branch-icon" }, h(branch.icon, { size: 19 })),
          h("div", { className: "cwb-wb-branch-names" },
            h("div", { className: "cwb-wb-branch-name" }, branch.label),
            h("div", { className: "cwb-wb-branch-kicker" }, branch.kicker),
          ),
          h("span", { className: "cwb-wb-key" }, `Alt+${index + 2}`),
        ),
        h("p", { className: "cwb-wb-branch-desc" }, branch.desc),
        h("div", { className: "cwb-wb-branch-meta" }, branch.tags.map((tag) => h("span", { key: tag, className: "cwb-wb-chip" }, tag))),
        h("div", { className: "cwb-wb-branch-foot" },
          h("span", { className: "cwb-wb-open" }, "打开分支 →"),
          h("button", {
            type: "button",
            className: "cwb-wb-solo-btn",
            title: `在独立窗口打开${branch.label}`,
            onClick: (event) => { event.stopPropagation(); openBranch(branch.id, true); },
          }, "⧉ 独立打开"),
        ),
      );

      const homeNode = h("div", { className: "cwb-wb-home" },
        h("div", { className: "cwb-wb-home-inner" },
          h("div", { className: "cwb-wb-home-head" },
            h("div", { className: "cwb-wb-home-copy" },
              h("div", { className: "cwb-wb-home-kicker" }, "CONTROL STUDY WORKBENCH"),
              h("h1", { className: "cwb-wb-home-title" }, "学习工作台"),
              h("p", { className: "cwb-wb-home-sub" }, "学习看板、每日学习、学习资源、网课与 Vibe 学习收进同一个入口。按需打开任意分支，专注学完再回来；也可以把当前分支独立成窗口。"),
            ),
            h("div", { className: "cwb-wb-home-side" },
              lastBranchInfo
                ? h("button", {
                  type: "button",
                  className: "cwb-wb-resume",
                  title: `继续上次打开的${lastBranchInfo.label}`,
                  onClick: () => openBranch(lastBranchInfo.id, false),
                }, h("span", { className: "cwb-wb-resume-arrow", "aria-hidden": "true" }, "↪"), `继续上次 · ${lastBranchInfo.label}`)
                : null,
              h("div", { className: "cwb-wb-home-badges" },
                h("span", { className: "cwb-tag blue" }, "5 个分支"),
                h("span", { className: "cwb-tag" }, "Alt + 1–5 切换"),
                h("span", { className: "cwb-tag" }, "Alt + 0 总览"),
              ),
            ),
          ),
          h("div", {
            className: `cwb-wb-branch is-feature is-${featureBranch.id}`,
            "data-branch": featureBranch.id,
            role: "button",
            tabIndex: 0,
            "aria-label": `打开${featureBranch.label}`,
            onClick: () => openBranch(featureBranch.id, false),
            onKeyDown: (event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openBranch(featureBranch.id, false);
              }
            },
          },
            h("div", { className: "cwb-wb-feature-icon" }, h(featureBranch.icon, { size: 25 })),
            h("div", { className: "cwb-wb-feature-main" },
              h("div", { className: "cwb-wb-branch-kicker" }, `${featureBranch.kicker} · 01 · 核心入口`),
              h("div", { className: "cwb-wb-branch-name" }, featureBranch.label),
              h("p", { className: "cwb-wb-branch-desc" }, featureBranch.desc),
              h("div", { className: "cwb-wb-branch-meta" }, featureBranch.tags.map((tag) => h("span", { key: tag, className: "cwb-wb-chip" }, tag))),
            ),
            h("div", { className: "cwb-wb-feature-side" },
              h("span", { className: "cwb-wb-key" }, "Alt+1"),
              h("button", {
                type: "button",
                className: "cwb-wb-feature-open",
                onClick: (event) => { event.stopPropagation(); openBranch(featureBranch.id, false); },
              }, `打开${featureBranch.label} →`),
              h("button", {
                type: "button",
                className: "cwb-wb-solo-btn",
                title: `在独立窗口打开${featureBranch.label}`,
                onClick: (event) => { event.stopPropagation(); openBranch(featureBranch.id, true); },
              }, "⧉ 独立打开"),
            ),
          ),
          h("div", { className: "cwb-wb-home-section" },
            h("span", { className: "cwb-wb-home-section-title" }, "其他学习分支"),
            h("span", { className: "cwb-wb-home-section-note" }, "按需打开 · 已打开的分支会保留状态"),
          ),
          h("div", { className: "cwb-wb-home-grid is-rest" },
            restBranches.map((branch, index) => renderBranchCard(branch, index)),
          ),
          h("div", { className: "cwb-wb-home-foot" },
            h("span", null, "已打开 ", h("b", null, `${visited.length}/5`), " 个分支 · 切换隐藏不卸载 · 右上角「⧉ 独立」可随时进入全屏独立窗口"),
          ),
        ),
      );

      const panes = WB_BRANCHES.map((branch) => (visited.includes(branch.id)
        ? h("div", {
          key: branch.id,
          className: `cwb-wb-pane cwb-wb-pane-${branch.id}`,
          role: "tabpanel",
          id: `cwb-wb-panel-${branch.id}`,
          "aria-labelledby": `cwb-wb-tab-${branch.id}`,
          hidden: active !== branch.id,
        }, renderBranch(branch.id))
        : null));

      return h("div", {
        className: `cwb-board cwb-wb-shell${solo ? " is-solo" : ""}`,
        ...typeRootAttrs(typePrefs),
      },
        h("div", { className: "cwb-wb-top" },
          h("div", { className: "cwb-wb-brand", title: "学习工作台" },
            h("span", { className: "cwb-wb-brand-mark" }, h(WorkbenchIcon, { size: 14 })),
            h("span", { className: "cwb-wb-brand-label" }, "学习工作台"),
          ),
          h("nav", { className: "cwb-wb-tabs", role: "tablist", "aria-label": "工作台分支" },
            h("button", {
              type: "button",
              className: `cwb-wb-tab cwb-wb-homebtn${active === "home" ? " is-active" : ""}`,
              role: "tab",
              "aria-selected": active === "home",
              title: "工作台总览（Alt+0）",
              onClick: goHome,
            }, h("span", { className: "cwb-wb-tab-glyph", "aria-hidden": "true" }, "⌂"), "总览"),
            WB_BRANCHES.map((branch) => h("button", {
              key: branch.id,
              id: `cwb-wb-tab-${branch.id}`,
              type: "button",
              className: `cwb-wb-tab${active === branch.id ? " is-active" : ""}`,
              role: "tab",
              "aria-selected": active === branch.id,
              "aria-controls": `cwb-wb-panel-${branch.id}`,
              title: `${branch.label}（Alt+${WB_BRANCHES.indexOf(branch) + 1}）`,
              onClick: () => openBranch(branch.id, false),
            }, h(branch.icon, { size: 14 }), h("span", null, branch.label))),
          ),
          h("div", { className: "cwb-wb-style", role: "group", "aria-label": "界面风格" },
            TYPE_STYLE_OPTIONS.map(([id, text]) => h("button", {
              key: id, type: "button",
              className: `cwb-wb-style-btn${typePrefs.style === id ? " is-on" : ""}`,
              "aria-pressed": typePrefs.style === id ? "true" : "false",
              title: id === "claude"
                ? "Claude 风格：暖纸底色、陶土强调、衬线标题"
                : id === "chatgpt"
                  ? "ChatGPT 风格：纯白极简、黑白灰、无衬线标题"
                  : "DSH 风格：深海蓝白、科技蓝强调、清透层次",
              onClick: () => updateTypePrefs({ style: id }),
            }, text)),
          ),
          active !== "home" && !solo
            ? h("button", {
              type: "button",
              className: "cwb-wb-solo-entry",
              title: "在独立窗口打开当前分支",
              onClick: () => setSolo(true),
            }, "⧉ 独立")
            : null,
        ),
        h("div", { className: "cwb-wb-solo-bar" },
          h("span", { className: "cwb-wb-solo-title" },
            h(WorkbenchIcon, { size: 14 }),
            "独立窗口 · ", current ? current.label : "学习工作台",
          ),
          h("div", { className: "cwb-wb-solo-actions" },
            h("button", { type: "button", className: "cwb-wb-solo-btn", onClick: goHome }, "⌂ 返回总览"),
            h("button", { type: "button", className: "cwb-wb-solo-btn is-primary", onClick: () => setSolo(false) }, "退出独立窗口"),
          ),
        ),
        h("div", { className: "cwb-wb-body" },
          active === "home" ? homeNode : null,
          panes,
        ),
        h(WorkbenchChatDock, { chat }),
      );
    }

    const inject = ["slots", "configForms", "sidebarRightTabs", "sidebarRight", "sessions", "conversation"];

    function apply(ctx) {
      try {
        if (typeof document !== "undefined" && !document.getElementById("cwb-settings-style")) {
          const style = document.createElement("style");
          style.id = "cwb-settings-style";
          style.textContent = CSS;
          document.head.appendChild(style);
        }
      } catch { /* 样式注入失败不影响注册 */ }
      const form = ctx.configForms.get("control-workbench");
      const describe = ctx.configForms.describe();
      try {
        ctx.slots.inject("settings.section", () => ctx.slots.register({
          name: "settings.section",
          id: "control-workbench",
          order: 50,
          label: () => "学习设置",
          inject: () => ({ form, describe }),
        }, Section));
      } catch (error) {
        console.warn("[dsh-control-workbench] 设置分区注册失败：", error);
      }

      // 右侧栏只注册一个「学习工作台」入口；五个分支在 WorkbenchShell 内部按需打开。
      // 首次进入时打开工作台一次；用户关掉后不再抢焦点，可从引导页重开。
      const startTutor = (request) => {
        const prompt = buildTutorPrompt(request);
        const sessionId = ctx.sidebarRight && ctx.sidebarRight.mounted
          ? ctx.sidebarRight.mounted.getSnapshot()
          : undefined;
        const binding = sessionId && ctx.sessions ? ctx.sessions.binding(sessionId) : undefined;
        let result;
        try {
          if (binding && ctx.conversation && ctx.conversation.input) {
            result = ctx.conversation.input.requestDraftInitialization(binding, {
              prompt,
              whenDraftExists: "replace",
            });
          }
        } catch (error) {
          console.warn("[dsh-control-workbench] 写入 AI 家教 prompt 失败：", error);
        }
        if (result === "applied") return;
        console.warn("[dsh-control-workbench] AI 家教 prompt 未能写入输入框，已复制到剪贴板");
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            void navigator.clipboard.writeText(prompt);
          }
        } catch { /* 剪贴板不可用时不阻断 */ }
      };
      const askVideoAI = (request) => {
        const prompt = String(request && request.prompt || "").trim();
        if (!prompt) return false;
        const sessionId = ctx.sidebarRight && ctx.sidebarRight.mounted
          ? ctx.sidebarRight.mounted.getSnapshot()
          : undefined;
        const binding = sessionId && ctx.sessions ? ctx.sessions.binding(sessionId) : undefined;
        if (!binding) return false;
        try {
          const input = ctx.conversation && ctx.conversation.input;
          if (!input) return false;
          if (typeof input.for === "function" && binding.ctx) {
            const target = input.for(binding.ctx);
            target.setDraft(prompt);
            target.submit("queue", "click");
            return true;
          }
          const result = input.requestDraftInitialization(binding, {
            prompt,
            whenDraftExists: "replace",
          });
          return result === "applied" ? "draft" : false;
        } catch (error) {
          console.warn("[dsh-control-workbench] 网课提问发送失败：", error);
          return false;
        }
      };
      const resolveChatTarget = () => {
        let sessionId = "";
        try {
          sessionId = ctx.sidebarRight && ctx.sidebarRight.mounted
            ? ctx.sidebarRight.mounted.getSnapshot()
            : "";
        } catch { /* 当前无挂载会话 */ }
        if (!sessionId) return null;
        let binding;
        try { binding = ctx.sessions && typeof ctx.sessions.binding === "function" ? ctx.sessions.binding(sessionId) : undefined; } catch { /* 会话可能尚未保留 */ }
        let scope = binding && binding.ctx ? binding.ctx : undefined;
        if (!scope && ctx.sessions && typeof ctx.sessions.scope === "function") {
          try { scope = ctx.sessions.scope(sessionId); } catch { /* 无作用域 */ }
        }
        let target = null;
        try {
          const input = ctx.conversation && ctx.conversation.input;
          if (input && typeof input.for === "function" && scope) target = input.for(scope);
        } catch { /* 输入框尚未就绪 */ }
        return { sessionId, binding, scope, target };
      };
      const workbenchChat = {
        getSnapshot() {
          let sessionId = "";
          try {
            sessionId = ctx.sidebarRight && ctx.sidebarRight.mounted
              ? ctx.sidebarRight.mounted.getSnapshot()
              : "";
          } catch { /* 当前无挂载会话 */ }
          if (!sessionId) return { sessionId: "", title: "", running: false, draft: "", phase: "plain" };
          let title = "";
          let running = false;
          try {
            const list = ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === "function"
              ? ctx.sessions.list.getSnapshot()
              : null;
            const row = list && list.byId ? list.byId[sessionId] : null;
            if (row) {
              title = row.displayTitle || row.title || "";
              running = !!row.running;
            }
          } catch { /* 会话列表暂不可读 */ }
          if (!title) title = "当前会话";
          const resolved = resolveChatTarget();
          let draft = "";
          let phase = "plain";
          try {
            const target = resolved ? resolved.target : null;
            const snap = target && target.state && typeof target.state.getSnapshot === "function"
              ? target.state.getSnapshot()
              : null;
            if (snap) {
              draft = snap.draft || "";
              phase = snap.phase || "plain";
            }
          } catch { /* 输入状态暂不可读 */ }
          return { sessionId, title, running, draft, phase };
        },
        subscribe(listener) {
          const offs = [];
          let attachedTarget = null;
          let offState = null;
          let stopped = false;
          const attach = () => {
            if (stopped) return;
            let target = null;
            try {
              const resolved = resolveChatTarget();
              target = resolved ? resolved.target : null;
            } catch { /* 忽略输入目标解析失败 */ }
            if (target === attachedTarget) return;
            try { if (typeof offState === "function") offState(); } catch { /* 忽略旧订阅释放失败 */ }
            offState = null;
            attachedTarget = target;
            try {
              if (target && target.state && typeof target.state.subscribe === "function") {
                offState = target.state.subscribe(() => { try { listener(); } catch { /* 忽略监听异常 */ } });
              }
            } catch { offState = null; }
          };
          const handler = () => {
            attach();
            try { listener(); } catch { /* 忽略监听异常 */ }
          };
          try {
            if (ctx.sidebarRight && ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.subscribe === "function") {
              offs.push(ctx.sidebarRight.mounted.subscribe(handler));
            }
          } catch { /* 忽略挂载会话订阅失败 */ }
          try {
            if (ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.subscribe === "function") {
              offs.push(ctx.sessions.list.subscribe(handler));
            }
          } catch { /* 忽略会话列表订阅失败 */ }
          attach();
          return () => {
            stopped = true;
            try { if (typeof offState === "function") offState(); } catch { /* 忽略 */ }
            offs.forEach((off) => { try { if (typeof off === "function") off(); } catch { /* 忽略 */ } });
          };
        },
        send(text) {
          const value = String(text || "").trim();
          if (!value) return { ok: false, reason: "消息不能为空。" };
          const resolved = resolveChatTarget();
          if (!resolved || !resolved.sessionId) {
            return { ok: false, reason: "还没有打开会话，请先打开或新建一个会话。" };
          }
          if (!resolved.scope || !resolved.target) {
            return { ok: false, reason: "当前会话的输入框尚未就绪，请稍后再试。" };
          }
          let snapshot = null;
          try {
            snapshot = resolved.target.state && typeof resolved.target.state.getSnapshot === "function"
              ? resolved.target.state.getSnapshot()
              : null;
          } catch { /* 发送前无法读取状态时不阻断 */ }
          if (snapshot && (snapshot.phase === "adjudicating" || snapshot.phase === "submitting" || snapshot.phase === "sending")) {
            return { ok: false, reason: "当前会话正在发送消息，请稍候。" };
          }
          try {
            if (typeof resolved.target.setDraft !== "function" || typeof resolved.target.submit !== "function") {
              return { ok: false, reason: "当前版本不支持工作台直接发送，请使用主输入框。" };
            }
            resolved.target.setDraft(value);
            resolved.target.submit("queue", "click");
            return { ok: true };
          } catch (error) {
            console.warn("[dsh-control-workbench] 工作台对话框发送失败：", error);
            return { ok: false, reason: "发送失败，请重试或使用主输入框。" };
          }
        },
      };
      const WorkbenchTab = () => h(WorkbenchShell, { onStartTutor: startTutor, onAskAI: askVideoAI, chat: workbenchChat });
      try {
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          priority: "extension",
          title: () => "学习工作台",
          guide: [{
            id: "workbench",
            order: 20,
            title: () => "学习工作台",
            description: () => "学习看板 / 每日学习 / 学习资源 / 网课 / Vibe 学习，一个入口按分支打开",
            icon: WorkbenchIcon,
          }],
        }), "control-workbench: unified workbench tab type");
      } catch (error) {
        console.warn("[dsh-control-workbench] 学习工作台标签类型注册失败：", error);
      }
      try {
        ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
          name: "sidebar.right.pane.tab",
          key: TAB_ID,
          children: {},
        }, WorkbenchTab)), "control-workbench: unified workbench tab body");
      } catch (error) {
        console.warn("[dsh-control-workbench] 学习工作台标签正文注册失败：", error);
      }

      try {
        ctx.effect(() => ctx.slots.inject("shell.overlay", () => ctx.slots.register({
          name: "shell.overlay",
          id: "control-workbench-video-background",
          order: 80,
        }, VideoBackgroundPlayer)), "control-workbench: video background player");
      } catch (error) {
        console.warn("[dsh-control-workbench] 网课后台播放器注册失败：", error);
      }

      const openedSessions = new Set();
      try {
        ctx.effect(() => {
          let timer;
          let tries = 0;
          let lastSession;
          const tryOpen = () => {
            timer = undefined;
            const session = ctx.sidebarRight.mounted.getSnapshot();
            if (!session || openedSessions.has(session)) return;
            if (session !== lastSession) { lastSession = session; tries = 0; }
            try {
              ctx.sidebarRight.openTab(TAB_KIND, { revealIfOpened: true });
              openedSessions.add(session);
            } catch (error) {
              tries += 1;
              if (tries < 5) timer = window.setTimeout(tryOpen, 300);
              else console.warn("[dsh-control-workbench] 自动打开学习工作台失败：", error);
            }
          };
          const schedule = () => {
            if (timer) window.clearTimeout(timer);
            timer = window.setTimeout(tryOpen, 180);
          };
          const unsubscribe = ctx.sidebarRight.mounted.subscribe(schedule);
          schedule();
          return () => {
            if (typeof unsubscribe === "function") unsubscribe();
            if (timer) window.clearTimeout(timer);
          };
        }, "control-workbench: open dashboard tab");
      } catch (error) {
        console.warn("[dsh-control-workbench] 看板自动打开注册失败：", error);
      }
    }

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});

