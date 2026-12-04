# -*- coding: utf-8 -*-
"""实验 05：状态空间 —— 能控性、能观性与极点配置

系统：A = [[0,1],[-2,-3]], B = [[0],[1]], C = [[1,0]], D = 0
运行：python 05_state_space.py
输出：out/05_state_space.png + 终端秩与增益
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
A = np.array([[0.0, 1.0],
              [-2.0, -3.0]])
B = np.array([[0.0],
              [1.0]])
C = np.array([[1.0, 0.0]])
D = np.array([[0.0]])
TARGET_POLES = [-4 + 2j, -4 - 2j]
# -----------------------------------------------------


def controllability(A, B):
    n = A.shape[0]
    return np.hstack([np.linalg.matrix_power(A, i) @ B for i in range(n)])


def observability(A, C):
    n = A.shape[0]
    return np.vstack([C @ np.linalg.matrix_power(A, i) for i in range(n)])


def ackermann(A, B, poles):
    n = A.shape[0]
    coeffs = np.real(np.poly(poles))               # s^n + c1 s^{n-1} + ... + cn
    Phi = np.linalg.matrix_power(A, n).astype(float)
    for i, c in enumerate(coeffs[1:], start=1):
        Phi = Phi + c * np.linalg.matrix_power(A, n - i)
    Qc = controllability(A, B)
    e_n = np.zeros((1, n))
    e_n[0, -1] = 1.0
    K = e_n @ np.linalg.inv(Qc) @ Phi
    return np.real(K).flatten()


Qc = controllability(A, B)
Qo = observability(A, C)
n = A.shape[0]

print("A =\n", A)
print("eig(A) =", np.round(np.linalg.eigvals(A), 3))
print(f"\nQc =\n{Qc}\nrank(Qc) = {np.linalg.matrix_rank(Qc)} / {n}  → 能控: {np.linalg.matrix_rank(Qc) == n}")
print(f"\nQo =\n{Qo}\nrank(Qo) = {np.linalg.matrix_rank(Qo)} / {n}  → 能观: {np.linalg.matrix_rank(Qo) == n}")

K = ackermann(A, B, TARGET_POLES)
print(f"\nAckermann: 目标极点 {TARGET_POLES} → K = {np.round(K, 3)}")
A_cl = A - B @ K.reshape(1, -1)
print("闭环特征值 =", np.round(np.linalg.eigvals(A_cl), 3))

t = np.linspace(0, 4, 800)
sys_open = signal.StateSpace(A, B, C, D)
sys_cl = signal.StateSpace(A_cl, B, C, D)
t1, y1 = signal.step(sys_open, T=t)
t2, y2 = signal.step(sys_cl, T=t)

fig, ax = plt.subplots(figsize=(8, 4.6))
ax.plot(t1, y1, lw=1.6, label="open loop")
ax.plot(t2, y2, lw=1.6, label=f"closed loop (poles {TARGET_POLES})")
ax.set_xlabel("time (s)")
ax.set_ylabel("output")
ax.set_title("State feedback: pole placement changes the response")
ax.legend(fontsize=9)
ax.grid(True, alpha=0.3)
fig.tight_layout()
fig.savefig(os.path.join(OUT, "05_state_space.png"), dpi=150)

print("\nsaved:", os.path.join(OUT, "05_state_space.png"))
print("观察要点：同一对象，只改反馈增益 K，极点从 -1,-2 移到 -4±2j，响应明显变快且振荡可控。")
