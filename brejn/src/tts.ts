import { hasSecret, ttsProvider } from "./config.ts";

export type Speech =
  | { kind: "audio"; bytes: ArrayBuffer; contentType: string }
  | { kind: "browser"; fallback: boolean };

function clean(text: string): string {
  return text.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
}

export async function synthesize(options: {
  text: string;
  providerId: string | undefined;
  apiKey: string | undefined;
  forceMock: boolean;
  referer: string;
}): Promise<Speech> {
  const text = clean(options.text);
  if (!text) return { kind: "browser", fallback: true };
  if (!hasSecret(options.apiKey) || options.forceMock) return { kind: "browser", fallback: false };

  const provider = ttsProvider(options.providerId);
  const body: Record<string, unknown> = {
    model: provider.model,
    input: text,
    voice: provider.voice,
    response_format: provider.responseFormat,
  };
  if (provider.instructions) body.instructions = provider.instructions;
  if (provider.languageCode) {
    body.provider = { options: { elevenlabs: { language_code: provider.languageCode } } };
  }

  const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: {
      authorization: `Bearer ${options.apiKey!.trim()}`,
      "content-type": "application/json",
      "http-referer": options.referer,
      "x-title": "Brejn",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    console.error(JSON.stringify({ message: "tts failed", status: response.status, provider: provider.id }));
    return { kind: "browser", fallback: true };
  }

  const type = response.headers.get("content-type") || "";
  if (type.includes("json") || type.includes("text")) {
    console.error(JSON.stringify({ message: "tts returned text", provider: provider.id }));
    return { kind: "browser", fallback: true };
  }

  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 64 || bytes.byteLength > 2_000_000) {
    return { kind: "browser", fallback: true };
  }
  const contentType = provider.responseFormat === "wav" ? "audio/wav" : "audio/mpeg";
  return { kind: "audio", bytes, contentType };
}
