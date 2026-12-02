(function (root) {
  'use strict';

  const Physics = root.SlidePhysics;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function softmax(items, weights, temperature) {
    const t = Math.max(0.5, temperature);
    let maxW = -Infinity;
    const exps = weights.map(function (w) {
      const e = Math.exp((w - 0) / t);
      if (e > maxW) maxW = e;
      return e;
    });
    const scaled = exps.map(function (e) {
      return Math.exp(Math.log(e) - Math.log(maxW));
    });
    const sum = scaled.reduce(function (a, b) {
      return a + b;
    }, 0) || 1;
    const out = {};
    items.forEach(function (item, i) {
      out[item.id] = scaled[i] / sum;
    });
    return out;
  }

  /**
   * 给一个物品在当前局面下的“值”。
   * 落后时偏向高方差赌上限，领先时偏向稳定拿分。
   */
  function valueOf(stats, item, ctx) {
    const diff = ctx.myScore - ctx.oppScore;
    const risk = clamp(-diff * 0.45, -0.9, 1.1);
    let value = stats.mean + risk * stats.sd;

    const mustWin = ctx.target - ctx.myScore >= ctx.roundsLeft;
    if (item.tier === 'ace' && !mustWin) {
      value -= 1.7;
    }
    return value;
  }

  /**
   * 预测对手会出什么。
   * 假设对手大致理性，并根据玩家过往是否爱赌做一点温度修正。
   */
  function predictWeights(items, statsMap, ctx, profile) {
    const gamble = profile && typeof profile.gamble === 'number' ? profile.gamble : 0.5;
    const values = items.map(function (item) {
      let v = valueOf(statsMap[item.id], item, ctx);
      if (item.tier === 'powder' || item.tier === 'trap') {
        v += (gamble - 0.5) * 6;
      }
      return v;
    });
    const temperature = 2.4 - gamble * 0.8;
    return softmax(items, values, temperature);
  }

  /**
   * AI 出手。
   * difficulty: easy | normal | hard
   */
  function choose(options) {
    const items = options.items;
    const statsMap = options.statsMap;
    const ctx = options.ctx;
    const difficulty = options.difficulty || 'normal';
    const rng = options.rng;

    if (!items.length) return null;
    if (items.length === 1) return items[0];

    if (difficulty === 'easy') {
      const sorted = items.slice().sort(function (a, b) {
        return valueOf(statsMap[b.id], b, ctx) - valueOf(statsMap[a.id], a, ctx);
      });
      if (rng() < 0.45) {
        return items[Math.floor(rng() * items.length)];
      }
      const pool = sorted.slice(0, Math.max(2, Math.ceil(items.length * 0.6)));
      return pool[Math.floor(rng() * pool.length)];
    }

    if (difficulty === 'normal') {
      let best = null;
      let bestScore = -Infinity;
      items.forEach(function (item) {
        const score = valueOf(statsMap[item.id], item, ctx) + (rng() - 0.5) * 2.4;
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      });
      return best;
    }

    // hard：拿“对手可能出什么”的分布来算胜率
    const opponentItems = options.opponentItems && options.opponentItems.length
      ? options.opponentItems
      : items;
    const weights = predictWeights(opponentItems, statsMap, ctx, options.profile);
    const mustWin = ctx.target - ctx.myScore >= ctx.roundsLeft;
    const acePenalty = typeof options.acePenalty === 'number' ? options.acePenalty : 0.1;

    let best = null;
    let bestScore = -Infinity;
    items.forEach(function (candidate) {
      const own = statsMap[candidate.id].values;
      let pWin = 0;
      opponentItems.forEach(function (other) {
        const w = weights[other.id] || 0;
        if (w <= 0) return;
        pWin += w * Physics.winRate(own, statsMap[other.id].values);
      });
      let score = pWin;
      if (candidate.tier === 'ace' && !mustWin) score -= acePenalty;
      if (candidate.tier === 'trap') score -= 0.04;
      score += (rng() - 0.5) * 0.03;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    });
    return best || items[0];
  }

  root.SlideAI = {
    choose: choose,
    valueOf: valueOf,
    predictWeights: predictWeights
  };
})(typeof window !== 'undefined' ? window : globalThis);
