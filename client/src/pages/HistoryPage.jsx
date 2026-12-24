import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  ChevronDown,
  Clock,
  Lightbulb,
  MessageSquare,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DiffSentence from '../components/DiffSentence.jsx';
import HistoryPageSkeleton from '../components/skeletons/HistoryPageSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { sessionsApi } from '../lib/api.js';

const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function HistoryPage() {
  const { user } = useAuth();

  const [sessions, setSessions] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expandedId, setExpandedId] = useState(null);
  const [detailsCache, setDetailsCache] = useState({});
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'suggestions'

  const loadPage = async (page = 1) => {
    setLoading(true);
    setError('');
    try {
      const data = await sessionsApi.history({ page, limit: 10 });
      setSessions(data.sessions || []);
      setPagination(
        data.pagination || {
          page,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        }
      );
    } catch (err) {
      setError(err?.message || 'Failed to load session history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPage(1);
  }, []);

  const toggleExpand = async (sessionId) => {
    if (expandedId === sessionId) {
      setExpandedId(null);
      return;
    }

    setExpandedId(sessionId);
    if (detailsCache[sessionId]) return;

    setLoadingDetailId(sessionId);
    try {
      const data = await sessionsApi.detail(sessionId);
      setDetailsCache((prev) => ({
        ...prev,
        [sessionId]: data,
      }));
    } catch (err) {
      setError(err?.message || 'Failed to load session transcript');
    } finally {
      setLoadingDetailId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="mx-auto max-w-5xl space-y-5 px-4 pt-6 sm:px-6 gpu-accelerated"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-extrabold text-[#0F172A] dark:text-slate-100 sm:text-2xl">
          Session History
        </h1>

        {/* Filter Toggle: All Sentences vs. AI Suggestions Only */}
        <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-white p-1 shadow-pill dark:border-[#1E293B] dark:bg-[#131A26]">
          {[
            { id: 'all', label: 'All Sentences' },
            { id: 'suggestions', label: 'AI Suggestions Only' },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilterMode(option.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                filterMode === option.id
                  ? 'bg-[#4ADD82] text-[#064E3B]'
                  : 'text-slate-500 hover:text-[#6C63FF] dark:text-slate-400 dark:hover:text-[#A5B4FC]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <HistoryPageSkeleton count={3} />
      ) : sessions.length === 0 ? (
        <div className="rounded-[28px] border border-[#E5E7EB] bg-white p-10 text-center shadow-card dark:border-[#1E293B] dark:bg-[#131A26]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-slate-100">
            No saved sessions
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Save a conversation after any call to see it here.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#4ADD82] px-6 py-3 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70]"
          >
            Go to Lobby
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {sessions.map((session) => {
            const isExpanded = expandedId === session._id;
            const detail = detailsCache[session._id];
            const isLoadingDetail = loadingDetailId === session._id;
            const peer = (session.participants || []).find(
              (p) => String(p._id) !== String(user?._id)
            );

            const turns = detail?.session?.turns || [];
            const visibleTurns =
              filterMode === 'suggestions'
                ? turns.filter((turn) => turn.aiFeedback?.hasMistake)
                : turns;

            return (
              <div
                key={session._id}
                className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm transition-colors hover:border-[#DDD6FE] dark:border-[#1E293B] dark:bg-[#131A26] dark:hover:border-[#6C63FF]/40"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(session._id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left sm:p-5"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        session.mode === 'ai-demo'
                          ? 'bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]'
                          : 'bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]'
                      }`}
                    >
                      {session.mode === 'ai-demo' ? (
                        <Bot className="h-5 w-5" />
                      ) : (
                        <Users className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 sm:text-base">
                        {session.topic || 'General'} ·{' '}
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {session.mode === 'ai-demo'
                            ? 'AI Partner'
                            : peer?.name || 'Peer'}
                        </span>
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>{formatDate(session.createdAt || session.startedAt)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {Math.max(1, Math.round((session.durationSec || 0) / 60))}m
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" />
                          {session.turnCount ?? 0}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                      {session.mistakeCount ?? 0} AI tips
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="border-t border-[#E5E7EB] bg-[#F8F9FF] px-4 py-4 dark:border-[#1E293B] dark:bg-[#0B0F17] sm:px-5 gpu-accelerated"
                    >
                      {isLoadingDetail ? (
                        <HistoryPageSkeleton count={1} />
                      ) : visibleTurns.length === 0 ? (
                        <p className="py-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                          {filterMode === 'suggestions'
                            ? 'No AI suggestions in this session.'
                            : 'No turns recorded.'}
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {visibleTurns.map((turn) => {
                            const hasMistake = turn.aiFeedback?.hasMistake;
                            const isAiTurn = turn.speakerId === null;

                            if (hasMistake) {
                              return (
                                <div
                                  key={turn.turnIndex}
                                  className="grid gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#131A26] md:grid-cols-2"
                                >
                                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FF] p-3 dark:border-[#1E293B] dark:bg-[#0B0F17]">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                      Original
                                    </span>
                                    <DiffSentence
                                      originalText={turn.originalText}
                                      correctedText={turn.aiFeedback?.correctedText}
                                      mode="original"
                                      className="mt-1"
                                    />
                                  </div>

                                  <div className="rounded-xl border border-[#4ADD82]/40 bg-white p-3 dark:border-[#4ADD82]/30 dark:bg-[#0B0F17]">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#4ADD82] px-2 py-0.5 text-[10px] font-extrabold text-[#064E3B]">
                                        <Lightbulb className="h-3 w-3" />
                                        Improved
                                      </span>
                                      <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold capitalize text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
                                        {turn.aiFeedback?.category || 'grammar'}
                                      </span>
                                    </div>
                                    <DiffSentence
                                      originalText={turn.originalText}
                                      correctedText={turn.aiFeedback?.correctedText}
                                      mode="improved"
                                      className="mt-1.5"
                                    />
                                    {turn.aiFeedback?.explanation && (
                                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                                        {turn.aiFeedback.explanation}
                                      </p>
                                    )}
                                    {turn.aiFeedback?.naturalVersion && (
                                      <p className="mt-2 rounded-lg bg-[#EEF2FF] px-2.5 py-1.5 text-xs text-[#0F172A] dark:bg-[#6C63FF]/15 dark:text-slate-100">
                                        <span className="font-bold text-[#6C63FF] dark:text-[#A5B4FC]">
                                          Natural:{' '}
                                        </span>
                                        {turn.aiFeedback.naturalVersion}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={turn.turnIndex}
                                className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#131A26]"
                              >
                                <span className="text-[11px] font-bold text-[#6C63FF] dark:text-[#A5B4FC]">
                                  {isAiTurn
                                    ? 'AI Partner'
                                    : String(turn.speakerId) === String(user?._id)
                                      ? 'You'
                                      : peer?.name || 'Partner'}
                                </span>
                                <p className="mt-0.5 text-sm text-[#0F172A] dark:text-slate-100">
                                  {turn.originalText}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() => loadPage(pagination.page - 1)}
                className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-[#EEF2FF] hover:text-[#6C63FF] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
              >
                Previous
              </button>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => loadPage(pagination.page + 1)}
                className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-[#EEF2FF] hover:text-[#6C63FF] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
