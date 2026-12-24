(() => {
  'use strict';

  /**
   * Game states
   */
  const GameState = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAMEOVER: 'GAMEOVER',
    WIN: 'WIN',
  });

  // DOM References
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const menuOverlay = document.getElementById('menu-overlay');
  const howToOverlay = document.getElementById('howto-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const gameOverOverlay = document.getElementById('gameover-overlay');
  const gameOverStatsEl = document.getElementById('gameover-stats');
  const winOverlay = document.getElementById('win-overlay');
  const winStatsEl = document.getElementById('win-stats');
  const hudBar = document.getElementById('hud-bar');

  const btnPlay = document.getElementById('btn-play');
  const btnPlayLevel2 = document.getElementById('btn-play-level2');
  const btnHowToPlay = document.getElementById('btn-how-to-play');
  const btnCloseHowTo = document.getElementById('btn-close-howto');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestart = document.getElementById('btn-restart');
  const btnMainMenu = document.getElementById('btn-main-menu');
  const btnRetry = document.getElementById('btn-retry');
  const btnFailMenu = document.getElementById('btn-fail-menu');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnWinMenu = document.getElementById('btn-win-menu');

  const hudStateEl = document.getElementById('hud-state');
  const hudTempEl = document.getElementById('hud-temp');
  const hudPowerEl = document.getElementById('hud-power');
  const hudOhmsEl = document.getElementById('hud-ohms');
  const hudProgressFillEl = document.getElementById('hud-progress-fill');
  const tutorialOverlay = document.getElementById('tutorial-overlay');
  const tutorialStepBadgeEl = document.getElementById('tutorial-step-badge');
  const tutorialTitleEl = document.getElementById('tutorial-title');
  const tutorialBodyEl = document.getElementById('tutorial-body');
  const tutorialDotsEl = document.getElementById('tutorial-dots');
  const btnSound = document.getElementById('btn-sound');
  const btnTutorial = document.getElementById('btn-tutorial');
  const btnTutPrev = document.getElementById('btn-tut-prev');
  const btnTutNext = document.getElementById('btn-tut-next');
  const btnTutClose = document.getElementById('btn-tut-close');

  const TUTORIAL_STEPS = [
    {
      title: '1. Adjust Coil Resistance',
      body: 'Click and drag either bronze slider handle on the Dual-Node Rheostat, or use Arrow Left/Right keys to raise or lower coil resistance (10–100 Ω).',
    },
    {
      title: '2. Resistance & Conveyor Speed',
      body: 'Higher resistance (Ω) slows the conveyor belt down. Lower resistance (Ω) speeds the belt up so cargo moves faster toward the exit.',
    },
    {
      title: '3. Control Two Rheostat Nodes',
      body: 'NODE A controls Belt A (top feed). NODE B controls Belt B (bottom output). Press Tab to switch active keyboard node, or drag either slider directly.',
    },
    {
      title: '4. Prevent Cargo Collisions',
      body: 'Watch the spacing between moving ingots, billets, and crates. Keep collisions under 3 to avoid Forge Failure.',
    },
    {
      title: '5. Complete Level 1',
      body: 'Safely transfer 10 metallic cargo objects to the belt endpoints before the 60s timer runs out. Press R anytime to reset resistance.',
    },
  ];
  let tutorialIndex = 0;

  function renderTutorialStep() {
    if (!tutorialOverlay) return;
    const step = TUTORIAL_STEPS[tutorialIndex];
    if (tutorialStepBadgeEl) tutorialStepBadgeEl.textContent = `Step ${tutorialIndex + 1} of ${TUTORIAL_STEPS.length}`;
    if (tutorialTitleEl) tutorialTitleEl.textContent = step.title;
    if (tutorialBodyEl) tutorialBodyEl.textContent = step.body;
    if (btnTutPrev) btnTutPrev.disabled = tutorialIndex === 0;
    if (btnTutNext) btnTutNext.textContent = tutorialIndex === TUTORIAL_STEPS.length - 1 ? 'Start Forge' : 'Next';
    if (tutorialDotsEl) {
      tutorialDotsEl.innerHTML = TUTORIAL_STEPS.map(
        (_, i) => `<span class="tutorial-dot${i === tutorialIndex ? ' active' : ''}"></span>`
      ).join('');
    }
  }

  function openTutorial(stepIdx = 0) {
    tutorialIndex = clamp(stepIdx, 0, TUTORIAL_STEPS.length - 1);
    renderTutorialStep();
    if (tutorialOverlay) tutorialOverlay.classList.add('active');
    if (state.mode === GameState.PLAYING) {
      setGameState(GameState.PAUSED);
    }
  }

  function closeTutorial() {
    if (tutorialOverlay) tutorialOverlay.classList.remove('active');
  }

  const hudBeltAEl = document.getElementById('hud-belt-a');
  const hudBeltBEl = document.getElementById('hud-belt-b');
  const hudTransfersEl = document.getElementById('hud-transfers');
  const hudTimerEl = document.getElementById('hud-timer');
  const hudCollisionsEl = document.getElementById('hud-collisions');
  const hudScoreEl = document.getElementById('hud-score');
  const hudMirrorEl = document.getElementById('hud-mirror');
  const hudHazardEl = document.getElementById('hud-hazard');

  function getPerformanceRating(score, collisions, goal) {
    const base = goal * 150;
    if (collisions === 0 && score >= base) return 'S (Master Smith)';
    if (collisions <= 1 && score >= base * 0.75) return 'A (Forgemaster)';
    if (score >= base * 0.45) return 'B (Apprentice)';
    return 'C (Novice)';
  }

  // Lightweight Web Audio API feedback for collision warnings & metallic impacts
  let audioCtx = null;
  let soundEnabled = true;
  let screenShake = 0;

  function triggerScreenShake(intensity = 8) {
    screenShake = Math.max(screenShake, intensity);
  }

  function getAudioCtx() {
    if (!soundEnabled) return null;
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctor();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSwitchClick() {
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(340, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(110, ac.currentTime + 0.055);
      gain.gain.setValueAtTime(0.06, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.065);
    } catch {}
  }

  function playVictoryFanfare() {
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      [440, 554, 659].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ac.currentTime + i * 0.11);
        gain.gain.setValueAtTime(0.08, ac.currentTime + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.11 + 0.35);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(ac.currentTime + i * 0.11);
        osc.stop(ac.currentTime + i * 0.11 + 0.36);
      });
    } catch {}
  }

  function playFailureTone() {
    try {
      const ac = getAudioCtx();
      if (!ac) return;
      [260, 185, 130].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, ac.currentTime + i * 0.13);
        gain.gain.setValueAtTime(0.08, ac.currentTime + i * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.13 + 0.32);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(ac.currentTime + i * 0.13);
        osc.stop(ac.currentTime + i * 0.13 + 0.34);
      });
    } catch {}
  }

  function playWarningTone() {
    try {
      const ac = getAudioCtx();
      if (!ac || ac.state === 'suspended') return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(680, ac.currentTime + 0.09);
      gain.gain.setValueAtTime(0.05, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.13);
    } catch {
      // Audio unavailable
    }
  }

  function playCollisionClang() {
    try {
      const ac = getAudioCtx();
      if (!ac || ac.state === 'suspended') return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(62, ac.currentTime + 0.24);
      gain.gain.setValueAtTime(0.14, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.26);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.27);
    } catch {
      // Audio unavailable
    }
  }

  /**
   * Accurate rectangle-based AABB collision check
   */
  function rectsOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  /**
   * Configurable mathematical model linking rheostat resistance (Ω) to conveyor belt speed (px/s).
   * Formula: speed = clamp((driveVoltage / (resistanceOhms + resistanceOffset)) * beltGain, minSpeed, maxSpeed)
   * Higher resistance => lower speed; lower resistance => higher speed.
   */
  const CONVEYOR_SPEED_CONFIG = Object.freeze({
    driveVoltage: 4800,
    resistanceOffset: 18,
    minSpeed: 22,
    maxSpeed: 185,
    maxDeltaPerSec: 220, // prevents unrealistic instant speed spikes
    beltGains: Object.freeze({
      A: 1.0,
      B: 1.18,
    }),
  });

  function calculateBeltSpeedFromResistance(resistanceOhms, beltKey = 'A') {
    const safeR = Number.isFinite(resistanceOhms) ? Math.max(0, resistanceOhms) : 55;
    const gain = CONVEYOR_SPEED_CONFIG.beltGains[beltKey] ?? 1.0;
    const rawSpeed = (CONVEYOR_SPEED_CONFIG.driveVoltage / (safeR + CONVEYOR_SPEED_CONFIG.resistanceOffset)) * gain;
    return clamp(rawSpeed, CONVEYOR_SPEED_CONFIG.minSpeed, CONVEYOR_SPEED_CONFIG.maxSpeed);
  }

  /**
   * Reusable Two-Node Electrical Rheostat Mechanism
   * Supports independent resistance settings for Node A and Node B with:
   * - Min/max ohm limits and invalid-input protection
   * - Smooth slider interpolation
   * - LOW / MEDIUM / HIGH visual feedback
   * - Mouse dragging & keyboard arrow controls
   * - Reset resistance functionality
   * - Speed factor helpers ready for conveyor speed calculations
   */
  class Rheostat {
    constructor(options = {}) {
      this.minOhms = Number.isFinite(options.minOhms) ? options.minOhms : 10;
      this.maxOhms = Number.isFinite(options.maxOhms) ? options.maxOhms : 100;
      if (this.maxOhms <= this.minOhms) {
        this.maxOhms = this.minOhms + 90;
      }

      const initialA = this.sanitizeRatio(options.initialNodeA ?? options.initialValue ?? 0.35);
      const initialB = this.sanitizeRatio(options.initialNodeB ?? 0.62);

      this.defaultNodeA = initialA;
      this.defaultNodeB = initialB;

      this.nodes = {
        A: {
          key: 'A',
          label: 'NODE A',
          target: initialA,
          current: initialA,
          ohms: this.computeOhms(initialA),
          flash: 0,
        },
        B: {
          key: 'B',
          label: 'NODE B',
          target: initialB,
          current: initialB,
          ohms: this.computeOhms(initialB),
          flash: 0,
        },
      };

      // Backward-compatible average power ratio (0..1)
      this.value = 1 - (initialA + initialB) * 0.5;
      this.resistanceOhms = (this.nodes.A.ohms + this.nodes.B.ohms) * 0.5;
      this.nodeAOhms = Math.round(this.nodes.A.ohms);
      this.nodeBOhms = Math.round(this.nodes.B.ohms);

      // Active keyboard selection & pointer state
      this.activeNode = 'A';
      this.draggingNode = null;
      this.dragging = false;

      // Geometry (updated on resize / layout)
      this.x = 0;
      this.y = 0;
      this.width = 270;
      this.height = 224;
      this.sliderX = 0;
      this.sliderW = 200;
      this.sliderH = 22;
      this.sliderAY = 0;
      this.sliderBY = 0;
      this.resetBtn = { x: 0, y: 0, w: 74, h: 20 };

      // Animation state
      this.energyPhase = 0;
      this.changeFlash = 0;
    }

    /**
     * Guard against NaN, Infinity, or non-numeric values and clamp strictly to [0, 1]
     */
    sanitizeRatio(val) {
      const num = Number(val);
      if (!Number.isFinite(num)) return 0.5;
      return clamp(num, 0, 1);
    }

    computeOhms(ratio) {
      return this.minOhms + this.sanitizeRatio(ratio) * (this.maxOhms - this.minOhms);
    }

    getResistanceLevel(ohms) {
      const span = this.maxOhms - this.minOhms;
      const pct = (ohms - this.minOhms) / span;
      if (pct < 0.33) {
        return { label: 'LOW', color: '#6fe376', bg: 'rgba(111, 227, 118, 0.16)' };
      }
      if (pct < 0.67) {
        return { label: 'MED', color: '#ffae42', bg: 'rgba(255, 174, 66, 0.18)' };
      }
      return { label: 'HIGH', color: '#ff5d38', bg: 'rgba(255, 93, 56, 0.22)' };
    }

    /**
     * Set target resistance ratio for a specific node ('A' or 'B')
     */
    setNodeValue(nodeKey, nextRatio) {
      const node = this.nodes[nodeKey];
      if (!node) return;
      const sanitized = this.sanitizeRatio(nextRatio);
      if (Math.abs(sanitized - node.target) > 0.0005) {
        node.target = sanitized;
        node.flash = 1;
        this.changeFlash = 1;
      }
    }

    /**
     * Adjust a specific node (or active node) by delta ratio
     */
    adjustNode(nodeKey, delta) {
      const numDelta = Number(delta);
      if (!Number.isFinite(numDelta)) return;
      const node = this.nodes[nodeKey];
      if (!node) return;
      this.setNodeValue(nodeKey, node.target + numDelta);
    }

    /**
     * Legacy helper: sets both nodes together
     */
    setValue(nextRatio) {
      const sanitized = this.sanitizeRatio(nextRatio);
      this.setNodeValue('A', sanitized);
      this.setNodeValue('B', sanitized);
    }

    adjust(delta) {
      this.adjustNode(this.activeNode, delta);
    }

    toggleActiveNode() {
      this.activeNode = this.activeNode === 'A' ? 'B' : 'A';
    }

    reset() {
      this.setNodeValue('A', this.defaultNodeA);
      this.setNodeValue('B', this.defaultNodeB);
    }

    /**
     * Speed multiplier for conveyor belts based on resistance (higher Ω = slower belt)
     */
    getSpeedFactor(nodeKey = 'A') {
      const node = this.nodes[nodeKey] || this.nodes.A;
      // Low R (0) => 1.5x speed; High R (1) => 0.35x speed
      return 1.5 - node.current * 1.15;
    }

    /**
     * Position the rheostat station relative to canvas layout
     */
    setBounds(centerX, centerY, width, height) {
      this.width = Math.max(230, width);
      this.height = Math.max(216, height);
      this.x = centerX - this.width * 0.5;
      this.y = centerY - this.height * 0.5;

      this.sliderW = Math.max(120, this.width - 52);
      this.sliderH = 22;
      this.sliderX = centerX - this.sliderW * 0.5;
      this.sliderAY = this.y + 72;
      this.sliderBY = this.y + 132;

      this.resetBtn = {
        x: this.x + this.width - 86,
        y: this.y + this.height - 28,
        w: 72,
        h: 20,
      };
    }

    hitTestReset(px, py) {
      const b = this.resetBtn;
      return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    }

    hitTestNodeSlider(px, py) {
      if (px >= this.sliderX - 18 && px <= this.sliderX + this.sliderW + 18) {
        if (py >= this.sliderAY - 18 && py <= this.sliderAY + this.sliderH + 14) {
          return 'A';
        }
        if (py >= this.sliderBY - 18 && py <= this.sliderBY + this.sliderH + 14) {
          return 'B';
        }
      }
      return null;
    }

    hitTestSlider(px, py) {
      return this.hitTestNodeSlider(px, py) !== null || this.hitTestReset(px, py);
    }

    setValueFromPointer(px, nodeKey = this.draggingNode || this.activeNode) {
      const ratio = (px - this.sliderX) / this.sliderW;
      this.setNodeValue(nodeKey, ratio);
    }

    /**
     * Smoothly interpolate slider positions and advance electrical energy flow
     */
    update(dt, pausedScale = 1) {
      const smooth = Math.min(1, dt * 12);

      for (const key of ['A', 'B']) {
        const node = this.nodes[key];
        node.current += (node.target - node.current) * smooth;
        node.ohms = this.computeOhms(node.current);
        node.flash = Math.max(0, node.flash - dt * 2.8);
      }

      this.nodeAOhms = Math.round(this.nodes.A.ohms);
      this.nodeBOhms = Math.round(this.nodes.B.ohms);
      this.resistanceOhms = (this.nodes.A.ohms + this.nodes.B.ohms) * 0.5;
      // Average inverse resistance acts as normalized furnace power (0..1)
      this.value = clamp(1 - (this.nodes.A.current + this.nodes.B.current) * 0.5, 0, 1);

      const energySpeed = 0.7 + this.value * 2.5;
      this.energyPhase = (this.energyPhase + dt * energySpeed * pausedScale) % 1;
      this.changeFlash = Math.max(0, this.changeFlash - dt * 2.8);
    }

    /**
     * Draw copper wire segment with animated electrical energy pulses
     */
    drawCopperWire(ctxRef, x1, y1, x2, y2, activeRatio) {
      ctxRef.strokeStyle = '#331c0d';
      ctxRef.lineWidth = 6;
      ctxRef.lineCap = 'round';
      ctxRef.beginPath();
      ctxRef.moveTo(x1, y1);
      ctxRef.lineTo(x2, y2);
      ctxRef.stroke();

      ctxRef.strokeStyle = '#c47435';
      ctxRef.lineWidth = 3;
      ctxRef.stroke();

      const pulseCount = 2;
      const glow = 0.4 + activeRatio * 0.6;
      for (let i = 0; i < pulseCount; i++) {
        const t = (this.energyPhase + i / pulseCount) % 1;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;

        ctxRef.fillStyle = `rgba(255, 228, 130, ${glow})`;
        ctxRef.beginPath();
        ctxRef.arc(px, py, 2.8, 0, Math.PI * 2);
        ctxRef.fill();
      }
    }

    /**
     * Draw a single independent resistance slider track + glowing coil
     */
    drawNodeSlider(ctxRef, node, sy, isSelected) {
      const { sliderX, sliderW, sliderH } = this;
      const knobX = sliderX + node.current * sliderW;
      const knobY = sy + sliderH * 0.5;
      const level = this.getResistanceLevel(node.ohms);

      // Node header & live ohm readout
      ctxRef.fillStyle = isSelected ? '#fff2c2' : '#d7a65c';
      ctxRef.font = '700 11px Rajdhani, sans-serif';
      ctxRef.textAlign = 'left';
      ctxRef.fillText(
        `${isSelected ? '▸ ' : ''}${node.label} (BELT ${node.key})`,
        sliderX,
        sy - 7
      );

      // LOW / MED / HIGH badge
      ctxRef.fillStyle = level.bg;
      ctxRef.fillRect(sliderX + sliderW - 92, sy - 19, 38, 15);
      ctxRef.fillStyle = level.color;
      ctxRef.font = '700 10px Rajdhani, sans-serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText(level.label, sliderX + sliderW - 73, sy - 8);

      // Live ohms value
      ctxRef.fillStyle = node.flash > 0.15 ? '#fff2c2' : '#f4e6d2';
      ctxRef.font = '700 12px Rajdhani, sans-serif';
      ctxRef.textAlign = 'right';
      ctxRef.fillText(`${Math.round(node.ohms)} Ω`, sliderX + sliderW, sy - 7);

      // Wound glowing coil track
      const coilTurns = 16;
      const coilTop = sy + 3;
      const coilBottom = sy + sliderH - 3;
      ctxRef.lineWidth = 2.6;
      ctxRef.lineCap = 'round';
      for (let i = 0; i < coilTurns; i++) {
        const t1 = i / coilTurns;
        const t2 = (i + 1) / coilTurns;
        const cx1 = sliderX + t1 * sliderW;
        const cx2 = sliderX + t2 * sliderW;
        const isHot = t1 <= node.current;

        ctxRef.strokeStyle = isHot ? level.color : '#4f3f33';
        ctxRef.beginPath();
        ctxRef.moveTo(cx1, i % 2 === 0 ? coilTop : coilBottom);
        ctxRef.lineTo(cx2, i % 2 === 0 ? coilBottom : coilTop);
        ctxRef.stroke();
      }

      // Rail border
      ctxRef.strokeStyle = isSelected ? '#d7a65c' : '#6e5235';
      ctxRef.lineWidth = isSelected ? 1.8 : 1.2;
      ctxRef.strokeRect(sliderX - 2, sy, sliderW + 4, sliderH);

      // Change pulse ring
      if (node.flash > 0.02) {
        const pulseR = 11 + (1 - node.flash) * 16;
        ctxRef.strokeStyle = level.color;
        ctxRef.globalAlpha = node.flash * 0.65;
        ctxRef.lineWidth = 2;
        ctxRef.beginPath();
        ctxRef.arc(knobX, knobY, pulseR, 0, Math.PI * 2);
        ctxRef.stroke();
        ctxRef.globalAlpha = 1;
      }

      // Wiper handle
      const handleGrad = ctxRef.createLinearGradient(knobX - 8, knobY - 12, knobX + 8, knobY + 12);
      handleGrad.addColorStop(0, '#f3d28f');
      handleGrad.addColorStop(0.5, '#9a6b32');
      handleGrad.addColorStop(1, '#3b240f');
      ctxRef.fillStyle = handleGrad;
      ctxRef.beginPath();
      ctxRef.roundRect(knobX - 8, sy - 4, 16, sliderH + 8, 3);
      ctxRef.fill();
      ctxRef.strokeStyle = this.draggingNode === node.key ? '#fff2c2' : '#2b1a0c';
      ctxRef.lineWidth = 1.8;
      ctxRef.stroke();
    }

    /**
     * Draw the full two-node rheostat unit on canvas
     */
    draw(ctxRef, floorY, inTargetBand) {
      const { x, y, width, height, sliderX, sliderW, sliderAY, sliderBY, resetBtn } = this;
      const centerX = x + width * 0.5;

      ctxRef.save();

      // Console pedestal to floor
      if (floorY > y + height - 6) {
        ctxRef.fillStyle = '#1b1614';
        ctxRef.fillRect(centerX - 28, y + height - 6, 56, floorY - (y + height - 6) + 12);
        ctxRef.strokeStyle = 'rgba(154, 107, 50, 0.35)';
        ctxRef.lineWidth = 1.5;
        ctxRef.strokeRect(centerX - 28, y + height - 6, 56, floorY - (y + height - 6) + 12);
      }

      // Console shadow
      ctxRef.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctxRef.fillRect(x + 8, y + 8, width, height);

      // Bronze-framed console housing
      const boxGrad = ctxRef.createLinearGradient(x, y, x + width, y + height);
      boxGrad.addColorStop(0, '#322924');
      boxGrad.addColorStop(1, '#141110');
      ctxRef.fillStyle = boxGrad;
      ctxRef.beginPath();
      ctxRef.roundRect(x, y, width, height, 8);
      ctxRef.fill();
      ctxRef.strokeStyle = this.changeFlash > 0.05 ? '#ffae42' : '#9a6b32';
      ctxRef.lineWidth = 2.5;
      ctxRef.stroke();

      drawRivet(x + 12, y + 12, 3);
      drawRivet(x + width - 12, y + 12, 3);
      drawRivet(x + 12, y + height - 12, 3);
      drawRivet(x + width - 12, y + height - 12, 3);

      // Header
      ctxRef.fillStyle = '#d7a65c';
      ctxRef.font = '700 12px Rajdhani, sans-serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText('DUAL-NODE RHEOSTAT (10–100 Ω)', centerX, y + 22);

      // Status lamp
      ctxRef.fillStyle = inTargetBand ? '#6fe376' : '#ff9429';
      ctxRef.beginPath();
      ctxRef.arc(x + width - 22, y + 20, 5, 0, Math.PI * 2);
      ctxRef.fill();

      // Copper bus wires linking left/right terminals
      this.drawCopperWire(ctxRef, sliderX - 10, sliderAY + 11, sliderX - 10, sliderBY + 11, 1 - this.nodes.A.current);
      this.drawCopperWire(
        ctxRef,
        sliderX + sliderW + 10,
        sliderAY + 11,
        sliderX + sliderW + 10,
        sliderBY + 11,
        1 - this.nodes.B.current
      );

      // Draw independent Node A and Node B sliders
      this.drawNodeSlider(ctxRef, this.nodes.A, sliderAY, this.activeNode === 'A');
      this.drawNodeSlider(ctxRef, this.nodes.B, sliderBY, this.activeNode === 'B');

      // Footer hint
      ctxRef.fillStyle = '#c2aa8f';
      ctxRef.font = '700 10px Rajdhani, sans-serif';
      ctxRef.textAlign = 'left';
      ctxRef.fillText('TAB: NODE  |  ←→: ADJUST', x + 14, y + height - 14);

      // Reset Ω button
      ctxRef.fillStyle = '#3b2918';
      ctxRef.beginPath();
      ctxRef.roundRect(resetBtn.x, resetBtn.y, resetBtn.w, resetBtn.h, 3);
      ctxRef.fill();
      ctxRef.strokeStyle = '#d7a65c';
      ctxRef.lineWidth = 1.2;
      ctxRef.stroke();
      ctxRef.fillStyle = '#f4e6d2';
      ctxRef.font = '700 10px Rajdhani, sans-serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText('RESET Ω (R)', resetBtn.x + resetBtn.w * 0.5, resetBtn.y + 13);

      ctxRef.restore();
    }
  }

  // Reusable two-node rheostat instance
  const rheostatUnit = new Rheostat({
    minOhms: 10,
    maxOhms: 100,
    initialValue: 0.42,
  });

  // Core simulation state
  const state = {
    mode: GameState.MENU,
    howToOpen: false,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    time: 0,
    lastFrameTime: 0,
    rafId: 0,

    // Forge & Rheostat parameters
    rheostat: 0.42, // 0..1 normalized dial setting
    hearthTemp: 680, // Degrees Celsius (ambient 220..1450)
    targetTemp: 920,
    targetBandHalfWidth: 95,
    targetDriftTimer: 0,
    heatStability: 0,

    // Animated machinery timers
    fanAngle: 0,
    bellowsPhase: 0,

    // Level 1 independent conveyor belt speeds (px/sec, ready for rheostat integration)
    conveyorSpeeds: {
      belt1: 72,
      belt2: 118,
    },
    conveyorBelts: [],

    // Pointer state
    pointer: {
      x: 0,
      y: 0,
      down: false,
      draggingDial: false,
    },

    // Keyboard state
    keys: new Set(),

    // Computed layout geometry (updated on resize)
    layout: {
      floorY: 0,
      furnaceX: 0,
      furnaceY: 0,
      furnaceR: 120,
      dialX: 0,
      dialY: 0,
      dialR: 72,
      conveyorX: 0,
      conveyorY: 0,
      conveyorW: 0,
      conveyorH: 34,
      bellowsX: 0,
      bellowsY: 0,
      bellowsW: 110,
      bellowsH: 90,
      ventX: 0,
      ventY: 0,
      ventR: 38,
    },

    // Level 1 objective & timer state (no active dying charcoal drafts in Level 1)
    level: 1,
    levelGoalTransfers: 10,
    levelDuration: 60,
    levelTime: 60,

    // Collision & transfer tracking
    score: 0,
    transfers: 0,
    collisions: 0,
    maxCollisions: 3,
    collisionEvents: [],
    collisionFlash: 0,
    warningCooldown: 0,

    // Particle pools
    embers: [],
    sparks: [],
    smoke: [],
  };

  /**
   * Clamp helper
   */
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /**
   * Deterministic pseudo-random helper for consistent brick shading
   */
  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  /**
   * Create a single slow-floating ember particle
   */
  function createEmber(randomY = false) {
    const baseX = state.mode === GameState.MENU ? state.width * 0.5 : state.layout.furnaceX;
    const spread = state.width * 0.7;
    const x = baseX + (Math.random() - 0.5) * spread;
    const y = randomY
      ? Math.random() * state.height
      : state.layout.furnaceY + (Math.random() - 0.35) * state.layout.furnaceR * 0.8;

    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 26,
      vy: -(22 + Math.random() * 52),
      radius: 1.2 + Math.random() * 2.6,
      life: Math.random() * 0.9,
      maxLife: 2.2 + Math.random() * 2.8,
      flickerOffset: Math.random() * Math.PI * 2,
    };
  }

  /**
   * Create a bright fast-moving spark burst particle from the furnace mouth
   */
  function createSpark() {
    const { furnaceX, furnaceY, furnaceR } = state.layout;
    const speed = 75 + Math.random() * 145 * (0.5 + state.rheostat);
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.45;
    return {
      x: furnaceX + (Math.random() - 0.5) * furnaceR * 0.7,
      y: furnaceY + furnaceR * 0.15,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.65,
      size: 1.4 + Math.random() * 1.8,
    };
  }

  /**
   * Create a subtle smoke / steam puff near the exhaust hood or pipe valve
   */
  function createSmokePuff(randomY = false) {
    const { furnaceX, ventX, ventY } = state.layout;
    const fromHood = Math.random() < 0.7;
    return {
      x: fromHood ? furnaceX + (Math.random() - 0.5) * 60 : ventX + (Math.random() - 0.5) * 18,
      y: randomY ? Math.random() * 120 : fromHood ? Math.max(30, state.layout.furnaceY - state.layout.furnaceR * 1.45) : ventY,
      vx: 8 + Math.random() * 16,
      vy: -(16 + Math.random() * 24),
      radius: 14 + Math.random() * 20,
      life: 0,
      maxLife: 2.6 + Math.random() * 2.2,
    };
  }

  /**
   * Create a single animated conveyor belt with independent speed and cargo objects
   */
  function createConveyorBelt(config) {
    const belt = {
      id: config.id,
      label: config.label,
      x: 0,
      y: 0,
      width: 300,
      height: 28,
      baseSpeed: config.baseSpeed, // px/sec
      speed: config.baseSpeed, // active speed (ready for rheostat modulation)
      direction: config.direction, // 1 = right, -1 = left
      offset: 0,
      rollerAngle: 0,
      cargo: config.cargo.map((item) => ({ ...item })),

      /**
       * Update belt slats, roller rotation, and moving metal cargo within screen/belt boundaries
       */
      update(dt, pausedScale = 1) {
        const activeSpeed = Math.max(0, this.speed) * pausedScale;
        const deltaX = activeSpeed * this.direction * dt;

        this.offset = (this.offset + deltaX) % 36;
        if (this.offset < 0) this.offset += 36;

        const rollerR = Math.max(6, this.height * 0.5);
        this.rollerAngle += deltaX / rollerR;

        // Screen/belt safe boundaries so cargo never leaves the screen
        const minX = 24;
        const maxX = Math.max(minX + 40, this.width - 24);

        // Time-based cargo spawning with multiple patterns (single, pair, staggered)
        this.spawnTimer = (this.spawnTimer ?? 0) + dt * pausedScale;
        const spawnInterval = Math.max(1.35, 3.1 - activeSpeed / 120);
        if (this.spawnTimer >= spawnInterval && this.cargo.length < 7) {
          this.spawnTimer = 0;
          const patterns = ['single', 'pair', 'staggered'];
          const pattern = patterns[this.patternIndex % patterns.length];
          this.patternIndex = ((this.patternIndex ?? 0) + 1) % patterns.length;

          const catalog = [
            { type: 'ingot', w: 38, h: 14 },
            { type: 'billet', w: 32, h: 13 },
            { type: 'plate', w: 44, h: 12 },
            { type: 'gear', w: 28, h: 20 },
            { type: 'crate', w: 34, h: 22 },
          ];

          const spawnOne = (offsetX = 0) => {
            const spec = catalog[Math.floor(Math.random() * catalog.length)];
            const startX = this.direction > 0 ? minX + offsetX : maxX - offsetX;
            this.cargo.push({
              id: `${this.id}-${Math.floor(state.time * 1000)}-${Math.floor(Math.random() * 999)}`,
              beltId: this.id,
              type: spec.type,
              x: clamp(startX, minX, maxX),
              y: this.y - spec.h + 3,
              vx: activeSpeed * this.direction,
              vy: 0,
              w: spec.w,
              h: spec.h,
              heat: 0.65 + state.rheostat * 0.35,
              getBounds() {
                return {
                  left: this.worldX - this.w * 0.5,
                  right: this.worldX + this.w * 0.5,
                  top: this.y,
                  bottom: this.y + this.h,
                };
              },
            });
          };

          if (pattern === 'single') {
            spawnOne(0);
          } else if (pattern === 'pair') {
            spawnOne(0);
            if (this.cargo.length < 7) spawnOne(54);
          } else {
            spawnOne(12);
          }
        }

        // Move each cargo object independently using conveyor speed
        for (let i = this.cargo.length - 1; i >= 0; i--) {
          const item = this.cargo[i];
          item.vx = activeSpeed * this.direction;
          item.x += item.vx * dt;
          item.y = this.y - item.h + 3;
          item.worldX = this.x + item.x;

          // Endpoint visual effect when cargo reaches belt end
          const reachedEnd =
            (this.direction > 0 && item.x >= maxX) ||
            (this.direction < 0 && item.x <= minX);

          if (reachedEnd) {
            if (state.mode === GameState.PLAYING) {
              state.transfers += 1;
              state.score += 150;
            }
            const endX = this.direction > 0 ? this.x + maxX : this.x + minX;
            for (let s = 0; s < 6; s++) {
              state.sparks.push({
                x: endX,
                y: this.y + 4,
                vx: (Math.random() - 0.5) * 140 + this.direction * 40,
                vy: -(50 + Math.random() * 110),
                life: 0,
                maxLife: 0.38 + Math.random() * 0.35,
                size: 1.6 + Math.random() * 1.4,
              });
            }
            this.cargo.splice(i, 1);
            continue;
          }

          // Cool slightly as cargo travels away from the furnace
          const dist = Math.abs(item.worldX - state.layout.furnaceX) / Math.max(120, this.width);
          const targetHeat = clamp(0.96 - dist * 0.72, 0.2, 0.98) * (0.48 + state.rheostat * 0.55);
          item.heat += (targetHeat - item.heat) * Math.min(1, dt * 1.4);
        }
      },

      /**
       * Draw metallic conveyor platform, rotating rollers, animated belt slats, and cargo
       */
      draw() {
        const { x, y, width, height } = this;
        const rollerR = height * 0.5;

        ctx.save();
        // Cast shadow beneath belt
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(x + 8, y + height + 10, Math.max(0, width - 16), 8);

        // Support legs to floor or lower deck
        ctx.fillStyle = '#241e1a';
        const legPositions = [x + 26, x + width * 0.5, x + width - 26];
        for (const lx of legPositions) {
          ctx.fillRect(lx - 5, y + height - 3, 10, 22);
          ctx.strokeStyle = 'rgba(154, 107, 50, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(lx - 5, y + height - 3, 10, 22);
        }

        // Metallic frame body
        ctx.fillStyle = '#1b1614';
        ctx.beginPath();
        ctx.roundRect(x, y, width, height, rollerR);
        ctx.fill();
        ctx.strokeStyle = '#8c612d';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Animated moving belt slats
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 3, width - 8, height - 6, Math.max(2, rollerR - 3));
        ctx.clip();

        ctx.fillStyle = '#332a25';
        for (let sx = x - 36 + this.offset; sx < x + width + 36; sx += 36) {
          ctx.fillRect(sx, y + 3, 18, height - 6);
        }
        ctx.restore();

        // Rotating metallic end rollers
        for (const rx of [x + rollerR, x + width - rollerR]) {
          ctx.save();
          ctx.translate(rx, y + rollerR);
          ctx.fillStyle = '#6b5136';
          ctx.beginPath();
          ctx.arc(0, 0, rollerR - 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.rotate(this.rollerAngle);
          ctx.strokeStyle = '#d7a65c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-(rollerR - 6), 0);
          ctx.lineTo(rollerR - 6, 0);
          ctx.stroke();
          ctx.restore();
          drawRivet(rx, y + rollerR, 2.5);
        }

        // Draw moving metal cargo objects
        for (const item of this.cargo) {
          const ix = x + item.x;
          if (ix < 8 || ix > state.width - 8) continue;

          const iw = item.w || 38;
          const ih = item.h || 14;
          const iy = y - ih + 3;

          // Heat glow around hot metal cargo
          const glowAlpha = clamp(item.heat * 0.52, 0, 0.52);
          const glow = ctx.createRadialGradient(ix, iy + ih / 2, 3, ix, iy + ih / 2, 30);
          glow.addColorStop(0, `rgba(255, 132, 34, ${glowAlpha})`);
          glow.addColorStop(1, 'rgba(255, 132, 34, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(ix - 32, iy - 18, 64, 52);

          const r = Math.floor(78 + item.heat * 176);
          const g = Math.floor(46 + item.heat * 124);
          const b = Math.floor(32 + item.heat * 26);
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

          if (item.type === 'plate') {
            ctx.fillRect(ix - iw * 0.5, iy + 2, iw, ih - 2);
            ctx.strokeStyle = 'rgba(255, 224, 150, 0.4)';
            ctx.lineWidth = 1;
            ctx.strokeRect(ix - iw * 0.5, iy + 2, iw, ih - 2);
          } else if (item.type === 'billet') {
            ctx.beginPath();
            ctx.roundRect(ix - iw * 0.42, iy, iw * 0.84, ih, 4);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 224, 150, 0.35)';
            ctx.lineWidth = 1;
            ctx.stroke();
          } else {
            // Trapezoidal forged ingot
            ctx.beginPath();
            ctx.moveTo(ix - iw * 0.5, iy + ih);
            ctx.lineTo(ix - iw * 0.36, iy);
            ctx.lineTo(ix + iw * 0.36, iy);
            ctx.lineTo(ix + iw * 0.5, iy + ih);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 224, 150, 0.38)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        // Small belt speed tag
        ctx.fillStyle = 'rgba(215, 166, 92, 0.78)';
        ctx.font = '700 10px Rajdhani, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `${this.label}  ${Math.round(this.speed)} px/s`,
          x + 14,
          y + height + 13
        );

        ctx.restore();
      },
    };

    return belt;
  }

  /**
   * Initialize the two Level 1 conveyor belts with independent speeds
   */
  function initConveyorBelts() {
    state.conveyorBelts = [
      createConveyorBelt({
        id: 'belt-1',
        label: 'BELT A (FEED)',
        baseSpeed: state.conveyorSpeeds.belt1,
        direction: 1,
        cargo: [
          { type: 'ingot', x: 60, w: 38, h: 14, heat: 0.92 },
          { type: 'billet', x: 210, w: 32, h: 13, heat: 0.68 },
          { type: 'plate', x: 360, w: 42, h: 12, heat: 0.44 },
        ],
      }),
      createConveyorBelt({
        id: 'belt-2',
        label: 'BELT B (OUTPUT)',
        baseSpeed: state.conveyorSpeeds.belt2,
        direction: -1,
        cargo: [
          { type: 'plate', x: 95, w: 40, h: 12, heat: 0.38 },
          { type: 'ingot', x: 270, w: 38, h: 14, heat: 0.74 },
          { type: 'billet', x: 430, w: 34, h: 13, heat: 0.88 },
        ],
      }),
    ];
  }

  /**
   * Position the two conveyor belts responsively within the room and viewport bounds
   */
  function layoutConveyorBelts() {
    if (state.conveyorBelts.length < 2) return;
    const { conveyorX, conveyorY, conveyorW, conveyorH } = state.layout;
    const beltGap = conveyorH + 40;

    const belt1 = state.conveyorBelts[0];
    belt1.x = conveyorX;
    belt1.y = conveyorY;
    belt1.width = conveyorW;
    belt1.height = conveyorH;

    const belt2 = state.conveyorBelts[1];
    belt2.x = conveyorX + 20;
    belt2.y = Math.min(state.height - conveyorH - 28, conveyorY + beltGap);
    belt2.width = Math.max(200, conveyorW - 20);
    belt2.height = conveyorH;
  }

  /**
   * Seed ambient particle pools and Level 1 conveyor belts
   */
  function initParticles() {
    state.embers = [];
    for (let i = 0; i < 48; i++) {
      state.embers.push(createEmber(true));
    }

    state.sparks = [];
    state.smoke = [];
    for (let i = 0; i < 12; i++) {
      state.smoke.push(createSmokePuff(true));
    }

    initConveyorBelts();
    layoutConveyorBelts();
  }

  /**
   * Resize canvas to fit viewport crisply using devicePixelRatio
   */
  function resizeCanvas() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    const w = state.width;
    const h = state.height;
    const isNarrow = w < 780;
    const minDim = Math.min(w, h);

    const floorY = Math.round(h * (isNarrow ? 0.77 : 0.74));
    state.layout.floorY = floorY;

    if (isNarrow) {
      state.layout.furnaceX = w * 0.5;
      state.layout.furnaceY = h * 0.36;
      state.layout.furnaceR = clamp(minDim * 0.21, 70, 118);

      state.layout.bellowsW = state.layout.furnaceR * 0.82;
      state.layout.bellowsH = state.layout.furnaceR * 0.65;
      state.layout.bellowsX = state.layout.furnaceX - state.layout.furnaceR * 1.95;
      state.layout.bellowsY = state.layout.furnaceY + state.layout.furnaceR * 0.35;

      state.layout.dialX = w * 0.5;
      state.layout.dialY = h * 0.74;
      state.layout.dialR = clamp(minDim * 0.145, 52, 78);

      state.layout.conveyorX = w * 0.08;
      state.layout.conveyorW = w * 0.84;
      state.layout.conveyorY = h * 0.58;
      state.layout.conveyorH = 26;

      state.layout.ventX = w * 0.84;
      state.layout.ventY = h * 0.16;
      state.layout.ventR = 26;
    } else {
      state.layout.furnaceX = w * 0.36;
      state.layout.furnaceY = floorY - clamp(minDim * 0.24, 128, 185);
      state.layout.furnaceR = clamp(minDim * 0.21, 98, 152);

      state.layout.bellowsW = clamp(state.layout.furnaceR * 0.92, 92, 132);
      state.layout.bellowsH = clamp(state.layout.furnaceR * 0.68, 68, 98);
      state.layout.bellowsX = Math.max(28, state.layout.furnaceX - state.layout.furnaceR - state.layout.bellowsW - 24);
      state.layout.bellowsY = floorY - state.layout.bellowsH - 12;

      state.layout.dialX = w * 0.78;
      state.layout.dialY = floorY - clamp(minDim * 0.24, 125, 178);
      state.layout.dialR = clamp(minDim * 0.12, 66, 94);

      state.layout.conveyorX = w * 0.06;
      state.layout.conveyorW = w * 0.56;
      state.layout.conveyorY = floorY + 26;
      state.layout.conveyorH = 30;

    state.layout.ventX = w * 0.14;
      state.layout.ventY = Math.max(82, h * 0.17);
      state.layout.ventR = clamp(minDim * 0.06, 28, 44);
    }

    // Position the reusable two-node rheostat console
    const consoleW = isNarrow ? Math.min(w - 32, 300) : clamp(w * 0.25, 240, 310);
    const consoleH = isNarrow ? 168 : 196;
    rheostatUnit.setBounds(state.layout.dialX, state.layout.dialY, consoleW, consoleH);

    layoutConveyorBelts();
  }

  /**
   * Update UI overlays to reflect current GameState
   */
  function syncUI() {
    menuOverlay.classList.toggle('active', state.mode === GameState.MENU && !state.howToOpen);
    howToOverlay.classList.toggle('active', state.howToOpen);
    pauseOverlay.classList.toggle('active', state.mode === GameState.PAUSED && !state.howToOpen);
    if (gameOverOverlay) {
      gameOverOverlay.classList.toggle('active', state.mode === GameState.GAMEOVER);
    }
    if (winOverlay) {
      winOverlay.classList.toggle('active', state.mode === GameState.WIN);
    }
    hudBar.classList.toggle('visible', state.mode !== GameState.MENU);

    hudStateEl.textContent = state.mode === GameState.PLAYING ? `LVL ${state.level}` : state.mode;
    hudTempEl.textContent = `${Math.round(state.hearthTemp)}°C`;
    hudPowerEl.textContent = `${Math.round(state.rheostat * 100)}%`;
    if (hudTransfersEl) hudTransfersEl.textContent = `${state.transfers}/${state.levelGoalTransfers}`;
    if (hudTimerEl) hudTimerEl.textContent = `${Math.max(0, Math.ceil(state.levelTime))}s`;
    if (hudCollisionsEl) hudCollisionsEl.textContent = `${state.collisions}/${state.maxCollisions}`;
    if (hudScoreEl) hudScoreEl.textContent = String(state.score);
    if (hudMirrorEl) hudMirrorEl.textContent = `${Math.round(mirrorSystem.targetAngleDeg) % 360}°`;
    if (hudHazardEl) {
      const warn = charcoalDraftSystem.getHudWarning();
      hudHazardEl.textContent = warn || (state.level === 2 ? 'SAFE' : 'OFF');
    }
  }

  /**
   * Transition game state cleanly
   */
  function setGameState(nextState) {
    if (!Object.values(GameState).includes(nextState)) {
      return;
    }
    state.mode = nextState;
    state.pointer.draggingDial = false;

    if (nextState === GameState.PLAYING) {
      state.howToOpen = false;
    }

    if (nextState === GameState.WIN) playVictoryFanfare();
    if (nextState === GameState.GAMEOVER) {
      playFailureTone();
      triggerScreenShake(12);
    }
    syncUI();
  }

  /**
   * Reset forge readings for a fresh session
   */
  function resetForge() {
    rheostatUnit.reset();
    state.rheostat = rheostatUnit.value;
    state.hearthTemp = 680;
    state.targetTemp = 920;
    state.targetDriftTimer = 0;
    state.heatStability = 0;
    state.transfers = 0;
    state.score = 0;
    state.collisions = 0;
    state.levelTime = state.levelDuration;
    state.collisionEvents = [];
    state.collisionFlash = 0;
    state.warningCooldown = 0;
    state.sparks = [];
    initConveyorBelts();
    layoutConveyorBelts();
    syncUI();
  }

  /**
   * Detect proximity warnings & accurate AABB rectangle collisions between cargo objects
   */
  function checkCargoCollisions(dt) {
    state.collisionFlash = Math.max(0, state.collisionFlash - dt * 2.6);
    state.warningCooldown = Math.max(0, state.warningCooldown - dt);

    if (state.mode !== GameState.PLAYING) return;

    const warningGap = 28;
    let anyWarning = false;

    for (const belt of state.conveyorBelts) {
      const items = belt.cargo;
      for (const item of items) {
        item.warning = false;
        item.hitCooldown = Math.max(0, (item.hitCooldown ?? 0) - dt);
      }

      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const boxA = a.getBounds ? a.getBounds() : { left: belt.x + a.x - a.w * 0.5, right: belt.x + a.x + a.w * 0.5, top: belt.y - a.h + 3, bottom: belt.y + 3 };
          const boxB = b.getBounds ? b.getBounds() : { left: belt.x + b.x - b.w * 0.5, right: belt.x + b.x + b.w * 0.5, top: belt.y - b.h + 3, bottom: belt.y + 3 };

          // Proximity warning before impact
          const gap = Math.max(boxA.left - boxB.right, boxB.left - boxA.right);
          if (gap >= 0 && gap < warningGap) {
            a.warning = true;
            b.warning = true;
            anyWarning = true;
          }

          // Accurate rectangle collision check
          if (rectsOverlap(boxA, boxB)) {
            // Prevent overlap by separating objects horizontally
            const overlap = Math.min(boxA.right - boxB.left, boxB.right - boxA.left);
            const push = Math.max(2, overlap * 0.55);
            if (a.x <= b.x) {
              a.x -= push;
              b.x += push;
            } else {
              a.x += push;
              b.x -= push;
            }

            if ((a.hitCooldown ?? 0) <= 0 && (b.hitCooldown ?? 0) <= 0) {
              a.hitCooldown = 0.65;
              b.hitCooldown = 0.65;
              state.collisions += 1;
              state.score = Math.max(0, state.score - 100);
              state.collisionFlash = 1;
              state.collisionEvents.push({
                time: state.time,
                beltId: belt.id,
                x: (belt.x + a.x + belt.x + b.x) * 0.5,
                y: belt.y,
              });

              playCollisionClang();
              triggerScreenShake(9);

              // Collision spark burst
              const cx = (belt.x + a.x + belt.x + b.x) * 0.5;
              for (let s = 0; s < 14; s++) {
                state.sparks.push({
                  x: cx,
                  y: belt.y - 4,
                  vx: (Math.random() - 0.5) * 220,
                  vy: -(60 + Math.random() * 140),
                  life: 0,
                  maxLife: 0.45 + Math.random() * 0.4,
                  size: 2 + Math.random() * 1.6,
                });
              }

              // Trigger game failure on max dangerous collisions
              if (state.collisions >= state.maxCollisions) {
                if (gameOverStatsEl) {
                  gameOverStatsEl.textContent = `Collisions: ${state.collisions}/${state.maxCollisions}  |  Safe Transfers: ${state.transfers}`;
                }
                setGameState(GameState.GAMEOVER);
                return;
              }
            }
          }
        }
      }
    }

    if (anyWarning && state.warningCooldown <= 0) {
      state.warningCooldown = 0.85;
      playWarningTone();
    }

    if (hudTransfersEl) hudTransfersEl.textContent = String(state.transfers);
    if (hudCollisionsEl) hudCollisionsEl.textContent = `${state.collisions}/${state.maxCollisions}`;
  }

  /**
   * Toggle How to Play modal
   */
  function setHowToOpen(open) {
    state.howToOpen = open;
    syncUI();
  }

  /**
   * Convert pointer position relative to the rheostat dial into a normalized 0..1 angle
   */
  function updateDialFromPointer(px, py) {
    const { dialX, dialY } = state.layout;
    const angle = Math.atan2(py - dialY, px - dialX);

    let deg = (angle * 180) / Math.PI;
    if (deg < 0) deg += 360;

    let relative = deg - 135;
    if (relative < 0) relative += 360;

    if (relative > 270) {
      state.rheostat = relative < 315 ? 1 : 0;
    } else {
      state.rheostat = clamp(relative / 270, 0, 1);
    }
  }

  /**
   * Check whether a point hits the rheostat dial hit area
   */
  function isPointOnDial(px, py) {
    const dx = px - state.layout.dialX;
    const dy = py - state.layout.dialY;
    return Math.hypot(dx, dy) <= state.layout.dialR + 28;
  }

  /**
   * Update simulation each frame
   */
  function update(dt) {
    state.time += dt;
    const pausedScale = state.mode === GameState.PAUSED ? 0.1 : 1;
    const heatBoost = 0.65 + state.rheostat * 1.15;

    // Animated machinery (fan, bellows)
    state.fanAngle += dt * (1.2 + state.rheostat * 4.8) * pausedScale;
    state.bellowsPhase += dt * (1.6 + state.rheostat * 4.2) * pausedScale;

    // Update both Level 1 conveyor belts with independent speed variables
    for (const belt of state.conveyorBelts) {
      belt.speed = belt.id === 'belt-1'
        ? state.conveyorSpeeds.belt1
        : state.conveyorSpeeds.belt2;
      belt.update(dt, pausedScale);
    }

    // Update ambient embers
    for (let i = 0; i < state.embers.length; i++) {
      const e = state.embers[i];
      e.life += dt * pausedScale;
      e.x += (e.vx + Math.sin(state.time * 2.4 + e.flickerOffset) * 14) * dt * pausedScale;
      e.y += e.vy * heatBoost * dt * pausedScale;

      if (e.life >= e.maxLife || e.y < -20) {
        state.embers[i] = createEmber(false);
      }
    }

    // Emit and update bright furnace sparks
    if (state.mode !== GameState.PAUSED) {
      const sparkChance = (0.12 + state.rheostat * 0.45) * (state.mode === GameState.MENU ? 0.5 : 1);
      if (Math.random() < sparkChance && state.sparks.length < 36) {
        state.sparks.push(createSpark());
      }
    }

    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.life += dt * pausedScale;
      s.vy += 150 * dt * pausedScale; // Gravity arc
      s.x += s.vx * dt * pausedScale;
      s.y += s.vy * dt * pausedScale;

      if (s.life >= s.maxLife) {
        state.sparks.splice(i, 1);
      }
    }

    // Update smoke / steam puffs
    for (let i = 0; i < state.smoke.length; i++) {
      const puff = state.smoke[i];
      puff.life += dt * pausedScale;
      puff.x += puff.vx * dt * pausedScale;
      puff.y += puff.vy * dt * pausedScale;
      puff.radius += dt * 7 * pausedScale;
      if (puff.life >= puff.maxLife) {
        state.smoke[i] = createSmokePuff(false);
      }
    }

    if (state.mode !== GameState.PLAYING) {
      return;
    }

    // Keyboard rheostat slider control
    let adjust = 0;
    if (state.keys.has('ArrowUp') || state.keys.has('KeyW')) adjust += 0.55;
    if (state.keys.has('ArrowDown') || state.keys.has('KeyS')) adjust -= 0.55;
    if (state.keys.has('ArrowRight') || state.keys.has('KeyD')) adjust += 0.35;
    if (state.keys.has('ArrowLeft') || state.keys.has('KeyA')) adjust -= 0.35;

    if (adjust !== 0) {
      rheostatUnit.adjust(adjust * dt);
    }

    // Sync simulation power with reusable two-node rheostat
    rheostatUnit.update(dt, pausedScale);
    state.rheostat = rheostatUnit.value;

    // Calculate independent target speed for each conveyor from its rheostat node resistance
    const maxStep = CONVEYOR_SPEED_CONFIG.maxDeltaPerSec * dt;
    for (const belt of state.conveyorBelts) {
      const nodeKey = belt.id === 'belt-1' ? 'A' : 'B';
      const nodeOhms = rheostatUnit.nodes[nodeKey].ohms;
      const targetSpeed = calculateBeltSpeedFromResistance(nodeOhms, nodeKey);
      const delta = clamp(targetSpeed - belt.speed, -maxStep, maxStep);
      belt.speed = clamp(
        belt.speed + delta,
        CONVEYOR_SPEED_CONFIG.minSpeed,
        CONVEYOR_SPEED_CONFIG.maxSpeed
      );
      if (nodeKey === 'A') {
        state.conveyorSpeeds.belt1 = belt.speed;
      } else {
        state.conveyorSpeeds.belt2 = belt.speed;
      }
    }

    if (hudBeltAEl) hudBeltAEl.textContent = `${Math.round(state.conveyorSpeeds.belt1)} px/s`;
    if (hudBeltBEl) hudBeltBEl.textContent = `${Math.round(state.conveyorSpeeds.belt2)} px/s`;
    if (hudScoreEl) hudScoreEl.textContent = String(state.score);
    if (hudMirrorEl) hudMirrorEl.textContent = `${Math.round(mirrorSystem.targetAngleDeg) % 360}°`;
    if (hudHazardEl) {
      const warn = charcoalDraftSystem.getHudWarning();
      hudHazardEl.textContent = warn || (state.level === 2 ? 'SAFE' : 'OFF');
    }
    if (hudOhmsEl) hudOhmsEl.textContent = `${rheostatUnit.nodeAOhms}/${rheostatUnit.nodeBOhms} Ω`;
    if (hudProgressFillEl) {
      const pct = clamp((state.transfers / state.levelGoalTransfers) * 100, 0, 100);
      hudProgressFillEl.style.width = `${pct}%`;
    }

    // Level 1 countdown timer
    state.levelTime = Math.max(0, state.levelTime - dt);
    if (hudTimerEl) hudTimerEl.textContent = `${Math.ceil(state.levelTime)}s`;
    if (state.levelTime <= 0 && state.transfers < state.levelGoalTransfers) {
      if (gameOverStatsEl) {
        gameOverStatsEl.textContent = `Time expired! Delivered ${state.transfers}/${state.levelGoalTransfers} cargo  |  Collisions: ${state.collisions}`;
      }
      setGameState(GameState.GAMEOVER);
      return;
    }

    // Level 1/2 win condition
    if (state.transfers >= state.levelGoalTransfers) {
      const elapsed = Math.max(0, Math.round(state.levelDuration - state.levelTime));
      const rating = getPerformanceRating(state.score, state.collisions, state.levelGoalTransfers);
      if (winStatsEl) {
        winStatsEl.textContent = `Score: ${state.score} · Rank: ${rating} · ${state.transfers}/${state.levelGoalTransfers} in ${elapsed}s`;
      }
      setGameState(GameState.WIN);
      return;
    }

    checkCargoCollisions(dt);

    // Furnace thermodynamics
    const equilibriumTemp = 220 + state.rheostat * 1230;
    const thermalRate = 1.45;
    state.hearthTemp += (equilibriumTemp - state.hearthTemp) * Math.min(1, thermalRate * dt);

    // Subtle target band drift
    state.targetDriftTimer += dt;
    if (state.targetDriftTimer > 6.5) {
      state.targetDriftTimer = 0;
      state.targetTemp = 580 + Math.random() * 620;
    }

    // Track stability inside target band
    const diff = Math.abs(state.hearthTemp - state.targetTemp);
    if (diff <= state.targetBandHalfWidth) {
      state.heatStability = clamp(state.heatStability + dt * 0.22, 0, 1);
    } else {
      state.heatStability = clamp(state.heatStability - dt * 0.14, 0, 1);
    }

    // Sync HUD values
    hudTempEl.textContent = `${Math.round(state.hearthTemp)}°C`;
    hudPowerEl.textContent = `${Math.round(state.rheostat * 100)}%`;
  }

  /**
   * Draw a small bronze rivet
   */
  function drawRivet(x, y, r = 3.2) {
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, '#f3d28f');
    grad.addColorStop(0.55, '#9a6b32');
    grad.addColorStop(1, '#3b240f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Draw iron brick walls, I-beam metal supports, and metallic floor
   */
  function drawRoomArchitecture() {
    const { width, height, layout } = state;
    const floorY = layout.floorY;

    // 1. Iron brick wall base
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, '#100d0c');
    wallGrad.addColorStop(0.65, '#1b1512');
    wallGrad.addColorStop(1, '#120e0c');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    // Draw staggered iron bricks
    const brickW = 68;
    const brickH = 26;
    const rows = Math.ceil(floorY / brickH);
    const cols = Math.ceil(width / brickW) + 1;

    for (let r = 0; r < rows; r++) {
      const y = r * brickH;
      const offsetX = r % 2 === 0 ? 0 : -brickW * 0.5;
      for (let c = 0; c < cols; c++) {
        const x = c * brickW + offsetX;
        const n = hash2D(c + r * 0.17, r);
        const lum = Math.floor(20 + n * 16);
        const warm = Math.floor(n * 8);
        ctx.fillStyle = `rgb(${lum + warm}, ${lum}, ${Math.max(10, lum - 3)})`;
        ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);

        // Subtle top bevel highlight
        ctx.fillStyle = 'rgba(255, 226, 185, 0.045)';
        ctx.fillRect(x + 1, y + 1, brickW - 2, 2);
      }
    }

    // 2. Vertical I-beam metal wall supports
    const beamPositions = [width * 0.04, width * 0.62, width * 0.96];
    for (const bx of beamPositions) {
      const bw = 26;
      const beamGrad = ctx.createLinearGradient(bx - bw / 2, 0, bx + bw / 2, 0);
      beamGrad.addColorStop(0, '#110e0d');
      beamGrad.addColorStop(0.28, '#2f2824');
      beamGrad.addColorStop(0.55, '#1d1815');
      beamGrad.addColorStop(1, '#0d0a09');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(bx - bw / 2, 0, bw, floorY);

      ctx.strokeStyle = 'rgba(154, 107, 50, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - bw / 2, 0, bw, floorY);

      for (let ry = 36; ry < floorY - 20; ry += 72) {
        drawRivet(bx - 7, ry, 2.3);
        drawRivet(bx + 7, ry, 2.3);
      }
    }

    // Overhead horizontal steel girder
    ctx.fillStyle = '#1b1614';
    ctx.fillRect(0, 0, width, 24);
    ctx.fillStyle = 'rgba(154, 107, 50, 0.35)';
    ctx.fillRect(0, 22, width, 2);

    // 3. Metallic riveted floor
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    floorGrad.addColorStop(0, '#26201c');
    floorGrad.addColorStop(0.18, '#1a1614');
    floorGrad.addColorStop(1, '#0b0908');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    // Floor horizon trim bar
    ctx.fillStyle = '#5c3d1e';
    ctx.fillRect(0, floorY - 3, width, 5);
    ctx.fillStyle = '#d7a65c';
    ctx.fillRect(0, floorY - 3, width, 1.5);

    // Floor steel deck seams
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 2;
    const tileStep = 110;
    for (let x = 0; x < width; x += tileStep) {
      ctx.beginPath();
      ctx.moveTo(x, floorY + 2);
      ctx.lineTo(x + (x - width * 0.5) * 0.18, height);
      ctx.stroke();
    }

    // Subtle diamond-plate ticks
    ctx.strokeStyle = 'rgba(215, 166, 92, 0.05)';
    ctx.lineWidth = 1;
    for (let y = floorY + 18; y < height; y += 26) {
      for (let x = 18; x < width; x += 54) {
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y + 4);
        ctx.stroke();
      }
    }

    // Warm furnace reflection on the metallic floor
    const refGrad = ctx.createRadialGradient(
      layout.furnaceX,
      floorY + 12,
      10,
      layout.furnaceX,
      floorY + 12,
      layout.furnaceR * 2.2
    );
    const glowA = 0.12 + state.rheostat * 0.22;
    refGrad.addColorStop(0, `rgba(255, 140, 36, ${glowA})`);
    refGrad.addColorStop(1, 'rgba(255, 140, 36, 0)');
    ctx.fillStyle = refGrad;
    ctx.fillRect(0, floorY, width, height - floorY);
  }

  /**
   * Draw overhead exhaust hood, ventilation fan, and connected iron/copper piping
   */
  function drawPipingAndVents() {
    const { width, layout } = state;
    const { furnaceX, furnaceY, furnaceR, ventX, ventY, ventR, bellowsX, bellowsY, bellowsW, bellowsH } = layout;

    // 1. Horizontal ventilation duct across top
    const ductY = 38;
    const ductGrad = ctx.createLinearGradient(0, ductY, 0, ductY + 28);
    ductGrad.addColorStop(0, '#3a322d');
    ductGrad.addColorStop(0.5, '#211c19');
    ductGrad.addColorStop(1, '#120f0d');
    ctx.fillStyle = ductGrad;
    ctx.fillRect(0, ductY, width, 28);
    ctx.strokeStyle = 'rgba(154, 107, 50, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, ductY, width, 28);

    // Flanged duct joints
    for (let x = 120; x < width; x += 180) {
      ctx.fillStyle = '#473a30';
      ctx.fillRect(x - 4, ductY - 3, 8, 34);
      drawRivet(x, ductY + 6, 2);
      drawRivet(x, ductY + 22, 2);
    }

    // 2. Overhead furnace exhaust hood & flue
    const hoodTopY = ductY + 24;
    const hoodBottomY = furnaceY - furnaceR - 22;
    if (hoodBottomY > hoodTopY + 12) {
      // Vertical flue pipe
      const flueW = furnaceR * 0.72;
      const flueGrad = ctx.createLinearGradient(furnaceX - flueW / 2, 0, furnaceX + flueW / 2, 0);
      flueGrad.addColorStop(0, '#14100e');
      flueGrad.addColorStop(0.4, '#362d28');
      flueGrad.addColorStop(0.75, '#221c18');
      flueGrad.addColorStop(1, '#100c0b');
      ctx.fillStyle = flueGrad;
      ctx.fillRect(furnaceX - flueW / 2, hoodTopY, flueW, hoodBottomY - hoodTopY);

      // Slanted hood canopy
      ctx.beginPath();
      ctx.moveTo(furnaceX - flueW * 0.56, hoodBottomY - 34);
      ctx.lineTo(furnaceX + flueW * 0.56, hoodBottomY - 34);
      ctx.lineTo(furnaceX + furnaceR * 1.18, hoodBottomY + 8);
      ctx.lineTo(furnaceX - furnaceR * 1.18, hoodBottomY + 8);
      ctx.closePath();
      ctx.fillStyle = '#241e1a';
      ctx.fill();
      ctx.strokeStyle = '#9a6b32';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hood rim rivets
      for (let i = -3; i <= 3; i++) {
        drawRivet(furnaceX + i * (furnaceR * 0.3), hoodBottomY + 1, 2.5);
      }
    }

    // 3. Spinning circular intake ventilation fan
    ctx.save();
    ctx.translate(ventX, ventY);

    ctx.fillStyle = '#120f0e';
    ctx.beginPath();
    ctx.arc(0, 0, ventR + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8c612d';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Spinning blades
    ctx.save();
    ctx.rotate(state.fanAngle);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.fillStyle = '#3a3029';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(ventR - 3, -9);
      ctx.lineTo(ventR - 3, 5);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Fan hub and grille cross
    ctx.strokeStyle = 'rgba(154, 107, 50, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-ventR, 0);
    ctx.lineTo(ventR, 0);
    ctx.moveTo(0, -ventR);
    ctx.lineTo(0, ventR);
    ctx.stroke();

    drawRivet(0, 0, 5.5);
    ctx.restore();

    // 4. Copper bellows pipe linking bellows housing to furnace
    const pipeStartX = bellowsX + bellowsW;
    const pipeStartY = bellowsY + bellowsH * 0.42;
    const pipeEndX = furnaceX - furnaceR + 6;
    const pipeEndY = Math.min(layout.floorY - 40, furnaceY + furnaceR * 0.25);

    ctx.strokeStyle = '#382212';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pipeStartX, pipeStartY);
    ctx.lineTo((pipeStartX + pipeEndX) * 0.5, pipeStartY);
    ctx.lineTo((pipeStartX + pipeEndX) * 0.5, pipeEndY);
    ctx.lineTo(pipeEndX, pipeEndY);
    ctx.stroke();

    ctx.strokeStyle = '#9a6b32';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.strokeStyle = '#d7a65c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5. Overhead power conduit linking Rheostat station toward the furnace
    const conduitY = layout.floorY - 12;
    ctx.strokeStyle = '#2e1f14';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(furnaceX + furnaceR * 0.7, conduitY);
    ctx.lineTo(layout.dialX, conduitY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 148, 41, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /**
   * Draw animated blacksmith bellows machinery beside the furnace
   */
  function drawBellows() {
    const { bellowsX, bellowsY, bellowsW, bellowsH } = state.layout;
    const pump = Math.sin(state.bellowsPhase) * (4 + state.rheostat * 10);

    ctx.save();
    // Wooden/iron support frame shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(bellowsX + 8, bellowsY + bellowsH + 2, bellowsW - 10, 10);

    // Lower stationary iron plate
    ctx.fillStyle = '#241c17';
    ctx.fillRect(bellowsX, bellowsY + bellowsH - 10, bellowsW, 12);
    ctx.strokeStyle = '#8c612d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bellowsX, bellowsY + bellowsH - 10, bellowsW, 12);

    // Pleated leather bellows accordion
    const topY = bellowsY + 14 + pump;
    const botY = bellowsY + bellowsH - 10;
    const pleats = 4;
    ctx.fillStyle = '#3b2418';
    ctx.strokeStyle = '#1b0f09';
    ctx.lineWidth = 1.5;

    for (let i = 0; i < pleats; i++) {
      const y1 = topY + ((botY - topY) * i) / pleats;
      const y2 = topY + ((botY - topY) * (i + 1)) / pleats;
      const inset = i % 2 === 0 ? 4 : 12;
      ctx.beginPath();
      ctx.moveTo(bellowsX + inset, y1);
      ctx.lineTo(bellowsX + bellowsW - 6, y1);
      ctx.lineTo(bellowsX + bellowsW - 6, y2);
      ctx.lineTo(bellowsX + inset + 6, y2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Upper hinged bronze-trimmed paddle
    ctx.fillStyle = '#382a20';
    ctx.fillRect(bellowsX - 4, topY - 12, bellowsW + 8, 12);
    ctx.strokeStyle = '#d7a65c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bellowsX - 4, topY - 12, bellowsW + 8, 12);

    drawRivet(bellowsX + 8, topY - 6, 2.4);
    drawRivet(bellowsX + bellowsW - 8, topY - 6, 2.4);

    // Small label
    ctx.fillStyle = 'rgba(215, 166, 92, 0.72)';
    ctx.font = '700 11px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BELLOWS', bellowsX + bellowsW * 0.5, bellowsY + bellowsH + 22);
    ctx.restore();
  }

  /**
   * Draw animated layered fire flames inside the furnace hearth
   */
  function drawFurnaceFlames(radius, normTemp) {
    const flameCount = 7;
    const baseHeight = radius * (0.48 + normTemp * 0.72);

    for (let i = 0; i < flameCount; i++) {
      const t = i / (flameCount - 1) - 0.5;
      const x = t * radius * 1.18;
      const sway = Math.sin(state.time * (5.2 + i * 0.6) + i * 1.7) * 9;
      const h = baseHeight * (0.72 + Math.sin(state.time * 7.5 + i * 2.1) * 0.22) * (1 - Math.abs(t) * 0.55);
      const w = radius * 0.26;

      // Outer orange flame
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 108, 22, 0.85)' : 'rgba(226, 62, 12, 0.8)';
      ctx.beginPath();
      ctx.moveTo(x - w, radius * 0.55);
      ctx.quadraticCurveTo(x - w * 0.4, radius * 0.45 - h * 0.6, x + sway, radius * 0.45 - h);
      ctx.quadraticCurveTo(x + w * 0.6, radius * 0.45 - h * 0.45, x + w, radius * 0.55);
      ctx.closePath();
      ctx.fill();

      // Inner bright core flame
      ctx.fillStyle = 'rgba(255, 226, 132, 0.78)';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.45, radius * 0.55);
      ctx.quadraticCurveTo(x, radius * 0.5 - h * 0.45, x + sway * 0.6, radius * 0.5 - h * 0.65);
      ctx.quadraticCurveTo(x + w * 0.3, radius * 0.5 - h * 0.3, x + w * 0.45, radius * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }

  /**
   * Draw the large glowing Cinder-Hearth furnace
   */
  function drawFurnace() {
    const { furnaceX, furnaceY, furnaceR } = state.layout;
    const normTemp = clamp((state.hearthTemp - 220) / 1230, 0, 1);
    const pulse = 0.94 + Math.sin(state.time * (2.8 + normTemp * 5)) * 0.06;

    ctx.save();
    ctx.translate(furnaceX, furnaceY);

    // Pedestal base shadow & masonry block
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, furnaceR + 28, furnaceR * 1.15, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer bronze housing ring
    const ringGrad = ctx.createLinearGradient(-furnaceR, -furnaceR, furnaceR, furnaceR);
    ringGrad.addColorStop(0, '#d7a65c');
    ringGrad.addColorStop(0.45, '#7c5325');
    ringGrad.addColorStop(1, '#382311');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(0, 0, furnaceR + 20, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark iron bezel
    ctx.fillStyle = '#181412';
    ctx.beginPath();
    ctx.arc(0, 0, furnaceR + 5, 0, Math.PI * 2);
    ctx.fill();

    // Clip interior for molten core + animated flames
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, furnaceR, 0, Math.PI * 2);
    ctx.clip();

    // Molten core glow
    const coreGrad = ctx.createRadialGradient(0, furnaceR * 0.2, furnaceR * 0.1, 0, 0, furnaceR * pulse * 1.05);
    coreGrad.addColorStop(0, '#fff2c2');
    coreGrad.addColorStop(0.36, normTemp > 0.35 ? '#ff9d2e' : '#c44d15');
    coreGrad.addColorStop(0.75, '#7a1c08');
    coreGrad.addColorStop(1, '#1d0d08');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(-furnaceR, -furnaceR, furnaceR * 2, furnaceR * 2);

    // Animated fire
    drawFurnaceFlames(furnaceR, normTemp);

    // Glowing coal bed along bottom
    ctx.fillStyle = '#26110a';
    ctx.beginPath();
    ctx.ellipse(0, furnaceR * 0.78, furnaceR * 0.95, furnaceR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = -4; i <= 4; i++) {
      const cx = i * furnaceR * 0.18;
      const cy = furnaceR * 0.7 + (i % 2 === 0 ? -4 : 6);
      ctx.fillStyle = normTemp > 0.3 ? '#ff7c1a' : '#8c2d0c';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iron furnace grate bars
    ctx.strokeStyle = 'rgba(22, 16, 13, 0.88)';
    ctx.lineWidth = Math.max(6, furnaceR * 0.062);
    for (const offset of [-0.52, 0, 0.52]) {
      const bx = offset * furnaceR;
      ctx.beginPath();
      ctx.moveTo(bx, -furnaceR);
      ctx.lineTo(bx, furnaceR);
      ctx.stroke();
    }
    ctx.restore();

    // Housing rivets
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      drawRivet(Math.cos(a) * (furnaceR + 12.5), Math.sin(a) * (furnaceR + 12.5), 3.6);
    }

    // Temperature gauge strip integrated below furnace (only in PLAYING/PAUSED)
    if (state.mode !== GameState.MENU) {
      const barW = furnaceR * 2.05;
      const barH = 14;
      const barX = -barW / 2;
      const barY = furnaceR + 34;

      ctx.fillStyle = '#120e0c';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.strokeStyle = '#9a6b32';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(barX, barY, barW, barH);

      const tLow = clamp((state.targetTemp - state.targetBandHalfWidth - 220) / 1230, 0, 1);
      const tHigh = clamp((state.targetTemp + state.targetBandHalfWidth - 220) / 1230, 0, 1);
      ctx.fillStyle = 'rgba(130, 224, 120, 0.34)';
      ctx.fillRect(barX + tLow * barW, barY + 1, (tHigh - tLow) * barW, barH - 2);

      const markerX = barX + normTemp * barW;
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(markerX - 2.5, barY - 4, 5, barH + 8);

      ctx.fillStyle = '#e8c48b';
      ctx.font = '700 13px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `HEARTH ${Math.round(state.hearthTemp)}°C  |  TARGET ${Math.round(state.targetTemp)}°C`,
        0,
        barY + 32
      );
    }

    ctx.restore();
  }

  /**
   * Draw both Level 1 animated conveyor belts
   */
  function drawConveyorBelt() {
    for (const belt of state.conveyorBelts) {
      belt.draw();
    }
  }

  /**
   * Draw the interactive two-node Rheostat control station
   */
  function drawRheostatStation() {
    const inBand = Math.abs(state.hearthTemp - state.targetTemp) <= state.targetBandHalfWidth;
    rheostatUnit.draw(ctx, state.layout.floorY, inBand);
  }

  /**
   * Draw the interactive brass Rheostat Dial
   */
  function drawRheostatDial() {
    const { dialX, dialY, dialR } = state.layout;
    const startAngle = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const knobAngle = startAngle + state.rheostat * sweep;

    ctx.save();
    ctx.translate(dialX, dialY);

    // Scale tick marks
    for (let i = 0; i <= 10; i++) {
      const a = startAngle + (i / 10) * sweep;
      const inner = dialR + 6;
      const outer = dialR + (i % 5 === 0 ? 18 : 13);
      ctx.strokeStyle = i / 10 <= state.rheostat ? '#ff9429' : '#6e5235';
      ctx.lineWidth = i % 5 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }

    // Active arc glow
    ctx.strokeStyle = '#ff9429';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, dialR + 2, startAngle, knobAngle);
    ctx.stroke();

    // Brass knob body
    const knobGrad = ctx.createLinearGradient(-dialR, -dialR, dialR, dialR);
    knobGrad.addColorStop(0, '#e8be74');
    knobGrad.addColorStop(0.5, '#8c5f2b');
    knobGrad.addColorStop(1, '#3b240f');
    ctx.fillStyle = knobGrad;
    ctx.beginPath();
    ctx.arc(0, 0, dialR * 0.86, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark cap
    ctx.fillStyle = '#201915';
    ctx.beginPath();
    ctx.arc(0, 0, dialR * 0.68, 0, Math.PI * 2);
    ctx.fill();

    // Indicator needle
    const needleLen = dialR * 0.8;
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(knobAngle) * (dialR * 0.25), Math.sin(knobAngle) * (dialR * 0.25));
    ctx.lineTo(Math.cos(knobAngle) * needleLen, Math.sin(knobAngle) * needleLen);
    ctx.stroke();

    // Center readout
    ctx.fillStyle = '#f4e6d2';
    ctx.font = '700 22px Cinzel, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(state.rheostat * 100)}%`, 0, 1);

    // Label below dial
    ctx.fillStyle = '#d7a65c';
    ctx.font = '700 12px Rajdhani, sans-serif';
    ctx.fillText('RHEOSTAT STATION (DRAG OR W/S)', 0, dialR + 36);

    ctx.restore();
  }

  /**
   * Draw floating smoke/steam puffs
   */
  function drawSmoke() {
    for (const puff of state.smoke) {
      const progress = puff.life / puff.maxLife;
      const alpha = Math.sin(progress * Math.PI) * 0.12;
      if (alpha <= 0.005) continue;

      ctx.fillStyle = `rgba(185, 168, 152, ${alpha})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draw slow floating ember particles
   */
  function drawEmbers() {
    for (const e of state.embers) {
      const progress = e.life / e.maxLife;
      const alpha = Math.sin(progress * Math.PI) * 0.85;
      if (alpha <= 0.02) continue;

      ctx.fillStyle = progress < 0.35
        ? `rgba(255, 224, 138, ${alpha})`
        : `rgba(255, 118, 28, ${alpha})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draw bright fast-moving sparks from the furnace
   */
  function drawSparks() {
    for (const s of state.sparks) {
      const alpha = clamp(1 - s.life / s.maxLife, 0, 1);
      ctx.strokeStyle = `rgba(255, 220, 130, ${alpha})`;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      ctx.stroke();
    }
  }

  /**
   * Draw industrial lighting cones, furnace ambient glow, and outer bronze vignette frame
   */
  function drawLightingOverlay() {
    const { width, height, layout, time, rheostat } = state;
    const pulse = 0.94 + Math.sin(time * 3.1) * 0.06;

    // Furnace ambient light spill across room
    const glowIntensity = 0.16 + rheostat * 0.24;
    const glowGrad = ctx.createRadialGradient(
      layout.furnaceX,
      layout.furnaceY,
      20,
      layout.furnaceX,
      layout.furnaceY,
      Math.max(width, height) * 0.56
    );
    glowGrad.addColorStop(0, `rgba(255, 136, 36, ${glowIntensity * pulse})`);
    glowGrad.addColorStop(0.45, `rgba(170, 50, 14, ${glowIntensity * 0.35 * pulse})`);
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, width, height);

    // Overhead hanging industrial lamp cone above rheostat station
    const lampX = layout.dialX;
    const lampCone = ctx.createLinearGradient(lampX, 40, lampX, layout.dialY + 120);
    lampCone.addColorStop(0, 'rgba(255, 212, 138, 0.16)');
    lampCone.addColorStop(1, 'rgba(255, 212, 138, 0)');
    ctx.fillStyle = lampCone;
    ctx.beginPath();
    ctx.moveTo(lampX - 18, 40);
    ctx.lineTo(lampX + 18, 40);
    ctx.lineTo(lampX + 190, layout.dialY + 120);
    ctx.lineTo(lampX - 190, layout.dialY + 120);
    ctx.closePath();
    ctx.fill();

    // Subtle dark vignette around edges
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.32,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(4, 3, 2, 0.58)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Outer bronze border frame
    const pad = 10;
    ctx.strokeStyle = 'rgba(154, 107, 50, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

    drawRivet(pad + 10, pad + 10, 3.8);
    drawRivet(width - pad - 10, pad + 10, 3.8);
    drawRivet(pad + 10, height - pad - 10, 3.8);
    drawRivet(width - pad - 10, height - pad - 10, 3.8);
  }

  /**
   * Rotating Metallic Mirror Panel Mechanism
   * Multiple mirror panels rotate exactly 45 degrees each time the switch is toggled,
   * with smooth animation, metallic reflections, glowing highlights, and updated
   * rotated collision boundaries.
   */
  const mirrorSystem = {
    switchOn: false,
    stepDeg: 45,
    targetAngleDeg: 0,
    currentAngleDeg: 0,
    flash: 0,
    toggleCooldown: 0,
    energyPhase: 0,
    switchRect: { x: 0, y: 0, w: 158, h: 38 },
    panels: [
      { id: 'M1', x: 0, y: 0, length: 76, thickness: 12, angleOffsetDeg: 0 },
      { id: 'M2', x: 0, y: 0, length: 76, thickness: 12, angleOffsetDeg: 0 },
      { id: 'M3', x: 0, y: 0, length: 76, thickness: 12, angleOffsetDeg: 0 },
    ],

    /**
     * Spawn electrical sparks at the switch and along network terminals
     */
    spawnSwitchSparks() {
      const cx = this.switchRect.x + this.switchRect.w * 0.5;
      const cy = this.switchRect.y + this.switchRect.h * 0.5;
      for (let i = 0; i < 12; i++) {
        state.sparks.push({
          x: cx + (Math.random() - 0.5) * 32,
          y: cy + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 190,
          vy: -(40 + Math.random() * 120),
          life: 0,
          maxLife: 0.35 + Math.random() * 0.3,
          size: 1.8 + Math.random() * 1.4,
        });
      }
    },

    /**
     * Toggle switch (debounced) and rotate all mirror panels by exactly +45 degrees
     */
    toggle() {
      if (this.toggleCooldown > 0) return false;
      this.toggleCooldown = 0.22; // prevent accidental duplicate toggles
      this.switchOn = !this.switchOn;
      this.targetAngleDeg = (this.targetAngleDeg + this.stepDeg) % 360;
      this.flash = 1;
      rheostatUnit.changeFlash = 0.85;
      playSwitchClick();
      this.spawnSwitchSparks();
      return true;
    },

    reset() {
      this.switchOn = false;
      this.targetAngleDeg = 0;
      this.currentAngleDeg = 0;
      this.flash = 0;
    },

    layout(width, height, layout) {
      const topY = Math.max(115, layout.furnaceY - layout.furnaceR * 0.92);
      const startX = Math.min(width - 170, layout.furnaceX + layout.furnaceR + 82);
      const gap = Math.min(115, Math.max(78, (width - startX - 60) / 3));

      this.panels.forEach((p, idx) => {
        p.x = Math.min(width - 56, startX + idx * gap);
        p.y = topY + (idx % 2 === 1 ? 38 : 0);
        p.length = clamp(width * 0.06, 56, 78);
      });

      this.switchRect = {
        x: Math.max(20, Math.min(width - 156, layout.dialX - 64)),
        y: Math.max(82, layout.dialY - 160),
        w: 128,
        h: 36,
      };
    },

    hitTestSwitch(px, py) {
      const r = this.switchRect;
      return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    },

    /**
     * Return rotated corner points & AABB collision bounds for a mirror panel
     */
    getPanelCollisionBounds(panel) {
      const rad = ((this.currentAngleDeg + panel.angleOffsetDeg) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const hw = panel.length * 0.5;
      const hh = panel.thickness * 0.5;

      const corners = [
        { x: panel.x + (-hw * cos - -hh * sin), y: panel.y + (-hw * sin + -hh * cos) },
        { x: panel.x + (hw * cos - -hh * sin), y: panel.y + (hw * sin + -hh * cos) },
        { x: panel.x + (hw * cos - hh * sin), y: panel.y + (hw * sin + hh * cos) },
        { x: panel.x + (-hw * cos - hh * sin), y: panel.y + (-hw * sin + hh * cos) },
      ];

      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      for (const c of corners) {
        if (c.x < left) left = c.x;
        if (c.x > right) right = c.x;
        if (c.y < top) top = c.y;
        if (c.y > bottom) bottom = c.y;
      }

      return { left, right, top, bottom, corners, angleDeg: Math.round(this.currentAngleDeg) };
    },

    update(dt) {
      this.toggleCooldown = Math.max(0, this.toggleCooldown - dt);
      this.energyPhase = (this.energyPhase + dt * (this.switchOn ? 2.4 : 0.45)) % 1;
      // Shortest-path smooth angular interpolation (handles 315 -> 0 wrap cleanly)
      let diff = ((this.targetAngleDeg - this.currentAngleDeg + 540) % 360) - 180;
      const step = Math.min(1, dt * 10);
      this.currentAngleDeg = (this.currentAngleDeg + diff * step + 360) % 360;
      if (Math.abs(diff) < 0.08) {
        this.currentAngleDeg = this.targetAngleDeg;
      }
      this.flash = Math.max(0, this.flash - dt * 2.5);
    },

    drawNetworkWire(x1, y1, x2, y2) {
      ctx.strokeStyle = this.switchOn ? '#a9682e' : '#3a2b20';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (this.switchOn || this.flash > 0.05) {
        const px = x1 + (x2 - x1) * this.energyPhase;
        const py = y1 + (y2 - y1) * this.energyPhase;
        ctx.fillStyle = `rgba(255, 228, 130, ${this.switchOn ? 0.9 : this.flash})`;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    draw() {
      const displayAngle = Math.round(this.targetAngleDeg) % 360;
      const r = this.switchRect;
      const swCX = r.x + r.w * 0.5;
      const swCY = r.y + r.h * 0.5;

      // Electrical network conduits linking switch -> mirror panels & rheostat console
      for (const panel of this.panels) {
        this.drawNetworkWire(swCX, swCY, panel.x, panel.y);
      }
      this.drawNetworkWire(swCX, r.y + r.h, rheostatUnit.x + rheostatUnit.width * 0.5, rheostatUnit.y + 8);

      // Draw each metallic mirror panel
      for (const panel of this.panels) {
        const rad = ((this.currentAngleDeg + panel.angleOffsetDeg) * Math.PI) / 180;
        const hw = panel.length * 0.5;
        const hh = panel.thickness * 0.5;

        ctx.save();
        ctx.translate(panel.x, panel.y);
        ctx.rotate(rad);

        // Glowing reflection aura
        const glowAlpha = 0.2 + this.flash * 0.35;
        ctx.fillStyle = `rgba(255, 224, 140, ${glowAlpha})`;
        ctx.fillRect(-hw - 4, -hh - 5, panel.length + 8, panel.thickness + 10);

        // Metallic frame backing
        const frameGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
        frameGrad.addColorStop(0, '#4f3a24');
        frameGrad.addColorStop(0.5, '#9a6b32');
        frameGrad.addColorStop(1, '#3b240f');
        ctx.fillStyle = frameGrad;
        ctx.fillRect(-hw, -hh, panel.length, panel.thickness);

        // Reflective polished mirror surface strip
        const mirrorGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
        mirrorGrad.addColorStop(0, '#b8d8e8');
        mirrorGrad.addColorStop(0.35, '#ffffff');
        mirrorGrad.addColorStop(0.65, '#8bb6cc');
        mirrorGrad.addColorStop(1, '#f4e6d2');
        ctx.fillStyle = mirrorGrad;
        ctx.fillRect(-hw + 3, -hh + 2, panel.length - 6, hh);

        // Center pivot rivet
        ctx.strokeStyle = '#2b1a0c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-hw, -hh, panel.length, panel.thickness);
        drawRivet(0, 0, 3.2);
        ctx.restore();

        // Update & draw subtle collision boundary outline when flashing/rotating
        if (this.flash > 0.05) {
          const bounds = this.getPanelCollisionBounds(panel);
          ctx.strokeStyle = `rgba(111, 227, 118, ${this.flash * 0.45})`;
          ctx.lineWidth = 1;
          ctx.strokeRect(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
        }

        // Angle readout under each panel
        ctx.fillStyle = '#d7a65c';
        ctx.font = '700 10px Rajdhani, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${panel.id}: ${Math.round(this.currentAngleDeg) % 360}°`, panel.x, panel.y + hw + 10);
      }

      // Draw interactive Mirror Switch with ON/OFF status
      ctx.save();
      ctx.fillStyle = this.switchOn ? '#3f2c16' : '#231b16';
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 6);
      ctx.fill();
      ctx.strokeStyle = this.flash > 0.1 ? '#ffd98a' : (this.switchOn ? '#6fe376' : '#9a6b32');
      ctx.lineWidth = 2;
      ctx.stroke();

      // Indicator LED
      ctx.fillStyle = this.switchOn ? '#6fe376' : '#ff9429';
      ctx.beginPath();
      ctx.arc(r.x + 16, r.y + r.h * 0.5, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f4e6d2';
      ctx.font = '700 11px Rajdhani, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`SW: ${this.switchOn ? 'ON' : 'OFF'} · ${displayAngle}° [M]`, r.x + 28, r.y + r.h * 0.5 + 4);
      ctx.restore();
    },
  };

  /**
   * Modular Multi-Node Rheostat System (Level 2)
   * Supports 4+ independent resistance nodes connected via a copper electrical network,
   * each mapped to its own designated conveyor belt speed calculation.
   */
  class MultiNodeRheostat {
    constructor(options = {}) {
      this.minOhms = Number.isFinite(options.minOhms) ? options.minOhms : 10;
      this.maxOhms = Number.isFinite(options.maxOhms) ? options.maxOhms : 100;
      const defs = options.nodes || [
        { key: 'A', label: 'NODE A', belt: 'BELT A', initial: 0.32, gain: 1.0 },
        { key: 'B', label: 'NODE B', belt: 'BELT B', initial: 0.56, gain: 1.15 },
        { key: 'C', label: 'NODE C', belt: 'BELT C', initial: 0.44, gain: 0.95 },
        { key: 'D', label: 'NODE D', belt: 'BELT D', initial: 0.72, gain: 1.25 },
      ];

      this.nodeKeys = defs.map((d) => d.key);
      this.nodes = {};
      for (const d of defs) {
        const r = clamp(Number.isFinite(d.initial) ? d.initial : 0.5, 0, 1);
        this.nodes[d.key] = {
          key: d.key,
          label: d.label,
          belt: d.belt,
          gain: d.gain ?? 1.0,
          defaultRatio: r,
          target: r,
          current: r,
          ohms: this.computeOhms(r),
          flash: 0,
        };
      }

      this.activeKey = this.nodeKeys[0];
      this.draggingKey = null;
      this.energyPhase = 0;
      this.x = 0;
      this.y = 0;
      this.width = 310;
      this.height = 250;
      this.sliderX = 0;
      this.sliderW = 240;
      this.sliderH = 16;
      this.rowGap = 46;
      this.firstRowY = 0;
    }

    computeOhms(ratio) {
      return this.minOhms + clamp(Number.isFinite(ratio) ? ratio : 0.5, 0, 1) * (this.maxOhms - this.minOhms);
    }

    getSpeedForNode(key, cfg = CONVEYOR_SPEED_CONFIG) {
      const node = this.nodes[key];
      if (!node) return cfg.minSpeed;
      const raw = (cfg.driveVoltage / (node.ohms + cfg.resistanceOffset)) * node.gain;
      return clamp(raw, cfg.minSpeed, cfg.maxSpeed);
    }

    selectNode(key) {
      if (this.nodes[key]) this.activeKey = key;
    }

    cycleNode(dir = 1) {
      const idx = this.nodeKeys.indexOf(this.activeKey);
      const next = (idx + dir + this.nodeKeys.length) % this.nodeKeys.length;
      this.activeKey = this.nodeKeys[next];
    }

    setNodeRatio(key, ratio) {
      const node = this.nodes[key];
      if (!node || !Number.isFinite(Number(ratio))) return;
      const clamped = clamp(Number(ratio), 0, 1);
      if (Math.abs(clamped - node.target) > 0.0005) {
        node.target = clamped;
        node.flash = 1;
      }
    }

    adjustActive(delta) {
      const node = this.nodes[this.activeKey];
      if (!node) return;
      this.setNodeRatio(this.activeKey, node.target + delta);
    }

    resetAll() {
      for (const k of this.nodeKeys) {
        const n = this.nodes[k];
        this.setNodeRatio(k, n.defaultRatio);
      }
    }

    setBounds(centerX, centerY, width = 310, height = 246) {
      this.width = Math.max(250, width);
      this.height = Math.max(220, height);
      this.x = centerX - this.width * 0.5;
      this.y = centerY - this.height * 0.5;
      this.sliderW = this.width - 52;
      this.sliderX = centerX - this.sliderW * 0.5;
      this.firstRowY = this.y + 58;
      this.rowGap = 44;
    }

    hitTestNode(px, py) {
      if (px < this.sliderX - 16 || px > this.sliderX + this.sliderW + 16) return null;
      for (let i = 0; i < this.nodeKeys.length; i++) {
        const sy = this.firstRowY + i * this.rowGap;
        if (py >= sy - 14 && py <= sy + this.sliderH + 10) {
          return this.nodeKeys[i];
        }
      }
      return null;
    }

    setFromPointer(px, key = this.draggingKey || this.activeKey) {
      this.setNodeRatio(key, (px - this.sliderX) / this.sliderW);
    }

    update(dt, pausedScale = 1) {
      const smooth = Math.min(1, dt * 12);
      let avgPower = 0;
      for (const k of this.nodeKeys) {
        const n = this.nodes[k];
        n.current += (n.target - n.current) * smooth;
        n.ohms = this.computeOhms(n.current);
        n.flash = Math.max(0, n.flash - dt * 2.6);
        avgPower += 1 - n.current;
      }
      avgPower /= this.nodeKeys.length;
      this.energyPhase = (this.energyPhase + dt * (0.8 + avgPower * 2.2) * pausedScale) % 1;
    }

    draw(ctxRef) {
      const { x, y, width, height, sliderX, sliderW, sliderH, firstRowY, rowGap } = this;
      const centerX = x + width * 0.5;

      ctxRef.save();
      ctxRef.fillStyle = 'rgba(20, 16, 14, 0.94)';
      ctxRef.beginPath();
      ctxRef.roundRect(x, y, width, height, 8);
      ctxRef.fill();
      ctxRef.strokeStyle = '#9a6b32';
      ctxRef.lineWidth = 2;
      ctxRef.stroke();

      ctxRef.fillStyle = '#d7a65c';
      ctxRef.font = '700 12px Rajdhani, sans-serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText('MULTI-NODE RHEOSTAT (LEVEL 2 · 4 NODES)', centerX, y + 22);

      // Left & right copper network bus bars with active energy pulses
      const busTop = firstRowY + sliderH * 0.5;
      const busBot = firstRowY + (this.nodeKeys.length - 1) * rowGap + sliderH * 0.5;
      for (const bx of [sliderX - 10, sliderX + sliderW + 10]) {
        ctxRef.strokeStyle = '#c47435';
        ctxRef.lineWidth = 3;
        ctxRef.beginPath();
        ctxRef.moveTo(bx, busTop);
        ctxRef.lineTo(bx, busBot);
        ctxRef.stroke();

        const py = busTop + (busBot - busTop) * this.energyPhase;
        ctxRef.fillStyle = '#ffe482';
        ctxRef.beginPath();
        ctxRef.arc(bx, py, 3, 0, Math.PI * 2);
        ctxRef.fill();
      }

      this.nodeKeys.forEach((key, idx) => {
        const n = this.nodes[key];
        const sy = firstRowY + idx * rowGap;
        const selected = this.activeKey === key;
        const knobX = sliderX + n.current * sliderW;
        const speed = Math.round(this.getSpeedForNode(key));

        ctxRef.fillStyle = selected ? '#fff2c2' : '#d7a65c';
        ctxRef.font = '700 11px Rajdhani, sans-serif';
        ctxRef.textAlign = 'left';
        ctxRef.fillText(`${selected ? '▸ ' : ''}${n.label} → ${n.belt}`, sliderX, sy - 6);

        ctxRef.textAlign = 'right';
        ctxRef.fillText(`${Math.round(n.ohms)} Ω · ${speed} px/s`, sliderX + sliderW, sy - 6);

        ctxRef.fillStyle = '#2d231c';
        ctxRef.fillRect(sliderX, sy, sliderW, sliderH);
        ctxRef.fillStyle = selected ? '#ff9429' : '#b86b24';
        ctxRef.fillRect(sliderX, sy, knobX - sliderX, sliderH);
        ctxRef.strokeStyle = selected ? '#ffd98a' : '#6e5235';
        ctxRef.lineWidth = selected ? 1.8 : 1;
        ctxRef.strokeRect(sliderX, sy, sliderW, sliderH);

        ctxRef.fillStyle = '#f3d28f';
        ctxRef.fillRect(knobX - 5, sy - 3, 10, sliderH + 6);
      });

      ctxRef.restore();
    }
  }

  // Reusable 4-node Level 2 rheostat instance (ready for Level 2 activation)
  const level2Rheostat = new MultiNodeRheostat();

  /**
   * Dying Charcoal Draft Hazard System (Level 2)
   * Manages shifting hot air draft zones with fair IDLE -> WARNING -> ACTIVE phases,
   * animated charcoal smoke, heat distortion waves, glowing ash particles, and exposure damage.
   */
  const charcoalDraftSystem = {
    enabled: false, // Disabled in Level 1; enabled in Level 2
    phase: 'IDLE', // 'IDLE' | 'WARNING' | 'ACTIVE'
    phaseTimer: 0,
    durations: {
      IDLE: 5.5,
      WARNING: 2.6,
      ACTIVE: 4.2,
    },
    machineryIntegrity: 100, // 0..100
    damagePerSec: 12,
    activeZones: [],
    ashParticles: [],
    wavePhase: 0,

    reset() {
      this.phase = 'IDLE';
      this.phaseTimer = 0;
      this.machineryIntegrity = 100;
      this.activeZones = [];
      this.ashParticles = [];
      this.pickNewZones();
    },

    pickNewZones() {
      const w = state.width || 1000;
      const h = state.height || 640;
      const zoneW = clamp(w * 0.14, 110, 175);
      const zoneH = clamp(h * 0.34, 180, 260);
      const minX = 60;
      const maxX = Math.max(minX + 40, w - zoneW - 60);

      const x1 = minX + Math.random() * (maxX - minX) * 0.45;
      const x2 = Math.min(maxX, x1 + zoneW + 70 + Math.random() * (maxX - x1) * 0.4);
      const topY = Math.max(80, state.layout.floorY - zoneH + 20);

      this.activeZones = [
        { id: 'draft-1', x: x1, y: topY, w: zoneW, h: zoneH },
        { id: 'draft-2', x: x2, y: topY, w: zoneW, h: zoneH },
      ];
    },

    isBeltExposed(belt) {
      if (this.phase !== 'ACTIVE') return false;
      for (const z of this.activeZones) {
        const horizOverlap = belt.x < z.x + z.w && belt.x + belt.width > z.x;
        const vertOverlap = belt.y < z.y + z.h && belt.y + belt.height > z.y;
        if (horizOverlap && vertOverlap) return true;
      }
      return false;
    },

    getHudWarning() {
      if (!this.enabled || this.phase === 'IDLE') return '';
      if (this.phase === 'WARNING') {
        const left = Math.max(0, this.durations.WARNING - this.phaseTimer).toFixed(1);
        return `DRAFT IN ${left}s`;
      }
      return `ACTIVE DRAFT · ${Math.round(this.machineryIntegrity)}%`;
    },

    update(dt, belts = []) {
      if (!this.enabled || state.mode !== GameState.PLAYING) return;

      this.wavePhase += dt * 4.5;
      this.phaseTimer += dt;

      if (this.phase === 'IDLE' && this.phaseTimer >= this.durations.IDLE) {
        this.phase = 'WARNING';
        this.phaseTimer = 0;
        this.pickNewZones();
        playWarningTone();
      } else if (this.phase === 'WARNING' && this.phaseTimer >= this.durations.WARNING) {
        this.phase = 'ACTIVE';
        this.phaseTimer = 0;
      } else if (this.phase === 'ACTIVE' && this.phaseTimer >= this.durations.ACTIVE) {
        this.phase = 'IDLE';
        this.phaseTimer = 0;
      }

      // Emit glowing ash particles in active/warning draft zones
      if (this.phase !== 'IDLE' && this.ashParticles.length < 36) {
        const z = this.activeZones[Math.floor(Math.random() * this.activeZones.length)];
        if (z) {
          this.ashParticles.push({
            x: z.x + Math.random() * z.w,
            y: z.y + z.h,
            vx: (Math.random() - 0.5) * 32,
            vy: -(65 + Math.random() * 85),
            life: 0,
            maxLife: 1.1 + Math.random() * 0.9,
            r: 1.6 + Math.random() * 2.2,
          });
        }
      }

      for (let i = this.ashParticles.length - 1; i >= 0; i--) {
        const p = this.ashParticles[i];
        p.life += dt;
        p.x += (p.vx + Math.sin(this.wavePhase + i) * 14) * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) this.ashParticles.splice(i, 1);
      }

      // Damage machinery integrity if exposed during ACTIVE phase
      if (this.phase === 'ACTIVE') {
        let exposed = false;
        for (const belt of belts) {
          if (this.isBeltExposed(belt)) {
            exposed = true;
            break;
          }
        }
        if (exposed) {
          this.machineryIntegrity = Math.max(0, this.machineryIntegrity - this.damagePerSec * dt);
        }
      }
    },

    draw(ctxRef) {
      if (!this.enabled || this.phase === 'IDLE') return;

      const isWarning = this.phase === 'WARNING';
      const pulse = 0.55 + Math.sin(this.wavePhase * 2) * 0.35;

      for (const z of this.activeZones) {
        ctxRef.save();

        // Background smoke / heat draft column
        const grad = ctxRef.createLinearGradient(z.x, z.y + z.h, z.x, z.y);
        if (isWarning) {
          grad.addColorStop(0, `rgba(255, 174, 66, ${0.12 * pulse})`);
          grad.addColorStop(1, 'rgba(255, 174, 66, 0.02)');
        } else {
          grad.addColorStop(0, 'rgba(220, 62, 20, 0.32)');
          grad.addColorStop(0.55, 'rgba(72, 46, 38, 0.24)');
          grad.addColorStop(1, 'rgba(28, 22, 20, 0.06)');
        }
        ctxRef.fillStyle = grad;
        ctxRef.fillRect(z.x, z.y, z.w, z.h);

        // Animated heat distortion waves
        ctxRef.strokeStyle = isWarning
          ? `rgba(255, 200, 96, ${0.4 * pulse})`
          : 'rgba(255, 128, 48, 0.42)';
        ctxRef.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const baseX = z.x + (z.w / 4) * (i + 1);
          ctxRef.beginPath();
          for (let dy = 0; dy <= z.h; dy += 16) {
            const wx = baseX + Math.sin(this.wavePhase + dy * 0.05 + i) * 7;
            if (dy === 0) ctxRef.moveTo(wx, z.y + dy);
            else ctxRef.lineTo(wx, z.y + dy);
          }
          ctxRef.stroke();
        }

        // Border & warning label
        ctxRef.strokeStyle = isWarning ? '#ffae42' : '#ff5d38';
        ctxRef.setLineDash(isWarning ? [6, 5] : []);
        ctxRef.lineWidth = 2;
        ctxRef.strokeRect(z.x, z.y, z.w, z.h);
        ctxRef.setLineDash([]);

        ctxRef.fillStyle = isWarning ? '#ffd98a' : '#ff9a7a';
        ctxRef.font = '700 11px Rajdhani, sans-serif';
        ctxRef.textAlign = 'center';
        ctxRef.fillText(
          isWarning ? '⚠ DRAFT INCOMING' : '🔥 HOT DRAFT ACTIVE',
          z.x + z.w * 0.5,
          z.y + 18
        );

        ctxRef.restore();
      }

      // Draw glowing ash particles
      for (const p of this.ashParticles) {
        const a = clamp(1 - p.life / p.maxLife, 0, 1);
        ctxRef.fillStyle = `rgba(255, 160, 56, ${a * 0.8})`;
        ctxRef.beginPath();
        ctxRef.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctxRef.fill();
      }
    },
  };

  /**
   * Render full blacksmith bellows room environment
   */
  function render() {
    ctx.save();
    if (screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * screenShake;
      const sy = (Math.random() - 0.5) * screenShake;
      ctx.translate(sx, sy);
    }
    drawRoomArchitecture();
    drawPipingAndVents();
    drawSmoke();
    drawBellows();
    drawFurnace();
    drawConveyorBelt();
    mirrorSystem.layout(state.width, state.height, state.layout);
    mirrorSystem.draw();

    if (state.mode === GameState.PLAYING || state.mode === GameState.PAUSED) {
      if (state.level === 2) {
        level2Rheostat.setBounds(state.layout.dialX, state.layout.dialY, 310, 246);
        level2Rheostat.draw(ctx);
      } else {
        drawRheostatStation();
      }
    }

    charcoalDraftSystem.draw(ctx);
    drawEmbers();
    drawSparks();
    drawLightingOverlay();
    if (state.collisionFlash > 0.05) {
      ctx.fillStyle = `rgba(255, 70, 32, ${state.collisionFlash * 0.16})`;
      ctx.fillRect(0, 0, state.width, state.height);
    }
    ctx.restore();
  }

  /**
   * Main requestAnimationFrame loop
   */
  function gameLoop(timestamp) {
    if (state.lastFrameTime === 0) {
      state.lastFrameTime = timestamp;
    }

    const dt = Math.min((timestamp - state.lastFrameTime) / 1000, 0.05);
    state.lastFrameTime = timestamp;

    update(dt);
    screenShake = Math.max(0, screenShake - dt * 28);
    mirrorSystem.update(dt);
    if (state.level === 2) {
      level2Rheostat.update(dt, state.mode === GameState.PAUSED ? 0.1 : 1);
      charcoalDraftSystem.update(dt, state.conveyorBelts);
      if (state.mode === GameState.PLAYING && charcoalDraftSystem.machineryIntegrity <= 0) {
        if (gameOverStatsEl) {
          gameOverStatsEl.textContent = `Critical machinery failure! Drafts melted the forge.  |  Transfers: ${state.transfers}/${state.levelGoalTransfers}`;
        }
        setGameState(GameState.GAMEOVER);
      }
    }
    render();

    state.rafId = window.requestAnimationFrame(gameLoop);
  }

  /**
   * Wire up mouse, touch, keyboard, and UI button listeners
   */
  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    canvas.addEventListener('pointerdown', (e) => {
      state.pointer.down = true;
      state.pointer.x = e.clientX;
      state.pointer.y = e.clientY;

      if (state.mode !== GameState.PLAYING) return;

      if (state.level === 2) {
        const hitL2 = level2Rheostat.hitTestNode(e.clientX, e.clientY);
        if (hitL2) {
          level2Rheostat.activeKey = hitL2;
          level2Rheostat.draggingKey = hitL2;
          level2Rheostat.setFromPointer(e.clientX, hitL2);
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }

      if (rheostatUnit.hitTestReset(e.clientX, e.clientY)) {
        rheostatUnit.reset();
        return;
      }

      if (mirrorSystem.hitTestSwitch(e.clientX, e.clientY)) {
        mirrorSystem.toggle();
        return;
      }

      const hitNode = rheostatUnit.hitTestNodeSlider(e.clientX, e.clientY);
      if (hitNode) {
        rheostatUnit.activeNode = hitNode;
        rheostatUnit.draggingNode = hitNode;
        rheostatUnit.dragging = true;
        rheostatUnit.setValueFromPointer(e.clientX, hitNode);
        canvas.setPointerCapture(e.pointerId);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      state.pointer.x = e.clientX;
      state.pointer.y = e.clientY;

      if (state.mode === GameState.PLAYING) {
        if (state.level === 2 && level2Rheostat.draggingKey) {
          level2Rheostat.setFromPointer(e.clientX, level2Rheostat.draggingKey);
          canvas.style.cursor = 'grabbing';
        } else if (rheostatUnit.dragging && rheostatUnit.draggingNode) {
          rheostatUnit.setValueFromPointer(e.clientX, rheostatUnit.draggingNode);
          canvas.style.cursor = 'grabbing';
        } else if (rheostatUnit.hitTestReset(e.clientX, e.clientY) || mirrorSystem.hitTestSwitch(e.clientX, e.clientY)) {
          canvas.style.cursor = 'pointer';
        } else {
          canvas.style.cursor = rheostatUnit.hitTestNodeSlider(e.clientX, e.clientY) ? 'grab' : 'default';
        }
      } else {
        canvas.style.cursor = 'default';
      }
    });

    const releasePointer = (e) => {
      state.pointer.down = false;
      if (level2Rheostat.draggingKey) {
        level2Rheostat.draggingKey = null;
        if (e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      }
      if (rheostatUnit.dragging) {
        rheostatUnit.dragging = false;
        rheostatUnit.draggingNode = null;
        if (e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      }
    };

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    window.addEventListener('keydown', (e) => {
      state.keys.add(e.code);

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }

      if (e.code === 'Tab' && state.mode === GameState.PLAYING) {
        if (state.level === 2) {
          level2Rheostat.cycleNode(1);
        } else {
          rheostatUnit.toggleActiveNode();
        }
        return;
      }

      if (e.code === 'KeyR' && state.mode === GameState.PLAYING) {
        if (state.level === 2) {
          level2Rheostat.resetAll();
        } else {
          rheostatUnit.reset();
        }
        return;
      }

      if (e.code === 'KeyM' && !e.repeat && state.mode === GameState.PLAYING) {
        mirrorSystem.toggle();
        return;
      }

      if (e.code === 'Escape') {
        if (state.howToOpen) {
          setHowToOpen(false);
        } else if (state.mode === GameState.PLAYING) {
          setGameState(GameState.PAUSED);
        } else if (state.mode === GameState.PAUSED) {
          setGameState(GameState.PLAYING);
        }
        return;
      }

      if (e.code === 'KeyP' && !state.howToOpen) {
        if (state.mode === GameState.PLAYING) {
          setGameState(GameState.PAUSED);
        } else if (state.mode === GameState.PAUSED) {
          setGameState(GameState.PLAYING);
        }
        return;
      }

      if (e.code === 'Enter' && state.mode === GameState.MENU && !state.howToOpen) {
        resetForge();
        setGameState(GameState.PLAYING);
      }
    });

    window.addEventListener('keyup', (e) => {
      state.keys.delete(e.code);
    });

    btnPlay.addEventListener('click', () => {
      startLevel(1);
    });

    if (btnPlayLevel2) {
      btnPlayLevel2.addEventListener('click', () => {
        startLevel(2);
      });
    }

    btnHowToPlay.addEventListener('click', () => {
      setHowToOpen(true);
    });

    btnCloseHowTo.addEventListener('click', () => {
      setHowToOpen(false);
    });

    btnPause.addEventListener('click', () => {
      if (state.mode === GameState.PLAYING) {
        setGameState(GameState.PAUSED);
      }
    });

    btnResume.addEventListener('click', () => {
      setGameState(GameState.PLAYING);
    });

    btnRestart.addEventListener('click', () => {
      resetForge();
      setGameState(GameState.PLAYING);
    });

    btnMainMenu.addEventListener('click', () => {
      setGameState(GameState.MENU);
    });

    if (btnRetry) {
      btnRetry.addEventListener('click', () => {
        resetForge();
        setGameState(GameState.PLAYING);
      });
    }

    if (btnFailMenu) {
      btnFailMenu.addEventListener('click', () => {
        setGameState(GameState.MENU);
      });
    }

    if (btnPlayAgain) {
      btnPlayAgain.addEventListener('click', () => {
        resetForge();
        setGameState(GameState.PLAYING);
      });
    }

    if (btnWinMenu) {
      btnWinMenu.addEventListener('click', () => {
        setGameState(GameState.MENU);
      });
    }

    if (btnNextLevel) {
      btnNextLevel.addEventListener('click', () => {
        startLevel(2);
      });
    }

    if (btnSound) {
      btnSound.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        btnSound.textContent = soundEnabled ? 'Sound: ON' : 'Sound: OFF';
      });
    }

    if (btnTutorial) {
      btnTutorial.addEventListener('click', () => openTutorial(0));
    }
    if (btnTutPrev) {
      btnTutPrev.addEventListener('click', () => {
        tutorialIndex = Math.max(0, tutorialIndex - 1);
        renderTutorialStep();
      });
    }
    if (btnTutNext) {
      btnTutNext.addEventListener('click', () => {
        if (tutorialIndex < TUTORIAL_STEPS.length - 1) {
          tutorialIndex += 1;
          renderTutorialStep();
        } else {
          closeTutorial();
          if (state.mode === GameState.PAUSED) setGameState(GameState.PLAYING);
        }
      });
    }
    if (btnTutClose) {
      btnTutClose.addEventListener('click', () => {
        closeTutorial();
      });
    }
  }

  /**
   * Five-Level Game Architecture & Configurations
   * Shared reusable mechanics configured independently per level.
   */
  const LEVEL_CONFIGS = Object.freeze({
    1: {
      level: 1,
      name: 'THE FIRST FORGE',
      rheostatMode: 'dual',
      goalTransfers: 10,
      duration: 60,
      maxCollisions: 3,
      draftsEnabled: false,
      draftDamagePerSec: 0,
      speedGainScale: 1.0,
    },
    2: {
      level: 2,
      name: 'MIRROR CHAMBER',
      rheostatMode: 'multi',
      conveyorCount: 3,
      goalTransfers: 15,
      duration: 90,
      maxCollisions: 4,
      draftsEnabled: true,
      draftDamagePerSec: 12,
      speedGainScale: 1.08,
    },
    3: {
      level: 3,
      name: 'Mirror Relay Foundry',
      rheostatMode: 'multi',
      goalTransfers: 22,
      duration: 95,
      maxCollisions: 4,
      draftsEnabled: true,
      draftDamagePerSec: 15,
      speedGainScale: 1.16,
    },
    4: {
      level: 4,
      name: 'Overload Furnace Deck',
      rheostatMode: 'multi',
      goalTransfers: 26,
      duration: 100,
      maxCollisions: 3,
      draftsEnabled: true,
      draftDamagePerSec: 18,
      speedGainScale: 1.24,
    },
    5: {
      level: 5,
      name: 'Grand Cinder-Hearth',
      rheostatMode: 'multi',
      goalTransfers: 32,
      duration: 110,
      maxCollisions: 3,
      draftsEnabled: true,
      draftDamagePerSec: 22,
      speedGainScale: 1.32,
    },
  });

  function initLevel1() {
    applyLevelConfig(LEVEL_CONFIGS[1]);
  }
  function initLevel2() {
    applyLevelConfig(LEVEL_CONFIGS[2]);
  }
  function initLevel3() {
    applyLevelConfig(LEVEL_CONFIGS[3]);
  }
  function initLevel4() {
    applyLevelConfig(LEVEL_CONFIGS[4]);
  }
  function initLevel5() {
    applyLevelConfig(LEVEL_CONFIGS[5]);
  }

  function applyLevelConfig(cfg) {
    state.level = cfg.level;
    state.levelGoalTransfers = cfg.goalTransfers;
    state.levelDuration = cfg.duration;
    state.levelTime = cfg.duration;
    state.maxCollisions = cfg.maxCollisions;

    charcoalDraftSystem.enabled = cfg.draftsEnabled;
    charcoalDraftSystem.damagePerSec = cfg.draftDamagePerSec;
    charcoalDraftSystem.reset();

    level2Rheostat.resetAll();
    mirrorSystem.reset();
    resetForge();
    setGameState(GameState.PLAYING);
  }

  /**
   * Level transition system supporting Levels 1 through 5
   */
  function startLevel(lvl = 1) {
    const levelNum = clamp(Math.floor(Number(lvl) || 1), 1, 5);
    const initializers = {
      1: initLevel1,
      2: initLevel2,
      3: initLevel3,
      4: initLevel4,
      5: initLevel5,
    };
    initializers[levelNum]();
  }

  /**
   * Boot application
   */
  function init() {
    resizeCanvas();
    initParticles();
    bindEvents();
    syncUI();
    state.rafId = window.requestAnimationFrame(gameLoop);
  }

  init();
})();
