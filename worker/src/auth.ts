import { scrypt } from "@noble/hashes/scrypt";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { Env, JWTPayload } from "./types";
import { insertUser, getUserByEmail } from "./db";

function generateSalt(): string {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return bytesToHex(salt);
}

export function hashPassword(password: string): string {
  const salt = generateSalt();
  const hash = scrypt(password, salt, { N: 2 ** 14, r: 8, p: 1, dkLen: 32 });
  return `${salt}:${bytesToHex(hash)}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const computed = scrypt(password, salt, {
    N: 2 ** 14,
    r: 8,
    p: 1,
    dkLen: 32,
  });
  return bytesToHex(computed) === hash;
}

async function createJWT(
  payload: JWTPayload,
  secret: string
): Promise<string> {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${header}.${body}`)
  );
  const sig = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return `${header}.${body}.${sig}`;
}

export async function verifyJWT(
  token: string,
  secret: string
): Promise<JWTPayload | null> {
  try {
    const [header, body, sig] = token.split(".");
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigBytes = Uint8Array.from(
      atob(sig.replace(/-/g, "+").replace(/_/g, "/")),
      (c) => c.charCodeAt(0)
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      encoder.encode(`${header}.${body}`)
    );

    if (!valid) return null;

    const payload: JWTPayload = JSON.parse(
      atob(body.replace(/-/g, "+").replace(/_/g, "/"))
    );

    if (payload.exp < Date.now() / 1000) return null;

    return payload;
  } catch {
    return null;
  }
}

export async function handleSignup(
  request: Request,
  env: Env
): Promise<Response> {
  const { email, password } = (await request.json()) as {
    email: string;
    password: string;
  };

  if (!email || !password || password.length < 8) {
    return Response.json(
      { error: "Email and password (min 8 chars) required" },
      { status: 400 }
    );
  }

  const existing = await getUserByEmail(env.DB, email);
  if (existing) {
    return Response.json({ error: "Email already registered" }, { status: 409 });
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(password);
  await insertUser(env.DB, userId, email, passwordHash);

  const token = await createJWT(
    { user_id: userId, email, exp: Math.floor(Date.now() / 1000) + 7 * 86400 },
    env.JWT_SECRET
  );

  return Response.json({ token, user_id: userId });
}

export async function handleLogin(
  request: Request,
  env: Env
): Promise<Response> {
  const { email, password } = (await request.json()) as {
    email: string;
    password: string;
  };

  if (!email || !password) {
    return Response.json(
      { error: "Email and password required" },
      { status: 400 }
    );
  }

  const user = await getUserByEmail(env.DB, email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return Response.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const token = await createJWT(
    {
      user_id: user.id,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 7 * 86400,
    },
    env.JWT_SECRET
  );

  return Response.json({ token, user_id: user.id });
}
