import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Bot, Flame, ShieldAlert, Users } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import CooldownAdModal from '../components/CooldownAdModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { savePendingAction } from '../lib/pendingAction.js';
import { createCallSocket } from '../lib/socket.js';

const QUICK_TOPICS = ['Daily Life', 'Job Interviews', 'Free Talk'];

const formatBanRemaining = (untilIso) => {
  if (!untilIso) return '24 hours';
  const diffMs = new Date(untilIso).getTime() - Date.now();
  if (diffMs <= 0) return 'a moment';
  const hours = Math.ceil(diffMs / (60 * 60 * 1000));
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
};

export default function LobbyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { token, user, isAuthenticated, refreshUser } = useAuth();

  const [selectedTopic, setSelectedTopic] = useState(
    () => location.state?.topic || 'Daily Life'
  );
  const [checkingQueue, setCheckingQueue] = useState(false);
  const [adGateOpen, setAdGateOpen] = useState(false);
  const [banUntil, setBanUntil] = useState(null);

  useEffect(() => {
    refreshUser?.();
  }, []);

  useEffect(() => {
    const blocked = location.state?.queueBlocked;
    if (!blocked) return;

    if (blocked.type === 'ad_gate') {
      setAdGateOpen(true);
    } else if (blocked.type === 'banned') {
      setBanUntil(blocked.until || new Date(Date.now() + 86400000).toISOString());
    }
  }, [location.state]);

  useEffect(() => {
    if (
      user?.matchBanUntil &&
      new Date(user.matchBanUntil).getTime() > Date.now()
    ) {
      setBanUntil(user.matchBanUntil);
    } else if (banUntil && user && !user.matchBanUntil) {
      setBanUntil(null);
    }
  }, [user]);

  const navigateToPeerCall = (topic = selectedTopic) => {
    navigate(
      `/call?mode=random-peer&topic=${encodeURIComponent(topic)}`
    );
  };

  const startRandomMatch = () => {
    if (checkingQueue) return;

    const targetUrl = `/call?mode=random-peer&topic=${encodeURIComponent(selectedTopic)}`;
    if (!isAuthenticated || !token) {
      savePendingAction(targetUrl);
      navigate('/login', { state: { from: targetUrl } });
      return;
    }

    if (
      user?.matchBanUntil &&
      new Date(user.matchBanUntil).getTime() > Date.now()
    ) {
      setBanUntil(user.matchBanUntil);
      return;
    }
    if (user?.adGateRequired) {
      setAdGateOpen(true);
      return;
    }

    setCheckingQueue(true);
    const socket = createCallSocket(token);
    let settled = false;

    const cleanup = () => {
      socket.disconnect();
      setCheckingQueue(false);
    };

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      navigateToPeerCall();
    }, 3000);

    socket.on('queue:blocked', (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();

      if (payload?.type === 'ad_gate') {
        setAdGateOpen(true);
      } else if (payload?.type === 'banned') {
        setBanUntil(payload.until || new Date(Date.now() + 86400000).toISOString());
      }
    });

    socket.on('connect', () => {
      socket.emit('queue:check', {}, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        cleanup();

        if (res?.blocked) {
          if (res.type === 'ad_gate') {
            setAdGateOpen(true);
          } else if (res.type === 'banned') {
            setBanUntil(res.until || new Date(Date.now() + 86400000).toISOString());
          }
          return;
        }
        navigateToPeerCall();
      });
    });

    socket.on('connect_error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();
      navigateToPeerCall();
    });
  };

  const startAiPartner = () => {
    const targetUrl = `/call?mode=ai-demo&topic=${encodeURIComponent(selectedTopic)}`;
    if (!isAuthenticated || !token) {
      savePendingAction(targetUrl);
      navigate('/login', { state: { from: targetUrl } });
      return;
    }
    navigate(targetUrl);
  };

  const handleAdGateCompleted = async () => {
    setAdGateOpen(false);
    await refreshUser?.();
    navigateToPeerCall();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="mx-auto flex min-h-[calc(100vh-110px)] max-w-4xl flex-col items-center justify-center gap-6 px-4 py-12 sm:px-6 gpu-accelerated"
    >
      {banUntil && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex w-full max-w-3xl items-center gap-3 rounded-2xl border border-[#DDD6FE] bg-[#EEF2FF] px-5 py-3.5 text-xs font-semibold text-[#0F172A] dark:border-[#6C63FF]/30 dark:bg-[#131A26] dark:text-slate-100 sm:text-sm"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <p>
            Peer matching is paused for {formatBanRemaining(banUntil)} due to community reports. You can still practice anytime with{' '}
            <span className="font-extrabold text-[#064E3B] dark:text-[#4ADD82]">Talk with AI</span>.
          </p>
        </motion.div>
      )}

      <div className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-6 md:grid-cols-2">
        {/* Card 1: Find Partner */}
        <motion.div
          whileHover={{ y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="flex min-h-[360px] w-full flex-col justify-between rounded-[28px] border border-[#E5E7EB] bg-white p-8 shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] gpu-accelerated"
        >
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
              <Users className="h-6 w-6" />
            </div>

            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-slate-100">
              Find Partner
            </h2>

            <div className="mt-4 flex flex-wrap gap-2">
              {QUICK_TOPICS.map((topic) => {
                const active = selectedTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopic(topic)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#6C63FF]/30 dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/50'
                        : 'border border-[#E5E7EB] bg-white text-slate-500 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={checkingQueue}
            onClick={startRandomMatch}
            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#4ADD82] px-6 py-3.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70] disabled:opacity-60"
          >
            <span>{checkingQueue ? 'Checking...' : 'Find Partner'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.div>

        {/* Card 2: Talk with AI */}
        <motion.div
          whileHover={{ y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="flex min-h-[360px] w-full flex-col justify-between rounded-[28px] border border-[#E5E7EB] bg-white p-8 shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] gpu-accelerated"
        >
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#4ADD82]/15 text-[#064E3B] dark:bg-[#4ADD82]/15 dark:text-[#4ADD82]">
              <Bot className="h-6 w-6" />
            </div>

            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-slate-100">
              Talk with AI
            </h2>

            <p className="mt-2.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              Instant voice practice &amp; live corrections
            </p>
          </div>

          <button
            type="button"
            onClick={startAiPartner}
            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#4ADD82] px-6 py-3.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70]"
          >
            <span>Talk with AI</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.div>
      </div>

      {/* Compact Daily Speaking Streak & Total Minutes Pill */}
      {isAuthenticated && (
        <div className="mt-2 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DDD6FE] bg-[#EEF2FF]/80 px-4 py-1.5 text-xs font-bold text-[#0F172A] shadow-sm dark:border-[#6C63FF]/30 dark:bg-[#131A26] dark:text-slate-100">
            <Flame className="h-3.5 w-3.5 text-[#4ADD82]" aria-hidden="true" />
            <span>
              {user?.currentStreak ?? 0}-day streak ·{' '}
              {user?.totalSpeakingMinutes ?? 0} min
            </span>
          </div>
        </div>
      )}

      <CooldownAdModal
        isOpen={adGateOpen}
        onClose={() => setAdGateOpen(false)}
        onComplete={handleAdGateCompleted}
      />
    </motion.div>
  );
}
