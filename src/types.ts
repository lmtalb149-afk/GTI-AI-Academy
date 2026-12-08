export type UserRole = 'owner' | 'teacher' | 'student';
export type UserStatus = 'active' | 'suspended';
export type SavedItemType = 'favorite' | 'progress' | 'mindmap' | 'download';

export interface SafeUser {
  id: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

export interface LessonFile {
  id: string;
  lesson_id: string;
  file_name: string;
  file_type: string;
  file_url: string;
  created_at: string;
}

export interface Lesson {
  id: string;
  title: string;
  lesson_number: number;
  youtube_url: string;
  description: string;
  created_by: string | null;
  created_at: string;
  files?: LessonFile[];
  download_count?: number;
}

export interface SavedItem {
  id: string;
  student_id: string;
  lesson_id: string;
  type: SavedItemType;
  content: string | null;
  created_at: string;
}

export interface ChatMessageRecord {
  id: string;
  student_id: string;
  lesson_id: string;
  question: string;
  answer: string;
  created_at: string;
}

export interface PublicStats {
  studentsCount: number;
  lessonsCount: number;
  hoursCount: number;
}

export interface AdminDashboardStats {
  studentsCount: number;
  lessonsCount: number;
  downloadsCount: number;
  botQuestionsCount: number;
  mostDownloaded: Array<{
    lesson: Lesson;
    downloads: number;
  }>;
}

export interface MindMapChild {
  id: string;
  label: string;
  note?: string;
}

export interface MindMapBranch {
  id: string;
  label: string;
  color: 'violet' | 'blue' | 'cyan' | 'gold' | 'emerald' | 'rose';
  summary: string;
  children: MindMapChild[];
}

export interface MindMapData {
  title: string;
  subtitle: string;
  branches: MindMapBranch[];
}
