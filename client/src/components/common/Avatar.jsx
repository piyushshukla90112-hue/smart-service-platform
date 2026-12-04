import React, { useState } from 'react';

const GRADIENT_PALETTES = [
  'from-indigo-600 to-violet-600 text-white',
  'from-brand-600 to-cyan-600 text-white',
  'from-emerald-600 to-teal-700 text-white',
  'from-rose-600 to-pink-600 text-white',
  'from-amber-600 to-orange-600 text-white',
  'from-purple-600 to-fuchsia-600 text-white',
  'from-sky-600 to-blue-700 text-white',
];

const getInitials = (name) => {
  if (!name || typeof name !== 'string') return '?';
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getPaletteIndex = (str) => {
  if (!str) return 0;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % GRADIENT_PALETTES.length;
};

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base font-bold',
  xl: 'w-16 h-16 text-xl font-extrabold',
  '2xl': 'w-24 h-24 text-3xl font-extrabold',
  '3xl': 'w-32 h-32 text-4xl font-extrabold',
};

export const Avatar = ({
  user,
  size = 'md',
  className = '',
  ring = true,
  zoom = 1,
  objectPosition = 'center',
}) => {
  const [failedUrl, setFailedUrl] = useState('');
  const avatarUrl = user?.avatar || (typeof user === 'string' ? user : '');
  const userName = user?.name || (typeof user === 'object' && user?.businessName) || '';
  const imgError = Boolean(avatarUrl) && failedUrl === avatarUrl;

  const initials = getInitials(userName || user?.email || '');
  const palette = GRADIENT_PALETTES[getPaletteIndex(userName || user?.email || 'user')];
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const ringClass = ring ? 'ring-2 ring-brand-500/20' : '';

  const isValidUrl =
    avatarUrl &&
    typeof avatarUrl === 'string' &&
    avatarUrl.trim().length > 0 &&
    avatarUrl.trim() !== 'null' &&
    avatarUrl.trim() !== 'undefined';

  if (isValidUrl && !imgError) {
    return (
      <div
        className={`${sizeClass} relative rounded-full overflow-hidden shrink-0 select-none bg-slate-100 dark:bg-slate-800 ${ringClass} ${className}`}
        title={userName || 'User'}
      >
        <img
          src={avatarUrl}
          alt={userName || 'User'}
          onError={() => setFailedUrl(avatarUrl)}
          className="w-full h-full max-w-full max-h-full object-cover object-center block"
          style={{
            objectPosition,
            transform: zoom !== 1 ? `scale(${zoom})` : undefined,
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-gradient-to-tr ${palette} flex items-center justify-center font-bold tracking-tight shrink-0 select-none shadow-sm ${ringClass} ${className}`}
      title={userName || 'User'}
    >
      <span>{initials}</span>
    </div>
  );
};
