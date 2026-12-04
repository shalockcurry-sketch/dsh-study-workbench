# 三维建模工作区

这是控制学习工作台的第 15 个功能：`model = 三维建模`。插件 `dsh-blender-plugin` 已接入，技能 `blender-modeling` 已能在 DSH 技能中心发现并调用。

## 触发方式

在「学习」工作区直接说：

- 建模 / 建个 …
- 按这张参考图做一个 …
- 白模 / 曲面 / 装配
- 导出 GLB / 给预览图

「控制学习教练」会直接加载 `blender-modeling`，不再先问“要不要用建模插件”。开工前先 `blender_viewport op=doctor`；如果 Blender 没在跑，会自动 `op=launch` 拉起并 Connect addon，再继续。只有 doctor 仍不是 `ok` 时才停下来说明原因。

## 本机接入状态

- Blender：`D:\Tools\Blender\blender-4.2.9-windows-x64\blender.exe`（4.2.9 LTS 便携版）
- addon：`dsh_blender_bridge` 已安装并启用
- 插件配置：`$env:USERPROFILE\.dsh\dsh-blender.config.json` 的 `blenderExe` 指向上面的路径
- 桥接地址：`http://127.0.0.1:9877`；Blender addon：`127.0.0.1:9876`
- 实测：零参数 `op=launch` 后 `doctor.kind = ok`，Blender 约 4.2 秒连上

## 验收产物

`_接入验收` 下是一次真实建模回路的产物：

- `cwb-20mm-cube.blend`
- `cwb-20mm-cube.glb`（glTF 2.0，1908 字节）
- `cwb-preview.png`（Blender 视口截图）

模型尺寸实测 `0.02 × 0.02 × 0.02 m`，即 20 mm 立方体；底面落在 XY 平面。

## 注意

- Blender 不需要常驻。平时关掉即可，第一次建模会自动拉起。
- 如果 doctor 报 `blender-unreachable`，先看是不是 Blender 被手动关了；agent 会自动 `op=launch`。
- 如果报 addon 未连接，检查 Blender 的 `N` 面板里「DSH Blender Bridge」是否启用；本机 addon 已装好，正常不需要手动点。
- 参考图建模先量再建：没有标尺只给像素比例，不把像素编成毫米。
