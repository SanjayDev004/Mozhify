import { useEffect, useState } from 'react';
import { Bot } from 'lucide-react';
import { AI_AVATAR, getAvatarById } from '../lib/avatar.js';

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-16 w-16 text-lg',
};

const getInitials = (name, fallbackLabel) => {
  const source = String(name || fallbackLabel || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

/**
 * Displays a preset DiceBear SVG avatar inside a circular frame with
 * a clean initials/SVG fallback if the image fails to load.
 */
export default function Avatar({
  avatarId,
  name,
  isAi = false,
  size = 'md',
  className = '',
}) {
  const preset =
    isAi || avatarId === AI_AVATAR.id ? AI_AVATAR : getAvatarById(avatarId);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [preset?.src]);

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const bgTone =
    isAi || preset.id === AI_AVATAR.id
      ? 'bg-[#DCFCE7] text-[#064E3B]'
      : 'bg-[#EEF2FF] text-[#6C63FF]';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold select-none ${sizeClass} ${bgTone} ${className}`}
    >
      {!imgFailed && preset?.src ? (
        <img
          src={preset.src}
          alt={name || preset.label}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : isAi || preset.id === AI_AVATAR.id ? (
        <Bot className="h-1/2 w-1/2" />
      ) : (
        <span>{getInitials(name, preset?.label)}</span>
      )}
    </span>
  );
}
