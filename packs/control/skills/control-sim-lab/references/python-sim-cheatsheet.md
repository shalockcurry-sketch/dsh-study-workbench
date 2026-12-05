# Python 控制仿真速查

> 统一约定：`matplotlib.use("Agg")` + 英文标签 + `out/` 出图。以下片段均可直接粘进脚本。

## 0. 通用头

```python
import numpy as np
from scipy import signal
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({"figure.dpi": 120, "font.size": 10, "axes.grid": True})
```

## 1. 定义传递函数与阶跃响应

```python
wn, zeta = 2.0, 0.4
num = [wn**2]
den = [1, 2*zeta*wn, wn**2]
G = signal.TransferFunction(num, den)

t = np.linspace(0, 10, 4000)
t, y = signal.step(G, T=t)
```

一阶系统：`num=[1]`, `den=[T, 1]`。

## 2. 二阶指标（从仿真曲线反算）

```python
def step_metrics(t, y, yss=1.0, band=0.05):
    peak = y.max()
    tp = t[y.argmax()]
    overshoot = (peak - yss) / yss * 100
    outside = np.where(np.abs(y - yss) > band * abs(yss))[0]
    ts = t[outside[-1]] if outside.size else 0.0
    return {"overshoot_%": overshoot, "tp": tp, "ts": ts, "steady": y[-1]}
```

理论对照：

```python
wd = wn * np.sqrt(1 - zeta**2)
sigma_theory = np.exp(-zeta*np.pi/np.sqrt(1-zeta**2)) * 100
tp_theory = np.pi / wd
ts_theory = 3.5 / (zeta*wn)
print(f"theory: sigma={sigma_theory:.1f}%  tp={tp_theory:.3f}s  ts(5%)≈{ts_theory:.3f}s")
```

## 3. 闭环与反馈

```python
def closed_loop(num_f, den_f, num_h, den_h):
    """负反馈闭环 F/(1+F*H)。新版 scipy 已移除 signal.feedback，这里手写。"""
    num = np.polymul(num_f, den_h)
    den = np.polyadd(np.polymul(den_f, den_h), np.polymul(num_f, num_h))
    return signal.TransferFunction(num, den)

T_cl = closed_loop(G.num, G.den, [1.0], [1.0])   # 单位负反馈 G/(1+G)
```

串联：`signal.TransferFunction(np.polymul(n1, n2), np.polymul(d1, d2))`
并联：`signal.TransferFunction(np.polyadd(n1, n2), np.polymul(d1, d2))`（同分母时）

## 4. PID 组合

```python
def pid_tf(Kp, Ki, Kd, tau=0.01):
    """Gc = Kp + Ki/s + Kd s/(tau s + 1)，分情况构造，避免多余的 s=0 极点"""
    if Ki == 0 and Kd == 0:                       # 纯 P
        return signal.TransferFunction([Kp], [1.0])
    if Ki == 0:                                   # PD
        return signal.TransferFunction([Kp * tau + Kd, Kp], [tau, 1.0])
    return signal.TransferFunction(               # PI / PID（通分后）
        [Kp * tau + Kd, Kp + Ki * tau, Ki],
        [tau, 1.0, 0.0],
    )

Gc = pid_tf(Kp=2.0, Ki=1.0, Kd=0.5)
G_open = signal.TransferFunction(
    np.polymul(Gc.num, num), np.polymul(Gc.den, den)
)
T_cl = closed_loop(G_open.num, G_open.den, [1.0], [1.0])
```

微分环节加一阶惯性 `1/(tau s+1)` 是为了物理可实现并抑制高频噪声；`tau` 越小越接近理想 D。

## 5. 频响与稳定裕度（手算，不依赖工具箱）

```python
w = np.logspace(-2, 3, 2000)
w, H = signal.freqs(num_open, den_open, worN=w)
mag = np.abs(H)
mag_db = 20*np.log10(np.maximum(mag, 1e-16))
phase = np.unwrap(np.angle(H)) * 180/np.pi

i_c = np.argmin(np.abs(mag_db))                # 0 dB 附近
pm = 180 + phase[i_c]
i_g = np.argmin(np.abs(phase + 180))           # -180° 附近
gm_db = -mag_db[i_g]
print(f"wc={w[i_c]:.3f} rad/s  PM={pm:.1f} deg  wg={w[i_g]:.3f}  GM={gm_db:.1f} dB")
```

网格越密、ωc/ωg 越准。要求精度时对 `mag_db` 在 0 dB 两侧做线性插值。

## 6. 根轨迹（K 扫描 + 多项式求根）

```python
def char_poly(num, den, K):
    num, den = np.atleast_1d(num), np.atleast_1d(den)
    n = max(num.size, den.size)
    num_p = np.pad(num, (n - num.size, 0))
    den_p = np.pad(den, (n - den.size, 0))
    return den_p + K * num_p          # 1 + K*G = 0

K_list = np.linspace(0, 20, 400)
roots = np.array([np.roots(char_poly(num, den, K)) for K in K_list])

plt.figure(figsize=(5, 5))
for r in roots.T:                                   # 每个分支一条线
    plt.plot(r.real, r.imag, lw=1)
plt.axhline(0, color="k", lw=0.6); plt.axvline(0, color="k", lw=0.6)
plt.xlabel("Real"); plt.ylabel("Imag"); plt.title("Root locus (K sweep)")
```

## 7. 离散化

```python
T = 0.05
Gd = signal.cont2discrete((num, den), T, method="zoh")
num_d, den_d, _ = Gd[0], Gd[1], Gd[2]
# 判稳定：闭环极点模 < 1
poles = np.roots(den_cl_d)
print("discrete stable:", np.all(np.abs(poles) < 1))
```

## 8. 状态空间

```python
A = np.array([[0, 1], [-2, -3]], float)
B = np.array([[0], [1]], float)
C = np.array([[1, 0]], float)
D = np.array([[0]], float)
sys_ss = signal.StateSpace(A, B, C, D)

n = A.shape[0]
Qc = np.hstack([np.linalg.matrix_power(A, i) @ B for i in range(n)])
Qo = np.vstack([C @ np.linalg.matrix_power(A, i) for i in range(n)])
print("controllable:", np.linalg.matrix_rank(Qc) == n)
print("observable:  ", np.linalg.matrix_rank(Qo) == n)

t, y = signal.step(sys_ss, T=np.linspace(0, 5, 1000))
```

极点配置（单输入）：

```python
def ackermann(A, B, poles):
    n = A.shape[0]
    coeffs = np.real(np.poly(poles))              # s^n + a1 s^{n-1}+...+an
    Phi = np.zeros_like(A, dtype=float)
    for c, Apow in zip(coeffs[::-1][1:], [np.linalg.matrix_power(A, i) for i in range(n-1, -1, -1)]):
        Phi = Phi + c * Apow
    Phi = Phi + np.linalg.matrix_power(A, n)
    Qc = np.hstack([np.linalg.matrix_power(A, i) @ B for i in range(n)])
    e_n = np.zeros((1, n)); e_n[0, -1] = 1
    return (e_n @ np.linalg.inv(Qc) @ Phi).flatten()
```

## 9. python-control 写法（可选）

```python
import control as ct
G = ct.tf([1], [1, 2, 1])
t, y = ct.step_response(G, T=np.linspace(0, 8, 1000))   # 0.10 支持两值解包（SISO）
gm, pm, wcg, wcp = ct.margin(G)
```

注意：0.10 起 `bode` 的返回值与绘图行为有调整，优先用 `ct.frequency_response` 或上面的 scipy 手算法；版本差异大时不要照搬网上旧代码。
