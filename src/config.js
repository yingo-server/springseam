/**
 * config.js — 全部可调参数的唯一来源。
 * 视觉只有黑白两色；阴影与颗粒都是同色系的明暗层。
 */

export const TEXT = {
  blackOnWhite: '言者无罪',   // 白区 · 黑字
  whiteOnBlack: '闻者足戒',   // 黑区 · 白字
  subtitle: '良药苦口利于病，忠言逆耳利于行',
};

/** 初始角度（弧度）：Math.PI/3 = 60° */
export const INITIAL_ANGLE = Math.PI / 3;   // 默认 60 度

/** 指针落在圆心 ±N px 内视为角度噪声，不参与旋转 */
export const CENTER_DEAD_ZONE = 8;

/**
 * 运动参数：
 * 角度 = 拖动时直接跟随，松手后指数摩擦滑行（只减速，不回弹）
 * 轴心 = 欠阻尼弹簧，被拖偏后摆回中心
 */
export const PHYSICS = {
  pivot: { stiffness: 150, damping: 7 },     // ζ≈0.29：轴心的弹性，回中时摆得开
  pullFactor: 0.24,                          // 轴心最大位移（相对短边）
  pullCurve: 0.22,                           // 位移随距离饱和的特征长度（相对短边）
  angularBuffer: 0.16,                       // 近轴增益衰减区（相对短边）
  angularMinBuffer: 64,                      // 衰减区下限（px）
  angularExponent: 1.6,                      // 增益曲线陡度，越大近轴越黏
  deadZone: 8,                               // 距轴心 N px 内完全不计角
  friction: 5.0,                             // 指数摩擦（1/s）：越大滑得越短
  constFriction: 0.6,                       // 恒定摩擦（rad/s²）
  maxImpulse: 8,                            // 松手角速度上限（rad/s）
  stopOmega: 0.03,                           // 停止阈值（rad/s）
  maxSubstep: 1 / 300,                       // 积分子步
  epsilon: { pivot: 0.35 },                  // 轴心静止阈值（px）
};

/** CDN 资源（第一优先级，失败即回退本地 vendor） */
export const CDN = {
  titleFont:    'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@900&display=swap',
  subtitleFont: 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400&display=swap',
  resizeObserver:
    'https://cdn.jsdelivr.net/npm/resize-observer-polyfill@1.5.1/dist/ResizeObserver.es.js',
  subsetter: 'https://cdn.jsdelivr.net/npm/harfbuzzjs@0.4.7/hb-subset.wasm',
};

/** 本地 vendor（第二优先级，断网可用）
 *  ttf/otf 会先被子集化再缓存；woff2 直接整包用（浏览器会自己按字节缓存） */
export const LOCAL = {
  // 本地字体切片样式（tools/fetch-fonts.py 生成，只含当前文案用到的字）
  css: './vendor/fonts/noto.css',
  titleFonts: [
    { family: '庞门正道标题体', weight: '900', url: './vendor/fonts/PangMenZhengDao.ttf' },
    { family: '庞门正道标题体', weight: '900', url: './vendor/fonts/PangMenZhengDao.woff2' },
  ],
  subtitleFonts: [
    { family: '汉仪报宋简', weight: '400', url: './vendor/fonts/HanYiBaoSongJian.ttf' },
    { family: '汉仪报宋简', weight: '400', url: './vendor/fonts/HanYiBaoSongJian.woff2' },
  ],
  resizeObserver: './vendor/resize-observer-polyfill.js',
  subsetter: './vendor/hb-subset.wasm',
};

/** 回退链超时（ms）：宁可早点放弃 CDN，也不要吊着首屏 */
export const TIMEOUT = {
  fontStylesheet: 2500,
  fontFace: 2000,
  lib: 2000,
  subsetter: 6000,
  fontBuffer: 6000,
};
