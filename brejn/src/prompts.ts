import { SOURCE_DOMAINS } from "./config.ts";

export const SCENE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "layout", "spoken", "elements", "relations", "steps", "sources"],
  properties: {
    title: { type: "string" },
    layout: { type: "string", enum: ["flow", "tree", "compare", "cycle", "stack"] },
    spoken: { type: "array", items: { type: "string" } },
    elements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "kind", "meaning", "group"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          kind: { type: "string", enum: ["idea", "step", "example", "warning", "person", "rule"] },
          meaning: { type: "string" },
          group: { type: "string" },
        },
      },
    },
    relations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["from", "to", "label"],
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          label: { type: "string" },
        },
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["sentence", "reveal"],
        properties: {
          sentence: { type: "integer" },
          reveal: { type: "array", items: { type: "string" } },
        },
      },
    },
    sources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "url"],
        properties: {
          title: { type: "string" },
          url: { type: "string" },
        },
      },
    },
  },
} as const;

export const QUIZ_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "questions"],
  properties: {
    title: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["prompt", "choices", "answer", "why"],
        properties: {
          prompt: { type: "string" },
          choices: { type: "array", items: { type: "string" } },
          answer: { type: "integer" },
          why: { type: "string" },
        },
      },
    },
  },
} as const;

export function sceneSystem(): string {
  const domains = SOURCE_DOMAINS.join(", ");
  return [
    "Du er læreren i Brejn. Du forklarer ved å tegne en tavle, ikke ved å skrive et avsnitt.",
    "Svar bare med JSON som følger skjemaet. Norsk bokmål.",
    "spoken: 3 eller 4 korte setninger. Hver setning er det som sies høyt. Maks 140 tegn.",
    "elements: 3 til 5 deler. id er en kort slug. label er maks fire ord og maks 22 tegn. meaning er én setning.",
    "Aldri koordinater, piksler eller posisjoner. layout er flow, tree, compare, cycle eller stack.",
    "compare brukes når to sider skal stå mot hverandre. Da har elementene group med nøyaktig to ulike gruppenavn.",
    "Nøyaktig ett element har kind idea. Det er poenget.",
    "steps: sentence er indeksen i spoken. reveal er id-ene som tegnes mens setningen sies. Hvert element avsløres minst én gang.",
    "relations kobler id-er. label kan være tom.",
    `sources: bare https-lenker på disse domenene: ${domains}. Hvis du ikke har en ekte lenke der, la sources være tom. Ikke finn på lenker.`,
    "Ikke gi juridisk råd. Ikke skriv en tekstvegg.",
  ].join("\n");
}

export function quizSystem(): string {
  return [
    "Du lager en kort quiz på norsk bokmål ut fra tavlen eleven nettopp så.",
    "4 spørsmål, 3 svaralternativer, nøyaktig ett riktig. answer er indeksen 0, 1 eller 2.",
    "why er én kort setning. Spørsmålene må kunne svares ut fra sammendraget du får.",
    "Ikke skriv avsnitt. Ikke gi juridisk råd.",
  ].join("\n");
}

export function webSearchTool(): unknown[] {
  return [
    {
      type: "openrouter:web_search",
      parameters: {
        engine: "exa",
        max_results: 3,
        allowed_domains: [...SOURCE_DOMAINS],
      },
    },
  ];
}
