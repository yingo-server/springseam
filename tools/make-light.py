"""生成"早上的窗光"贴图：平行四边形光斑 + 窗棂 + 柔边，直接渲染成 PNG。

为什么不用 SVG：带 filter/mask 的 SVG 当 background-image，在部分 WebKit
内核里会整层画白。这里离线算好一张 RGBA，浏览器只需贴图。

光从右上角进来（入射线 45°，掠射 40°），落在纸面上是斜的平行四边形。
输出 vendor/window.png（1600×900，随海报拉伸）。
"""
import os
import numpy as np
from PIL import Image, ImageFilter

W, H = 1600, 900

# 平行四边形三个角，第四个由平行四边形补出
A = np.array([300.0, -150.0])
B = np.array([1180.0, -60.0])
D = np.array([240.0, 780.0])
C = B + D - A

# 像素中心 → (u, v)，判断是否落在平行四边形内
ys, xs = np.mgrid[0:H, 0:W] + 0.5
P = np.stack([xs, ys], axis=-1)

M = np.array([[B[0] - A[0], D[0] - A[0]],
              [B[1] - A[1], D[1] - A[1]]])
Minv = np.linalg.inv(M)
rel = P - A
u = rel[..., 0] * Minv[0, 0] + rel[..., 1] * Minv[0, 1]
v = rel[..., 0] * Minv[1, 0] + rel[..., 1] * Minv[1, 1]

inside = (u > 0) & (u < 1) & (v > 0) & (v < 1)

# 光斑内部：靠近右上更亮
warm = np.array([255, 240, 208], dtype=np.float32)
glow = np.clip(1.0 - 0.55 * (v * 0.8 + (1 - u) * 0.4), 0, 1)
alpha = inside.astype(np.float32) * 0.88 * glow

# 窗棂：两竖一横，加四边框
bar = 0.008
for center in (1 / 3, 2 / 3):
    alpha[np.abs(u - center) < bar] *= 0.48
alpha[np.abs(v - 0.5) < bar] *= 0.52
edge = 0.008
alpha[(u < edge) | (u > 1 - edge) | (v < edge) | (v > 1 - edge)] *= 0.72

# 光斑整体从边缘往里收，避免出现硬边
feather = np.clip(np.minimum.reduce([
    u * 6, (1 - u) * 6, v * 5, (1 - v) * 5
]), 0, 1)
alpha *= feather

img = np.zeros((H, W, 4), dtype=np.uint8)
img[..., 0] = warm[0]
img[..., 1] = warm[1]
img[..., 2] = warm[2]
img[..., 3] = np.clip(alpha * 255, 0, 255).astype(np.uint8)

out = Image.fromarray(img, "RGBA").filter(ImageFilter.GaussianBlur(7))
path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    'vendor', 'window.png')
out.save(path, optimize=True)
print('written', path, 'alpha max', int(np.max(np.asarray(out)[..., 3])),
      'mean', int(np.mean(np.asarray(out)[..., 3])))
