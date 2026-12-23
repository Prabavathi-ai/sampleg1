(() => {
  'use strict';

  /**
   * Game states
   */
  const GameState = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
  });

  // DOM References
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const menuOverlay = document.getElementById('menu-overlay');
  const howToOverlay = document.getElementById('howto-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const hudBar = document.getElementById('hud-bar');

  const btnPlay = document.getElementById('btn-play');
  const btnHowToPlay = document.getElementById('btn-how-to-play');
  const btnCloseHowTo = document.getElementById('btn-close-howto');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestart = document.getElementById('btn-restart');
  const btnMainMenu = document.getElementById('btn-main-menu');

  const hudStateEl = document.getElementById('hud-state');
  const hudTempEl = document.getElementById('hud-temp');
  const hudPowerEl = document.getElementById('hud-power');

  /**
   * Reusable Two-Node Electrical Rheostat Mechanism
   * Connects Node A and Node B with copper wires, wound resistance coil,
   * interactive adjustment slider, ohm readouts, and animated energy flow.
   */
  class Rheostat {
    constructor(options = {}) {
      this.minOhms = options.minOhms ?? 10;
      this.maxOhms = options.maxOhms ?? 100;
      this.value = options.initialValue ?? 0.42; // 0 = high power/low R, 1 = low power/high R (or slider ratio)
      this.resistanceOhms = this.computeOhms(this.value);
      this.nodeAOhms = 0;
      this.nodeBOhms = 0;
      this.updateNodeSplit();

      // Geometry (updated on resize / layout)
      this.x = 0;
      this.y = 0;
      this.width = 250;
      this.height = 175;
      this.sliderX = 0;
      this.sliderY = 0;
      this.sliderW = 190;
      this.sliderH = 26;

      // Animation & feedback state
      this.energyPhase = 0;
      this.changeFlash = 0;
      this.dragging = false;
    }

    computeOhms(ratio) {
      return this.minOhms + clamp(ratio, 0, 1) * (this.maxOhms - this.minOhms);
    }

    updateNodeSplit() {
      this.resistanceOhms = this.computeOhms(this.value);
      // Split total resistance between Node A (furnace) and Node B (conveyor)
      this.nodeAOhms = Math.round(this.resistanceOhms);
      this.nodeBOhms = Math.round(this.minOhms + this.maxOhms - this.resistanceOhms);
    }

    setValue(nextRatio) {
      const clamped = clamp(nextRatio, 0, 1);
      if (Math.abs(clamped - this.value) > 0.0005) {
        this.value = clamped;
        this.updateNodeSplit();
        this.changeFlash = 1;
      }
    }

    adjust(delta) {
      this.setValue(this.value + delta);
    }

    /**
     * Position the rheostat station relative to canvas layout
     */
    setBounds(centerX, centerY, width, height) {
      this.x = centerX - width * 0.5;
      this.y = centerY - height * 0.5;
      this.width = width;
      this.height = height;

      this.sliderW = Math.max(120, width - 56);
      this.sliderH = 28;
      this.sliderX = centerX - this.sliderW * 0.5;
      this.sliderY = this.y + height * 0.44;
    }

    getNodePositions() {
      const cy = this.y + 42;
      return {
        nodeA: { x: this.x + 42, y: cy, label: 'NODE A', ohms: this.nodeAOhms },
        nodeB: { x: this.x + this.width - 42, y: cy, label: 'NODE B', ohms: this.nodeBOhms },
      };
    }

    hitTestSlider(px, py) {
      return (
        px >= this.sliderX - 18 &&
        px <= this.sliderX + this.sliderW + 18 &&
        py >= this.sliderY - 22 &&
        py <= this.sliderY + this.sliderH + 22
      );
    }

    setValueFromPointer(px) {
      const ratio = (px - this.sliderX) / this.sliderW;
      this.setValue(ratio);
    }

    /**
     * Advance electrical energy flow and visual change feedback
     */
    update(dt, pausedScale = 1) {
      // Lower resistance => faster energy flow
      const energySpeed = 0.7 + this.value * 2.4;
      this.energyPhase = (this.energyPhase + dt * energySpeed * pausedScale) % 1;
      this.changeFlash = Math.max(0, this.changeFlash - dt * 2.8);
    }

    /**
     * Draw copper wire segment with animated electrical energy pulses
     */
    drawCopperWire(ctxRef, x1, y1, x2, y2, activeRatio) {
      // Outer insulated shadow
      ctxRef.strokeStyle = '#331c0d';
      ctxRef.lineWidth = 8;
      ctxRef.lineCap = 'round';
      ctxRef.beginPath();
      ctxRef.moveTo(x1, y1);
      ctxRef.lineTo(x2, y2);
      ctxRef.stroke();

      // Solid copper core
      ctxRef.strokeStyle = '#c47435';
      ctxRef.lineWidth = 4;
      ctxRef.stroke();

      // Highlight edge
      ctxRef.strokeStyle = '#f0ba78';
      ctxRef.lineWidth = 1.2;
      ctxRef.stroke();

      // Animated energy pulses traveling along the wire
      const pulseCount = 3;
      const glow = 0.4 + activeRatio * 0.6;
      for (let i = 0; i < pulseCount; i++) {
        const t = (this.energyPhase + i / pulseCount) % 1;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;

        ctxRef.fillStyle = `rgba(255, 228, 130, ${glow})`;
        ctxRef.beginPath();
        ctxRef.arc(px, py, 3.2, 0, Math.PI * 2);
        ctxRef.fill();
      }
    }

    /**
     * Draw the full two-node rheostat unit on canvas
     */
    draw(ctxRef, floorY, inTargetBand) {
      const { x, y, width, height, sliderX, sliderY, sliderW, sliderH } = this;
      const centerX = x + width * 0.5;
      const { nodeA, nodeB } = this.getNodePositions();
      const knobX = sliderX + this.value * sliderW;
      const knobY = sliderY + sliderH * 0.5;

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

      // Metallic bronze-framed console box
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

      // Corner rivets
      drawRivet(x + 12, y + 12, 3);
      drawRivet(x + width - 12, y + 12, 3);
      drawRivet(x + 12, y + height - 12, 3);
      drawRivet(x + width - 12, y + height - 12, 3);

      // Title plate
      ctxRef.fillStyle = '#d7a65c';
      ctxRef.font = '700 11px Rajdhani, sans-serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText('TWO-NODE RHEOSTAT', centerX, y + 18);

      // Status lamp (green inside target heat band)
      ctxRef.fillStyle = inTargetBand ? '#6fe376' : '#ff9429';
      ctxRef.beginPath();
      ctxRef.arc(centerX, y + 42, 6, 0, Math.PI * 2);
      ctxRef.fill();
      ctxRef.strokeStyle = '#2b1d12';
      ctxRef.lineWidth = 1.5;
      ctxRef.stroke();

      // Copper wires connecting both nodes to the slider coil bus
      this.drawCopperWire(ctxRef, nodeA.x, nodeA.y, knobX, sliderY + 2, this.value);
      this.drawCopperWire(ctxRef, nodeB.x, nodeB.y, knobX, sliderY + 2, 1 - this.value);
      this.drawCopperWire(ctxRef, nodeA.x, nodeA.y, nodeB.x, nodeB.y, 0.5);

      // Draw Node A & Node B electrical terminals
      for (const node of [nodeA, nodeB]) {
        const nodeGlow = ctxRef.createRadialGradient(node.x, node.y, 2, node.x, node.y, 18);
        nodeGlow.addColorStop(0, 'rgba(255, 160, 48, 0.5)');
        nodeGlow.addColorStop(1, 'rgba(255, 160, 48, 0)');
        ctxRef.fillStyle = nodeGlow;
        ctxRef.beginPath();
        ctxRef.arc(node.x, node.y, 18, 0, Math.PI * 2);
        ctxRef.fill();

        ctxRef.fillStyle = '#c98842';
        ctxRef.beginPath();
        ctxRef.arc(node.x, node.y, 9, 0, Math.PI * 2);
        ctxRef.fill();
        ctxRef.strokeStyle = '#2b1a0c';
        ctxRef.lineWidth = 2;
        ctxRef.stroke();

        ctxRef.fillStyle = '#f4e6d2';
        ctxRef.font = '700 10px Rajdhani, sans-serif';
        ctxRef.textAlign = 'center';
        ctxRef.fillText(node.label, node.x, node.y + 21);
        ctxRef.fillStyle = '#ffd98a';
        ctxRef.fillText(`${node.ohms} Ω`, node.x, node.y - 13);
      }

      // Wound glowing resistance coil track
      const coilTurns = 18;
      const coilTop = sliderY + 4;
      const coilBottom = sliderY + sliderH - 4;
      ctxRef.lineWidth = 3;
      ctxRef.lineCap = 'round';
      for (let i = 0; i < coilTurns; i++) {
        const t1 = i / coilTurns;
        const t2 = (i + 1) / coilTurns;
        const cx1 = sliderX + t1 * sliderW;
        const cx2 = sliderX + t2 * sliderW;
        const isHot = t1 <= this.value;

        ctxRef.strokeStyle = isHot
          ? `rgba(255, ${Math.floor(120 + this.value * 80)}, 36, ${0.75 + this.changeFlash * 0.25})`
          : '#4f3f33';
        ctxRef.beginPath();
        ctxRef.moveTo(cx1, i % 2 === 0 ? coilTop : coilBottom);
        ctxRef.lineTo(cx2, i % 2 === 0 ? coilBottom : coilTop);
        ctxRef.stroke();
      }

      // Glowing aura along active coil portion
      const coilGlow = ctxRef.createLinearGradient(sliderX, sliderY, knobX, sliderY);
      coilGlow.addColorStop(0, `rgba(255, 118, 22, ${0.18 + this.value * 0.25})`);
      coilGlow.addColorStop(1, `rgba(255, 200, 96, ${0.1 + this.changeFlash * 0.35})`);
      ctxRef.fillStyle = coilGlow;
      ctxRef.fillRect(sliderX, sliderY, Math.max(0, knobX - sliderX), sliderH);

      // Slider rail frame
      ctxRef.strokeStyle = '#7c5325';
      ctxRef.lineWidth = 1.5;
      ctxRef.strokeRect(sliderX - 2, sliderY, sliderW + 4, sliderH);

      // Visual feedback pulse ring when resistance changes
      if (this.changeFlash > 0.02) {
        const pulseR = 14 + (1 - this.changeFlash) * 20;
        ctxRef.strokeStyle = `rgba(255, 217, 138, ${this.changeFlash * 0.7})`;
        ctxRef.lineWidth = 2;
        ctxRef.beginPath();
        ctxRef.arc(knobX, knobY, pulseR, 0, Math.PI * 2);
        ctxRef.stroke();
      }

      // Interactive slider wiper handle
      const handleGrad = ctxRef.createLinearGradient(knobX - 10, knobY - 16, knobX + 10, knobY + 16);
      handleGrad.addColorStop(0, '#f3d28f');
      handleGrad.addColorStop(0.5, '#9a6b32');
      handleGrad.addColorStop(1, '#3b240f');
      ctxRef.fillStyle = handleGrad;
      ctxRef.beginPath();
      ctxRef.roundRect(knobX - 10, sliderY - 5, 20, sliderH + 10, 4);
      ctxRef.fill();
      ctxRef.strokeStyle = this.dragging ? '#fff2c2' : '#2b1a0c';
      ctxRef.lineWidth = 2;
      ctxRef.stroke();

      // Grip line on handle
      ctxRef.strokeStyle = '#fff2c2';
      ctxRef.lineWidth = 2;
      ctxRef.beginPath();
      ctxRef.moveTo(knobX, sliderY + 2);
      ctxRef.lineTo(knobX, sliderY + sliderH - 2);
      ctxRef.stroke();

      // Ohm readout bar at bottom of console
      ctxRef.fillStyle = this.changeFlash > 0.15 ? '#fff2c2' : '#f4e6d2';
      ctxRef.font = '700 18px Cinzel, serif';
      ctxRef.textAlign = 'center';
      ctxRef.fillText(
        `${Math.round(this.resistanceOhms)} Ω  (${Math.round(this.value * 100)}%)`,
        centerX,
        y + height - 30
      );

      ctxRef.fillStyle = '#c2aa8f';
      ctxRef.font = '700 11px Rajdhani, sans-serif';
      ctxRef.fillText('DRAG SLIDER OR USE ARROW KEYS', centerX, y + height - 12);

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

        for (const item of this.cargo) {
          item.x += deltaX;

          // Wrap smoothly inside belt boundaries
          if (this.direction > 0 && item.x > maxX) {
            item.x = minX;
            item.heat = 0.55 + state.rheostat * 0.45;
          } else if (this.direction < 0 && item.x < minX) {
            item.x = maxX;
            item.heat = 0.5 + state.rheostat * 0.42;
          }

          // Clamp strictly to ensure cargo never leaves the visible screen
          item.x = clamp(item.x, minX, maxX);

          // Cool slightly as cargo travels away from the furnace
          const worldX = this.x + item.x;
          const dist = Math.abs(worldX - state.layout.furnaceX) / Math.max(120, this.width);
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
    hudBar.classList.toggle('visible', state.mode !== GameState.MENU);

    hudStateEl.textContent = state.mode;
    hudTempEl.textContent = `${Math.round(state.hearthTemp)}°C`;
    hudPowerEl.textContent = `${Math.round(state.rheostat * 100)}%`;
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

    syncUI();
  }

  /**
   * Reset forge readings for a fresh session
   */
  function resetForge() {
    rheostatUnit.setValue(0.42);
    state.rheostat = rheostatUnit.value;
    state.hearthTemp = 680;
    state.targetTemp = 920;
    state.targetDriftTimer = 0;
    state.heatStability = 0;
    state.sparks = [];
    syncUI();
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

    // Modulate conveyor belt speeds smoothly with rheostat power
    const speedFactor = 0.55 + state.rheostat * 1.1;
    for (const belt of state.conveyorBelts) {
      belt.speed = belt.baseSpeed * speedFactor;
    }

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
   * Render full blacksmith bellows room environment
   */
  function render() {
    drawRoomArchitecture();
    drawPipingAndVents();
    drawSmoke();
    drawBellows();
    drawFurnace();
    drawConveyorBelt();

    if (state.mode === GameState.PLAYING || state.mode === GameState.PAUSED) {
      drawRheostatStation();
    }

    drawEmbers();
    drawSparks();
    drawLightingOverlay();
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

      if (state.mode === GameState.PLAYING && rheostatUnit.hitTestSlider(e.clientX, e.clientY)) {
        rheostatUnit.dragging = true;
        rheostatUnit.setValueFromPointer(e.clientX);
        state.rheostat = rheostatUnit.value;
        canvas.setPointerCapture(e.pointerId);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      state.pointer.x = e.clientX;
      state.pointer.y = e.clientY;

      if (state.mode === GameState.PLAYING) {
        if (rheostatUnit.dragging) {
          rheostatUnit.setValueFromPointer(e.clientX);
          state.rheostat = rheostatUnit.value;
          canvas.style.cursor = 'grabbing';
        } else {
          canvas.style.cursor = rheostatUnit.hitTestSlider(e.clientX, e.clientY) ? 'grab' : 'default';
        }
      } else {
        canvas.style.cursor = 'default';
      }
    });

    const releasePointer = (e) => {
      state.pointer.down = false;
      if (rheostatUnit.dragging) {
        rheostatUnit.dragging = false;
        if (e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      }
    };

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    window.addEventListener('keydown', (e) => {
      state.keys.add(e.code);

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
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
      resetForge();
      setGameState(GameState.PLAYING);
    });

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
