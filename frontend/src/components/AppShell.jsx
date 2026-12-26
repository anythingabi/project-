import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Crest from './Crest.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useQuery } from '../lib/hooks.js';
import { supabase } from '../lib/supabase.js';

function AppShell({ links, portalName, homeLink }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const initials = (profile?.full_name || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return (
    <div className={`shell${open ? ' shell--open' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <Link to={homeLink} className="sidebar__brand">
          <Crest size={38} />
          <span>
            <span className="sidebar__name">Aurelia</span>
            <span className="sidebar__portal">{portalName}</span>
          </span>
        </Link>

        <nav className="nav">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `nav__link${isActive ? ' is-active' : ''}`}
            >
              <span className="nav__dot" aria-hidden="true" />
              <span className="nav__label">{link.label}</span>
              {link.badge ? <span className="nav__badge">{link.badge}</span> : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__foot">
          <div className="sidebar__user">
            <span className="avatar" aria-hidden="true">
              {initials || 'A'}
            </span>
            <div>
              <strong>{profile?.full_name || 'Account'}</strong>
              <span>{profile?.email || ''}</span>
            </div>
          </div>
          <button className="btn btn--ghost btn--sm btn--block" type="button" onClick={handleSignOut}>
            Sign Out
          </button>
        </div>
      </aside>

      <button
        className="sidebar-scrim"
        type="button"
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={() => setOpen(false)}
      />

      <div className="shell__main">
        <header className="topbar">
          <button
            className="topbar__menu"
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>
          <Link to={homeLink} className="topbar__brand">
            <Crest size={28} />
            <span>Aurelia {portalName}</span>
          </Link>
          <Link to="/" className="topbar__home">
            Lamp
          </Link>
        </header>
        <div className="shell__content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function StudentLayout() {
  const { student } = useAuth();
  const location = useLocation();

  const { data: unread } = useQuery(async () => {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false);
    if (error) return 0;
    return count || 0;
  }, [location.pathname]);

  const links = [
    { to: '/dashboard', end: true, label: 'Overview' },
    { to: '/dashboard/profile', label: 'My Profile' },
    { to: '/dashboard/wallet', label: 'Wallet' },
    { to: '/dashboard/fees', label: 'School Fees' },
    { to: '/dashboard/courses', label: 'Courses' },
    { to: '/dashboard/results', label: 'Results' },
    { to: '/dashboard/payments', label: 'Payments' },
    { to: '/dashboard/notifications', label: 'Notifications', badge: unread || undefined },
    { to: '/dashboard/calendar', label: 'Academic Calendar' },
    { to: '/dashboard/support', label: 'Support' },
    { to: '/dashboard/settings', label: 'Settings' },
  ];

  return (
    <AppShell
      links={links}
      portalName="Student Portal"
      homeLink="/dashboard"
    />
  );
}

export function AdminLayout() {
  const links = [
    { to: '/admin', end: true, label: 'Overview' },
    { to: '/admin/students', label: 'Students' },
    { to: '/admin/faculties', label: 'Faculties' },
    { to: '/admin/departments', label: 'Departments' },
    { to: '/admin/programmes', label: 'Programmes' },
    { to: '/admin/courses', label: 'Courses' },
    { to: '/admin/sessions', label: 'Sessions & Semesters' },
    { to: '/admin/fees', label: 'School Fees' },
    { to: '/admin/payments', label: 'Payments' },
    { to: '/admin/wallets', label: 'Wallets' },
    { to: '/admin/results', label: 'Results' },
    { to: '/admin/announcements', label: 'Announcements' },
    { to: '/admin/notifications', label: 'Notifications' },
    { to: '/admin/reports', label: 'Reports & Analytics' },
  ];

  return <AppShell links={links} portalName="Admin Console" homeLink="/admin" />;
}
