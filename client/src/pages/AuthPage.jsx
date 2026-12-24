import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Globe2, Lock, Mail, Sparkles, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { PROFICIENCY_LEVELS, SUGGESTED_TOPICS } from '../lib/constants.js';
import { consumePendingAction } from '../lib/pendingAction.js';

export default function AuthPage({ initialMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register } = useAuth();

  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [proficiencyLevel, setProficiencyLevel] = useState('Intermediate');
  const [topics, setTopics] = useState(['Daily Life', 'Job Interviews']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  const toggleTopic = (topic) => {
    setTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  };

  const handleTabSwitch = (nextMode) => {
    setMode(nextMode);
    setError('');
    navigate(nextMode === 'login' ? '/login' : '/signup', {
      replace: true,
      state: location.state,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({
          name,
          email,
          password,
          nativeLanguage,
          proficiencyLevel,
          topics,
        });
      }
      const nextRoute = consumePendingAction(location.state?.from);
      navigate(nextRoute || '/', { replace: true });
    } catch (err) {
      const detailMsg = err?.details?.[0]?.message;
      setError(detailMsg || err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className="grid w-full max-w-4xl overflow-hidden rounded-[30px] border border-[#E5E7EB] bg-white shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] lg:grid-cols-5 gpu-accelerated"
      >
        {/* Left brand panel */}
        <div className="flex flex-col justify-between border-b border-[#E5E7EB] bg-gradient-to-br from-[#F8F7FF] to-[#EDE9FE]/70 p-7 dark:border-[#1E293B] dark:from-[#161E2E] dark:to-[#1D1B38] lg:col-span-2 lg:border-b-0 lg:border-r">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#6C63FF] shadow-sm dark:bg-[#0B0F17] dark:text-[#A5B4FC]">
              <Sparkles className="h-3.5 w-3.5" />
              Mozhify AI
            </div>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-slate-100 sm:text-3xl">
              Speak English. Get live AI feedback.
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300">
              1-on-1 peer voice &amp; instant AI partner calls.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            {['WebRTC Audio', 'Live AI Coach', 'AI Demo'].map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-white px-3 py-1 text-xs font-semibold text-slate-700 dark:border-[#6C63FF]/30 dark:bg-[#0B0F17]/80 dark:text-slate-200"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#4ADD82]" />
                {pill}
              </span>
            ))}
          </div>
        </div>

        {/* Right auth form */}
        <div className="p-6 sm:p-8 lg:col-span-3">
          <div className="flex rounded-full border border-[#E5E7EB] bg-[#F8F9FF] p-1 dark:border-[#1E293B] dark:bg-[#0B0F17]">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Create Account' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSwitch(tab.id)}
                className={`flex-1 rounded-full py-2 text-sm font-bold transition-colors ${
                  mode === tab.id
                    ? 'bg-[#4ADD82] text-[#064E3B] shadow-sm'
                    : 'text-slate-500 hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Kumar"
                    className="w-full rounded-2xl border border-[#E5E7EB] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-2xl border border-[#E5E7EB] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full rounded-2xl border border-[#E5E7EB] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
                />
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Native Language
                    </label>
                    <div className="relative">
                      <Globe2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={nativeLanguage}
                        onChange={(e) => setNativeLanguage(e.target.value)}
                        placeholder="Tamil, Spanish..."
                        className="w-full rounded-2xl border border-[#E5E7EB] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      English Level
                    </label>
                    <select
                      value={proficiencyLevel}
                      onChange={(e) => setProficiencyLevel(e.target.value)}
                      className="w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100"
                    >
                      {PROFICIENCY_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Topics
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_TOPICS.map((topic) => {
                      const selected = topics.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => toggleTopic(topic)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                            selected
                              ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#DDD6FE] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40'
                              : 'border border-[#E5E7EB] bg-white text-slate-500 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-400 dark:hover:text-slate-100'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#4ADD82] px-5 py-3.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Enter Lobby'
                    : 'Create Account'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
