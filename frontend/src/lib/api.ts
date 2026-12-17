export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export type UserRole = "recruiter" | "interviewer" | "candidate";

export interface UserPublic {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  username: string;
  company_name?: string | null;
  avatar_initials?: string | null;
  created_at: string;
}

export interface DemoAccount {
  role: UserRole;
  label: string;
  name: string;
  company: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserPublic;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  const storedToken =
    token !== undefined
      ? token
      : typeof window !== "undefined"
      ? localStorage.getItem("evalearth_token")
      : null;

  if (storedToken) {
    headers["Authorization"] = `Bearer ${storedToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      detail = errBody.detail || errBody.message || detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}
