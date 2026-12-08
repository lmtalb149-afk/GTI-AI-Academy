import { useState, useEffect } from 'react';
import {
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api, setAuthToken } from '../lib/api';
import type { SafeUser, UserRole } from '../types';
import { GTI_LOGO_URL } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  portal: UserRole;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: SafeUser) => void;
  onOpenPrivacy: () => void;
}

const PORTAL_META: Record<
  UserRole,
  { title: string; subtitle: string; gradient: string; Icon: typeof Crown }
> = {
  owner: {
    title: 'دخول المالكين',
    subtitle: 'بوابة الإدارة العليا والتحكم الكامل بالأكاديمية',
    gradient: 'from-amber-500 to-orange-500',
    Icon: Crown,
  },
  teacher: {
    title: 'دخول الأستاذة',
    subtitle: 'بوابة إدارة الدروس والطلاب والمتابعة التعليمية',
    gradient: 'from-cyan-500 to-blue-500',
    Icon: UserCheck,
  },
  student: {
    title: 'بوابة الطلاب',
    subtitle: 'سجّل دخولك أو أنشئ حساب طالب جديد لبدء رحلة التعلم',
    gradient: 'from-violet-500 to-blue-500',
    Icon: GraduationCap,
  },
};

export function AuthModal({
  open,
  portal,
  initialMode = 'login',
  onClose,
  onSuccess,
  onOpenPrivacy,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(
    portal === 'student' ? initialMode : 'login'
  );
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(portal === 'student' ? initialMode : 'login');
      setError(null);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirm(false);
    }
  }, [open, portal, initialMode]);

  const meta = PORTAL_META[portal];
  const PortalIcon = meta.Icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName || !password) {
      setError('يرجى إدخال الاسم وكلمة المرور');
      return;
    }

    if (mode === 'register' && portal === 'student') {
      if (password.length < 6) {
        setError('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل');
        return;
      }
      if (password !== confirmPassword) {
        setError('كلمتا المرور غير متطابقتين');
        return;
      }
      if (!agreedToPrivacy) {
        setError('يرجى الموافقة على سياسة الخصوصية والشروط قبل التسجيل');
        return;
      }
    }

    setLoading(true);
    try {
      const result =
        mode === 'register' && portal === 'student'
          ? await api.registerStudent({
              name: trimmedName,
              password,
              confirmPassword,
              agreedToPrivacy,
            })
          : await api.login({
              name: trimmedName,
              password,
              portal,
            });

      setAuthToken(result.token);
      onSuccess(result.user);
      setName('');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إتمام العملية');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel relative w-full max-w-md rounded-2xl p-6 sm:p-8 shadow-2xl border border-white/15"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="absolute left-4 top-4 rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <img
                src={GTI_LOGO_URL}
                alt="شعار المعهد العام للاتصالات G.T.I"
                draggable={false}
                className="mb-3 h-16 w-auto object-contain sm:h-20 drop-shadow-[0_0_16px_rgba(255,255,255,0.22)]"
              />
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${meta.gradient} text-white shadow-lg`}
              >
                <PortalIcon className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-2xl font-extrabold text-white">{meta.title}</h2>
              <p className="mt-1.5 text-sm text-slate-300">{meta.subtitle}</p>
            </div>

            {/* Registration tab strictly for Students only */}
            {portal === 'student' && (
              <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`rounded-lg py-2.5 text-sm font-bold transition ${
                    mode === 'login'
                      ? 'bg-gradient-to-r from-violet-500 to-blue-500 text-white shadow-md'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`rounded-lg py-2.5 text-sm font-bold transition ${
                    mode === 'register'
                      ? 'bg-gradient-to-r from-violet-500 to-blue-500 text-white shadow-md'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  إنشاء حساب طالب
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-200">الاسم</label>
                <div className="relative">
                  <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="أدخل اسمك الكامل"
                    autoComplete="username"
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-200">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white transition"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && portal === 'student' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-200">
                      تأكيد كلمة المرور
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showConfirm ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="أعد كتابة كلمة المرور"
                        autoComplete="new-password"
                        required
                        className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white transition"
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={agreedToPrivacy}
                      onChange={(e) => setAgreedToPrivacy(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 bg-[#0A0A1A] accent-violet-500"
                    />
                    <span>
                      أوافق على{' '}
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="font-bold text-violet-300 underline decoration-violet-400/50 underline-offset-4 hover:text-white"
                      >
                        سياسة الخصوصية وشروط الاستخدام
                      </button>{' '}
                      الخاصة بمنصة GTI-AI Academy.
                    </span>
                  </label>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs font-medium text-rose-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-gradient-primary flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {loading
                  ? 'جاري التحقق...'
                  : mode === 'register' && portal === 'student'
                    ? 'إنشاء الحساب والبدء بالتعلم'
                    : 'تسجيل الدخول'}
              </button>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                <span>بياناتك وكلمات مرورك محمية ومشفّرة بالكامل ولا تظهر لأي طرف.</span>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
