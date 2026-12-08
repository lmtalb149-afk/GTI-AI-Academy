import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Crown,
  Download,
  GraduationCap,
  Heart,
  Layers,
  Mic,
  Network,
  Play,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Lesson, PublicStats, SafeUser, UserRole } from '../types';
import {
  formatArabicDate,
  getYouTubeThumbnail,
  HERO_ACADEMY_IMAGE,
  LESSON_FALLBACK_IMAGE,
} from '../lib/youtube';
import { BrandLogo, CardWatermark, GTI_LOGO_URL, LoadingSpinner } from './BrandLogo';

interface LandingPageProps {
  user: SafeUser | null;
  stats: PublicStats;
  lessons: Lesson[];
  lessonsLoading: boolean;
  onOpenAuth: (portal: UserRole, mode?: 'login' | 'register') => void;
  onGoToDashboard: () => void;
  onOpenLesson: (lesson: Lesson) => void;
  onOpenPrivacy: () => void;
}

function useAnimatedCounter(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target <= 0) {
      setValue(0);
      return;
    }
    let startTime: number | null = null;
    let frameId = 0;
    const step = (timestamp: number) => {
      if (startTime === null) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);
  return value;
}

const FEATURES = [
  {
    title: 'مساعد ذكي يشرح بالكتابة والصوت',
    description:
      'اسأل المعلم الذكي عن أي نقطة داخل الدرس ليقدم لك شرحاً منظماً باللغة العربية مع إمكانية الاستماع الصوتي المباشر.',
    icon: Bot,
    accent: 'from-violet-500/20 to-violet-600/5 text-violet-300 border-violet-500/25',
  },
  {
    title: 'تفاعل صوتي بالميكروفون',
    description:
      'تحدث مباشرة بصوتك مع البوت التعليمي بدلاً من الكتابة لتحصل على تجربة مذاكرة طبيعية وسريعة في أي وقت.',
    icon: Mic,
    accent: 'from-blue-500/20 to-blue-600/5 text-blue-300 border-blue-500/25',
  },
  {
    title: 'خرائط ذهنية تفاعلية بالذكاء الاصطناعي',
    description:
      'حوّل أي درس بضغطة زر إلى خريطة ذهنية قابلة للتكبير والتصغير والتفاعل مع إمكانية حفظها في مكتبتك الخاصة.',
    icon: Network,
    accent: 'from-amber-500/20 to-amber-600/5 text-amber-300 border-amber-500/25',
  },
  {
    title: 'ملفات ومراجع جاهزة للتحميل',
    description:
      'احصل على ملفات PDF و Word و Excel والصور التوضيحية المرفقة بكل درس وحمّلها مباشرة للرجوع إليها لاحقاً.',
    icon: Download,
    accent: 'from-emerald-500/20 to-emerald-600/5 text-emerald-300 border-emerald-500/25',
  },
  {
    title: 'تتبع دقيق للتقدم والمفضلة',
    description:
      'راقب نسبة إنجازك في الدورة عبر شريط تقدم متدرج، واحفظ دروسك المفضلة مع تنبيهات فورية عند إضافة درس جديد.',
    icon: Heart,
    accent: 'from-rose-500/20 to-rose-600/5 text-rose-300 border-rose-500/25',
  },
  {
    title: 'أمان وخصوصية بمعايير عالية',
    description:
      'تشفير متقدم لكلمات المرور وصلاحيات واضحة تفصل بين بوابات المالكين والأستاذة والطلاب مع حفظ آمن في السحابة.',
    icon: ShieldCheck,
    accent: 'from-cyan-500/20 to-cyan-600/5 text-cyan-300 border-cyan-500/25',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'أنشئ حسابك أو سجّل الدخول',
    description:
      'اختر بوابتك المخصصة كطالب أو أستاذة أو مالك، وأنشئ حساب الطالب في ثوانٍ بعد الموافقة على سياسة الخصوصية.',
  },
  {
    number: '02',
    title: 'شاهد الدروس وحمّل الملفات',
    description:
      'تصفح الدروس المرتبة تسلسلياً، شاهد الشرح المرئي داخل المنصة بدقة عالية، وحمّل كافة المرفقات والملخصات.',
  },
  {
    number: '03',
    title: 'تعلّم بعمق مع البوت والخريطة الذهنية',
    description:
      'اطلب شرح الدرس صوتياً أو نصياً، حاور البوت بالميكروفون، واحفظ خريطة ذهنية تفاعلية لترسيخ كل مفهوم.',
  },
];

export function LandingPage({
  user,
  stats,
  lessons,
  lessonsLoading,
  onOpenAuth,
  onGoToDashboard,
  onOpenLesson,
  onOpenPrivacy,
}: LandingPageProps) {
  const animatedStudents = useAnimatedCounter(stats.studentsCount);
  const animatedLessons = useAnimatedCounter(stats.lessonsCount);
  const animatedHours = useAnimatedCounter(stats.hoursCount);

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section id="hero" className="relative overflow-hidden border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-14 lg:pb-24">
          {/* Large centered official G.T.I Institute logo */}
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mb-8 flex justify-center lg:mb-10"
          >
            <img
              src={GTI_LOGO_URL}
              alt="شعار المعهد العام للاتصالات G.T.I"
              draggable={false}
              className="h-24 w-auto object-contain sm:h-28 lg:h-36 drop-shadow-[0_0_24px_rgba(59,130,246,0.35)]"
            />
          </motion.div>

          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Copy */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-sm font-bold text-amber-400">
                أكاديمية GTI-AI للتعليم الذكي المتقدم
              </p>

              <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.22] tracking-tight text-white sm:text-5xl lg:text-[3.35rem]">
                تعلم الذكاء الاصطناعي{' '}
                <span className="bg-gradient-to-l from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
                  من الصفر للاحتراف
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
                منهج عملي متدرج يجمع بين الدروس المرئية عالية الجودة، والملفات التطبيقية، ومساعد
                ذكي يشرح لك بالكتابة والصوت، وخرائط ذهنية تفاعلية تختصر عليك ساعات المذاكرة.
              </p>

              {/* Two Primary CTAs */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    user ? onGoToDashboard() : onOpenAuth('student', 'register')
                  }
                  className="btn-gradient-primary inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 text-base font-bold text-white whitespace-nowrap shrink-0"
                >
                  <span>{user ? 'الانتقال إلى لوحتي' : 'ابدأ التعلم الآن'}</span>
                  <ArrowLeft className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('lessons-preview')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl border border-white/15 bg-white/5 px-7 py-3.5 text-base font-bold text-white backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-white/10 active:scale-95 whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 text-cyan-300" />
                  <span>شاهد الدروس</span>
                </button>
              </div>
            </motion.div>

            {/* Hero Visual Frame */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#111128] shadow-[0_30px_90px_-30px_rgba(139,92,246,0.45)] lg:col-span-6 min-h-[300px] sm:min-h-[380px]"
            >
              <img
                src={HERO_ACADEMY_IMAGE}
                alt="مجسمات زجاجية مضيئة تمثل الشبكات العصبية والذكاء الاصطناعي في أكاديمية GTI-AI"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A1A]/85 via-[#0A0A1A]/20 to-transparent" />
              <div className="absolute right-6 bottom-6 left-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-cyan-300">
                    شرح صوتي ونصي · خرائط ذهنية · ملفات تطبيقية
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-white">
                    تجربة تعليمية عربية بمستوى عالمي
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* 3 Dedicated Role Login Buttons (Mandatory requirement) */}
          <div className="mt-12">
            <p className="mb-4 text-sm font-semibold text-slate-300">
              اختر بوابة الدخول المناسبة لك:
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() =>
                  user?.role === 'owner' ? onGoToDashboard() : onOpenAuth('owner', 'login')
                }
                className="glass-card glass-card-hover group flex min-h-[78px] items-center justify-between gap-4 rounded-2xl p-5 text-right"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/25 transition-transform group-hover:scale-105">
                    <Crown className="h-6 w-6" />
                  </span>
                  <div>
                    <span className="block font-display text-base font-bold text-white">
                      دخول المالكين
                    </span>
                    <span className="text-xs text-slate-400">إدارة المنصة والدروس والطلاب</span>
                  </div>
                </div>
                <ArrowLeft className="h-5 w-5 text-amber-400 transition-transform group-hover:-translate-x-1" />
              </button>

              <button
                type="button"
                onClick={() =>
                  user?.role === 'teacher' ? onGoToDashboard() : onOpenAuth('teacher', 'login')
                }
                className="glass-card glass-card-hover group flex min-h-[78px] items-center justify-between gap-4 rounded-2xl p-5 text-right"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/25 transition-transform group-hover:scale-105">
                    <UserCheck className="h-6 w-6" />
                  </span>
                  <div>
                    <span className="block font-display text-base font-bold text-white">
                      دخول الأستاذة
                    </span>
                    <span className="text-xs text-slate-400">رفع الدروس ومتابعة المتدربين</span>
                  </div>
                </div>
                <ArrowLeft className="h-5 w-5 text-cyan-400 transition-transform group-hover:-translate-x-1" />
              </button>

              <button
                type="button"
                onClick={() =>
                  user?.role === 'student' ? onGoToDashboard() : onOpenAuth('student', 'login')
                }
                className="glass-card glass-card-hover group flex min-h-[78px] items-center justify-between gap-4 rounded-2xl p-5 text-right"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 text-white shadow-lg shadow-violet-500/30 transition-transform group-hover:scale-105">
                    <GraduationCap className="h-6 w-6" />
                  </span>
                  <div>
                    <span className="block font-display text-base font-bold text-white">
                      دخول الطلاب
                    </span>
                    <span className="text-xs text-slate-400">الدخول أو إنشاء حساب طالب جديد</span>
                  </div>
                </div>
                <ArrowLeft className="h-5 w-5 text-violet-400 transition-transform group-hover:-translate-x-1" />
              </button>
            </div>
          </div>

          {/* Animated Stats Strip (Full width row below hero split) */}
          <div className="mt-10 grid grid-cols-1 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#111128]/70 backdrop-blur-xl sm:grid-cols-3 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
            <div className="flex flex-col items-center justify-center px-6 py-6 text-center">
              <span className="font-display text-3xl font-extrabold text-white tabular-nums sm:text-4xl">
                {animatedStudents.toLocaleString('ar-SA')}+
              </span>
              <span className="mt-1 text-sm text-slate-300">طالب مسجل في الأكاديمية</span>
            </div>
            <div className="flex flex-col items-center justify-center px-6 py-6 text-center">
              <span className="font-display text-3xl font-extrabold text-violet-300 tabular-nums sm:text-4xl">
                {animatedLessons.toLocaleString('ar-SA')}
              </span>
              <span className="mt-1 text-sm text-slate-300">درس تطبيقي منظم</span>
            </div>
            <div className="flex flex-col items-center justify-center px-6 py-6 text-center">
              <span className="font-display text-3xl font-extrabold text-cyan-300 tabular-nums sm:text-4xl">
                {animatedHours.toLocaleString('ar-SA')}+
              </span>
              <span className="mt-1 text-sm text-slate-300">ساعة تعلم وتدريب عملي</span>
            </div>
          </div>
        </div>
      </section>

      {/* Public Lessons Preview */}
      <section id="lessons-preview" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-cyan-400">المنهج التعليمي</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
              أحدث دروس الذكاء الاصطناعي
            </h2>
          </div>
          <button
            type="button"
            onClick={() => (user ? onGoToDashboard() : onOpenAuth('student', 'login'))}
            className="inline-flex items-center gap-2 text-sm font-bold text-violet-300 transition hover:text-white whitespace-nowrap shrink-0"
          >
            <span>{user ? 'عرض جميع الدروس في البوابة' : 'سجّل الدخول لفتح كل الدروس'}</span>
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>

        {lessonsLoading ? (
          <LoadingSpinner label="جاري تحميل الدروس من المنصة..." />
        ) : lessons.length === 0 ? (
          <div className="glass-panel mt-10 flex flex-col items-center justify-center rounded-2xl p-12 text-center">
            <BookOpen className="h-10 w-10 text-violet-400" />
            <h3 className="mt-4 text-lg font-bold text-white">لم تُنشر دروس بعد</h3>
            <p className="mt-1.5 max-w-md text-sm text-slate-400">
              سيتم عرض الدروس هنا تلقائياً فور رفعها من قبل المالكين أو الأستاذة.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {lessons.slice(0, 6).map((lesson, idx) => (
              <motion.article
                key={lesson.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                onClick={() => {
                  if (user) {
                    onOpenLesson(lesson);
                  } else {
                    onOpenAuth('student', 'login');
                  }
                }}
                className="glass-card glass-card-hover group cursor-pointer overflow-hidden rounded-2xl flex flex-col"
              >
                <div className="relative aspect-video overflow-hidden bg-[#0D0D24]">
                  <img
                    src={getYouTubeThumbnail(lesson.youtube_url)}
                    alt={lesson.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith(LESSON_FALLBACK_IMAGE)) {
                        img.src = LESSON_FALLBACK_IMAGE;
                      }
                    }}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A1A]/85 via-black/20 to-transparent" />
                  <span className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 font-display text-sm font-extrabold text-white shadow-lg shadow-violet-600/40 tabular-nums">
                    {lesson.lesson_number}
                  </span>
                  <span className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition group-hover:bg-violet-500">
                    <Play className="h-4 w-4 fill-current" />
                  </span>
                </div>

                <div className="relative flex flex-1 flex-col p-5">
                  <p className="text-xs text-slate-400">
                    الدرس {lesson.lesson_number} · {formatArabicDate(lesson.created_at)}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-bold text-white line-clamp-2 group-hover:text-violet-200 transition-colors">
                    {lesson.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-slate-300 line-clamp-2">
                    {lesson.description || 'درس تطبيقي شامل مع شرح ذكي وخريطة ذهنية تفاعلية.'}
                  </p>
                  <CardWatermark className="absolute bottom-2.5 left-3 h-7 w-auto" />
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </section>

      {/* Features Section (6 animated cards) */}
      <section
        id="features"
        className="border-y border-white/10 bg-[#0D0D24]/45 py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-bold text-violet-400">لماذا GTI-AI Academy؟</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
              مميزات مصممة لتسريع تعلمك وإتقانك
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat, i) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.32, delay: i * 0.05 }}
                  className="glass-card glass-card-hover rounded-2xl p-6"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-gradient-to-br ${feat.accent}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 font-display text-lg font-bold text-white">{feat.title}</h3>
                  <p className="mt-2.5 text-sm leading-7 text-slate-300">{feat.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works (3 steps) */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-sm font-bold text-amber-400">رحلة واضحة ومباشرة</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
            كيف تعمل المنصة في 3 خطوات؟
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.32, delay: i * 0.07 }}
              className="glass-card relative rounded-2xl p-7"
            >
              <span className="font-display text-4xl font-extrabold bg-gradient-to-l from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent tabular-nums">
                {step.number}
              </span>
              <h3 className="mt-4 font-display text-xl font-bold text-white">{step.title}</h3>
              <p className="mt-2.5 text-sm leading-7 text-slate-300">{step.description}</p>
            </motion.div>
          ))}
        </div>

        {/* Clean CTA Banner */}
        <div className="mt-16 flex flex-col items-center justify-between gap-6 rounded-3xl border border-violet-500/30 bg-gradient-to-l from-violet-950/70 via-[#141436]/90 to-blue-950/70 p-8 text-center backdrop-blur-xl sm:flex-row sm:p-10 sm:text-right">
          <div>
            <h3 className="font-display text-2xl font-extrabold text-white">
              جاهز للانتقال بمهاراتك إلى المستوى الاحترافي؟
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              انضم إلى طلاب GTI-AI Academy واستفد من الدروس المرئية والمساعد الذكي الصوتي مجاناً.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (user ? onGoToDashboard() : onOpenAuth('student', 'register'))}
            className="btn-gradient-primary inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-7 py-3 text-sm font-bold text-white whitespace-nowrap shrink-0"
          >
            <Layers className="h-4 w-4" />
            <span>{user ? 'دخول البوابة التعليمية' : 'سجّل كطالب الآن'}</span>
          </button>
        </div>
      </section>

      {/* Luxury Footer */}
      <footer className="border-t border-white/10 bg-[#070714]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 py-10 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <BrandLogo
              onClick={() =>
                document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' })
              }
            />
            <p className="text-xs text-slate-400">
              منصة عربية متكاملة لتعليم الذكاء الاصطناعي وتطبيقاته الحديثة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-400">
            <button
              type="button"
              onClick={() =>
                document.getElementById('lessons-preview')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hover:text-white transition"
            >
              الدروس
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hover:text-white transition"
            >
              المميزات
            </button>
            <button type="button" onClick={onOpenPrivacy} className="hover:text-white transition">
              سياسة الخصوصية والشروط
            </button>
          </div>

          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} GTI-AI Academy. جميع الحقوق محفوظة.
          </p>
        </div>
      </footer>
    </div>
  );
}
