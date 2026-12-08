import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { handleRequest } from "../src/index.ts";

const originalFetch = globalThis.fetch;
let upstreamCalls = 0;

function installFetch(): void {
  upstreamCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("openrouter.ai")) {
      upstreamCalls += 1;
      return new Response("{}", { status: 500 });
    }
    return originalFetch(input, init);
  };
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const SECRET = "0123456789abcdef0123456789abcdef";

function allowAll() {
  return { limit: async () => ({ success: true }) };
}

function env(apiKey: string, limits?: { login?: { limit: () => Promise<{ success: boolean }> }; ai?: { limit: () => Promise<{ success: boolean }> } }): Env {
  return {
    BREJN_PASSWORD: "test-passord-brejn",
    OPENROUTER_API_KEY: apiKey,
    SESSION_SECRET: SECRET,
    TTS_PROVIDER: "gemini-flash",
    BREJN_FORCE_MOCK: "false",
    LOGIN_RATE_LIMIT: limits?.login ?? allowAll(),
    AI_RATE_LIMIT: limits?.ai ?? allowAll(),
    ASSETS: { fetch: async () => new Response("asset") },
  } as unknown as Env;
}

function post(path: string, body: unknown, cookie = "", ip = "203.0.113.9"): Request {
  const headers = new Headers({
    "content-type": "application/json",
    origin: "http://127.0.0.1:8787",
    "x-brejn": "1",
    "CF-Connecting-IP": ip,
  });
  if (cookie) headers.set("cookie", cookie);
  return new Request(`http://127.0.0.1:8787${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function login(apiKey: string): Promise<string> {
  const response = await handleRequest(post("/api/login", { password: "test-passord-brejn" }), env(apiKey));
  assert.equal(response.status, 200);
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /Secure/);
  assert.doesNotMatch(setCookie, /Domain=/);
  const token = /__Host-brejn_session=([^;]+)/.exec(setCookie)?.[1];
  assert.ok(token);
  return `__Host-brejn_session=${token}`;
}

describe("porten", () => {
  it("avviser feil passord og kaller ikke modellen", async () => {
    installFetch();
    const response = await handleRequest(post("/api/login", { password: "nei" }), env("sk-live"));
    assert.equal(response.status, 401);
    assert.equal(upstreamCalls, 0);
  });

  it("nekter tavle, quiz og stemme uten økt", async () => {
    installFetch();
    for (const [path, body] of [
      ["/api/lesson", { topic: "fotballøkter" }],
      ["/api/quiz", { topic: "fotballøkter", seen: [] }],
      ["/api/speak", { text: "Hei." }],
    ] as const) {
      const response = await handleRequest(post(path, body), env("sk-live"));
      assert.equal(response.status, 401, path);
    }
    assert.equal(upstreamCalls, 0);
  });

  it("svarer med gullsettet i øvingsmodus uten å kalle OpenRouter", async () => {
    installFetch();
    const cookie = await login("");
    const response = await handleRequest(
      post("/api/lesson", { topic: "Fotballøkter for 7-åringer fra NFF" }, cookie),
      env(""),
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { mode: string; scene: { title: string; sources: { url: string }[] } };
    assert.equal(body.mode, "mock");
    assert.equal(body.scene.title, "Økt for sjuåringer");
    assert.ok(body.scene.sources[0]?.url.includes("fotball.no"));
    const speech = await handleRequest(post("/api/speak", { text: "Start med lek." }, cookie), env(""));
    const voice = (await speech.json()) as { engine: string };
    assert.equal(voice.engine, "browser");
    assert.equal(upstreamCalls, 0);
  });

  it("gir 429 etter fem innlogginger fra samme IP", async () => {
    installFetch();
    let n = 0;
    const limited = env("sk-live", { login: { limit: async () => ({ success: ++n <= 5 }) } });
    for (let i = 0; i < 5; i++) {
      const response = await handleRequest(post("/api/login", { password: "nei" }, "", "203.0.113.8"), limited);
      assert.equal(response.status, 401);
    }
    const blocked = await handleRequest(post("/api/login", { password: "test-passord-brejn" }, "", "203.0.113.8"), limited);
    assert.equal(blocked.status, 429);
    assert.equal(upstreamCalls, 0);
  });

  it("gir 429 på tavlen etter 20 kall og kaller ikke modellen", async () => {
    installFetch();
    const cookie = await login("sk-live");
    let n = 0;
    const limited = env("sk-live", { ai: { limit: async () => ({ success: ++n <= 20 }) } });
    const ok = await handleRequest(post("/api/lesson", { topic: "fotosyntese i bladet" }, cookie), limited);
    assert.equal(ok.status, 502);
    n = 20;
    const blocked = await handleRequest(post("/api/lesson", { topic: "fotosyntese i bladet" }, cookie), limited);
    assert.equal(blocked.status, 429);
    assert.equal(upstreamCalls, 1);
  });

  it("prøver modellen bare når økten er gyldig og nøkkelen finnes", async () => {
    installFetch();
    const cookie = await login("sk-live");
    const response = await handleRequest(post("/api/lesson", { topic: "fotosyntese i bladet" }, cookie), env("sk-live"));
    assert.equal(response.status, 502);
    assert.equal(upstreamCalls, 1);
  });
});
