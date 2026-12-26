import { useEffect, useState } from 'react';

/* Animated logo intro shown on every full page load, before the lamp appears. */
export default function Splash() {
  const [phase, setPhase] = useState('in');

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hold = reduce ? 900 : 2300;
    const fade = reduce ? 200 : 450;
    const outTimer = setTimeout(() => setPhase('out'), hold);
    const goneTimer = setTimeout(() => setPhase('gone'), hold + fade);
    return () => {
      clearTimeout(outTimer);
      clearTimeout(goneTimer);
    };
  }, []);

  if (phase === 'gone') return null;

  const skip = () => setPhase('out');

  return (
    <div
      className={`splash${phase === 'out' ? ' is-out' : ''}`}
      role="status"
      aria-label="Ara University is loading"
      onClick={skip}
    >
      <div className="splash__glow" aria-hidden="true" />
      <div className="splash__mark">
        <span className="splash__ring" aria-hidden="true" />
        <img className="splash__logo" src="/logo.svg" alt="Ara University logo" draggable={false} />
      </div>
      <p className="splash__name">Ara University</p>
      <p className="splash__motto">
        Knowledge <i aria-hidden="true" /> Integrity <i aria-hidden="true" /> Excellence
      </p>
      <div className="splash__bar" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
