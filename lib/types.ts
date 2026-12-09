export type Role = "host" | "admin";
export type SessionStatus = "lobby" | "question" | "reveal" | "ended";

export type Question = {
  id: string;
  quiz_id: string;
  position: number;
  text: string;
  options: string[]; // always 4
  correct_index: number; // 1-4
  time_limit_seconds: number;
};

export type Quiz = {
  id: string;
  owner_id: string;
  title: string;
  created_at: string;
  questions?: Question[];
};

export type Session = {
  id: string;
  quiz_id: string;
  host_id: string;
  join_code: string;
  status: SessionStatus;
  current_question: number;
  question_started_at: string | null;
  created_at: string;
};

export type Player = {
  id: string;
  session_id: string;
  user_id: string;
  nickname: string;
  score: number;
  joined_at: string;
};

export type QuestionDraft = {
  text: string;
  options: string[]; // always 4
  correct_index: number; // 1-4
  time_limit_seconds: number; // 30-150
};