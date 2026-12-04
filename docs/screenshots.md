# 截图与视觉说明

## 文件

| 文件 | 内容 | 尺寸/说明 |
| --- | --- | --- |
| `assets/banner.svg` | 项目横幅 | 1200×400，纯 SVG |
| `assets/screenshots/study-plan-switch.png` | 学习计划卡与自动规划开关 | 1280×800，最终版 |
| `assets/screenshots/immersive-starry.png` | 沉浸学习「星河夜航」 | 1280×800，74px 满月最终版 |
| `assets/screenshots/theme-contact-sheet.jpg` | 五套早期动态主题拼图 | 2560×1600，含晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航 |

## 使用方式

README 中直接引用相对路径：

```markdown
![学习计划](assets/screenshots/study-plan-switch.png)
```

截图只用于展示界面与视觉风格，不包含个人笔记正文、真实学习记录或账号信息。截图中出现的日期、计划与统计为演示数据。

## 关于主题

沉浸学习场景全部由**纯 CSS** 绘制，不使用电影、动画或游戏截图作为背景。当前主题包括：

- 基础：晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航、晴空列车、雨夜霓虹、夏云原野、风之丘、海街晴日、水镜列车；
- 低对比：夜航书桌、奶油纸感、雾蓝清晨。

主题支持自动轮换、手动选择即暂停、自动/手动开关与本地偏好记忆。截图中的「星河夜航」月亮为 74px 满月，并使用 `corner-shape: round` 抵消 DSH 全局 superellipse 圆角造成的方块月亮。

## 重新截图

如果需要更新截图：

1. 启动 DSH，进入「控制学习」或「沉浸学习」；
2. 使用系统截图工具截取 1280×800 或 2560×1600；
3. 覆盖 `assets/screenshots/` 下同名文件；
4. 确认图中没有个人信息、真实姓名、学校、账号或 token；
5. 重新运行 `node scripts/check.mjs`。
