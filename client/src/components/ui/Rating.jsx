import React from 'react';
import { Star } from 'lucide-react';

export const Rating = ({ value = 5, count, size = 'sm', interactive = false, onChange }) => {
  const starSizes = {
    xs: 'w-3 h-3',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
  };
  const cls = starSizes[size] || starSizes.sm;

  if (interactive) {
    return (
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange?.(star)}
            aria-label={`Rate ${star} out of 5`}
            className="p-0.5 rounded transition-transform hover:scale-110"
          >
            <Star
              className={`${cls} ${
                star <= value
                  ? 'text-amber-400 fill-amber-400'
                  : 'text-slate-300 dark:text-slate-600'
              }`}
            />
          </button>
        ))}
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
      <Star className={`${cls} text-amber-400 fill-amber-400 shrink-0`} />
      <span>{Number(value || 0).toFixed(1)}</span>
      {count !== undefined && (
        <span className="text-slate-400 font-normal">({count})</span>
      )}
    </span>
  );
};
