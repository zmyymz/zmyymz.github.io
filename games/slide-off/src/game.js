(function () {
  'use strict';

  const D = window.SlideData;
  const P = window.SlidePhysics;
  const AI = window.SlideAI;
  const Rng = window.SlideRng;
  const Sound = window.SlideSound;
  const UI = window.SlideUI;
  const C = D.CONFIG;

  const state = {
    mode: 'solo',
    difficulty: 'normal',
    seed: 0,
    round: 1,
    rerun: 0,
    scores: { red: 0, blue: 0 },
    inventory: [],
    used: { red: [], blue: [] },
    availableAtStart: { red: [], blue: [] },
    picks: { red: null, blue: null },
    results: { red: null, blue: null },
    stats: null,
    condition: null,
    profile: { gamble: 0.5 },
    matchStats: {
      red: { best: 0, fails: 0, total: 0 },
      blue: { best: 0, fails: 0, total: 0 }
    },
    phase: 'menu',
    selection: null,
    activeSide: 'red',
    timerHandle: null,
    renderer: null,
    scene: { red: null, blue: null, viewWidth: 16, shake: 0 },
    rafId: null,
    soundOn: true,
    musicOn: true
  };

  let token = 0;
  function bump() {
    token += 1;
    return token;
  }
  function live(t) {
    return t === token;
  }
  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }
  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function buzz(pattern) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {
        /* 某些浏览器不支持就算了 */
      }
    }
  }

  const DIFF_NAME = { easy: '轻松', normal: '标准', hard: '硬核' };

  // ---------- 发牌 ----------

  function buildInventory(rng) {
    const out = [];
    D.DEAL_RECIPE.forEach(function (entry) {
      const pool = D.ITEMS.filter(function (item) {
        return item.tier === entry[0];
      });
      Rng.shuffle(pool, rng)
        .slice(0, entry[1])
        .forEach(function (item) {
          out.push(item.id);
        });
    });
    return Rng.shuffle(out, rng);
  }

  function buildStats(inventory, seed, cond) {
    const map = {};
    inventory.forEach(function (id, i) {
      map[id] = P.sampleStats(D.BY_ID[id], (seed + i * 7919) >>> 0, 220, cond);
    });
    return map;
  }

  /** 状态栏用的一句话赛道提示 */
  function condHint() {
    const c = state.condition;
    return c ? c.icon + ' ' + c.name : '标准跑道';
  }

  /** 按权重抽一条本轮赛道条件 */
  function pickCondition(rng) {
    const list = D.CONDITIONS;
    let total = 0;
    for (let i = 0; i < list.length; i += 1) total += list[i].weight || 1;
    let r = rng() * total;
    for (let i = 0; i < list.length; i += 1) {
      r -= list[i].weight || 1;
      if (r <= 0) return list[i];
    }
    return list[0];
  }

  // ---------- 渲染循环 ----------

  function startRenderLoop() {
    if (state.rafId) return;
    const loop = function () {
      if (state.renderer) state.renderer.draw(state.scene);
      state.rafId = requestAnimationFrame(loop);
    };
    state.rafId = requestAnimationFrame(loop);
  }

  // ---------- 开局 ----------

  function startMatch() {
    Sound.init();
    Sound.resume();
    Sound.music('race');
    const t = bump();

    state.seed = Rng.makeSeed();
    const rng = Rng.mulberry32(state.seed);
    state.inventory = buildInventory(rng);
    state.condition = D.CONDITIONS[0];
    state.stats = buildStats(state.inventory, state.seed ^ 0x5bf03635, state.condition);
    state.scores = { red: 0, blue: 0 };
    state.used = { red: [], blue: [] };
    state.round = 1;
    state.rerun = 0;
    state.picks = { red: null, blue: null };
    state.results = { red: null, blue: null };
    state.profile = { gamble: 0.5 };
    state.matchStats = {
      red: { best: 0, fails: 0, total: 0 },
      blue: { best: 0, fails: 0, total: 0 }
    };
    state.scene = { red: null, blue: null, viewWidth: 16, shake: 0 };

    UI.showMatch();
    UI.hideSheet();
    UI.setNames(
      state.mode === 'solo' ? '你' : '一号选手',
      state.mode === 'solo' ? 'AI · ' + DIFF_NAME[state.difficulty] : '二号选手'
    );
    UI.setScores(0, 0);
    UI.setGoal(0, 0, C.targetScore);
    UI.setRound(1);
    UI.renderSlots('red', state.inventory, state.used.red);
    UI.renderSlots('blue', state.inventory, state.used.blue);

    if (!state.renderer) {
      state.renderer = new window.TrackRenderer(document.getElementById('track'));
    }
    startRenderLoop();
    beginRound(t);
  }

  function beginRound(t) {
    const myToken = t || bump();
    state.picks = { red: null, blue: null };
    state.results = { red: null, blue: null };
    state.rerun = 0;
    state.selection = null;
    state.scene = { red: null, blue: null, viewWidth: 16, shake: 0 };
    UI.clearOverlay();
    UI.setRound(state.round);

    if (state.used.red.length >= state.inventory.length) {
      state.used.red = [];
      state.used.blue = [];
      UI.renderSlots('red', state.inventory, state.used.red);
      UI.renderSlots('blue', state.inventory, state.used.blue);
      setTimeout(function () {
        UI.callout('库存耗尽 · 双方重新发牌');
      }, 200);
    }

    // 每轮换一条赛道：第一轮先给标准跑道，之后按权重抽
    const condRng = Rng.mulberry32((state.seed + state.round * 2654435761 + 17) >>> 0);
    state.condition = state.round === 1 ? D.CONDITIONS[0] : pickCondition(condRng);
    state.stats = buildStats(state.inventory, state.seed ^ 0x5bf03635, state.condition);
    UI.setCondition(state.condition);
    if (state.condition.id !== 'dry') {
      setTimeout(function () {
        UI.callout(state.condition.icon + ' ' + state.condition.name + ' —— ' + state.condition.desc);
      }, 260);
    }

    state.availableAtStart.red = state.inventory.filter(function (id) {
      return state.used.red.indexOf(id) < 0;
    });
    state.availableAtStart.blue = state.inventory.filter(function (id) {
      return state.used.blue.indexOf(id) < 0;
    });

    if (state.mode === 'solo') {
      startSelectPhase(myToken, 'red', '选一件东西，扔进滑道', '12 秒内锁定 · ' + condHint());
    } else {
      UI.renderHand(state.inventory, state.used.red, state.stats, null);
      UI.maskHand(true);
      UI.setStatus('交接设备', '把屏幕交给红方');
      UI.showHandoff('red', function () {
        if (!live(myToken)) return;
        startSelectPhase(myToken, 'red', '红方先选', '赛道 ' + condHint() + ' · 选好后交给蓝方');
      });
    }
  }

  // ---------- 盲选 ----------

  function startSelectPhase(t, side, main, sub) {
    state.phase = 'select';
    state.activeSide = side;
    state.selection = null;
    UI.maskHand(false);
    UI.disableHand(false);
    UI.setLockEnabled(false);
    UI.setLockLabel('锁定');
    UI.setStatus(main, sub);
    UI.renderHand(state.inventory, state.used[side], state.stats, null);

    // 只剩最后一件：没得选了，直接替你锁定，不再空转 12 秒
    const remaining = state.inventory.filter(function (id) {
      return state.used[side].indexOf(id) < 0;
    });
    if (remaining.length <= 1) {
      const lastItem = D.BY_ID[remaining[0] || state.inventory[0]];
      state.selection = lastItem.id;
      UI.markSelected(lastItem.id);
      UI.showTimer(false);
      UI.setStatus('只剩 ' + lastItem.icon + ' ' + lastItem.name, '没得选了，直接放手');
      UI.callout('只剩 ' + lastItem.name + '，直接放手');
      Sound.pick();
      setTimeout(function () {
        if (live(t) && state.phase === 'select') lockPick(t);
      }, 1100);
      return;
    }

    UI.showTimer(true);
    UI.updateTimer(C.pickSeconds, C.pickSeconds);

    const total = C.pickSeconds;
    const started = performance.now();
    let lastWhole = total;
    clearInterval(state.timerHandle);
    state.timerHandle = setInterval(function () {
      const remain = total - (performance.now() - started) / 1000;
      UI.updateTimer(remain, total);
      const whole = Math.ceil(remain);
      if (whole !== lastWhole && whole > 0) {
        lastWhole = whole;
        Sound.tick(whole <= 3);
      }
      if (remain <= 0) {
        clearInterval(state.timerHandle);
        state.timerHandle = null;
        timeoutPick(t);
      }
    }, 80);
  }

  function timeoutPick(t) {
    if (state.phase !== 'select') return;
    if (!state.selection) {
      const unused = state.inventory.filter(function (id) {
        return state.used[state.activeSide].indexOf(id) < 0;
      });
      state.selection = unused[Math.floor(Math.random() * unused.length)];
      UI.markSelected(state.selection);
    }
    UI.callout('时间到，帮你选了一个');
    lockPick(t);
  }

  function onCardClick(id) {
    if (state.phase !== 'select') return;
    if (state.used[state.activeSide].indexOf(id) >= 0) return;
    if (state.selection === id) {
      lockPick(token);
      return;
    }
    state.selection = id;
    UI.markSelected(id);
    UI.setLockEnabled(true);
    Sound.pick();
    const item = D.BY_ID[id];
    UI.setStatus(item.name + ' · ' + D.TIER_LABEL[item.tier], item.desc);
  }

  function lockPick(t) {
    if (state.phase !== 'select' || !state.selection) return;
    const side = state.activeSide;
    const id = state.selection;
    const item = D.BY_ID[id];

    state.picks[side] = item;
    state.used[side].push(id);
    state.phase = 'locked';
    clearInterval(state.timerHandle);
    state.timerHandle = null;
    UI.showTimer(false);
    UI.setLockEnabled(false);
    UI.disableHand(true);
    // 双人同屏时先不亮出刚出的牌，否则后手在交接页就能看到你选了什么
    if (state.mode === 'solo') {
      UI.renderSlots(side, state.inventory, state.used[side]);
    }
    UI.markSelected(null);
    Sound.click();
    buzz(18);

    if (state.mode === 'solo') {
      if (side === 'red') {
        noteProfile(item);
        aiTurn(t);
      }
      return;
    }

    if (side === 'red') {
      UI.maskHand(true);
      UI.setStatus('交接设备', '把屏幕交给蓝方');
      UI.showHandoff('blue', function () {
        if (!live(t)) return;
        startSelectPhase(t, 'blue', '蓝方选一件东西', '赛道 ' + condHint() + ' · 选好后同时揭晓');
      });
    } else {
      revealAndRace(t);
    }
  }

  function noteProfile(item) {
    const risky = item.tier === 'powder' || item.tier === 'trap';
    state.profile.gamble = clamp(state.profile.gamble + (risky ? 0.09 : -0.03), 0.1, 0.9);
  }

  async function aiTurn(t) {
    UI.setStatus('蓝方正在掂量…', '它把每件东西都在心里滑了一遍');
    await sleep(620 + Math.random() * 480);
    if (!live(t)) return;

    const unused = state.inventory.filter(function (id) {
      return state.used.blue.indexOf(id) < 0;
    });
    const items = unused.map(function (id) {
      return D.BY_ID[id];
    });
    const oppItems = state.availableAtStart.red.map(function (id) {
      return D.BY_ID[id];
    });
    const rng = Rng.mulberry32((state.seed + state.round * 977 + 41) >>> 0);
    const picked =
      AI.choose({
        items: items,
        opponentItems: oppItems,
        statsMap: state.stats,
        ctx: {
          myScore: state.scores.blue,
          oppScore: state.scores.red,
          target: C.targetScore,
          roundsLeft: unused.length
        },
        difficulty: state.difficulty,
        rng: rng,
        profile: state.profile
      }) || items[0];

    state.picks.blue = picked;
    state.used.blue.push(picked.id);
    UI.renderSlots('blue', state.inventory, state.used.blue);
    revealAndRace(t);
  }

  // ---------- 揭晓 / 倒计时 ----------

  async function revealAndRace(t) {
    state.phase = 'reveal';
    // 到这一刻双方的已出手牌才能公开
    UI.renderSlots('red', state.inventory, state.used.red);
    UI.renderSlots('blue', state.inventory, state.used.blue);
    UI.clearOverlay();
    UI.showReveal(state.picks.red, state.picks.blue);
    UI.setStatus('同时揭晓', '观众正在判断谁更有优势');
    Sound.tone(520, 0.12, 'triangle', 0.06);
    await sleep(C.revealMs);
    if (!live(t)) return;
    await countdown(t);
    if (!live(t)) return;
    playRound(t);
  }

  async function countdown(t) {
    const steps = ['3', '2', '1'];
    for (let i = 0; i < steps.length; i += 1) {
      UI.showCountdown(steps[i], false);
      UI.setStatus('准备', '放手');
      Sound.tick(i === steps.length - 1);
      await sleep(C.countdownStepMs);
      if (!live(t)) return;
    }
    UI.showCountdown('出发', true);
    Sound.launch();
    await sleep(430);
  }

  async function playRound(t) {
    UI.clearOverlay();
    await raceSequence(t, 0);
    if (!live(t)) return;
    await settle(t);
  }

  // ---------- 滑行 ----------

  function raceSequence(t, rerun) {
    state.phase = 'race';
    state.rerun = rerun;
    const seed = (state.seed + state.round * 7919 + rerun * 104729) >>> 0;
    const r1 = P.simulate(state.picks.red, (seed ^ 0x1a2b3c) >>> 0, state.condition);
    const r2 = P.simulate(state.picks.blue, (seed ^ 0x9f8e7d) >>> 0, state.condition);
    state.results.red = r1;
    state.results.blue = r2;

    recordResult('red', r1);
    recordResult('blue', r2);

    return animateRace(t, r1, r2);
  }

  function recordResult(side, result) {
    const s = state.matchStats[side];
    s.total += result.distance;
    s.best = Math.max(s.best, result.distance);
    if (result.failed) s.fails += 1;
  }

  function animateRace(t, r1, r2) {
    return new Promise(function (resolve) {
      const maxDur = Math.max(r1.duration, r2.duration, 0.6);
      const target = clamp(maxDur * 0.22, 3.2, 5.2);
      const rate = maxDur / target;

      let rawT = 0;
      let last = performance.now();
      let slowUntil = 0;
      let lastSlow = -9999;
      let fail1 = false;
      let fail2 = false;
      let stop1 = false;
      let stop2 = false;
      let spinStart1 = 0;
      let spinStart2 = 0;
      let viewW = 16;
      let shake = 0;
      let prevLead = 0;
      let lastOvertake = 0;
      let lastHud = 0;
      let finished = false;

      const redItem = state.picks.red;
      const blueItem = state.picks.blue;

      Sound.startRoll();
      UI.setStatus(
        '滑行中',
        redItem.icon + ' ' + redItem.name + ' 对阵 ' + blueItem.icon + ' ' + blueItem.name
      );

      function frame(now) {
        if (!live(t)) {
          Sound.stopRoll();
          resolve();
          return;
        }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const slowK = now < slowUntil ? 0.3 : 1;
        rawT = Math.min(maxDur, rawT + dt * rate * slowK);

        const s1 = P.sampleAt(r1, rawT);
        const s2 = P.sampleAt(r2, rawT);

        if (!fail1 && r1.failed && rawT >= r1.failTime) {
          fail1 = true;
          spinStart1 = now;
          shake = 9;
          if (now - lastSlow > 1400) {
            slowUntil = now + 620;
            lastSlow = now;
          }
          Sound.fail(r1.failMode === 'stop');
          buzz([30, 40, 60]);
          UI.callout(
            redItem.icon +
              ' ' +
              redItem.name +
              (r1.failMode === 'stop' ? ' 爆了。就这样。' : ' 选手发生了侧翻。'),
            true
          );
        }
        if (!fail2 && r2.failed && rawT >= r2.failTime) {
          fail2 = true;
          spinStart2 = now;
          shake = 9;
          if (now - lastSlow > 1400) {
            slowUntil = now + 620;
            lastSlow = now;
          }
          Sound.fail(r2.failMode === 'stop');
          buzz([30, 40, 60]);
          UI.callout(
            blueItem.icon +
              ' ' +
              blueItem.name +
              (r2.failMode === 'stop' ? ' 爆了。就这样。' : ' 选手发生了侧翻。'),
            true
          );
        }

        if (!stop1 && rawT >= r1.duration) stop1 = true;
        if (!stop2 && rawT >= r2.duration) stop2 = true;

        const leadThreshold = 0.35 * P.PHYS.distanceScale;
        const lead = s1.x - s2.x > leadThreshold ? 1 : s1.x - s2.x < -leadThreshold ? -1 : prevLead;
        if (lead !== prevLead && prevLead !== 0 && now - lastOvertake > 1500) {
          lastOvertake = now;
          Sound.overtake();
          UI.callout('反超！' + (lead > 0 ? '红方' : '蓝方') + '暂时领先');
        }
        prevLead = lead;

        const leading = Math.max(s1.x, s2.x);
        const targetView = Math.max(14, leading + 4);
        viewW += (targetView - viewW) * Math.min(1, dt * 6);
        shake *= 0.9;
        if (shake < 0.3) shake = 0;

        state.scene = {
          viewWidth: viewW,
          shake: shake,
          raceId: state.seed + ':' + state.round + ':' + (state.rerun || 0),
          red: {
            icon: redItem.icon,
            spinFactor: redItem.spin,
            x: s1.x,
            v: s1.v,
            lateral: s1.lateral,
            failed: fail1,
            popped: fail1 && r1.failMode === 'stop',
            stopped: stop1,
            finalX: r1.distance,
            spin: (now - spinStart1) / 260
          },
          blue: {
            icon: blueItem.icon,
            spinFactor: blueItem.spin,
            x: s2.x,
            v: s2.v,
            lateral: s2.lateral,
            failed: fail2,
            popped: fail2 && r2.failMode === 'stop',
            stopped: stop2,
            finalX: r2.distance,
            spin: (now - spinStart2) / 260
          }
        };

        Sound.setRoll(Math.min(1, (s1.v + s2.v) / 4));

        if (now - lastHud > 130) {
          lastHud = now;
          UI.setStatus('滑行中', '红 ' + s1.x.toFixed(1) + 'm · 蓝 ' + s2.x.toFixed(1) + 'm');
        }

        if (rawT >= maxDur && !finished) {
          finished = true;
          Sound.stopRoll();
          setTimeout(function () {
            resolve();
          }, 520);
          return;
        }

        requestAnimationFrame(frame);
      }

      requestAnimationFrame(frame);
    });
  }

  // ---------- 结算 ----------

  async function settle(t) {
    const dr = state.results.red.distance;
    const db = state.results.blue.distance;
    const tie = Math.abs(dr - db) <= 0.15 * P.PHYS.distanceScale;

    if (tie && state.rerun === 0) {
      state.phase = 'result';
      UI.showVerdict({
        winner: 'none',
        title: '平局 · 重滑一次',
        redDistance: dr.toFixed(1),
        blueDistance: db.toFixed(1),
        redIcon: state.picks.red.icon,
        blueIcon: state.picks.blue.icon
      });
      UI.setStatus('平局', '重滑一次，这次算数');
      Sound.tone(392, 0.22, 'sine', 0.07);
      Sound.tone(330, 0.28, 'sine', 0.07, 0.12);
      await sleep(1650);
      if (!live(t)) return;
      await countdown(t);
      if (!live(t)) return;
      UI.clearOverlay();
      await raceSequence(t, 1);
      if (!live(t)) return;
      return settle(t);
    }

    if (tie) {
      state.phase = 'result';
      UI.showVerdict({
        winner: 'none',
        title: '本轮无人得分',
        redDistance: dr.toFixed(1),
        blueDistance: db.toFixed(1),
        redIcon: state.picks.red.icon,
        blueIcon: state.picks.blue.icon
      });
      UI.setStatus('本轮作废', '两次都平了，谁也不加分');
      Sound.tone(262, 0.3, 'sine', 0.07);
      await sleep(C.resultMs);
      if (!live(t)) return;
      return advance(t);
    }

    const winner = dr > db ? 'red' : 'blue';
    state.scores[winner] += 1;
    state.phase = 'result';
    UI.setScores(state.scores.red, state.scores.blue);
    UI.setGoal(state.scores.red, state.scores.blue, C.targetScore);
    UI.bumpScore(winner);
    let winnerName;
    if (state.mode === 'solo') {
      winnerName = winner === 'red' ? '你拿下这一分' : '蓝方拿下这一分';
    } else {
      winnerName = winner === 'red' ? '红方拿下这一分' : '蓝方拿下这一分';
    }
    UI.showVerdict({
      winner: winner,
      title: winnerName,
      redDistance: dr.toFixed(1),
      blueDistance: db.toFixed(1),
      redIcon: state.picks.red.icon,
      blueIcon: state.picks.blue.icon
    });
    UI.setStatus(
      winner === 'red' ? '红方得分' : '蓝方得分',
      '比分 ' + state.scores.red + ' : ' + state.scores.blue
    );
    Sound.point(state.mode === 'solo' ? winner === 'red' : true);
    await sleep(1900);
    if (!live(t)) return;
    return advance(t);
  }

  function advance(t) {
    if (state.scores.red >= C.targetScore || state.scores.blue >= C.targetScore) {
      endMatch();
      return;
    }
    state.round += 1;
    beginRound(t);
  }

  function endMatch() {
    bump();
    state.phase = 'over';
    clearInterval(state.timerHandle);
    state.timerHandle = null;
    UI.clearOverlay();
    UI.showTimer(false);

    const redWon = state.scores.red > state.scores.blue;
    const solo = state.mode === 'solo';
    const totalDistance = state.matchStats.red.total + state.matchStats.blue.total;
    const prizeDistance = totalDistance / P.PHYS.distanceScale;
    const prize = Math.round((3200 + prizeDistance * 137) / 10) * 10;

    let title;
    if (solo) {
      title = redWon ? '你赢了' : '蓝方赢了';
    } else {
      title = redWon ? '红方获胜' : '蓝方获胜';
    }

    const html =
      '<div class="sheet-kicker">比赛结束 · ' +
      state.scores.red +
      ' : ' +
      state.scores.blue +
      '</div>' +
      '<div class="sheet-title ' +
      (redWon ? 'win' : 'lose') +
      '">' +
      title +
      '</div>' +
      '<div class="sheet-sub">' +
      (redWon ? '这堆没人要的东西现在归你了。' : '差一点。再打一场，把东西赢回来。') +
      '</div>' +
      '<div class="prize">' +
      '<div class="prize-label">本场奖金</div>' +
      '<div class="prize-num" id="prizeNum">¥ 0</div>' +
      '<div class="prize-note">按滑行总距离结算 · 含税</div>' +
      '</div>' +
      '<div class="sheet-stats">' +
      '<div class="sheet-stat"><b>' +
      state.matchStats.red.best.toFixed(1) +
      'm</b><span>红方最远</span></div>' +
      '<div class="sheet-stat"><b>' +
      state.matchStats.blue.best.toFixed(1) +
      'm</b><span>蓝方最远</span></div>' +
      '<div class="sheet-stat"><b>' +
      (state.matchStats.red.fails + state.matchStats.blue.fails) +
      '</b><span>全场翻车</span></div>' +
      '</div>' +
      '<div class="sheet-actions">' +
      '<button class="btn-solid" id="againBtn" type="button">再来一局</button>' +
      '<button class="btn-quiet" id="menuBtn" type="button">换个模式</button>' +
      '</div>';

    UI.showSheet(html);
    UI.countUp(document.getElementById('prizeNum'), prize, 1100);
    if (redWon) {
      Sound.victory();
      UI.confetti(64);
    } else {
      Sound.defeat();
    }

    document.getElementById('againBtn').addEventListener('click', function () {
      Sound.click();
      UI.hideSheet();
      startMatch();
    });
    document.getElementById('menuBtn').addEventListener('click', function () {
      Sound.click();
      quitToMenu();
    });
  }

  function quitToMenu() {
    bump();
    clearInterval(state.timerHandle);
    state.timerHandle = null;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    UI.maskHand(false);
    UI.showTimer(false);
    UI.hideSheet();
    UI.showMenu();
    state.phase = 'menu';
    Sound.music('menu');
  }

  // ---------- 声音偏好（下次打开还按上次的设置） ----------

  const AUDIO_KEY = 'slideoff.audio';

  function saveAudioPrefs() {
    try {
      window.localStorage.setItem(
        AUDIO_KEY,
        JSON.stringify({ sound: state.soundOn, music: state.musicOn })
      );
    } catch (e) {
      /* 隐私模式下写不进去，忽略 */
    }
  }

  function restoreAudioPrefs() {
    let prefs = null;
    try {
      prefs = JSON.parse(window.localStorage.getItem(AUDIO_KEY) || 'null');
    } catch (e) {
      prefs = null;
    }
    if (!prefs) return;
    if (typeof prefs.sound === 'boolean') {
      state.soundOn = prefs.sound;
      Sound.setEnabled(state.soundOn);
      document.getElementById('soundBtn').textContent = state.soundOn ? '声音 开' : '声音 关';
    }
    if (typeof prefs.music === 'boolean') {
      state.musicOn = prefs.music;
      Sound.musicOn = prefs.music;
      Array.prototype.forEach.call(
        document.getElementById('musicSeg').children,
        function (c) {
          c.classList.toggle('is-on', (c.dataset.music === 'on') === state.musicOn);
        }
      );
    }
  }

  // ---------- 事件 ----------

  function bind() {
    UI.init();
    UI.renderRoster();

    document.getElementById('hand').addEventListener('click', function (e) {
      const card = e.target.closest('.card');
      if (!card) return;
      onCardClick(card.dataset.id);
    });

    document.getElementById('lockBtn').addEventListener('click', function () {
      lockPick(token);
    });

    document.getElementById('startBtn').addEventListener('click', function () {
      Sound.init();
      Sound.resume();
      Sound.click();
      startMatch();
    });

    document.getElementById('quitBtn').addEventListener('click', function () {
      quitToMenu();
    });

    document.getElementById('soundBtn').addEventListener('click', function () {
      state.soundOn = !state.soundOn;
      Sound.setEnabled(state.soundOn);
      this.textContent = state.soundOn ? '声音 开' : '声音 关';
      // 刚才整个静音过的话，重新打开要把音乐接回来
      if (state.soundOn && state.musicOn) Sound.music(state.phase === 'menu' ? 'menu' : 'race');
      saveAudioPrefs();
    });

    document.getElementById('musicSeg').addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-item');
      if (!btn) return;
      Array.prototype.forEach.call(this.children, function (c) {
        c.classList.toggle('is-on', c === btn);
      });
      state.musicOn = btn.dataset.music === 'on';
      Sound.init();
      Sound.resume();
      Sound.setMusicEnabled(state.musicOn);
      Sound.click();
      saveAudioPrefs();
    });

    restoreAudioPrefs();

    document.getElementById('modeSeg').addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-item');
      if (!btn) return;
      Array.prototype.forEach.call(this.children, function (c) {
        c.classList.toggle('is-on', c === btn);
      });
      state.mode = btn.dataset.mode;
      UI.el.diffBlock.classList.toggle('is-hidden', state.mode === 'duo');
      Sound.init();
      Sound.resume();
      Sound.music('menu');
      Sound.click();
    });

    document.getElementById('diffSeg').addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-item');
      if (!btn) return;
      Array.prototype.forEach.call(this.children, function (c) {
        c.classList.toggle('is-on', c === btn);
      });
      state.difficulty = btn.dataset.diff;
      Sound.click();
    });

    document.addEventListener('keydown', function (e) {
      if (state.phase !== 'select') return;
      const key = e.key;
      if (key >= '1' && key <= '8') {
        const idx = parseInt(key, 10) - 1;
        const cards = document.querySelectorAll('#hand .card');
        if (cards[idx] && !cards[idx].classList.contains('is-used')) {
          onCardClick(cards[idx].dataset.id);
        }
      } else if (key === 'Enter' || key === ' ') {
        e.preventDefault();
        lockPick(token);
      }
    });

    window.addEventListener('resize', function () {
      if (state.renderer) state.renderer.resize();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
