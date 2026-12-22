export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type QuizStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
export type QuizVisibility = 'HIDDEN' | 'PRIVATE' | 'PUBLIC';
export type ScoreVisibility = 'IMMEDIATE' | 'AFTER_RELEASE' | 'HIDDEN';

export interface User {
  id: number;
  role: Role;
  name: string;
  login_id: string;
  must_change_password: boolean;
  created_at?: string;
}

export interface QuizOption {
  id: number;
  text: string;
  image_url: string | null;
  position: number;
  is_correct?: boolean;
}

export interface Question {
  id: number;
  text: string;
  image_url: string | null;
  marks: number;
  position: number;
  options: QuizOption[];
}

export interface Quiz {
  id: number;
  teacher_id: number;
  title: string;
  description: string;
  room_code: string | null;
  duration_min: number;
  starts_at: string | null;
  ends_at: string | null;
  shuffle: boolean;
  visibility: QuizVisibility;
  score_visibility: ScoreVisibility;
  results_released: boolean;
  status: QuizStatus;
  questions?: Question[];
  _count?: { questions?: number; attempts?: number };
}
