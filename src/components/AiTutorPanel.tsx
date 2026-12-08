import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  Mic,
  Send,
  Square,
  User,
  BookOpenCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ChatMessageRecord, Lesson } from '../types';
import { LoadingSpinner } from './BrandLogo';

interface AiTutorPanelProps {
  lesson: Lesson;
  autoExplainTrigger: number;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AiTutorPanel({ lesson, autoExplainTrigger, onNotify }: AiTutorPanelProps) {
  // Original working voice playback (server-side Gemini 3.8 TTS WAV) + true pause/resume
  const [audioState, setAudioState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);

  // Microphone recording -> Gemini 3.5 Transcribe
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<number>(0);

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

  useEffect(() => {
    return () => {
      stopAudio();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stopAudio]);

  useEffect(() => {
    let active = true;
    stopAudio();
    setLoadingHistory(true);
    api
      .getChatHistory(lesson.id)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch((err) => {
        if (active) {
          onNotify('error', err instanceof Error ? err.message : 'تعذر تحميل سجل المحادثة');
        }
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [lesson.id, onNotify, stopAudio]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleExplainLesson = useCallback(async () => {
    if (sending) return;
    setSending(true);
    try {
      const res = await api.explainLessonWithAi(lesson.id);
      setMessages((prev) => [...prev, res.record]);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر توليد شرح الدرس');
    } finally {
      setSending(false);
    }
  }, [lesson.id, onNotify, sending]);

  // If user clicked "شرح الدرس بالبوت" from the card/page, auto-explain once
  useEffect(() => {
    if (
      autoExplainTrigger > 0 &&
      autoExplainTrigger !== lastTriggerRef.current &&
      !loadingHistory
    ) {
      lastTriggerRef.current = autoExplainTrigger;
      handleExplainLesson();
    }
  }, [autoExplainTrigger, loadingHistory, handleExplainLesson]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    setQuestion('');
    setSending(true);
    try {
      const res = await api.askAiTutor(lesson.id, trimmed);
      setMessages((prev) => [...prev, res.record]);
    } catch (err) {
      setQuestion(trimmed);
      onNotify('error', err instanceof Error ? err.message : 'تعذر إرسال السؤال للمساعد الذكي');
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

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onNotify('error', 'متصفحك لا يدعم تسجيل الصوت من الميكروفون');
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
          onNotify('error', 'التسجيل قصير جداً، حاول التحدث بوضوح');
          return;
        }
        setTranscribing(true);
        try {
          const res = await api.transcribeAudio(blob);
          if (res.text) {
            setQuestion((prev) => (prev ? `${prev} ${res.text}` : res.text));
          } else {
            onNotify('error', 'لم يتم التعرف على كلام واضح في التسجيل');
          }
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'تعذر تحويل الصوت إلى نص');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      onNotify('error', 'يرجى السماح بصلاحية الميكروفون للتحدث مع البوت');
    }
  };

  return (
    <div className="glass-panel flex h-[600px] flex-col overflow-hidden rounded-2xl border border-violet-500/25">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#141432]/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 text-white shadow-lg shadow-violet-500/30">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">
              المعلم الذكي للدرس #{lesson.lesson_number}
            </h3>
            <p className="text-xs text-slate-400 truncate max-w-[260px] sm:max-w-md">
              يشرح بالكتابة والصوت · {lesson.title}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={sending}
          onClick={handleExplainLesson}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-l from-violet-600 to-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>اشرح لي الدرس بالكامل</span>
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
        {loadingHistory ? (
          <LoadingSpinner label="جاري استرجاع سجل محادثتك..." />
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300 border border-violet-500/30">
              <Bot className="h-8 w-8" />
            </div>
            <h4 className="mt-4 font-display text-lg font-bold text-white">
              مرحباً بك في الشرح الذكي للدرس
            </h4>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-300">
              اسألني أي سؤال عن درس &quot;{lesson.title}&quot; بالكتابة أو عبر زر الميكروفون، أو اضغط
              على &quot;اشرح لي الدرس بالكامل&quot; للبدء فوراً.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {[
                'لخّص لي أهم 3 أفكار في هذا الدرس',
                'أعطني مثالاً عملياً مبسطاً',
                'اختبرني بـ 3 أسئلة سريعة',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setQuestion(suggestion)}
                  className="rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-violet-400/50 hover:bg-violet-500/15"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((rec) => {
            const msgAudioState = activeAudioId === rec.id ? audioState : 'idle';
            const isLoadingAudio = loadingAudioId === rec.id;
            return (
              <div key={rec.id} className="space-y-3">
                {/* Student Question */}
                <div className="flex items-start justify-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    <User className="h-4 w-4" />
                  </span>
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-blue-500/25 bg-blue-500/12 px-4 py-3 text-sm leading-relaxed text-white">
                    {rec.question}
                  </div>
                </div>

                {/* Bot Answer */}
                <div className="flex items-start justify-end gap-2.5">
                  <div className="w-full max-w-[88%] rounded-2xl rounded-tl-sm border border-violet-500/25 bg-[#171738]/90 px-4 py-3.5 text-sm leading-7 text-slate-100">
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
          })
        )}

        {sending && (
          <div className="flex items-center justify-end gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-violet-500/30 bg-[#171738] px-4 py-3 text-xs font-medium text-violet-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>المعلم الذكي يجهز لك الشرح...</span>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-white">
              <Bot className="h-4 w-4" />
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="border-t border-white/10 bg-[#0F0F26]/90 p-3 sm:p-4"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={transcribing || sending}
            onClick={handleToggleMic}
            title={recording ? 'إيقاف التسجيل' : 'تحدث بالميكروفون'}
            aria-label={recording ? 'إيقاف التسجيل الصوتي' : 'بدء التسجيل الصوتي بالميكروفون'}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
              recording
                ? 'border-rose-500 bg-rose-500/25 text-rose-200 shadow-[0_0_20px_rgba(244,63,94,0.45)]'
                : 'border-white/12 bg-white/5 text-cyan-300 hover:border-cyan-400/50 hover:bg-cyan-500/15'
            } disabled:opacity-50`}
          >
            {transcribing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : recording ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>

          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              recording
                ? 'جاري التسجيل... اضغط على الميكروفون للإيقاف'
                : transcribing
                  ? 'جاري تحويل صوتك إلى نص...'
                  : 'اكتب سؤالك حول هذا الدرس هنا...'
            }
            disabled={recording || sending}
            className="h-12 flex-1 rounded-xl border border-white/12 bg-[#0A0A1A]/80 px-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25 disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={!question.trim() || sending || recording}
            className="btn-gradient-primary flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">إرسال</span>
          </button>
        </div>
      </form>
    </div>
  );
}
