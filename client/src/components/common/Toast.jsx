import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, ExternalLink } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';

export const ToastNotification = () => {
  const { toastAlert, dismissToast } = useSocket();
  const navigate = useNavigate();

  if (!toastAlert) return null;

  const handleClick = () => {
    if (toastAlert.link) {
      navigate(toastAlert.link);
      dismissToast();
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`fixed bottom-6 right-6 z-50 max-w-sm w-full bg-white dark:bg-slate-900 border border-brand-500/40 rounded-2xl shadow-2xl p-4 transition-all duration-300 animate-bounce-subtle ${
        toastAlert.link ? 'cursor-pointer hover:border-brand-500' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 shrink-0">
          <Bell className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-1.5">
            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
              {toastAlert.title}
            </h4>
            {toastAlert.link && <ExternalLink className="w-3.5 h-3.5 text-brand-500 shrink-0" />}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            {toastAlert.message}
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            dismissToast();
          }}
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
