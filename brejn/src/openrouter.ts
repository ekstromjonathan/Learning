const OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";

export type ChatMessage = { role: "system" | "user"; content: string };

export class UpstreamError extends Error {
  status: number;
  constructor(status: number) {
    super("upstream");
    this.status = status;
  }
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("");
}

function parseJson(content: string): unknown {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

export async function chatJson(options: {
  apiKey: string;
  model: string;
  models: string[];
  messages: ChatMessage[];
  schemaName: string;
  schema: object;
  tools?: unknown[];
  referer: string;
  signal: AbortSignal;
}): Promise<{ json: unknown; model: string }> {
  const body: Record<string, unknown> = {
    model: options.model,
    models: options.models,
    messages: options.messages,
    temperature: 0.3,
    max_tokens: 2200,
    reasoning_effort: "low",
    response_format: {
      type: "json_schema",
      json_schema: {
        name: options.schemaName,
        strict: true,
        schema: options.schema,
      },
    },
    provider: {
      require_parameters: true,
      allow_fallbacks: true,
    },
  };
  if (options.tools) body.tools = options.tools;

  const response = await fetch(OPENROUTER, {
    method: "POST",
    headers: {
      authorization: `Bearer ${options.apiKey}`,
      "content-type": "application/json",
      "http-referer": options.referer,
      "x-title": "Brejn",
    },
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!response.ok) {
    throw new UpstreamError(response.status);
  }

  const payload = (await response.json()) as {
    model?: string;
    choices?: { message?: { content?: unknown } }[];
  };
  const content = textOf(payload.choices?.[0]?.message?.content);
  if (!content.trim()) throw new UpstreamError(502);
  try {
    return { json: parseJson(content), model: payload.model || options.model };
  } catch {
    throw new UpstreamError(502);
  }
}
