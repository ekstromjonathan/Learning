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

function env(apiKey: string): Env {
  return {
    BREJN_PASSWORD: "test-passord-brejn",
    OPENROUTER_API_KEY: apiKey,
    TTS_PROVIDER: "gemini-flash",
    BREJN_FORCE_MOCK: "false",
    ASSETS: { fetch: async () => new Response("asset") },
  } as unknown as Env;
}

function post(path: string, body: unknown, cookie = ""): Request {
  const headers = new Headers({
    "content-type": "application/json",
    origin: "http://127.0.0.1:8787",
    "x-brejn": "1",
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
  const token = /brejn_session=([^;]+)/.exec(setCookie)?.[1];
  assert.ok(token);
  return `brejn_session=${token}`;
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

  it("prøver modellen bare når økten er gyldig og nøkkelen finnes", async () => {
    installFetch();
    const cookie = await login("sk-live");
    const response = await handleRequest(post("/api/lesson", { topic: "fotosyntese i bladet" }, cookie), env("sk-live"));
    assert.equal(response.status, 502);
    assert.equal(upstreamCalls, 1);
  });
});
