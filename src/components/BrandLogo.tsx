import { AlertTriangle, CheckCircle2, X, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const GTI_LOGO_URL = '/assets/gti-logo.png';

export function GlobalWatermark({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[1] flex items-center justify-center overflow-hidden select-none ${className}`}
    >
      <img
        src={GTI_LOGO_URL}
        alt=""
        draggable={false}
        className="w-[min(82vw,680px)] max-h-[60vh] object-contain opacity-[0.065]"
      />
    </div>
  );
}

export function CardWatermark({ className = '' }: { className?: string }) {
  return (
    <img
      src={GTI_LOGO_URL}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`pointer-events-none select-none object-contain opacity-[0.11] ${className}`}
    />
  );
}

export function BrandLogo({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 rounded-lg"
    >
      <img
        src={GTI_LOGO_URL}
        alt="شعار المعهد العام للاتصالات G.T.I"
        draggable={false}
        className="h-9 sm:h-10 w-auto object-contain transition-transform duration-200 group-hover:scale-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.22)]"
      />
      <span
        dir="ltr"
        className="font-display text-lg font-extrabold tracking-tight text-white drop-shadow-[0_0_16px_rgba(139,92,246,0.55)]"
      >
        GTI-AI <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">Academy</span>
      </span>
    </button>
  );
}

export function LoadingSpinner({ label = 'جاري التحميل...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16" role="status" aria-live="polite">
      <div className="relative h-14 w-14">
        <div className="absolute inset-0 rounded-full border-2 border-white/10" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-violet-500 border-r-blue-400" />
        <div
          className="absolute inset-2 animate-spin rounded-full border-2 border-transparent border-b-cyan-400 border-l-amber-400"
          style={{ animationDirection: 'reverse', animationDuration: '1.15s' }}
        />
      </div>
      <p className="text-sm font-medium text-slate-300">{label}</p>
    </div>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  text: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-5 left-5 z-[100] flex max-w-sm flex-col gap-2.5">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl border ${
              toast.type === 'success'
                ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-100'
                : 'bg-rose-950/85 border-rose-500/40 text-rose-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            ) : (
              <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="إغلاق الإشعار"
              className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'تأكيد الحذف',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl border border-rose-500/30"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{message}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className="rounded-xl bg-gradient-to-r from-rose-600 to-red-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-600/30 transition hover:brightness-110 active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {loading ? 'جاري التنفيذ...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
