import { isLegalTopic } from "./config.ts";
import { GENERIC_QUIZ, GOLD, matchTopic, type GoldPack, type GoldQuiz } from "./gold.ts";
import { prepareScene, slugify, type Scene } from "./scene.ts";

export type Focus = { id: string; label: string; meaning: string };

export type LessonPayload = {
  presentation: "diagram" | "cards";
  scene: Scene;
  note: string | null;
  quizKey?: GoldPack["id"] | "generic";
};

function miniDive(focus: Focus): Scene {
  const id = slugify(focus.id || focus.label) || "kjerne";
  return {
    title: focus.label.slice(0, 80) || "Dypere",
    layout: "stack",
    spoken: [focus.meaning.slice(0, 220), "Dette er den korte versjonen. Quizzen tar det viktigste."],
    elements: [
      {
        id,
        label: focus.label.slice(0, 24) || "Kjernen",
        kind: "idea",
        meaning: focus.meaning.slice(0, 180),
        group: "",
      },
      {
        id: "husk",
        label: "Husk dette",
        kind: "step",
        meaning: focus.meaning.slice(0, 180),
        group: "",
      },
    ],
    relations: [],
    steps: [
      { sentence: 0, reveal: [id] },
      { sentence: 1, reveal: ["husk"] },
    ],
    sources: [],
  };
}

function genericLesson(topic: string): LessonPayload {
  const words = topic.split(/\s+/).filter((word) => word.length > 1).slice(0, 3);
  const bits = words.length ? words : [topic.slice(0, 24)];
  const elements = bits.map((word, index) => ({
    id: slugify(word) || `del-${index + 1}`,
    label: word.slice(0, 24),
    kind: index === 0 ? ("idea" as const) : ("step" as const),
    meaning: "Øvingsmodus har ikke en ferdig tavle for dette temaet.",
    group: "",
  }));
  if (elements.length < 2) {
    elements.push({
      id: "ovelse",
      label: "Øvingsmodus",
      kind: "step",
      meaning: "Uten nøkkel brukes ferdige tavler.",
      group: "",
    });
  }
  const prepared = prepareScene({
    title: topic.slice(0, 80),
    layout: "stack",
    spoken: [
      "I øvingsmodus har jeg tre ferdige tavler.",
      "Prøv en Claude-connector, fotballøkter for sjuåringer, eller EU-reglene.",
    ],
    elements,
    relations: [],
    steps: elements.map((el, index) => ({ sentence: Math.min(index, 1), reveal: [el.id] })),
    sources: [],
  });
  return {
    presentation: "cards",
    scene: prepared?.scene ?? elementsFallback(topic),
    note: "Øvingsmodus kaller ingen modell. Prøv ett av de tre temaene for en hel tavle.",
    quizKey: "generic",
  };
}

function elementsFallback(topic: string): Scene {
  return {
    title: topic.slice(0, 80) || "Tema",
    layout: "stack",
    spoken: ["Her er en enkel skisse.", "Quizzen kommer etterpå."],
    elements: [
      { id: "tema", label: "Tema", kind: "idea", meaning: topic.slice(0, 180), group: "" },
      { id: "neste", label: "Neste", kind: "step", meaning: "Gå videre til quizen.", group: "" },
    ],
    relations: [],
    steps: [
      { sentence: 0, reveal: ["tema"] },
      { sentence: 1, reveal: ["neste"] },
    ],
    sources: [],
  };
}

export function mockLesson(topic: string, focus?: Focus | null): LessonPayload {
  const key = matchTopic(topic);
  if (!key) return genericLesson(topic);
  const pack = GOLD[key];
  if (focus?.id && pack.dives[focus.id]) {
    const prepared = prepareScene(pack.dives[focus.id]);
    if (prepared) {
      return { ...prepared, note: pack.note, quizKey: key };
    }
  }
  if (focus?.label) {
    const prepared = prepareScene(miniDive(focus));
    if (prepared) return { ...prepared, note: pack.note ?? (isLegalTopic(topic) ? "Dette er en forklaring, ikke juridisk råd." : null), quizKey: key };
  }
  const prepared = prepareScene(pack.scene);
  if (!prepared) return genericLesson(topic);
  return { ...prepared, note: pack.note, quizKey: key };
}

export function mockQuiz(topic: string): GoldQuiz {
  const key = matchTopic(topic);
  if (!key) return GENERIC_QUIZ;
  return GOLD[key].quiz;
}
