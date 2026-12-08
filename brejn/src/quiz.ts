import { hasSecret, MODELS } from "./config.ts";
import { mockQuiz } from "./mock.ts";
import { chatJson } from "./openrouter.ts";
import { QUIZ_SCHEMA, quizSystem } from "./prompts.ts";
import { sealJson } from "./auth.ts";

export type PublicQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  seal: string;
};

export type QuizResult = {
  quizId: string;
  title: string;
  questions: PublicQuestion[];
  mode: "mock" | "live";
  model: string | null;
};

type Sealed = { answer: number; why: string };

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

type RawQuiz = {
  title: string;
  questions: { prompt: string; choices: string[]; answer: number; why: string }[];
};

function coerceQuiz(input: unknown): RawQuiz | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as { title?: unknown; questions?: unknown };
  const title = clean(raw.title, 80) || "Quiz";
  if (!Array.isArray(raw.questions)) return null;
  const questions = [];
  for (const item of raw.questions) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { prompt?: unknown; choices?: unknown; answer?: unknown; why?: unknown };
    const prompt = clean(rec.prompt, 160);
    const why = clean(rec.why, 180);
    const choices = (Array.isArray(rec.choices) ? rec.choices : [])
      .map((choice) => clean(choice, 80))
      .filter(Boolean)
      .slice(0, 3);
    const answer = Number(rec.answer);
    if (!prompt || !why || choices.length !== 3) continue;
    if (!Number.isInteger(answer) || answer < 0 || answer > 2) continue;
    questions.push({ prompt, choices, answer, why });
    if (questions.length >= 5) break;
  }
  if (questions.length < 3) return null;
  return { title, questions };
}

async function publish(secret: string, quiz: RawQuiz, mode: "mock" | "live", model: string | null): Promise<QuizResult> {
  const quizId = crypto.randomUUID();
  const questions: PublicQuestion[] = [];
  for (const question of quiz.questions) {
    const sealed: Sealed = { answer: question.answer, why: question.why };
    questions.push({
      id: crypto.randomUUID(),
      prompt: question.prompt,
      choices: question.choices,
      seal: await sealJson(secret, sealed),
    });
  }
  return { quizId, title: quiz.title, questions, mode, model };
}

export async function buildQuiz(options: {
  topic: string;
  seen: string[];
  apiKey: string | undefined;
  forceMock: boolean;
  sessionSecret: string;
  spoken: string[];
  referer: string;
}): Promise<QuizResult> {
  const topic = clean(options.topic, 200);
  const mock = !hasSecret(options.apiKey) || options.forceMock;
  if (mock) {
    return publish(options.sessionSecret, mockQuiz(topic), "mock", null);
  }

  const seen = options.seen.map((item) => clean(item, 80)).filter(Boolean).slice(0, 20);
  const spoken = options.spoken.map((line) => clean(line, 220)).filter(Boolean).slice(0, 12);
  const user = [
    `Tema: ${topic}`,
    `Det som ble sagt: ${spoken.join(" ") || topic}`,
    `Det eleven har sett: ${seen.join(", ") || topic}`,
  ].join("\n");
  const result = await chatJson({
    apiKey: options.apiKey!.trim(),
    model: MODELS.hydrogen,
    models: [MODELS.sol],
    messages: [
      { role: "system", content: quizSystem() },
      { role: "user", content: user },
    ],
    schemaName: "brejn_quiz",
    schema: QUIZ_SCHEMA,
    referer: options.referer,
    signal: AbortSignal.timeout(25_000),
  });

  const quiz = coerceQuiz(result.json);
  if (!quiz) return publish(options.sessionSecret, mockQuiz(topic), "live", result.model);
  return publish(options.sessionSecret, quiz, "live", result.model);
}
