import type {
  AdminDashboardStats,
  ChatMessageRecord,
  Lesson,
  MindMapData,
  PublicStats,
  SafeUser,
  SavedItem,
  UserRole,
  UserStatus,
} from '../types';

// Keep auth token strictly in memory (never localStorage or sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const response = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : { error: await response.text() };

  if (!response.ok) {
    throw new Error(data?.error || 'حدث خطأ أثناء الاتصال بالخادم');
  }

  return data as T;
}

export const api = {
  // Public
  getPublicStats: () => request<PublicStats & { dbPermissionRequired?: boolean }>('/api/stats/public'),
  getPublicLessons: () =>
    request<{ lessons: Lesson[]; dbPermissionRequired?: boolean }>('/api/lessons/public'),

  // Auth
  login: (payload: { name: string; password: string; portal: UserRole }) =>
    request<{ token: string; user: SafeUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerStudent: (payload: {
    name: string;
    password: string;
    confirmPassword: string;
    agreedToPrivacy: boolean;
  }) =>
    request<{ token: string; user: SafeUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: SafeUser }>('/api/auth/me'),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  updateProfile: (payload: {
    name: string;
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }) =>
    request<{ user: SafeUser; token: string }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Lessons (authenticated)
  getLessons: () => request<{ lessons: Lesson[] }>('/api/lessons'),
  getLesson: (id: string) => request<{ lesson: Lesson }>(`/api/lessons/${encodeURIComponent(id)}`),
  recordDownload: (lessonId: string, fileName?: string) =>
    request<{ ok: boolean }>(`/api/lessons/${encodeURIComponent(lessonId)}/download`, {
      method: 'POST',
      body: JSON.stringify({ fileName: fileName || 'lesson' }),
    }),

  // Student saved items (favorites, progress, mindmaps, downloads)
  getSaved: () => request<{ items: SavedItem[] }>('/api/saved'),
  toggleFavorite: (lessonId: string) =>
    request<{ favorited: boolean; item?: SavedItem }>('/api/saved/favorite', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    }),
  setProgress: (lessonId: string, completed: boolean) =>
    request<{ completed: boolean; item?: SavedItem }>('/api/saved/progress', {
      method: 'POST',
      body: JSON.stringify({ lessonId, completed }),
    }),
  saveMindMap: (lessonId: string, mindMap: MindMapData) =>
    request<{ item: SavedItem }>('/api/saved/mindmap', {
      method: 'POST',
      body: JSON.stringify({ lessonId, mindMap }),
    }),
  deleteSavedItem: (id: string) =>
    request<{ ok: boolean }>(`/api/saved/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Chat history & AI (Gemini)
  getChatHistory: (lessonId: string) =>
    request<{ messages: ChatMessageRecord[] }>(`/api/chat/${encodeURIComponent(lessonId)}`),

  askAiTutor: (lessonId: string, question: string) =>
    request<{ record: ChatMessageRecord }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ lessonId, question }),
    }),

  explainLessonWithAi: (lessonId: string) =>
    request<{ record: ChatMessageRecord }>('/api/ai/explain', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    }),

  generateMindMap: (lessonId: string) =>
    request<{ mindMap: MindMapData }>('/api/ai/mindmap', {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    }),

  // Per-file Gemini AI endpoints
  explainFileWithAi: (fileId: string) =>
    request<{ record: ChatMessageRecord }>('/api/ai/file-explain', {
      method: 'POST',
      body: JSON.stringify({ fileId }),
    }),

  chatAboutFileWithAi: (
    fileId: string,
    question: string,
    history: Array<{ question: string; answer: string }>
  ) =>
    request<{ record: ChatMessageRecord }>('/api/ai/file-chat', {
      method: 'POST',
      body: JSON.stringify({ fileId, question, history }),
    }),

  generateFileMindMap: (fileId: string) =>
    request<{ mindMap: MindMapData }>('/api/ai/file-mindmap', {
      method: 'POST',
      body: JSON.stringify({ fileId }),
    }),

  // Per-file in-page fetch (for modal preview)
  fetchFileBlob: async (fileId: string): Promise<Blob> => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    const response = await fetch(`${API_BASE}/api/lesson-files/${encodeURIComponent(fileId)}/stream`, {
      cache: 'no-store',
      headers,
    });
    if (!response.ok) {
      throw new Error('تعذر تحميل الملف للمعاينة');
    }
    return response.blob();
  },

  // Per-file in-page download with live progress percentage
  downloadFileWithProgress: async (
    fileId: string,
    onProgress: (percent: number) => void
  ): Promise<Blob> => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    const response = await fetch(`${API_BASE}/api/lesson-files/${encodeURIComponent(fileId)}/download`, {
      cache: 'no-store',
      headers,
    });
    if (!response.ok) {
      throw new Error('تعذر تنزيل الملف من الخادم');
    }

    const total = Number(response.headers.get('content-length') || 0);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    if (!response.body) {
      onProgress(100);
      return response.blob();
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (total > 0) {
          onProgress(Math.min(99, Math.round((received / total) * 100)));
        } else {
          onProgress(Math.min(90, Math.round(received / 4096) * 5));
        }
      }
    }

    onProgress(100);
    return new Blob(chunks as BlobPart[], { type: contentType });
  },

  synthesizeSpeech: (text: string) =>
    request<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  transcribeAudio: (audioBlob: Blob) => {
    const form = new FormData();
    form.append('audio', audioBlob, 'voice.webm');
    return request<{ text: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: form,
    });
  },

  // Admin (owner & teacher — identical 100% permissions)
  getAdminDashboard: () => request<AdminDashboardStats>('/api/admin/dashboard'),
  getAdminStudents: (search?: string) => {
    const qs = search && search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    return request<{ students: SafeUser[] }>(`/api/admin/students${qs}`);
  },
  updateStudentStatus: (id: string, status: UserStatus) =>
    request<{ student: SafeUser }>(`/api/admin/students/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteStudent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  createLesson: (formData: FormData) =>
    request<{ lesson: Lesson; uploadWarnings?: string[] }>('/api/admin/lessons', {
      method: 'POST',
      body: formData,
    }),
  updateLesson: (id: string, formData: FormData) =>
    request<{ lesson: Lesson; uploadWarnings?: string[] }>(
      `/api/admin/lessons/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: formData,
      }
    ),
  deleteLesson: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/lessons/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  deleteLessonFile: (fileId: string) =>
    request<{ ok: boolean }>(`/api/admin/lesson-files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    }),
};
