import { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  Download,
  Heart,
  LogOut,
  Network,
  Play,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api } from '../lib/api';
import {
  formatArabicDate,
  getYouTubeThumbnail,
  isSafeHttpUrl,
  LESSON_FALLBACK_IMAGE,
} from '../lib/youtube';
import type { Lesson, MindMapData, SafeUser, SavedItem } from '../types';
import { CardWatermark, LoadingSpinner } from './BrandLogo';
import type { LessonViewMode } from './LessonDetailPage';
import { SettingsView } from './SettingsView';

export type StudentTab = 'lessons' | 'favorites' | 'mindmaps' | 'notifications' | 'settings';

interface StudentPortalProps {
  user: SafeUser;
  activeTab: StudentTab;
  onTabChange: (tab: StudentTab) => void;
  lessons: Lesson[];
  lessonsLoading: boolean;
  savedItems: SavedItem[];
  unreadLessons: Lesson[];
  onMarkNotificationsRead: () => void;
  onOpenLesson: (
    lesson: Lesson,
    mode?: LessonViewMode,
    autoAction?: 'explain' | 'mindmap' | null
  ) => void;
  onToggleFavorite: (lessonId: string) => void;
  onDeleteSavedItem: (id: string) => void;
  onUserUpdated: (user: SafeUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onLogout: () => void;
}

export function StudentPortal({
  user,
  activeTab,
  onTabChange,
  lessons,
  lessonsLoading,
  savedItems,
  unreadLessons,
  onMarkNotificationsRead,
  onOpenLesson,
  onToggleFavorite,
  onDeleteSavedItem,
  onUserUpdated,
  onNotify,
  onLogout,
}: StudentPortalProps) {
  const [search, setSearch] = useState('');

  const favoriteIds = useMemo(
    () => new Set(savedItems.filter((i) => i.type === 'favorite').map((i) => String(i.lesson_id))),
    [savedItems]
  );

  const completedIds = useMemo(
    () => new Set(savedItems.filter((i) => i.type === 'progress').map((i) => String(i.lesson_id))),
    [savedItems]
  );

  const savedMindMaps = useMemo(() => {
    return savedItems
      .filter((i) => i.type === 'mindmap' && i.content)
      .map((item) => {
        try {
          const parsed = JSON.parse(item.content || '{}') as MindMapData;
          const lesson = lessons.find((l) => String(l.id) === String(item.lesson_id));
          return { item, parsed, lesson };
        } catch {
          return null;
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  }, [savedItems, lessons]);

  const progressPercent = useMemo(() => {
    if (lessons.length === 0) return 0;
    const completedCount = lessons.filter((l) => completedIds.has(String(l.id))).length;
    return Math.round((completedCount / lessons.length) * 100);
  }, [lessons, completedIds]);

  const completedCount = useMemo(
    () => lessons.filter((l) => completedIds.has(String(l.id))).length,
    [lessons, completedIds]
  );

  const filteredLessons = useMemo(() => {
    const base =
      activeTab === 'favorites'
        ? lessons.filter((l) => favoriteIds.has(String(l.id)))
        : lessons;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q) ||
        String(l.lesson_number).includes(q)
    );
  }, [lessons, activeTab, favoriteIds, search]);

  const handleQuickDownload = async (lesson: Lesson) => {
    const firstFile = lesson.files?.[0];
    if (firstFile && isSafeHttpUrl(firstFile.file_url)) {
      try {
        await api.recordDownload(lesson.id, firstFile.file_name);
      } catch {
        // ignore
      }
      const a = document.createElement('a');
      a.href = firstFile.file_url;
      a.download = firstFile.file_name;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      onNotify('success', `جاري تنزيل ملف الدرس: ${firstFile.file_name}`);
      return;
    }

    try {
      await api.recordDownload(lesson.id, `lesson_${lesson.lesson_number}_summary.txt`);
    } catch {
      // ignore
    }
    const text = `GTI-AI Academy\nالدرس ${lesson.lesson_number}: ${lesson.title}\n${lesson.youtube_url || ''}\n\n${lesson.description || ''}`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GTI-AI-Lesson-${lesson.lesson_number}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', 'تم تنزيل ملخص الدرس بنجاح');
  };

  const sidebarItems: Array<{
    id: StudentTab;
    label: string;
    icon: typeof BookOpen;
    color: string;
    badge?: number;
  }> = [
    { id: 'lessons', label: 'جميع الدروس', icon: BookOpen, color: 'text-blue-400' },
    {
      id: 'favorites',
      label: 'المفضلة',
      icon: Heart,
      color: 'text-rose-400',
      badge: favoriteIds.size > 0 ? favoriteIds.size : undefined,
    },
    {
      id: 'mindmaps',
      label: 'الخرائط المحفوظة',
      icon: Network,
      color: 'text-amber-400',
      badge: savedMindMaps.length > 0 ? savedMindMaps.length : undefined,
    },
    {
      id: 'notifications',
      label: 'الإشعارات',
      icon: Bell,
      color: 'text-red-400',
      badge: unreadLessons.length > 0 ? unreadLessons.length : undefined,
    },
    { id: 'settings', label: 'الإعدادات', icon: Settings, color: 'text-cyan-400' },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:px-8">
      {/* Sidebar */}
      <aside className="w-full shrink-0 lg:w-64">
        <div className="glass-panel sticky top-24 rounded-2xl p-4">
          <div className="border-b border-white/10 px-2 pb-4">
            <p className="text-xs font-bold text-violet-300">بوابة الطالب</p>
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
                  onClick={() => {
                    onTabChange(item.id);
                    if (item.id === 'notifications' && unreadLessons.length > 0) {
                      onMarkNotificationsRead();
                    }
                  }}
                  className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-l from-violet-500/25 to-blue-500/20 text-white border border-violet-400/35'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-4 w-4 shrink-0 ${item.color}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        item.id === 'notifications'
                          ? 'bg-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.65)]'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 hidden border-t border-white/10 pt-4 lg:block">
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/15"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 space-y-6">
        {/* Progress Bar Card */}
        {(activeTab === 'lessons' || activeTab === 'favorites') && (
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-white">
                  {activeTab === 'lessons' ? 'مكتبة الدروس التعليمية' : 'الدروس المفضلة'}
                </h1>
                <p className="mt-1 text-sm text-slate-300">
                  أكملت{' '}
                  <span className="font-bold text-white tabular-nums">
                    {completedCount} من {lessons.length}
                  </span>{' '}
                  درس في مسار الذكاء الاصطناعي
                </p>
              </div>
              <span className="font-display text-3xl font-extrabold bg-gradient-to-l from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent tabular-nums">
                {progressPercent}%
              </span>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full bg-gradient-to-l from-violet-500 via-blue-500 to-cyan-400 shadow-[0_0_20px_rgba(139,92,246,0.65)]"
              />
            </div>

            {/* Search bar */}
            <div className="mt-5 relative max-w-md">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث باسم الدرس أو رقمه..."
                className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-2.5 pr-10 pl-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
              />
            </div>
          </div>
        )}

        {/* LESSONS / FAVORITES GRID */}
        {(activeTab === 'lessons' || activeTab === 'favorites') && (
          <>
            {lessonsLoading ? (
              <LoadingSpinner label="جاري تحميل الدروس..." />
            ) : filteredLessons.length === 0 ? (
              <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
                {activeTab === 'favorites' ? (
                  <>
                    <Heart className="h-10 w-10 text-rose-400" />
                    <h3 className="mt-4 text-lg font-bold text-white">قائمة المفضلة فارغة</h3>
                    <p className="mt-1 text-sm text-slate-400">
                      اضغط على أيقونة القلب على أي درس لحفظه والرجوع إليه سريعاً.
                    </p>
                  </>
                ) : (
                  <>
                    <BookOpen className="h-10 w-10 text-violet-400" />
                    <h3 className="mt-4 text-lg font-bold text-white">لا توجد دروس مطابقة</h3>
                    <p className="mt-1 text-sm text-slate-400">
                      {search ? 'جرّب البحث بكلمة أخرى.' : 'سيتم إضافة الدروس قريباً.'}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {filteredLessons.map((lesson, idx) => {
                  const isFav = favoriteIds.has(String(lesson.id));
                  const isDone = completedIds.has(String(lesson.id));
                  return (
                    <motion.article
                      key={lesson.id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: idx * 0.03 }}
                      className="glass-card glass-card-hover group flex flex-col overflow-hidden rounded-2xl"
                    >
                      {/* Thumbnail */}
                      <div
                        onClick={() => onOpenLesson(lesson, 'content')}
                        className="relative aspect-video cursor-pointer overflow-hidden bg-[#0D0D24]"
                      >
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
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A1A]/90 via-black/25 to-transparent" />

                        {/* Gradient circle lesson number */}
                        <span className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 font-display text-sm font-extrabold text-white shadow-lg shadow-violet-600/45 tabular-nums">
                          {lesson.lesson_number}
                        </span>

                        {/* Heart Favorite Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(lesson.id);
                          }}
                          aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                          className={`absolute top-3 left-3 flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition active:scale-90 ${
                            isFav
                              ? 'bg-red-500/25 border border-red-400/60 text-red-500'
                              : 'bg-black/45 border border-white/15 text-white hover:bg-black/65'
                          }`}
                        >
                          <Heart className={`h-5 w-5 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />
                        </button>

                        {/* Subtle G.T.I corner watermark */}
                        <CardWatermark className="absolute bottom-2.5 left-3 h-7 w-auto opacity-[0.22]" />
                      </div>

                      {/* Body */}
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span>
                            الدرس {lesson.lesson_number} · {lesson.files?.length ?? 0} ملفات
                          </span>
                          {isDone && (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>مكتمل</span>
                            </span>
                          )}
                        </div>

                        <h3
                          onClick={() => onOpenLesson(lesson, 'content')}
                          className="mt-2 cursor-pointer font-display text-lg font-bold text-white line-clamp-2 transition-colors hover:text-violet-200"
                        >
                          {lesson.title}
                        </h3>

                        <p className="mt-1.5 flex-1 text-sm leading-6 text-slate-300 line-clamp-2">
                          {lesson.description || 'درس عملي شامل مع شرح ذكي وخريطة ذهنية تفاعلية.'}
                        </p>

                        {/* 4 Required Colored Interactive Buttons */}
                        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4">
                          <button
                            type="button"
                            onClick={() => onOpenLesson(lesson, 'content')}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500 active:scale-95"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>فتح الدرس</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickDownload(lesson)}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-500 active:scale-95"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>تنزيل الدرس</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenLesson(lesson, 'bot', 'explain')}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-violet-600/25 transition hover:bg-violet-500 active:scale-95"
                          >
                            <Bot className="h-3.5 w-3.5" />
                            <span>شرح الدرس بالبوت</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenLesson(lesson, 'mindmap', 'mindmap')}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-md shadow-amber-500/25 transition hover:bg-amber-400 active:scale-95"
                          >
                            <Network className="h-3.5 w-3.5" />
                            <span>تحويل لخريطة ذهنية</span>
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* SAVED MIND MAPS TAB */}
        {activeTab === 'mindmaps' && (
          <div className="space-y-4">
            <h1 className="font-display text-2xl font-extrabold text-white">
              الخرائط الذهنية المحفوظة
            </h1>
            {savedMindMaps.length === 0 ? (
              <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
                <Network className="h-10 w-10 text-amber-400" />
                <h3 className="mt-4 text-lg font-bold text-white">لا توجد خرائط محفوظة بعد</h3>
                <p className="mt-1 text-sm text-slate-400">
                  افتح أي درس واضغط على &quot;تحويل لخريطة ذهنية&quot; ثم &quot;حفظ الخريطة&quot;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {savedMindMaps.map(({ item, parsed, lesson }) => (
                  <div key={item.id} className="glass-card rounded-2xl p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-amber-300 font-bold">
                          {lesson ? `الدرس #${lesson.lesson_number}` : 'خريطة محفوظة'} ·{' '}
                          {parsed.branches?.length ?? 0} محاور
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-white">
                          {parsed.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                          {parsed.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedItem(item.id)}
                        aria-label="حذف الخريطة المحفوظة"
                        className="rounded-lg p-2 text-rose-300 transition hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {lesson && (
                      <button
                        type="button"
                        onClick={() => onOpenLesson(lesson, 'mindmap')}
                        className="mt-auto inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-amber-500/15 border border-amber-400/35 px-4 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                      >
                        <Network className="h-4 w-4" />
                        <span>فتح الخريطة التفاعلية</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* NOTIFICATIONS TAB */}
        {activeTab === 'notifications' && (
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-2xl font-extrabold text-white">
              إشعارات الدروس الجديدة
            </h1>
            {lessons.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">لا توجد إشعارات حالياً.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {[...lessons]
                  .sort(
                    (a, b) =>
                      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                  )
                  .slice(0, 10)
                  .map((lesson) => (
                    <div
                      key={lesson.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400 border border-red-500/30">
                          <Bell className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-white">
                            تم نشر الدرس #{lesson.lesson_number}: {lesson.title}
                          </p>
                          <p className="text-xs text-slate-400">
                            {formatArabicDate(lesson.created_at)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenLesson(lesson, 'content')}
                        className="rounded-xl bg-blue-500/15 border border-blue-500/30 px-4 py-2 text-xs font-bold text-blue-200 transition hover:bg-blue-500/25"
                      >
                        فتح الدرس
                      </button>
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
    </div>
  );
}
