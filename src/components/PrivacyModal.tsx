import { ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function PrivacyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 sm:p-8 shadow-2xl border border-white/15"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/30">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold text-white">سياسة الخصوصية وشروط الاستخدام</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm leading-7 text-slate-300">
              <div>
                <h4 className="font-bold text-white">1. حماية البيانات وكلمات المرور</h4>
                <p className="mt-1">
                  تلتزم منصة GTI-AI Academy بحماية خصوصية جميع الطلاب والمدربين. يتم تشفير كلمات
                  المرور على الخادم باستخدام خوارزميات تشفير آمنة، ولا تظهر كلمة المرور لأي مستخدم
                  أو مشرف أو مالك تحت أي ظرف.
                </p>
              </div>
              <div>
                <h4 className="font-bold text-white">2. استخدام البيانات التعليمية</h4>
                <p className="mt-1">
                  يُستخدم اسم الحساب وسجل التقدم والمفضلة والخرائط الذهنية ومحادثات المساعد الذكي
                  فقط لتحسين تجربتك التعليمية وحفظ إنجازاتك داخل المنصة عبر قاعدة بيانات Supabase.
                </p>
              </div>
              <div>
                <h4 className="font-bold text-white">3. حقوق الملكية الفكرية</h4>
                <p className="mt-1">
                  جميع الدروس والملفات التعليمية والشروحات المرفوعة في المنصة مخصصة للاستخدام
                  التعليمي الشخصي للطلاب المسجلين، ويُمنع إعادة نشرها أو توزيعها دون إذن مسبق من
                  إدارة الأكاديمية.
                </p>
              </div>
              <div>
                <h4 className="font-bold text-white">4. قواعد السلوك والاستخدام الآمن</h4>
                <p className="mt-1">
                  يُرجى الحفاظ على سرية بيانات دخولك واستخدام المساعد الذكي في الأسئلة التعليمية
                  المتعلقة بالمحتوى. يحق لإدارة المنصة إيقاف الحسابات التي تخالف شروط الاستخدام.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="btn-gradient-primary rounded-xl px-6 py-2.5 text-sm font-bold text-white"
              >
                فهمت وموافق
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
