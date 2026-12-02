export type BgPattern =
  | "circuit-board"
  | "food"
  | "wave"
  | "foliage"
  | "square";

export type FontFamily = "font-sans" | "font-serif" | "font-mono";

export type FontWeight =
  | "font-thin"
  | "font-normal"
  | "font-medium"
  | "font-semibold"
  | "font-bold";

export type ResumeTheme = "default" | "modern" | "compact";

export interface ResumeSettings {
  hasPassword?: boolean;
  PASSWD: string;
  PASSWD_INPUT_LABEL: string;
  SUCCESS_TITLE: string;
  SUCCESS_CONTENT: string;
  ERROR_TITLE: string;
  ERROR_CONTENT: string;
  PASSINPUTPAGE_BG: BgPattern;
  FONT_FAMILY: FontFamily;
  FONT_WEIGHT: FontWeight;
  THEME: ResumeTheme;
  DISABLE_TRANSITION: number;
  HIDE_ACCESS_PASSWD: number;
}

export interface RootSettingsForm {
  PASSWD: string;
  PASSINPUTPAGE_BG: BgPattern;
  PASSWD_INPUT_LABEL: string;
  SUCCESS_TITLE: string;
  SUCCESS_CONTENT: string;
  ERROR_TITLE: string;
  ERROR_CONTENT: string;
  FONT_FAMILY: FontFamily;
  FONT_WEIGHT: FontWeight;
  THEME: ResumeTheme;
  DISABLE_TRANSITION: boolean;
  HIDE_ACCESS_PASSWD: boolean;
}

export interface ResumeResponse {
  content?: string;
  uuid?: string;
}

export interface VisitorRecord {
  id: string;
  created_time: string;
  leave_time: string | null;
  country: string | null;
  province: string | null;
  city: string | null;
  isp: string | null;
  ip: string | null;
}

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export type UserRole = "super_admin" | "user";

export interface AuthSession {
  username: string;
  display_name: string;
  role: UserRole;
  token: string;
}

export interface UserItem {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  updated_at: string;
  visitor_count: number;
  last_resume_update: string | null;
}
