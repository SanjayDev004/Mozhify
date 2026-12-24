import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Flame, Plus, Save, Star } from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { AVATARS } from '../lib/avatar.js';
import { PROFICIENCY_LEVELS, SUGGESTED_TOPICS } from '../lib/constants.js';

const AVATAR_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
];

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();

  const [name, setName] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [proficiencyLevel, setProficiencyLevel] = useState('Beginner');
  const [avatar, setAvatar] = useState('avatar-m1');
  const [avatarFilter, setAvatarFilter] = useState('all');
  const [topics, setTopics] = useState([]);
  const [customTopic, setCustomTopic] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setNativeLanguage(user.nativeLanguage || '');
      setProficiencyLevel(user.proficiencyLevel || 'Beginner');
      setAvatar(user.avatar || 'avatar-m1');
      setTopics(Array.isArray(user.topics) ? user.topics : []);
    }
  }, [user]);

  const filteredAvatars = useMemo(() => {
    if (avatarFilter === 'all') return AVATARS;
    return AVATARS.filter((item) => item.category === avatarFilter);
  }, [avatarFilter]);

  const toggleTopic = (topic) => {
    setTopics((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  };

  const addCustomTopic = () => {
    const trimmed = customTopic.trim();
    if (!trimmed) return;
    if (!topics.includes(trimmed) && topics.length < 20) {
      setTopics((prev) => [...prev, trimmed]);
    }
    setCustomTopic('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSavedNotice(false);
    setSaving(true);

    try {
      await updateProfile({
        name,
        nativeLanguage,
        proficiencyLevel,
        avatar,
        topics,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      const detailMsg = err?.details?.[0]?.message;
      setError(detailMsg || err?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const allTopicChips = Array.from(new Set([...SUGGESTED_TOPICS, ...topics]));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 items-center justify-center px-4 py-3 sm:px-6 gpu-accelerated"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full space-y-4 rounded-[28px] border border-[#E5E7EB] bg-white p-5 shadow-card transition-colors dark:border-[#1E293B] dark:bg-[#131A26] sm:p-6"
      >
        {/* Compact Profile Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5 dark:border-[#1E293B]">
          <div className="flex items-center gap-3">
            <Avatar
              avatarId={avatar}
              name={name || user?.name}
              size="md"
              className="ring-2 ring-[#4ADD82] ring-offset-2 dark:ring-offset-[#131A26]"
            />
            <div>
              <h1 className="text-lg font-extrabold leading-tight text-[#0F172A] dark:text-slate-100 sm:text-xl">
                {user?.name || 'Profile'}
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {user?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savedNotice && (
              <motion.span
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#064E3B] dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]"
              >
                <Check className="h-3.5 w-3.5" />
                Saved
              </motion.span>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#4ADD82]/40 bg-[#DCFCE7]/60 px-3 py-1.5 text-xs font-bold text-[#064E3B] dark:border-[#4ADD82]/30 dark:bg-[#4ADD82]/15 dark:text-[#4ADD82]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {user?.currentStreak ?? 0}d streak ·{' '}
                {user?.totalSpeakingMinutes ?? 0}m
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#EEF2FF] px-3.5 py-1.5 text-xs font-bold text-[#6C63FF] dark:border-[#6C63FF]/30 dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]">
              <Star className="h-3.5 w-3.5 fill-[#4ADD82] text-[#4ADD82]" />
              <span>
                {user?.ratingCount > 0
                  ? `${Number(user.ratingAvg).toFixed(2)} · ${user.ratingCount}`
                  : 'New'}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Preset Avatar Picker */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Avatar
            </label>
            <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F8F9FF] p-0.5 dark:border-[#1E293B] dark:bg-[#0B0F17]">
              {AVATAR_FILTERS.map((filter) => {
                const active = avatarFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setAvatarFilter(filter.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#DDD6FE] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40'
                        : 'text-slate-500 hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {filteredAvatars.map((item) => {
              const selected = avatar === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvatar(item.id)}
                  aria-label={`Select ${item.label} avatar`}
                  aria-pressed={selected}
                  className="group flex flex-col items-center gap-1 rounded-xl py-0.5 focus:outline-none"
                >
                  <span
                    className={`relative rounded-full transition-transform duration-150 group-hover:scale-105 ${
                      selected
                        ? 'ring-2 ring-[#4ADD82] ring-offset-2 dark:ring-offset-[#131A26]'
                        : 'ring-1 ring-[#E5E7EB] dark:ring-[#1E293B]'
                    }`}
                  >
                    <Avatar avatarId={item.id} name={item.label} size="md" />
                    {selected && (
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#4ADD82] text-[#064E3B] ring-2 ring-white dark:ring-[#131A26]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      selected
                        ? 'text-[#064E3B] dark:text-[#4ADD82]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Name & Native Language */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
              Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
              Native Language
            </label>
            <input
              type="text"
              maxLength={60}
              value={nativeLanguage}
              onChange={(e) => setNativeLanguage(e.target.value)}
              placeholder="Hindi, Tamil, Spanish..."
              className="w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder-slate-400 outline-none transition-colors focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
            />
          </div>
        </div>

        {/* Proficiency Level */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
            Level
          </label>
          <div className="grid grid-cols-3 gap-2">
            {PROFICIENCY_LEVELS.map((level) => {
              const active = proficiencyLevel === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setProficiencyLevel(level)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#6C63FF] bg-[#EEF2FF] text-[#6C63FF] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC]'
                      : 'border-[#E5E7EB] bg-white text-slate-500 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>

        {/* Topics + Custom Topic */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
            Topics ({topics.length}/20)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {allTopicChips.map((topic) => {
              const active = topics.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => toggleTopic(topic)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#EEF2FF] text-[#6C63FF] ring-1 ring-[#DDD6FE] dark:bg-[#6C63FF]/20 dark:text-[#A5B4FC] dark:ring-[#6C63FF]/40'
                      : 'border border-[#E5E7EB] bg-white text-slate-500 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              maxLength={40}
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTopic();
                }
              }}
              placeholder="Add topic..."
              className="flex-1 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs text-[#0F172A] placeholder-slate-400 outline-none focus:border-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder-slate-500"
            />
            <button
              type="button"
              onClick={addCustomTopic}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F8F9FF] px-3.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-[#EEF2FF] hover:text-[#6C63FF] dark:border-[#1E293B] dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:bg-[#6C63FF]/20 dark:hover:text-[#A5B4FC]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        {/* Save Action */}
        <div className="flex justify-end border-t border-[#E5E7EB] pt-3.5 dark:border-[#1E293B]">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#4ADD82] px-6 py-2.5 text-sm font-extrabold text-[#064E3B] shadow-pill transition-colors hover:bg-[#38CC70] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
