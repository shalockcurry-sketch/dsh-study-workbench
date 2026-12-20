# 截图与视觉说明

## 文件

| 文件 | 内容 | 说明 |
|---|---|---|
| `assets/banner.svg` | 仓库横幅 | 通用版：DSH 学习工作台 |
| `assets/screenshots/v1.11-taskboard-deepseek.png` | v1.11 当前任务看板（列出具体任务） | 静态预览：真实组件 + 真 CSS 渲染，示意数据 |
| `assets/screenshots/v1.11-theme-contact-sheet.png` | v1.11 16 套本地动态壁纸联系表 | 静态预览：16 套壁纸实拍，示意数据 |
| `assets/screenshots/v1.11-immersive-{seaside-town,water-train,aurora-snow,shinkai-rain}.png` | v1.11 沉浸学习重点主题 | 静态预览，示意数据（1600×900） |
| `assets/screenshots/v1.11-immersive-water-train-mobile.png` | v1.11 沉浸学习 390px 移动端 | 静态预览，示意数据（780×1688） |
| `assets/screenshots/v1.9-quicksetup-{claude,chatgpt,deepseek}.png` | v1.9 一键配置六步向导 | 静态预览：真实组件 + 真 CSS 渲染，示意数据 |
| `assets/screenshots/v1.9-quicksetup-done.png` | v1.9 一键配置写入回执 | 静态预览，示意数据 |
| `assets/screenshots/v1.9-quicksetup-mobile.png` | v1.9 一键配置 390px 移动端 | 静态预览，示意数据 |
| `assets/screenshots/v1.8-theme-contact-sheet.png` | v1.8 16 套沉浸主题联系表（纯 CSS 场景） | 历史存档：3 套静态 + 13 套动态 |
| `assets/screenshots/v1.8-immersive-{seaside-town,water-train,aurora-snow,shinkai-rain}.png` | v1.8 沉浸学习重点主题（纯 CSS 场景） | 历史存档，示意数据 |
| `assets/screenshots/v1.8-immersive-water-train-mobile.png` | v1.8 沉浸学习 390px 移动端（纯 CSS 场景） | 历史存档，示意数据 |
| `assets/screenshots/v1.7-home-{claude,chatgpt,deepseek}.png` | v1.7 三风格看板娘语录 | 静态预览，示意数据 |
| `assets/screenshots/v1.7-schedule-{claude,chatgpt,deepseek}.png` | v1.7 三风格课表日历 | 静态预览，示意数据 |
| `assets/screenshots/v1.7-schedule-exam.png` | v1.7 选中考试日的考试倒数与议程 | 静态预览，示意数据 |
| `assets/screenshots/study-plan-switch.png` | 学习计划与自动规划开关 | 控制包示例 |
| `assets/screenshots/immersive-starry.png` | 沉浸学习 · 星河夜航（早期版本） | 控制包示例 |
| `assets/screenshots/theme-contact-sheet.jpg` | 早期 14 套主题拼图 | 历史存档 |

## 使用方式

README 顶部用 banner；正文依次展示 v1.11 当前任务看板、16 套本地动态壁纸联系表与重点主题 / 移动端预览，v1.9 一键配置向导，v1.8 16 套沉浸主题联系表与重点主题 / 移动端预览（历史存档），v1.7 三风格语录与课表日历，v1.6 总览与便签墙，以及早期面板图。静态预览来自控制版工作台最新版（2026-12-20 本地 v0.67.0 的 v74–v77 改动），用来展示面板布局与风格；仓库插件源码快照仍为 v1.10.0，动态壁纸资产与对应代码尚未同步。通用模板的布局相同，内容由 `工作台配置.json` 决定。

## 关于主题

沉浸学习共 16 套主题：3 套静态（夜航书桌 / 奶油纸感 / 雾蓝清晨）与 13 套动态（晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航、晴空列车、雨夜霓虹、夏云原野、风之丘、海街晴日、水镜列车、极光雪原、麦浪黄昏）。

- **v1.11 本地版 · 本地动态壁纸**：16 套主题各配一条本地循环视频（1280×720 / 24fps / H.264 / 无音轨 / 首尾 1 秒交叉淡化无缝循环）与一张首帧海报，由 `GET /api/control-workbench/immersive-wallpaper?theme=<id>&kind=video|poster` 提供（支持 ETag / 304 与 Range / 206）；主题色点改用各自的海报缩略图。壁纸就绪后才淡入并隐藏原 CSS 场景：视频失败退静态海报，两者都不可用或路由 404 时保留原 CSS 场景；弱网 9 秒超时降级静态海报；`prefers-reduced-motion` 只加载静态海报；切后台暂停、回前台续播。壁纸素材来自公开壁纸站（来源页、ID、时长与字节数记录在本地插件 `assets/immersive/manifest.json`，仅本地个人使用），不随本仓库快照分发。
- **v1.8 起的 CSS 场景（回退层）**：由纯 CSS 变量、渐变、clip-path 与关键帧绘制，不加载外部图片或字体；壁纸不可用时自动接管。支持自动轮换、方向键切主题与 `T` 自动开关，减少动效模式下全部场景动画与过渡会停止。

## 重新截图

1. 安装对应专业包到临时工作台；
2. 打开 DSH，进入「学习」标签页；
3. 用系统截图工具截右侧栏，建议 2x 缩放；
4. 覆盖 `assets/screenshots/` 同名文件；
5. 如果截图内容变化，同步更新 README 的说明文字，避免“图文不符”。

v1.11 的沉浸学习图片为 1920×1080 实拍后按 1600×900 缩放（移动端 390×844 @2x，任务看板为组件区域截图），联系表为 1600×1188 的 4×4 圆角白卡拼图。

## 不要做什么

- 不要把带个人姓名、学校、分数、头像的截图提交进仓库；
- 不要用生成图冒充真实界面；
- 不要给控制包截图打上“通用模板”标签；说明里写清是示例包。