import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Sparkles, X } from 'lucide-react';
import { authApi } from '../lib/api.js';

const COOLDOWN_MS = 15000;

export default function CooldownAdModal({ isOpen, onComplete, onClose }) {
  const [remainingMs, setRemainingMs] = useState(COOLDOWN_MS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;

    setError('');
    setRemainingMs(COOLDOWN_MS);
    const startedAt = Date.now();

    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const next = Math.max(0, COOLDOWN_MS - elapsed);
      setRemainingMs(next);
      if (next === 0) {
        clearInterval(timer);
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = Math.min(1, Math.max(0, (COOLDOWN_MS - remainingMs) / COOLDOWN_MS));
  const canContinue = remainingMs === 0 && !submitting;

  const handleContinue = async () => {
    if (!canContinue) return;
    setError('');
    setSubmitting(true);
    try {
      await authApi.completeAdGate();
      await onComplete?.();
    } catch (err) {
      setError(err?.message || 'Could not reset cooldown.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="w-full max-w-md rounded-[28px] border border-[#E5E7EB] bg-white p-6 shadow-card dark:border-[#1E293B] dark:bg-[#131A26] sm:p-7 gpu-accelerated"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-slate-100">
                Quick Cooldown
              </h3>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                15s pause after early hang-ups
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cooldown modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Short English Learning Tip / Sponsor Card */}
        <div className="mt-5 rounded-2xl border border-[#DDD6FE] bg-[#F8F9FF] p-4 dark:border-[#6C63FF]/30 dark:bg-[#0B0F17]">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
            <Sparkles className="h-3 w-3" />
            Speaking Tip · Free Tier
          </div>
          <p className="mt-2.5 text-sm font-semibold leading-relaxed text-[#0F172A] dark:text-slate-100">
            Give each partner at least 15 seconds to say hello—warm openings build real conversational confidence.
          </p>
        </div>

        {/* 15-second #4ADD82 GPU-composited progress bar */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>Cooldown progress</span>
            <span className="font-mono text-[#064E3B] dark:text-[#4ADD82]">{secondsLeft}s</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF2FF] dark:bg-[#0B0F17]">
            <div
              style={{ transform: `scaleX(${progress})` }}
              className="h-full w-full origin-left rounded-full bg-[#4ADD82] transition-transform duration-100 ease-linear gpu-accelerated"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={!canContinue}
          onClick={handleContinue}
          className="mt-6 w-full rounded-full bg-[#4ADD82] px-6 py-3.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
        >
          {submitting
            ? 'Unlocking...'
            : remainingMs > 0
              ? `Continue (${secondsLeft}s)`
              : 'Continue'}
        </button>
      </motion.div>
    </div>
  );
}
