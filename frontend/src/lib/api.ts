import { getToken } from "./auth";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8787";

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

export async function signup(
  email: string,
  password: string
): Promise<{ token: string }> {
  return request("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function login(
  email: string,
  password: string
): Promise<{ token: string }> {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function sendMessage(
  message: string
): Promise<{ response: string; action: string; data: any }> {
  return request("/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export async function getHistory(): Promise<
  { role: string; content: string }[]
> {
  const data = await request("/chat/history", { method: "GET" });
  return data.messages || [];
}
