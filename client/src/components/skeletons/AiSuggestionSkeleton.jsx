import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

/**
 * Inline structural skeleton rendered inside the live AI Coach / transcript feed
 * while `ai:analyzing` is active. Matches the incoming grammar correction card layout.
 */
export default function AiSuggestionSkeleton({ originalText }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="rounded-2xl border border-[#DDD6FE] bg-white p-3.5 shadow-sm dark:border-[#6C63FF]/30 dark:bg-[#131A26] gpu-accelerated"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#6C63FF] dark:text-[#A5B4FC]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Analyzing...</span>
        </div>
        <motion.div
          animate={{ opacity: [0.45, 0.9, 0.45] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
          className="h-5 w-14 rounded-full bg-[#EEF2FF] dark:bg-[#6C63FF]/20"
        />
      </div>

      {originalText && (
        <p className="mt-2 truncate rounded-xl bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:bg-[#0B0F17] dark:text-slate-400">
          {originalText}
        </p>
      )}

      <motion.div
        animate={{ opacity: [0.45, 0.9, 0.45] }}
        transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
        className="mt-2.5 space-y-2 gpu-accelerated"
      >
        <div className="space-y-1.5 rounded-xl bg-[#DCFCE7]/70 p-2.5 dark:bg-[#4ADD82]/15">
          <div className="h-3 w-10/12 rounded-full bg-[#4ADD82]/45" />
        </div>
        <div className="h-2.5 w-2/3 rounded-full bg-slate-200 dark:bg-slate-700" />
      </motion.div>
    </motion.div>
  );
}
