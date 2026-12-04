// Central Design System Tokens & Category Placeholders

export const themeTokens = {
  colors: {
    brand: {
      primary: '#4338ca',
      hover: '#3730a3',
      tint: '#eef2ff',
      accent: '#0891b2',
    },
    neutral: {
      bgLight: '#f8fafc',
      surfaceLight: '#ffffff',
      borderLight: '#e2e8f0',
      bgDark: '#020617',
      surfaceDark: '#0f172a',
      borderDark: '#1e293b',
    },
    status: {
      pending: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
      confirmed: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
      assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
      on_the_way: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
      arrived: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
      in_progress: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
      completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      cancelled: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      rejected: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      rescheduled: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
    },
  },
  typography: {
    display: 'font-display tracking-tight',
    h1: 'font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight',
    h2: 'font-display text-2xl sm:text-3xl font-bold tracking-tight',
    h3: 'font-display text-lg font-bold tracking-tight',
    body: 'font-sans text-sm text-slate-600 dark:text-slate-300 leading-relaxed',
    caption: 'font-sans text-xs text-slate-500 dark:text-slate-400',
  },
  spacing: {
    section: 'py-12 sm:py-16',
    container: 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8',
  },
  radius: {
    card: 'rounded-2xl',
    modal: 'rounded-3xl',
    button: 'rounded-xl',
    pill: 'rounded-full',
  },
  shadows: {
    card: 'shadow-card hover:shadow-card-hover transition-shadow duration-300',
    modal: 'shadow-modal',
  },
};

// Local verified category placeholders (never random unrelated photos)
export const CATEGORY_PLACEHOLDER_IMAGES = {
  'salon-wellness': '/uploads/seed/salon-wellness/haircut-1.jpg',
  'plumbing-repairs': '/uploads/seed/plumbing-repairs/tap-1.jpg',
  'home-cleaning': '/uploads/seed/home-cleaning/homeclean-1.jpg',
  'electrical-wiring': '/uploads/seed/electrical-wiring/ac-1.jpg',
  'tutoring-coaching': '/uploads/seed/tutoring-coaching/tutor-1.jpg',
  'appliance-repair': '/uploads/seed/appliance-repair/fridge-1.jpg',
  'automotive-carcare': '/uploads/seed/automotive-carcare/carwash-1.jpg',
  'car-wash': '/uploads/seed/automotive-carcare/carwash-2.jpg',
  'gardening-landscaping': '/uploads/seed/gardening-landscaping/balcony-1.jpg',
  'event-services': '/uploads/seed/event-services/photo-1.jpg',
  'pet-care': '/uploads/seed/pet-care/doggroom-1.jpg',
};

export const getCategoryPlaceholder = (categorySlug = '', categoryName = '', title = '') => {
  const slug = String(categorySlug).toLowerCase();
  if (CATEGORY_PLACEHOLDER_IMAGES[slug]) return CATEGORY_PLACEHOLDER_IMAGES[slug];

  const text = `${categoryName} ${slug} ${title}`.toLowerCase();
  if (/car|auto|wash|ceramic|oil/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['automotive-carcare'];
  if (/dog|puppy|pet|groom/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['pet-care'];
  if (/plumb|tap|geyser|drain|leak/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['plumbing-repairs'];
  if (/salon|hair|massage|facial|spa/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['salon-wellness'];
  if (/ac|electric|wiring|ev/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['electrical-wiring'];
  if (/fridge|washing|tv|appliance/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['appliance-repair'];
  if (/garden|lawn|irrigation|plant/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['gardening-landscaping'];
  if (/event|dj|photo|balloon|party/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['event-services'];
  if (/tutor|math|yoga|fitness|guitar/.test(text)) return CATEGORY_PLACEHOLDER_IMAGES['tutoring-coaching'];
  return CATEGORY_PLACEHOLDER_IMAGES['home-cleaning'];
};
