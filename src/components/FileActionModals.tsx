import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Download,
  FileText,
  Loader2,
  Mic,
  Network,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../lib/api';
import { buildInstantMindMap, downloadMindMapAsPng } from '../lib/exportMindMapImage';
import type { ChatMessageRecord, LessonFile, MindMapBranch, MindMapData } from '../types';
import { GTI_LOGO_URL, LoadingSpinner } from './BrandLogo';

function getFileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? `.${parts.pop()}` : '';
}

/* ============================================================================
 * 1. In-Page File Preview Modal (PDF, Image, Word, Excel, PowerPoint, Text)
 *    Strictly inside the page — never opens a new tab or leaves the site.
 * ========================================================================== */
export function FilePreviewModal({
  file,
  onClose,
}: {
  file: LessonFile | null;
  onClose: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [officeEngine, setOfficeEngine] = useState<'office' | 'google'>('office');

  const ext = file ? getFileExtension(file.file_name) : '';
  const isPdf = Boolean(file && (file.file_type === 'pdf' || ext === '.pdf'));
  const isImage = Boolean(
    file &&
      (file.file_type === 'image' ||
        ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'].includes(ext))
  );
  const isText = Boolean(file && ['.txt', '.csv', '.json', '.md'].includes(ext));
  const isOffice = Boolean(
    file &&
      (file.file_type === 'word' ||
        file.file_type === 'excel' ||
        file.file_type === 'ppt' ||
        ['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx'].includes(ext))
  );

  useEffect(() => {
    if (!file) return;
    let active = true;
    let createdUrl: string | null = null;
    setError(null);
    setBlobUrl(null);
    setTextContent(null);
    setImgZoom(1);
    setOfficeEngine('office');

    if (isPdf || isImage || isText) {
      setLoading(true);
      api
        .fetchFileBlob(file.id)
        .then(async (blob) => {
          if (!active) return;
          if (isText) {
            setTextContent(await blob.text());
          } else {
            const typedBlob = isPdf
              ? new Blob([blob], { type: 'application/pdf' })
              : blob;
            createdUrl = URL.createObjectURL(typedBlob);
            setBlobUrl(createdUrl);
          }
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'تعذر فتح الملف');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file, isPdf, isImage, isText]);

  const officeEmbedUrl = file
    ? officeEngine === 'office'
      ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(file.file_url)}`
      : `https://docs.google.com/gview?url=${encodeURIComponent(file.file_url)}&embedded=true`
    : '';

  return (
    <AnimatePresence>
      {file && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-2 sm:p-5 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-blue-500/35 shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#12122E]/95 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300 border border-blue-500/35">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-bold text-white sm:text-base">
                    {file.file_name}
                  </h3>
                  <p className="text-[11px] text-slate-400">معاينة مباشرة داخل المنصة</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isImage && blobUrl && (
                  <div className="flex items-center rounded-xl border border-white/12 bg-[#0A0A1A]/80 p-1">
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      aria-label="تصغير الصورة"
                      className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                    <span className="min-w-[44px] text-center text-xs font-bold text-slate-200 tabular-nums">
                      {Math.round(imgZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      aria-label="تكبير الصورة"
                      className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImgZoom(1)}
                      aria-label="إعادة ضبط"
                      className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {isOffice && (
                  <div className="flex items-center rounded-xl border border-white/12 bg-[#0A0A1A]/80 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setOfficeEngine('office')}
                      className={`rounded-lg px-2.5 py-1 font-bold transition ${
                        officeEngine === 'office'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Office
                    </button>
                    <button
                      type="button"
                      onClick={() => setOfficeEngine('google')}
                      className={`rounded-lg px-2.5 py-1 font-bold transition ${
                        officeEngine === 'google'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      عارض بديل
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="إغلاق المعاينة"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-white"
                >
                  <X className="h-4 w-4" />
                  <span>إغلاق</span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="relative flex-1 overflow-auto bg-[#070714]">
              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <LoadingSpinner label="جاري فتح الملف داخل الصفحة..." />
                </div>
              ) : error ? (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                  <p className="text-sm font-bold text-rose-300">{error}</p>
                </div>
              ) : isPdf && blobUrl ? (
                <object
                  data={`${blobUrl}#toolbar=1&navpanes=0`}
                  type="application/pdf"
                  className="h-full w-full"
                >
                  <iframe
                    src={`https://docs.google.com/gview?url=${encodeURIComponent(file.file_url)}&embedded=true`}
                    title={file.file_name}
                    className="h-full w-full border-0"
                  />
                </object>
              ) : isImage && blobUrl ? (
                <div className="flex min-h-full items-center justify-center p-4">
                  <img
                    src={blobUrl}
                    alt={file.file_name}
                    style={{ transform: `scale(${imgZoom})`, transformOrigin: 'center center' }}
                    className="max-h-[74vh] max-w-full rounded-xl object-contain shadow-2xl transition-transform duration-150"
                  />
                </div>
              ) : isText && textContent !== null ? (
                <pre className="whitespace-pre-wrap p-6 text-sm leading-8 text-slate-100 font-sans">
                  {textContent}
                </pre>
              ) : isOffice ? (
                <iframe
                  key={officeEngine}
                  src={officeEmbedUrl}
                  title={file.file_name}
                  className="h-full w-full border-0 bg-white"
                />
              ) : (
                <iframe
                  src={`https://docs.google.com/gview?url=${encodeURIComponent(file.file_url)}&embedded=true`}
                  title={file.file_name}
                  className="h-full w-full border-0 bg-white"
                />
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 2. In-Page Per-File AI Tutor Modal (Auto-explains exact file with Text+Voice)
 * ========================================================================== */
export function FileAiTutorModal({
  file,
  onClose,
  onNotify,
}: {
  file: LessonFile | null;
  onClose: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  // Original working voice playback (server-side Gemini 3.8 TTS WAV) + true pause/resume
  const [audioState, setAudioState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);

  // Mic recording -> Gemini 3.5 Transcribe
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setActiveAudioId(null);
    setAudioState('idle');
    setLoadingAudioId(null);
  }, []);

  const startAudio = useCallback(
    async (record: ChatMessageRecord) => {
      stopAudio();
      try {
        let dataUrl = audioCacheRef.current.get(record.id);
        if (!dataUrl) {
          setLoadingAudioId(record.id);
          const res = await api.synthesizeSpeech(record.answer);
          dataUrl = `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`;
          audioCacheRef.current.set(record.id, dataUrl);
        }

        const audio = new Audio(dataUrl);
        audioRef.current = audio;
        setActiveAudioId(record.id);
        audio.onended = () => {
          audioRef.current = null;
          setActiveAudioId(null);
          setAudioState('idle');
        };
        audio.onerror = () => {
          audioRef.current = null;
          setActiveAudioId(null);
          setAudioState('idle');
        };
        await audio.play();
        setAudioState('playing');
      } catch (err) {
        audioRef.current = null;
        setActiveAudioId(null);
        setAudioState('idle');
        onNotify('error', err instanceof Error ? err.message : 'اضغط بدء الشرح للاستماع');
      } finally {
        setLoadingAudioId(null);
      }
    },
    [onNotify, stopAudio]
  );

  /** Pause strictly in place — preserves audioRef and exact currentTime */
  const pauseAudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setAudioState('paused');
    }
  }, []);

  /** Resume strictly from exact saved currentTime — never restarts from 0 */
  const resumeAudio = useCallback(async () => {
    if (audioRef.current) {
      try {
        await audioRef.current.play();
        setAudioState('playing');
      } catch {
        setAudioState('paused');
      }
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    stopAudio();
    onClose();
  }, [onClose, stopAudio]);

  // Cleanup when modal closes or unmounts
  useEffect(() => {
    if (!file) {
      stopAudio();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setRecording(false);
    }
  }, [file, stopAudio]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  // Close with Escape key and stop audio cleanly
  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, handleCloseModal]);

  // Auto-explain exact file immediately when opened
  useEffect(() => {
    if (!file) return;
    let active = true;
    stopAudio();
    setMessages([]);
    setQuestion('');
    setSending(true);

    api
      .explainFileWithAi(file.id)
      .then((res) => {
        if (!active) return;
        setMessages([res.record]);
      })
      .catch((err) => {
        if (!active) return;
        onNotify('error', err instanceof Error ? err.message : 'تعذر شرح الملف بالبوت');
      })
      .finally(() => {
        if (active) setSending(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!file) return;
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    setQuestion('');
    setSending(true);
    try {
      const history = messages.map((m) => ({ question: m.question, answer: m.answer }));
      const res = await api.chatAboutFileWithAi(file.id, trimmed, history);
      setMessages((prev) => [...prev, res.record]);
    } catch (err) {
      setQuestion(trimmed);
      onNotify('error', err instanceof Error ? err.message : 'تعذر إرسال السؤال');
    } finally {
      setSending(false);
    }
  };

  const handleToggleMic = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify('error', 'متصفحك لا يدعم تسجيل الصوت');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          onNotify('error', 'التسجيل قصير جداً');
          return;
        }
        setTranscribing(true);
        try {
          const res = await api.transcribeAudio(blob);
          if (res.text) {
            setQuestion((prev) => (prev ? `${prev} ${res.text}` : res.text));
          } else {
            onNotify('error', 'لم يتم التعرف على صوت واضح');
          }
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'تعذر تحويل الصوت لنص');
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      onNotify('error', 'يرجى السماح بصلاحية الميكروفون');
    }
  };

  return (
    <AnimatePresence>
      {file && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-2 sm:p-5 backdrop-blur-md"
          onClick={handleCloseModal}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-violet-500/40 shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#141434]/95 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 text-white shadow-lg shadow-violet-500/30">
                  <Bot className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-white sm:text-base">
                    شرح الملف بالبوت الذكي
                  </h3>
                  <p className="truncate text-xs text-violet-200 max-w-[210px] sm:max-w-md">
                    {file.file_name}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-white"
                >
                  <X className="h-4 w-4" />
                  <span>إغلاق</span>
                </button>
              </div>
            </div>

            {/* Chat stream */}
            <div className="relative flex-1 overflow-hidden bg-[#09091A]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
              >
                <img
                  src={GTI_LOGO_URL}
                  alt=""
                  draggable={false}
                  className="w-[min(70%,460px)] object-contain opacity-[0.065]"
                />
              </div>
              <div className="relative z-10 h-full space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
              {messages.map((rec) => {
                const msgAudioState = activeAudioId === rec.id ? audioState : 'idle';
                const isLoadingAudio = loadingAudioId === rec.id;
                return (
                  <div key={rec.id} className="space-y-3">
                    <div className="flex items-start justify-start gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        <User className="h-4 w-4" />
                      </span>
                      <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-blue-500/25 bg-blue-500/12 px-4 py-2.5 text-sm text-white">
                        {rec.question}
                      </div>
                    </div>

                    <div className="flex items-start justify-end gap-2.5">
                      <div className="w-full max-w-[90%] rounded-2xl rounded-tl-sm border border-violet-500/30 bg-[#161638] px-4 py-3.5 text-sm leading-7 text-slate-100">
                        <div className="whitespace-pre-line">{rec.answer}</div>
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3">
                          {isLoadingAudio ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl bg-violet-500/20 border border-violet-400/35 px-4 py-2 text-[13px] font-bold text-violet-100 opacity-80"
                            >
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>جاري تجهيز الصوت...</span>
                            </button>
                          ) : msgAudioState === 'idle' ? (
                            <button
                              type="button"
                              onClick={() => void startAudio(rec)}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-violet-600 to-blue-600 px-4 py-2 text-[13px] font-bold text-white shadow-sm shadow-violet-600/25 transition hover:brightness-110 active:scale-[0.98]"
                            >
                              🔊 بدء الشرح
                            </button>
                          ) : msgAudioState === 'playing' ? (
                            <button
                              type="button"
                              onClick={pauseAudio}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-amber-600 to-orange-500 px-4 py-2 text-[13px] font-bold text-white shadow-sm shadow-amber-600/25 transition hover:brightness-110 active:scale-[0.98]"
                            >
                              ⏸️ إيقاف مؤقت
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void resumeAudio()}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-500 px-4 py-2 text-[13px] font-bold text-white shadow-sm shadow-emerald-600/25 transition hover:brightness-110 active:scale-[0.98]"
                            >
                              ▶️ مواصلة
                            </button>
                          )}
                        </div>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-white">
                        <Bot className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex flex-col items-center justify-center py-6">
                  {messages.length === 0 ? (
                    <LoadingSpinner label={`جاري قراءة وشرح "${file.file_name}" بالذكاء الاصطناعي...`} />
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-violet-500/30 bg-[#171738] px-4 py-3 text-xs font-medium text-violet-200">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>المعلم الذكي يكتب الإجابة...</span>
                    </div>
                  )}
                </div>
              )}
              <div ref={endRef} />
              </div>
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-white/10 bg-[#101028] p-3 sm:p-4"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={transcribing || sending}
                  onClick={handleToggleMic}
                  aria-label={recording ? 'إيقاف التسجيل' : 'تحدث بالميكروفون'}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
                    recording
                      ? 'border-rose-500 bg-rose-500/25 text-rose-200'
                      : 'border-white/12 bg-white/5 text-cyan-300 hover:border-cyan-400/50'
                  } disabled:opacity-50`}
                >
                  {transcribing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : recording ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={recording || sending}
                  placeholder={
                    recording
                      ? 'جاري التسجيل... اضغط للإيقاف'
                      : transcribing
                        ? 'جاري تحويل الصوت إلى نص...'
                        : 'اسأل البوت أي سؤال حول هذا الملف...'
                  }
                  className="h-11 flex-1 rounded-xl border border-white/12 bg-[#0A0A1A]/85 px-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400"
                />
                <button
                  type="submit"
                  disabled={!question.trim() || sending || recording}
                  className="btn-gradient-primary flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-50 shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">إرسال</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 3. In-Page Per-File Interactive Mind Map Modal (Zoom, Pan, Save, Close)
 * ========================================================================== */
const BRANCH_STYLES: Record<
  MindMapBranch['color'],
  { border: string; bg: string; title: string; dot: string }
> = {
  violet: {
    border: 'border-violet-400/50',
    bg: 'from-violet-600/30 to-violet-950/70',
    title: 'text-violet-200',
    dot: 'bg-violet-400',
  },
  blue: {
    border: 'border-blue-400/50',
    bg: 'from-blue-600/30 to-blue-950/70',
    title: 'text-blue-200',
    dot: 'bg-blue-400',
  },
  cyan: {
    border: 'border-cyan-400/50',
    bg: 'from-cyan-600/30 to-cyan-950/70',
    title: 'text-cyan-200',
    dot: 'bg-cyan-400',
  },
  gold: {
    border: 'border-amber-400/50',
    bg: 'from-amber-600/30 to-amber-950/70',
    title: 'text-amber-200',
    dot: 'bg-amber-400',
  },
  emerald: {
    border: 'border-emerald-400/50',
    bg: 'from-emerald-600/30 to-emerald-950/70',
    title: 'text-emerald-200',
    dot: 'bg-emerald-400',
  },
  rose: {
    border: 'border-rose-400/50',
    bg: 'from-rose-600/30 to-rose-950/70',
    title: 'text-rose-200',
    dot: 'bg-rose-400',
  },
};

export function FileMindMapModal({
  file,
  lessonDescription,
  onClose,
  onSavedMindMap,
  onNotify,
}: {
  file: LessonFile | null;
  lessonDescription?: string;
  onClose: () => void;
  onSavedMindMap: (lessonId: string, mindMap: MindMapData) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [isAiReady, setIsAiReady] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const enrichWithAi = useCallback(
    async (target: LessonFile) => {
      setEnriching(true);
      try {
        const res = await api.generateFileMindMap(target.id);
        if (res?.mindMap?.branches?.length) {
          setMindMap(res.mindMap);
          setIsAiReady(true);
        }
      } catch {
        // Keep the instant offline outline cleanly visible without blocking the student
      } finally {
        setEnriching(false);
      }
    },
    []
  );

  // Instant display on open (zero hang, works even on slow internet) + background AI enrichment
  useEffect(() => {
    if (!file) return;
    setSavedOk(false);
    setIsAiReady(false);
    const instant = buildInstantMindMap(file.file_name, file.file_name, lessonDescription);
    setMindMap(instant);
    void enrichWithAi(file);
  }, [file, lessonDescription, enrichWithAi]);

  // Escape key immediately closes the modal
  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, onClose]);

  const handleSaveAsImage = async () => {
    if (!file || !mindMap) return;
    try {
      downloadMindMapAsPng(mindMap, file.file_name);
      setSavedOk(true);
      onNotify('success', 'تم حفظ الخريطة الذهنية كصورة بنجاح');
      setTimeout(() => setSavedOk(false), 2400);

      // Also save in Supabase student_saved in the background
      api
        .saveMindMap(file.lesson_id, mindMap)
        .then(() => onSavedMindMap(file.lesson_id, mindMap))
        .catch(() => {});
    } catch {
      onNotify('error', 'تعذر حفظ صورة الخريطة الذهنية');
    }
  };

  if (!file || !mindMap) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col bg-[#080816]"
      role="dialog"
      aria-modal="true"
      aria-label={`خريطة ذهنية لملف ${file.file_name}`}
    >
      {/* Fixed low-opacity G.T.I watermark in mind map background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
      >
        <img
          src={GTI_LOGO_URL}
          alt=""
          draggable={false}
          className="w-[min(82vw,680px)] max-h-[60vh] object-contain opacity-[0.065]"
        />
      </div>
      {/* Prominent Fixed Top Header — Always visible & clickable */}
      <header className="sticky top-0 z-20 border-b border-white/15 bg-[#12122E] px-4 py-3 sm:px-6 shadow-xl">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-[14px] font-bold text-white shadow-lg shadow-rose-600/30 transition hover:bg-rose-500 active:scale-95"
          >
            <ArrowRight className="h-5 w-5 shrink-0" />
            <span>رجوع للدرس</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={enriching}
              onClick={() => enrichWithAi(file)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-600/25 px-3.5 py-2 text-[13px] font-bold text-white transition hover:bg-violet-600/40 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 shrink-0 ${enriching ? 'animate-spin' : ''}`} />
              <span>{enriching ? 'جاري التفصيل...' : 'تحديث بالذكاء'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAsImage}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold text-white shadow-md transition active:scale-95 ${
                savedOk
                  ? 'bg-emerald-600'
                  : 'bg-gradient-to-l from-amber-600 to-orange-500 hover:brightness-110'
              }`}
            >
              {savedOk ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : (
                <Download className="h-4 w-4 shrink-0" />
              )}
              <span>{savedOk ? 'تم الحفظ' : 'حفظ الخريطة'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق الخريطة الذهنية"
              className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-rose-600 hover:border-rose-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Simple, Static, Smooth-Scrolling Vertical Mind Map Cards */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-3xl">
          {/* Top Main Title Card */}
          <div className="rounded-3xl border border-white/25 bg-gradient-to-l from-violet-600 via-blue-600 to-cyan-600 p-6 text-center shadow-[0_20px_50px_-20px_rgba(139,92,246,0.65)] sm:p-8">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-200">
              <Network className="h-4 w-4" />
              <span>خريطة ذهنية منظّمة</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-extrabold leading-snug text-white sm:text-3xl">
              {mindMap.title}
            </h2>
            {mindMap.subtitle && (
              <p className="mt-2 text-sm leading-relaxed text-slate-100">{mindMap.subtitle}</p>
            )}
            {enriching && (
              <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-black/25 px-3 py-1.5 text-xs font-medium text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>جاري إثراء الخريطة من محتوى الملف بالذكاء الاصطناعي...</span>
              </p>
            )}
            {!enriching && isAiReady && (
              <p className="mt-2 text-xs font-medium text-emerald-200">
                ✓ تم التوليد الكامل بالذكاء الاصطناعي
              </p>
            )}
          </div>

          {/* Vertical Branch Cards with Clean Static Connectors */}
          <div className="flex flex-col items-center">
            {mindMap.branches.map((branch, idx) => {
              const style = BRANCH_STYLES[branch.color] || BRANCH_STYLES.violet;
              return (
                <div key={branch.id} className="flex w-full flex-col items-center">
                  <div className="h-6 w-0.5 bg-gradient-to-b from-violet-400/70 to-blue-400/40" />
                  <section
                    className={`w-full rounded-2xl border bg-gradient-to-br p-5 sm:p-6 ${style.border} ${style.bg}`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 font-display text-sm font-extrabold text-white tabular-nums`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className={`font-display text-lg font-extrabold ${style.title}`}>
                          {branch.label}
                        </h3>
                        {branch.summary && (
                          <p className="mt-1 text-sm leading-relaxed text-slate-200">
                            {branch.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    {branch.children.length > 0 && (
                      <ul className="mt-4 space-y-2.5 border-t border-white/12 pt-4">
                        {branch.children.map((child) => (
                          <li
                            key={child.id}
                            className="flex items-start gap-3 rounded-xl bg-[#0A0A1A]/65 px-4 py-3 text-right"
                          >
                            <span
                              className={`mt-2 h-2 w-2 shrink-0 rounded-full ${style.dot}`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-bold leading-relaxed text-white">
                                {child.label}
                              </p>
                              {child.note && (
                                <p className="mt-1 text-xs leading-6 text-slate-300">
                                  {child.note}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              );
            })}
          </div>

          {/* Bottom Back Button for convenience after scrolling */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 pb-6">
            <button
              type="button"
              onClick={handleSaveAsImage}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-gradient-to-l from-amber-600 to-orange-500 px-6 py-3 text-[14px] font-bold text-white shadow-lg transition hover:brightness-110 active:scale-95"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>حفظ الخريطة كصورة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-[14px] font-bold text-white transition hover:bg-rose-600 hover:border-rose-500 active:scale-95"
            >
              <ArrowRight className="h-4 w-4 shrink-0" />
              <span>رجوع للدرس</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

