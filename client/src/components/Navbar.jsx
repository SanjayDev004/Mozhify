import { Clock, Home, LogIn, LogOut, Moon, Radio, Sparkles, Sun, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import Avatar from './Avatar.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const isInCall = location.pathname.startsWith('/call');
  const isDark = theme === 'dark';

  const navItems = [
    {
      to: '/',
      label: 'Home',
      icon: Home,
      isActive: (path) => path === '/' || path.startsWith('/lobby'),
    },
    ...(isInCall && user
      ? [
          {
            to: '/call',
            label: 'Call',
            icon: Radio,
            live: true,
            isActive: (path) => path.startsWith('/call'),
          },
        ]
      : []),
    {
      to: '/history',
      label: 'History',
      icon: Clock,
      isActive: (path) => path.startsWith('/history'),
    },
    {
      to: '/profile',
      label: 'Profile',
      icon: User,
      isProfile: true,
      isActive: (path) => path.startsWith('/profile'),
    },
  ];

  return (
    <header className="sticky top-3 z-40 shrink-0 px-4 pt-3">
      <div className="mx-auto flex w-fit max-w-full items-center gap-1.5 rounded-[28px] border border-[#E5E7EB] bg-white/95 px-2.5 py-1.5 shadow-pill backdrop-blur-md transition-colors dark:border-[#1E293B] dark:bg-[#131A26]/90 sm:gap-2 sm:px-3.5 sm:py-2">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-full pr-1 text-[#0F172A] transition-opacity hover:opacity-85 dark:text-slate-100"
          aria-label="Mozhify Home"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="hidden text-sm font-bold tracking-tight md:inline">
            Mozhify
          </span>
        </Link>

        <span
          aria-hidden="true"
          className="mx-0.5 hidden h-5 w-px bg-[#E5E7EB] dark:bg-[#1E293B] sm:inline-block"
        />

        <nav className="flex items-center gap-1">
          {navItems.map(({ to, label, icon: Icon, live, isProfile, isActive }) => {
            const active = isActive(location.pathname);
            return (
              <Link
                key={to}
                to={to}
                className={`relative flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-colors sm:px-3.5 sm:text-sm ${
                  active
                    ? 'bg-[#4ADD82] text-[#064E3B] shadow-sm'
                    : 'text-slate-600 hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:text-slate-300 dark:hover:bg-[#6C63FF]/15 dark:hover:text-[#A5B4FC]'
                }`}
              >
                {isProfile && user ? (
                  <Avatar
                    avatarId={user.avatar}
                    name={user.name}
                    size="xs"
                    className="ring-1 ring-black/10 dark:ring-white/20"
                  />
                ) : (
                  <Icon className="h-4 w-4 shrink-0" />
                )}
                <span className="hidden sm:inline">{label}</span>
                {live && (
                  <span className="h-2 w-2 rounded-full bg-[#064E3B] ring-2 ring-white/70" />
                )}
              </Link>
            );
          })}
        </nav>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#E5E7EB] dark:bg-[#1E293B]"
        />

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {user ? (
          <button
            type="button"
            onClick={logout}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-[#EDE9FE] hover:text-[#6C63FF] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3.5 py-2 text-xs font-bold text-[#6C63FF] transition-colors hover:bg-[#6C63FF] hover:text-white dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:hover:bg-[#6C63FF] dark:hover:text-white sm:text-sm"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign in</span>
          </Link>
        )}
      </div>
    </header>
  );
}
