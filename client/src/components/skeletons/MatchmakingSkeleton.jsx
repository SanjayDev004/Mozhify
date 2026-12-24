import { motion } from 'framer-motion';
import { Bot, Users, X } from 'lucide-react';

/**
 * Minimal centered loading state displayed while matching with a peer or AI partner.
 * Uses only GPU-composited opacity/transform animations.
 */
export default function MatchmakingSkeleton({
  mode = 'random-peer',
  onCancel,
}) {
  const isAiDemo = mode === 'ai-demo';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="mx-auto flex w-full max-w-md flex-col items-center justify-center rounded-[30px] border border-[#E5E7EB] bg-white p-8 text-center shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] sm:p-10 gpu-accelerated"
    >
      {/* Pulsing #4ADD82 rings */}
      <div className="relative flex h-24 w-24 items-center justify-center">
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.9, 1.35, 0.9], opacity: [0.55, 0.12, 0.55] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full border-2 border-[#4ADD82] gpu-accelerated"
        />
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.95, 1.18, 0.95], opacity: [0.7, 0.25, 0.7] }}
          transition={{
            duration: 1.8,
            repeat: Infinity,
            delay: 0.3,
            ease: 'easeInOut',
          }}
          className="absolute inset-2 rounded-full bg-[#4ADD82]/20 gpu-accelerated"
        />
        <div
          className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-sm ${
            isAiDemo
              ? 'bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]'
              : 'bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]'
          }`}
        >
          {isAiDemo ? (
            <Bot className="h-6 w-6" />
          ) : (
            <Users className="h-6 w-6" />
          )}
        </div>
      </div>

      {/* Single short label + bouncing dots */}
      <div className="mt-7 flex items-center gap-2">
        <h2 className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-slate-100">
          {isAiDemo ? 'Connecting...' : 'Finding partner...'}
        </h2>
      </div>

      <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((dot) => (
          <motion.span
            key={dot}
            animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
            transition={{
              duration: 0.9,
              repeat: Infinity,
              delay: dot * 0.15,
              ease: 'easeInOut',
            }}
            className="h-2 w-2 rounded-full bg-[#4ADD82] gpu-accelerated"
          />
        ))}
      </div>

      {!isAiDemo && onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
      )}
    </motion.div>
  );
}
