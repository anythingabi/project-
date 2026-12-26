import { useEffect, useRef } from 'react';

/* ------------------------------------------------------------------
   Golden pendulum lamp — ported from the original working demo.
   Visuals: SVG. Movement: damped pendulum around the elbow joint with
   a lagging cord, elastic handle spring, drag on the cord or the shade.
------------------------------------------------------------------- */

const PIVOT = { x: 144, y: 433 };
const ANCHOR = { x: 307, y: 151 };
const REST_LENGTH = 101;
const PULL_THRESHOLD = 46;
const MAX_PULL = 124;
const MAX_SIDE = 64;

const GRAVITY_OVER_LENGTH = 12.2;
const SWING_DAMPING = 1.02;
const SWING_IMPULSE = 0.5;
const MAX_ANGLE = 0.3;
const MAX_OMEGA = 2.2;

const CORD_LAG_RATIO = 0.62;
const CORD_SWAY_STIFFNESS = 58;
const CORD_SWAY_DAMPING = 6.5;
const CORD_SWAY_MAX = 16;

const HANDLE_STIFFNESS_X = 118;
const HANDLE_DAMPING_X = 9.6;
const HANDLE_STIFFNESS_Y = 150;
const HANDLE_DAMPING_Y = 22;

const AUTO_PULL_DISTANCE = 68;
const AUTO_PULL_RISE = 0.13;
const AUTO_PULL_HOLD = 0.23;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const MOTES = [
  [178, 250, 1.3, 9, -2, '7px'],
  [196, 340, 1.0, 11, -6, '-6px'],
  [148, 420, 1.5, 10, -4, '9px'],
  [118, 520, 1.1, 12, -8, '-8px'],
  [96, 610, 1.6, 9.5, -1, '10px'],
  [132, 690, 1.2, 10.5, -7, '-5px'],
  [228, 280, 1.2, 8.5, -3, '-7px'],
  [262, 365, 1.5, 11.5, -5, '8px'],
  [246, 450, 1.0, 9, -7.5, '-6px'],
  [205, 560, 1.3, 12, -2.5, '9px'],
  [260, 640, 1.0, 10, -9, '6px'],
  [300, 720, 1.4, 9.5, -4.5, '-8px'],
  [300, 300, 1.0, 10.5, -5.5, '7px'],
  [332, 410, 1.4, 9, -1.5, '-9px'],
  [356, 520, 1.1, 11, -8.5, '6px'],
  [382, 610, 1.5, 10, -3.5, '-10px'],
  [330, 700, 1.0, 12, -6.5, '5px'],
];

export default function Lamp({ on, onToggle, onDragChange }) {
  const frameRef = useRef(null);
  const svgRef = useRef(null);

  const onRef = useRef(on);
  const toggleRef = useRef(onToggle);
  const dragRef = useRef(onDragChange);
  onRef.current = on;
  toggleRef.current = onToggle;
  dragRef.current = onDragChange;

  /* ---------------- Light state presentation (aria + live text) ------- */
  useEffect(() => {
    const cordHit = document.getElementById('cordHit');
    const liveStatus = document.getElementById('liveStatus');
    if (cordHit) {
      cordHit.setAttribute(
        'aria-label',
        on ? 'Pull the cord to switch the light off' : 'Pull the cord to switch the light on'
      );
    }
    if (liveStatus) liveStatus.textContent = on ? 'Light switched on' : 'Light switched off';
  }, [on]);

  /* ---------------- Physics, drag and rendering ----------------------- */
  useEffect(() => {
    const frame = frameRef.current;
    const svg = svgRef.current;
    if (!frame || !svg) return undefined;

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

    const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = reduceMotionQuery.matches;
    const onReduceMotionChange = (event) => {
      reduceMotion = event.matches;
    };
    if (typeof reduceMotionQuery.addEventListener === 'function') {
      reduceMotionQuery.addEventListener('change', onReduceMotionChange);
    }

    const state = {
      soundOn: false,
      theta: 0,
      omega: 0,
      sway: 0,
      swayVel: 0,
      offsetX: 0,
      offsetY: 0,
      velX: 0,
      velY: 0,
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
      autoPull: null,
      nextSwingDir: 1,
      // Head drag
      headDragging: false,
      headPointerId: null,
      headStartAngle: 0,
      headStartTheta: 0,
      headLastTheta: 0,
      headLastTime: 0,
      headVel: 0,
    };

    function fitLamp() {
      const stage = frame.parentElement;
      if (!stage) return;
      const availableWidth = stage.clientWidth;
      const availableHeight = stage.clientHeight;
      if (availableWidth <= 0 || availableHeight <= 0) return;
      const ratio = 480 / 860;
      const width = Math.min(availableWidth, availableHeight * ratio);
      frame.style.width = `${width}px`;
      frame.style.height = `${width / ratio}px`;
    }

    fitLamp();
    let resizeObserver = null;
    if ('ResizeObserver' in window && frame.parentElement) {
      resizeObserver = new ResizeObserver(fitLamp);
      resizeObserver.observe(frame.parentElement);
    } else {
      window.addEventListener('resize', fitLamp);
    }

    /* ------------------------- Sound -------------------------------- */
    let audioContext = null;

    function getAudioContext() {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioContext) {
        try {
          audioContext = new AudioCtor();
        } catch {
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
      } catch {
        // Sound is an enhancement only.
      }
    }

    const onSoundClick = () => {
      state.soundOn = !state.soundOn;
      soundToggle.setAttribute('aria-pressed', String(state.soundOn));
      soundLabel.textContent = state.soundOn ? 'Sound on' : 'Sound off';
      if (state.soundOn) {
        getAudioContext();
        playClick();
      }
    };
    if (soundToggle) soundToggle.addEventListener('click', onSoundClick);

    /* --------------------- Swing and light toggle -------------------- */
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

    function requestToggle(direction) {
      playClick();
      triggerSwing(direction);
      if (typeof toggleRef.current === 'function') {
        toggleRef.current(!onRef.current);
      }
    }

    /* --------------------------- Cord drag --------------------------- */
    function toCordLocal(clientX, clientY) {
      const matrix = cordAssembly.getScreenCTM();
      if (!matrix) return null;
      const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
      return { x: point.x, y: point.y };
    }

    function checkPullThreshold() {
      if (state.toggledThisGesture || state.offsetY < PULL_THRESHOLD) return;
      state.toggledThisGesture = true;
      const direction = Math.abs(state.offsetX) > 9 ? Math.sign(state.offsetX) : 0;
      requestToggle(direction);
    }

    function startAutoPull() {
      if (state.dragging || state.headDragging) return;
      state.autoPull = { start: performance.now() };
      state.toggledThisGesture = false;
      state.offsetX = 0;
      state.velX = 0;
      state.velY = 0;
      state.pullVelX = 0;
      state.pullVelY = 0;
    }

    function onCordPointerDown(event) {
      event.stopPropagation();
      if (state.dragging || state.headDragging) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const local = toCordLocal(event.clientX, event.clientY);
      if (!local) return;
      event.preventDefault();
      state.autoPull = null;

      if (document.activeElement === cordHit) cordHit.blur();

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
      } catch {
        // Pointer capture may be unavailable in older browsers.
      }

      frame.classList.add('is-dragging');
      dragRef.current?.(true);
    }

    function onCordPointerMove(event) {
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

    function finishCordDrag(event, cancelled = false) {
      if (!state.dragging) return;
      if (event && event.pointerId !== undefined && event.pointerId !== state.pointerId) return;

      const pointerId = state.pointerId;
      const duration = performance.now() - state.downTime;
      const wasTap = !cancelled && !state.toggledThisGesture && state.moved < 7 && duration < 420;

      state.dragging = false;
      state.pointerId = null;
      frame.classList.remove('is-dragging');
      dragRef.current?.(false);

      if (event && pointerId !== null) {
        try {
          if (cordHit.hasPointerCapture(pointerId)) cordHit.releasePointerCapture(pointerId);
        } catch {
          // Ignore capture release failures.
        }
      }

      if (wasTap) {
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

    const onCordPointerUp = (event) => finishCordDrag(event, false);
    const onCordPointerCancel = (event) => finishCordDrag(event, true);
    const onCordContextMenu = (event) => event.preventDefault();
    const onCordKeyDown = (event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        if (!event.repeat) startAutoPull();
      }
    };

    cordHit.addEventListener('pointerdown', onCordPointerDown);
    cordHit.addEventListener('pointermove', onCordPointerMove);
    cordHit.addEventListener('pointerup', onCordPointerUp);
    cordHit.addEventListener('pointercancel', onCordPointerCancel);
    cordHit.addEventListener('lostpointercapture', onCordPointerCancel);
    cordHit.addEventListener('contextmenu', onCordContextMenu);
    cordHit.addEventListener('keydown', onCordKeyDown);

    /* ----------------------- Lamp head drag -------------------------- */
    function toSvgLocal(clientX, clientY) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return null;
      return new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    }

    function onSvgPointerDown(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (state.dragging || state.headDragging || state.autoPull) return;
      const local = toSvgLocal(event.clientX, event.clientY);
      if (!local) return;
      // Grab the shade or upper arm to swing the lamp like a pendulum.
      const inHeadZone = local.y < 520 && local.x > 40 && local.x < 440;
      if (!inHeadZone) return;

      event.preventDefault();
      const angle = Math.atan2(local.y - PIVOT.y, local.x - PIVOT.x);
      state.headDragging = true;
      state.headPointerId = event.pointerId;
      state.headStartAngle = angle;
      state.headStartTheta = state.theta;
      state.headLastTheta = state.theta;
      state.headLastTime = performance.now();
      state.headVel = 0;
      state.omega = 0;
      if (document.activeElement === cordHit) cordHit.blur();

      try {
        svg.setPointerCapture(event.pointerId);
      } catch {
        // Ignore.
      }
      frame.classList.add('is-dragging');
      dragRef.current?.(true);
    }

    function onSvgPointerMove(event) {
      if (!state.headDragging || event.pointerId !== state.headPointerId) return;
      const local = toSvgLocal(event.clientX, event.clientY);
      if (!local) return;
      event.preventDefault();

      const now = performance.now();
      const angle = Math.atan2(local.y - PIVOT.y, local.x - PIVOT.x);
      let delta = angle - state.headStartAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;

      const nextTheta = clamp(state.headStartTheta + delta, -MAX_ANGLE, MAX_ANGLE);
      const dt = Math.max(0.004, (now - state.headLastTime) / 1000);
      const instantVel = (nextTheta - state.headLastTheta) / dt;
      state.headVel = state.headVel * 0.55 + instantVel * 0.45;
      state.theta = nextTheta;
      state.headLastTheta = nextTheta;
      state.headLastTime = now;
    }

    function finishHeadDrag(event, cancelled = false) {
      if (!state.headDragging) return;
      if (event && event.pointerId !== undefined && event.pointerId !== state.headPointerId) return;

      state.headDragging = false;
      state.headPointerId = null;
      frame.classList.remove('is-dragging');
      dragRef.current?.(false);

      if (event && event.pointerId !== undefined) {
        try {
          if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore.
        }
      }

      state.omega = reduceMotion || cancelled ? 0 : clamp(state.headVel, -MAX_OMEGA, MAX_OMEGA);
      if (Math.abs(state.theta) > 0.001 || Math.abs(state.omega) > 0.001) {
        state.swayVel += -Math.sign(state.omega || state.theta) * 18;
      }
    }

    const onSvgPointerUp = (event) => finishHeadDrag(event, false);
    const onSvgPointerCancel = (event) => finishHeadDrag(event, true);
    const onSvgContextMenu = (event) => event.preventDefault();

    svg.addEventListener('pointerdown', onSvgPointerDown);
    svg.addEventListener('pointermove', onSvgPointerMove);
    svg.addEventListener('pointerup', onSvgPointerUp);
    svg.addEventListener('pointercancel', onSvgPointerCancel);
    svg.addEventListener('lostpointercapture', onSvgPointerCancel);
    svg.addEventListener('contextmenu', onSvgContextMenu);

    const onWindowBlur = () => {
      if (state.dragging) finishCordDrag(null, true);
      if (state.headDragging) finishHeadDrag(null, true);
    };
    window.addEventListener('blur', onWindowBlur);

    /* ---------------------------- Physics ---------------------------- */
    function updateAutoPull(now) {
      const autoPull = state.autoPull;
      if (!autoPull) return;
      const elapsed = (now - autoPull.start) / 1000;
      if (elapsed >= AUTO_PULL_HOLD) {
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
      const thetaFree = !state.headDragging;

      for (let i = 0; i < subSteps; i += 1) {
        if (!reduceMotion && thetaFree) {
          const angularAcceleration =
            -GRAVITY_OVER_LENGTH * Math.sin(state.theta) - SWING_DAMPING * state.omega;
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

        if (!reduceMotion) {
          const thetaDegrees = (state.theta * 180) / Math.PI;
          const swayTarget = -CORD_LAG_RATIO * thetaDegrees;
          const swayAcceleration =
            -CORD_SWAY_STIFFNESS * (state.sway - swayTarget) - CORD_SWAY_DAMPING * state.swayVel;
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

    /* ----------------------------- Render ---------------------------- */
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
        state.headDragging ||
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
    let rafId = 0;

    function frameLoop(now) {
      const dt = Math.min(0.034, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      updateAutoPull(now);
      if (dt > 0) stepPhysics(dt);

      if (needsRender || isMoving()) {
        render();
        needsRender = false;
      }

      rafId = requestAnimationFrame(frameLoop);
    }

    render();
    rafId = requestAnimationFrame(frameLoop);

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', fitLamp);
      if (typeof reduceMotionQuery.removeEventListener === 'function') {
        reduceMotionQuery.removeEventListener('change', onReduceMotionChange);
      }
      if (soundToggle) soundToggle.removeEventListener('click', onSoundClick);
      cordHit.removeEventListener('pointerdown', onCordPointerDown);
      cordHit.removeEventListener('pointermove', onCordPointerMove);
      cordHit.removeEventListener('pointerup', onCordPointerUp);
      cordHit.removeEventListener('pointercancel', onCordPointerCancel);
      cordHit.removeEventListener('lostpointercapture', onCordPointerCancel);
      cordHit.removeEventListener('contextmenu', onCordContextMenu);
      cordHit.removeEventListener('keydown', onCordKeyDown);
      svg.removeEventListener('pointerdown', onSvgPointerDown);
      svg.removeEventListener('pointermove', onSvgPointerMove);
      svg.removeEventListener('pointerup', onSvgPointerUp);
      svg.removeEventListener('pointercancel', onSvgPointerCancel);
      svg.removeEventListener('lostpointercapture', onSvgPointerCancel);
      svg.removeEventListener('contextmenu', onSvgContextMenu);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, []);

  return (
    <>
      <button className="sound-toggle" id="soundToggle" type="button" aria-pressed="false">
        <span className="sound-toggle__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M4 9.2v5.6h3.7l4.8 3.9V5.3L7.7 9.2H4Z" fill="currentColor" />
            <g className="sound-toggle__waves">
              <path d="M15.4 9.1a4.1 4.1 0 0 1 0 5.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M18 6.6a7.7 7.7 0 0 1 0 10.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </g>
            <g className="sound-toggle__mute">
              <path d="m16.2 9.4 5 5.2M21.2 9.4l-5 5.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </g>
          </svg>
        </span>
        <span className="sound-toggle__label" id="soundLabel">Sound off</span>
      </button>

      <div className="lamp-frame" id="lampFrame" ref={frameRef}>
        <div className="ambient ambient--halo" aria-hidden="true" />
        <div className="ambient ambient--floor" aria-hidden="true" />

        <svg
          className="lamp"
          id="lamp"
          ref={svgRef}
          viewBox="0 0 480 860"
          role="group"
          aria-labelledby="lampTitle lampDesc"
        >
          <title id="lampTitle">Golden pendulum lamp</title>
          <desc id="lampDesc">
            A dark rounded lampshade with a golden rim sits on a curved two-part arm above a round dark base.
            A golden cord with a circular ring handle hangs from the shade. Pull the cord or tap it to switch
            the light on or off. Drag the shade to swing the lamp.
          </desc>

          <defs>
            <filter id="blur2" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
            <filter id="blur3" x="-35%" y="-80%" width="170%" height="260%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
            <filter id="blur5" x="-35%" y="-60%" width="170%" height="220%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
            <filter id="blurRim" x="-35%" y="-170%" width="170%" height="440%">
              <feGaussianBlur stdDeviation="5.5" />
            </filter>
            <filter id="blurFloor" x="-30%" y="-140%" width="160%" height="380%">
              <feGaussianBlur stdDeviation="12" />
            </filter>
            <filter id="blurBeamHalo" x="-20%" y="-12%" width="140%" height="124%">
              <feGaussianBlur stdDeviation="12" />
            </filter>
            <filter id="blurBeamMain" x="-15%" y="-8%" width="130%" height="116%">
              <feGaussianBlur stdDeviation="3" />
            </filter>
            <filter id="blurBeamCore" x="-20%" y="-10%" width="140%" height="120%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <filter id="blurBloom" x="-40%" y="-70%" width="180%" height="240%">
              <feGaussianBlur stdDeviation="12" />
            </filter>
            <filter id="blurBaseShadow" x="-25%" y="-160%" width="150%" height="420%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
            <filter id="blurHandleShadow" x="-90%" y="-90%" width="280%" height="300%">
              <feGaussianBlur stdDeviation="3.4" />
            </filter>

            <radialGradient id="shadeFill" cx="34%" cy="18%" r="90%">
              <stop offset="0" stopColor="#585c55" />
              <stop offset="0.2" stopColor="#3d413c" />
              <stop offset="0.46" stopColor="#292d29" />
              <stop offset="0.74" stopColor="#1a1e1b" />
              <stop offset="1" stopColor="#101311" />
            </radialGradient>
            <radialGradient id="domeBounce" cx="50%" cy="78%" r="62%">
              <stop offset="0" stopColor="#ffc858" stopOpacity="0.5" />
              <stop offset="0.5" stopColor="#ffb43c" stopOpacity="0.18" />
              <stop offset="1" stopColor="#ffb43c" stopOpacity="0" />
            </radialGradient>
            <clipPath id="domeClip">
              <path d="M 126 132 C 130 62 172 18 238 18 C 304 18 346 62 350 132 A 112 27 0 0 0 126 132 Z" />
            </clipPath>

            <radialGradient id="undersideOff" cx="50%" cy="45%" r="62%">
              <stop offset="0" stopColor="#2b271d" />
              <stop offset="0.6" stopColor="#191712" />
              <stop offset="1" stopColor="#0d0e0c" />
            </radialGradient>
            <radialGradient id="undersideOn" cx="50%" cy="42%" r="64%">
              <stop offset="0" stopColor="#fff8dd" />
              <stop offset="0.28" stopColor="#ffea9e" />
              <stop offset="0.62" stopColor="#f6b840" />
              <stop offset="1" stopColor="#b06f1a" />
            </radialGradient>
            <radialGradient id="undersideHot" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#fffbe9" stopOpacity="1" />
              <stop offset="0.55" stopColor="#ffe287" stopOpacity="0.82" />
              <stop offset="1" stopColor="#f7b740" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="rimBase" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#796235" />
              <stop offset="0.38" stopColor="#c29a4f" />
              <stop offset="0.68" stopColor="#7d6436" />
              <stop offset="1" stopColor="#b68c43" />
            </linearGradient>
            <linearGradient id="rimGlow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff1bd" />
              <stop offset="0.28" stopColor="#ffd977" />
              <stop offset="0.55" stopColor="#f4b63e" />
              <stop offset="0.82" stopColor="#ffe194" />
              <stop offset="1" stopColor="#d89a34" />
            </linearGradient>
            <linearGradient id="goldRing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#9a7738" />
              <stop offset="0.28" stopColor="#f3d27f" />
              <stop offset="0.55" stopColor="#d2a34b" />
              <stop offset="0.82" stopColor="#8d6b31" />
              <stop offset="1" stopColor="#c89a47" />
            </linearGradient>
            <linearGradient id="goldRingHot" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0b8" />
              <stop offset="0.45" stopColor="#ffd36c" />
              <stop offset="1" stopColor="#ffecb0" />
            </linearGradient>

            <linearGradient id="armLower" gradientUnits="userSpaceOnUse" x1="170.1" y1="614.5" x2="181.9" y2="612.5">
              <stop offset="0" stopColor="#555951" />
              <stop offset="0.22" stopColor="#343833" />
              <stop offset="0.55" stopColor="#1c1f1c" />
              <stop offset="0.85" stopColor="#0e110f" />
              <stop offset="1" stopColor="#090b0a" />
            </linearGradient>
            <linearGradient id="armUpper" gradientUnits="userSpaceOnUse" x1="198.8" y1="294.2" x2="209.2" y2="298.8">
              <stop offset="0" stopColor="#555951" />
              <stop offset="0.22" stopColor="#343833" />
              <stop offset="0.55" stopColor="#1c1f1c" />
              <stop offset="0.85" stopColor="#0e110f" />
              <stop offset="1" stopColor="#090b0a" />
            </linearGradient>

            <radialGradient id="baseTop" cx="38%" cy="22%" r="85%">
              <stop offset="0" stopColor="#3e423c" />
              <stop offset="0.35" stopColor="#272b27" />
              <stop offset="0.72" stopColor="#191c1a" />
              <stop offset="1" stopColor="#0f1210" />
            </radialGradient>
            <linearGradient id="baseSide" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#090b0a" />
              <stop offset="0.45" stopColor="#171a18" />
              <stop offset="1" stopColor="#090b0a" />
            </linearGradient>

            <linearGradient id="beamHalo" gradientUnits="userSpaceOnUse" x1="0" y1="156" x2="0" y2="838">
              <stop offset="0" stopColor="#ffd05e" stopOpacity="0.46" />
              <stop offset="0.28" stopColor="#ffba40" stopOpacity="0.26" />
              <stop offset="0.62" stopColor="#f39d20" stopOpacity="0.12" />
              <stop offset="1" stopColor="#f39d20" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="beamMain" gradientUnits="userSpaceOnUse" x1="0" y1="158" x2="0" y2="824">
              <stop offset="0" stopColor="#ffe292" stopOpacity="0.86" />
              <stop offset="0.08" stopColor="#ffd25a" stopOpacity="0.74" />
              <stop offset="0.28" stopColor="#ffbc3f" stopOpacity="0.54" />
              <stop offset="0.58" stopColor="#f5a724" stopOpacity="0.33" />
              <stop offset="0.82" stopColor="#e8901a" stopOpacity="0.13" />
              <stop offset="0.96" stopColor="#e8901a" stopOpacity="0.03" />
              <stop offset="1" stopColor="#e8901a" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="beamCore" gradientUnits="userSpaceOnUse" x1="0" y1="156" x2="0" y2="802">
              <stop offset="0" stopColor="#fff3d0" stopOpacity="0.7" />
              <stop offset="0.12" stopColor="#ffe39a" stopOpacity="0.5" />
              <stop offset="0.36" stopColor="#ffc94f" stopOpacity="0.3" />
              <stop offset="0.68" stopColor="#ffb137" stopOpacity="0.12" />
              <stop offset="0.9" stopColor="#ffb137" stopOpacity="0.025" />
              <stop offset="1" stopColor="#ffb137" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="beamBloom" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#ffe39b" stopOpacity="0.75" />
              <stop offset="0.35" stopColor="#ffc652" stopOpacity="0.45" />
              <stop offset="0.65" stopColor="#ffb53a" stopOpacity="0.15" />
              <stop offset="1" stopColor="#ffb53a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="floorPool" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#ffd36c" stopOpacity="0.55" />
              <stop offset="0.38" stopColor="#f7b137" stopOpacity="0.33" />
              <stop offset="0.7" stopColor="#e9951e" stopOpacity="0.11" />
              <stop offset="1" stopColor="#e9951e" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="floorHot" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#ffe6a5" stopOpacity="0.55" />
              <stop offset="0.5" stopColor="#f7b238" stopOpacity="0.25" />
              <stop offset="1" stopColor="#f7b238" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g id="floorGlow" className="lamp-light floor-glow" transform="translate(0 0)" aria-hidden="true">
            <ellipse cx="232" cy="808" rx="224" ry="45" fill="url(#floorPool)" filter="url(#blurFloor)" />
            <ellipse cx="212" cy="802" rx="124" ry="26" fill="url(#floorHot)" filter="url(#blur5)" />
          </g>

          <g id="lightSwing" className="lamp-light beam-scene" transform="rotate(0 144 433)" aria-hidden="true">
            <path className="beam beam--halo" d="M 128 160 L 353 160 L 454 794 Q 340 836 240 836 Q 140 836 26 794 Z" fill="url(#beamHalo)" filter="url(#blurBeamHalo)" />
            <path className="beam beam--main" d="M 132 160 L 349 160 L 424 794 Q 326 824 240 824 Q 154 824 56 794 Z" fill="url(#beamMain)" filter="url(#blurBeamMain)" />
            <path className="beam beam--core" d="M 176 156 L 304 156 L 344 776 Q 294 800 240 800 Q 186 800 136 776 Z" fill="url(#beamCore)" filter="url(#blurBeamCore)" />
            <ellipse className="beam-bloom" cx="240" cy="178" rx="172" ry="82" fill="url(#beamBloom)" filter="url(#blurBloom)" />

            <g className="dust">
              {MOTES.map(([cx, cy, r, dur, delay, drift], index) => (
                <circle
                  key={index}
                  className="mote"
                  cx={cx}
                  cy={cy}
                  r={r}
                  style={{ '--dur': `${dur}s`, '--delay': `${delay}s`, '--drift': drift }}
                />
              ))}
            </g>
          </g>

          <g id="structure">
            <g id="base">
              <ellipse cx="204" cy="833" rx="134" ry="17" fill="#000" opacity="0.64" filter="url(#blurBaseShadow)" />
              <path d="M 84 798 L 84 814 A 120 25.5 0 0 0 324 814 L 324 798 Z" fill="url(#baseSide)" />
              <ellipse cx="204" cy="798" rx="120" ry="25.5" fill="url(#baseTop)" />
              <ellipse cx="204" cy="798" rx="120" ry="25.5" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.2" />
              <path d="M 104 784 A 120 25.5 0 0 1 306 784.6" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" strokeLinecap="round" />
              <g className="lamp-light">
                <ellipse cx="204" cy="794" rx="100" ry="18" fill="none" stroke="rgba(255,204,103,0.28)" strokeWidth="2" filter="url(#blur3)" />
              </g>
            </g>

            <g id="lowerArm">
              <line x1="207.5" y1="793" x2="144" y2="433" stroke="url(#armLower)" strokeWidth="11.8" strokeLinecap="round" />
              <line x1="204.2" y1="789" x2="140.7" y2="432.5" stroke="rgba(255,255,255,0.11)" strokeWidth="1.2" strokeLinecap="round" />
            </g>

            <g id="baseJoint">
              <ellipse cx="208" cy="793" rx="16.5" ry="5.8" fill="#0d100e" />
              <ellipse cx="208" cy="793" rx="16.5" ry="5.8" fill="none" stroke="url(#goldRing)" strokeWidth="3.4" />
              <g className="lamp-light">
                <ellipse cx="208" cy="793" rx="16.5" ry="5.8" fill="none" stroke="#ffd472" strokeWidth="2.1" />
              </g>
            </g>

            <g id="headSwing" transform="rotate(0 144 433)">
              <g id="upperArm">
                <line x1="144" y1="433" x2="264" y2="160" stroke="url(#armUpper)" strokeWidth="10.8" strokeLinecap="round" />
                <line x1="140.3" y1="431.5" x2="260.3" y2="158.5" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" strokeLinecap="round" />
              </g>

              <g id="elbowJoint">
                <circle cx="144" cy="433" r="15.6" fill="#0b0e0c" />
                <circle cx="144" cy="433" r="13.2" fill="none" stroke="url(#goldRing)" strokeWidth="4.8" />
                <g className="lamp-light">
                  <circle cx="144" cy="433" r="13.2" fill="none" stroke="url(#goldRingHot)" strokeWidth="2.3" />
                </g>
              </g>

              <g id="shade">
                <ellipse cx="238" cy="132" rx="107" ry="24" fill="url(#undersideOff)" />
                <g className="lamp-light">
                  <ellipse cx="238" cy="132" rx="107" ry="24" fill="url(#undersideOn)" />
                  <ellipse cx="238" cy="131" rx="72" ry="12.5" fill="url(#undersideHot)" filter="url(#blur2)" />
                </g>

                <path d="M 126 132 C 130 62 172 18 238 18 C 304 18 346 62 350 132 A 112 27 0 0 0 126 132 Z" fill="url(#shadeFill)" />
                <g className="lamp-light" clipPath="url(#domeClip)">
                  <ellipse cx="238" cy="132" rx="112" ry="30" fill="url(#domeBounce)" />
                </g>
                <path d="M 132 122 C 136 64 175 23 238 23 C 301 23 340 64 344 122" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.4" strokeLinecap="round" />

                <ellipse cx="238" cy="132" rx="112" ry="27" fill="none" stroke="url(#rimBase)" strokeWidth="4.8" />

                <g className="lamp-light">
                  <ellipse cx="238" cy="132" rx="112" ry="27" fill="none" stroke="#ffc24d" strokeWidth="11" opacity="0.82" filter="url(#blurRim)" />
                  <ellipse cx="238" cy="132" rx="112" ry="27" fill="none" stroke="url(#rimGlow)" strokeWidth="9.6" />
                  <path d="M 129.1 138 A 112 27 0 0 0 346.9 138" fill="none" stroke="#fff2be" strokeWidth="2.5" strokeLinecap="round" opacity="0.95" />
                  <path d="M 129.1 126 A 112 27 0 0 1 346.9 126" fill="none" stroke="rgba(255,240,190,0.45)" strokeWidth="1.2" strokeLinecap="round" />
                </g>
              </g>

              <g id="cordAssembly" transform="translate(307 151) rotate(0)">
                <circle cx="0" cy="1" r="3.4" fill="#0d0f0d" stroke="url(#goldRing)" strokeWidth="2.2" />
                <g className="cord-visual">
                  <line id="cordLine" className="cord-line" x1="0" y1="2" x2="0" y2="101" />
                  <line id="cordShine" className="cord-shine" x1="-0.7" y1="2.5" x2="-0.7" y2="100" />
                </g>

                <g id="cordHit" className="cord-hit" tabIndex="0" role="button" aria-label="Pull the cord to switch the light on">
                  <line id="cordHitLine" className="cord-hit__line" x1="0" y1="4" x2="0" y2="101" />
                  <circle id="cordHitRing" className="cord-hit__ring" cx="0" cy="101" r="34" />
                </g>

                <g id="cordHandle" className="cord-handle" transform="translate(0 101)" pointerEvents="none">
                  <circle cx="2" cy="4" r="19" fill="#000" opacity="0.5" filter="url(#blurHandleShadow)" />
                  <circle cx="0" cy="0" r="17.6" fill="#0b0d0b" />
                  <circle cx="0" cy="0" r="16" fill="none" stroke="url(#goldRing)" strokeWidth="6.2" />
                  <circle className="handle-hole" cx="0" cy="0" r="11.4" fill="#0a0c0a" />
                  <g className="lamp-light handle-lit">
                    <circle cx="0" cy="0" r="16" fill="none" stroke="#ffbf45" strokeWidth="9" opacity="0.7" filter="url(#blur5)" />
                    <circle cx="0" cy="0" r="16" fill="none" stroke="url(#goldRingHot)" strokeWidth="3.2" />
                    <circle cx="0" cy="0" r="16" fill="none" stroke="rgba(255,250,226,0.8)" strokeWidth="1.1" />
                  </g>
                  <path d="M -11.3 -11.3 A 16 16 0 0 1 4.2 -15.4" fill="none" stroke="#fff4c9" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
                  <path d="M 12.8 9.7 A 16 16 0 0 1 7.5 14.1" fill="none" stroke="#7d5c28" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
                  <circle className="handle-focus" cx="0" cy="0" r="28" fill="none" stroke="#ffe6a8" strokeWidth="1.5" strokeDasharray="3 5" strokeLinecap="round" />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <p className="sr-only" id="liveStatus" aria-live="polite">
        {on ? 'Light switched on' : 'Light switched off'}
      </p>
    </>
  );
}
