import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Database, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api, setAuthToken } from './lib/api';
import type { Lesson, MindMapData, PublicStats, SafeUser, SavedItem, UserRole } from './types';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { GlobalWatermark, ToastContainer, type ToastMessage } from './components/BrandLogo';
import { LandingPage } from './components/LandingPage';
import { LessonDetailPage, type LessonViewMode } from './components/LessonDetailPage';
import { Navbar } from './components/Navbar';
import { PrivacyModal } from './components/PrivacyModal';
import { StudentPortal, type StudentTab } from './components/StudentPortal';

const SUPABASE_FIX_SQL = `GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE
  public.users,
  public.lessons,
  public.lesson_files,
  public.student_saved,
  public.chat_history
TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
NOTIFY pgrst, 'reload schema';`;

const LAST_SEEN_KEY = 'gti_ai_last_seen_lesson_at';

type AppView =
  | { name: 'home' }
  | { name: 'admin'; tab: AdminTab }
  | { name: 'student'; tab: StudentTab }
  | {
      name: 'lesson';
      lessonId: string;
      mode: LessonViewMode;
      autoAction: 'explain' | 'mindmap' | null;
      returnTo: 'admin' | 'student' | 'home';
    };

export default function App() {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [view, setView] = useState<AppView>({ name: 'home' });

  const [publicStats, setPublicStats] = useState<PublicStats>({
    studentsCount: 0,
    lessonsCount: 0,
    hoursCount: 0,
  });
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [dbPermissionRequired, setDbPermissionRequired] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Auth & Privacy modals
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    portal: UserRole;
    mode: 'login' | 'register';
  }>({ open: false, portal: 'student', mode: 'login' });
  const [privacyOpen, setPrivacyOpen] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Track last-seen lesson timestamp (UI notification preference only, no auth data)
  const [lastSeenAt, setLastSeenAt] = useState<number>(() => {
    try {
      const stored = window.localStorage.getItem(LAST_SEEN_KEY);
      return stored ? Number(stored) || 0 : 0;
    } catch {
      return 0;
    }
  });

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load initial public stats & lessons from Supabase
  const loadPublicData = useCallback(async () => {
    setLessonsLoading(true);
    try {
      const [statsRes, lessonsRes] = await Promise.all([
        api.getPublicStats(),
        api.getPublicLessons(),
      ]);
      setPublicStats(statsRes);
      setLessons(lessonsRes.lessons);
      setDbPermissionRequired(
        Boolean(statsRes.dbPermissionRequired || lessonsRes.dbPermissionRequired)
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر الاتصال بقاعدة البيانات');
    } finally {
      setLessonsLoading(false);
    }
  }, [notify]);

  const loadAuthedData = useCallback(async () => {
    setLessonsLoading(true);
    try {
      const [lessonsRes, savedRes, statsRes] = await Promise.all([
        api.getLessons(),
        api.getSaved(),
        api.getPublicStats(),
      ]);
      setLessons(lessonsRes.lessons);
      setSavedItems(savedRes.items);
      setPublicStats(statsRes);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحميل بياناتك');
    } finally {
      setLessonsLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Newly added lessons for the red notification badge
  const unreadLessons = useMemo(() => {
    if (!user || lessons.length === 0) return [];
    if (lastSeenAt === 0) {
      // First visit: show the latest 2 lessons as new notifications
      return [...lessons]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 2);
    }
    return lessons
      .filter((l) => new Date(l.created_at).getTime() > lastSeenAt)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [user, lessons, lastSeenAt]);

  const markNotificationsRead = useCallback(() => {
    const newest = lessons.reduce((max, l) => {
      const t = new Date(l.created_at).getTime();
      return Number.isFinite(t) && t > max ? t : max;
    }, Date.now());
    setLastSeenAt(newest);
    try {
      window.localStorage.setItem(LAST_SEEN_KEY, String(newest));
    } catch {
      // ignore storage quota errors
    }
  }, [lessons]);

  const isStaff = user?.role === 'owner' || user?.role === 'teacher';

  const handleAuthSuccess = async (authedUser: SafeUser) => {
    setUser(authedUser);
    setAuthModal((prev) => ({ ...prev, open: false }));
    notify('success', `أهلاً بك يا ${authedUser.name} في GTI-AI Academy`);
    if (authedUser.role === 'owner' || authedUser.role === 'teacher') {
      setView({ name: 'admin', tab: 'overview' });
    } else {
      setView({ name: 'student', tab: 'lessons' });
    }
    await loadAuthedData();
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setSavedItems([]);
    setView({ name: 'home' });
    notify('success', 'تم تسجيل الخروج بنجاح');
    await loadPublicData();
  };

  const handleOpenLesson = useCallback(
    async (
      lesson: Lesson,
      mode: LessonViewMode = 'content',
      autoAction: 'explain' | 'mindmap' | null = null
    ) => {
      const returnTo: 'admin' | 'student' | 'home' =
        view.name === 'admin' ? 'admin' : view.name === 'student' ? 'student' : isStaff ? 'admin' : 'student';

      setView({
        name: 'lesson',
        lessonId: String(lesson.id),
        mode,
        autoAction,
        returnTo,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Automatically record progress when student opens a lesson
      if (user) {
        const alreadyDone = savedItems.some(
          (i) => i.type === 'progress' && String(i.lesson_id) === String(lesson.id)
        );
        if (!alreadyDone && user.role === 'student') {
          try {
            const res = await api.setProgress(lesson.id, true);
            if (res.item) {
              setSavedItems((prev) => [...prev, res.item!]);
            }
          } catch {
            // non-blocking
          }
        }
      }
    },
    [isStaff, savedItems, user, view.name]
  );

  const handleToggleFavorite = useCallback(
    async (lessonId: string) => {
      try {
        const res = await api.toggleFavorite(lessonId);
        setSavedItems((prev) => {
          const without = prev.filter(
            (i) => !(i.type === 'favorite' && String(i.lesson_id) === String(lessonId))
          );
          return res.favorited && res.item ? [res.item, ...without] : without;
        });
        notify(
          'success',
          res.favorited ? 'تم حفظ الدرس في المفضلة ❤️' : 'تمت إزالة الدرس من المفضلة'
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'تعذر تحديث المفضلة');
      }
    },
    [notify]
  );

  const handleToggleCompleted = useCallback(
    async (lessonId: string, next: boolean) => {
      try {
        const res = await api.setProgress(lessonId, next);
        setSavedItems((prev) => {
          const without = prev.filter(
            (i) => !(i.type === 'progress' && String(i.lesson_id) === String(lessonId))
          );
          return res.completed && res.item ? [res.item, ...without] : without;
        });
        notify('success', next ? 'أحسنت! تم تسجيل إكمال الدرس' : 'تم إلغاء علامة الإكمال');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'تعذر تحديث التقدم');
      }
    },
    [notify]
  );

  const handleSavedMindMap = useCallback((lessonId: string, mindMap: MindMapData) => {
    const serialized = JSON.stringify(mindMap);
    setSavedItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.type === 'mindmap' && String(i.lesson_id) === String(lessonId)
      );
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], content: serialized };
        return copy;
      }
      return [
        {
          id: `temp_${lessonId}`,
          student_id: user?.id || '',
          lesson_id: lessonId,
          type: 'mindmap',
          content: serialized,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }, [user?.id]);

  const handleDeleteSavedItem = useCallback(
    async (id: string) => {
      try {
        await api.deleteSavedItem(id);
        setSavedItems((prev) => prev.filter((i) => i.id !== id));
        notify('success', 'تم حذف الخريطة الذهنية من محفوظاتك');
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'تعذر حذف العنصر');
      }
    },
    [notify]
  );

  const handleNavbarNavigate = (route: string) => {
    if (route === 'home') {
      setView({ name: 'home' });
      return;
    }
    if (!user) {
      setAuthModal({ open: true, portal: 'student', mode: 'login' });
      return;
    }
    if (route === 'admin-dashboard') {
      setView({ name: 'admin', tab: 'overview' });
    } else if (route === 'admin-lessons') {
      setView({ name: 'admin', tab: 'overview' });
    } else if (route === 'student-lessons') {
      setView({ name: 'student', tab: 'lessons' });
    } else if (route === 'favorites') {
      setView({ name: 'student', tab: 'favorites' });
    } else if (route === 'notifications') {
      setView({ name: 'student', tab: 'notifications' });
    } else if (route === 'settings') {
      setView(isStaff ? { name: 'admin', tab: 'settings' } : { name: 'student', tab: 'settings' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeRouteKey = useMemo(() => {
    if (view.name === 'home') return 'home';
    if (view.name === 'admin') {
      return view.tab === 'settings' ? 'settings' : 'admin-dashboard';
    }
    if (view.name === 'student') {
      if (view.tab === 'favorites') return 'favorites';
      if (view.tab === 'settings') return 'settings';
      if (view.tab === 'notifications') return 'notifications';
      return 'student-lessons';
    }
    return isStaff ? 'admin-lessons' : 'student-lessons';
  }, [view, isStaff]);

  const currentLesson =
    view.name === 'lesson'
      ? lessons.find((l) => String(l.id) === String(view.lessonId)) || null
      : null;

  const currentLessonMindMap = useMemo<MindMapData | null>(() => {
    if (!currentLesson) return null;
    const item = savedItems.find(
      (i) => i.type === 'mindmap' && String(i.lesson_id) === String(currentLesson.id) && i.content
    );
    if (!item?.content) return null;
    try {
      return JSON.parse(item.content) as MindMapData;
    } catch {
      return null;
    }
  }, [currentLesson, savedItems]);

  return (
    <div className="academy-bg relative min-h-screen text-slate-100">
      <GlobalWatermark />
      <Navbar
        user={user}
        activeRoute={activeRouteKey}
        unreadLessons={unreadLessons}
        onNavigate={handleNavbarNavigate}
        onOpenStudentLogin={() =>
          setAuthModal({ open: true, portal: 'student', mode: 'login' })
        }
        onOpenLesson={(lesson) => handleOpenLesson(lesson, 'content')}
        onMarkNotificationsRead={markNotificationsRead}
        onLogout={handleLogout}
      />

      {dbPermissionRequired && (
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 sm:p-5 backdrop-blur-xl">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/35">
                  <Database className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-amber-200 sm:text-base">
                    مطلوب تفعيل صلاحيات الجداول في Supabase
                  </h2>
                  <p className="mt-1 text-xs leading-6 text-slate-200 sm:text-sm">
                    الاتصال بمشروع Supabase ناجح، لكن الجداول ترفض القراءة حالياً (
                    <span dir="ltr" className="font-mono text-amber-300">
                      permission denied
                    </span>
                    ). انسخ أمر SQL التالي وشغّله مرة واحدة داخل{' '}
                    <strong className="text-white">Supabase SQL Editor</strong> ثم اضغط إعادة الفحص:
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(SUPABASE_FIX_SQL);
                      setCopiedSql(true);
                      notify('success', 'تم نسخ أمر SQL بنجاح');
                      setTimeout(() => setCopiedSql(false), 2200);
                    } catch {
                      notify('error', 'تعذر النسخ التلقائي، يمكنك تحديد النص ونسخه يدوياً');
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 active:scale-95"
                >
                  {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSql ? 'تم النسخ' : 'نسخ أمر SQL'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadPublicData()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/10 active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>إعادة الفحص</span>
                </button>
              </div>
            </div>
            <pre
              dir="ltr"
              className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#070714]/90 p-3 text-left font-mono text-[11px] leading-5 text-cyan-200"
            >
              {SUPABASE_FIX_SQL}
            </pre>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {view.name === 'home' && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <LandingPage
              user={user}
              stats={publicStats}
              lessons={lessons}
              lessonsLoading={lessonsLoading}
              onOpenAuth={(portal, mode = 'login') =>
                setAuthModal({ open: true, portal, mode })
              }
              onGoToDashboard={() =>
                setView(
                  isStaff
                    ? { name: 'admin', tab: 'overview' }
                    : { name: 'student', tab: 'lessons' }
                )
              }
              onOpenLesson={(lesson) => handleOpenLesson(lesson, 'content')}
              onOpenPrivacy={() => setPrivacyOpen(true)}
            />
          </motion.div>
        )}

        {view.name === 'admin' && user && isStaff && (
          <motion.div
            key="admin"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <AdminDashboard
              user={user}
              activeTab={view.tab}
              onTabChange={(tab) => setView({ name: 'admin', tab })}
              lessons={lessons}
              onRefreshLessons={loadAuthedData}
              onOpenLesson={(lesson) => handleOpenLesson(lesson, 'content')}
              onUserUpdated={setUser}
              onNotify={notify}
              onLogout={handleLogout}
            />
          </motion.div>
        )}

        {view.name === 'student' && user && (
          <motion.div
            key="student"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <StudentPortal
              user={user}
              activeTab={view.tab}
              onTabChange={(tab) => setView({ name: 'student', tab })}
              lessons={lessons}
              lessonsLoading={lessonsLoading}
              savedItems={savedItems}
              unreadLessons={unreadLessons}
              onMarkNotificationsRead={markNotificationsRead}
              onOpenLesson={handleOpenLesson}
              onToggleFavorite={handleToggleFavorite}
              onDeleteSavedItem={handleDeleteSavedItem}
              onUserUpdated={setUser}
              onNotify={notify}
              onLogout={handleLogout}
            />
          </motion.div>
        )}

        {view.name === 'lesson' && user && currentLesson && (
          <motion.div
            key={`lesson-${currentLesson.id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <LessonDetailPage
              lesson={currentLesson}
              initialMode={view.mode}
              autoAction={view.autoAction}
              isFavorite={savedItems.some(
                (i) => i.type === 'favorite' && String(i.lesson_id) === String(currentLesson.id)
              )}
              isCompleted={savedItems.some(
                (i) => i.type === 'progress' && String(i.lesson_id) === String(currentLesson.id)
              )}
              savedMindMap={currentLessonMindMap}
              onBack={() => {
                if (view.returnTo === 'admin' && isStaff) {
                  setView({ name: 'admin', tab: 'lessons' });
                } else if (view.returnTo === 'home') {
                  setView({ name: 'home' });
                } else {
                  setView({ name: 'student', tab: 'lessons' });
                }
              }}
              onToggleFavorite={handleToggleFavorite}
              onToggleCompleted={handleToggleCompleted}
              onSavedMindMap={handleSavedMindMap}
              onNotify={notify}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        open={authModal.open}
        portal={authModal.portal}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSuccess={handleAuthSuccess}
        onOpenPrivacy={() => setPrivacyOpen(true)}
      />

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
