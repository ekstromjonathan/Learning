import { createSession, openJson, passwordsMatch, readCookie, readSession, sessionCookie } from "./auth.ts";
import { hasSecret } from "./config.ts";
import { HttpError, json, readJson, sameOrigin, upstreamMessage } from "./http.ts";
import { buildLesson, readFocus } from "./lesson.ts";
import { UpstreamError } from "./openrouter.ts";
import { buildQuiz } from "./quiz.ts";
import { synthesize } from "./tts.ts";

const COOKIE = "brejn_session";

function secureCookie(request: Request): boolean {
  return new URL(request.url).protocol === "https:";
}

function cookieToken(request: Request): string | null {
  const raw = readCookie(request.headers.get("cookie"), COOKIE);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function hasSession(request: Request, env: Env): Promise<boolean> {
  if (!hasSecret(env.BREJN_PASSWORD)) return false;
  const token = cookieToken(request);
  if (!token) return false;
  return readSession(token, env.BREJN_PASSWORD);
}

function requirePassword(env: Env): void {
  if (!hasSecret(env.BREJN_PASSWORD)) throw new HttpError(503, "Passord er ikke satt opp.");
}

function assertMutation(request: Request): void {
  if (!sameOrigin(request) || request.headers.get("x-brejn") !== "1") {
    throw new HttpError(403, "Ugyldig opphav.");
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Ugyldig forespørsel.");
  }
  return value as Record<string, unknown>;
}

function forceMock(env: Env): boolean {
  const flag: string = env.BREJN_FORCE_MOCK;
  return flag === "true" || !hasSecret(env.OPENROUTER_API_KEY);
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return json({ error: "Ikke funnet." }, 404);

  try {
    if (request.method === "GET" && url.pathname === "/api/health") {
      return json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/api/login") {
      assertMutation(request);
      requirePassword(env);
      const body = record(await readJson(request));
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 1 || password.length > 200) throw new HttpError(400, "Skriv passordet.");
      const ok = await passwordsMatch(password, env.BREJN_PASSWORD);
      if (!ok) return json({ error: "Feil passord." }, 401);
      const token = await createSession(env.BREJN_PASSWORD);
      return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, secureCookie(request)) });
    }

    if (request.method === "POST" && url.pathname === "/api/logout") {
      assertMutation(request);
      return json({ ok: true }, 200, {
        "set-cookie": sessionCookie("", secureCookie(request), 0),
      });
    }

    if (request.method === "GET" && url.pathname === "/api/me") {
      requirePassword(env);
      if (!(await hasSession(request, env))) return json({ error: "Du må låse opp først." }, 401);
      return json({ ok: true, mode: forceMock(env) ? "mock" : "live" });
    }

    const ai =
      url.pathname === "/api/lesson" ||
      url.pathname === "/api/quiz" ||
      url.pathname === "/api/quiz/grade" ||
      url.pathname === "/api/speak";
    if (!ai) return json({ error: "Ikke funnet." }, 404);
    if (request.method !== "POST") throw new HttpError(405, "Metode ikke støttet.");

    assertMutation(request);
    requirePassword(env);
    if (!(await hasSession(request, env))) return json({ error: "Du må låse opp først." }, 401);

    const mock = forceMock(env);
    console.log(JSON.stringify({ message: "ai", path: url.pathname, mode: mock ? "mock" : "live" }));

    if (url.pathname === "/api/lesson") {
      const body = record(await readJson(request));
      const topic = typeof body.topic === "string" ? body.topic : "";
      if (topic.trim().length < 2 || topic.trim().length > 200) {
        throw new HttpError(400, "Skriv hva du vil lære.");
      }
      try {
        const lesson = await buildLesson({
          topic,
          focus: readFocus(body.focus),
          apiKey: env.OPENROUTER_API_KEY,
          forceMock: mock,
          referer: url.origin,
        });
        return json(lesson);
      } catch (error) {
        if (error instanceof UpstreamError) {
          console.error(JSON.stringify({ message: "lesson failed", status: error.status }));
          return json({ error: upstreamMessage(error.status) }, 502);
        }
        throw error;
      }
    }

    if (url.pathname === "/api/quiz") {
      const body = record(await readJson(request));
      const topic = typeof body.topic === "string" ? body.topic : "";
      if (topic.trim().length < 2) throw new HttpError(400, "Mangler tema.");
      const seen = Array.isArray(body.seen) ? body.seen.filter((item): item is string => typeof item === "string") : [];
      try {
        const quiz = await buildQuiz({
          topic,
          seen,
          apiKey: env.OPENROUTER_API_KEY,
          forceMock: mock,
          password: env.BREJN_PASSWORD,
          referer: url.origin,
        });
        return json(quiz);
      } catch (error) {
        if (error instanceof UpstreamError) {
          console.error(JSON.stringify({ message: "quiz failed", status: error.status }));
          return json({ error: upstreamMessage(error.status) }, 502);
        }
        throw error;
      }
    }

    if (url.pathname === "/api/quiz/grade") {
      const body = record(await readJson(request, 6_000));
      const seal = typeof body.seal === "string" ? body.seal : "";
      const choice = Number(body.choice);
      if (!seal || seal.length > 4_000) throw new HttpError(400, "Ugyldig svar.");
      if (!Number.isInteger(choice) || choice < 0 || choice > 2) throw new HttpError(400, "Ugyldig svar.");
      const opened = await openJson<{ answer?: number; why?: string }>(env.BREJN_PASSWORD, seal);
      if (!opened || !Number.isInteger(opened.answer) || typeof opened.why !== "string") {
        throw new HttpError(400, "Ugyldig svar.");
      }
      return json({
        correct: opened.answer === choice,
        why: opened.why,
        answer: opened.answer,
      });
    }

    const body = record(await readJson(request, 2_000));
    const text = typeof body.text === "string" ? body.text : "";
    if (text.trim().length < 1) throw new HttpError(400, "Ingenting å si.");
    const speech = await synthesize({
      text,
      providerId: env.TTS_PROVIDER,
      apiKey: env.OPENROUTER_API_KEY,
      forceMock: mock,
      referer: url.origin,
    });
    if (speech.kind === "browser") {
      return json({ engine: "browser", lang: "nb-NO", fallback: speech.fallback });
    }
    return new Response(speech.bytes, {
      headers: {
        "content-type": speech.contentType,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error(
      JSON.stringify({
        message: "unhandled",
        path: url.pathname,
        error: error instanceof Error ? error.name : "unknown",
      }),
    );
    return json({ error: "Noe gikk galt." }, 500);
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
