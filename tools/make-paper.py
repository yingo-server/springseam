"""生成可平铺的纸纹贴图：低频纸浆云斑 + 中频纤维 + 高频齿面颗粒。
输出 RGBA：RGB 为亮度（实际只用 alpha），alpha 越大越"脏"，叠在纯白上就是纸。
"""
import numpy as np
from PIL import Image, ImageFilter
import random

random.seed(11)
rng = np.random.default_rng(20261130)

S = 640  # 贴图边长


def periodic_noise(size, cells):
    """在 cells×cells 的低分辨率随机场上做双线性上采样，边界环绕 → 可无缝平铺"""
    g = rng.random((cells, cells))
    # 行/列各扩一格用于环绕插值
    yy = np.linspace(0, cells, size, endpoint=False)
    xx = np.linspace(0, cells, size, endpoint=False)
    y0 = np.floor(yy).astype(int) % cells
    x0 = np.floor(xx).astype(int) % cells
    y1 = (y0 + 1) % cells
    x1 = (x0 + 1) % cells
    fy = (yy - np.floor(yy))[:, None]
    fx = (xx - np.floor(xx))[None, :]
    # 平滑插值权重（避免插值网格感）
    fy = fy * fy * (3 - 2 * fy)
    fx = fx * fx * (3 - 2 * fx)

    top = g[np.ix_(y0, x0)] * (1 - fx) + g[np.ix_(y0, x1)] * fx
    bot = g[np.ix_(y1, x0)] * (1 - fx) + g[np.ix_(y1, x1)] * fx
    return top * (1 - fy) + bot * fy


# 1. 纸浆云斑（低频，多倍频）
mottle = (
    periodic_noise(S, 3) * 0.55
    + periodic_noise(S, 6) * 0.28
    + periodic_noise(S, 14) * 0.17
)
mottle = (mottle - mottle.min()) / (mottle.max() - mottle.min())

# 2. 中频纤维：短弧线
fib = Image.new("L", (S, S), 0)
from PIL import ImageDraw
d = ImageDraw.Draw(fib)
for _ in range(1400):
    x, y = random.uniform(0, S), random.uniform(0, S)
    ang = random.uniform(0, np.pi)
    ln = random.uniform(3, 16)
    x2, y2 = x + np.cos(ang) * ln, y + np.sin(ang) * ln
    v = random.randint(10, 55)
    d.line([(x, y), (x2, y2)], fill=v, width=1)
    # 横向缠绕，保证平铺无缝
    if x2 < 0 or x2 > S or y2 < 0 or y2 > S:
        d.line([(x - S, y), (x2 - S, y2)], fill=v, width=1)
        d.line([(x, y - S), (x2, y2 - S)], fill=v, width=1)
fib = fib.filter(ImageFilter.GaussianBlur(0.6))
fibn = np.asarray(fib, dtype=np.float32) / 255.0

# 3. 高频齿面颗粒
grain = rng.normal(0.5, 0.16, (S, S)).clip(0, 1)

# 4. 合成：细齿为主，云斑只做极轻的底噪
#    纸的观感 = 大量高频齿 + 一点点纤维 + 很不明显的厚薄差
mix = 0.18 * mottle + 0.22 * np.clip(fibn * 2.2, 0, 1) + 0.60 * grain
mix = (mix - mix.min()) / (mix.max() - mix.min())

dark = (1 - mix) ** 2

alpha = (dark * 168).astype(np.uint8)

rgba = np.zeros((S, S, 4), dtype=np.uint8)
rgba[..., 0] = 60
rgba[..., 1] = 58
rgba[..., 2] = 55
rgba[..., 3] = alpha

img = Image.fromarray(rgba, "RGBA").filter(ImageFilter.GaussianBlur(0.45))
img.save("/var/minis/workspace/yanzhe-wenzhe-poster/vendor/paper.png", optimize=True)
print("saved", img.size, "alpha mean", alpha.mean().round(1), "p95", np.percentile(alpha, 95).round(1), "max", alpha.max())
