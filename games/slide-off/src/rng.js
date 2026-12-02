(function (root) {
  'use strict';

  /** mulberry32：小而稳定的可复现随机数 */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeSeed() {
    return (Math.random() * 4294967296) >>> 0;
  }

  /** 从数组里按 Fisher-Yates 洗牌，返回新数组 */
  function shuffle(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  root.SlideRng = {
    mulberry32: mulberry32,
    hashString: hashString,
    makeSeed: makeSeed,
    shuffle: shuffle
  };
})(typeof window !== 'undefined' ? window : globalThis);
