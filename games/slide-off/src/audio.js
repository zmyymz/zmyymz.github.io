(function (root) {
  'use strict';

  /** 极简合成音效，不依赖任何音频文件 */
  const Sound = {
    ctx: null,
    master: null,
    noiseBuffer: null,
    rollSource: null,
    rollGain: null,
    enabled: true,

    /* ---------- 背景音乐：运行时合成，不引任何音频文件 ---------- */
    musicOn: true,
    musicMood: 'menu',
    musicGain: null,
    musicTimer: null,
    musicNext: 0,
    musicStep: 0,

    init: function () {
      if (this.ctx) return;
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.2);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0001;
      this.musicGain.connect(this.master);
    },

    resume: function () {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    },

    setEnabled: function (on) {
      this.enabled = on;
      if (this.master) {
        this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
      }
    },

    tone: function (freq, dur, type, gain, delay) {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    noise: function (dur, gain, filterFreq, delay, sweepTo) {
      if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
      const t = this.ctx.currentTime + (delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq || 900, t);
      filter.Q.value = 0.9;
      if (sweepTo) {
        filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      }
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.05);
    },

    click: function () {
      this.tone(660, 0.07, 'triangle', 0.06);
    },

    pick: function () {
      this.tone(520, 0.06, 'square', 0.035);
      this.tone(780, 0.08, 'triangle', 0.04, 0.05);
    },

    tick: function (urgent) {
      this.tone(urgent ? 340 : 520, 0.05, 'sine', urgent ? 0.07 : 0.04);
    },

    launch: function () {
      this.noise(0.45, 0.2, 480, 0, 1800);
      this.tone(90, 0.3, 'sine', 0.14);
    },

    fail: function (pop) {
      if (pop) {
        this.noise(0.18, 0.28, 1400, 0, 400);
        this.tone(220, 0.16, 'square', 0.08);
        return;
      }
      this.noise(0.35, 0.18, 700, 0, 220);
      this.tone(140, 0.3, 'sawtooth', 0.07);
      this.tone(96, 0.4, 'sine', 0.09, 0.06);
    },

    overtake: function () {
      this.tone(880, 0.09, 'triangle', 0.07);
      this.tone(1180, 0.11, 'triangle', 0.06, 0.07);
    },

    point: function (win) {
      if (win) {
        [523, 659, 784].forEach(
          function (f, i) {
            this.tone(f, 0.22, 'triangle', 0.09, i * 0.075);
          }.bind(this)
        );
      } else {
        this.tone(330, 0.18, 'sine', 0.07);
        this.tone(262, 0.26, 'sine', 0.07, 0.1);
      }
    },

    victory: function () {
      [523, 659, 784, 1046, 1318].forEach(
        function (f, i) {
          this.tone(f, 0.42, 'triangle', 0.1, i * 0.12);
        }.bind(this)
      );
      this.noise(0.8, 0.06, 2600, 0.1, 4000);
    },

    defeat: function () {
      [392, 349, 294, 233].forEach(
        function (f, i) {
          this.tone(f, 0.36, 'sine', 0.09, i * 0.14);
        }.bind(this)
      );
    },

    startRoll: function () {
      if (!this.ctx || !this.enabled || !this.noiseBuffer || this.rollSource) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const g = this.ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start();
      this.rollSource = src;
      this.rollGain = g;
      this.rollFilter = filter;
    },

    setRoll: function (level) {
      if (!this.rollGain) return;
      const t = this.ctx.currentTime;
      this.rollGain.gain.setTargetAtTime(Math.max(0.0001, level * 0.07), t, 0.06);
      this.rollFilter.frequency.setTargetAtTime(260 + level * 900, t, 0.08);
    },

    stopRoll: function () {
      if (!this.rollSource) return;
      const src = this.rollSource;
      const g = this.rollGain;
      g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      setTimeout(function () {
        try {
          src.stop();
        } catch (e) {
          /* 已经停了 */
        }
      }, 260);
      this.rollSource = null;
      this.rollGain = null;
    },

    /* ================= 背景音乐 =================
       一段 8 秒一循环的小调五声音乐，全部由振荡器实时合成：
       没有音频文件、没有外部素材，音乐本身就是 CC0。
       96 BPM，两小节一循环，A/B 两句轮播；比赛时叠加鼓点。 */

    musicTempo: 96,

    music: function (mood) {
      if (mood) this.musicMood = mood;
      if (!this.ctx || !this.musicOn || !this.enabled) return;
      const t = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(0.65, t, 0.8);
      if (this.musicTimer) return;
      this.musicStep = 0;
      this.musicNext = t + 0.1;
      const self = this;
      this.musicTimer = setInterval(function () {
        self.pumpMusic();
      }, 90);
      this.pumpMusic();
    },

    setMusicEnabled: function (on) {
      this.musicOn = !!on;
      if (!this.ctx) return;
      if (on) {
        if (this.enabled) this.music();
      } else {
        this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      }
    },

    stopMusic: function () {
      if (!this.ctx) return;
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.3);
    },

    /** 提前 0.35 秒排好下一批音符，避免定时器抖动 */
    pumpMusic: function () {
      if (!this.ctx || !this.musicGain) return;
      const step = 60 / this.musicTempo / 2; // 八分音符
      const now = this.ctx.currentTime;
      // 切后台回来、定时器被节流：直接跳到当下，别一口气补几十个音
      if (this.musicNext < now - 0.1) this.musicNext = now + 0.08;
      while (this.musicNext < now + 0.35) {
        this.musicStepAt(this.musicStep, this.musicNext);
        this.musicNext += step;
        this.musicStep += 1;
      }
    },

    /** 一层振荡器，走音乐总线 */
    musicNote: function (freq, dur, type, gain, when, cutoff) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      if (cutoff) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = cutoff;
        g.connect(lp);
        lp.connect(this.musicGain);
      } else {
        g.connect(this.musicGain);
      }
      osc.start(when);
      osc.stop(when + dur + 0.03);
    },

    musicKick: function (when) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(128, when);
      osc.frequency.exponentialRampToValueAtTime(48, when + 0.13);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.11, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + 0.2);
    },

    musicShaker: function (when, gain) {
      if (!this.noiseBuffer) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicGain);
      src.start(when);
      src.stop(when + 0.1);
    },

    /** 一步一个八分音符：贝斯 + 琶音 + 旋律（+ 比赛时的鼓） */
    musicStepAt: function (step, when) {
      const SP = 60 / this.musicTempo / 2;
      const i = step % 16;
      const phrase = Math.floor(step / 16) % 2; // A 句 / B 句
      // A 小调五声，和弦走 Am - F - C - G，每和弦两拍
      const CHORD = [110.0, 87.31, 130.81, 98.0];
      const root = CHORD[Math.floor(i / 2) % 4];
      const ARP = [2, 3, 4, 3, 2, 4, 3, 2];
      const MEL = phrase
        ? [659.25, 0, 587.33, 523.25, 0, 587.33, 659.25, 0, 783.99, 0, 659.25, 587.33, 0, 0, 523.25, 0]
        : [440, 0, 523.25, 0, 587.33, 523.25, 0, 440, 0, 392, 0, 440, 523.25, 0, 0, 0];

      if (i % 2 === 0) {
        this.musicNote(root, SP * 1.5, 'triangle', 0.075, when, 460);
      }
      this.musicNote(root * ARP[i % 8], SP * 0.85, 'square', 0.032, when, 2600);
      const mel = MEL[i];
      if (mel) this.musicNote(mel, SP * 1.35, 'triangle', 0.085, when, 3400);

      if (this.musicMood === 'race') {
        if (i === 0 || i === 6 || i === 8 || i === 11) this.musicKick(when);
        if (i % 2 === 1) this.musicShaker(when, i === 7 || i === 15 ? 0.05 : 0.03);
      }
    }
  };

  root.SlideSound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
