import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Flag, X } from 'lucide-react';
import { reportsApi } from '../lib/api.js';

const REPORT_REASONS = ['Abusive Language', 'Spam / Troll', 'Inappropriate'];

export default function ReportModal({
  isOpen,
  onClose,
  reportedUserId,
  partnerName = 'Co-Learner',
  roomId,
  onReported,
}) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !reportedUserId || !roomId) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || submitted) return;
    setError('');
    setSubmitting(true);

    try {
      await reportsApi.create({
        reportedUserId,
        roomId,
        reason,
        details: details.trim(),
      });
      setSubmitted(true);
      onReported?.();
    } catch (err) {
      setError(err?.message || 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="w-full max-w-md rounded-[28px] border border-[#E5E7EB] bg-white p-6 shadow-card dark:border-[#1E293B] dark:bg-[#131A26] gpu-accelerated"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <Flag className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-slate-100">
                Report {partnerName}
              </h3>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Automated safety review
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                Report submitted
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Thank you for keeping practice safe.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full bg-[#4ADD82] px-5 py-2.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Reason
              </label>
              <div className="flex flex-wrap gap-2">
                {REPORT_REASONS.map((item) => {
                  const active = reason === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setReason(item)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#6C63FF]/30 dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]'
                          : 'border border-[#E5E7EB] bg-white text-slate-600 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:text-slate-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Details (optional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Brief context..."
                className="w-full rounded-2xl border border-[#E5E7EB] bg-white p-3 text-xs text-[#0F172A] placeholder-slate-400 outline-none focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500 sm:text-sm"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-[#EEF2FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-full bg-[#4ADD82] px-4 py-2.5 text-xs font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70] disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
