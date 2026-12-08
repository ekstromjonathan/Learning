import { hasSecret, isLegalTopic, modelRoute } from "./config.ts";
import { mockLesson, type Focus, type LessonPayload } from "./mock.ts";
import { chatJson, UpstreamError } from "./openrouter.ts";
import { sceneSystem, SCENE_SCHEMA, webSearchTool } from "./prompts.ts";
import { prepareScene } from "./scene.ts";

export type LessonResult = LessonPayload & { mode: "mock" | "live"; model: string | null };

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function readFocus(value: unknown): Focus | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as { id?: unknown; label?: unknown; meaning?: unknown };
  const label = clean(rec.label, 80);
  const meaning = clean(rec.meaning, 180);
  const id = clean(rec.id, 40);
  if (!label || !meaning) return null;
  return { id, label, meaning };
}

export async function buildLesson(options: {
  topic: string;
  focus: Focus | null;
  apiKey: string | undefined;
  forceMock: boolean;
  referer: string;
}): Promise<LessonResult> {
  const topic = clean(options.topic, 200);
  const mock = !hasSecret(options.apiKey) || options.forceMock;
  if (mock) {
    return { ...mockLesson(topic, options.focus), mode: "mock", model: null };
  }

  const route = modelRoute(topic);
  const user = options.focus
    ? `Tema: ${topic}\nGå dypere bare i dette elementet: ${options.focus.label}. ${options.focus.meaning}\nIkke gjenta hele temaet.`
    : `Tema: ${topic}`;

  const call = (tools?: unknown[]) =>
    chatJson({
      apiKey: options.apiKey!.trim(),
      model: route.model,
      models: route.models,
      messages: [
        { role: "system", content: sceneSystem() },
        { role: "user", content: user },
      ],
      schemaName: "brejn_scene",
      schema: SCENE_SCHEMA,
      tools,
      referer: options.referer,
      signal: AbortSignal.timeout(25_000),
    });

  let result: { json: unknown; model: string };
  try {
    result = await call(webSearchTool());
  } catch (error) {
    if (error instanceof UpstreamError && (error.status === 400 || error.status === 502)) {
      result = await call();
    } else {
      throw error;
    }
  }

  const prepared = prepareScene(result.json);
  if (!prepared) {
    const fallback = mockLesson(topic, options.focus);
    return {
      ...fallback,
      presentation: "cards",
      note: "Tavla ble for rotete, så her er kortene.",
      mode: "live",
      model: result.model,
    };
  }
  const note = isLegalTopic(topic) ? "Dette er en forklaring, ikke juridisk råd." : null;
  return { ...prepared, note, mode: "live", model: result.model };
}
