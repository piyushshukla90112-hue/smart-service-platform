import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, Search } from 'lucide-react';
import { Button } from '../components/ui/Button';

export const NotFound = () => (
  <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
    <div className="max-w-md w-full text-center space-y-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 shadow-card">
      <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center">
        <Compass className="w-8 h-8" />
      </div>
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
          404 • Page Not Found
        </span>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          We couldn&apos;t find that page
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          The route you opened may have moved or does not exist. Explore our verified services or head back home.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/">
          <Button variant="outline">
            <Home className="w-4 h-4" /> Back Home
          </Button>
        </Link>
        <Link to="/services">
          <Button>
            <Search className="w-4 h-4" /> Browse Services
          </Button>
        </Link>
      </div>
    </div>
  </div>
);
