import { useState } from 'react';
import { Check, Eye, EyeOff, Lock, Save, ShieldCheck, User } from 'lucide-react';
import { motion } from 'motion/react';
import { api, setAuthToken } from '../lib/api';
import type { SafeUser } from '../types';
import { formatArabicDate } from '../lib/youtube';

interface SettingsViewProps {
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const ROLE_LABELS: Record<SafeUser['role'], string> = {
  owner: 'مالك المنصة',
  teacher: 'أستاذة',
  student: 'طالب',
};

export function SettingsView({ user, onUserUpdated, onNotify }: SettingsViewProps) {
  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAnim, setSavedAnim] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      onNotify('error', 'يجب أن يتكون الاسم من حرفين على الأقل');
      return;
    }
    if (newPassword) {
      if (newPassword.length < 6) {
        onNotify('error', 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
        return;
      }
      if (newPassword !== confirmPassword) {
        onNotify('error', 'كلمتا المرور الجديدتان غير متطابقتين');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await api.updateProfile({
        name: trimmed,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
        confirmPassword: confirmPassword || undefined,
      });
      setAuthToken(res.token);
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSavedAnim(true);
      onNotify('success', 'تم حفظ إعدادات حسابك بنجاح');
      setTimeout(() => setSavedAnim(false), 2400);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-white">إعدادات الحساب</h2>
        <p className="mt-1 text-sm text-slate-400">
          {ROLE_LABELS[user.role]} · تاريخ الانضمام {formatArabicDate(user.created_at)}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel space-y-6 rounded-2xl p-6 sm:p-8">
        <div>
          <label className="mb-2 block text-sm font-bold text-slate-200">الاسم الكامل</label>
          <div className="relative">
            <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-400" />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-4 text-sm text-white outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
            />
          </div>
        </div>

        <div className="border-t border-white/10 pt-5">
          <h3 className="text-sm font-bold text-white">تغيير كلمة المرور (اختياري)</h3>
          <p className="mt-1 text-xs text-slate-400">
            اترك الحقول التالية فارغة إذا كنت ترغب بتحديث الاسم فقط.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                كلمة المرور الحالية
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور الحالية للتأكيد"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label="إظهار أو إخفاء كلمة المرور الحالية"
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  كلمة المرور الجديدة
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="6 أحرف على الأقل"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label="إظهار أو إخفاء كلمة المرور الجديدة"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  تأكيد كلمة المرور الجديدة
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="أعد كتابة كلمة المرور"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-11 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label="إظهار أو إخفاء تأكيد كلمة المرور"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>يتم تشفير كلمة المرور فور الحفظ ولا تظهر لأي أحد.</span>
          </div>

          <motion.button
            type="submit"
            disabled={saving}
            whileTap={{ scale: 0.96 }}
            animate={savedAnim ? { scale: [1, 1.06, 1] } : {}}
            transition={{ duration: 0.35 }}
            className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold text-white transition whitespace-nowrap shrink-0 ${
              savedAnim
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/35'
                : 'btn-gradient-primary'
            } disabled:opacity-60`}
          >
            {saving ? (
              <span>جاري الحفظ...</span>
            ) : savedAnim ? (
              <>
                <Check className="h-4 w-4" />
                <span>تم الحفظ بنجاح</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>حفظ التعديلات</span>
              </>
            )}
          </motion.button>
        </div>
      </form>
    </div>
  );
}
