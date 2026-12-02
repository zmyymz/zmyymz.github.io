(function (root) {
  'use strict';

  const EMOJI_FONT =
    '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Segoe UI Symbol", sans-serif';

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function withAlpha(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function TrackRenderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.dotPattern = null;
    this.resize();
  }

  TrackRenderer.prototype.resize = function () {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.buildPattern();
  };

  TrackRenderer.prototype.buildPattern = function () {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(146,116,66,.10)';
    g.beginPath();
    g.arc(12, 12, 1.4, 0, Math.PI * 2);
    g.fill();
    this.dotPattern = this.ctx.createPattern(c, 'repeat');
  };

  TrackRenderer.prototype.draw = function (scene) {
    this.resize();
    const ctx = this.ctx;
    const W = this.w;
    const H = this.h;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const shake = scene.shake || 0;
    if (shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    // 奶油色体育馆地板
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fff8e8');
    bg.addColorStop(0.55, '#fbeacd');
    bg.addColorStop(1, '#f3dfbc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 顶部放射光
    ctx.save();
    ctx.translate(W * 0.5, -H * 0.22);
    const rays = 24;
    const radius = Math.max(W, H) * 1.6;
    for (let i = 0; i < rays; i += 2) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, (i / rays) * Math.PI * 2, ((i + 1) / rays) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,.26)';
      ctx.fill();
    }
    ctx.restore();

    // 半调网点
    if (this.dotPattern) {
      ctx.fillStyle = this.dotPattern;
      ctx.fillRect(0, 0, W, H);
    }

    // 竖直分带先算，横向留白要按滑道高度推物品尺寸
    const top = H * 0.155;
    const bottom = H * 0.855;
    const gap = H * 0.075;
    const bandH = Math.max(40, (bottom - top - gap) / 2);
    const redY = top + bandH / 2;
    const blueY = top + bandH + gap + bandH / 2;

    const itemSize = Math.max(24, Math.min(62, bandH * 0.66, this.w * 0.105));
    const cell = Math.max(4, Math.min(9, Math.round(bandH * 0.1)));
    const checkerW = cell * 2;

    // 横向：boardL..boardR 是白色底板，起跑线棋盘格紧贴底板内沿，
    // 0m 刻度 = 棋盘格右沿 = 物品前端出发点，三者共用一条线。
    const boardL = Math.max(34, W * 0.06);
    const boardR = Math.max(boardL + 120, W - Math.max(22, W * 0.035));
    const boardW = boardR - boardL;

    const view = Math.max(12, scene.viewWidth || 16);
    const startX = boardL + checkerW + 10;
    const endX = boardR - 10 - itemSize;
    const scale = Math.max(2, (endX - startX) / view);

    this._contentL = boardL;
    this._itemHalf = itemSize / 2;
    this._itemSize = itemSize;
    this._scale = scale;
    this._raceId = scene.raceId || '';

    const toX = function (m) {
      return startX + m * scale;
    };

    // 两条滑道
    const laneOpts = { startX: startX, cell: cell };
    this.lane(boardL, redY, boardW, bandH, '#ff4d5e', 'red', laneOpts);
    this.lane(boardL, blueY, boardW, bandH, '#2f9bff', 'blue', laneOpts);

    // 距离刻度
    const step = view > 40 ? 10 : 5;
    ctx.font = '700 10px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let m = 0; m <= view + 0.001; m += step) {
      const x = toX(m);
      if (x > endX + 2) break;
      ctx.strokeStyle = m === 0 ? 'rgba(199,120,0,.55)' : 'rgba(43,46,69,.13)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, top - 10);
      ctx.lineTo(x, bottom + 4);
      ctx.stroke();
      if (m > 0) {
        ctx.fillStyle = '#b0a183';
        ctx.fillText(m + 'm', x, bottom + 8);
      }
    }

    // 起点标注：压在棋盘格正中
    ctx.font = '800 10px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = '#c77800';
    ctx.textAlign = 'center';
    ctx.fillText('起点', startX - cell, top - 26);

    // 已经停下的距离标记
    if (scene.red && scene.red.stopped) {
      this.marker(scene.red, redY, toX, bandH, '#d92c45');
    }
    if (scene.blue && scene.blue.stopped) {
      this.marker(scene.blue, blueY, toX, bandH, '#1466c8');
    }

    // 物品
    if (scene.red) this.entry(scene.red, redY, toX, bandH, '#ff4d5e', '#d92c45', 'red');
    if (scene.blue) this.entry(scene.blue, blueY, toX, bandH, '#2f9bff', '#1466c8', 'blue');
  };

  TrackRenderer.prototype.lane = function (x, y, w, h, color, side, opts) {
    const ctx = this.ctx;
    const top = y - h / 2;
    const isRed = side === 'red';
    const tint = isRed ? '255,77,94' : '47,155,255';
    const startX = opts.startX;
    const cell = opts.cell;
    const checkerW = cell * 2;

    // 白色赛道底板
    roundRect(ctx, x, top, w, h, Math.min(18, h * 0.28));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,46,69,.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 队伍淡色跑道：从起跑线出发，左右内边距对称
    const innerTop = top + h * 0.3;
    const innerH = h * 0.4;
    const runwayL = startX;
    const runwayR = x + w - 14;
    const runwayW = runwayR - runwayL;
    if (runwayW > innerH * 1.6) {
      roundRect(ctx, runwayL, innerTop, runwayW, innerH, innerH / 2);
      ctx.fillStyle = 'rgba(' + tint + ',.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + tint + ',.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 中线
      ctx.save();
      ctx.setLineDash([7, 12]);
      ctx.strokeStyle = 'rgba(43,46,69,.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(runwayL + innerH * 0.4, y);
      ctx.lineTo(runwayR - innerH * 0.4, y);
      ctx.stroke();
      ctx.restore();
    }

    // 起点棋盘线：右沿=0m，完全落在底板留白里
    const rows = Math.max(2, 2 * Math.round((h * 0.78) / (cell * 2)));
    const chH = rows * cell;
    const chLeft = startX - checkerW;
    const chTop = top + (h - chH) / 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.fillStyle = (r + c) % 2 ? '#2b2e45' : '#ffffff';
        ctx.fillRect(chLeft + c * cell, chTop + r * cell, cell, cell);
      }
    }
    ctx.strokeStyle = 'rgba(43,46,69,.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(chLeft, chTop, checkerW, chH);

    // 队伍小旗标：优先放在起跑线左侧留白，窄屏时改放滑道内
    const label = isRed ? '红方' : '蓝方';
    ctx.font = '800 10px "PingFang SC", system-ui, sans-serif';
    const lw = ctx.measureText(label).width;
    const pw = lw + 16;
    const ph = 18;
    const leftRoom = chLeft - 10 - pw;
    // 滑道内备用位置要和 0m 处的物品保持竖向安全间距
    const safePad = (h - (this._itemHalf || 24) * 2) / 2;
    let px = null;
    let py = null;
    if (leftRoom >= x + 2) {
      px = leftRoom;
      py = y - ph / 2;
    } else if (safePad >= ph / 2 + 12) {
      px = startX + 10;
      py = top + 6;
    }
    if (px !== null) {
      roundRect(ctx, px, py, pw, ph, ph / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,46,69,.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + pw / 2, py + ph / 2 + 0.5);
    }
  };

  TrackRenderer.prototype.marker = function (entry, y, toX, bandH, color) {
    const ctx = this.ctx;
    const x = toX(entry.finalX || 0);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = withAlpha(color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - bandH * 0.4);
    ctx.lineTo(x, y + bandH * 0.4);
    ctx.stroke();
    ctx.restore();

    const label = (entry.finalX || 0).toFixed(1) + 'm';
    ctx.font = '700 11px ui-monospace, "SF Mono", Menlo, monospace';
    const w = ctx.measureText(label).width + 16;
    const bx = Math.min(this.w - w - 6, x - w / 2);
    const by = y + bandH * 0.22;
    roundRect(ctx, bx, by, w, 19, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,46,69,.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + w / 2, by + 10);
  };

  // 滚动角：按「已经走过的像素 / 物品半径」累加。
  // 挂在渲染器上是因为它跨帧保留：摄像头缩放时角度不会跳。
  TrackRenderer.prototype.rollState = function (entry, key, size) {
    const cache = this._roll || (this._roll = {});
    const raceId = this._raceId || '';
    let st = cache[key];
    if (!st || st.race !== raceId) {
      st = cache[key] = { race: raceId, x: entry.x || 0, angle: 0, dist: 0 };
    }
    const dx = (entry.x || 0) - st.x;
    st.x = entry.x || 0;
    if (dx > 0) {
      st.dist += dx;
      if (!entry.popped) {
        // 按「米」算，不看屏幕像素：手机和电脑看到的一样快。
        // 所有东西都会滚（不然看着像在滑冰块），spin 只调节沥得多厉害。
        const spin = entry.spinFactor == null ? 1 : entry.spinFactor;
        st.angle += dx * 3 * (0.42 + 0.58 * spin);
        if (st.angle > Math.PI * 400) st.angle -= Math.PI * 400;
      }
    }
    return st;
  };

  TrackRenderer.prototype.entry = function (entry, y, toX, bandH, color, deep, key) {
    const ctx = this.ctx;
    // 用 draw() 算好的尺寸，保证物品大小和留白、终点位置一致
    const size = this._itemSize || Math.max(24, Math.min(62, bandH * 0.66));
    const half = size / 2;
    // 刻度 = 物品前端：0m 时前端正好贴住起跑线右沿，跑多远都不会出底板
    const x = toX(entry.x) + half;
    const v = entry.v || 0;
    const speed = Math.min(1, Math.max(0, (v - 0.35) / 1.9));
    const st = this.rollState(entry, key || 'red', size);
    const roll = st.angle;
    // 每一「格」着地时轻轻颠一下，配合旋转才像在滚而不是在飘
    const phase = roll + st.dist * 2.6;
    const bob = entry.popped ? 0 : Math.abs(Math.sin(phase)) * size * 0.075 * speed;
    const cy = y + (entry.lateral || 0) * size * 0.3 - bob;
    const floor = (this._contentL || 0) + 4;

    // 地面阴影：颠起来变小、跑起来拉长，看得见「抓地」
    ctx.save();
    ctx.globalAlpha = entry.popped ? 0.5 : 0.52 - (bob / (size * 0.075)) * 0.2;
    ctx.fillStyle = 'rgba(96,74,40,.38)';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y + size * 0.42,
      size * (0.34 + speed * 0.1),
      size * (0.105 - speed * 0.014),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // 拖在后面的尘土
    if (!entry.popped && st.dist > 0.25 && speed > 0.06) {
      for (let i = 1; i <= 3; i += 1) {
        const back = size * (0.46 + i * 0.5);
        const px = x - back;
        if (px < floor) break;
        const jitter = Math.sin(st.dist * 7.3 + i * 2.1) * size * 0.1;
        ctx.save();
        ctx.globalAlpha = Math.min(0.32, (0.1 + speed * 0.22) * (1 - i * 0.22));
        ctx.fillStyle = 'rgba(126,98,58,.85)';
        ctx.beginPath();
        ctx.arc(px, y + size * 0.4 + jitter * 0.5, Math.max(1.2, size * (0.055 + i * 0.015)), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 速度线
    if (v > 1.1 && !entry.popped) {
      const strength = Math.min(1, (v - 1.1) / 1.6);
      for (let i = 0; i < 3; i += 1) {
        const off = (i - 1) * size * 0.16;
        const tail = x - size * 0.3;
        const len = Math.min(size * (0.7 + strength * 0.9) * (1 - i * 0.18), tail - floor);
        if (len < 4) continue;
        const g = ctx.createLinearGradient(tail - len, 0, tail, 0);
        g.addColorStop(0, withAlpha(color, 0));
        g.addColorStop(1, withAlpha(color, 0.34 * strength));
        ctx.strokeStyle = g;
        ctx.lineWidth = 2 - i * 0.4;
        ctx.beginPath();
        ctx.moveTo(tail - len, y + off);
        ctx.lineTo(tail, y + off);
        ctx.stroke();
      }
    }

    ctx.font = size + 'px ' + EMOJI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 运动拖影：高速时在身后留两层淡影
    if (!entry.popped && speed > 0.12) {
      for (let i = 2; i >= 1; i -= 1) {
        const gx = x - i * size * (0.16 + speed * 0.26);
        if (gx < floor) continue;
        ctx.save();
        ctx.globalAlpha = (0.2 * speed) / i;
        ctx.translate(gx, cy);
        ctx.rotate(roll - i * 0.26);
        ctx.fillText(entry.icon, 0, 0);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(x, cy);
    // 速度拉伸：跑起来沿地面方向拉长一点，停下自然收回
    if (!entry.popped && speed > 0.02) {
      ctx.scale(1 + speed * 0.09, 1 - speed * 0.05);
    }
    let angle;
    if (entry.popped) {
      angle = 0;
    } else if (entry.failed) {
      // 翻了：滚动突然变慢，叠上一段失速打转
      angle = roll * 0.35 + (entry.spin || 0) * 0.85;
      ctx.translate(0, Math.sin((entry.spin || 0) * 3) * size * 0.04);
    } else {
      // 正着跑：转角只由走过的距离决定，转得快慢就是快慢
      angle = roll;
    }
    ctx.rotate(angle);
    ctx.globalAlpha = entry.popped ? 0.9 : 1;
    ctx.fillText(entry.popped ? '💥' : entry.icon, 0, 0);
    ctx.restore();

    // 翻倒提示
    if (entry.failed && !entry.popped) {
      ctx.save();
      ctx.font = '900 10px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fffdf6';
      ctx.strokeText('翻车', x, y - size * 0.82);
      ctx.fillStyle = deep;
      ctx.fillText('翻车', x, y - size * 0.82);
      ctx.restore();
    }
  };

  root.TrackRenderer = TrackRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
