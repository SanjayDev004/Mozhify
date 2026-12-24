import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BookmarkCheck,
  CheckCircle2,
  Flag,
  Lightbulb,
  MessageSquare,
  Save,
  Sparkles,
  Star,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ReportModal from '../components/ReportModal.jsx';
import { reviewsApi, sessionsApi } from '../lib/api.js';
import { REVIEW_TAGS } from '../lib/constants.js';
import { computeFluencySummary } from '../lib/fluency.js';

export default function PostCallReviewModal({
  summary,
  partnerProfile,
  currentUserId,
}) {
  const navigate = useNavigate();

  const turns = Array.isArray(summary?.turns) ? summary.turns : [];
  const mode = summary?.mode || 'random-peer';
  const durationSec = summary?.durationSec ?? 0;
  const topic = summary?.topic || 'General';
  const partnerId = summary?.partnerId ?? partnerProfile?._id ?? null;

  const {
    sentencesSpoken,
    correctionsCaught: aiCorrectionsCount,
    topFocusArea,
  } = computeFluencySummary(turns, currentUserId);

  const [savingConversation, setSavingConversation] = useState(false);
  const [savedSessionId, setSavedSessionId] = useState(null);
  const [saveError, setSaveError] = useState('');

  const [stars, setStars] = useState(5);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [selectedTags, setSelectedTags] = useState(['Helpful']);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [partnerReported, setPartnerReported] = useState(false);

  const isPeerReviewable = Boolean(mode === 'random-peer' && partnerId);

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSaveConversation = async () => {
    if (savedSessionId || savingConversation) return;
    setSaveError('');
    setSavingConversation(true);

    try {
      const data = await sessionsApi.save({
        topic,
        mode,
        durationSec,
        partnerId,
        turns,
      });
      setSavedSessionId(data.sessionId || 'saved');
    } catch (err) {
      setSaveError(err?.message || 'Could not save conversation.');
    } finally {
      setSavingConversation(false);
    }
  };

  const handleSubmitReview = async (event) => {
    event.preventDefault();
    if (!isPeerReviewable || reviewSubmitted || submittingReview) return;
    setReviewError('');
    setSubmittingReview(true);

    try {
      await reviewsApi.create({
        ...(savedSessionId && savedSessionId !== 'saved'
          ? { sessionId: savedSessionId }
          : {}),
        revieweeId: partnerId,
        stars,
        tags: selectedTags,
        comment: comment.trim(),
      });
      setReviewSubmitted(true);
    } catch (err) {
      setReviewError(err?.message || 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const displayStars = hoveredStar || stars;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 px-4 py-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="w-full max-w-lg rounded-[30px] border border-[#E5E7EB] bg-white p-6 shadow-card dark:border-[#1E293B] dark:bg-[#131A26] sm:p-8 gpu-accelerated"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#0F172A] dark:text-slate-100">
                Call Summary
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {partnerProfile?.name || 'Co-Learner'} · {topic} ·{' '}
                {Math.max(1, Math.round(durationSec / 60))} min
              </p>
            </div>
          </div>

          {isPeerReviewable && summary?.roomId && (
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              disabled={partnerReported}
              title={partnerReported ? 'Partner reported' : 'Report user'}
              aria-label="Report user"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                partnerReported
                  ? 'border-rose-200 bg-rose-50 text-rose-400 dark:border-rose-500/30 dark:bg-rose-500/10'
                  : 'border-[#E5E7EB] bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{partnerReported ? 'Reported' : 'Report'}</span>
            </button>
          )}
        </div>

        {/* Peer Review Form (only in random-peer mode) */}
        {isPeerReviewable && (
          <form
            onSubmit={handleSubmitReview}
            className="mt-5 space-y-3.5 rounded-2xl border border-[#E5E7EB] bg-[#F8F9FF] p-4 dark:border-[#1E293B] dark:bg-[#0B0F17]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rate Partner
              </span>
              {reviewSubmitted && (
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                  Submitted ✓
                </span>
              )}
            </div>

            {reviewError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {reviewError}
              </div>
            )}

            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => {
                const filled = value <= displayStars;
                return (
                  <motion.button
                    key={value}
                    type="button"
                    disabled={reviewSubmitted}
                    whileTap={{ scale: 0.9 }}
                    onMouseEnter={() => setHoveredStar(value)}
                    onMouseLeave={() => setHoveredStar(0)}
                    onClick={() => setStars(value)}
                    className="rounded-lg p-1 transition-transform hover:scale-110 disabled:cursor-default gpu-accelerated"
                    aria-label={`Rate ${value} stars`}
                  >
                    <Star
                      className={`h-7 w-7 transition-colors ${
                        filled
                          ? 'fill-[#4ADD82] text-[#4ADD82]'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </motion.button>
                );
              })}
              <span className="ml-2 text-sm font-extrabold text-[#0F172A] dark:text-slate-100">
                {stars}/5
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {REVIEW_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={reviewSubmitted}
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#DDD6FE] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40'
                        : 'border border-[#E5E7EB] bg-white text-slate-500 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-300 dark:hover:text-slate-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              maxLength={500}
              disabled={reviewSubmitted}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional note..."
              className="w-full rounded-2xl border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#0F172A] placeholder-slate-400 outline-none focus:border-[#6C63FF] disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#131A26] dark:text-slate-100 dark:placeholder-slate-500 sm:text-sm"
            />

            <button
              type="submit"
              disabled={submittingReview || reviewSubmitted}
              className="w-full rounded-full border border-[#DDD6FE] bg-[#EEF2FF] px-4 py-2 text-xs font-bold text-[#6C63FF] transition-colors hover:bg-[#EDE9FE] disabled:cursor-default disabled:opacity-60 dark:border-[#6C63FF]/30 dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:hover:bg-[#6C63FF]/30"
            >
              {reviewSubmitted
                ? 'Peer Rating Submitted ✓'
                : submittingReview
                  ? 'Submitting...'
                  : 'Submit Peer Rating'}
            </button>
          </form>
        )}

        {saveError && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {saveError}
          </div>
        )}

        {/* Fluency Score Card */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#EEF2FF] p-3 dark:border-[#6C63FF]/30 dark:bg-[#6C63FF]/15">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#6C63FF] dark:text-[#A5B4FC]">
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Sentences Spoken</span>
            </div>
            <p className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-slate-100">
              {sentencesSpoken}
            </p>
          </div>
          <div className="rounded-2xl border border-[#4ADD82]/40 bg-[#DCFCE7]/70 p-3 dark:border-[#4ADD82]/30 dark:bg-[#4ADD82]/15">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#064E3B] dark:text-[#4ADD82]">
              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Corrections Caught</span>
            </div>
            <p className="mt-1 text-xl font-extrabold text-[#064E3B] dark:text-[#4ADD82]">
              {aiCorrectionsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8F9FF] p-3 dark:border-[#1E293B] dark:bg-[#0B0F17]">
            <div className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#6C63FF] dark:text-[#A5B4FC]" />
              <span className="truncate">Top Focus Area</span>
            </div>
            <p className="mt-1 truncate text-base font-extrabold text-[#0F172A] dark:text-slate-100 sm:text-lg">
              {topFocusArea}
            </p>
          </div>
        </div>

        {/* Primary Explicit Save & Skip/Lobby Controls */}
        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={savingConversation || Boolean(savedSessionId)}
            onClick={handleSaveConversation}
            className={`flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-extrabold transition-all ${
              savedSessionId
                ? 'cursor-default border border-[#4ADD82] bg-[#DCFCE7] text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]'
                : 'bg-[#4ADD82] text-[#064E3B] shadow-pill hover:bg-[#38CC70] disabled:opacity-60'
            }`}
          >
            {savedSessionId ? (
              <>
                <BookmarkCheck className="h-4 w-4" />
                Saved to History ✓
              </>
            ) : savingConversation ? (
              <>
                <Save className="h-4 w-4" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Conversation to History
              </>
            )}
          </button>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate('/', { replace: true })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {savedSessionId ? 'Back to Lobby' : 'Skip / Back to Lobby'}
            </button>

            {savedSessionId && (
              <Link
                to="/history"
                className="inline-flex flex-1 items-center justify-center rounded-full border border-[#DDD6FE] bg-[#EEF2FF] px-4 py-2.5 text-xs font-bold text-[#6C63FF] transition-colors hover:bg-[#EDE9FE] dark:border-[#6C63FF]/30 dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:hover:bg-[#6C63FF]/30"
              >
                View History &rarr;
              </Link>
            )}
          </div>
        </div>
      </motion.div>

      <ReportModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        reportedUserId={partnerId}
        partnerName={partnerProfile?.name}
        roomId={summary?.roomId}
        onReported={() => setPartnerReported(true)}
      />
    </div>
  );
}
