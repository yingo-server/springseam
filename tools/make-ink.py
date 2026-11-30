"""生成"墨量"贴图：低频墨迹浓淡（吸墨不匀），用作文字 mask。
alpha 越高 = 墨越实；数值落在 150~255，最多削掉约 40% 的墨，不会把字咬穿。
"""
import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(777)
S = 512


def periodic_noise(size, cells):
    g = rng.random((cells, cells))
    pos = np.linspace(0, cells, size, endpoint=False)
    i0 = np.floor(pos).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = pos - np.floor(pos)
    f = f * f * (3 - 2 * f)
    fy, fx = f[:, None], f[None, :]
    top = g[np.ix_(i0, i0)] * (1 - fx) + g[np.ix_(i0, i1)] * fx
    bot = g[np.ix_(i1, i0)] * (1 - fx) + g[np.ix_(i1, i1)] * fx
    return top * (1 - fy) + bot * fy


# 墨迹浓淡：两层低频，出大块的不匀；再加一点中频让边缘有颗粒
field = (
    periodic_noise(S, 4) * 0.55
    + periodic_noise(S, 9) * 0.30
    + periodic_noise(S, 22) * 0.15
)
field = (field - field.min()) / (field.max() - field.min())

# 压成 0~1 的"缺墨量"，整体只允许 0~0.42
lack = np.clip((field - 0.30) / 0.70, 0, 1) ** 1.6 * 0.22

alpha = ((1 - lack) * 255).astype(np.uint8)

rgba = np.zeros((S, S, 4), dtype=np.uint8)
rgba[..., 0:3] = 255
rgba[..., 3] = alpha

img = Image.fromarray(rgba, "RGBA").filter(ImageFilter.GaussianBlur(2.0))
img.save("/var/minis/workspace/yanzhe-wenzhe-poster/vendor/ink.png", optimize=True)
print("ink.png", img.size, "alpha min/mean/max",
      alpha.min(), int(alpha.mean()), alpha.max())
