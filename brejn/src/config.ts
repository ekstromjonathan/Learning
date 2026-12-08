/**
 * Én konfig for hjerne, stemme og godkjente kilder.
 * Slugs er sjekket mot OpenRouter 8. desember 2026:
 * - google/gemini-4-hydrogen
 * - google/gemini-4-neon
 * - openai/gpt-6.2-sol
 * - google/gemini-3.8-flash-tts (wav, stemme Kore)
 * - google/gemini-3.8-flash-lite-tts
 * - elevenlabs/eleven-v4-turbo (mp3)
 *
 * Fallback er OpenRouters `models`-liste: første modell som feiler
 * (nede, kvote, moderering) byttes automatisk. `route: "fallback"` er utdatert.
 */

export const MODELS = {
  hydrogen: "google/gemini-4-hydrogen",
  neon: "google/gemini-4-neon",
  sol: "openai/gpt-6.2-sol",
} as const;

export type TtsProviderId = "gemini-flash" | "gemini-flash-lite" | "elevenlabs";

export type TtsProvider = {
  id: TtsProviderId;
  model: string;
  voice: string;
  /** Gemini TTS avviser mp3. ElevenLabs avviser wav. */
  responseFormat: "wav" | "mp3";
  instructions?: string;
  languageCode?: string;
};

const TEACHER =
  "Snakk norsk bokmål, rolig og varmt, som en lærer ved en tavle. Ikke legg til ord.";

export const TTS_PROVIDERS: Record<TtsProviderId, TtsProvider> = {
  "gemini-flash": {
    id: "gemini-flash",
    model: "google/gemini-3.8-flash-tts",
    voice: "Kore",
    responseFormat: "wav",
    instructions: TEACHER,
  },
  "gemini-flash-lite": {
    id: "gemini-flash-lite",
    model: "google/gemini-3.8-flash-lite-tts",
    voice: "Kore",
    responseFormat: "wav",
    instructions: TEACHER,
  },
  elevenlabs: {
    id: "elevenlabs",
    model: "elevenlabs/eleven-v4-turbo",
    voice: "george",
    responseFormat: "mp3",
    languageCode: "nb",
  },
};

/**
 * Domener læreren får sitere. Underdomener telles med.
 * docs.anthropic.com peker videre til platform.claude.com (desember 2026),
 * så begge står her. Endre listen ett sted.
 */
export const SOURCE_DOMAINS = [
  "eur-lex.europa.eu",
  "nff.no",
  "fotball.no",
  "docs.anthropic.com",
  "platform.claude.com",
  "modelcontextprotocol.io",
] as const;

export const SESSION_MS = 8 * 60 * 60 * 1000;

export function isLegalTopic(topic: string): boolean {
  return /direktiv|forordning|\beu\b|eøs|gdpr|personvern|ai[\s-]*act|lønn|lonn|transparen|regulering|jus\b|ki-forordning/i.test(
    topic,
  );
}

export function modelRoute(topic: string): { model: string; models: string[] } {
  if (isLegalTopic(topic)) {
    return { model: MODELS.neon, models: [MODELS.sol] };
  }
  return { model: MODELS.hydrogen, models: [MODELS.sol] };
}

export function ttsProvider(id: string | undefined): TtsProvider {
  if (id && id in TTS_PROVIDERS) return TTS_PROVIDERS[id as TtsProviderId];
  return TTS_PROVIDERS["gemini-flash"];
}

export function hasSecret(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}
