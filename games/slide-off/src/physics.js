(function (root) {
  'use strict';

  const Rng = root.SlideRng;

  const PHYS = {
    speedK: 2.5,
    refMass: 0.8,
    massExp: 0.22,
    dt: 1 / 120,
    maxSeconds: 45,
    // 内部模拟距离统一压到更易读的米数，比例固定，不影响相对胜负。
    distanceScale: 0.42
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /**
   * 把赛道条件叠加到物品参数上，返回一个派生物品。
   * 只影响“同一件东西在这条道上表现如何”，双方条件完全相同。
   */
  function applyCondition(item, cond) {
    const m = cond && cond.mods;
    if (!m) return item;
    const out = {};
    for (const key in item) out[key] = item[key];
    out.friction = item.friction * (m.friction || 1);
    out.rollResistance = item.rollResistance * (m.roll || 1);
    out.launchEfficiency = item.launchEfficiency * (m.launch || 1);
    out.wobble = clamp(item.wobble * (m.wobble || 1), 0, 1);
    out.stability = clamp(item.stability + (m.stability || 0), 0.05, 0.98);
    out.conditionId = cond.id;
    return out;
  }

  /** 翻倒概率：稳定性越低越容易翻，但不会超过 90% */
  function tipChance(item) {
    const risk = Math.pow(1 - item.stability, 1.6) * 1.15;
    return Math.max(0, Math.min(0.9, risk));
  }

  function launchSpeed(item, jitter) {
    return (
      PHYS.speedK *
      Math.pow(PHYS.refMass / item.mass, PHYS.massExp) *
      item.launchEfficiency *
      jitter
    );
  }

  /**
   * 一次性把整段滑行算完，动画只负责回放。
   * 这样判定与动画永远一致，也不会出现“看着领先却判输”。
   */
  function simulate(item, seed, cond) {
    const tuned = applyCondition(item, cond);
    const rng = Rng.mulberry32(seed);
    const jitter = 0.97 + rng() * 0.06;
    const v0 = launchSpeed(tuned, jitter);
    const baseDecel = tuned.friction + tuned.rollResistance;
    const nominalDistance = (v0 * v0) / (2 * baseDecel);

    const willFail = rng() < tipChance(tuned);
    const window = tuned.failWindow || [0.2, 0.75];
    const failFraction = window[0] + rng() * (window[1] - window[0]);
    const failDistance = willFail ? nominalDistance * failFraction : Infinity;
    const wobblePhase = rng() * Math.PI * 2;
    const wobbleRate = 2.4 + rng() * 1.6;

    let v = v0;
    let x = 0;
    let t = 0;
    let decel = baseDecel;
    let failed = false;
    let failTime = -1;
    let failAt = -1;
    const samples = [{ t: 0, x: 0, v: v0, lateral: 0 }];

    while (v > 0.015 && t < PHYS.maxSeconds) {
      v = Math.max(0, v - decel * PHYS.dt);
      x += v * PHYS.dt;
      t += PHYS.dt;

      if (!failed && x >= failDistance) {
        failed = true;
        failTime = t;
        failAt = x;
        if (tuned.failMode === 'stop') {
          v = Math.min(v, 0.18);
          decel = 3.2;
        } else {
          v *= 0.5;
          decel = baseDecel + 0.16 + (1 - tuned.stability) * 0.45;
        }
      }

      const lateral =
        Math.sin(t * wobbleRate + wobblePhase) *
        tuned.wobble *
        Math.min(1, v / 1.2) *
        0.85;

      samples.push({ t: t, x: x, v: v, lateral: lateral });
    }

    samples.forEach(function (sample) {
      sample.x *= PHYS.distanceScale;
    });

    return {
      itemId: item.id,
      conditionId: cond ? cond.id : null,
      distance: x * PHYS.distanceScale,
      duration: t,
      v0: v0,
      decel: baseDecel,
      failed: failed,
      failMode: tuned.failMode,
      failTime: failTime,
      failAt: failAt * PHYS.distanceScale,
      samples: samples
    };
  }

  function sampleAt(result, time) {
    const samples = result.samples;
    if (time <= 0) return samples[0];
    const last = samples[samples.length - 1];
    if (time >= last.t) return last;
    const idx = Math.min(samples.length - 2, Math.floor(time / PHYS.dt));
    const a = samples[idx];
    const b = samples[idx + 1];
    const span = b.t - a.t || PHYS.dt;
    const k = (time - a.t) / span;
    return {
      t: time,
      x: a.x + (b.x - a.x) * k,
      v: a.v + (b.v - a.v) * k,
      lateral: a.lateral + (b.lateral - a.lateral) * k
    };
  }

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  /**
   * 采样一批结果，用于 AI 评估和卡片上的模糊属性条。
   * 同一物品 + 同一 seed 的结果固定，保证界面上的数据不会每帧乱跳。
   */
  function sampleStats(item, seed, count, cond) {
    const n = count || 260;
    const values = [];
    let sum = 0;
    let tips = 0;
    for (let i = 0; i < n; i += 1) {
      const r = simulate(item, (seed + i * 2654435761) >>> 0, cond);
      values.push(r.distance);
      sum += r.distance;
      if (r.failed) tips += 1;
    }
    values.sort(function (a, b) {
      return a - b;
    });
    const mean = sum / n;
    let variance = 0;
    for (let i = 0; i < n; i += 1) {
      variance += (values[i] - mean) * (values[i] - mean);
    }
    return {
      values: values,
      mean: mean,
      sd: Math.sqrt(variance / n),
      p20: percentile(values, 0.2),
      p50: percentile(values, 0.5),
      p90: percentile(values, 0.9),
      failRate: tips / n
    };
  }

  /** 二分查找：a 中严格小于 x 的比例 */
  function shareBelow(sorted, x) {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    return lo / sorted.length;
  }

  /** 用两组采样估计 a 赢 b 的概率 */
  function winRate(aValues, bValues) {
    let total = 0;
    for (let i = 0; i < aValues.length; i += 1) {
      total += shareBelow(bValues, aValues[i]);
    }
    return total / aValues.length;
  }

  root.SlidePhysics = {
    PHYS: PHYS,
    applyCondition: applyCondition,
    tipChance: tipChance,
    launchSpeed: launchSpeed,
    simulate: simulate,
    sampleAt: sampleAt,
    sampleStats: sampleStats,
    percentile: percentile,
    winRate: winRate
  };
})(typeof window !== 'undefined' ? window : globalThis);
