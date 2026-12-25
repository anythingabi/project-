(() => {
  'use strict';

  /* ------------------------------------------------------------------
     Elements
  ------------------------------------------------------------------ */
  const experience = document.getElementById('experience');
  const stage = document.getElementById('stage');
  const lampFrame = document.getElementById('lampFrame');
  const headSwing = document.getElementById('headSwing');
  const lightSwing = document.getElementById('lightSwing');
  const floorGlow = document.getElementById('floorGlow');
  const cordAssembly = document.getElementById('cordAssembly');
  const cordLine = document.getElementById('cordLine');
  const cordShine = document.getElementById('cordShine');
  const cordHandle = document.getElementById('cordHandle');
  const cordHit = document.getElementById('cordHit');
  const cordHitLine = document.getElementById('cordHitLine');
  const cordHitRing = document.getElementById('cordHitRing');
  const soundToggle = document.getElementById('soundToggle');
  const soundLabel = document.getElementById('soundLabel');
  const liveStatus = document.getElementById('liveStatus');

  /* ------------------------------------------------------------------
     Geometry and physics constants (SVG user units / seconds)
  ------------------------------------------------------------------ */
  const PIVOT = { x: 144, y: 433 };       // elbow joint
  const ANCHOR = { x: 307, y: 151 };      // cord attachment under the shade
  const REST_LENGTH = 101;                 // anchor to handle centre
  const PULL_THRESHOLD = 46;               // switch clicks at this pull distance
  const MAX_PULL = 124;
  const MAX_SIDE = 64;

  const GRAVITY_OVER_LENGTH = 12.2;        // pendulum stiffness (rad/s^2)
  const SWING_DAMPING = 1.02;              // energy loss per second
  const SWING_IMPULSE = 0.5;               // rad/s added on each switch pull
  const MAX_ANGLE = 0.2;                   // ~11.5 degrees
  const MAX_OMEGA = 2.2;

  const CORD_LAG_RATIO = 0.62;             // trailing angle of cord relative to head
  const CORD_SWAY_STIFFNESS = 58;
  const CORD_SWAY_DAMPING = 6.5;
  const CORD_SWAY_MAX = 16;

  const HANDLE_STIFFNESS_X = 118;
  const HANDLE_DAMPING_X = 9.6;
  const HANDLE_STIFFNESS_Y = 150;
  const HANDLE_DAMPING_Y = 22;             // nearly critical: cord snaps back, not compress

  const AUTO_PULL_DISTANCE = 68;
  const AUTO_PULL_RISE = 0.13;             // seconds
  const AUTO_PULL_HOLD = 0.23;             // seconds until spring release

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduceMotion = reduceMotionQuery.matches;
  if (typeof reduceMotionQuery.addEventListener === 'function') {
    reduceMotionQuery.addEventListener('change', (event) => {
      reduceMotion = event.matches;
    });
  }

  /* ------------------------------------------------------------------
     State
  ------------------------------------------------------------------ */
  const state = {
    on: true,
    soundOn: false,
    // Lamp head pendulum
    theta: 0,        // radians, clockwise positive
    omega: 0,        // rad/s
    // Extra rotation of the cord relative to the head
    sway: 0,         // degrees
    swayVel: 0,      // deg/s
    // Elastic cord / handle offsets
    offsetX: 0,
    offsetY: 0,
    velX: 0,
    velY: 0,
    // Drag gesture
    dragging: false,
    pointerId: null,
    grabX: 0,
    grabY: 0,
    toggledThisGesture: false,
    downX: 0,
    downY: 0,
    downTime: 0,
    moved: 0,
    lastLocalX: 0,
    lastLocalY: 0,
    lastLocalTime: 0,
    pullVelX: 0,
    pullVelY: 0,
    // Tap / keyboard synthetic pull
    autoPull: null,
    // Direction of the next default swing
    nextSwingDir: 1,
  };

  /* ------------------------------------------------------------------
     Helpers
  ------------------------------------------------------------------ */
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function fitLamp() {
    const availableWidth = stage.clientWidth;
    const availableHeight = stage.clientHeight;
    if (availableWidth <= 0 || availableHeight <= 0) return;

    const ratio = 480 / 860;
    const width = Math.min(availableWidth, availableHeight * ratio);
    lampFrame.style.width = `${width}px`;
    lampFrame.style.height = `${width / ratio}px`;
  }

  fitLamp();
  if ('ResizeObserver' in window) {
    new ResizeObserver(fitLamp).observe(stage);
  } else {
    window.addEventListener('resize', fitLamp);
  }

  /* ------------------------------------------------------------------
     Click sound (Web Audio, off by default)
  ------------------------------------------------------------------ */
  let audioContext = null;

  function getAudioContext() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioContext) {
      try {
        audioContext = new AudioCtor();
      } catch (error) {
        return null;
      }
    }
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }
    return audioContext;
  }

  function playClick() {
    if (!state.soundOn) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      const t0 = ctx.currentTime + 0.006;

      // 1. Short mechanical noise transient
      const noiseLength = Math.floor(ctx.sampleRate * 0.05);
      const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) {
        const decay = 1 - i / noiseLength;
        noiseData[i] = (Math.random() * 2 - 1) * decay * decay * decay;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 2100;
      noiseFilter.Q.value = 0.9;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, t0);
      noiseGain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.003);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);
      noise.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
      noise.start(t0);
      noise.stop(t0 + 0.06);

      // 2. Tiny metallic spring ping
      const ping = ctx.createOscillator();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(1680, t0);
      ping.frequency.exponentialRampToValueAtTime(820, t0 + 0.05);
      const pingGain = ctx.createGain();
      pingGain.gain.setValueAtTime(0.0001, t0);
      pingGain.gain.exponentialRampToValueAtTime(0.05, t0 + 0.004);
      pingGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
      ping.connect(pingGain).connect(ctx.destination);
      ping.start(t0);
      ping.stop(t0 + 0.09);

      // 3. Low pull-switch body
      const thock = ctx.createOscillator();
      thock.type = 'sine';
      thock.frequency.setValueAtTime(165, t0);
      thock.frequency.exponentialRampToValueAtTime(92, t0 + 0.055);
      const thockGain = ctx.createGain();
      thockGain.gain.setValueAtTime(0.0001, t0);
      thockGain.gain.exponentialRampToValueAtTime(0.07, t0 + 0.004);
      thockGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
      thock.connect(thockGain).connect(ctx.destination);
      thock.start(t0);
      thock.stop(t0 + 0.08);
    } catch (error) {
      // Sound is an enhancement only; never interrupt the light switch.
    }
  }

  soundToggle.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    soundToggle.setAttribute('aria-pressed', String(state.soundOn));
    soundLabel.textContent = state.soundOn ? 'Sound on' : 'Sound off';
    if (state.soundOn) {
      getAudioContext();
      playClick();
    }
  });

  /* ------------------------------------------------------------------
     Light state and swing
  ------------------------------------------------------------------ */
  function triggerSwing(direction) {
    if (reduceMotion) {
      state.theta = 0;
      state.omega = 0;
      state.sway = 0;
      state.swayVel = 0;
      return;
    }

    let dir = Number.isFinite(direction) ? Math.sign(direction) : 0;
    if (dir === 0) {
      dir = state.nextSwingDir;
      state.nextSwingDir *= -1;
    }

    state.omega = clamp(state.omega + dir * SWING_IMPULSE, -MAX_OMEGA, MAX_OMEGA);
    state.swayVel += -dir * 24;
  }

  function setLight(on, options = {}) {
    if (state.on === on) return;
    state.on = on;

    experience.classList.toggle('is-on', on);
    experience.classList.toggle('is-off', !on);
    experience.dataset.light = on ? 'on' : 'off';

    cordHit.setAttribute(
      'aria-label',
      on ? 'Pull the cord to switch the light off' : 'Pull the cord to switch the light on'
    );
    liveStatus.textContent = on ? 'Light switched on' : 'Light switched off';

    playClick();
    triggerSwing(options.direction);
  }

  /* ------------------------------------------------------------------
     Drag handling
  ------------------------------------------------------------------ */
  function toCordLocal(clientX, clientY) {
    const matrix = cordAssembly.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  function checkPullThreshold() {
    if (state.toggledThisGesture || state.offsetY < PULL_THRESHOLD) return;
    state.toggledThisGesture = true;

    // Pulling the cord sideways sends the lamp head that way.
    // A straight downward pull alternates its swing for a natural rhythm.
    const direction = Math.abs(state.offsetX) > 9 ? Math.sign(state.offsetX) : 0;
    setLight(!state.on, { direction });
  }

  function startAutoPull() {
    if (state.dragging) return;
    state.autoPull = { start: performance.now() };
    state.toggledThisGesture = false;
    state.offsetX = 0;
    state.velX = 0;
    state.velY = 0;
    state.pullVelX = 0;
    state.pullVelY = 0;
  }

  function onPointerDown(event) {
    if (state.dragging) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const local = toCordLocal(event.clientX, event.clientY);
    if (!local) return;

    event.preventDefault();
    state.autoPull = null;

    // A pointer drag should not keep the keyboard focus ring around the handle.
    if (document.activeElement === cordHit) {
      cordHit.blur();
    }

    state.dragging = true;
    state.pointerId = event.pointerId;
    state.grabX = local.x - state.offsetX;
    state.grabY = local.y - (REST_LENGTH + state.offsetY);
    state.toggledThisGesture = false;
    state.downX = event.clientX;
    state.downY = event.clientY;
    state.downTime = performance.now();
    state.moved = 0;
    state.lastLocalX = local.x;
    state.lastLocalY = local.y;
    state.lastLocalTime = performance.now();
    state.pullVelX = 0;
    state.pullVelY = 0;

    try {
      cordHit.setPointerCapture(event.pointerId);
    } catch (error) {
      // Pointer capture is not available in some older browsers.
    }

    experience.classList.add('is-dragging');
  }

  function onPointerMove(event) {
    if (!state.dragging || event.pointerId !== state.pointerId) return;

    const local = toCordLocal(event.clientX, event.clientY);
    if (!local) return;
    event.preventDefault();

    const now = performance.now();
    const nextX = local.x - state.grabX;
    const nextY = local.y - state.grabY - REST_LENGTH;

    state.offsetX = clamp(nextX, -MAX_SIDE, MAX_SIDE);
    state.offsetY = clamp(nextY, 0, MAX_PULL);

    state.moved = Math.max(
      state.moved,
      Math.hypot(event.clientX - state.downX, event.clientY - state.downY)
    );

    const dt = Math.max(0.004, (now - state.lastLocalTime) / 1000);
    const instantVelX = (local.x - state.lastLocalX) / dt;
    const instantVelY = (local.y - state.lastLocalY) / dt;
    state.pullVelX = state.pullVelX * 0.55 + instantVelX * 0.45;
    state.pullVelY = state.pullVelY * 0.55 + instantVelY * 0.45;
    state.lastLocalX = local.x;
    state.lastLocalY = local.y;
    state.lastLocalTime = now;

    checkPullThreshold();
  }

  function finishDrag(event, cancelled = false) {
    if (!state.dragging) return;
    if (event && event.pointerId !== undefined && event.pointerId !== state.pointerId) return;

    const pointerId = state.pointerId;
    const duration = performance.now() - state.downTime;
    const wasTap = !cancelled && !state.toggledThisGesture && state.moved < 7 && duration < 420;

    state.dragging = false;
    state.pointerId = null;
    experience.classList.remove('is-dragging');

    if (event && pointerId !== null) {
      try {
        if (cordHit.hasPointerCapture(pointerId)) {
          cordHit.releasePointerCapture(pointerId);
        }
      } catch (error) {
        // Ignore capture release failures.
      }
    }

    if (wasTap) {
      // A tap is treated as a small automatic pull of the cord.
      state.velX = 0;
      state.velY = 0;
      startAutoPull();
      return;
    }

    if (cancelled) {
      state.velX = 0;
      state.velY = 0;
    }
  }

  cordHit.addEventListener('pointerdown', onPointerDown);
  cordHit.addEventListener('pointermove', onPointerMove);
  cordHit.addEventListener('pointerup', (event) => finishDrag(event, false));
  cordHit.addEventListener('pointercancel', (event) => finishDrag(event, true));
  cordHit.addEventListener('lostpointercapture', (event) => finishDrag(event, true));
  cordHit.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('blur', () => {
    if (state.dragging) finishDrag(null, true);
  });

  cordHit.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (!event.repeat) startAutoPull();
    }
  });

  /* ------------------------------------------------------------------
     Physics
  ------------------------------------------------------------------ */
  function updateAutoPull(now) {
    const autoPull = state.autoPull;
    if (!autoPull) return;

    const elapsed = (now - autoPull.start) / 1000;

    if (elapsed >= AUTO_PULL_HOLD) {
      // Let the spring snap the cord back from its current extension.
      state.autoPull = null;
      state.velX = 0;
      state.velY = 0;
      return;
    }

    if (elapsed < AUTO_PULL_RISE) {
      const t = clamp(elapsed / AUTO_PULL_RISE, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      state.offsetY = AUTO_PULL_DISTANCE * smooth;
    } else {
      state.offsetY = AUTO_PULL_DISTANCE;
    }
    state.offsetX = 0;

    checkPullThreshold();
  }

  function stepPhysics(dt) {
    const subSteps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / subSteps;
    const springActive = !state.dragging && !state.autoPull;

    for (let i = 0; i < subSteps; i += 1) {
      // 1. Lamp head: damped pendulum around the elbow.
      if (!reduceMotion) {
        const angularAcceleration =
          -GRAVITY_OVER_LENGTH * Math.sin(state.theta) -
          SWING_DAMPING * state.omega;
        state.omega += angularAcceleration * h;
        state.theta += state.omega * h;

        if (state.theta > MAX_ANGLE) {
          state.theta = MAX_ANGLE;
          if (state.omega > 0) state.omega *= -0.32;
        } else if (state.theta < -MAX_ANGLE) {
          state.theta = -MAX_ANGLE;
          if (state.omega < 0) state.omega *= -0.32;
        }

        if (Math.abs(state.theta) < 0.0002 && Math.abs(state.omega) < 0.0008) {
          state.theta = 0;
          state.omega = 0;
        }
      }

      // 2. Cord lags behind the moving head, then settles.
      if (!reduceMotion) {
        const thetaDegrees = (state.theta * 180) / Math.PI;
        const swayTarget = -CORD_LAG_RATIO * thetaDegrees;
        const swayAcceleration =
          -CORD_SWAY_STIFFNESS * (state.sway - swayTarget) -
          CORD_SWAY_DAMPING * state.swayVel;
        state.swayVel += swayAcceleration * h;
        state.sway += state.swayVel * h;

        if (state.sway > CORD_SWAY_MAX) {
          state.sway = CORD_SWAY_MAX;
          if (state.swayVel > 0) state.swayVel = 0;
        } else if (state.sway < -CORD_SWAY_MAX) {
          state.sway = -CORD_SWAY_MAX;
          if (state.swayVel < 0) state.swayVel = 0;
        }

        if (Math.abs(state.sway) < 0.002 && Math.abs(state.swayVel) < 0.01) {
          state.sway = 0;
          state.swayVel = 0;
        }
      }

      // 3. Elastic handle offsets: sideways bob and vertical snap-back.
      if (springActive) {
        const accelX = -HANDLE_STIFFNESS_X * state.offsetX - HANDLE_DAMPING_X * state.velX;
        const accelY = -HANDLE_STIFFNESS_Y * state.offsetY - HANDLE_DAMPING_Y * state.velY;
        state.velX += accelX * h;
        state.offsetX += state.velX * h;
        state.velY += accelY * h;
        state.offsetY += state.velY * h;

        if (state.offsetX > MAX_SIDE) {
          state.offsetX = MAX_SIDE;
          state.velX *= -0.25;
        } else if (state.offsetX < -MAX_SIDE) {
          state.offsetX = -MAX_SIDE;
          state.velX *= -0.25;
        }

        if (state.offsetY < 0) {
          state.offsetY = 0;
          if (state.velY < 0) state.velY = 0;
        } else if (state.offsetY > MAX_PULL) {
          state.offsetY = MAX_PULL;
          state.velY *= -0.2;
        }

        if (Math.abs(state.offsetX) < 0.015 && Math.abs(state.velX) < 0.04) {
          state.offsetX = 0;
          state.velX = 0;
        }
        if (Math.abs(state.offsetY) < 0.015 && Math.abs(state.velY) < 0.04) {
          state.offsetY = 0;
          state.velY = 0;
        }
      }
    }
  }

  /* ------------------------------------------------------------------
     Render
  ------------------------------------------------------------------ */
  function render() {
    const thetaDegrees = (state.theta * 180) / Math.PI;
    const headTransform = `rotate(${thetaDegrees.toFixed(3)} ${PIVOT.x} ${PIVOT.y})`;

    headSwing.setAttribute('transform', headTransform);
    lightSwing.setAttribute('transform', headTransform);
    floorGlow.setAttribute('transform', `translate(${(thetaDegrees * 1.35).toFixed(2)} 0)`);

    const sway = clamp(state.sway, -CORD_SWAY_MAX, CORD_SWAY_MAX);
    cordAssembly.setAttribute(
      'transform',
      `translate(${ANCHOR.x} ${ANCHOR.y}) rotate(${sway.toFixed(3)})`
    );

    const handleX = state.offsetX;
    const handleY = REST_LENGTH + state.offsetY;
    const x = handleX.toFixed(2);
    const y = handleY.toFixed(2);

    cordHandle.setAttribute('transform', `translate(${x} ${y})`);
    cordLine.setAttribute('x2', x);
    cordLine.setAttribute('y2', y);
    cordShine.setAttribute('x2', (handleX - 0.7).toFixed(2));
    cordShine.setAttribute('y2', (handleY - 0.8).toFixed(2));

    // The cord gets slightly thinner as it stretches.
    const stretch = clamp(state.offsetY / MAX_PULL, 0, 1);
    cordLine.style.strokeWidth = (2.8 - stretch * 0.55).toFixed(2);

    cordHitLine.setAttribute('x2', x);
    cordHitLine.setAttribute('y2', y);
    cordHitRing.setAttribute('cx', x);
    cordHitRing.setAttribute('cy', y);
  }

  function isMoving() {
    return (
      state.dragging ||
      state.autoPull !== null ||
      Math.abs(state.theta) > 0.0002 ||
      Math.abs(state.omega) > 0.0008 ||
      Math.abs(state.sway) > 0.002 ||
      Math.abs(state.swayVel) > 0.01 ||
      Math.abs(state.offsetX) > 0.015 ||
      Math.abs(state.velX) > 0.04 ||
      Math.abs(state.offsetY) > 0.015 ||
      Math.abs(state.velY) > 0.04
    );
  }

  let lastFrameTime = performance.now();
  let needsRender = true;

  function frame(now) {
    const dt = Math.min(0.034, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    updateAutoPull(now);
    if (dt > 0) stepPhysics(dt);

    if (needsRender || isMoving()) {
      render();
      needsRender = false;
    }

    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------
     Initial paint
  ------------------------------------------------------------------ */
  render();
  requestAnimationFrame(frame);
})();
