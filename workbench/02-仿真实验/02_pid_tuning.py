# -*- coding: utf-8 -*-
"""实验 02：PID 三项各自改变什么 —— 跟踪与抗扰的取舍

对象：G(s) = 4 / (s^2 + 1.2 s + 4)   （wn = 2, zeta = 0.3，本身就有明显振荡）
运行：python 02_pid_tuning.py
输出：out/02_pid_tuning.png + 终端指标表
"""
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

import numpy as np
from scipy import signal
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

# ---------------- 参数区（只改这里） ----------------
plant_num = [4.0]
plant_den = [1.0, 1.2, 4.0]
TAU = 0.02          # 微分环节的惯性时间，抑制高频噪声
CONFIGS = [
    ("P",   2.0, 0.0, 0.0),
    ("PI",  2.0, 2.0, 0.0),
    ("PID", 6.0, 6.0, 1.5),
]
T_END = 25.0
D_STEP_TIME = 4.0
D_AMPLITUDE = 0.3
# -----------------------------------------------------


def pid_tf(Kp, Ki, Kd, tau=TAU):
    """Gc = Kp + Ki/s + Kd*s/(tau*s+1)，按有无积分/微分分情况构造，避免隐藏的 s=0 极点。"""
    if Ki == 0.0 and Kd == 0.0:                 # 纯 P
        return signal.TransferFunction([Kp], [1.0])
    if Ki == 0.0:                                # PD
        return signal.TransferFunction([Kp * tau + Kd, Kp], [tau, 1.0])
    num = [Kp * tau + Kd, Kp + Ki * tau, Ki]     # PI / PID
    den = [tau, 1.0, 0.0]
    return signal.TransferFunction(num, den)


def closed_loop(num_f, den_f, num_h, den_h):
    """负反馈闭环：F/(1+F*H)，不依赖 scipy 已移除的 signal.feedback。"""
    num = np.polymul(num_f, den_h)
    den = np.polyadd(np.polymul(den_f, den_h), np.polymul(num_f, num_h))
    return signal.TransferFunction(num, den)


def metrics(t, y, ref=1.0, band=0.05):
    """超调按实际稳态值算；稳态误差按参考值算。"""
    y = np.asarray(y).ravel()
    yss = float(np.mean(y[int(0.95 * len(y)):]))
    peak = float(np.max(y))
    overshoot = max(0.0, (peak - yss) / yss * 100.0) if abs(yss) > 1e-12 else float("nan")
    outside = np.where(np.abs(y - yss) > band * abs(yss))[0]
    ts = float(t[outside[-1]]) if outside.size else 0.0
    ess = float(ref - yss)
    return overshoot, ts, ess, yss


G = signal.TransferFunction(plant_num, plant_den)
t = np.linspace(0, T_END, 6000)

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.4))

print(f"{'ctrl':>5} {'Kp':>5} {'Ki':>5} {'Kd':>5} {'sigma%':>8} {'ts':>7} {'ess':>7} {'yss':>7} {'dist_ss':>8}")
print("-" * 78)

for name, Kp, Ki, Kd in CONFIGS:
    C = pid_tf(Kp, Ki, Kd)
    loop = signal.TransferFunction(
        np.polymul(C.num, G.num), np.polymul(C.den, G.den)
    )
    cl = closed_loop(loop.num, loop.den, [1.0], [1.0])
    t1, y1 = signal.step(cl, T=t)
    os_, ts, ess, yss = metrics(t1, y1)

    # 输入扰动 d -> 输出 y：G/(1+GC)
    cl_d = closed_loop(G.num, G.den, C.num, C.den)
    u = np.where(t >= D_STEP_TIME, D_AMPLITUDE, 0.0)
    _, y_d, _ = signal.lsim(cl_d, U=u, T=t)
    dist_ss = float(np.mean(np.asarray(y_d).ravel()[int(0.95 * len(y_d)):]))

    print(f"{name:>5} {Kp:5.1f} {Ki:5.1f} {Kd:5.1f} {os_:8.1f} {ts:7.2f} {ess:7.3f} {yss:7.3f} {dist_ss:8.3f}")

    ax1.plot(t1, y1, lw=1.6, label=f"{name} (Kp={Kp}, Ki={Ki}, Kd={Kd})")
    ax2.plot(t, y_d, lw=1.6, label=name)

ax1.axhline(1.0, color="k", lw=0.6, ls="--")
ax1.set_xlabel("time (s)")
ax1.set_ylabel("output")
ax1.set_title("Step tracking (reference = 1)")
ax1.legend(fontsize=7)
ax1.grid(True, alpha=0.3)

ax2.axvline(D_STEP_TIME, color="k", lw=0.6, ls=":")
ax2.set_xlabel("time (s)")
ax2.set_ylabel("output")
ax2.set_title(f"Load disturbance at t={D_STEP_TIME}s (amp={D_AMPLITUDE})")
ax2.legend(fontsize=7)
ax2.grid(True, alpha=0.3)

fig.tight_layout()
fig.savefig(os.path.join(OUT, "02_pid_tuning.png"), dpi=150)
print("\nsaved:", os.path.join(OUT, "02_pid_tuning.png"))
print("观察要点：P 响应快但留稳态误差；I 消掉稳态误差但加大超调；D 压超调、加快收敛，但放大噪声。")
