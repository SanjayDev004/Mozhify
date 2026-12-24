import { motion } from 'framer-motion';

/**
 * Structural skeleton for HistoryPage showing session card headers
 * and side-by-side Original -> Suggested Improvement sentence rows.
 */
export default function HistoryPageSkeleton({ count = 3 }) {
  return (
    <div className="space-y-3.5">
      {Array.from({ length: count }).map((_, idx) => (
        <motion.div
          key={idx}
          animate={{ opacity: [0.55, 1, 0.55] }}
          transition={{
            duration: 1.5,
            repeat: Infinity,
            delay: idx * 0.15,
            ease: 'easeInOut',
          }}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm dark:border-[#1E293B] dark:bg-[#131A26] gpu-accelerated"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EEF2FF] dark:bg-[#6C63FF]/20" />
              <div className="space-y-2">
                <div className="h-3.5 w-36 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="h-2.5 w-24 rounded-full bg-slate-200/80 dark:bg-slate-700/80" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-16 rounded-full bg-[#DCFCE7] dark:bg-[#4ADD82]/20" />
              <div className="h-6 w-6 rounded-full bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>

          {idx === 0 && (
            <div className="mt-4 grid gap-3 border-t border-[#E5E7EB] pt-4 dark:border-[#1E293B] md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-slate-50 p-3 dark:border-[#1E293B] dark:bg-[#0B0F17]">
                <div className="h-2.5 w-20 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="h-3.5 w-11/12 rounded-full bg-slate-200/80 dark:bg-slate-700/80" />
              </div>
              <div className="space-y-2 rounded-xl border border-[#4ADD82]/30 bg-[#DCFCE7]/50 p-3 dark:bg-[#4ADD82]/15">
                <div className="h-2.5 w-24 rounded-full bg-[#4ADD82]/50" />
                <div className="h-3.5 w-10/12 rounded-full bg-[#4ADD82]/35" />
              </div>
            </div>
          )}
        </motion.div>
      ))}
    </div>
  );
}
