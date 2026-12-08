import type { MindMapBranch, MindMapData } from '../types';

const PALETTE: Record<
  MindMapBranch['color'],
  { border: string; headerBg: string; title: string; dot: string }
> = {
  violet: { border: '#8B5CF6', headerBg: '#2A1B54', title: '#DDD6FE', dot: '#A78BFA' },
  blue: { border: '#3B82F6', headerBg: '#172854', title: '#BFDBFE', dot: '#60A5FA' },
  cyan: { border: '#06B6D4', headerBg: '#0E3345', title: '#A5F3FC', dot: '#22D3EE' },
  gold: { border: '#F59E0B', headerBg: '#3D290A', title: '#FDE68A', dot: '#FBBF24' },
  emerald: { border: '#10B981', headerBg: '#0D352B', title: '#A7F3D0', dot: '#34D399' },
  rose: { border: '#F43F5E', headerBg: '#401425', title: '#FECDD3', dot: '#FB7185' },
};

function wrapArabicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function buildInstantMindMap(title: string, subtitle: string, description?: string): MindMapData {
  const cleanTitle = title.replace(/\.[^.]+$/, '') || title;
  const rawLines = (description || '')
    .split(/[\n.!؟،]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6)
    .slice(0, 6);

  const colors: MindMapBranch['color'][] = ['violet', 'blue', 'cyan', 'gold'];

  if (rawLines.length >= 2) {
    const mid = Math.ceil(rawLines.length / 2);
    return {
      title: cleanTitle,
      subtitle: subtitle || 'ملخص سريع للدرس',
      branches: [
        {
          id: 'quick-1',
          label: 'المحاور الأساسية',
          color: colors[0],
          summary: 'أبرز النقاط المستخلصة مباشرة من وصف الدرس.',
          children: rawLines.slice(0, mid).map((line, i) => ({
            id: `q1-${i}`,
            label: line.slice(0, 90),
            note: '',
          })),
        },
        {
          id: 'quick-2',
          label: 'تفاصيل وتطبيقات إضافية',
          color: colors[1],
          summary: 'نقاط مساعدة للمراجعة السريعة.',
          children: rawLines.slice(mid).map((line, i) => ({
            id: `q2-${i}`,
            label: line.slice(0, 90),
            note: '',
          })),
        },
        {
          id: 'quick-3',
          label: 'خطوات المذاكرة والمراجعة',
          color: colors[2],
          summary: 'خطة عملية لترسيخ محتوى الملف.',
          children: [
            { id: 'q3-1', label: 'قراءة الملف بتركيز وتحديد المصطلحات الجديدة', note: '' },
            { id: 'q3-2', label: 'تلخيص أهم فكرة بأسلوبك الخاص', note: '' },
            { id: 'q3-3', label: 'تجربة مثال عملي أو سؤال البوت الذكي', note: '' },
          ],
        },
      ],
    };
  }

  return {
    title: cleanTitle,
    subtitle: subtitle || 'خريطة ذهنية سريعة — GTI-AI Academy',
    branches: [
      {
        id: 'quick-1',
        label: 'موضوع الملف الرئيسي',
        color: 'violet',
        summary: 'الفكرة المحورية التي يدور حولها هذا الدرس.',
        children: [
          { id: 'q1-1', label: cleanTitle, note: '' },
          { id: 'q1-2', label: 'التعرف على المفاهيم الأساسية والمصطلحات', note: '' },
        ],
      },
      {
        id: 'quick-2',
        label: 'أهداف التعلم',
        color: 'blue',
        summary: 'ما ستتقنه بعد مراجعة هذا الملف.',
        children: [
          { id: 'q2-1', label: 'فهم الخطوات والأفكار الرئيسية بوضوح', note: '' },
          { id: 'q2-2', label: 'ربط الجانب النظري بالتطبيق العملي', note: '' },
        ],
      },
      {
        id: 'quick-3',
        label: 'خطة المراجعة السريعة',
        color: 'gold',
        summary: 'اضغط «تحديث بالذكاء الاصطناعي» لتفصيل المحتوى أكثر.',
        children: [
          { id: 'q3-1', label: 'استعراض النقاط الأساسية وحفظ الملخص', note: '' },
          { id: 'q3-2', label: 'مناقشة أي نقطة غير واضحة مع البوت الذكي', note: '' },
        ],
      },
    ],
  };
}

export function downloadMindMapAsPng(mindMap: MindMapData, fileBaseName: string) {
  const width = 1080;
  const paddingX = 56;
  const cardWidth = width - paddingX * 2;
  const scale = 2;

  // Measure pass
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 400;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return;

  mCtx.font = '800 34px Cairo, Tajawal, sans-serif';
  const titleLines = wrapArabicText(mCtx, mindMap.title, cardWidth - 80);
  mCtx.font = '500 20px Tajawal, Cairo, sans-serif';
  const subtitleLines = wrapArabicText(mCtx, mindMap.subtitle || '', cardWidth - 80);

  const heroHeight = 84 + titleLines.length * 46 + subtitleLines.length * 30;
  let totalHeight = 60 + heroHeight + 36;

  interface MeasuredBranch {
    branch: MindMapBranch;
    headerLines: string[];
    summaryLines: string[];
    childBlocks: Array<{ labelLines: string[]; noteLines: string[]; height: number }>;
    cardHeight: number;
  }

  const measured: MeasuredBranch[] = mindMap.branches.map((branch, idx) => {
    mCtx.font = '700 25px Cairo, Tajawal, sans-serif';
    const headerLines = wrapArabicText(mCtx, `${idx + 1}. ${branch.label}`, cardWidth - 68);
    mCtx.font = '400 17px Tajawal, Cairo, sans-serif';
    const summaryLines = branch.summary
      ? wrapArabicText(mCtx, branch.summary, cardWidth - 68)
      : [];

    const childBlocks = branch.children.map((child) => {
      mCtx.font = '700 19px Tajawal, Cairo, sans-serif';
      const labelLines = wrapArabicText(mCtx, child.label, cardWidth - 104);
      mCtx.font = '400 16px Tajawal, Cairo, sans-serif';
      const noteLines = child.note ? wrapArabicText(mCtx, child.note, cardWidth - 104) : [];
      const height = labelLines.length * 28 + noteLines.length * 23 + (noteLines.length ? 10 : 0) + 14;
      return { labelLines, noteLines, height };
    });

    const headerHeight = 30 + headerLines.length * 34 + summaryLines.length * 24 + (summaryLines.length ? 8 : 0);
    const bodyHeight = childBlocks.reduce((sum, c) => sum + c.height, 0) + 26;
    const cardHeight = headerHeight + bodyHeight;
    totalHeight += cardHeight + 28;
    return { branch, headerLines, summaryLines, childBlocks, cardHeight };
  });

  totalHeight += 64; // footer

  // Render pass
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);
  ctx.direction = 'rtl';

  // Background
  const bgGrad = ctx.createLinearGradient(0, 0, width, totalHeight);
  bgGrad.addColorStop(0, '#0A0A1A');
  bgGrad.addColorStop(0.5, '#10102A');
  bgGrad.addColorStop(1, '#080816');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, totalHeight);

  // Top Title Card
  let y = 52;
  const heroGrad = ctx.createLinearGradient(paddingX, y, width - paddingX, y + heroHeight);
  heroGrad.addColorStop(0, '#6D28D9');
  heroGrad.addColorStop(0.55, '#2563EB');
  heroGrad.addColorStop(1, '#0891B2');
  drawRoundedRect(ctx, paddingX, y, cardWidth, heroHeight, 26);
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '700 16px Cairo, Tajawal, sans-serif';
  ctx.fillText('GTI-AI Academy · خريطة ذهنية', width / 2, y + 38);

  let textY = y + 80;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px Cairo, Tajawal, sans-serif';
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, textY);
    textY += 46;
  }

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 20px Tajawal, Cairo, sans-serif';
  for (const line of subtitleLines) {
    ctx.fillText(line, width / 2, textY);
    textY += 30;
  }

  y += heroHeight;

  // Vertical Branch Cards
  ctx.textAlign = 'right';
  for (const item of measured) {
    // Connector line
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width / 2, y);
    ctx.lineTo(width / 2, y + 28);
    ctx.stroke();
    y += 28;

    const pal = PALETTE[item.branch.color] || PALETTE.violet;

    drawRoundedRect(ctx, paddingX, y, cardWidth, item.cardHeight, 22);
    ctx.fillStyle = '#141430';
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header band inside card
    const headerH =
      30 +
      item.headerLines.length * 34 +
      item.summaryLines.length * 24 +
      (item.summaryLines.length ? 8 : 0);

    drawRoundedRect(ctx, paddingX + 1, y + 1, cardWidth - 2, headerH, 20);
    ctx.fillStyle = pal.headerBg;
    ctx.fill();

    let by = y + 40;
    const rightX = width - paddingX - 30;
    ctx.fillStyle = pal.title;
    ctx.font = '700 25px Cairo, Tajawal, sans-serif';
    for (const line of item.headerLines) {
      ctx.fillText(line, rightX, by);
      by += 34;
    }

    if (item.summaryLines.length > 0) {
      by += 2;
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 17px Tajawal, Cairo, sans-serif';
      for (const line of item.summaryLines) {
        ctx.fillText(line, rightX, by);
        by += 24;
      }
    }

    // Bullet points
    by = y + headerH + 30;
    for (const child of item.childBlocks) {
      // Bullet dot
      ctx.fillStyle = pal.dot;
      ctx.beginPath();
      ctx.arc(rightX - 8, by - 7, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 19px Tajawal, Cairo, sans-serif';
      for (const line of child.labelLines) {
        ctx.fillText(line, rightX - 24, by);
        by += 28;
      }

      if (child.noteLines.length > 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '400 16px Tajawal, Cairo, sans-serif';
        for (const line of child.noteLines) {
          ctx.fillText(line, rightX - 24, by);
          by += 23;
        }
        by += 8;
      }
      by += 14;
    }

    y += item.cardHeight;
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '500 16px Tajawal, Cairo, sans-serif';
  ctx.fillText('GTI-AI Academy — تعلم الذكاء الاصطناعي من الصفر للاحتراف', width / 2, totalHeight - 26);

  const safeName = (fileBaseName || 'mindmap')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `mindmap-${safeName || 'lesson'}.png`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
