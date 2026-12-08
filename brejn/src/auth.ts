import { timingSafeEqual } from "node:crypto";
import { SESSION_MS } from "./config.ts";

const enc = new TextEncoder();

export const COOKIE_NAME = "__Host-brejn_session";

export function sessionSecretOk(secret: string): boolean {
  return enc.encode(secret).byteLength >= 32;
}

export function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function b64urlToBytes(value: string): Uint8Array {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const bin = atob(value.replaceAll("-", "+").replaceAll("_", "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256(text: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return new Uint8Array(digest);
}

/** Like lange hasher, sammenlignet uten å avbryte tidlig. */
export async function passwordsMatch(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([
    sha256(`brejn.password.v1.${given}`),
    sha256(`brejn.password.v1.${expected}`),
  ]);
  const subtleFn = (
    crypto.subtle as SubtleCrypto & {
      timingSafeEqual?: (x: BufferSource, y: BufferSource) => boolean;
    }
  ).timingSafeEqual;
  if (typeof subtleFn === "function") return subtleFn.call(crypto.subtle, a, b);
  return timingSafeEqual(a, b);
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  if (!sessionSecretOk(secret)) throw new Error("session secret");
  const raw = await sha256(`brejn.hmac.v1.${secret}`);
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function createSession(secret: string, now = Date.now()): Promise<string> {
  const payload = bytesToB64url(
    enc.encode(
      JSON.stringify({
        v: 1,
        exp: now + SESSION_MS,
        n: crypto.randomUUID(),
      }),
    ),
  );
  const key = await hmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
  return `${payload}.${bytesToB64url(sig)}`;
}

export async function readSession(token: string, secret: string, now = Date.now()): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const payload = parts[0]!;
  const sigPart = parts[1]!;
  if (!payload || !sigPart) return false;
  let sig: Uint8Array;
  try {
    sig = b64urlToBytes(sigPart);
  } catch {
    return false;
  }
  const key = await hmacKey(secret);
  const ok = await crypto.subtle.verify("HMAC", key, sig, enc.encode(payload));
  if (!ok) return false;
  try {
    const json = JSON.parse(new TextDecoder().decode(b64urlToBytes(payload))) as { exp?: number };
    return typeof json.exp === "number" && json.exp > now;
  } catch {
    return false;
  }
}

async function aesKey(secret: string): Promise<CryptoKey> {
  if (!sessionSecretOk(secret)) throw new Error("session secret");
  const raw = await sha256(`brejn.aes.v1.${secret}`);
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Ugjennomsiktig blob. Klienten kan ikke lese fasiten. */
export async function sealJson(secret: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(value))),
  );
  return `${bytesToB64url(iv)}.${bytesToB64url(cipher)}`;
}

export async function openJson<T>(secret: string, sealed: string): Promise<T | null> {
  const parts = sealed.split(".");
  if (parts.length !== 2) return null;
  try {
    const iv = b64urlToBytes(parts[0]!);
    const cipher = b64urlToBytes(parts[1]!);
    const key = await aesKey(secret);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return rest.join("=");
  }
  return null;
}

export function sessionCookie(token: string, maxAge = SESSION_MS / 1000): string {
  return [
    `${COOKIE_NAME}=${token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Secure",
    "Path=/",
    `Max-Age=${maxAge}`,
  ].join("; ");
}
