import { useState } from 'react';
import { Bell, BookOpen, Heart, Home, LogOut, Menu, Settings, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Lesson, SafeUser } from '../types';
import { formatArabicDate } from '../lib/youtube';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  user: SafeUser | null;
  activeRoute: string;
  unreadLessons: Lesson[];
  onNavigate: (route: string) => void;
  onOpenStudentLogin: () => void;
  onOpenLesson: (lesson: Lesson) => void;
  onMarkNotificationsRead: () => void;
  onLogout: () => void;
}

export function Navbar({
  user,
  activeRoute,
  unreadLessons,
  onNavigate,
  onOpenStudentLogin,
  onOpenLesson,
  onMarkNotificationsRead,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const isStaff = user?.role === 'owner' || user?.role === 'teacher';

  const handleNavClick = (route: string) => {
    setMobileOpen(false);
    setNotifOpen(false);
    onNavigate(route);
  };

  const toggleNotif = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next && unreadLessons.length > 0) {
        onMarkNotificationsRead();
      }
      return next;
    });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0A0A1A]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <BrandLogo onClick={() => handleNavClick('home')} />

        {/* Zone 2: Clean single-line nav links */}
        {!user ? (
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#hero"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('home');
                document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="nav-link-glow whitespace-nowrap shrink-0"
            >
              الرئيسية
            </a>
            <a
              href="#lessons-preview"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('home');
                setTimeout(
                  () => document.getElementById('lessons-preview')?.scrollIntoView({ behavior: 'smooth' }),
                  50
                );
              }}
              className="nav-link-glow whitespace-nowrap shrink-0"
            >
              الدروس
            </a>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('home');
                setTimeout(
                  () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }),
                  50
                );
              }}
              className="nav-link-glow whitespace-nowrap shrink-0"
            >
              المميزات
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('home');
                setTimeout(
                  () => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' }),
                  50
                );
              }}
              className="nav-link-glow whitespace-nowrap shrink-0"
            >
              كيف نعمل
            </a>
          </nav>
        ) : (
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className={`nav-link-glow flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeRoute === 'home' ? 'text-white font-bold' : ''
              }`}
            >
              <Home className="h-4 w-4 text-violet-400" />
              <span>الرئيسية</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick(isStaff ? 'admin-lessons' : 'student-lessons')}
              className={`nav-link-glow flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeRoute === 'student-lessons' || activeRoute === 'admin-lessons' || activeRoute === 'admin-dashboard'
                  ? 'text-white font-bold'
                  : ''
              }`}
            >
              <BookOpen className="h-4 w-4 text-blue-400" />
              <span>{isStaff ? 'لوحة الإدارة' : 'الدروس'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('favorites')}
              className={`nav-link-glow flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeRoute === 'favorites' ? 'text-white font-bold' : ''
              }`}
            >
              <Heart className="h-4 w-4 text-rose-400" />
              <span>المفضلة</span>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={toggleNotif}
                className="nav-link-glow relative flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span className="relative">
                  <Bell className="h-4 w-4 text-amber-400" />
                  {unreadLessons.length > 0 && (
                    <span className="absolute -top-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums shadow-[0_0_10px_rgba(239,68,68,0.8)]">
                      {unreadLessons.length}
                    </span>
                  )}
                </span>
                <span>الإشعارات</span>
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="glass-panel absolute left-0 mt-3 w-80 rounded-2xl p-4 shadow-2xl border border-white/15"
                  >
                    <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                      <span className="text-sm font-bold text-white">إشعارات الدروس الجديدة</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-slate-400 hover:text-white"
                        aria-label="إغلاق"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {unreadLessons.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        لا توجد دروس جديدة غير مقروءة حالياً.
                      </p>
                    ) : (
                      <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                        {unreadLessons.map((lesson) => (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenLesson(lesson);
                            }}
                            className="flex flex-col items-start rounded-xl bg-white/5 px-3 py-2.5 text-right transition hover:bg-violet-500/15"
                          >
                            <span className="text-xs font-bold text-white">
                              درس جديد #{lesson.lesson_number}: {lesson.title}
                            </span>
                            <span className="mt-0.5 text-[11px] text-slate-400">
                              {formatArabicDate(lesson.created_at)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className={`nav-link-glow flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeRoute === 'settings' ? 'text-white font-bold' : ''
              }`}
            >
              <Settings className="h-4 w-4 text-cyan-400" />
              <span>الإعدادات</span>
            </button>
          </nav>
        )}

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={onOpenStudentLogin}
              className="btn-gradient-primary hidden sm:inline-flex items-center justify-center rounded-xl px-5 py-2 text-sm font-bold text-white whitespace-nowrap shrink-0"
            >
              ابدأ التعلم
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="hidden lg:inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-sm font-bold text-rose-200 transition hover:bg-rose-500/20 hover:text-white active:scale-95 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل خروج</span>
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="فتح القائمة"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-white/10 bg-[#0D0D22]/95 backdrop-blur-xl lg:hidden"
          >
            <div className="flex flex-col gap-2 px-4 py-4">
              {!user ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      handleNavClick('home');
                      document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="rounded-xl px-4 py-3 text-right text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    الرئيسية
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNavClick('home');
                      setTimeout(
                        () =>
                          document
                            .getElementById('lessons-preview')
                            ?.scrollIntoView({ behavior: 'smooth' }),
                        50
                      );
                    }}
                    className="rounded-xl px-4 py-3 text-right text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    الدروس
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNavClick('home');
                      setTimeout(
                        () =>
                          document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }),
                        50
                      );
                    }}
                    className="rounded-xl px-4 py-3 text-right text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    المميزات
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNavClick('home');
                      setTimeout(
                        () =>
                          document
                            .getElementById('how-it-works')
                            ?.scrollIntoView({ behavior: 'smooth' }),
                        50
                      );
                    }}
                    className="rounded-xl px-4 py-3 text-right text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    كيف نعمل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenStudentLogin();
                    }}
                    className="btn-gradient-primary mt-2 rounded-xl px-5 py-3 text-center text-sm font-bold text-white"
                  >
                    ابدأ التعلم الآن
                  </button>
                </>
              ) : (
                <>
                  <div className="mb-1 border-b border-white/10 px-4 pb-3 text-xs text-slate-400">
                    مرحباً، <span className="font-bold text-white">{user.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavClick('home')}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    <Home className="h-4 w-4 text-violet-400" />
                    <span>الرئيسية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick(isStaff ? 'admin-dashboard' : 'student-lessons')}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    <BookOpen className="h-4 w-4 text-blue-400" />
                    <span>{isStaff ? 'لوحة الإدارة' : 'الدروس'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('favorites')}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    <Heart className="h-4 w-4 text-rose-400" />
                    <span>المفضلة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMarkNotificationsRead();
                      handleNavClick('notifications');
                    }}
                    className="flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-3">
                      <Bell className="h-4 w-4 text-amber-400" />
                      <span>الإشعارات</span>
                    </span>
                    {unreadLessons.length > 0 && (
                      <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                        {unreadLessons.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('settings')}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/5"
                  >
                    <Settings className="h-4 w-4 text-cyan-400" />
                    <span>الإعدادات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout();
                    }}
                    className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-200"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>تسجيل خروج</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
