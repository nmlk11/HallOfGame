import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Gamepad2,
  GitCommitHorizontal,
  LayoutDashboard,
  ListTodo,
  Menu,
  Moon,
  Settings2,
  Sun,
  Trophy,
} from 'lucide-react';

function getInitialTheme(): 'night' | 'winter' {
  const saved = localStorage.getItem('hog-theme');
  if (saved === 'winter' || saved === 'night') {
    document.documentElement.setAttribute('data-theme', saved);
    return saved;
  }
  document.documentElement.setAttribute('data-theme', 'night');
  return 'night';
}

export function Navbar() {
  const [theme, setTheme] = useState<'night' | 'winter'>(getInitialTheme);

  const toggleTheme = () => {
    const next = theme === 'night' ? 'winter' : 'night';
    setTheme(next);
    localStorage.setItem('hog-theme', next);
    document.documentElement.setAttribute('data-theme', next);
  };

  const navItems = [
    { to: '/timeline', label: 'Zeitstrahl', icon: GitCommitHorizontal, end: false },
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: false },
    { to: '/hall-of-fame', label: 'Hall of Fame', icon: Trophy, end: false },
    { to: '/backlog', label: 'Backlog', icon: ListTodo, end: false },
    { to: '/admin', label: 'Admin', icon: Settings2, end: false },
  ];

  return (
    <header className="sticky top-0 z-40 bg-base-100/90 backdrop-blur border-b border-base-300">
      <div className="navbar max-w-6xl mx-auto px-4">
        <div className="navbar-start">
          <div className="dropdown lg:hidden">
            <div tabIndex={0} role="button" className="btn btn-ghost btn-square" aria-label="Menü öffnen">
              <Menu className="w-5 h-5" />
            </div>
            <ul
              tabIndex={0}
              className="menu menu-sm dropdown-content bg-base-100 rounded-box z-50 mt-3 w-56 p-2 shadow-xl border border-base-300"
            >
              {navItems.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) => (isActive ? 'active font-semibold' : '')}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>

          <NavLink to="/timeline" className="btn btn-ghost px-2 text-lg font-bold tracking-tight gap-2">
            <span className="p-1.5 rounded-lg bg-primary/15 text-primary">
              <Gamepad2 className="w-5 h-5" />
            </span>
            <span>Hall of Game</span>
          </NavLink>
        </div>

        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal gap-1 px-1">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `gap-2 rounded-lg ${isActive ? 'bg-primary text-primary-content font-semibold' : ''}`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="navbar-end">
          <button
            type="button"
            onClick={toggleTheme}
            className="btn btn-ghost btn-sm btn-circle"
            title={theme === 'night' ? 'Zum hellen Theme wechseln' : 'Zum dunklen Theme wechseln'}
            aria-label="Theme umschalten"
          >
            {theme === 'night' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
