# 每日与每周工作流

## 每天的顺序

建议固定为下面五步，顺序不要乱：先看状态，再排任务，最后写台账。

```powershell
# 1. 今日简报
node "$env:CONTROL_WORKBENCH_ROOT\05-工具\brief.mjs"

# 2. 科目配额与状态
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" list

# 3. 到期复习
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" due

# 4. 到期错题
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\错题重做.py" due

# 5. 打卡
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\打卡.py" done --subject "自动控制原理" --min 45 --tasks 3
```

有学习档案时，也可以直接跑诊断：

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\诊断.py" --file "$env:CONTROL_WORKBENCH_ROOT\05-工具\学习档案.json"
```

没有 `学习档案.json` 时，先在驾驶舱页面点「导出学习档案」，不要猜进度。

## 学习模式：plan / free

`05-工具/学习模式.json` 的 `mode` 决定当天的流程：

### plan（计划模式）

- 先过「计划闸门」：只有存在 `state=active` 且时间窗覆盖本周的计划，才排三件事；
- 三件事固定为：**新学 / 到期复习 / 错题回炉**；
- 没有任何启用计划时，不生成动态周计划、不覆盖 `00-规划/动态周计划.md`、不发周报；
- 有多个计划时，按申请时长 × 优先级分配总容量。

### free（自由学习）

- 跳过计划闸门：不排三件事、不查/生成计划、不催开计划；
- 按用户主题走「自由学习」：讲清楚 / 考考我 / 诊断我；
- 默认只读；用户明确说“记一下 / 打卡”才写台账。

切换方式：驾驶舱顶部的模式开关，或直接编辑 `学习模式.json`。

## 复习评分：四档

`复习调度.py grade` 使用四档，**不要把“忘了”记成 hard**：

| 档位 | 含义 | 效果 |
| --- | --- | --- |
| `again` | 没想起 | 回到最短间隔，重新学 |
| `hard` | 想起但很费劲 | 间隔增长较慢 |
| `good` | 正常想起 | 标准间隔 |
| `easy` | 秒答 | 间隔增长较快 |

示例：

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" add "根轨迹绘制规则" --subject "自动控制原理"
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" grade "根轨迹绘制规则" good
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" forecast
```

## 错题队列

错题本的内容源是 `01-自动控制原理/错题本.md`，复习状态在 `05-工具/错题复习.json`：

- `due`：列出今天到期的错题；
- `tick <序号>`：标记某题今天已重做，按 1/2/4/14 天推进；
- `list`：查看全部队列。

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\错题重做.py" due
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\错题重做.py" tick 2
```

## 科目：长期 vs 冲刺

两套机制不要混用：

- **长期科目**（数学、英语、自控、测控）：四档 SRS + 每周整块时段；
- **冲刺科目**（期末、真题模考、复试）：倒计时配额 + 1/1/2/3/5/7 天轮转 + 周模考。

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" list
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" add "信号与系统" --type long --hours 3
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" pause "信号与系统"
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" resume "信号与系统"
```

冲刺项在 `复习调度.py add --mode sprint` 中创建；到期时永远排在长期科目前面。

## 计划：独立状态

`规划配置.json` 里的每个计划独立管理，默认新建为 `off`：

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\规划.py" list
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\规划.py" start kaoyan
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\规划.py" pause kaoyan
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\规划.py" end kaoyan
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\规划.py" reopen kaoyan
```

动态周计划只读取 `state=active` 且时间窗覆盖目标周的计划。没有任何启用计划时，`动态规划.py` 直接 SKIP，不生成、不覆盖、不发周报。

## 每周日 20:30 的周调整

如果启用了「学习进度周调整」定时任务：

1. 先跑 `规划.py list --json --week-offset 1` 过闸门；
2. 没有下周启用计划 → 静默结束；
3. 有启用计划 → 读取看板、知识地图、错题本、科目配置、规划配置；
4. 只改 `00-规划/动态周计划.md` 的 `AUTO-PLAN` 区和 `00-规划/学习总规划.md` 顶部的 `AUTO-SUMMARY` 区；
5. 不写任何台账，不动 P0–P7 阶段表。

## 课程与休息：硬约束

优先于计划申请：

- 每周至少留 **4 小时** 给本科课程作业/实验报告/课程复习，不并进考研三件事；
- 周日为轻量日（≤2 小时，只复习/错题/周复盘，不排新章）；
- 周六至少留 **4 小时** 休息/运动；
- 法定节假日按 **50%** 计划量，只做复习/错题/轻输出；调休上班日按工作日；
- 工作日每日 ≤4 小时、周末 ≤6 小时；每 90 分钟休息 10 分钟；睡眠 ≥7 小时；
- 冲突优先级：**课程 DDL / 课程考试 > 休息 > 到期复习 > 新学**；
- 课程考试前 2 周，考研降到维持模式（数学 1 小时 + 复习 30 分钟/天）。

用户明确要求破例时，先提醒休息，再按用户选择执行，不擅自取消。

## 复盘

每周日或周一早上：

```powershell
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" stats
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\打卡.py" heatmap --weeks 12
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\诊断.py" --file "$env:CONTROL_WORKBENCH_ROOT\05-工具\学习档案.json"
```

复盘只看三件事：

1. 这周实际学了多少小时，和计划差多少；
2. 哪些知识点反复 `again` / `hard`；
3. 下周只改一个变量（时段、科目配额或任务粒度），不要一次改五项。
