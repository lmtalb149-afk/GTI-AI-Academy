import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const IS_VERCEL = Boolean(process.env.VERCEL);
const PRIMARY_SITE_URL = 'https://gti-ai-academy.vercel.app';

// Supabase connection (anon public key only)
const SUPABASE_URL =
  process.env.SUPABASE_URL?.trim() || 'https://jtrzgufablykxpqcwhry.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY?.trim() || 'sb_publishable_nMVEVglh5xF01TLO7_YtYw_oR8rFsUg';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isSupabasePermissionDenied(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42501' ||
    String(err.message || '').toLowerCase().includes('permission denied')
  );
}

const DB_PERMISSION_ARABIC_MSG =
  'لا يزال دور anon في Supabase يفتقر إلى صلاحية GRANT على الجداول (خطأ 42501). سياسات RLS وحدها لا تكفي؛ يرجى تشغيل أمر GRANT ALL ON TABLE الظاهر في أعلى الصفحة داخل Supabase SQL Editor.';

// Gemini API clients (server-side only, with required User-Agent header)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for speech models (gemini-3.8-flash-lite-tts & gemini-3.5-transcribe; SDK 3.x defaults to v1)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Session token signing secret (set SESSION_SECRET in Vercel/server env vars for production)
const SESSION_SECRET = (() => {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (IS_VERCEL) {
    const seed = `${process.env.GEMINI_API_KEY || ''}:${process.env.VERCEL_PROJECT_ID || ''}:${SUPABASE_URL}:${SUPABASE_ANON_KEY}`;
    return crypto.createHash('sha256').update(seed, 'utf8').digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

type UserRole = 'owner' | 'teacher' | 'student';
type UserStatus = 'active' | 'suspended';

interface SafeUser {
  id: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: SafeUser;
}

// --- Password Hashing & Verification (scrypt + legacy constant-time support) ---
function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): { valid: boolean; needsUpgrade: boolean } {
  if (!stored || typeof stored !== 'string') {
    return { valid: false, needsUpgrade: false };
  }
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, hexHash] = parts;
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return { valid: false, needsUpgrade: false };
    return { valid: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
  }
  // Constant-time comparison via SHA-256 digests for pre-seeded plaintext accounts in user's Supabase
  const a = crypto.createHash('sha256').update(plain, 'utf8').digest();
  const b = crypto.createHash('sha256').update(stored, 'utf8').digest();
  return { valid: crypto.timingSafeEqual(a, b), needsUpgrade: true };
}

// Normalize Arabic name for flexible login matching (ا/أ/إ/آ, ة/ه, extra spaces)
function normalizeArabicName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function normalizeStatus(raw: unknown): UserStatus {
  const s = String(raw ?? 'active').trim().toLowerCase();
  if (s === 'suspended' || s === 'inactive' || s === 'banned' || s === 'موقوف') {
    return 'suspended';
  }
  return 'active';
}

function normalizeRole(raw: unknown): UserRole {
  const r = String(raw ?? 'student').trim().toLowerCase();
  if (r === 'owner') return 'owner';
  if (r === 'teacher') return 'teacher';
  return 'student';
}

function toSafeUser(row: Record<string, unknown>): SafeUser {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    role: normalizeRole(row.role),
    status: normalizeStatus(row.status),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

// --- Stateless HMAC-SHA256 Bearer Tokens ---
function signToken(user: SafeUser): string {
  const payload = {
    sub: user.id,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): { sub: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.sub || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return { sub: String(parsed.sub), role: normalizeRole(parsed.role), exp: parsed.exp };
  } catch {
    return null;
  }
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeStorageFileName(originalName: string): string {
  const ext = path.extname(originalName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = path
    .basename(originalName || 'file', path.extname(originalName || ''))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'asset';
  return `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${base}${ext}`;
}

function detectFileTypeLabel(fileName: string, mimeType: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf' || mimeType === 'application/pdf') return 'pdf';
  if (ext === '.doc' || ext === '.docx' || mimeType.includes('word')) return 'word';
  if (ext === '.xls' || ext === '.xlsx' || mimeType.includes('sheet') || mimeType.includes('excel'))
    return 'excel';
  if (ext === '.ppt' || ext === '.pptx' || mimeType.includes('presentation')) return 'ppt';
  if (mimeType.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext))
    return 'image';
  return 'file';
}

// Upload middleware (25MB max per lesson file, 10MB max for voice audio)
const ALLOWED_LESSON_EXTS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.txt',
  '.csv',
]);

const uploadLessonFiles = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_LESSON_EXTS.has(ext) || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('نوع الملف غير مدعوم. يُسمح بملفات PDF و Word و Excel والصور.'));
    }
  },
});

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
});

// --- Auth Middleware ---
async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً' });
      return;
    }
    const token = header.slice(7).trim();
    const decoded = verifyToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً' });
      return;
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, name, role, status, created_at')
      .eq('id', decoded.sub)
      .maybeSingle();

    if (error || !data) {
      res.status(401).json({ error: 'الحساب غير موجود أو تم حذفه' });
      return;
    }

    const user = toSafeUser(data as Record<string, unknown>);
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'تم إيقاف هذا الحساب مؤقتاً من قبل الإدارة' });
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({ error: 'تعذر التحقق من الجلسة' });
  }
}

function requireStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || (req.user.role !== 'owner' && req.user.role !== 'teacher')) {
    res.status(403).json({ error: 'هذه الصفحة مخصصة للمالكين والأستاذة فقط' });
    return;
  }
  next();
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'مفتاح Gemini API غير مضبوط في إعدادات الخادم حالياً.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'تعذر التحقق من مفتاح Gemini API. يرجى مراجعة الإعدادات في لوحة Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'تم استهلاك الحد اليومي المجاني لطلبات المساعد الذكي (Gemini API). يمكنك الترقية أو اختيار مفتاح API مفعّل عليه الفوترة من Settings > Secrets لزيادة الحصة، أو المحاولة لاحقاً.',
    };
  }
  return {
    status: 500,
    message: 'حدث خطأ أثناء معالجة طلب المساعد الذكي. يرجى المحاولة مجدداً.',
  };
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number } | null)?.status;
  return status === 429 || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('"code":429');
}

/**
 * Runs generateContent on gemini-4-hydrogen; if that model's free-tier daily quota
 * is exhausted (429 RESOURCE_EXHAUSTED), automatically retries with gemini-3.1-flash-lite
 * (separate free-tier quota bucket). Never fabricates fake answers if both fail.
 */
async function generateWithQuotaFallback(
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
) {
  try {
    return await ai.models.generateContent({
      ...params,
      model: 'gemini-4-hydrogen',
    });
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    console.warn('gemini-4-hydrogen quota exhausted (429); retrying with gemini-3.1-flash-lite');
    return await ai.models.generateContent({
      ...params,
      model: 'gemini-3.1-flash-lite',
    });
  }
}

function trimToMaxWords(raw: string, maxWords = 150): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  const words = cleaned.split(/\s+/);
  if (words.length <= maxWords) return cleaned;
  const sliced = words.slice(0, maxWords).join(' ').replace(/[،,:;؛-]+$/, '').trim();
  return `${sliced}...`;
}

/**
 * Streams a concise text chat reply within a strict time budget (< 8s total)
 * so Vercel never throws FUNCTION_INVOCATION_TIMEOUT.
 * If the deadline hits mid-stream, immediately returns whatever text was already generated.
 */
async function streamChatWithDeadline(
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen',
  promptText: string,
  systemInstruction: string,
  deadlineAt: number,
  maxWords = 150
): Promise<{ text: string; truncated: boolean }> {
  const remainingStart = deadlineAt - Date.now();
  if (remainingStart <= 250) {
    return { text: '', truncated: true };
  }

  const streamPromise = ai.models.generateContentStream({
    model,
    contents: promptText,
    config: {
      systemInstruction,
      ...(model === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
    },
  });

  const openTimeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), remainingStart)
  );
  const stream = await Promise.race([streamPromise, openTimeout]);
  if (!stream) {
    return { text: '', truncated: true };
  }

  let collected = '';
  let truncated = false;
  const iterator = stream[Symbol.asyncIterator]();

  while (true) {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      truncated = true;
      break;
    }

    const chunkTimeout = new Promise<{ timedOut: true }>((resolve) =>
      setTimeout(() => resolve({ timedOut: true }), remaining)
    );

    const result = await Promise.race([
      iterator.next().then((r) => ({ timedOut: false as const, r })),
      chunkTimeout,
    ]);

    if (result.timedOut) {
      truncated = true;
      void iterator.return?.(undefined).catch(() => {});
      break;
    }

    if (result.r.done) break;
    const chunkText = result.r.value?.text ?? '';
    if (chunkText) {
      collected += chunkText;
      // Stop reading as soon as we comfortably have maxWords
      if (collected.trim().split(/\s+/).length >= maxWords + 8) {
        truncated = true;
        void iterator.return?.(undefined).catch(() => {});
        break;
      }
    }
  }

  const finalText = trimToMaxWords(collected, maxWords);
  return { text: finalText, truncated };
}

async function generateFastChatReply(
  promptText: string,
  systemInstruction: string,
  deadlineAt: number,
  maxWords = 150
): Promise<string> {
  try {
    const res = await streamChatWithDeadline(
      'gemini-3.1-flash-lite',
      promptText,
      systemInstruction,
      deadlineAt,
      maxWords
    );
    if (res.text) return res.text;
    if (res.truncated) {
      return 'استغرق الرد وقتاً أطول من المعتاد. يرجى إعادة إرسال السؤال أو اختصاره للحصول على إجابة فورية.';
    }
    return 'عذراً، لم أتمكن من صياغة إجابة مناسبة حالياً.';
  } catch (err) {
    if (isQuotaError(err) && deadlineAt - Date.now() > 2200) {
      const fallback = await streamChatWithDeadline(
        'gemini-4-hydrogen',
        promptText,
        systemInstruction,
        deadlineAt,
        maxWords
      );
      if (fallback.text) return fallback.text;
    }
    throw err;
  }
}

// Helper: upload multiple files to Supabase Storage bucket `lessons` and insert rows in `lesson_files`
async function attachFilesToLesson(lessonId: string, files: Express.Multer.File[]) {
  const inserted: Array<Record<string, unknown>> = [];
  const warnings: string[] = [];

  for (const file of files) {
    // Decode UTF-8 filenames properly (multer sometimes uses latin1 for non-ASCII names)
    let displayName = file.originalname;
    try {
      const converted = Buffer.from(file.originalname, 'latin1').toString('utf8');
      if (/[\u0600-\u06FF]/.test(converted)) {
        displayName = converted;
      }
    } catch {
      // keep original
    }

    const storagePath = `lesson_${lessonId}/${sanitizeStorageFileName(file.originalname)}`;
    const { error: uploadError } = await supabase.storage
      .from('lessons')
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) {
      console.error('Supabase storage upload error:', uploadError);
      warnings.push(`تعذر رفع الملف "${displayName}": ${uploadError.message}`);
      continue;
    }

    const { data: publicUrlData } = supabase.storage.from('lessons').getPublicUrl(storagePath);
    const fileUrl = publicUrlData.publicUrl;
    const fileType = detectFileTypeLabel(displayName, file.mimetype || '');

    const { data: row, error: dbError } = await supabase
      .from('lesson_files')
      .insert({
        lesson_id: lessonId,
        file_name: displayName,
        file_type: fileType,
        file_url: fileUrl,
      })
      .select('id, lesson_id, file_name, file_type, file_url, created_at')
      .single();

    if (dbError) {
      console.error('lesson_files insert error:', dbError);
      warnings.push(`تم رفع "${displayName}" لكن تعذر حفظ رابطه: ${dbError.message}`);
    } else if (row) {
      inserted.push(row);
    }
  }

  return { inserted, warnings };
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const normalized = origin.replace(/\/+$/, '').toLowerCase();
  if (normalized === PRIMARY_SITE_URL) return true;
  if (process.env.APP_URL && normalized === process.env.APP_URL.replace(/\/+$/, '').toLowerCase()) {
    return true;
  }
  if (/^https:\/\/gti-ai-academy[a-z0-9-]*\.vercel\.app$/.test(normalized)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) return true;
  return false;
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // CORS (allows https://gti-ai-academy.vercel.app & Vercel previews) + never cache dynamic Supabase responses
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // --- Public Routes ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/stats/public', async (_req, res) => {
    try {
      const [studentsRes, lessonsRes] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'student'),
        supabase.from('lessons').select('id', { count: 'exact', head: true }),
      ]);

      const permissionDenied =
        isSupabasePermissionDenied(studentsRes.error) ||
        isSupabasePermissionDenied(lessonsRes.error);

      const studentsCount = studentsRes.count ?? 0;
      const lessonsCount = lessonsRes.count ?? 0;
      // Estimate 1.5 learning hours per lesson (or minimum readable value if lessons exist)
      const hoursCount = lessonsCount > 0 ? Math.max(lessonsCount, Math.round(lessonsCount * 1.5)) : 0;

      res.json({ studentsCount, lessonsCount, hoursCount, dbPermissionRequired: permissionDenied });
    } catch (err) {
      console.error('Public stats error:', err);
      res.status(500).json({ error: 'تعذر تحميل الإحصائيات' });
    }
  });

  app.get('/api/lessons/public', async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('lessons')
        .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
        .order('lesson_number', { ascending: true });

      if (error) {
        if (isSupabasePermissionDenied(error)) {
          res.json({ lessons: [], dbPermissionRequired: true });
          return;
        }
        console.error('Public lessons error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة الدروس' });
        return;
      }

      res.json({ lessons: data ?? [], dbPermissionRequired: false });
    } catch (err) {
      console.error('Public lessons error:', err);
      res.status(500).json({ error: 'تعذر تحميل قائمة الدروس' });
    }
  });

  // --- Authentication Routes ---
  app.post('/api/auth/login', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const portal = req.body?.portal as UserRole | undefined;

      if (!name || !password) {
        res.status(400).json({ error: 'يرجى إدخال الاسم وكلمة المرور' });
        return;
      }

      // First try exact match
      let matchedUser: Record<string, unknown> | null = null;
      const { data: exactRows, error: exactErr } = await supabase
        .from('users')
        .select('id, name, password, role, status, created_at')
        .eq('name', name)
        .limit(5);

      if (exactErr) {
        if (isSupabasePermissionDenied(exactErr)) {
          res.status(503).json({ error: DB_PERMISSION_ARABIC_MSG });
          return;
        }
        console.error('Login query error:', exactErr);
        res.status(500).json({ error: 'تعذر الاتصال بقاعدة البيانات' });
        return;
      }

      if (exactRows && exactRows.length > 0) {
        matchedUser = exactRows[0] as Record<string, unknown>;
      } else {
        // Fallback: normalized Arabic match (handles أ/إ/ا variations cleanly)
        const target = normalizeArabicName(name);
        const { data: allRows, error: allErr } = await supabase
          .from('users')
          .select('id, name, password, role, status, created_at')
          .limit(500);

        if (allErr) {
          console.error('Login fallback query error:', allErr);
          res.status(500).json({ error: 'تعذر الاتصال بقاعدة البيانات' });
          return;
        }

        const found = (allRows ?? []).find(
          (row) => normalizeArabicName(String(row.name ?? '')) === target
        );
        if (found) matchedUser = found as Record<string, unknown>;
      }

      if (!matchedUser) {
        res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        return;
      }

      const check = verifyPassword(password, String(matchedUser.password ?? ''));
      if (!check.valid) {
        res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        return;
      }

      const role = normalizeRole(matchedUser.role);
      const status = normalizeStatus(matchedUser.status);

      if (status === 'suspended') {
        res.status(403).json({ error: 'تم إيقاف حسابك مؤقتاً. يرجى التواصل مع الإدارة.' });
        return;
      }

      // Validate selected login portal matches account role
      if (portal === 'owner' && role !== 'owner') {
        res.status(403).json({ error: 'هذا الحساب لا يملك صلاحية دخول المالكين' });
        return;
      }
      if (portal === 'teacher' && role !== 'teacher') {
        res.status(403).json({ error: 'هذا الحساب غير مسجل كبوابة أستاذة' });
        return;
      }
      if (portal === 'student' && role !== 'student') {
        res.status(403).json({ error: 'هذا الحساب تابع للإدارة، يرجى الدخول من البوابة المخصصة' });
        return;
      }

      // Silently upgrade legacy plaintext password to scrypt hash in Supabase when possible
      if (check.needsUpgrade) {
        const upgraded = hashPassword(password);
        await supabase.from('users').update({ password: upgraded }).eq('id', matchedUser.id);
      }

      const safeUser = toSafeUser(matchedUser);
      const token = signToken(safeUser);
      res.json({ token, user: safeUser });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الدخول' });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
      const agreedToPrivacy = Boolean(req.body?.agreedToPrivacy);

      if (!agreedToPrivacy) {
        res.status(400).json({ error: 'يجب الموافقة على سياسة الخصوصية والشروط قبل التسجيل' });
        return;
      }
      if (name.length < 2 || name.length > 60) {
        res.status(400).json({ error: 'يجب أن يكون الاسم بين حرفين و60 حرفاً' });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'كلمتا المرور غير متطابقتين' });
        return;
      }

      // Prevent duplicate names (including normalized Arabic comparison)
      const { data: existingRows, error: checkErr } = await supabase
        .from('users')
        .select('id, name')
        .limit(500);

      if (checkErr) {
        if (isSupabasePermissionDenied(checkErr)) {
          res.status(503).json({ error: DB_PERMISSION_ARABIC_MSG });
          return;
        }
        console.error('Register duplicate check error:', checkErr);
        res.status(500).json({ error: 'تعذر التحقق من توفر الاسم' });
        return;
      }

      const normalized = normalizeArabicName(name);
      const duplicate = (existingRows ?? []).some(
        (r) => normalizeArabicName(String(r.name ?? '')) === normalized
      );
      if (duplicate) {
        res.status(409).json({ error: 'هذا الاسم مسجل مسبقاً، يرجى اختيار اسم آخر أو تسجيل الدخول' });
        return;
      }

      const passwordHash = hashPassword(password);
      const { data: created, error: insertErr } = await supabase
        .from('users')
        .insert({
          name,
          password: passwordHash,
          role: 'student',
          status: 'active',
        })
        .select('id, name, role, status, created_at')
        .single();

      if (insertErr || !created) {
        console.error('Register insert error:', insertErr);
        res.status(500).json({ error: 'تعذر إنشاء الحساب في قاعدة البيانات' });
        return;
      }

      const safeUser = toSafeUser(created as Record<string, unknown>);
      const token = signToken(safeUser);
      res.status(201).json({ token, user: safeUser });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء إنشاء الحساب' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const currentUser = req.user!;
      const newName = typeof req.body?.name === 'string' ? req.body.name.trim() : currentUser.name;
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (newName.length < 2 || newName.length > 60) {
        res.status(400).json({ error: 'يجب أن يكون الاسم بين حرفين و60 حرفاً' });
        return;
      }

      // Check duplicate name if changed
      if (normalizeArabicName(newName) !== normalizeArabicName(currentUser.name)) {
        const { data: others } = await supabase
          .from('users')
          .select('id, name')
          .neq('id', currentUser.id)
          .limit(500);
        const dup = (others ?? []).some(
          (r) => normalizeArabicName(String(r.name ?? '')) === normalizeArabicName(newName)
        );
        if (dup) {
          res.status(409).json({ error: 'هذا الاسم مستخدم بالفعل من قبل حساب آخر' });
          return;
        }
      }

      const updates: Record<string, string> = { name: newName };

      if (newPassword) {
        if (newPassword.length < 6 || newPassword.length > 100) {
          res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' });
          return;
        }
        if (newPassword !== confirmPassword) {
          res.status(400).json({ error: 'تأكيد كلمة المرور الجديدة غير متطابق' });
          return;
        }
        // Verify current password before changing
        if (currentPassword) {
          const { data: userRow } = await supabase
            .from('users')
            .select('password')
            .eq('id', currentUser.id)
            .single();
          const check = verifyPassword(currentPassword, String(userRow?.password ?? ''));
          if (!check.valid) {
            res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
            return;
          }
        }
        updates.password = hashPassword(newPassword);
      }

      const { data: updated, error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', currentUser.id)
        .select('id, name, role, status, created_at')
        .single();

      if (error || !updated) {
        console.error('Update profile error:', error);
        res.status(500).json({ error: 'تعذر حفظ التعديلات' });
        return;
      }

      const safeUser = toSafeUser(updated as Record<string, unknown>);
      const token = signToken(safeUser);
      res.json({ user: safeUser, token });
    } catch (err) {
      console.error('Update profile error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء تحديث الحساب' });
    }
  });

  // --- Authenticated Lesson Routes ---
  app.get('/api/lessons', requireAuth, async (_req, res) => {
    try {
      const [lessonsRes, filesRes, downloadsRes] = await Promise.all([
        supabase
          .from('lessons')
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .order('lesson_number', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('lesson_files')
          .select('id, lesson_id, file_name, file_type, file_url, created_at')
          .order('created_at', { ascending: true }),
        supabase.from('student_saved').select('lesson_id').eq('type', 'download'),
      ]);

      if (lessonsRes.error) {
        console.error('Lessons fetch error:', lessonsRes.error);
        const detail = lessonsRes.error.message ? ` (${lessonsRes.error.message})` : '';
        res.status(500).json({ error: `تعذر تحميل الدروس من قاعدة البيانات${detail}` });
        return;
      }

      const filesByLesson = new Map<string, Array<Record<string, unknown>>>();
      for (const f of filesRes.data ?? []) {
        const key = String(f.lesson_id);
        const arr = filesByLesson.get(key) ?? [];
        arr.push(f);
        filesByLesson.set(key, arr);
      }

      const downloadsByLesson = new Map<string, number>();
      for (const d of downloadsRes.data ?? []) {
        const key = String(d.lesson_id);
        downloadsByLesson.set(key, (downloadsByLesson.get(key) ?? 0) + 1);
      }

      const enriched = (lessonsRes.data ?? []).map((lesson) => ({
        ...lesson,
        files: filesByLesson.get(String(lesson.id)) ?? [],
        download_count: downloadsByLesson.get(String(lesson.id)) ?? 0,
      }));

      res.json({ lessons: enriched });
    } catch (err) {
      console.error('Lessons error:', err);
      res.status(500).json({ error: 'تعذر تحميل الدروس' });
    }
  });

  app.get('/api/lessons/:id', requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const [lessonRes, filesRes] = await Promise.all([
        supabase
          .from('lessons')
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .eq('id', id)
          .maybeSingle(),
        supabase
          .from('lesson_files')
          .select('id, lesson_id, file_name, file_type, file_url, created_at')
          .eq('lesson_id', id)
          .order('created_at', { ascending: true }),
      ]);

      if (lessonRes.error || !lessonRes.data) {
        res.status(404).json({ error: 'الدرس غير موجود' });
        return;
      }

      res.json({
        lesson: {
          ...lessonRes.data,
          files: filesRes.data ?? [],
        },
      });
    } catch (err) {
      console.error('Get lesson error:', err);
      res.status(500).json({ error: 'تعذر تحميل بيانات الدرس' });
    }
  });

  app.post('/api/lessons/:id/download', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = req.params.id;
      const fileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.slice(0, 200) : 'lesson';

      await supabase.from('student_saved').insert({
        student_id: req.user!.id,
        lesson_id: lessonId,
        type: 'download',
        content: fileName,
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Record download error:', err);
      res.status(500).json({ error: 'تعذر تسجيل عملية التنزيل' });
    }
  });

  // --- Student Saved Items (Favorites, Progress, Mind Maps) ---
  app.get('/api/saved', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { data, error } = await supabase
        .from('student_saved')
        .select('id, student_id, lesson_id, type, content, created_at')
        .eq('student_id', req.user!.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Saved fetch error:', error);
        res.status(500).json({ error: 'تعذر تحميل العناصر المحفوظة' });
        return;
      }
      res.json({ items: data ?? [] });
    } catch (err) {
      console.error('Saved fetch error:', err);
      res.status(500).json({ error: 'تعذر تحميل العناصر المحفوظة' });
    }
  });

  app.post('/api/saved/favorite', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      if (!lessonId) {
        res.status(400).json({ error: 'معرف الدرس مطلوب' });
        return;
      }

      const { data: existing } = await supabase
        .from('student_saved')
        .select('id')
        .eq('student_id', req.user!.id)
        .eq('lesson_id', lessonId)
        .eq('type', 'favorite')
        .maybeSingle();

      if (existing) {
        await supabase.from('student_saved').delete().eq('id', existing.id);
        res.json({ favorited: false });
        return;
      }

      const { data: inserted, error } = await supabase
        .from('student_saved')
        .insert({
          student_id: req.user!.id,
          lesson_id: lessonId,
          type: 'favorite',
          content: '1',
        })
        .select('id, student_id, lesson_id, type, content, created_at')
        .single();

      if (error) {
        res.status(500).json({ error: 'تعذر حفظ الدرس في المفضلة' });
        return;
      }

      res.json({ favorited: true, item: inserted });
    } catch (err) {
      console.error('Favorite toggle error:', err);
      res.status(500).json({ error: 'تعذر تحديث المفضلة' });
    }
  });

  app.post('/api/saved/progress', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      const completed = Boolean(req.body?.completed);
      if (!lessonId) {
        res.status(400).json({ error: 'معرف الدرس مطلوب' });
        return;
      }

      const { data: existing } = await supabase
        .from('student_saved')
        .select('id, student_id, lesson_id, type, content, created_at')
        .eq('student_id', req.user!.id)
        .eq('lesson_id', lessonId)
        .eq('type', 'progress')
        .maybeSingle();

      if (!completed) {
        if (existing) {
          await supabase.from('student_saved').delete().eq('id', existing.id);
        }
        res.json({ completed: false });
        return;
      }

      if (existing) {
        res.json({ completed: true, item: existing });
        return;
      }

      const { data: inserted, error } = await supabase
        .from('student_saved')
        .insert({
          student_id: req.user!.id,
          lesson_id: lessonId,
          type: 'progress',
          content: 'completed',
        })
        .select('id, student_id, lesson_id, type, content, created_at')
        .single();

      if (error) {
        res.status(500).json({ error: 'تعذر تحديث نسبة التقدم' });
        return;
      }

      res.json({ completed: true, item: inserted });
    } catch (err) {
      console.error('Progress error:', err);
      res.status(500).json({ error: 'تعذر تحديث التقدم' });
    }
  });

  app.post('/api/saved/mindmap', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      const mindMap = req.body?.mindMap;
      if (!lessonId || !mindMap || typeof mindMap !== 'object') {
        res.status(400).json({ error: 'بيانات الخريطة الذهنية غير مكتملة' });
        return;
      }

      const serialized = JSON.stringify(mindMap);
      if (serialized.length > 100_000) {
        res.status(400).json({ error: 'حجم الخريطة الذهنية كبير جداً' });
        return;
      }

      // Update existing mindmap for this lesson+student if present, otherwise insert
      const { data: existing } = await supabase
        .from('student_saved')
        .select('id')
        .eq('student_id', req.user!.id)
        .eq('lesson_id', lessonId)
        .eq('type', 'mindmap')
        .maybeSingle();

      if (existing) {
        const { data: updated, error } = await supabase
          .from('student_saved')
          .update({ content: serialized })
          .eq('id', existing.id)
          .select('id, student_id, lesson_id, type, content, created_at')
          .single();
        if (error) {
          res.status(500).json({ error: 'تعذر تحديث الخريطة الذهنية' });
          return;
        }
        res.json({ item: updated });
        return;
      }

      const { data: inserted, error } = await supabase
        .from('student_saved')
        .insert({
          student_id: req.user!.id,
          lesson_id: lessonId,
          type: 'mindmap',
          content: serialized,
        })
        .select('id, student_id, lesson_id, type, content, created_at')
        .single();

      if (error) {
        res.status(500).json({ error: 'تعذر حفظ الخريطة الذهنية' });
        return;
      }
      res.status(201).json({ item: inserted });
    } catch (err) {
      console.error('Save mindmap error:', err);
      res.status(500).json({ error: 'تعذر حفظ الخريطة الذهنية' });
    }
  });

  app.delete('/api/saved/:id', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('student_saved')
        .delete()
        .eq('id', id)
        .eq('student_id', req.user!.id);

      if (error) {
        res.status(500).json({ error: 'تعذر حذف العنصر المحفوظ' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete saved item error:', err);
      res.status(500).json({ error: 'تعذر حذف العنصر المحفوظ' });
    }
  });

  // --- Chat History & Gemini AI Routes ---
  app.get('/api/chat/:lessonId', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { lessonId } = req.params;
      const { data, error } = await supabase
        .from('chat_history')
        .select('id, student_id, lesson_id, question, answer, created_at')
        .eq('student_id', req.user!.id)
        .eq('lesson_id', lessonId)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Chat history error:', error);
        res.status(500).json({ error: 'تعذر تحميل سجل المحادثة' });
        return;
      }
      res.json({ messages: data ?? [] });
    } catch (err) {
      console.error('Chat history error:', err);
      res.status(500).json({ error: 'تعذر تحميل سجل المحادثة' });
    }
  });

  async function loadLessonContext(lessonId: string) {
    const [lessonRes, filesRes] = await Promise.all([
      supabase
        .from('lessons')
        .select('id, title, lesson_number, youtube_url, description')
        .eq('id', lessonId)
        .maybeSingle(),
      supabase.from('lesson_files').select('file_name, file_type').eq('lesson_id', lessonId),
    ]);
    if (!lessonRes.data) return null;
    const filesList = (filesRes.data ?? []).map((f) => `${f.file_name} (${f.file_type})`).join('، ');
    return {
      lesson: lessonRes.data,
      summaryText: [
        `رقم الدرس: ${lessonRes.data.lesson_number}`,
        `عنوان الدرس: ${lessonRes.data.title}`,
        `وصف الدرس: ${lessonRes.data.description || 'لا يوجد وصف مفصل مرفق.'}`,
        filesList ? `الملفات المرفقة: ${filesList}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res) => {
    const startedAt = Date.now();
    // Hard 7.5s total budget so Vercel never times out (FUNCTION_INVOCATION_TIMEOUT)
    const llmDeadline = startedAt + 6800;
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';

      if (!lessonId || !question) {
        res.status(400).json({ error: 'يرجى كتابة سؤالك أولاً' });
        return;
      }
      if (question.length > 2000) {
        res.status(400).json({ error: 'السؤال طويل جداً، يرجى اختصاره' });
        return;
      }

      const [ctx, recentRes] = await Promise.all([
        loadLessonContext(lessonId),
        supabase
          .from('chat_history')
          .select('question, answer')
          .eq('student_id', req.user!.id)
          .eq('lesson_id', lessonId)
          .order('created_at', { ascending: false })
          .limit(3),
      ]);

      if (!ctx) {
        res.status(404).json({ error: 'الدرس غير موجود' });
        return;
      }

      const historyPrompt = (recentRes.data ?? [])
        .reverse()
        .map(
          (m) =>
            `الطالب: ${String(m.question || '').slice(0, 300)}\nالمعلم: ${String(m.answer || '').slice(0, 500)}`
        )
        .join('\n\n');

      const prompt = historyPrompt
        ? `المحادثة السابقة:\n${historyPrompt}\n\nسؤال الطالب:\n${question}`
        : `سؤال الطالب:\n${question}`;

      const systemInstruction = `أنت المعلم الذكي في منصة GTI-AI Academy. أجب باللغة العربية الواضحة والمبسطة وبسرعة.
قاعدة صارمة: اجعل الرد مختصراً ومباشراً ومفيداً بحد أقصى 150 كلمة، بدون مقدمات طويلة أو رموز ماركداون معقدة، ومناسباً للقراءة والاستماع الصوتي.

معلومات الدرس الحالي:
${ctx.summaryText.slice(0, 1200)}`;

      const answer = await generateFastChatReply(prompt, systemInstruction, llmDeadline, 150);

      const fallbackRecord = {
        id: crypto.randomUUID(),
        student_id: req.user!.id,
        lesson_id: lessonId,
        question,
        answer,
        created_at: new Date().toISOString(),
      };

      // Save to Supabase within remaining budget so saving never pushes past 8s
      const saveBudget = Math.max(400, 7600 - (Date.now() - startedAt));
      const saveResult = await Promise.race([
        supabase
          .from('chat_history')
          .insert({
            student_id: req.user!.id,
            lesson_id: lessonId,
            question,
            answer,
          })
          .select('id, student_id, lesson_id, question, answer, created_at')
          .single()
          .then((r) => r.data ?? null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), saveBudget)),
      ]);

      res.json({ record: saveResult ?? fallbackRecord });
    } catch (err) {
      console.error('AI chat error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/explain', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      if (!lessonId) {
        res.status(400).json({ error: 'معرف الدرس مطلوب' });
        return;
      }

      const ctx = await loadLessonContext(lessonId);
      if (!ctx) {
        res.status(404).json({ error: 'الدرس غير موجود' });
        return;
      }

      const question = `اشرح لي الدرس رقم ${ctx.lesson.lesson_number}: ${ctx.lesson.title} بشكل مبسط وشامل`;

      const response = await generateWithQuotaFallback({
        contents: `قدّم شرحاً تعليمياً منظماً وشيقاً لهذا الدرس باللغة العربية يتضمن:
1. الفكرة الأساسية للدرس في سطرين.
2. أهم المفاهيم والنقاط الرئيسية (4 إلى 6 نقاط واضحة).
3. مثال عملي واقعي يرسخ الفهم.
4. نصيحة تطبيقية سريعة للطالب وسؤال مراجعة واحد للتأكد من الفهم.`,
        config: {
          systemInstruction: `أنت المعلم الذكي في منصة GTI-AI Academy. اشرح بأسلوب أكاديمي راقٍ ومبسط يناسب المبتدئين والمحترفين، واجعل النص سلساً ومناسباً للقراءة الصوتية أيضاً.

معلومات الدرس الحالي:
${ctx.summaryText}`,
        },
      });

      const answer = (response.text ?? '').trim() || 'عذراً، تعذر توليد الشرح حالياً.';

      const { data: saved } = await supabase
        .from('chat_history')
        .insert({
          student_id: req.user!.id,
          lesson_id: lessonId,
          question,
          answer,
        })
        .select('id, student_id, lesson_id, question, answer, created_at')
        .single();

      res.json({
        record: saved ?? {
          id: crypto.randomUUID(),
          student_id: req.user!.id,
          lesson_id: lessonId,
          question,
          answer,
          created_at: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error('AI explain error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/mindmap', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const lessonId = String(req.body?.lessonId ?? '').trim();
      if (!lessonId) {
        res.status(400).json({ error: 'معرف الدرس مطلوب' });
        return;
      }

      const ctx = await loadLessonContext(lessonId);
      if (!ctx) {
        res.status(404).json({ error: 'الدرس غير موجود' });
        return;
      }

      const response = await generateWithQuotaFallback({
        contents: `حوّل هذا الدرس إلى خريطة ذهنية عربية تعليمية غنية وواضحة تحتوي على 4 إلى 6 فروع رئيسية، وتحت كل فرع 2 إلى 4 نقاط فرعية مختصرة مع ملاحظة توضيحية قصيرة لكل نقطة.

${ctx.summaryText}`,
        config: {
          systemInstruction:
            'أنت مصمم مناهج تعليمية في GTI-AI Academy. أنشئ خرائط ذهنية عربية مركزة ومختصرة وسهلة التذكر بصيغة JSON مطابقة تماماً للمخطط المطلوب.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'العنوان المركزي للخريطة الذهنية' },
              subtitle: { type: Type.STRING, description: 'ملخص قصير من جملة واحدة' },
              branches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING, description: 'عنوان الفرع الرئيسي (2-5 كلمات)' },
                    color: {
                      type: Type.STRING,
                      description: 'One of: violet, blue, cyan, gold, emerald, rose',
                    },
                    summary: { type: Type.STRING, description: 'شرح مختصر للفرع' },
                    children: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING, description: 'عنوان النقطة الفرعية' },
                          note: { type: Type.STRING, description: 'ملاحظة تعليمية مختصرة' },
                        },
                        required: ['id', 'label', 'note'],
                      },
                    },
                  },
                  required: ['id', 'label', 'color', 'summary', 'children'],
                },
              },
            },
            required: ['title', 'subtitle', 'branches'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);

      const allowedColors = ['violet', 'blue', 'cyan', 'gold', 'emerald', 'rose'];
      const sanitized = {
        title: String(parsed?.title || ctx.lesson.title),
        subtitle: String(parsed?.subtitle || `الدرس رقم ${ctx.lesson.lesson_number}`),
        branches: Array.isArray(parsed?.branches)
          ? parsed.branches.slice(0, 6).map((b: Record<string, unknown>, idx: number) => ({
              id: String(b.id || `b-${idx + 1}`),
              label: String(b.label || `محور ${idx + 1}`),
              color: allowedColors.includes(String(b.color))
                ? String(b.color)
                : allowedColors[idx % allowedColors.length],
              summary: String(b.summary || ''),
              children: Array.isArray(b.children)
                ? b.children.slice(0, 5).map((c: Record<string, unknown>, cIdx: number) => ({
                    id: String(c.id || `b-${idx + 1}-c-${cIdx + 1}`),
                    label: String(c.label || ''),
                    note: String(c.note || ''),
                  }))
                : [],
            }))
          : [],
      };

      res.json({ mindMap: sanitized });
    } catch (err) {
      console.error('AI mindmap error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- Per-File Safe Proxy & Gemini AI Endpoints (Strict Supabase host allowlist) ---
  const ALLOWED_STORAGE_HOST = new URL(SUPABASE_URL).hostname.toLowerCase();

  function getMimeFromFileName(fileName: string, fileType: string): string {
    const ext = path.extname(fileName || '').toLowerCase();
    if (ext === '.pdf' || fileType === 'pdf') return 'application/pdf';
    if (ext === '.png') return 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.webp') return 'image/webp';
    if (ext === '.gif') return 'image/gif';
    if (ext === '.txt') return 'text/plain; charset=utf-8';
    if (ext === '.csv') return 'text/csv; charset=utf-8';
    if (ext === '.docx')
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === '.doc') return 'application/msword';
    if (ext === '.xlsx')
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (ext === '.xls') return 'application/vnd.ms-excel';
    if (ext === '.pptx')
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (ext === '.ppt') return 'application/vnd.ms-powerpoint';
    return 'application/octet-stream';
  }

  async function loadVerifiedLessonFile(fileId: string) {
    const { data: fileRow, error: fileErr } = await supabase
      .from('lesson_files')
      .select('id, lesson_id, file_name, file_type, file_url, created_at')
      .eq('id', fileId)
      .maybeSingle();

    if (fileErr || !fileRow || !fileRow.file_url) {
      return null;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(String(fileRow.file_url));
    } catch {
      return null;
    }

    if (
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.hostname.toLowerCase() !== ALLOWED_STORAGE_HOST
    ) {
      return null;
    }

    return {
      file: fileRow as {
        id: string;
        lesson_id: string;
        file_name: string;
        file_type: string;
        file_url: string;
        created_at: string;
      },
      safeUrl: parsedUrl.toString(),
    };
  }

  async function buildGeminiFileParts(file: {
    file_name: string;
    file_type: string;
    file_url: string;
  }) {
    const mime = getMimeFromFileName(file.file_name, file.file_type).split(';')[0];
    const inlineSupported =
      mime === 'application/pdf' ||
      mime.startsWith('image/') ||
      mime === 'text/plain' ||
      mime === 'text/csv';

    if (!inlineSupported) {
      return { parts: [] as Array<Record<string, unknown>>, hasInlineFile: false };
    }

    try {
      const upstream = await fetch(file.file_url);
      if (!upstream.ok) {
        return { parts: [], hasInlineFile: false };
      }
      const lenHeader = Number(upstream.headers.get('content-length') || 0);
      if (lenHeader > 15 * 1024 * 1024) {
        return { parts: [], hasInlineFile: false };
      }
      const arrBuf = await upstream.arrayBuffer();
      if (arrBuf.byteLength === 0 || arrBuf.byteLength > 15 * 1024 * 1024) {
        return { parts: [], hasInlineFile: false };
      }
      if (mime === 'text/plain' || mime === 'text/csv') {
        const textContent = Buffer.from(arrBuf).toString('utf8').slice(0, 40000);
        return {
          parts: [{ text: `محتوى الملف "${file.file_name}":\n${textContent}` }],
          hasInlineFile: true,
        };
      }
      return {
        parts: [
          {
            inlineData: {
              mimeType: mime,
              data: Buffer.from(arrBuf).toString('base64'),
            },
          },
        ],
        hasInlineFile: true,
      };
    } catch {
      return { parts: [], hasInlineFile: false };
    }
  }

  app.get('/api/lesson-files/:fileId/stream', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const loaded = await loadVerifiedLessonFile(String(req.params.fileId));
      if (!loaded) {
        res.status(404).json({ error: 'الملف غير موجود' });
        return;
      }

      const upstream = await fetch(loaded.safeUrl);
      if (!upstream.ok) {
        res.status(502).json({ error: 'تعذر جلب الملف من مساحة التخزين' });
        return;
      }

      const contentType = getMimeFromFileName(loaded.file.file_name, loaded.file.file_type);
      const buf = Buffer.from(await upstream.arrayBuffer());
      const encodedName = encodeURIComponent(loaded.file.file_name);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodedName}`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buf);
    } catch (err) {
      console.error('Stream file error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء عرض الملف' });
    }
  });

  app.get('/api/lesson-files/:fileId/download', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const loaded = await loadVerifiedLessonFile(String(req.params.fileId));
      if (!loaded) {
        res.status(404).json({ error: 'الملف غير موجود' });
        return;
      }

      // Record download event in Supabase student_saved
      await supabase.from('student_saved').insert({
        student_id: req.user!.id,
        lesson_id: loaded.file.lesson_id,
        type: 'download',
        content: loaded.file.file_name.slice(0, 200),
      });

      const upstream = await fetch(loaded.safeUrl);
      if (!upstream.ok) {
        res.status(502).json({ error: 'تعذر تنزيل الملف من مساحة التخزين' });
        return;
      }

      const contentType = getMimeFromFileName(loaded.file.file_name, loaded.file.file_type);
      const buf = Buffer.from(await upstream.arrayBuffer());
      const encodedName = encodeURIComponent(loaded.file.file_name);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buf);
    } catch (err) {
      console.error('Download file error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء تنزيل الملف' });
    }
  });

  app.post('/api/ai/file-explain', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const fileId = String(req.body?.fileId ?? '').trim();
      if (!fileId) {
        res.status(400).json({ error: 'معرف الملف مطلوب' });
        return;
      }

      const loaded = await loadVerifiedLessonFile(fileId);
      if (!loaded) {
        res.status(404).json({ error: 'الملف غير موجود' });
        return;
      }

      const question = `شرح الملف: ${loaded.file.file_name}`;
      const forceRefresh = Boolean(req.body?.forceRefresh);

      // Reuse real previously-generated explanation from Supabase so reopening the modal doesn't burn daily quota
      if (!forceRefresh) {
        const { data: existingExplanation } = await supabase
          .from('chat_history')
          .select('id, student_id, lesson_id, question, answer, created_at')
          .eq('lesson_id', loaded.file.lesson_id)
          .eq('question', question)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingExplanation?.answer) {
          res.json({ record: existingExplanation, cached: true });
          return;
        }
      }

      const { data: lessonRow } = await supabase
        .from('lessons')
        .select('id, title, lesson_number, description')
        .eq('id', loaded.file.lesson_id)
        .maybeSingle();

      const { parts: fileParts, hasInlineFile } = await buildGeminiFileParts(loaded.file);
      const promptText = hasInlineFile
        ? `اشرح محتوى هذا الملف فقط ("${loaded.file.file_name}") باللغة العربية بأسلوب مبسط وسلس وواضح، مع ذكر:\n1. الفكرة الأساسية للملف في سطرين.\n2. أهم النقاط والمفاهيم الواردة داخل الملف (4 إلى 6 نقاط مركزة).\n3. مثال عملي أو خلاصة تطبيقية سريعة.\nاجعل الشرح واضحاً ومناسباً للقراءة والاستماع الصوتي بدون رموز ماركداون معقدة.`
        : `اشرح الملف "${loaded.file.file_name}" (نوعه: ${loaded.file.file_type}) التابع للدرس #${lessonRow?.lesson_number ?? ''} "${lessonRow?.title ?? ''}" باللغة العربية بأسلوب مبسط ومنظم ومناسب للقراءة والاستماع الصوتي.\nوصف الدرس المرتبط: ${lessonRow?.description || 'غير متوفر'}.`;

      const response = await generateWithQuotaFallback({
        contents: { parts: [...fileParts, { text: promptText }] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `أنت المعلم الذكي في منصة GTI-AI Academy. اشرح الملف المحدد فقط ("${loaded.file.file_name}") بدقة ووضوح باللغة العربية المبسطة والراقية.`,
        },
      });

      const answer = (response.text ?? '').trim() || 'عذراً، تعذر شرح هذا الملف حالياً.';

      const { data: saved } = await supabase
        .from('chat_history')
        .insert({
          student_id: req.user!.id,
          lesson_id: loaded.file.lesson_id,
          question,
          answer,
        })
        .select('id, student_id, lesson_id, question, answer, created_at')
        .single();

      res.json({
        record: saved ?? {
          id: crypto.randomUUID(),
          student_id: req.user!.id,
          lesson_id: loaded.file.lesson_id,
          question,
          answer,
          created_at: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error('AI file explain error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/file-chat', requireAuth, async (req: AuthedRequest, res) => {
    const startedAt = Date.now();
    // Hard 7.5s total budget so Vercel never times out (FUNCTION_INVOCATION_TIMEOUT)
    const llmDeadline = startedAt + 6800;
    try {
      const fileId = String(req.body?.fileId ?? '').trim();
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-4) : [];

      if (!fileId || !question) {
        res.status(400).json({ error: 'يرجى كتابة سؤالك أولاً' });
        return;
      }
      if (question.length > 2000) {
        res.status(400).json({ error: 'السؤال طويل جداً، يرجى اختصاره' });
        return;
      }

      const loaded = await loadVerifiedLessonFile(fileId);
      if (!loaded) {
        res.status(404).json({ error: 'الملف غير موجود' });
        return;
      }

      // Fetch lesson metadata (+ cached file explanation only if client sent no history) in parallel.
      // Never re-download large binary PDFs on every chat message (that caused FUNCTION_INVOCATION_TIMEOUT).
      const explainKey = `شرح الملف: ${loaded.file.file_name}`;
      const [lessonRes, cachedExplainRes] = await Promise.all([
        supabase
          .from('lessons')
          .select('id, title, lesson_number, description')
          .eq('id', loaded.file.lesson_id)
          .maybeSingle(),
        history.length === 0
          ? supabase
              .from('chat_history')
              .select('answer')
              .eq('lesson_id', loaded.file.lesson_id)
              .eq('question', explainKey)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const lessonRow = lessonRes.data;
      const savedExplain = cachedExplainRes.data?.answer
        ? String(cachedExplainRes.data.answer).slice(0, 1200)
        : '';

      const historyText = history
        .map(
          (m: { question?: string; answer?: string }) =>
            `الطالب: ${String(m.question || '').slice(0, 300)}\nالمعلم: ${String(m.answer || '').slice(0, 700)}`
        )
        .join('\n\n');

      const contextBlocks: string[] = [];
      if (savedExplain) contextBlocks.push(`ملخص الملف السابق:\n${savedExplain}`);
      if (historyText) contextBlocks.push(`المحادثة السابقة:\n${historyText}`);
      if (lessonRow?.description) {
        contextBlocks.push(`وصف الدرس: ${String(lessonRow.description).slice(0, 400)}`);
      }

      const promptText =
        contextBlocks.length > 0
          ? `${contextBlocks.join('\n\n')}\n\nسؤال الطالب حول الملف "${loaded.file.file_name}":\n${question}`
          : `سؤال الطالب حول الملف "${loaded.file.file_name}":\n${question}`;

      const systemInstruction = `أنت المعلم الذكي في منصة GTI-AI Academy. أجب باللغة العربية الواضحة والمبسطة مع التركيز على الملف "${loaded.file.file_name}" (الدرس #${lessonRow?.lesson_number ?? ''}: ${lessonRow?.title ?? ''}).
قاعدة صارمة: اجعل الرد مختصراً ومباشراً بحد أقصى 150 كلمة، بدون مقدمات طويلة أو رموز ماركداون معقدة، ومناسباً للقراءة والاستماع الصوتي.`;

      const answer = await generateFastChatReply(promptText, systemInstruction, llmDeadline, 150);

      const fallbackRecord = {
        id: crypto.randomUUID(),
        student_id: req.user!.id,
        lesson_id: loaded.file.lesson_id,
        question,
        answer,
        created_at: new Date().toISOString(),
      };

      // Save to Supabase within remaining budget so saving never pushes past 8s
      const saveBudget = Math.max(400, 7600 - (Date.now() - startedAt));
      const saved = await Promise.race([
        supabase
          .from('chat_history')
          .insert({
            student_id: req.user!.id,
            lesson_id: loaded.file.lesson_id,
            question: `[${loaded.file.file_name}] ${question}`,
            answer,
          })
          .select('id, student_id, lesson_id, question, answer, created_at')
          .single()
          .then((r) => r.data ?? null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), saveBudget)),
      ]);

      res.json({
        record: {
          ...(saved ?? fallbackRecord),
          question,
          answer,
        },
      });
    } catch (err) {
      console.error('AI file chat error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/file-mindmap', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const fileId = String(req.body?.fileId ?? '').trim();
      if (!fileId) {
        res.status(400).json({ error: 'معرف الملف مطلوب' });
        return;
      }

      const loaded = await loadVerifiedLessonFile(fileId);
      if (!loaded) {
        res.status(404).json({ error: 'الملف غير موجود' });
        return;
      }

      const { data: lessonRow } = await supabase
        .from('lessons')
        .select('id, title, lesson_number, description')
        .eq('id', loaded.file.lesson_id)
        .maybeSingle();

      const { parts: fileParts, hasInlineFile } = await buildGeminiFileParts(loaded.file);
      const cleanFileTitle = loaded.file.file_name.replace(/\.[^.]+$/, '') || loaded.file.file_name;

      const promptText = hasInlineFile
        ? `حوّل محتوى هذا الملف فقط ("${loaded.file.file_name}") إلى خريطة ذهنية عربية تعليمية مركزة وغنية. اجعل العنوان المركزي "${cleanFileTitle}"، وأنشئ 4 إلى 6 فروع رئيسية وتحت كل فرع 2 إلى 4 نقاط فرعية مختصرة مع ملاحظة توضيحية قصيرة لكل نقطة.`
        : `حوّل الملف "${loaded.file.file_name}" (ضمن الدرس #${lessonRow?.lesson_number ?? ''}: ${lessonRow?.title ?? ''} - ${lessonRow?.description || ''}) إلى خريطة ذهنية عربية تعليمية تحتوي على 4 إلى 6 فروع رئيسية وتحت كل فرع 2 إلى 4 نقاط فرعية مختصرة. اجعل العنوان المركزي "${cleanFileTitle}".`;

      const response = await generateWithQuotaFallback({
        contents: { parts: [...fileParts, { text: promptText }] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'أنت مصمم مناهج تعليمية في GTI-AI Academy. أنشئ خرائط ذهنية عربية مركزة ومختصرة وسهلة التذكر بصيغة JSON مطابقة تماماً للمخطط المطلوب.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'اسم الملف أو العنوان المركزي' },
              subtitle: { type: Type.STRING, description: 'ملخص قصير للملف في جملة واحدة' },
              branches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING, description: 'عنوان الفرع الرئيسي (2-5 كلمات)' },
                    color: {
                      type: Type.STRING,
                      description: 'One of: violet, blue, cyan, gold, emerald, rose',
                    },
                    summary: { type: Type.STRING, description: 'شرح مختصر للفرع' },
                    children: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING, description: 'عنوان النقطة الفرعية' },
                          note: { type: Type.STRING, description: 'ملاحظة تعليمية مختصرة' },
                        },
                        required: ['id', 'label', 'note'],
                      },
                    },
                  },
                  required: ['id', 'label', 'color', 'summary', 'children'],
                },
              },
            },
            required: ['title', 'subtitle', 'branches'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);
      const allowedColors = ['violet', 'blue', 'cyan', 'gold', 'emerald', 'rose'];

      const sanitized = {
        title: String(parsed?.title || cleanFileTitle),
        subtitle: String(parsed?.subtitle || loaded.file.file_name),
        branches: Array.isArray(parsed?.branches)
          ? parsed.branches.slice(0, 6).map((b: Record<string, unknown>, idx: number) => ({
              id: String(b.id || `fb-${idx + 1}`),
              label: String(b.label || `محور ${idx + 1}`),
              color: allowedColors.includes(String(b.color))
                ? String(b.color)
                : allowedColors[idx % allowedColors.length],
              summary: String(b.summary || ''),
              children: Array.isArray(b.children)
                ? b.children.slice(0, 5).map((c: Record<string, unknown>, cIdx: number) => ({
                    id: String(c.id || `fb-${idx + 1}-c-${cIdx + 1}`),
                    label: String(c.label || ''),
                    note: String(c.note || ''),
                  }))
                : [],
            }))
          : [],
      };

      res.json({ mindMap: sanitized });
    } catch (err) {
      console.error('AI file mindmap error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/tts', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'النص المطلوب تحويله لصوت فارغ' });
        return;
      }

      // Clean markdown characters and keep speech concise & fast
      const cleanText = rawText
        .replace(/[*_#`~>]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1500);

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Clear, warm, articulate Arabic academy instructor',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(500).json({ error: 'لم يتم توليد الصوت من الخادم' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      console.error('AI TTS error:', err);
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post(
    '/api/ai/transcribe',
    requireAuth,
    uploadAudio.single('audio'),
    async (req: AuthedRequest, res) => {
      try {
        if (!req.file || !req.file.buffer?.length) {
          res.status(400).json({ error: 'لم يتم استلام تسجيل صوتي' });
          return;
        }

        const base64Audio = req.file.buffer.toString('base64');
        const mimeType = (req.file.mimetype || 'audio/webm').split(';')[0].trim() || 'audio/webm';

        const response = await ttsAi.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Audio,
                },
              },
              {
                text: 'فرّغ هذا التسجيل الصوتي بدقة إلى نص باللغة العربية (أو الإنجليزية للمصطلحات التقنية المذكورة) بدون أي إضافات أو مقدمات.',
              },
            ],
          },
        });

        const text = (response.text ?? '').trim();
        res.json({ text });
      } catch (err) {
        console.error('AI transcribe error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // --- Admin Routes (Owner & Teacher share 100% identical permissions) ---
  app.get('/api/admin/dashboard', requireAuth, requireStaff, async (_req, res) => {
    try {
      const [studentsRes, lessonsRes, downloadsRes, chatsRes] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'student'),
        supabase
          .from('lessons')
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .order('lesson_number', { ascending: true }),
        supabase.from('student_saved').select('lesson_id').eq('type', 'download'),
        supabase.from('chat_history').select('id', { count: 'exact', head: true }),
      ]);

      const countMap = new Map<string, number>();
      for (const row of downloadsRes.data ?? []) {
        const key = String(row.lesson_id);
        countMap.set(key, (countMap.get(key) ?? 0) + 1);
      }

      const lessonsList = lessonsRes.data ?? [];
      const mostDownloaded = lessonsList
        .map((lesson) => ({
          lesson,
          downloads: countMap.get(String(lesson.id)) ?? 0,
        }))
        .sort((a, b) => b.downloads - a.downloads || a.lesson.lesson_number - b.lesson.lesson_number)
        .slice(0, 8);

      res.json({
        studentsCount: studentsRes.count ?? 0,
        lessonsCount: lessonsList.length,
        downloadsCount: (downloadsRes.data ?? []).length,
        botQuestionsCount: chatsRes.count ?? 0,
        mostDownloaded,
      });
    } catch (err) {
      console.error('Admin dashboard error:', err);
      res.status(500).json({ error: 'تعذر تحميل بيانات لوحة التحكم' });
    }
  });

  app.get('/api/admin/students', requireAuth, requireStaff, async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const { data, error } = await supabase
        .from('users')
        .select('id, name, role, status, created_at')
        .eq('role', 'student')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Admin students error:', error);
        res.status(500).json({ error: 'تعذر تحميل قائمة الطلاب' });
        return;
      }

      let students = (data ?? []).map((r) => toSafeUser(r as Record<string, unknown>));
      if (q) {
        const normQ = normalizeArabicName(q);
        students = students.filter((s) => normalizeArabicName(s.name).includes(normQ));
      }

      res.json({ students });
    } catch (err) {
      console.error('Admin students error:', err);
      res.status(500).json({ error: 'تعذر تحميل قائمة الطلاب' });
    }
  });

  app.patch('/api/admin/students/:id/status', requireAuth, requireStaff, async (req, res) => {
    try {
      const { id } = req.params;
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';

      const { data, error } = await supabase
        .from('users')
        .update({ status })
        .eq('id', id)
        .eq('role', 'student')
        .select('id, name, role, status, created_at')
        .maybeSingle();

      if (error || !data) {
        res.status(404).json({ error: 'تعذر تحديث حالة الطالب' });
        return;
      }

      res.json({ student: toSafeUser(data as Record<string, unknown>) });
    } catch (err) {
      console.error('Update student status error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء تحديث حالة الطالب' });
    }
  });

  app.delete('/api/admin/students/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const { id } = req.params;
      // Clean dependent rows first in case foreign keys don't cascade
      await Promise.all([
        supabase.from('student_saved').delete().eq('student_id', id),
        supabase.from('chat_history').delete().eq('student_id', id),
      ]);

      const { error } = await supabase.from('users').delete().eq('id', id).eq('role', 'student');
      if (error) {
        console.error('Delete student error:', error);
        res.status(500).json({ error: 'تعذر حذف الطالب' });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Delete student error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء حذف الطالب' });
    }
  });

  app.post(
    '/api/admin/lessons',
    requireAuth,
    requireStaff,
    uploadLessonFiles.array('files', 10),
    async (req: AuthedRequest, res) => {
      try {
        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const lessonNumber = Number(req.body?.lesson_number);
        const rawYoutube =
          typeof req.body?.youtube_url === 'string' ? req.body.youtube_url.trim() : '';
        const youtubeUrl =
          rawYoutube &&
          !/^https?:\/\//i.test(rawYoutube) &&
          /^(www\.)?(youtube\.com|youtu\.be)\//i.test(rawYoutube)
            ? `https://${rawYoutube}`
            : rawYoutube;
        const description =
          typeof req.body?.description === 'string' ? req.body.description.trim() : '';

        if (!title || title.length > 200) {
          res.status(400).json({ error: 'يرجى إدخال اسم الدرس بشكل صحيح' });
          return;
        }
        if (!Number.isFinite(lessonNumber) || lessonNumber < 1) {
          res.status(400).json({ error: 'يرجى إدخال رقم درس صحيح (1 فأكثر)' });
          return;
        }
        if (youtubeUrl && !isValidHttpUrl(youtubeUrl)) {
          res.status(400).json({ error: 'رابط يوتيوب غير صالح. يرجى التأكد أنه يبدأ بـ https://' });
          return;
        }

        const { data: lesson, error } = await supabase
          .from('lessons')
          .insert({
            title,
            lesson_number: Math.floor(lessonNumber),
            youtube_url: youtubeUrl,
            description,
            created_by: req.user!.id,
          })
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .single();

        if (error || !lesson || !lesson.id) {
          console.error('Create lesson error:', error);
          if (isSupabasePermissionDenied(error)) {
            res.status(403).json({ error: DB_PERMISSION_ARABIC_MSG });
            return;
          }
          const detail = error?.message ? `: ${error.message}` : '';
          res.status(500).json({ error: `فشل حفظ الدرس في Supabase${detail}` });
          return;
        }

        const { data: verifiedLesson, error: verifyError } = await supabase
          .from('lessons')
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .eq('id', lesson.id)
          .maybeSingle();

        if (verifyError || !verifiedLesson) {
          console.error('Verify inserted lesson error:', verifyError);
          res.status(500).json({
            error: `لم يتم تأكيد حفظ الدرس في جدول lessons${verifyError?.message ? `: ${verifyError.message}` : ''}`,
          });
          return;
        }

        const files = (req.files as Express.Multer.File[]) || [];
        const { inserted, warnings } =
          files.length > 0
            ? await attachFilesToLesson(String(verifiedLesson.id), files)
            : { inserted: [], warnings: [] };

        res.status(201).json({
          lesson: { ...verifiedLesson, files: inserted, download_count: 0 },
          uploadWarnings: warnings.length ? warnings : undefined,
        });
      } catch (err) {
        console.error('Create lesson error:', err);
        const detail = err instanceof Error ? `: ${err.message}` : '';
        res.status(500).json({ error: `حدث خطأ أثناء رفع الدرس${detail}` });
      }
    }
  );

  app.put(
    '/api/admin/lessons/:id',
    requireAuth,
    requireStaff,
    uploadLessonFiles.array('files', 10),
    async (req: AuthedRequest, res) => {
      try {
        const { id } = req.params;
        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const lessonNumber = Number(req.body?.lesson_number);
        const youtubeUrl =
          typeof req.body?.youtube_url === 'string' ? req.body.youtube_url.trim() : '';
        const description =
          typeof req.body?.description === 'string' ? req.body.description.trim() : '';

        if (!title || title.length > 200) {
          res.status(400).json({ error: 'يرجى إدخال اسم الدرس بشكل صحيح' });
          return;
        }
        if (!Number.isFinite(lessonNumber) || lessonNumber < 1) {
          res.status(400).json({ error: 'يرجى إدخال رقم درس صحيح' });
          return;
        }
        if (youtubeUrl && !isValidHttpUrl(youtubeUrl)) {
          res.status(400).json({ error: 'رابط يوتيوب غير صالح' });
          return;
        }

        const { data: lesson, error } = await supabase
          .from('lessons')
          .update({
            title,
            lesson_number: Math.floor(lessonNumber),
            youtube_url: youtubeUrl,
            description,
          })
          .eq('id', id)
          .select('id, title, lesson_number, youtube_url, description, created_by, created_at')
          .maybeSingle();

        if (error || !lesson) {
          res.status(404).json({ error: 'تعذر تحديث الدرس' });
          return;
        }

        const files = (req.files as Express.Multer.File[]) || [];
        const { warnings } =
          files.length > 0
            ? await attachFilesToLesson(String(lesson.id), files)
            : { warnings: [] };

        const { data: allFiles } = await supabase
          .from('lesson_files')
          .select('id, lesson_id, file_name, file_type, file_url, created_at')
          .eq('lesson_id', id)
          .order('created_at', { ascending: true });

        res.json({
          lesson: { ...lesson, files: allFiles ?? [] },
          uploadWarnings: warnings.length ? warnings : undefined,
        });
      } catch (err) {
        console.error('Update lesson error:', err);
        res.status(500).json({ error: 'حدث خطأ أثناء تعديل الدرس' });
      }
    }
  );

  app.delete('/api/admin/lessons/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const { id } = req.params;
      await Promise.all([
        supabase.from('lesson_files').delete().eq('lesson_id', id),
        supabase.from('student_saved').delete().eq('lesson_id', id),
        supabase.from('chat_history').delete().eq('lesson_id', id),
      ]);

      const { error } = await supabase.from('lessons').delete().eq('id', id);
      if (error) {
        console.error('Delete lesson error:', error);
        res.status(500).json({ error: 'تعذر حذف الدرس' });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Delete lesson error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء حذف الدرس' });
    }
  });

  app.delete('/api/admin/lesson-files/:fileId', requireAuth, requireStaff, async (req, res) => {
    try {
      const { fileId } = req.params;
      const { error } = await supabase.from('lesson_files').delete().eq('id', fileId);
      if (error) {
        res.status(500).json({ error: 'تعذر حذف الملف' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete file error:', err);
      res.status(500).json({ error: 'حدث خطأ أثناء حذف الملف' });
    }
  });

  // Multer error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: 'تجاوز حجم الملف الحد المسموح (25 ميجابايت)' });
      return;
    }
    if (err instanceof Error && err.message.includes('نوع الملف')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  return app;
}

export const app = createApiApp();
export default app;
