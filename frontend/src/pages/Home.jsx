import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Lamp from '../lamp/Lamp.jsx';
import Crest from '../components/Crest.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';

export default function Home() {
  const [on, setOn] = useState(false);
  const { user, profile, isAdmin, signOut } = useAuth();

  useEffect(() => {
    const cordHit = document.getElementById('cordHit');
    if (!cordHit) return;
    cordHit.setAttribute(
      'aria-label',
      on ? 'Pull the cord to switch the light off' : 'Pull the cord to switch the light on'
    );
  }, [on]);

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <main className={`home experience ${on ? 'is-on' : 'is-off'}`} data-light={on ? 'on' : 'off'}>
      <header className="home__brand">
        <Crest className="home__crest" size={54} />
        <div>
          <p className="home__name">Ara University</p>
          <p className="home__motto">
            Knowledge <i aria-hidden="true" /> Integrity <i aria-hidden="true" /> Excellence
          </p>
        </div>
      </header>

      <div className="home__body">
        <section className="stage" id="stage" aria-label="Interactive golden pendant lamp">
          <Lamp onToggle={setOn} />
        </section>

        <section className="home__panel" aria-hidden={!on}>
          <div className="home__card">
            {user ? (
              <>
                <p className="home__card-eyebrow">
                  <span className="dot" aria-hidden="true" /> Welcome back
                </p>
                <h1 className="home__card-title">
                  Hello, {profile?.full_name ? profile.full_name.split(' ')[0] : 'Scholar'}
                </h1>
                <p className="home__card-text">
                  You are signed in{isAdmin ? ' as an administrator' : ' as a student'}. Continue to your
                  dashboard to manage your {isAdmin ? 'university' : 'academics, wallet and school fees'}.
                </p>
                <div className="home__actions">
                  <Link className="btn btn--gold btn--lg" to={isAdmin ? '/admin' : '/dashboard'}>
                    {isAdmin ? 'Open Admin Dashboard' : 'Open Student Dashboard'}
                  </Link>
                  <button className="btn btn--ghost btn--lg" type="button" onClick={handleSignOut}>
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="home__card-eyebrow">
                  <span className="dot" aria-hidden="true" /> Welcome
                </p>
                <h1 className="home__card-title">The Gold Standard of Learning</h1>
                <p className="home__card-text">
                  Your complete university portal. Register courses, fund your wallet, pay school fees, track
                  results and stay informed — all in one secure place.
                </p>
                <div className="home__actions">
                  <Link className="btn btn--gold btn--lg" to="/signin">
                    Sign In
                  </Link>
                  <Link className="btn btn--ghost btn--lg" to="/signup">
                    Create Account
                  </Link>
                </div>
              </>
            )}
            <p className="home__card-note">
              Secured by Supabase <span aria-hidden="true">·</span> Payments by Paystack
            </p>
          </div>
        </section>
      </div>

      <p className={`home__hint${on ? ' is-hidden' : ''}`} aria-hidden={on}>
        Switch on the light to enter.
      </p>

      <p className="sr-only" aria-live="polite">
        {on ? 'Light switched on' : 'Light switched off'}
      </p>

      <footer className="cue">
        <span className="cue__rule" aria-hidden="true" />
        <p className="cue__text">
          <span className="cue__tick" aria-hidden="true" />
          <span>Pull the cord or drag the lamp</span>
        </p>
        <span className="cue__rule" aria-hidden="true" />
      </footer>
    </main>
  );
}
