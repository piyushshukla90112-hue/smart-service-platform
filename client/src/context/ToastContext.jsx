import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { registerApiErrorListener } from '../services/api';

const ToastContext = createContext();

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((toast) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    const newToast = {
      id,
      type: toast.type || 'info', // 'error' | 'success' | 'warning' | 'info'
      title: toast.title,
      message: toast.message || (typeof toast === 'string' ? toast : ''),
      duration: toast.duration || 5000,
    };

    setToasts((prev) => [newToast, ...prev.slice(0, 4)]); // Keep at most 5 toasts

    if (newToast.duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, newToast.duration);
    }
  }, [removeToast]);

  const showSuccess = useCallback((message, title = 'Success') => {
    addToast({ type: 'success', title, message });
  }, [addToast]);

  const showError = useCallback((message, title = 'Validation Error') => {
    addToast({ type: 'error', title, message });
  }, [addToast]);

  const showWarning = useCallback((message, title = 'Warning') => {
    addToast({ type: 'warning', title, message });
  }, [addToast]);

  const showInfo = useCallback((message, title = 'Notice') => {
    addToast({ type: 'info', title, message });
  }, [addToast]);

  useEffect(() => {
    return registerApiErrorListener((msg) => {
      addToast({ type: 'error', title: 'Request Error', message: msg });
    });
  }, [addToast]);

  return (
    <ToastContext.Provider
      value={{
        addToast,
        showSuccess,
        showError,
        showWarning,
        showInfo,
        removeToast,
      }}
    >
      {children}

      {/* Floating Toasts Container */}
      <div
        id="toast-container"
        className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-3 sm:px-0"
      >
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';
          const isWarning = toast.type === 'warning';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto p-4 rounded-2xl shadow-2xl border backdrop-blur-md transition-all duration-300 animate-slide-in flex items-start gap-3 ${
                isError
                  ? 'bg-rose-50/95 dark:bg-rose-950/95 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                  : isSuccess
                  ? 'bg-emerald-50/95 dark:bg-emerald-950/95 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                  : isWarning
                  ? 'bg-amber-50/95 dark:bg-amber-950/95 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                  : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
              }`}
            >
              <div
                className={`p-1.5 rounded-xl shrink-0 mt-0.5 ${
                  isError
                    ? 'bg-rose-500 text-white'
                    : isSuccess
                    ? 'bg-emerald-500 text-white'
                    : isWarning
                    ? 'bg-amber-500 text-white'
                    : 'bg-brand-500 text-white'
                }`}
              >
                {isError ? (
                  <AlertCircle className="w-4 h-4" />
                ) : isSuccess ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : isWarning ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <Info className="w-4 h-4" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                {toast.title && (
                  <h4 className="font-extrabold text-xs mb-0.5 leading-snug">
                    {toast.title}
                  </h4>
                )}
                <p className="text-xs leading-relaxed opacity-90 break-words">
                  {toast.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="p-1 rounded-lg opacity-60 hover:opacity-100 transition-opacity shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    // Fallback if rendered outside provider
    return {
      addToast: () => {},
      showSuccess: (m) => alert(m),
      showError: (m) => alert(m),
      showWarning: (m) => alert(m),
      showInfo: (m) => alert(m),
      removeToast: () => {},
    };
  }
  return context;
};
