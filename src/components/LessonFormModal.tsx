import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Trash2, Upload, Video, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../lib/api';
import { getYouTubeThumbnail, LESSON_FALLBACK_IMAGE } from '../lib/youtube';
import type { Lesson, LessonFile } from '../types';

interface LessonFormModalProps {
  open: boolean;
  editingLesson: Lesson | null;
  nextLessonNumber: number;
  onClose: () => void;
  onSaved: (lesson: Lesson, warnings?: string[]) => Promise<void> | void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function LessonFormModal({
  open,
  editingLesson,
  nextLessonNumber,
  onClose,
  onSaved,
  onNotify,
}: LessonFormModalProps) {
  const [title, setTitle] = useState('');
  const [lessonNumber, setLessonNumber] = useState<string>('1');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [existingFiles, setExistingFiles] = useState<LessonFile[]>([]);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (editingLesson) {
        setTitle(editingLesson.title);
        setLessonNumber(String(editingLesson.lesson_number));
        setYoutubeUrl(editingLesson.youtube_url || '');
        setDescription(editingLesson.description || '');
        setExistingFiles(editingLesson.files || []);
      } else {
        setTitle('');
        setLessonNumber(String(nextLessonNumber));
        setYoutubeUrl('');
        setDescription('');
        setExistingFiles([]);
      }
      setSelectedFiles([]);
      setFormError(null);
    }
  }, [open, editingLesson, nextLessonNumber]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;
    setSelectedFiles((prev) => [...prev, ...incoming].slice(0, 10));
    e.target.value = '';
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExistingFile = async (fileId: string) => {
    setDeletingFileId(fileId);
    try {
      await api.deleteLessonFile(fileId);
      setExistingFiles((prev) => prev.filter((f) => f.id !== fileId));
      onNotify('success', 'تم حذف الملف المرفق');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حذف الملف');
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      const msg = 'يرجى إدخال اسم الدرس';
      setFormError(msg);
      onNotify('error', msg);
      return;
    }
    const num = Number(lessonNumber);
    if (!Number.isFinite(num) || num < 1) {
      const msg = 'يرجى إدخال رقم درس صحيح (1 فأكثر)';
      setFormError(msg);
      onNotify('error', msg);
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('lesson_number', String(Math.floor(num)));
    formData.append('youtube_url', youtubeUrl.trim());
    formData.append('description', description.trim());
    for (const file of selectedFiles) {
      formData.append('files', file);
    }

    setSubmitting(true);
    try {
      const res = editingLesson
        ? await api.updateLesson(editingLesson.id, formData)
        : await api.createLesson(formData);
      if (!res?.lesson?.id) {
        throw new Error('لم يتم إرجاع معرف الدرس من Supabase. لم يتم تأكيد الحفظ.');
      }
      await onSaved(res.lesson, res.uploadWarnings);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ الدرس في Supabase';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const previewThumb = youtubeUrl.trim() ? getYouTubeThumbnail(youtubeUrl) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 sm:p-8 shadow-2xl border border-white/15"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="font-display text-xl font-extrabold text-white">
                  {editingLesson ? 'تعديل بيانات الدرس' : 'رفع درس جديد'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  أدخل تفاصيل الدرس وارفع المرفقات مباشرة إلى مساحة التخزين السحابية.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <label className="mb-1.5 block text-sm font-medium text-slate-200">
                    اسم الدرس
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: مقدمة في الشبكات العصبية العميقة"
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-200">
                    رقم الدرس
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={lessonNumber}
                    onChange={(e) => setLessonNumber(e.target.value)}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 px-4 py-3 text-sm text-white tabular-nums outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-200">
                  رابط فيديو يوتيوب
                </label>
                <div className="relative">
                  <Video className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-400" />
                  <input
                    type="url"
                    dir="ltr"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 py-3 pr-10 pl-4 text-left text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
                {previewThumb && previewThumb !== LESSON_FALLBACK_IMAGE && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/40">
                    <img
                      src={previewThumb}
                      alt="معاينة الصورة المصغرة لفيديو يوتيوب"
                      referrerPolicy="no-referrer"
                      className="h-36 w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-200">
                  وصف الدرس
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اكتب وصفاً واضحاً لأهداف الدرس والمحاور الرئيسية (يستخدمه البوت الذكي أيضاً في الشرح والخريطة الذهنية)..."
                  className="w-full rounded-xl border border-white/12 bg-[#0A0A1A]/75 px-4 py-3 text-sm leading-relaxed text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              {/* File upload to Supabase Storage `lessons` */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-200">
                  رفع ملفات الدرس (PDF · Word · Excel · صور)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-violet-400/40 bg-violet-500/[0.05] px-4 py-6 text-center transition hover:border-violet-400 hover:bg-violet-500/10">
                  <Upload className="h-6 w-6 text-violet-300" />
                  <span className="text-sm font-bold text-white">
                    اضغط لاختيار الملفات من جهازك
                  </span>
                  <span className="text-xs text-slate-400">
                    يدعم PDF, DOC, DOCX, XLS, XLSX, PPTX, PNG, JPG حتى 25 ميجابايت للملف
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.txt,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {selectedFiles.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {selectedFiles.map((file, idx) => (
                      <li
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-slate-200"
                      >
                        <span className="flex items-center gap-2 truncate">
                          {file.type.startsWith('image/') ? (
                            <ImageIcon className="h-4 w-4 shrink-0 text-cyan-400" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-violet-400" />
                          )}
                          <span className="truncate">{file.name}</span>
                          <span className="text-slate-400 tabular-nums shrink-0">
                            ({(file.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSelectedFile(idx)}
                          aria-label="إزالة الملف"
                          className="rounded-md p-1 text-rose-300 hover:bg-rose-500/15"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {existingFiles.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-bold text-slate-300">الملفات المرفقة حالياً:</p>
                    <ul className="space-y-2">
                      {existingFiles.map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A0A1A]/60 px-3.5 py-2.5 text-xs text-slate-200"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                            <span className="truncate">{file.file_name}</span>
                          </span>
                          <button
                            type="button"
                            disabled={deletingFileId === file.id}
                            onClick={() => removeExistingFile(file.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-rose-300 hover:bg-rose-500/15 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{deletingFileId === file.id ? 'جاري...' : 'حذف'}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs font-medium text-rose-200"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-gradient-primary rounded-xl px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                >
                  {submitting
                    ? 'جاري الرفع والحفظ...'
                    : editingLesson
                      ? 'حفظ تعديلات الدرس'
                      : 'نشر الدرس الآن'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
