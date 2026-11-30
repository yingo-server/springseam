# 双相：言者无罪 / 闻者足戒

一张 16:9 的黑白海报。分割线不画线，只有一道折痕阴影；「言者无罪」和「闻者足戒」两层字互相盖着，被这条线切开。拖画面上任何地方都能转它。

---

## 手感

| 部件 | 行为 |
|---|---|
| **旋转** | 拖动时**直接跟手**；松手后按指数摩擦滑行——只减速，不回头，不吸附 |
| **旋转轴** | 不是焊死在画面中心：轴心挂在弹簧上，被拖偏后会摆回中心 |
| **近轴缓冲** | 指针越靠近轴心，转动增益越低（`r=30px` 时约 5%）。贴着轴绕一圈，分割线只转十几度，不会「剧烈旋转」 |
| **分割线** | 没有颜色、没有线宽；只有 `box-shadow` 的折痕，黑区看不见、白区是一道柔边 |
| **默认角度** | 60°（`INITIAL_ANGLE = Math.PI / 3`） |

参数全在 `src/config.js` 的 `PHYSICS`：

```js
pivot: { stiffness: 150, damping: 7 }  // 轴心弹簧：ζ≈0.29，回中会摆两下
pullFactor: 0.24   // 轴心最大位移（相对短边）
pullCurve: 0.22    // 位移随距离饱和的特征长度
angularBuffer: 0.16 + angularMinBuffer: 64  // 近轴增益衰减区
angularExponent: 1.6  // 越大，近轴越「黏」
friction: 5.0      // 松手后的滑行距离 ≈ ω/5
constFriction: 0.6 // 保证最后真的停下
```

---

## 目录架构

```
yanzhe-wenzhe-poster/
├── index.html            # 唯一 HTML：骨架 + 全部 CSS（外部文件只有 .js）
├── bump.sh               # 改完代码跑一次：给所有 ?v= 换时间戳，绕开缓存
├── src/
│   ├── config.js         # 文案 / 角度 / 物理 / 字体与 CDN 资源清单（唯一配置源）
│   ├── geometry.js       # 纯函数：角度解包、支持轴心偏移的裁剪多边形
│   ├── physics.js        # 角速度滑行 + 轴心弹簧 + 近轴增益（纯计算）
│   ├── pointer.js        # Pointer Events + 指针捕获，只测量不渲染
│   ├── scene.js          # DOM 构建 + 测量 + 渲染（3 个 clip-path，其余全是 transform）
│   ├── fontsubset.js     # hb-subset.wasm：浏览器端把字体裁到当前文案的字
│   ├── fontcache.js      # Cache Storage：子集按「字族+字重+文本指纹」缓存
│   ├── fonts.js          # 本地子集 → CDN → 系统栈 的三级字体链
│   ├── resize.js         # 尺寸监听：原生 RO → CDN polyfill → 本地 → window.resize
│   └── main.js           # 装配 + rAF 循环 + 降级开关
├── tools/
│   ├── make-paper.py     # 纸纹：高度图 + 右上来光打阴影
│   ├── make-ink.py       # 墨量贴图（文字 mask）
│   ├── make-light.py     # 晨光：平行四边形窗格光斑
│   └── fetch-fonts.py    # 把 Google Fonts 切片抓到本地（改文案后重跑）
└── vendor/
    ├── fonts/
    │   ├── noto.css      # 只含当前文案用到的 unicode-range 分片
    │   ├── slices/       # 20 个 woff2，约 700KB
    │   └── (可选) 完整 ttf/otf，会被子集化
    ├── hb-subset.wasm    # 子集器（本地副本，断网也能裁）
    ├── paper.png         # 纸纹：高度图打光后的明暗
    ├── window.png        # 晨光光斑（平行四边形 + 窗棂）
    ├── ink.png           # 墨量浓淡，当文字 mask
    └── resize-observer-polyfill.js
```

依赖单向：`main → {scene, pointer, physics, fonts} → {geometry, cache, subset} → config`。
`geometry` / `physics` 不碰 DOM，可以脱离浏览器单测。

---

## 字体：前端裁切 + 缓存

文案改了不用换字体文件，流程是：

```
读文案 → 取唯一字符 → 查缓存（键 = 字族+字重+文本指纹）
        ├─ 命中：直接 FontFace 注册，0 下载
        └─ 未命中：fetch 完整字体(ttf/otf) → hb-subset.wasm 裁到这些字
                   → 注册成功才写入 Cache Storage → 下次直接用
```

- 改了文案 → 指纹变 → 自动生成新子集；旧子集还躺在缓存里，改回去立刻命中。
- 子集字体如果连一个字形都没有（字体里没这些字），注册会失败，**自动退回完整字体**，不会白屏。
- woff2 输入跳过了子集（需要 brotli 重打包），直接用整包，浏览器自己按字节缓存。
- 本地没有字体文件时走 Google Fonts（它本身按 `unicode-range` 切片，浏览器只下用到的那几片）。

调试：

```js
__poster.fontSources            // { title: 'local' | 'cdn' | 'fallback', sub: ... }
__poster.fontTools.cacheClear() // 清空子集缓存
__poster.reloadFonts({ blackOnWhite:'…', whiteOnBlack:'…', subtitle:'…' })
```

放字体有两种：把 `PangMenZhengDao.ttf` / `HanYiBaoSongJian.ttf` 丢进 `vendor/fonts/`（走 wasm 子集化），或者重跑 `tools/fetch-fonts.py` 拉一份 Noto 切片。

---

## 纸纹

`vendor/paper.png` 是 640×640 的可平铺贴图，由 `tools/make-paper.py` 生成：

| 层 | 频率 | 权重 | 作用 |
|---|---|---|---|
| 纸浆云斑 | 3 / 6 / 14 格 | 18% | 厚薄不匀，很轻 |
| 纤维 | 0.6px 高斯后的短弧线 | 22% | 纸的"筋" |
| 齿面颗粒 | 逐像素 | 60% | 手能摸到的细齿 |

整体 alpha 均值 ≈ 48/255，CSS `opacity:.7`，最终压白约 12%——刚好看得出是纸，又不脏。

调整方式（改完重跑）：

```sh
python3 tools/make-paper.py          # 重新生成贴图
# 强度：改脚本里 alpha = (dark * 168)
# 粗细：改 background-size:620px（数值越小颗粒越大）
# 关掉：?fx=off 或改 index.html 里的 opacity
```

粘贴在白区内部（`#layer-white::after`），跟着裁剪走，黑区保持纯 `#000`，不会和上下留边出现色差断缝。

---

## 光

一盏假设的窗在右上角，入射线 45°、掠射 40°。

- **纸面**：`paper.png` 不是噪点，是先造 height field 再按右上来光打一遍明暗
  （高通之后只给细齿打光，避免整片像抹灰）。
- **光斑**：`window.png`，一块斜的平行四边形 + 两竖一横窗棂 + 四边框，高斯模糊当投影边。
  它长在白区内部，被分割线裁住，光落不到黑区。
- **暖冷**：白区是暖白纸（`#fbf9f3` + 晨光贴图），黑区只留一层冷调径向渐变，
  越往右下越黑；白字用冷白 `#e9f0fb`，黑字用暖黑 `#0b0906`。
- **为什么是 PNG 不是 SVG**：带 `filter`/`mask` 的 SVG 当 `background-image`，
  在部分 WebKit 内核里会整层画白（实测这台设备直接白屏）。离线渲成 PNG 最稳。

---

## 性能

- 只有 **3 个**元素带 `clip-path`（白区 / 黑字层 / 白字层），标题与副标题共用同一次裁剪。
- `clip-path` 字符串与 `--angle` / `--ox` / `--oy` 都和上一帧比对，相同就不写，避免无谓的样式失效。
- 纸纹是白区里的一张静态贴图（640×640 可平铺，`background:repeat`），**不用 `mix-blend-mode`**（否则每帧全屏重混合）。
- 折痕阴影只有 4px / 16px 两层，没有大范围光晕。
- 物理静止后 rAF 自动停，不空转耗电。

---

## 运行 / 开关

ESM 需要 HTTP 环境（`file://` 会被 CORS 拦）：

```sh
cd yanzhe-wenzhe-poster && python3 -m http.server 8765    # → http://localhost:8765
```

或直接打开 `minis://workspace/yanzhe-wenzhe-poster/index.html`。

| 开关 | 作用 |
|---|---|
| `?fx=off` | 关掉颗粒、暗角、折痕，回到纯平双色 |
| `?motion=calm` | 摩擦加大、几乎不滑行（系统「减少动态效果」时自动生效） |
| `./bump.sh` | 改完代码把 `?v=` 换成当前时间戳，绕开模块缓存 |

---

## 回退链

仓库自包含，断网直接开。CDN 只作兜底：

| 资源 | 1️⃣ 本地（默认） | 2️⃣ 本地完整字体 | 3️⃣ 兜底 |
|---|---|---|---|
| 主标题字体 | `vendor/fonts/noto.css` + slices | `vendor/fonts/PangMenZhengDao.ttf/.woff2` | Google Fonts → `PingFang SC / 微软雅黑` |
| 副标题字体 | 同上 | `vendor/fonts/HanYiBaoSongJian.ttf/.woff2` | Google Fonts → `SimSun / serif` |
| 子集器 wasm | `vendor/hb-subset.wasm` | — | jsDelivr `harfbuzzjs`，再不行跳过裁剪 |
| 尺寸监听 | `vendor/resize-observer-polyfill.js` | — | jsDelivr 同名 ESM → `window.resize` |

每跳都有超时；字体只改 `font-family` 优先级，不动字号行高，切换不会造成布局位移。

---

## 与首版规格文档的差异

| 原文档 | 现在 |
|---|---|
| 红 / 黑 / 白三色，红线分割 | 纯黑白，分割线不可见，只有折痕阴影 |
| 轴心固定在容器中心 | 轴心弹簧，可被拖偏并回中 |
| 禁止缓动 / 惯性 / 回弹 | 松手有惯性滑行；轴心有回弹（旋转本身不回弹） |
| 禁止阴影 / 纹理 | 折痕阴影、纸感颗粒、暗角（`?fx=off` 可完全退回） |
| 单文件、零依赖 | ESM 多文件 + CDN（三级回退）+ wasm 子集化 |
| 副标题不参与裁剪 | 副标题同样是双色蒙层，跟随分割线 |

保留的硬约束：严格 16:9 居中、任意角度覆盖全屏、两层文字像素级重合、切口无错位、无自动动画。
