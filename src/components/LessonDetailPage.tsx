import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Heart,
  Image as ImageIcon,
  Network,
  Play,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatArabicDate, getYouTubeEmbedUrl } from '../lib/youtube';
import type { Lesson, LessonFile, MindMapData } from '../types';
import { CardWatermark } from './BrandLogo';
import { AiTutorPanel } from './AiTutorPanel';
import {
  FileAiTutorModal,
  FileMindMapModal,
  FilePreviewModal,
} from './FileActionModals';
import { MindMapCanvas } from './MindMapCanvas';

export type LessonViewMode = 'content' | 'bot' | 'mindmap';

interface LessonDetailPageProps {
  lesson: Lesson;
  initialMode?: LessonViewMode;
  autoAction?: 'explain' | 'mindmap' | null;
  isFavorite: boolean;
  isCompleted: boolean;
  savedMindMap: MindMapData | null;
  onBack: () => void;
  onToggleFavorite: (lessonId: string) => void;
  onToggleCompleted: (lessonId: string, next: boolean) => void;
  onSavedMindMap: (lessonId: string, mindMap: MindMapData) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

function getFileIcon(type: string) {
  if (type === 'image') return <ImageIcon className="h-5 w-5 text-cyan-400 shrink-0" />;
  if (type === 'excel') return <FileSpreadsheet className="h-5 w-5 text-emerald-400 shrink-0" />;
  if (type === 'word') return <FileText className="h-5 w-5 text-blue-400 shrink-0" />;
  return <FileText className="h-5 w-5 text-rose-400 shrink-0" />;
}

export function LessonDetailPage({
  lesson,
  initialMode = 'content',
  autoAction = null,
  isFavorite,
  isCompleted,
  savedMindMap,
  onBack,
  onToggleFavorite,
  onToggleCompleted,
  onSavedMindMap,
  onNotify,
}: LessonDetailPageProps) {
  const files = lesson.files ?? [];
  const embedUrl = getYouTubeEmbedUrl(lesson.youtube_url);

  // Per-file in-page modals
  const [previewFile, setPreviewFile] = useState<LessonFile | null>(null);
  const [botFile, setBotFile] = useState<LessonFile | null>(null);
  const [mindMapFile, setMindMapFile] = useState<LessonFile | null>(null);

  // Per-file download progress bars (fileId -> 0..100)
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});

  // Fallback for lesson-level bot/mindmap if launched from card on a lesson with no files
  const [fallbackMode, setFallbackMode] = useState<LessonViewMode>('content');
  const [explainTrigger, setExplainTrigger] = useState(0);
  const [mindMapTrigger, setMindMapTrigger] = useState(0);

  useEffect(() => {
    setPreviewFile(null);
    setBotFile(null);
    setMindMapFile(null);
    setFallbackMode('content');

    if (initialMode === 'bot' || autoAction === 'explain') {
      if (files.length > 0) {
        setBotFile(files[0]);
      } else {
        setFallbackMode('bot');
        setExplainTrigger((c) => c + 1);
      }
    } else if (initialMode === 'mindmap' || autoAction === 'mindmap') {
      if (files.length > 0) {
        setMindMapFile(files[0]);
      } else {
        setFallbackMode('mindmap');
        setMindMapTrigger((c) => c + 1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, initialMode, autoAction]);

  // In-page file download with live progress bar (NO new tab, NO leaving site)
  const handleDownloadFile = async (file: LessonFile) => {
    if (downloadProgress[file.id] !== undefined) return;
    setDownloadProgress((prev) => ({ ...prev, [file.id]: 8 }));
    try {
      const blob = await api.downloadFileWithProgress(file.id, (percent) => {
        setDownloadProgress((prev) => ({ ...prev, [file.id]: percent }));
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = file.file_name;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      onNotify('success', 'تم تنزيل الدرس بنجاح');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تنزيل الملف');
    } finally {
      setTimeout(() => {
        setDownloadProgress((prev) => {
          const copy = { ...prev };
          delete copy[file.id];
          return copy;
        });
      }, 1200);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 py-2 text-sm font-bold text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة إلى الدروس</span>
        </button>

        <div className="flex items-center gap-2.5">
          {fallbackMode !== 'content' && (
            <button
              type="button"
              onClick={() => setFallbackMode('content')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-blue-400/35 bg-blue-500/15 px-4 py-2 text-xs font-bold text-blue-200 transition hover:bg-blue-500/25"
            >
              <Play className="h-3.5 w-3.5" />
              <span>عرض الفيديو والملفات</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleCompleted(lesson.id, !isCompleted)}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition active:scale-95 ${
              isCompleted
                ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-200'
                : 'border-white/12 bg-white/5 text-slate-200 hover:border-emerald-400/40'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <Circle className="h-4 w-4 text-slate-400" />
            )}
            <span>{isCompleted ? 'تم إكمال الدرس' : 'تحديد كمكتمل'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(lesson.id)}
            aria-label={isFavorite ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
            className={`inline-flex h-[42px] items-center gap-2 rounded-xl border px-4 text-xs font-bold transition active:scale-95 ${
              isFavorite
                ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                : 'border-white/12 bg-white/5 text-slate-200 hover:border-rose-400/40'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
            <span>{isFavorite ? 'في المفضلة' : 'مفضلة'}</span>
          </button>
        </div>
      </div>

      {/* Lesson Header */}
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 font-display text-lg font-extrabold text-white shadow-lg shadow-violet-600/35 tabular-nums">
          {lesson.lesson_number}
        </span>
        <div>
          <p className="text-xs text-slate-400">
            الدرس رقم {lesson.lesson_number} · {formatArabicDate(lesson.created_at)} · {files.length}{' '}
            ملفات مرفقة
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">
            {lesson.title}
          </h1>
        </div>
      </div>

      {fallbackMode === 'content' && (
        <div className="space-y-6">
          {/* Embedded YouTube Player */}
          <div className="overflow-hidden rounded-3xl border border-white/12 bg-black shadow-[0_24px_70px_-25px_rgba(59,130,246,0.45)]">
            {embedUrl ? (
              <div className="aspect-video w-full">
                <iframe
                  src={embedUrl}
                  title={lesson.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
            ) : (
              <div className="flex aspect-video w-full flex-col items-center justify-center bg-[#0F0F26] p-8 text-center">
                <Play className="h-12 w-12 text-slate-500" />
                <p className="mt-3 text-sm font-bold text-slate-300">
                  لا يوجد رابط فيديو يوتيوب مضمّن لهذا الدرس حالياً.
                </p>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-white">وصف الدرس ومحاوره</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-8 text-slate-300">
              {lesson.description || 'لا يوجد وصف نصي مضاف لهذا الدرس.'}
            </p>
          </div>

          {/* Attached Files Section — 4 dedicated buttons underneath EACH file */}
          <div className="glass-panel rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-white">
              الملفات والمرفقات ({files.length})
            </h2>

            {files.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">
                لا توجد ملفات مرفقة لهذا الدرس حالياً.
              </p>
            ) : (
              <ul className="mt-4 space-y-4">
                {files.map((file) => {
                  const progress = downloadProgress[file.id];
                  const isDownloading = progress !== undefined;
                  return (
                    <li
                      key={file.id}
                      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A1A]/70 p-4 transition hover:border-violet-400/35"
                    >
                      <CardWatermark className="absolute top-3 left-3 h-7 w-auto opacity-[0.14]" />
                      {/* File name & type */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                          {getFileIcon(file.file_type)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-white sm:text-base">
                            {file.file_name}
                          </p>
                          <p className="text-[11px] uppercase text-slate-400">{file.file_type}</p>
                        </div>
                      </div>

                      {/* 4 Clear Colored Buttons in a 2×2 Grid under THIS file */}
                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-center text-[14px] font-bold leading-snug text-white shadow-sm shadow-blue-600/30 transition hover:bg-blue-500 active:scale-[0.98] whitespace-normal break-words"
                        >
                          <Eye className="h-4 w-4 shrink-0 text-white" />
                          <span>فتح الدرس</span>
                        </button>

                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadFile(file)}
                          className="flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-center text-[14px] font-bold leading-snug text-white shadow-sm shadow-emerald-600/30 transition hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-75 whitespace-normal break-words"
                        >
                          <Download className="h-4 w-4 shrink-0 text-white" />
                          <span>
                            {isDownloading ? `جاري التنزيل ${progress}%` : 'تنزيل الدرس'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBotFile(file)}
                          className="flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-center text-[14px] font-bold leading-snug text-white shadow-sm shadow-violet-600/30 transition hover:bg-violet-500 active:scale-[0.98] whitespace-normal break-words"
                        >
                          <Bot className="h-4 w-4 shrink-0 text-white" />
                          <span>شرح الدرس بالبوت</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMindMapFile(file)}
                          className="flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-600 to-orange-500 px-3 py-2.5 text-center text-[14px] font-bold leading-snug text-white shadow-sm shadow-amber-600/30 transition hover:brightness-110 active:scale-[0.98] whitespace-normal break-words"
                        >
                          <Network className="h-4 w-4 shrink-0 text-white" />
                          <span>تحويل لخريطة ذهنية</span>
                        </button>
                      </div>

                      {/* Live Download Progress Bar */}
                      {isDownloading && (
                        <div className="mt-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-medium text-emerald-300">
                            <span>جاري تنزيل {file.file_name}...</span>
                            <span className="tabular-nums font-bold">{progress}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-150"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {fallbackMode === 'bot' && (
        <AiTutorPanel
          lesson={lesson}
          autoExplainTrigger={explainTrigger}
          onNotify={onNotify}
        />
      )}

      {fallbackMode === 'mindmap' && (
        <MindMapCanvas
          lesson={lesson}
          initialMindMap={savedMindMap}
          autoGenerateTrigger={mindMapTrigger}
          onClose={() => setFallbackMode('content')}
          onSavedMindMap={(data) => onSavedMindMap(lesson.id, data)}
          onNotify={onNotify}
        />
      )}

      {/* In-Page Per-File Modals (Never open new tabs or leave the site) */}
      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />

      <FileAiTutorModal
        file={botFile}
        onClose={() => setBotFile(null)}
        onNotify={onNotify}
      />

      <FileMindMapModal
        file={mindMapFile}
        lessonDescription={lesson.description}
        onClose={() => setMindMapFile(null)}
        onSavedMindMap={onSavedMindMap}
        onNotify={onNotify}
      />
    </div>
  );
}
