import React from 'react';

export const Card = ({ children, className = '', hover = false, ...props }) => (
  <div
    className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-card ${
      hover ? 'hover:shadow-card-hover hover:border-brand-300 dark:hover:border-brand-700 transition-all duration-200' : ''
    } ${className}`}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-b border-slate-100 dark:border-slate-800 ${className}`}>
    {children}
  </div>
);

export const CardContent = ({ children, className = '' }) => (
  <div className={`p-6 ${className}`}>{children}</div>
);

export const CardFooter = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-t border-slate-100 dark:border-slate-800 ${className}`}>
    {children}
  </div>
);
