import { useMemo } from 'react';
import { computeWordDiff } from '../lib/wordDiff.js';

/**
 * Renders word-level red/green mistake highlighting across three modes:
 * - "inline": shows wrong/removed words struck through in red + fixed words in green
 * - "original": shows original sentence with wrong/removed words highlighted in red
 * - "improved": shows corrected sentence with added/fixed words highlighted in mint green
 */
export default function DiffSentence({
  originalText = '',
  correctedText = '',
  mode = 'inline',
  className = '',
}) {
  const ops = useMemo(
    () => computeWordDiff(originalText, correctedText),
    [originalText, correctedText]
  );

  if (mode === 'original') {
    const tokens = ops.filter((op) => op.type !== 'added');
    return (
      <p className={`text-sm leading-relaxed text-[#0F172A] dark:text-slate-100 ${className}`}>
        {tokens.map((op, idx) => (
          <span key={idx}>
            {idx > 0 ? ' ' : ''}
            {op.type === 'removed' ? (
              <span className="rounded bg-red-50 px-1 font-medium text-red-600 dark:bg-red-500/15 dark:text-red-400">
                {op.original}
              </span>
            ) : (
              <span>{op.original}</span>
            )}
          </span>
        ))}
      </p>
    );
  }

  if (mode === 'improved') {
    const tokens = ops.filter((op) => op.type !== 'removed');
    return (
      <p className={`text-sm leading-relaxed text-[#0F172A] dark:text-slate-100 ${className}`}>
        {tokens.map((op, idx) => (
          <span key={idx}>
            {idx > 0 ? ' ' : ''}
            {op.type === 'added' ? (
              <span className="rounded bg-[#4ADD82]/25 px-1 font-semibold text-emerald-900 dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                {op.improved}
              </span>
            ) : (
              <span>{op.improved}</span>
            )}
          </span>
        ))}
      </p>
    );
  }

  // mode === 'inline'
  return (
    <p className={`text-sm leading-relaxed text-[#0F172A] dark:text-slate-100 ${className}`}>
      {ops.map((op, idx) => {
        const prefix = idx > 0 ? ' ' : '';
        if (op.type === 'removed') {
          return (
            <span key={idx}>
              {prefix}
              <span className="rounded bg-red-50 px-1 text-red-600 line-through dark:bg-red-500/15 dark:text-red-400">
                {op.original}
              </span>
            </span>
          );
        }
        if (op.type === 'added') {
          return (
            <span key={idx}>
              {prefix}
              <span className="rounded bg-[#4ADD82]/20 px-1 font-semibold text-emerald-900 dark:bg-[#4ADD82]/20 dark:text-[#4ADD82]">
                {op.improved}
              </span>
            </span>
          );
        }
        return (
          <span key={idx}>
            {prefix}
            {op.improved}
          </span>
        );
      })}
    </p>
  );
}
