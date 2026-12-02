(function (root) {
  'use strict';

  const D = root.SlideData;

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  const UI = {
    el: {},
    calloutTimer: null,
    condition: null,

    init: function () {
      this.el = {
        menu: byId('screenMenu'),
        match: byId('screenMatch'),
        roster: byId('rosterList'),
        hand: byId('hand'),
        overlay: byId('stageOverlay'),
        stage: document.querySelector('.stage'),
        statusMain: byId('statusMain'),
        statusSub: byId('statusSub'),
        lockBtn: byId('lockBtn'),
        timerWrap: byId('timerWrap'),
        timerNum: byId('timerNum'),
        timerFill: byId('timerFill'),
        roundLabel: byId('roundLabel'),
        scoreRed: byId('scoreRed'),
        scoreBlue: byId('scoreBlue'),
        nameRed: byId('nameRed'),
        nameBlue: byId('nameBlue'),
        stageCond: byId('stageCond'),
        slotsRed: byId('slotsRed'),
        slotsBlue: byId('slotsBlue'),
        sheet: byId('sheet'),
        soundBtn: byId('soundBtn'),
        quitBtn: byId('quitBtn'),
        modeSeg: byId('modeSeg'),
        diffSeg: byId('diffSeg'),
        diffBlock: byId('diffBlock'),
        startBtn: byId('startBtn')
      };

      const wrap = document.createElement('div');
      wrap.className = 'callout-wrap';
      this.el.stage.appendChild(wrap);
      this.el.calloutWrap = wrap;
    },

    renderRoster: function () {
      this.el.roster.innerHTML = D.ITEMS.map(function (item) {
        return (
          '<div class="roster-item"><span>' +
          item.icon +
          '</span><span>' +
          esc(item.name) +
          '</span></div>'
        );
      }).join('');
    },

    showMenu: function () {
      this.el.menu.hidden = false;
      this.el.match.hidden = true;
      this.el.sheet.hidden = true;
      document.body.style.overflow = '';
    },

    showMatch: function () {
      this.el.menu.hidden = true;
      this.el.match.hidden = false;
    },

    setStatus: function (main, sub) {
      this.el.statusMain.textContent = main;
      this.el.statusSub.textContent = sub || '';
    },

    setRound: function (n) {
      this.el.roundLabel.textContent = '第 ' + n + ' 轮';
    },

    /** 赛道条件标签：名字常驻在左上角，属性条也按它重算 */
    setCondition: function (cond) {
      this.condition = cond || null;
      const el = this.el.stageCond;
      if (!el) return;
      if (!cond) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.dataset.cond = cond.id;
      el.innerHTML =
        '<span class="cond-icon">' +
        cond.icon +
        '</span><span class="cond-name">' +
        esc(cond.name) +
        '</span>';
      el.title = cond.desc;
    },

    setScores: function (red, blue) {
      this.el.scoreRed.textContent = red;
      this.el.scoreBlue.textContent = blue;
    },

    setGoal: function (red, blue, target) {
      const el = document.querySelector('.hub-goal');
      const matchPoint = red === target - 1 || blue === target - 1;
      el.textContent = matchPoint ? '赛点 · 先到 ' + target + ' 分' : '先到 ' + target + ' 分';
      el.classList.toggle('is-mp', matchPoint);
    },

    bumpScore: function (side) {
      const el = side === 'red' ? this.el.scoreRed : this.el.scoreBlue;
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
    },

    setNames: function (red, blue) {
      this.el.nameRed.textContent = red;
      this.el.nameBlue.textContent = blue;
    },

    renderSlots: function (side, inventory, used) {
      const target = side === 'red' ? this.el.slotsRed : this.el.slotsBlue;
      const usedSet = new Set(used);
      target.innerHTML = inventory
        .map(function (id) {
          const item = D.BY_ID[id];
          const on = usedSet.has(id) ? ' is-used' : '';
          return '<span class="slot' + on + '">' + item.icon + '</span>';
        })
        .join('');
    },

    renderHand: function (inventory, usedList, statsMap, selectedId) {
      const used = new Set(usedList);
      const html = inventory
        .map(function (id) {
          const item = D.BY_ID[id];
          const cls =
            'card' + (used.has(id) ? ' is-used' : '') + (selectedId === id ? ' is-selected' : '');
          return (
            '<button class="' +
            cls +
            '" data-id="' +
            id +
            '" type="button">' +
            '<span class="card-tier" data-tier="' +
            item.tier +
            '">' +
            D.TIER_LABEL[item.tier] +
            '</span>' +
            '<span class="card-head"><span class="card-icon">' +
            item.icon +
            '</span><span class="card-name">' +
            esc(item.name) +
            '</span></span>' +
            '</button>'
          );
        })
        .join('');
      this.el.hand.innerHTML = html;
    },

    markSelected: function (id) {
      const cards = this.el.hand.querySelectorAll('.card');
      for (let i = 0; i < cards.length; i += 1) {
        cards[i].classList.toggle('is-selected', cards[i].dataset.id === id);
      }
    },

    disableHand: function (on) {
      this.el.hand.classList.toggle('is-dim', !!on);
    },

    maskHand: function (on) {
      this.el.hand.classList.toggle('is-masked', !!on);
    },

    setLockEnabled: function (on) {
      this.el.lockBtn.disabled = !on;
    },

    setLockLabel: function (text) {
      this.el.lockBtn.querySelector('span').textContent = text;
    },

    showTimer: function (on) {
      this.el.timerWrap.classList.toggle('is-on', !!on);
      this.el.timerWrap.classList.remove('is-warn');
      if (!on) this.el.timerFill.style.transform = 'scaleX(1)';
    },

    updateTimer: function (remain, total) {
      const ratio = Math.max(0, Math.min(1, remain / total));
      this.el.timerFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      this.el.timerNum.textContent = Math.max(0, Math.ceil(remain));
      this.el.timerWrap.classList.toggle('is-warn', remain <= 4);
    },

    clearOverlay: function () {
      this.el.overlay.innerHTML = '';
    },

    callout: function (text, isFail) {
      const node = document.createElement('div');
      node.className = 'callout' + (isFail ? ' is-fail' : '');
      node.textContent = text;
      this.el.calloutWrap.innerHTML = '';
      this.el.calloutWrap.appendChild(node);
      clearTimeout(this.calloutTimer);
      this.calloutTimer = setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 3000);
    },

    revealCardHTML: function (pick, side) {
      const item = pick;
      return (
        '<div class="reveal-side ' +
        side +
        '">' +
        '<div class="reveal-card">' +
        '<span class="reveal-who">' +
        (side === 'red' ? '红方' : '蓝方') +
        '</span>' +
        '<span class="reveal-icon">' +
        item.icon +
        '</span>' +
        '<span class="reveal-name">' +
        esc(item.name) +
        '</span>' +
        '<span class="reveal-tags">' +
        item.tags.join(' · ') +
        '</span>' +
        '</div></div>'
      );
    },

    showReveal: function (redPick, bluePick) {
      this.el.overlay.innerHTML =
        '<div class="ov"><div class="ov-dim"></div><div class="reveal">' +
        this.revealCardHTML(redPick, 'red') +
        '<div class="reveal-vs">VS</div>' +
        this.revealCardHTML(bluePick, 'blue') +
        '</div></div>';
    },

    showCountdown: function (label, isGo) {
      this.el.overlay.innerHTML =
        '<div class="ov"><div class="countdown">' +
        '<div class="countdown-num' +
        (isGo ? ' is-go' : '') +
        '">' +
        label +
        '</div>' +
        '<div class="countdown-label">' +
        (isGo ? '出发' : '放手') +
        '</div></div></div>';
    },

    showVerdict: function (opts) {
      const mainCls = opts.winner === 'red' ? 'red' : opts.winner === 'blue' ? 'blue' : 'neutral';
      const redLabel = (opts.redIcon ? opts.redIcon + ' ' : '') + opts.redDistance + 'm';
      const blueLabel = (opts.blueIcon ? opts.blueIcon + ' ' : '') + opts.blueDistance + 'm';
      this.el.overlay.innerHTML =
        '<div class="ov"><div class="ov-dim"></div><div class="verdict">' +
        '<div class="verdict-main ' +
        mainCls +
        '">' +
        esc(opts.title) +
        '</div>' +
        '<div class="verdict-scores">' +
        '<span class="r">' +
        redLabel +
        '</span>' +
        '<span style="color:#c9bfa6">/</span>' +
        '<span class="b">' +
        blueLabel +
        '</span>' +
        '</div>' +
        '</div></div>';
    },

    showHandoff: function (side, onReady) {
      const isRed = side === 'red';
      const node = document.createElement('div');
      node.className = 'handoff';
      node.innerHTML =
        '<div class="handoff-inner">' +
        '<div class="handoff-flag ' + side + '">' +
        (isRed ? '红方回合' : '蓝方回合') +
        '</div>' +
        '<div class="handoff-title">把设备交给' + (isRed ? '红方' : '蓝方') + '</div>' +
        '<div class="handoff-note">对方不要偷看。准备好之后再点下面的按钮，手牌才会出现。</div>' +
        '<button class="handoff-btn" type="button">我准备好了</button>' +
        '</div>';
      node.querySelector('.handoff-btn').addEventListener('click', function () {
        node.remove();
        onReady();
      });
      this.el.overlay.appendChild(node);
    },

    hideHandoff: function () {
      const node = this.el.overlay.querySelector('.handoff');
      if (node) node.remove();
    },

    showSheet: function (html) {
      this.el.sheet.innerHTML = '<div class="sheet-inner">' + html + '</div>';
      this.el.sheet.hidden = false;
    },

    hideSheet: function () {
      this.el.sheet.hidden = true;
      this.el.sheet.innerHTML = '';
    },

    countUp: function (node, target, duration) {
      const start = performance.now();
      function frame(now) {
        const k = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - k, 3);
        node.textContent = '¥ ' + Math.round(target * eased).toLocaleString('en-US');
        if (k < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    },

    confetti: function (count) {
      const colors = ['#ffc93c', '#ff4d5e', '#2f9bff', '#31c48d', '#2b2e45'];
      const wrap = document.createElement('div');
      wrap.className = 'confetti';
      for (let i = 0; i < count; i += 1) {
        const piece = document.createElement('i');
        piece.style.left = Math.random() * 100 + '%';
        piece.style.background = colors[Math.floor(Math.random() * colors.length)];
        piece.style.animationDuration = 1.9 + Math.random() * 1.8 + 's';
        piece.style.animationDelay = Math.random() * 0.5 + 's';
        piece.style.width = 5 + Math.random() * 6 + 'px';
        piece.style.height = 9 + Math.random() * 8 + 'px';
        piece.style.opacity = 0.75 + Math.random() * 0.25;
        wrap.appendChild(piece);
      }
      document.body.appendChild(wrap);
      setTimeout(function () {
        wrap.remove();
      }, 4200);
    }
  };

  root.SlideUI = UI;
})(window);
