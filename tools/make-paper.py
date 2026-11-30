"""纸纹贴图：先造一张"高度图"，再按一个方向的光做一遍明暗，最后压成 alpha。

为什么不是直接刷噪点：噪点只是亮度随机，看起来像电视雪花；纸的颗粒是起伏，
有坡面就有明暗，才有"能摸到"的质感。所以这里真正生成的是 height field，
alpha 由 height 的梯度算出来。

输出 vendor/paper.png（1024×1024，可平铺）。
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rng = np.random.default_rng(20261130)
S = 1024  # 贴图边长


def periodic_noise(size, cells, seed_shift=0):
    """cells×cells 随机场双线性平滑上采样，边界环绕 → 可无缝平铺"""
    g = np.random.default_rng(20261130 + seed_shift).random((cells, cells))
    pos = np.linspace(0, cells, size, endpoint=False)
    i0 = np.floor(pos).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = pos - np.floor(pos)
    f = f * f * (3 - 2 * f)
    fy, fx = f[:, None], f[None, :]
    top = g[np.ix_(i0, i0)] * (1 - fx) + g[np.ix_(i0, i1)] * fx
    bot = g[np.ix_(i1, i0)] * (1 - fx) + g[np.ix_(i1, i1)] * fx
    return top * (1 - fy) + bot * fy


# ---------------------------------------------------------------- 高度图
# 1) 纸幅起伏（很大很轻）：像纸从机器里出来时的不平整
waviness = periodic_noise(S, 2) * 0.55 + periodic_noise(S, 5, 1) * 0.45

# 2) 纸浆云斑（中等）：厚薄不匀
cloud = sum(w * periodic_noise(S, c, 10 + i) for i, (c, w) in enumerate(
    [(8, 0.42), (16, 0.28), (32, 0.18), (64, 0.12)]))

# 3) 齿面（高频）：真正挨着手的那层
tooth = sum(w * periodic_noise(S, c, 30 + i) for i, (c, w) in enumerate(
    [(128, 0.34), (256, 0.30), (512, 0.22), (1024, 0.14)]))

# 4) 纤维：弯的细条，有的凸起有的下陷
fib = Image.new("L", (S, S), 128)
d = ImageDraw.Draw(fib)
for _ in range(2600):
    x, y = rng.uniform(0, S), rng.uniform(0, S)
    ang = rng.uniform(0, 2 * np.pi)
    ln = rng.gamma(2.0, 9.0) + 4          # 长度长尾，偶尔很长
    curl = rng.normal(0, 0.25)
    pts = [(x, y)]
    for i in range(int(ln)):
        ang += curl * 0.12
        x += np.cos(ang)
        y += np.sin(ang)
        pts.append((x, y))
    v = int(rng.choice([70, 190], p=[0.55, 0.45]))   # 多数是谷，少数是脊
    d.line(pts, fill=v, width=1 + (rng.random() < 0.3))
fib = fib.filter(ImageFilter.GaussianBlur(0.9))
fibn = (np.asarray(fib, dtype=np.float32) - 128.0) / 128.0

height = (
    waviness * 0.55
    + cloud * 0.75
    + tooth * 1.0
    + fibn * 0.5
)

# ---------------------------------------------------------------- 打光
# 先做大尺度的高度（纸幅起伏 + 云斑），再把细节做高通：只给"齿"打光，
# 避免整片看起来像抹灰。真实纸就是细齿 + 很淡的大块厚薄差。
h_norm = (height - height.min()) / (height.max() - height.min())
h8 = Image.fromarray((h_norm * 255).astype(np.uint8), "L")
h_blur = np.asarray(h8.filter(ImageFilter.GaussianBlur(6)), dtype=np.float32) / 255.0
detail = h_norm - h_blur

gy, gx = np.gradient(detail)
Lx, Ly = 0.66, -0.75               # 光从右上角来：入射线 45°，掠射 40°
relief = (gx * Lx + gy * Ly) * 42.0

shade = np.clip(-relief, 0, 1) ** 1.0      # 只压暗背光面
body = np.clip(0.5 - h_blur, 0, 1) * 0.16  # 大块厚薄，很淡

alpha = np.clip((shade * 0.55 + body) * 255, 0, 255).astype(np.uint8)

rgba = np.zeros((S, S, 4), dtype=np.uint8)
# 暖纸：偏黄一点点，白区才不"冷塑料"
rgba[..., 0] = 62
rgba[..., 1] = 52
rgba[..., 2] = 38
rgba[..., 3] = alpha

img = Image.fromarray(rgba, "RGBA").filter(ImageFilter.GaussianBlur(0.3))
img.save("/var/minis/workspace/yanzhe-wenzhe-poster/vendor/paper.png", optimize=True)
print("paper.png", img.size, "alpha mean/p90/p99/max",
      int(alpha.mean()), int(np.percentile(alpha, 90)),
      int(np.percentile(alpha, 99)), int(alpha.max()))
