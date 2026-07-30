import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
  exiting?: boolean;
  duration: number;
}

interface ToastContextValue {
  showToast: (type: ToastType, title: string, message?: string, duration?: number) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export const useToast = () => useContext(ToastContext);

const ARIA_ROLES: Record<ToastType, 'alert' | 'status'> = {
  success: 'status',
  error: 'alert',
  warning: 'alert',
  info: 'status',
};

// Clean SVG icons — no emoji
const ToastIcon: React.FC<{ type: ToastType }> = ({ type }) => {
  const style: React.CSSProperties = { display: 'block', flexShrink: 0 };

  if (type === 'success') return (
    <svg style={style} width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7.25" stroke="var(--green)" strokeWidth="1.5" />
      <path d="M5 8.2l2 2 4-4" stroke="var(--green)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  if (type === 'error') return (
    <svg style={style} width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7.25" stroke="var(--red)" strokeWidth="1.5" />
      <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="var(--red)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );

  if (type === 'warning') return (
    <svg style={style} width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M8 2L14.5 13.5H1.5L8 2z" stroke="var(--yellow)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 6.5v3" stroke="var(--yellow)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11" r="0.75" fill="var(--yellow)" />
    </svg>
  );

  // info
  return (
    <svg style={style} width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7.25" stroke="var(--primary)" strokeWidth="1.5" />
      <path d="M8 7v4" stroke="var(--primary)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="5" r="0.75" fill="var(--primary)" />
    </svg>
  );
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counterRef = useRef(0);

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, exiting: true } : t));
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 200);
  }, []);

  const showToast = useCallback((
    type: ToastType,
    title: string,
    message?: string,
    duration = 3500,
  ) => {
    setToasts(prev => {
      const isDuplicate = prev.some(
        t => !t.exiting && t.type === type && t.title === title && t.message === message
      );
      if (isDuplicate) return prev;

      const id = ++counterRef.current;
      setTimeout(() => removeToast(id), duration);
      return [...prev, { id, type, title, message, duration }];
    });
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-container" aria-live="polite" aria-atomic="false">
        {toasts.map(t => (
          <div
            key={t.id}
            role={ARIA_ROLES[t.type]}
            className={`toast toast-${t.type}${t.exiting ? ' toast-exit' : ''}`}
            onClick={() => removeToast(t.id)}
          >
            <span className="toast-icon" aria-hidden="true">
              <ToastIcon type={t.type} />
            </span>
            <div className="toast-body">
              <div className="toast-title">{t.title}</div>
              {t.message && <div className="toast-msg">{t.message}</div>}
            </div>
            <button
              className="toast-close"
              onClick={e => { e.stopPropagation(); removeToast(t.id); }}
              aria-label="Dismiss"
            >×</button>
            {!t.exiting && (
              <div
                className="toast-progress"
                style={{ animationDuration: `${t.duration}ms` }}
              />
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
