# MATLAB / Simulink 对照写法

> 本机未装 MATLAB。若课程或老师要求 `.m` 文件，按下表把 Python 脚本改写；两边结论应当一致（数值差来自步长与积分器）。

## 传递函数与阶跃响应

```matlab
wn = 2; zeta = 0.4;
num = wn^2;
den = [1, 2*zeta*wn, wn^2];
G = tf(num, den);

t = 0:0.01:10;
[y, t] = step(G, t);
plot(t, y); grid on
```

对应 Python：`signal.TransferFunction` + `signal.step(G, T=t)`。

## 指标

```matlab
S = stepinfo(G);                     % 超调、上升时间、调节时间、峰值
S.Overshoot, S.PeakTime, S.SettlingTime
```

Python 侧没有 `stepinfo`，用速查里的 `step_metrics()` 手算，或 `pip install control` 后用 `ct.step_info()`。

## 闭环

```matlab
H = 1;
T = feedback(G*C, H);                % 负反馈
step(T)
```

## Bode 与裕度

```matlab
margin(G);                           % 直接在图上标出 Gm、Pm、Wcg、Wcp
[Gm, Pm, Wcg, Wcp] = margin(G);
bode(G)
```

Python 侧用 `signal.freqs` 手算（见速查第 5 节）。

## 根轨迹

```matlab
rlocus(G);
[k, poles] = rlocfind(G);            % 交互式取点
```

脚本方式：`rlocus(G)` 后在图上读临界 K。

## Nyquist

```matlab
nyquist(G)
```

## 离散化

```matlab
T = 0.05;
Gd = c2d(G, T, 'zoh');
step(Gd)
```

## 状态空间

```matlab
A = [0 1; -2 -3]; B = [0;1]; C = [1 0]; D = 0;
sys = ss(A, B, C, D);
ctrb(sys), obsv(sys)                 % 能控/能观矩阵
rank(ctrb(sys)), rank(obsv(sys))

p = [-4+2i, -4-2i];
K = place(A, B, p);                  % 极点配置
```

## Simulink 最小模型

1. `Step` 模块 → `Sum`（负反馈）→ `Transfer Fcn`（分母填 `[1 2 0.8]`）→ `Scope`
2. `Transfer Fcn` 输出经 `Gain`（反馈系数）回 `Sum` 的负端
3. 仿真时长 10 s，求解器 `ode45`，步长 `auto`
4. 需要频域时用 `LTI Viewer` 或把数据导出到 `simout` 再用 `bode`

## 容易踩的差异

| 项 | MATLAB | Python(scipy) |
|---|---|---|
| 多项式系数顺序 | 降幂 `[1 2 1]` | 同为降幂，一致 |
| 反馈 | `feedback(G, H)` 默认负反馈 | `signal.feedback(G, H, sign=-1)` |
| 稳态值 | `dcgain(G)` | `G.num[-1]/G.den[-1]`（注意零极点形式） |
| 时间向量 | `step(G)` 自动选 | 必须给 `T` |
| 中文注释 | 支持 | 脚本用 UTF-8 保存即可 |
