import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Download, Loader2, Network, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { buildInstantMindMap, downloadMindMapAsPng } from '../lib/exportMindMapImage';
import type { Lesson, MindMapBranch, MindMapData } from '../types';

interface MindMapCanvasProps {
  lesson: Lesson;
  initialMindMap: MindMapData | null;
  autoGenerateTrigger: number;
  onClose?: () => void;
  onSavedMindMap: (mindMap: MindMapData) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const BRANCH_STYLES: Record<
  MindMapBranch['color'],
  { border: string; bg: string; title: string; dot: string }
> = {
  violet: {
    border: 'border-violet-400/50',
    bg: 'from-violet-600/25 to-violet-950/65',
    title: 'text-violet-200',
    dot: 'bg-violet-400',
  },
  blue: {
    border: 'border-blue-400/50',
    bg: 'from-blue-600/25 to-blue-950/65',
    title: 'text-blue-200',
    dot: 'bg-blue-400',
  },
  cyan: {
    border: 'border-cyan-400/50',
    bg: 'from-cyan-600/25 to-cyan-950/65',
    title: 'text-cyan-200',
    dot: 'bg-cyan-400',
  },
  gold: {
    border: 'border-amber-400/50',
    bg: 'from-amber-600/25 to-amber-950/65',
    title: 'text-amber-200',
    dot: 'bg-amber-400',
  },
  emerald: {
    border: 'border-emerald-400/50',
    bg: 'from-emerald-600/25 to-emerald-950/65',
    title: 'text-emerald-200',
    dot: 'bg-emerald-400',
  },
  rose: {
    border: 'border-rose-400/50',
    bg: 'from-rose-600/25 to-rose-950/65',
    title: 'text-rose-200',
    dot: 'bg-rose-400',
  },
};

export function MindMapCanvas({
  lesson,
  initialMindMap,
  autoGenerateTrigger,
  onClose,
  onSavedMindMap,
  onNotify,
}: MindMapCanvasProps) {
  const [mindMap, setMindMap] = useState<MindMapData>(() => {
    return (
      initialMindMap ||
      buildInstantMindMap(
        lesson.title,
        `الدرس رقم ${lesson.lesson_number}`,
        lesson.description
      )
    );
  });
  const [enriching, setEnriching] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const handleGenerate = useCallback(async () => {
    setEnriching(true);
    try {
      const res = await api.generateMindMap(lesson.id);
      if (res?.mindMap?.branches?.length) {
        setMindMap(res.mindMap);
      }
    } catch {
      // Keep instant static cards usable even on slow/offline connections
    } finally {
      setEnriching(false);
    }
  }, [lesson.id]);

  useEffect(() => {
    if (initialMindMap) {
      setMindMap(initialMindMap);
    } else {
      setMindMap(
        buildInstantMindMap(
          lesson.title,
          `الدرس رقم ${lesson.lesson_number}`,
          lesson.description
        )
      );
      if (autoGenerateTrigger > 0) {
        void handleGenerate();
      }
    }
  }, [lesson.id, lesson.title, lesson.lesson_number, lesson.description, initialMindMap, autoGenerateTrigger, handleGenerate]);

  const handleSaveAsImage = () => {
    try {
      downloadMindMapAsPng(mindMap, `lesson_${lesson.lesson_number}_${lesson.title}`);
      setSavedOk(true);
      onNotify('success', 'تم حفظ الخريطة الذهنية كصورة بنجاح');
      setTimeout(() => setSavedOk(false), 2400);

      api
        .saveMindMap(lesson.id, mindMap)
        .then(() => onSavedMindMap(mindMap))
        .catch(() => {});
    } catch {
      onNotify('error', 'تعذر حفظ صورة الخريطة الذهنية');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#12122E] p-4">
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-[14px] font-bold text-white transition hover:bg-rose-500 active:scale-95"
          >
            <ArrowRight className="h-4 w-4 shrink-0" />
            <span>رجوع للدرس</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Network className="h-5 w-5 text-amber-400" />
            <span>الخريطة الذهنية للدرس</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={enriching}
            onClick={handleGenerate}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-600/25 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-violet-600/40 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${enriching ? 'animate-spin' : ''}`} />
            <span>{enriching ? 'جاري التفصيل...' : 'تحديث بالذكاء'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAsImage}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold text-white transition active:scale-95 ${
              savedOk
                ? 'bg-emerald-600'
                : 'bg-gradient-to-l from-amber-600 to-orange-500 hover:brightness-110'
            }`}
          >
            {savedOk ? <Check className="h-4 w-4 shrink-0" /> : <Download className="h-4 w-4 shrink-0" />}
            <span>{savedOk ? 'تم الحفظ' : 'حفظ الخريطة'}</span>
          </button>
        </div>
      </div>

      {/* Main Title Card */}
      <div className="mx-auto max-w-3xl">
        <div className="rounded-3xl border border-white/25 bg-gradient-to-l from-violet-600 via-blue-600 to-cyan-600 p-6 text-center shadow-xl sm:p-8">
          <span className="text-xs font-bold text-amber-200">الدرس #{lesson.lesson_number}</span>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
            {mindMap.title}
          </h2>
          {mindMap.subtitle && (
            <p className="mt-2 text-sm text-slate-100">{mindMap.subtitle}</p>
          )}
          {enriching && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-black/25 px-3 py-1.5 text-xs text-white">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>جاري إثراء الخريطة بالذكاء الاصطناعي...</span>
            </p>
          )}
        </div>

        {/* Static Vertical Branch Cards */}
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
                    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 font-display text-sm font-extrabold text-white tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className={`font-display text-lg font-extrabold ${style.title}`}>
                        {branch.label}
                      </h3>
                      {branch.summary && (
                        <p className="mt-1 text-sm text-slate-200">{branch.summary}</p>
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
                          <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-bold leading-relaxed text-white">
                              {child.label}
                            </p>
                            {child.note && (
                              <p className="mt-1 text-xs leading-6 text-slate-300">{child.note}</p>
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
      </div>
    </div>
  );
}
