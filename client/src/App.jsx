import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import TopProgressBar from './components/TopProgressBar.jsx';
import HistoryPageSkeleton from './components/skeletons/HistoryPageSkeleton.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import {
  consumePendingAction,
  savePendingAction,
} from './lib/pendingAction.js';
import AuthPage from './pages/AuthPage.jsx';
import CallRoomPage from './pages/CallRoomPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import LobbyPage from './pages/LobbyPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

function HydrationSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div className="mx-auto h-14 w-80 rounded-full border border-[#E5E7EB] bg-white shadow-pill dark:border-[#1E293B] dark:bg-[#131A26]" />
      <HistoryPageSkeleton count={2} />
    </div>
  );
}

function RedirectToLogin({ from }) {
  useEffect(() => {
    savePendingAction(from);
  }, [from]);

  return <Navigate to="/login" state={{ from }} replace />;
}

function AuthenticatedRedirect({ fallbackFrom }) {
  const navigate = useNavigate();

  useEffect(() => {
    const target = consumePendingAction(fallbackFrom);
    navigate(target || '/', { replace: true });
  }, [fallbackFrom, navigate]);

  return <HydrationSkeleton />;
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <HydrationSkeleton />;
  if (!isAuthenticated) {
    const from = `${location.pathname}${location.search}`;
    return <RedirectToLogin from={from} />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <HydrationSkeleton />;
  if (isAuthenticated) {
    return <AuthenticatedRedirect fallbackFrom={location.state?.from} />;
  }
  return children;
}

function AppRoutes() {
  const location = useLocation();
  const isProfile = location.pathname.startsWith('/profile');
  const isCall = location.pathname.startsWith('/call');

  const shellHeightClass = isCall
    ? 'h-dvh overflow-hidden'
    : isProfile
      ? 'min-h-dvh lg:h-dvh lg:overflow-hidden'
      : 'min-h-dvh';

  return (
    <div
      className={`flex flex-col bg-gradient-to-br from-[#F8F9FF] to-[#F1F3FB] text-[#0F172A] transition-colors duration-200 dark:from-[#0B0F17] dark:to-[#101726] dark:text-slate-100 ${shellHeightClass}`}
    >
      <TopProgressBar />
      <Navbar />
      <main className="flex min-h-0 flex-1 flex-col">
        <Routes>
          <Route path="/" element={<LobbyPage />} />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <AuthPage initialMode="login" />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicOnlyRoute>
                <AuthPage initialMode="register" />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/auth"
            element={
              <PublicOnlyRoute>
                <AuthPage initialMode="login" />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/call"
            element={
              <ProtectedRoute>
                <CallRoomPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <HistoryPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
