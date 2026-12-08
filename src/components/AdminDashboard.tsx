import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Bot,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api } from '../lib/api';
import {
  formatArabicDate,
  getYouTubeThumbnail,
  LESSON_FALLBACK_IMAGE,
} from '../lib/youtube';
import type { AdminDashboardStats, Lesson, SafeUser } from '../types';
import { ConfirmModal, LoadingSpinner } from './BrandLogo';
import { LessonFormModal } from './LessonFormModal';
import { SettingsView } from './SettingsView';

export type AdminTab = 'overview' | 'lessons' | 'students' | 'downloads' | 'settings';

interface AdminDashboardProps {
  user: SafeUser;
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  lessons: Lesson[];
  onRefreshLessons: () => Promise<void>;
  onOpenLesson: (lesson: Lesson) => void;
  onUserUpdated: (user: SafeUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onLogout: () => void;
}

export function AdminDashboard({
  user,
  activeTab,
  onTabChange,
  lessons,
  onRefreshLessons,
  onOpenLesson,
  onUserUpdated,
  onNotify,
  onLogout,
}: AdminDashboardProps) {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [students, setStudents] = useState<SafeUser[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);

  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [refreshingLessons, setRefreshingLessons] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    type: 'student' | 'lesson';
    id: string;
    title: string;
    message: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setStatsLoading(true);
    try {
      const data = await api.getAdminDashboard();
      setStats(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحميل الإحصائيات');
    } finally {
      setStatsLoading(false);
    }
  }, [onNotify]);

  const loadStudents = useCallback(
    async (query = '') => {
      setStudentsLoading(true);
      try {
        const res = await api.getAdminStudents(query);
        setStudents(res.students);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'تعذر تحميل قائمة الطلاب');
      } finally {
        setStudentsLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadDashboard();
    loadStudents('');
  }, [loadDashboard, loadStudents]);

  // Debounced live student search
  useEffect(() => {
    const timer = setTimeout(() => {
      loadStudents(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, loadStudents]);

  const handleToggleStudentStatus = async (student: SafeUser) => {
    const nextStatus = student.status === 'active' ? 'suspended' : 'active';
    setBusyStudentId(student.id);
    try {
      const res = await api.updateStudentStatus(student.id, nextStatus);
      setStudents((prev) => prev.map((s) => (s.id === student.id ? res.student : s)));
      onNotify(
        'success',
        nextStatus === 'suspended'
          ? `تم إيقاف حساب الطالب "${student.name}"`
          : `تم تفعيل حساب الطالب "${student.name}"`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحديث حالة الطالب');
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      if (confirmState.type === 'student') {
        await api.deleteStudent(confirmState.id);
        setStudents((prev) => prev.filter((s) => s.id !== confirmState.id));
        onNotify('success', 'تم حذف الطالب بنجاح');
      } else {
        await api.deleteLesson(confirmState.id);
        await onRefreshLessons();
        onNotify('success', 'تم حذف الدرس بنجاح');
      }
      await loadDashboard();
      setConfirmState(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر إتمام عملية الحذف');
    } finally {
      setDeleting(false);
    }
  };

  const nextLessonNumber =
    lessons.length > 0 ? Math.max(...lessons.map((l) => l.lesson_number)) + 1 : 1;

  const sidebarItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    color: string;
  }> = [
    { id: 'overview', label: 'لوحة التحكم', icon: LayoutDashboard, color: 'text-violet-400' },
    { id: 'lessons', label: 'إدارة الدروس', icon: BookOpen, color: 'text-blue-400' },
    { id: 'students', label: 'إدارة الطلاب', icon: Users, color: 'text-cyan-400' },
    { id: 'downloads', label: 'الأكثر تحميلاً', icon: TrendingUp, color: 'text-amber-400' },
    { id: 'settings', label: 'الإعدادات', icon: Settings, color: 'text-emerald-400' },
  ];

  const statCards = [
    {
      label: 'عدد الطلاب',
      value: stats?.studentsCount ?? 0,
      icon: Users,
      gradient: 'from-violet-600/30 to-violet-900/10 border-violet-500/30',
      iconBg: 'bg-violet-500/20 text-violet-300',
    },
    {
      label: 'عدد الدروس',
      value: stats?.lessonsCount ?? lessons.length,
      icon: BookOpen,
      gradient: 'from-blue-600/30 to-blue-900/10 border-blue-500/30',
      iconBg: 'bg-blue-500/20 text-blue-300',
    },
    {
      label: 'عدد التحميلات',
      value: stats?.downloadsCount ?? 0,
      icon: Download,
      gradient: 'from-emerald-600/30 to-emerald-900/10 border-emerald-500/30',
      iconBg: 'bg-emerald-500/20 text-emerald-300',
    },
    {
      label: 'أسئلة البوت الذكي',
      value: stats?.botQuestionsCount ?? 0,
      icon: Bot,
      gradient: 'from-amber-600/30 to-amber-900/10 border-amber-500/30',
      iconBg: 'bg-amber-500/20 text-amber-300',
    },
  ];

  const maxDownloads = Math.max(
    1,
    ...(stats?.mostDownloaded.map((item) => item.downloads) ?? [1])
  );

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:px-8">
      {/* Colored Sidebar */}
      <aside className="w-full shrink-0 lg:w-64">
        <div className="glass-panel sticky top-24 rounded-2xl p-4">
          <div className="border-b border-white/10 px-2 pb-4">
            <p className="text-xs text-amber-400 font-bold">
              {user.role === 'owner' ? 'صلاحية المالك الكاملة' : 'صلاحية الأستاذة الكاملة'}
            </p>
            <p className="mt-1 truncate font-display text-base font-extrabold text-white">
              {user.name}
            </p>
          </div>

          <nav className="mt-4 flex flex-row gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-l from-violet-500/25 to-blue-500/20 text-white border border-violet-400/35 shadow-sm'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${item.color}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-4 hidden border-t border-white/10 pt-4 lg:block">
            <button
              type="button"
              onClick={() => {
                setEditingLesson(null);
                setLessonModalOpen(true);
              }}
              className="btn-gradient-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>رفع درس جديد</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/15"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="min-w-0 flex-1 space-y-8">
        {/* Top Action Bar */}
        {activeTab !== 'settings' && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                {activeTab === 'overview' && 'لوحة التحكم الإدارية'}
                {activeTab === 'lessons' && 'إدارة الدروس والملفات'}
                {activeTab === 'students' && 'إدارة الطلاب المسجلين'}
                {activeTab === 'downloads' && 'أكثر الدروس تحميلاً'}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                متابعة مباشرة لبيانات GTI-AI Academy المرتبطة بقاعدة Supabase
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={refreshingLessons}
                onClick={async () => {
                  setRefreshingLessons(true);
                  try {
                    await Promise.all([onRefreshLessons(), loadDashboard()]);
                    onNotify('success', 'تم تحديث قائمة الدروس من Supabase');
                  } catch (err) {
                    onNotify(
                      'error',
                      err instanceof Error ? err.message : 'تعذر تحديث الدروس'
                    );
                  } finally {
                    setRefreshingLessons(false);
                  }
                }}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold text-slate-100 transition hover:border-cyan-400/50 hover:bg-white/10 active:scale-95 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 text-cyan-300 ${refreshingLessons ? 'animate-spin' : ''}`} />
                <span>{refreshingLessons ? 'جاري التحديث...' : 'تحديث الدروس'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingLesson(null);
                  setLessonModalOpen(true);
                }}
                className="btn-gradient-primary inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>رفع درس جديد</span>
              </button>
            </div>
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <>
            {statsLoading && !stats ? (
              <LoadingSpinner label="جاري تحميل إحصائيات لوحة التحكم..." />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {statCards.map((card, i) => {
                  const Icon = card.icon;
                  return (
                    <motion.div
                      key={card.label}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: i * 0.04 }}
                      className={`rounded-2xl border bg-gradient-to-br p-5 backdrop-blur-xl ${card.gradient}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-200">{card.label}</span>
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.iconBg}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                      </div>
                      <p className="mt-4 font-display text-3xl font-extrabold text-white tabular-nums">
                        {card.value.toLocaleString('ar-SA')}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* Quick Most Downloaded & Recent Students split */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="glass-panel rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">أكثر الدروس تحميلاً</h2>
                  <button
                    type="button"
                    onClick={() => onTabChange('downloads')}
                    className="text-xs font-bold text-violet-300 hover:text-white"
                  >
                    عرض الكل
                  </button>
                </div>
                <div className="mt-4 space-y-3">
                  {(stats?.mostDownloaded ?? []).slice(0, 5).length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-400">
                      لا توجد دروس مضافة بعد.
                    </p>
                  ) : (
                    (stats?.mostDownloaded ?? []).slice(0, 5).map(({ lesson, downloads }) => (
                      <div key={lesson.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate font-medium text-slate-200">
                            {lesson.lesson_number}. {lesson.title}
                          </span>
                          <span className="shrink-0 font-bold text-amber-300 tabular-nums">
                            {downloads} تحميل
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/5">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-amber-400 via-violet-500 to-blue-500 transition-all duration-500"
                            style={{ width: `${Math.max(4, (downloads / maxDownloads) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">أحدث الطلاب المسجلين</h2>
                  <button
                    type="button"
                    onClick={() => onTabChange('students')}
                    className="text-xs font-bold text-cyan-300 hover:text-white"
                  >
                    إدارة الطلاب
                  </button>
                </div>
                <div className="mt-4 divide-y divide-white/10">
                  {students.slice(0, 5).length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-400">
                      لا يوجد طلاب مسجلون حالياً.
                    </p>
                  ) : (
                    students.slice(0, 5).map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-3 text-sm">
                        <div>
                          <p className="font-bold text-white">{s.name}</p>
                          <p className="text-xs text-slate-400">{formatArabicDate(s.created_at)}</p>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            s.status === 'active' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {s.status === 'active' ? 'نشط' : 'موقوف'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* LESSONS MANAGEMENT TAB */}
        {activeTab === 'lessons' && (
          <>
            {lessons.length === 0 ? (
              <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
                <BookOpen className="h-10 w-10 text-violet-400" />
                <h3 className="mt-4 text-lg font-bold text-white">لا توجد دروس حالياً</h3>
                <p className="mt-1 text-sm text-slate-400">
                  اضغط على زر &quot;رفع درس جديد&quot; لإضافة أول درس مع ملفاته.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {lessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="glass-card glass-card-hover flex flex-col overflow-hidden rounded-2xl"
                  >
                    <div className="relative aspect-video bg-[#0D0D24]">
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
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A1A]/85 via-black/20 to-transparent" />
                      <span className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 font-display text-sm font-extrabold text-white shadow-lg tabular-nums">
                        {lesson.lesson_number}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-xs text-slate-400">
                        الدرس {lesson.lesson_number} · {lesson.files?.length ?? 0} ملفات ·{' '}
                        {lesson.download_count ?? 0} تحميل
                      </p>
                      <h3 className="mt-1.5 font-display text-lg font-bold text-white line-clamp-1">
                        {lesson.title}
                      </h3>
                      <p className="mt-1.5 flex-1 text-sm text-slate-300 line-clamp-2">
                        {lesson.description || 'بدون وصف'}
                      </p>

                      {lesson.files && lesson.files.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
                          <FileText className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                          <span className="truncate">
                            {lesson.files.map((f) => f.file_name).join(' · ')}
                          </span>
                        </div>
                      )}

                      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(lesson)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-blue-500/15 border border-blue-500/30 px-3 py-2 text-xs font-bold text-blue-200 transition hover:bg-blue-500/25"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>معاينة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLesson(lesson);
                            setLessonModalOpen(true);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-violet-500/15 border border-violet-500/30 px-3 py-2 text-xs font-bold text-violet-200 transition hover:bg-violet-500/25"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              type: 'lesson',
                              id: lesson.id,
                              title: 'تأكيد حذف الدرس',
                              message: `هل أنت متأكد من حذف الدرس "${lesson.title}" وجميع ملفاته ومحادثاته؟ لا يمكن التراجع عن هذا الإجراء.`,
                            })
                          }
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* STUDENTS MANAGEMENT TAB */}
        {activeTab === 'students' && (
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث فوريّاً باسم الطالب..."
                  className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-2.5 pr-10 pl-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/25"
                />
              </div>
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                إجمالي النتائج: {students.length} طالب
              </span>
            </div>

            {studentsLoading ? (
              <LoadingSpinner label="جاري تحميل قائمة الطلاب..." />
            ) : students.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                {searchQuery
                  ? `لا يوجد طالب مطابق للبحث "${searchQuery}"`
                  : 'لا يوجد طلاب مسجلون بعد.'}
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] text-right text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-slate-400">
                      <th className="py-3 pr-2 font-semibold">اسم الطالب</th>
                      <th className="py-3 font-semibold">الحالة</th>
                      <th className="py-3 font-semibold">تاريخ التسجيل</th>
                      <th className="py-3 pl-2 text-left font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {students.map((student) => {
                      const isActive = student.status === 'active';
                      const isBusy = busyStudentId === student.id;
                      return (
                        <tr key={student.id} className="transition hover:bg-white/[0.03]">
                          <td className="py-3.5 pr-2 font-bold text-white">{student.name}</td>
                          <td className="py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                isActive ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <Ban className="h-3.5 w-3.5" />
                              )}
                              <span>{isActive ? 'نشط' : 'موقوف'}</span>
                            </span>
                          </td>
                          <td className="py-3.5 text-xs text-slate-400 tabular-nums">
                            {formatArabicDate(student.created_at)}
                          </td>
                          <td className="py-3.5 pl-2">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleStudentStatus(student)}
                                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 whitespace-nowrap shrink-0 ${
                                  isActive
                                    ? 'border-amber-500/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/25'
                                    : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/25'
                                }`}
                              >
                                {isActive ? (
                                  <>
                                    <Ban className="h-3.5 w-3.5" />
                                    <span>إيقاف</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>تفعيل</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    type: 'student',
                                    id: student.id,
                                    title: 'تأكيد حذف الطالب',
                                    message: `هل أنت متأكد من حذف حساب الطالب "${student.name}" نهائياً؟ سيتم حذف جميع محفوظاته ومحادثاته أيضاً.`,
                                  })
                                }
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>حذف</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MOST DOWNLOADED TAB */}
        {activeTab === 'downloads' && (
          <div className="glass-panel rounded-2xl p-6">
            {(stats?.mostDownloaded ?? []).length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">لا توجد دروس لعرضها بعد.</p>
            ) : (
              <div className="space-y-4">
                {(stats?.mostDownloaded ?? []).map(({ lesson, downloads }, idx) => (
                  <div
                    key={lesson.id}
                    className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-violet-500 font-display text-sm font-extrabold text-white tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-bold text-white">
                          الدرس {lesson.lesson_number}: {lesson.title}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {formatArabicDate(lesson.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 sm:w-56">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-amber-400 to-emerald-400"
                          style={{ width: `${Math.max(4, (downloads / maxDownloads) * 100)}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-display text-sm font-extrabold text-emerald-300 tabular-nums">
                        {downloads} تحميل
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <SettingsView user={user} onUserUpdated={onUserUpdated} onNotify={onNotify} />
        )}
      </main>

      {/* Modals */}
      <LessonFormModal
        open={lessonModalOpen}
        editingLesson={editingLesson}
        nextLessonNumber={nextLessonNumber}
        onClose={() => setLessonModalOpen(false)}
        onSaved={async (_saved, warnings) => {
          const wasEditing = Boolean(editingLesson);
          await Promise.all([onRefreshLessons(), loadDashboard()]);
          if (!wasEditing && activeTab !== 'lessons') {
            onTabChange('lessons');
          }
          onNotify(
            'success',
            wasEditing ? 'تم تحديث الدرس وحفظه في Supabase بنجاح' : 'تم نشر الدرس وحفظه في Supabase بنجاح'
          );
          if (warnings && warnings.length > 0) {
            onNotify('error', warnings.join(' | '));
          }
        }}
        onNotify={onNotify}
      />

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
}
