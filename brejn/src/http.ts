export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  const out = new Headers(headers);
  out.set("content-type", "application/json; charset=utf-8");
  out.set("cache-control", "no-store");
  out.set("x-content-type-options", "nosniff");
  out.set("referrer-policy", "no-referrer");
  return new Response(JSON.stringify(data), { status, headers: out });
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  return origin === new URL(request.url).origin;
}

export async function readJson(request: Request, max = 8_000): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > max) throw new HttpError(413, "For langt.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Ugyldig forespørsel.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new HttpError(413, "For langt.");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(body);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Ugyldig forespørsel.");
  }
}

export function clientError(error: unknown): Response | null {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  return null;
}

export function upstreamMessage(status: number): string {
  if (status === 401 || status === 403) return "OpenRouter avviste nøkkelen.";
  if (status === 402) return "OpenRouter-kontoen har ikke dekning.";
  return "Læreren fikk ikke tegnet tavla. Prøv igjen.";
}
