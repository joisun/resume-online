import type {
  AuthSession,
  ResumeResponse,
  ResumeSettings,
  RootSettingsForm,
  UserItem,
  VisitorRecord,
} from "@/types";

const AUTH_SESSION_KEY = "resume_auth_session";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getAuthSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

export function setAuthSession(session: AuthSession): void {
  sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const session = getAuthSession();
  return {
    ...(session?.token ? { "x-auth-token": session.token } : {}),
    ...extra,
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    let code: string | undefined;
    try {
      const errBody = (await response.json()) as { error?: string };
      code = errBody.error;
    } catch {
      // ignore non-json error
    }
    throw new ApiError(response.status, `HTTP ${response.status}`, code);
  }
  return response.json() as Promise<T>;
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<AuthSession> {
  return requestJson<AuthSession>("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: username.trim() || "default",
      password: password.trim(),
    }),
  });
}

export async function changeAccountPassword(
  payload: { currentPassword: string; newPassword: string },
  username?: string
): Promise<void> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  await requestJson<{ ok: boolean }>(`/api/changePassword${query}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
}

export async function verifyResumeAccess(
  username: string,
  password: string
): Promise<boolean> {
  try {
    const res = await requestJson<{ valid: boolean }>("/api/verifyAccess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    return res.valid;
  } catch {
    return false;
  }
}

export async function fetchResume(options?: {
  username?: string;
  track?: boolean;
}): Promise<ResumeResponse> {
  const params = new URLSearchParams();
  const targetUser = options?.username?.trim() || "default";
  params.set("username", targetUser);

  if (options?.track === false) {
    params.set("track", "0");
  } else {
    const existingId = sessionStorage.getItem(`access_id:${targetUser}`);
    if (existingId) {
      params.set("visitorId", existingId);
    }
  }
  return requestJson<ResumeResponse>(`/api/get?${params.toString()}`);
}

export async function saveResume(
  content: string,
  username?: string
): Promise<void> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  const response = await fetch(`/api/save${query}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ context: content }),
  });
  if (!response.ok) {
    throw new ApiError(response.status, `保存失败 (${response.status})`);
  }
}

export async function fetchSettings(username?: string): Promise<ResumeSettings> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  return requestJson<ResumeSettings>(`/api/getSettings${query}`);
}

export async function fetchRootSettings(
  username?: string
): Promise<RootSettingsForm> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  const data = await requestJson<
    Omit<RootSettingsForm, "DISABLE_TRANSITION" | "HIDE_ACCESS_PASSWD"> & {
      DISABLE_TRANSITION: number;
      HIDE_ACCESS_PASSWD: number;
    }
  >(`/api/getRootSettings${query}`, {
    headers: authHeaders(),
  });
  return {
    ...data,
    DISABLE_TRANSITION: data.DISABLE_TRANSITION !== 0,
    HIDE_ACCESS_PASSWD: data.HIDE_ACCESS_PASSWD !== 0,
  };
}

export async function updateRootSettings(
  form: RootSettingsForm,
  username?: string
): Promise<void> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  const response = await fetch(`/api/updateSettings${query}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(form),
  });
  if (!response.ok) {
    throw new ApiError(response.status, `更新设置失败 (${response.status})`);
  }
}

export async function fetchVisitors(
  username?: string
): Promise<VisitorRecord[]> {
  const query = username ? `?username=${encodeURIComponent(username)}` : "";
  return requestJson<VisitorRecord[]>(`/api/getVisitors${query}`, {
    headers: authHeaders(),
  });
}

export async function fetchUsers(): Promise<UserItem[]> {
  return requestJson<UserItem[]>("/api/users", {
    headers: authHeaders(),
  });
}

export async function createUser(payload: {
  username: string;
  display_name: string;
  password: string;
  initial_content?: string;
}): Promise<{ username: string; display_name: string }> {
  return requestJson<{ username: string; display_name: string }>("/api/users", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
}

export async function updateUser(
  username: string,
  payload: {
    display_name?: string;
    password?: string;
    is_active?: boolean;
  }
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/users/${encodeURIComponent(username)}`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteUser(username: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/users/${encodeURIComponent(username)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
}

export function sendLeaveBeacon(uuid: string | null): void {
  if (!uuid) return;
  navigator.sendBeacon(`/api/userLeaved?id=${encodeURIComponent(uuid)}`);
}
