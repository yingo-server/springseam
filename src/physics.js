/**
 * physics.js — 两套不同的运动：
 *   角度：拖动时按「半径增益」跟随 —— 指针越靠近轴心，转动越被压住；
 *         松手后按指数摩擦滑行，只减速、不回弹。
 *   轴心：欠阻尼弹簧。拖动时被指针拽偏（非线性饱和），松手后摆回中心。
 *         近轴拖动产生的剧烈角度变化，就是被这套轴心位移吃掉、缓冲掉的。
 * 纯计算，不碰 DOM；step(dt) 内部自动分子步。
 */

export function createSpring({ stiffness, damping, value = 0, epsilon = 0.001 }) {
  const s = {
    value,
    velocity: 0,
    target: value,
    step(dt) {
      const accel = -stiffness * (s.value - s.target) - damping * s.velocity;
      s.velocity += accel * dt;
      s.value += s.velocity * dt;
    },
    get settled() {
      return Math.abs(s.value - s.target) < epsilon && Math.abs(s.velocity) < epsilon * 10;
    },
  };
  return s;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * @param {object} opts
 * @param {number} opts.initialAngle 初始角度（弧度）
 * @param {object} opts.physics      config.PHYSICS
 */
export function createSystem({ initialAngle = 0, physics }) {
  const ox = createSpring({
    stiffness: physics.pivot.stiffness,
    damping: physics.pivot.damping,
    value: 0,
    epsilon: physics.epsilon.pivot,
  });
  const oy = createSpring({
    stiffness: physics.pivot.stiffness,
    damping: physics.pivot.damping,
    value: 0,
    epsilon: physics.epsilon.pivot,
  });

  let theta = initialAngle;
  let omega = 0;
  let mode = 'idle';                 // idle | drag | coast
  let bounds = { W: 1000, H: 562 };
  let lastRadius = 0;

  const state = { theta, ox: 0, oy: 0 };

  /** 半径增益：贴着轴心为 0（完全不转），离开 buffered 半径后为 1 */
  function angularGain(radius) {
    const r0 = physics.deadZone;
    const buffer = Math.max(physics.angularMinBuffer, Math.min(bounds.W, bounds.H) * physics.angularBuffer);
    const r1 = r0 + buffer;
    if (radius <= r0) return 0;
    if (radius >= r1) return 1;
    return Math.pow((radius - r0) / (r1 - r0), physics.angularExponent);
  }

  const api = {
    state,

    get mode() { return mode; },
    get omega() { return omega; },
    get gain() { return angularGain(lastRadius); },

    setBounds(W, H) { bounds = { W, H }; },

    beginDrag() {
      omega = 0;
      mode = 'drag';
    },

    /**
     * 拖动中：只吃「指针转角增量」，乘上半径增益后再累加。
     * @param {number} delta  本次解包后的角度增量（弧度）
     * @param {number} dt     距上次的角度采样间隔（秒）
     * @param {number} dx,dy  指针相对容器中心的偏移（px）
     * @param {number} radius 指针到中心的距离（px）
     */
    dragBy(delta, dt, dx, dy, radius) {
      lastRadius = radius;
      if (mode !== 'drag') mode = 'drag';

      const applied = delta * angularGain(radius);
      theta += applied;
      if (dt > 0) omega = omega * 0.6 + (applied / dt) * 0.4;

      api.setPull(dx, dy);
    },

    setPull(dx, dy) {
      const short = Math.min(bounds.W, bounds.H);
      const max = short * physics.pullFactor;
      const scale = Math.max(1, short * physics.pullCurve);
      const len = Math.hypot(dx, dy);

      if (len < 0.001) {
        ox.target = 0;
        oy.target = 0;
        return;
      }
      // 非线性饱和：贴近轴心时也会被明显推开，远离后不再继续放大
      const mag = max * (1 - Math.exp(-len / scale));
      ox.target = (dx / len) * mag;
      oy.target = (dy / len) * mag;
    },

    releasePull() {
      ox.target = 0;
      oy.target = 0;
    },

    /**
     * 松手：只留角速度做滑行；轴心开始回中。
     * @param {boolean} stale 松手前已静置 >140ms，则视为没有速度
     */
    endDrag(stale) {
      if (stale) omega = 0;
      omega = clamp(omega, -physics.maxImpulse, physics.maxImpulse);
      mode = Math.abs(omega) > physics.stopOmega ? 'coast' : 'idle';
      if (mode === 'idle') omega = 0;
      api.releasePull();
    },

    /** 推进一帧；返回是否仍在运动 */
    step(dt) {
      const clamped = Math.min(dt, 0.05);
      const substeps = Math.max(1, Math.ceil(clamped / physics.maxSubstep));
      const h = clamped / substeps;

      for (let i = 0; i < substeps; i++) {
        if (mode === 'coast') {
          theta += omega * h;
          omega *= Math.exp(-physics.friction * h);              // 指数摩擦：越转越慢
          omega -= Math.sign(omega) * physics.constFriction * h; // 恒定摩擦：保证收敛到 0
          if (Math.abs(omega) < physics.stopOmega) {
            omega = 0;
            mode = 'idle';
          }
        }
        ox.step(h);
        oy.step(h);
      }

      state.theta = theta;
      state.ox = ox.value;
      state.oy = oy.value;

      return mode === 'coast' || !(ox.settled && oy.settled);
    },
  };

  return api;
}
