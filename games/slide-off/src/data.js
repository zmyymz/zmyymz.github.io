(function (root) {
  'use strict';

  /**
   * 物品池。
   * tier: ace 王牌 / core 主力 / powder 火药 / trap 陷阱
   *
   * 物理参数含义：
   *   mass             质量，越重初速越低
   *   launchEfficiency 释放效率，发射架把物品推出去的转化率
   *   friction         与地面的滑动摩擦
   *   rollResistance   滚动阻力
   *   stability        0~1，越高越不容易翻倒
   *   wobble           0~1，只影响滚动时的左右摆动画
   *   failMode         tip 翻倒减速 / stop 直接停下
   */
  const ITEMS = [
    {
      id: 'tennis',
      name: '网球',
      icon: '🎾',
      tier: 'ace',
      mass: 0.6,
      launchEfficiency: 1.02,
      friction: 0.095,
      rollResistance: 0.05,
      stability: 0.8,
      wobble: 0.16,
    spin: 1,
      failMode: 'tip',
      tags: ['轻', '圆', '手感好'],
      desc: '理论上很圆，理论上。'
    },
    {
      id: 'bowling',
      name: '保龄球',
      icon: '🎳',
      tier: 'ace',
      mass: 6,
      launchEfficiency: 0.97,
      friction: 0.035,
      rollResistance: 0.02,
      stability: 0.97,
      wobble: 0.05,
    spin: 0.08,
      failMode: 'tip',
      tags: ['重', '稳', '启动慢'],
      desc: '启动慢，后程稳，像在思考人生。'
    },
    {
      id: 'watermelon',
      name: '西瓜',
      icon: '🍉',
      tier: 'ace',
      mass: 3.2,
      launchEfficiency: 0.92,
      friction: 0.038,
      rollResistance: 0.022,
      stability: 0.9,
      wobble: 0.12,
    spin: 0.85,
      failMode: 'tip',
      tags: ['重', '圆', '后程强'],
      desc: '沉重、圆润，赌它不裂。'
    },
    {
      id: 'shampoo',
      name: '沐浴露',
      icon: '🧴',
      tier: 'core',
      mass: 0.9,
      launchEfficiency: 1.0,
      friction: 0.095,
      rollResistance: 0.06,
      stability: 0.66,
      wobble: 0.26,
    spin: 0.7,
      failMode: 'tip',
      tags: ['圆柱', '中速', '会歪'],
      desc: '圆柱体的尊严，全看这一下。'
    },
    {
      id: 'apple',
      name: '苹果',
      icon: '🍎',
      tier: 'core',
      mass: 0.5,
      launchEfficiency: 0.93,
      friction: 0.115,
      rollResistance: 0.062,
      stability: 0.72,
      wobble: 0.2,
    spin: 1,
      failMode: 'tip',
      tags: ['小圆', '中等', '略抖'],
      desc: '滚两下就开始怀疑自己。'
    },
    {
      id: 'orange',
      name: '橙子',
      icon: '🍊',
      tier: 'core',
      mass: 0.55,
      launchEfficiency: 0.96,
      friction: 0.12,
      rollResistance: 0.075,
      stability: 0.68,
      wobble: 0.24,
    spin: 1,
      failMode: 'tip',
      tags: ['小圆', '中等', '路线偏'],
      desc: '苹果的表弟，稍微不圆一点。'
    },
    {
      id: 'book',
      name: '书',
      icon: '📕',
      tier: 'core',
      mass: 1.6,
      launchEfficiency: 0.95,
      friction: 0.09,
      rollResistance: 0.04,
      stability: 0.96,
      wobble: 0.03,
    spin: 0.04,
      failMode: 'tip',
      tags: ['重', '很稳', '不翻'],
      desc: '知识就是阻力，但它从不翻车。'
    },
    {
      id: 'paper',
      name: '卷纸',
      icon: '🧻',
      tier: 'powder',
      mass: 0.4,
      launchEfficiency: 0.96,
      friction: 0.098,
      rollResistance: 0.072,
      stability: 0.46,
      wobble: 0.55,
    spin: 0.9,
      failMode: 'tip',
      tags: ['能滚', '轻', '易翻'],
      desc: '能滚，但方向感很差。'
    },
    {
      id: 'duck',
      name: '橡皮鸭',
      icon: '🦆',
      tier: 'powder',
      mass: 0.35,
      launchEfficiency: 0.86,
      friction: 0.08,
      rollResistance: 0.066,
      stability: 0.38,
      wobble: 0.7,
    spin: 0.12,
      failMode: 'tip',
      tags: ['轻', '怪', '高方差'],
      desc: '它看起来很开心，它不知道要去哪。'
    },
    {
      id: 'bottle',
      name: '塑料瓶',
      icon: '🥤',
      tier: 'powder',
      mass: 0.25,
      launchEfficiency: 1.08,
      friction: 0.15,
      rollResistance: 0.08,
      stability: 0.42,
      wobble: 0.5,
    spin: 0.6,
      failMode: 'tip',
      tags: ['轻', '快', '飘'],
      desc: '轻，快，飘。'
    },
    {
      id: 'balloon',
      name: '气球',
      icon: '🎈',
      tier: 'trap',
      mass: 0.18,
      launchEfficiency: 1.15,
      friction: 0.12,
      rollResistance: 0.066,
      stability: 0.24,
      wobble: 0.35,
    spin: 0.2,
      failMode: 'stop',
      failWindow: [0.1, 0.35],
      tags: ['极轻', '要么飞', '要么没'],
      desc: '要么飞出去，要么当场没有。'
    },
    {
      id: 'spoon',
      name: '勺子',
      icon: '🥄',
      tier: 'trap',
      mass: 0.2,
      launchEfficiency: 0.6,
      friction: 0.13,
      rollResistance: 0.1,
      stability: 0.5,
      wobble: 0.45,
    spin: 0.1,
      failMode: 'tip',
      tags: ['不圆', '滑不动', '陷阱'],
      desc: '它甚至不是圆的。'
    }
  ];

  const BY_ID = {};
  ITEMS.forEach(function (item) {
    BY_ID[item.id] = item;
  });

  const TIER_LABEL = {
    ace: '王牌',
    core: '主力',
    powder: '火药',
    trap: '陷阱'
  };

  /** 每局发牌：2 王牌 / 3 主力 / 2 火药 / 1 陷阱 */
  const DEAL_RECIPE = [
    ['ace', 2],
    ['core', 3],
    ['powder', 2],
    ['trap', 1]
  ];

  /**
   * 每轮赛道条件。
   * 同一条滑道对双方一视同仁，但会改变“谁的牌在这条道上更强”。
   * mods 是乘数（friction / roll / launch / wobble），stability 是加值。
   */
  const CONDITIONS = [
    {
      id: 'dry',
      name: '标准跑道',
      icon: '🏟️',
      weight: 3,
      desc: '没有额外加成，按牌面实力比。',
      mods: {}
    },
    {
      id: 'wet',
      name: '湿滑跑道',
      icon: '💧',
      weight: 2,
      desc: '摩擦 -22%，但谁都不太站得住。',
      mods: { friction: 0.78, stability: -0.12 }
    },
    {
      id: 'slope',
      name: '下坡开局',
      icon: '⛰️',
      weight: 2,
      desc: '起手 +12%，但落地更容易歪。',
      mods: { launch: 1.12, stability: -0.1 }
    },
    {
      id: 'rough',
      name: '粗糙地面',
      icon: '🧱',
      weight: 2,
      desc: '摩擦 +26%，但抓地更稳。',
      mods: { friction: 1.26, stability: 0.1 }
    },
    {
      id: 'wind',
      name: '侧风逆风',
      icon: '🌬️',
      weight: 2,
      desc: '起手 -6%，横向摆动加倍，轻的东西被吹着走。',
      mods: { wobble: 2.4, stability: -0.1, launch: 0.94 }
    }
  ];

  const CONFIG = {
    targetScore: 5,
    handSize: 8,
    pickSeconds: 12,
    revealMs: 1500,
    countdownStepMs: 620,
    raceMs: 4200,
    resultMs: 2200
  };

  const COMMENTARY = {
    launch: [
      '{icon} {name}出发了。',
      '{icon} {side}{name}滑了出去。',
      '观众屏住呼吸，{name}在加速。'
    ],
    tip: [
      '{side}{name}发生了侧翻。',
      '{name}翻车了，翻得很彻底。',
      '{side}{name}滚歪了，滑道医生已就位。'
    ],
    pop: [
      '{name}爆了。就这样。',
      '{side}{name}没能坚持到最后。'
    ],
    overtake: [
      '反超！{side}暂时领先。',
      '{side}超了过去，全场哗然。'
    ],
    finish: [
      '{name}停在 {dist} 米。',
      '{side}{name}交出 {dist} 米的成绩。'
    ]
  };

  root.SlideData = {
    ITEMS: ITEMS,
    BY_ID: BY_ID,
    TIER_LABEL: TIER_LABEL,
    DEAL_RECIPE: DEAL_RECIPE,
    CONDITIONS: CONDITIONS,
    CONFIG: CONFIG,
    COMMENTARY: COMMENTARY
  };
})(typeof window !== 'undefined' ? window : globalThis);
