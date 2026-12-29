(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const hydrationBar = document.getElementById("hydrationBar");
  const progressBar = document.getElementById("progressBar");
  const scoreValue = document.getElementById("scoreValue");
  const seedCount = document.getElementById("seedCount");
  const carriedCount = document.getElementById("carriedCount");
  const timerValue = document.getElementById("timerValue");
  const levelBadge = document.getElementById("levelBadge");
  const hudRestartBtn = document.getElementById("hudRestartBtn");
  const muteBtn = document.getElementById("muteBtn");

  const startScreen = document.getElementById("startScreen");
  const endScreen = document.getElementById("endScreen");
  const endBadge = document.getElementById("endBadge");
  const endTitle = document.getElementById("endTitle");
  const endMessage = document.getElementById("endMessage");
  const finalScore = document.getElementById("finalScore");
  const finalDistance = document.getElementById("finalDistance");

  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");

  const W = canvas.width;
  const H = canvas.height;
  const GOAL_DISTANCE = 1000;

  let audioCtx = null;
  let muted = false;
  let natureGain = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function startNatureSound() {
    const ctxAudio = ensureAudio();
    if (!ctxAudio || natureGain) return;

    const bufferSize = ctxAudio.sampleRate * 2;
    const buffer = ctxAudio.createBuffer(1, bufferSize, ctxAudio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctxAudio.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctxAudio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;

    natureGain = ctxAudio.createGain();
    natureGain.gain.value = muted ? 0 : 0.035;

    noise.connect(filter);
    filter.connect(natureGain);
    natureGain.connect(ctxAudio.destination);
    noise.start();
  }

  function playTone(freq, duration = 0.12, type = "sine", gainVal = 0.08) {
    if (muted) return;
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctxAudio.currentTime);
    gain.gain.setValueAtTime(gainVal, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + duration);
  }

  const keys = new Set();
  const pointer = { active: false, x: W * 0.25, y: H * 0.5 };

  const state = {
    running: false,
    level: 1,
    score: 0,
    seedsCollected: 0,
    carriedSeeds: 0,
    distance: 0,
    timeLeft: 60,
    hydration: 100,
    scrollSpeed: 170,
    time: 0,
    seed: {
      x: 180,
      y: H * 0.45,
      vx: 0,
      vy: 0,
      radius: 14,
      angle: 0,
      invuln: 0,
    },
    clouds: [],
    particles: [],
    trees: [],
    platforms: [],
    rocks: [],
    hills: [],
    gaps: [],
    obstacles: [],
    fertileZones: [],
    collectibles: [],
    hazards: [],
    spawnTimer: 0,
    hazardTimer: 0,
    wind: {
      angle: 0,
      strength: 55,
      targetAngle: 0,
      targetStrength: 55,
      timer: 4,
    },
  };

  function initAmbient() {
    state.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: (W / 7) * i + Math.random() * 60,
      y: 45 + Math.random() * 120,
      scale: 0.7 + Math.random() * 0.7,
      speed: 18 + Math.random() * 18,
    }));

    state.particles = Array.from({ length: 28 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.5 + Math.random() * 2.5,
      speedX: 25 + Math.random() * 35,
      speedY: -8 + Math.random() * 16,
      alpha: 0.25 + Math.random() * 0.45,
    }));

    state.trees = [
      { x: 110, scale: 0.9 },
      { x: 310, scale: 1.1 },
      { x: 560, scale: 0.85 },
      { x: 780, scale: 1.15 },
      { x: 910, scale: 0.95 },
    ];

    state.platforms = [
      { x: 190, y: 365, w: 140, h: 18 },
      { x: 430, y: 295, w: 150, h: 18 },
      { x: 680, y: 345, w: 145, h: 18 },
    ];

    state.rocks = [
      { x: 260, y: H - 56, rx: 28, ry: 20 },
      { x: 520, y: H - 56, rx: 34, ry: 24 },
      { x: 790, y: H - 56, rx: 26, ry: 18 },
    ];

    state.hills = [
      { x: 140, y: H - 52, rx: 68, ry: 34 },
      { x: 640, y: H - 52, rx: 76, ry: 38 },
    ];

    state.gaps = [
      { x: 355, w: 68 },
      { x: 695, w: 64 },
    ];

    state.obstacles = [
      { x: 405, y: H - 110, w: 26, h: 58 },
      { x: 585, y: 175, w: 28, h: 72 },
    ];
  }

  function setupLevel(level) {
    state.level = level;
    state.running = true;
    state.score = level === 1 ? 0 : state.score;
    state.seedsCollected = 0;
    state.carriedSeeds = 0;
    state.distance = 0;
    state.timeLeft = level === 1 ? 90 : 75;
    state.hydration = 100;
    state.scrollSpeed = level === 1 ? 170 : 210;
    state.time = 0;
    state.seed = {
      x: 180,
      y: H * 0.45,
      vx: 0,
      vy: 0,
      radius: 14,
      angle: 0,
      invuln: 0,
    };

    if (level === 1) {
      state.platforms = [
        { x: 190, y: 365, w: 140, h: 18 },
        { x: 430, y: 295, w: 150, h: 18 },
        { x: 680, y: 345, w: 145, h: 18 },
      ];
      state.rocks = [
        { x: 260, y: H - 56, rx: 28, ry: 20 },
        { x: 520, y: H - 56, rx: 34, ry: 24 },
        { x: 790, y: H - 56, rx: 26, ry: 18 },
      ];
      state.hills = [
        { x: 140, y: H - 52, rx: 68, ry: 34 },
        { x: 640, y: H - 52, rx: 76, ry: 38 },
      ];
      state.gaps = [
        { x: 355, w: 68 },
        { x: 695, w: 64 },
      ];
      state.obstacles = [
        { x: 405, y: H - 110, w: 26, h: 58 },
        { x: 585, y: 175, w: 28, h: 72 },
      ];
      state.fertileZones = [{ x: W - 95, y: H - 52 }];
      state.wind = { angle: 0, strength: 25, targetAngle: 0, targetStrength: 25, timer: 6 };
    } else {
      state.platforms = [
        { x: 150, y: 340, w: 120, h: 18, baseX: 150, baseY: 340, ampX: 45, ampY: 0, speed: 1.4, phase: 0 },
        { x: 380, y: 250, w: 125, h: 18, baseX: 380, baseY: 250, ampX: 0, ampY: 38, speed: 1.8, phase: 1.2 },
        { x: 620, y: 310, w: 120, h: 18, baseX: 620, baseY: 310, ampX: 50, ampY: 0, speed: 1.6, phase: 2.4 },
        { x: 770, y: 210, w: 110, h: 18, baseX: 770, baseY: 210, ampX: 0, ampY: 32, speed: 2.0, phase: 0.7 },
      ];
      state.rocks = [
        { x: 220, y: H - 56, rx: 30, ry: 22 },
        { x: 480, y: H - 56, rx: 36, ry: 26 },
        { x: 740, y: H - 56, rx: 32, ry: 22 },
      ];
      state.hills = [
        { x: 110, y: H - 52, rx: 65, ry: 36 },
        { x: 560, y: H - 52, rx: 80, ry: 42 },
      ];
      state.gaps = [
        { x: 300, w: 85 },
        { x: 635, w: 80 },
      ];
      state.obstacles = [
        { x: 295, y: 150, w: 28, h: 90, baseY: 150, ampY: 42, speed: 1.7, phase: 0 },
        { x: 465, y: H - 125, w: 28, h: 73, baseY: H - 125, ampY: 25, speed: 1.5, phase: 1.5 },
        { x: 560, y: 130, w: 28, h: 85, baseY: 130, ampY: 48, speed: 1.9, phase: 2.8 },
        { x: 720, y: H - 115, w: 26, h: 63, baseY: H - 115, ampY: 22, speed: 1.4, phase: 0.9 },
      ];
      state.fertileZones = [
        { x: 420, y: H - 52 },
        { x: W - 95, y: H - 52 },
      ];
      state.wind = { angle: Math.PI * 0.85, strength: 85, targetAngle: Math.PI * 0.85, targetStrength: 85, timer: 3 };
    }

    state.collectibles = [
      { x: 210, y: 305, r: 12, type: "seed", bobOffset: 0.4 },
      { x: 440, y: 215, r: 12, type: "seed", bobOffset: 1.5 },
      { x: 680, y: 275, r: 12, type: "seed", bobOffset: 2.6 },
      { x: 340, y: 125, r: 12, type: "seed", bobOffset: 3.4 },
      { x: 820, y: 175, r: 12, type: "seed", bobOffset: 4.2 },
    ];
    state.hazards = [];
    state.spawnTimer = 0.4;
    state.hazardTimer = 1.2;
    updateHud();
  }

  function resetGame() {
    setupLevel(1);
  }
      angle: 0,
      invuln: 0,
    };
    state.collectibles = [
      { x: 260, y: 330, r: 12, type: "seed", bobOffset: 0.4 },
      { x: 505, y: 260, r: 12, type: "seed", bobOffset: 1.5 },
      { x: 750, y: 310, r: 12, type: "seed", bobOffset: 2.6 },
      { x: 380, y: 150, r: 12, type: "seed", bobOffset: 3.4 },
      { x: 640, y: 180, r: 12, type: "seed", bobOffset: 4.2 },
    ];
    state.hazards = [];
    // Gentle training wind in Level 1
    state.wind = {
      angle: 0,
      strength: 25,
      targetAngle: 0,
      targetStrength: 25,
      timer: 6,
    };
    // Fertile location deposit zones
    const zones = state.fertileZones.length ? state.fertileZones : [{ x: W - 95, y: H - 52 }];
    for (const zone of zones) {
      if (state.carriedSeeds > 0 && Math.hypot(seed.x - zone.x, seed.y - (zone.y - 6)) < 52) {
        const plantedNow = state.carriedSeeds;
        const bonus = plantedNow * 60;
        state.seedsCollected += plantedNow;
        state.score += bonus;
        state.carriedSeeds = 0;
        state.popups = state.popups || [];
        state.popups.push({
          x: zone.x,
          y: zone.y - 40,
          text: `+${bonus} Planted!`,
          life: 1.2,
        });
        playTone(523.25, 0.14, "triangle", 0.1);
        setTimeout(() => playTone(783.99, 0.18, "triangle", 0.1), 90);
      }
    }

    if (state.popups) {
      for (let i = state.popups.length - 1; i >= 0; i--) {
        state.popups[i].y -= 28 * dt;
        state.popups[i].life -= dt;
        if (state.popups[i].life <= 0) state.popups.splice(i, 1);
      }
    }

    updateHud();
  }

  function updateHud() {
    hydrationBar.style.width = `${Math.max(0, Math.min(100, state.hydration))}%`;
    const pct = Math.min(100, (state.distance / GOAL_DISTANCE) * 100);
    progressBar.style.width = `${pct}%`;
    scoreValue.textContent = Math.floor(state.score);
    seedCount.textContent = state.seedsCollected;
    carriedCount.textContent = state.carriedSeeds;
    timerValue.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
    levelBadge.textContent = `Level ${state.level}`;
  }

  function spawnCollectible() {
    const roll = Math.random();
    const type = roll < 0.4 ? "seed" : roll < 0.75 ? "water" : "sun";
    state.collectibles.push({
      x: W + 30,
      y: 70 + Math.random() * (H - 170),
      r: type === "water" ? 11 : 12,
      type,
      bobOffset: Math.random() * Math.PI * 2,
    });
  }

  function spawnHazard() {
    const isGust = Math.random() < 0.4;
    state.hazards.push({
      x: W + 40,
      y: 75 + Math.random() * (H - 175),
      r: isGust ? 22 : 16,
      type: isGust ? "gust" : "thorn",
      spin: 0,
    });
  }

  function endGame(won, reason = "") {
    state.running = false;
    hud.classList.add("hidden");
    endScreen.classList.remove("hidden");

    if (won) {
      const nextIsLvl2 = state.level === 1;
      endBadge.textContent = nextIsLvl2 ? "Level 1 Completed" : "Level 2 Completed";
      endTitle.textContent = nextIsLvl2 ? "Level 1 Complete!" : "You Mastered the Valley!";
      endMessage.textContent = nextIsLvl2
        ? "You planted all 3 required seeds! Ready for stronger winds in Level 2?"
        : "You planted 5 seeds through the storm and reached the meadow!";
      restartBtn.textContent = nextIsLvl2 ? "Next: Level 2" : "Play Again";
      restartBtn.dataset.nextLevel = nextIsLvl2 ? "2" : "1";
      playTone(523.25, 0.25, "triangle", 0.1);
      setTimeout(() => playTone(659.25, 0.3, "triangle", 0.1), 120);
    } else {
      restartBtn.textContent = "Play Again";
      restartBtn.dataset.nextLevel = String(state.level);
      endBadge.textContent = "Journey Ended";
      endTitle.textContent = reason === "timeout" ? "Time's Up!" : "The Wind Carried You Away";
      endMessage.textContent =
        reason === "timeout"
          ? "The timer ran out before you completed the journey."
          : "Keep your hydration up and dodge thorns to reach the meadow.";
      playTone(220, 0.3, "sawtooth", 0.06);
    }

    finalScore.textContent = Math.floor(state.score);
    finalDistance.textContent = `${Math.min(GOAL_DISTANCE, Math.floor(state.distance))}m`;
  }

  function update(dt) {
    state.time += dt;

    // Ambient clouds & pollen
    for (const c of state.clouds) {
      c.x -= c.speed * dt;
      if (c.x < -140) {
        c.x = W + 120;
        c.y = 45 + Math.random() * 140;
      }
    }

    for (const p of state.particles) {
      p.x -= p.speedX * dt;
      p.y += p.speedY * dt;
      if (p.x < -10) p.x = W + 10;
      if (p.y < -10) p.y = H + 10;
      if (p.y > H + 10) p.y = -10;
    }

    if (!state.running) return;

    const seed = state.seed;
    if (seed.invuln > 0) seed.invuln -= dt;

    // Controls (Arrow keys + WASD + Space)
    let moveX = 0;
    let moveY = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) moveX -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) moveX += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW") || keys.has("Space")) moveY -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) moveY += 1;

    if (pointer.active) {
      const dx = pointer.x - seed.x;
      const dy = pointer.y - seed.y;
      if (Math.abs(dx) > 12) moveX = Math.sign(dx) * 0.85;
      if (Math.abs(dy) > 12) moveY = Math.sign(dy) * 0.85;
    }

    // Normalize diagonal movement for consistent speed
    if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    const accel = state.level === 2 ? 1150 : 950;
    const maxSpeed = state.level === 2 ? 270 : 240;
    const damping = Math.pow(0.08, dt);

    // Update wind system (stronger & faster shifts in Level 2)
    state.wind.timer -= dt;
    if (state.wind.timer <= 0) {
      state.wind.targetAngle = Math.random() * Math.PI * 2;
      const minStr = state.level === 2 ? 70 : 25;
      const rangeStr = state.level === 2 ? 60 : 30;
      state.wind.targetStrength = minStr + Math.random() * rangeStr;
      state.wind.timer = state.level === 2 ? 2.4 + Math.random() * 1.4 : 4.5 + Math.random() * 2.5;
    }
    state.wind.angle += (state.wind.targetAngle - state.wind.angle) * Math.min(1, dt * (state.level === 2 ? 2.0 : 1.4));
    state.wind.strength += (state.wind.targetStrength - state.wind.strength) * Math.min(1, dt * (state.level === 2 ? 2.0 : 1.4));

    const carryWindMult = 1 + state.carriedSeeds * (state.level === 2 ? 0.08 : 0.04);
    const windForceX = Math.cos(state.wind.angle) * state.wind.strength * carryWindMult;
    const windForceY = Math.sin(state.wind.angle) * state.wind.strength * carryWindMult;

    seed.vx = (seed.vx + (moveX * accel + windForceX * 2.2) * dt) * damping;
    seed.vy = (seed.vy + (moveY * accel + windForceY * 2.2) * dt) * damping;

    seed.vx = Math.max(-maxSpeed, Math.min(maxSpeed, seed.vx));
    seed.vy = Math.max(-maxSpeed, Math.min(maxSpeed, seed.vy));

    seed.x += seed.vx * dt;
    seed.y += (seed.vy + Math.sin(state.time * 2.5) * 10) * dt;
    seed.angle = seed.vx * 0.0016 + Math.sin(state.time * 4) * 0.06;

    // Keep seed strictly inside the game screen
    const minX = 28;
    const maxX = W - 28;
    const minY = 34;
    const maxY = H - 62;
    if (seed.x < minX) {
      seed.x = minX;
      seed.vx = 0;
    } else if (seed.x > maxX) {
      seed.x = maxX;
      seed.vx = 0;
    }
    if (seed.y < minY) {
      seed.y = minY;
      seed.vy = 0;
    } else if (seed.y > maxY) {
      seed.y = maxY;
      seed.vy = 0;
    }

    // Update moving platforms and shifting terrain in Level 2 before collision checks
    if (state.level === 2) {
      for (const plat of state.platforms) {
        if (plat.ampX) plat.x = plat.baseX + Math.sin(state.time * plat.speed + plat.phase) * plat.ampX;
        if (plat.ampY) plat.y = plat.baseY + Math.sin(state.time * plat.speed + plat.phase) * plat.ampY;
      }
      for (const obs of state.obstacles) {
        if (obs.ampY) obs.y = obs.baseY + Math.sin(state.time * obs.speed + obs.phase) * obs.ampY;
      }
    }

    // Platform collision boundaries (AABB vs circle)
    for (const plat of state.platforms) {
      const closestX = Math.max(plat.x, Math.min(seed.x, plat.x + plat.w));
      const closestY = Math.max(plat.y, Math.min(seed.y, plat.y + plat.h));
      const dx = seed.x - closestX;
      const dy = seed.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < seed.radius * seed.radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = seed.radius - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        seed.x += nx * overlap;
        seed.y += ny * overlap;
        if (ny < -0.5 && seed.vy > 0) seed.vy = 0;
        if (ny > 0.5 && seed.vy < 0) seed.vy = 0;
        if (Math.abs(nx) > 0.5) seed.vx = 0;
      }
    }

    // Rock collision boundaries (circle vs ellipse approximation)
    for (const rock of state.rocks) {
      const rockRadius = (rock.rx + rock.ry) * 0.45;
      const dx = seed.x - rock.x;
      const dy = seed.y - rock.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const minDist = seed.radius + rockRadius;
      if (dist < minDist) {
        const overlap = minDist - dist;
        seed.x += (dx / dist) * overlap;
        seed.y += (dy / dist) * overlap;
        seed.vx *= 0.5;
        seed.vy = Math.min(seed.vy, 0);
      }
    }

    // Hill collision boundaries (prevent passing through raised terrain)
    for (const hill of state.hills) {
      const hillRadius = (hill.rx + hill.ry) * 0.48;
      const dx = seed.x - hill.x;
      const dy = seed.y - hill.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const minDist = seed.radius + hillRadius;
      if (dist < minDist) {
        const overlap = minDist - dist;
        seed.x += (dx / dist) * overlap;
        seed.y += (dy / dist) * overlap;
        seed.vx *= 0.7;
        seed.vy = Math.min(seed.vy, 0);
      }
    }

    // Terrain obstacle collision boundaries (AABB vs circle)
    for (const obs of state.obstacles) {
      const closestX = Math.max(obs.x, Math.min(seed.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(seed.y, obs.y + obs.h));
      const dx = seed.x - closestX;
      const dy = seed.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < seed.radius * seed.radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = seed.radius - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        seed.x += nx * overlap;
        seed.y += ny * overlap;
        if (Math.abs(nx) > 0.5) seed.vx = 0;
        if (Math.abs(ny) > 0.5) seed.vy = 0;
      }
    }

    // Gap hazard check (falling into a ground gap drains hydration & lifts seed back)
    for (const gap of state.gaps) {
      if (seed.x > gap.x + 6 && seed.x < gap.x + gap.w - 6 && seed.y >= H - 64) {
        state.hydration -= 18 * dt;
        seed.vy = -160;
      }
    }

    // Distance, timer & hydration drain
    state.timeLeft -= dt;
    state.distance += (state.scrollSpeed * dt) / 10;
    state.score += dt * 12;
    state.hydration -= (state.level === 1 ? 2.4 : 3.4) * dt;
    state.scrollSpeed = (state.level === 1 ? 170 : 200) + Math.min(80, state.distance * 0.08);

    // Spawn items
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnCollectible();
      state.spawnTimer = 0.75 + Math.random() * 0.7;
    }

    if (state.level === 2) {
      state.hazardTimer -= dt;
      if (state.hazardTimer <= 0) {
        spawnHazard();
        state.hazardTimer = 1.6 + Math.random() * 1.0;
      }
    }

    // Update collectibles
    for (let i = state.collectibles.length - 1; i >= 0; i--) {
      const item = state.collectibles[i];
      item.x -= state.scrollSpeed * dt;
      item.y += Math.sin(state.time * 3 + item.bobOffset) * 18 * dt;

      const dist = Math.hypot(seed.x - item.x, seed.y - item.y);
      if (dist < seed.radius + item.r) {
        if (item.type === "seed") {
          state.carriedSeeds += 1;
          state.score += 20;
          playTone(659.25, 0.12, "triangle", 0.09);
        } else if (item.type === "water") {
          state.hydration = Math.min(100, state.hydration + 18);
          state.score += 25;
          playTone(587.33, 0.1, "sine", 0.08);
        } else {
          state.score += 50;
          playTone(783.99, 0.12, "triangle", 0.08);
        }
        state.collectibles.splice(i, 1);
        continue;
      }

      if (item.x < -40) state.collectibles.splice(i, 1);
    }

    // Update hazards
    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const hz = state.hazards[i];
      hz.x -= (state.scrollSpeed + (hz.type === "gust" ? 55 : 0)) * dt;
      hz.spin += dt * 3;

      const dist = Math.hypot(seed.x - hz.x, seed.y - hz.y);
      if (dist < seed.radius + hz.r - 3 && seed.invuln <= 0) {
        state.hydration -= hz.type === "thorn" ? 24 : 15;
        seed.invuln = 0.8;
        seed.vy = -120;
        playTone(170, 0.18, "sawtooth", 0.07);
        state.hazards.splice(i, 1);
        continue;
      }

      if (hz.x < -50) state.hazards.splice(i, 1);
    }

    // Fertile location deposit zones
    const zones = state.fertileZones.length ? state.fertileZones : [{ x: W - 95, y: H - 52 }];
    for (const zone of zones) {
      if (state.carriedSeeds > 0 && Math.hypot(seed.x - zone.x, seed.y - (zone.y - 6)) < 52) {
        const plantedNow = state.carriedSeeds;
        const bonus = plantedNow * 60;
        state.seedsCollected += plantedNow;
        state.score += bonus;
        state.carriedSeeds = 0;
        state.popups = state.popups || [];
        state.popups.push({
          x: zone.x,
          y: zone.y - 40,
          text: `+${bonus} Planted!`,
          life: 1.2,
        });
        playTone(523.25, 0.14, "triangle", 0.1);
        setTimeout(() => playTone(783.99, 0.18, "triangle", 0.1), 90);
      }
    }

    if (state.popups) {
      for (let i = state.popups.length - 1; i >= 0; i--) {
        state.popups[i].y -= 28 * dt;
        state.popups[i].life -= dt;
        if (state.popups[i].life <= 0) state.popups.splice(i, 1);
      }
    }

    updateHud();

    if (state.level === 1 && state.seedsCollected >= 3) {
      endGame(true);
    } else if (state.level === 2 && state.seedsCollected >= 5) {
      endGame(true);
    } else if (state.distance >= GOAL_DISTANCE) {
      endGame(true);
    } else if (state.timeLeft <= 0) {
      endGame(false, "timeout");
    } else if (state.hydration <= 0) {
      endGame(false);
    }
  }

  function drawBackground() {
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#6ec6e8");
    sky.addColorStop(0.65, "#bfe9db");
    sky.addColorStop(1, "#e8f5c8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Warm sun
    const sunGrad = ctx.createRadialGradient(W - 120, 90, 10, W - 120, 90, 90);
    sunGrad.addColorStop(0, "rgba(255, 244, 179, 0.95)");
    sunGrad.addColorStop(1, "rgba(255, 244, 179, 0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(W - 120, 90, 90, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    for (const c of state.clouds) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.arc(22, -6, 26, 0, Math.PI * 2);
      ctx.arc(46, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant hills (parallax)
    drawHills(0.25, "#74a87d", H - 145, 36);
    drawHills(0.5, "#4c8c5a", H - 98, 26);

    // Background trees
    for (const t of state.trees) {
      drawTree(t.x, H - 52, t.scale);
    }

    // Soil & Grass ground
    ctx.fillStyle = "#5c3d28";
    ctx.fillRect(0, H - 46, W, 46);
    ctx.fillStyle = "#482e1d";
    for (let x = 20; x < W; x += 55) {
      ctx.beginPath();
      ctx.arc(x, H - 22, 4, 0, Math.PI * 2);
      ctx.arc(x + 22, H - 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush grass top strip
    ctx.fillStyle = "#3a8f4d";
    ctx.fillRect(0, H - 52, W, 10);
    ctx.fillStyle = "#52b765";
    for (let x = 0; x < W; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, H - 52);
      ctx.lineTo(x + 5, H - 62);
      ctx.lineTo(x + 10, H - 52);
      ctx.fill();
    }

    // Terrain gaps (crevices in the ground)
    for (const gap of state.gaps) {
      ctx.fillStyle = "#160f0a";
      ctx.fillRect(gap.x, H - 52, gap.w, 52);
      ctx.fillStyle = "#2b1d12";
      ctx.fillRect(gap.x + 6, H - 52, gap.w - 12, 12);
    }

    // Foreground hills (solid terrain mounds)
    for (const hill of state.hills) {
      ctx.fillStyle = "#3a8f4d";
      ctx.beginPath();
      ctx.ellipse(hill.x, hill.y, hill.rx, hill.ry, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#52b765";
      ctx.beginPath();
      ctx.ellipse(hill.x - 8, hill.y - 4, hill.rx * 0.72, hill.ry * 0.55, 0, Math.PI, 0);
      ctx.fill();
    }

    // Solid terrain obstacles (stone/wood pillars)
    for (const obs of state.obstacles) {
      ctx.fillStyle = "#5c4d42";
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 5);
      ctx.fill();
      ctx.fillStyle = "#7a685b";
      ctx.fillRect(obs.x + 4, obs.y + 4, 6, obs.h - 8);
    }

    // Platforms (mossy wood)
    for (const plat of state.platforms) {
      ctx.fillStyle = "#6b4423";
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 6);
      ctx.fill();
      ctx.fillStyle = "#52b765";
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, 6, [6, 6, 0, 0]);
      ctx.fill();
    }

    // Rocks
    for (const rock of state.rocks) {
      ctx.fillStyle = "#6c757d";
      ctx.beginPath();
      ctx.ellipse(rock.x, rock.y, rock.rx, rock.ry, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#8d99ae";
      ctx.beginPath();
      ctx.ellipse(rock.x - 5, rock.y - 4, rock.rx * 0.55, rock.ry * 0.45, 0, Math.PI, 0);
      ctx.fill();
    }

    // Fertile planting locations (glowing rich soil patches)
    const zones = state.fertileZones.length ? state.fertileZones : [{ x: W - 95, y: H - 52 }];
    const glow = 0.25 + Math.sin(state.time * 4) * 0.1;
    for (const zone of zones) {
      ctx.fillStyle = `rgba(149, 213, 178, ${glow})`;
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y - 4, 48, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3b2314";
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y, 40, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f3f7ec";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FERTILE SOIL", zone.x, zone.y - 18);
    }

    // Floating pollen
    for (const p of state.particles) {
      ctx.fillStyle = `rgba(255, 250, 210, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated wind streaks flowing in current wind direction
    if (state.running) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.5;
      const wx = Math.cos(state.wind.angle);
      const wy = Math.sin(state.wind.angle);
      for (let i = 0; i < 8; i++) {
        const sx = ((i * 137 + state.time * state.wind.strength * 1.4 * wx) % W + W) % W;
        const sy = ((i * 73 + state.time * state.wind.strength * 1.4 * wy) % (H - 80) + (H - 80)) % (H - 80);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + wx * 26, sy + wy * 26);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTree(x, groundY, scale) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);

    // Trunk
    ctx.fillStyle = "#6d4c3d";
    ctx.fillRect(-9, -68, 18, 68);

    // Leafy canopy
    ctx.fillStyle = "#2d6a4f";
    ctx.beginPath();
    ctx.arc(0, -82, 34, 0, Math.PI * 2);
    ctx.arc(-22, -66, 24, 0, Math.PI * 2);
    ctx.arc(22, -66, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#40916c";
    ctx.beginPath();
    ctx.arc(-6, -88, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawTutorialBanner() {
    const goal = 3;
    let tip = `Level 1 Objective (${state.seedsCollected}/${goal} Planted): Use WASD or Arrow Keys to fly`;
    if (state.carriedSeeds > 0) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Fly to FERTILE SOIL on the right to plant`;
    } else if (state.seedsCollected > 0 && state.seedsCollected < goal) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Plant ${goal - state.seedsCollected} more seed(s) — watch the WIND arrow`;
    } else if (state.time > 4) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Touch a green seed to collect & carry it`;
    }

    ctx.save();
    ctx.fillStyle = "rgba(16, 36, 25, 0.78)";
    ctx.strokeStyle = "rgba(127, 209, 122, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(18, H - 38, 520, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f3f7ec";
    ctx.font = "600 12px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(tip, 32, H - 24);
    ctx.restore();
  }

  function drawHills(speedFactor, color, baseY, amp) {
    const offset = (state.time * state.scrollSpeed * speedFactor) % W;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      const worldX = x + offset;
      const y = baseY + Math.sin(worldX * 0.008) * amp + Math.cos(worldX * 0.015) * (amp * 0.45);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawSeed() {
    const s = state.seed;
    if (s.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);

    // Dandelion pappus (parachute)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(i * 6, -20);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -20, 11, Math.PI, 0);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.stroke();

    // Seed body
    ctx.fillStyle = "#6b4423";
    ctx.beginPath();
    ctx.ellipse(0, 4, 6, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny green sprout tip
    ctx.fillStyle = "#95d5b2";
    ctx.beginPath();
    ctx.arc(0, -3, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Draw carried seeds trailing gently behind the player, pushed by wind
    const windPushX = Math.cos(state.wind.angle) * 10;
    const windPushY = Math.sin(state.wind.angle) * 10;
    for (let i = 0; i < state.carriedSeeds; i++) {
      const offsetX = -18 - i * 13 + windPushX * (0.4 + i * 0.15);
      const offsetY = 10 + Math.sin(state.time * 5 + i * 1.1) * 4 + windPushY * (0.4 + i * 0.15);
      ctx.save();
      ctx.translate(s.x + offsetX, s.y + offsetY);
      ctx.fillStyle = "#8bc34a";
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f1faee";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, -11);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEntities() {
    for (const item of state.collectibles) {
      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.type === "seed") {
        ctx.fillStyle = "#8bc34a";
        ctx.beginPath();
        ctx.ellipse(0, 0, item.r * 0.65, item.r * 0.95, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f1faee";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -item.r * 0.7);
        ctx.quadraticCurveTo(6, -item.r * 1.3, 10, -item.r * 0.9);
        ctx.stroke();
      } else if (item.type === "water") {
        ctx.fillStyle = "#48cae4";
        ctx.beginPath();
        ctx.moveTo(0, -item.r);
        ctx.quadraticCurveTo(item.r, 2, 0, item.r);
        ctx.quadraticCurveTo(-item.r, 2, 0, -item.r);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(-3, 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(0, 0, item.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 209, 102, 0.5)";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const hz of state.hazards) {
      ctx.save();
      ctx.translate(hz.x, hz.y);
      if (hz.type === "thorn") {
        ctx.rotate(hz.spin);
        ctx.fillStyle = "#5c2b29";
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(0, -hz.r);
          ctx.lineTo(5, -4);
          ctx.lineTo(-5, -4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(230, 244, 241, 0.85)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, hz.r * 0.75, 0.2, Math.PI * 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-6, 4, hz.r * 0.45, 0, Math.PI * 1.3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    drawBackground();
    drawEntities();
    if (state.running) {
      drawSeed();
      drawWindIndicator();
      if (state.level === 1) drawTutorialBanner();
    }

    if (state.popups) {
      for (const pop of state.popups) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.life));
        ctx.fillStyle = "#ffd166";
        ctx.font = "bold 15px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }

    requestAnimationFrame(loop);
  }

  function drawWindIndicator() {
    const cx = W / 2;
    const cy = 78;
    ctx.save();
    ctx.translate(cx, cy);

    // Pill backdrop
    ctx.fillStyle = "rgba(16, 36, 25, 0.7)";
    ctx.strokeStyle = "rgba(186, 230, 180, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-58, -18, 116, 36, 18);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.fillStyle = "#c4d7c0";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("WIND", -44, 0);

    // Rotating arrow
    ctx.save();
    ctx.translate(22, 0);
    ctx.rotate(state.wind.angle);
    ctx.strokeStyle = "#7fd17a";
    ctx.fillStyle = "#7fd17a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(5, -5);
    ctx.lineTo(5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawTutorialBanner() {
    const goal = 3;
    let tip = `Level 1 Objective (${state.seedsCollected}/${goal} Planted): Use WASD or Arrow Keys to fly`;
    if (state.carriedSeeds > 0) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Fly to FERTILE SOIL on the right to plant`;
    } else if (state.seedsCollected > 0 && state.seedsCollected < goal) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Plant ${goal - state.seedsCollected} more seed(s) — watch the WIND arrow`;
    } else if (state.time > 4) {
      tip = `Objective (${state.seedsCollected}/${goal} Planted): Touch a green seed to collect & carry it`;
    }

    ctx.save();
    ctx.fillStyle = "rgba(16, 36, 25, 0.78)";
    ctx.strokeStyle = "rgba(127, 209, 122, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(18, H - 38, 520, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f3f7ec";
    ctx.font = "600 12px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(tip, 32, H - 24);
    ctx.restore();
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => keys.delete(e.code));

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    pointer.x = ((clientX - rect.left) / rect.width) * W;
    pointer.y = ((clientY - rect.top) / rect.height) * H;
  }

  canvas.addEventListener("mousedown", (e) => {
    pointer.active = true;
    updatePointer(e);
  });
  window.addEventListener("mousemove", (e) => {
    if (pointer.active) updatePointer(e);
  });
  window.addEventListener("mouseup", () => {
    pointer.active = false;
  });

  canvas.addEventListener("touchstart", (e) => {
    pointer.active = true;
    updatePointer(e);
  }, { passive: true });
  canvas.addEventListener("touchmove", (e) => {
    if (pointer.active) updatePointer(e);
  }, { passive: true });
  window.addEventListener("touchend", () => {
    pointer.active = false;
  });

  startBtn.addEventListener("click", () => {
    startScreen.classList.add("hidden");
    hud.classList.remove("hidden");
    startNatureSound();
    resetGame();
  });

  restartBtn.addEventListener("click", () => {
    endScreen.classList.add("hidden");
    hud.classList.remove("hidden");
    const nextLvl = Number(restartBtn.dataset.nextLevel || "1");
    setupLevel(nextLvl);
  });

  hudRestartBtn.addEventListener("click", () => {
    setupLevel(state.level);
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
    if (natureGain && audioCtx) {
      natureGain.gain.setValueAtTime(muted ? 0 : 0.035, audioCtx.currentTime);
    }
  });

  initAmbient();
  requestAnimationFrame(loop);
})();
