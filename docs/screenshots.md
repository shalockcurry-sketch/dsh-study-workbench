# 截图与视觉说明

## 文件

| 文件 | 内容 | 说明 |
|---|---|---|
| `assets/banner.svg` | 仓库横幅 | 通用版：DSH 学习工作台 |
| `assets/screenshots/v1.7-home-{claude,chatgpt,deepseek}.png` | v1.7 三风格看板娘语录 | 静态预览，示意数据 |
| `assets/screenshots/v1.7-schedule-{claude,chatgpt,deepseek}.png` | v1.7 三风格课表日历 | 静态预览，示意数据 |
| `assets/screenshots/v1.7-schedule-exam.png` | v1.7 选中考试日的考试倒数与议程 | 静态预览，示意数据 |
| `assets/screenshots/study-plan-switch.png` | 学习计划与自动规划开关 | 控制包示例 |
| `assets/screenshots/immersive-starry.png` | 沉浸学习 · 星河夜航 | 控制包示例 |
| `assets/screenshots/theme-contact-sheet.jpg` | 14 套 CSS 场景主题拼图 | 通用主题，不依赖专业 |

## 使用方式

README 顶部用 banner；正文依次展示 v1.7 三风格语录与课表日历预览、v1.6 总览与便签墙，以及两张早期面板图和一张主题拼图。静态预览来自控制版工作台，用来展示面板布局与风格；通用模板的布局相同，内容由 `工作台配置.json` 决定。

## 关于主题

主题是纯 CSS 变量，不加载外部图片或字体。14 套主题包括晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航等；在「学习设置」或主题入口切换。

## 重新截图

1. 安装对应专业包到临时工作台；
2. 打开 DSH，进入「学习」标签页；
3. 用系统截图工具截右侧栏，建议 2x 缩放；
4. 覆盖 `assets/screenshots/` 同名文件；
5. 如果截图内容变化，同步更新 README 的说明文字，避免“图文不符”。

## 不要做什么

- 不要把带个人姓名、学校、分数、头像的截图提交进仓库；
- 不要用生成图冒充真实界面；
- 不要给控制包截图打上“通用模板”标签；说明里写清是示例包。
