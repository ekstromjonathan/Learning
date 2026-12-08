import { filterSources, type Source } from "./sources.ts";

export type Layout = "flow" | "tree" | "compare" | "cycle" | "stack";
export type Kind = "idea" | "step" | "example" | "warning" | "person" | "rule";

export type BoardElement = {
  id: string;
  label: string;
  kind: Kind;
  meaning: string;
  group: string;
};

export type Relation = { from: string; to: string; label: string };

export type Step = { sentence: number; reveal: string[] };

export type Scene = {
  title: string;
  layout: Layout;
  spoken: string[];
  elements: BoardElement[];
  relations: Relation[];
  steps: Step[];
  sources: Source[];
};

const LAYOUTS = new Set<Layout>(["flow", "tree", "compare", "cycle", "stack"]);
const KINDS = new Set<Kind>(["idea", "step", "example", "warning", "person", "rule"]);

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .replaceAll("å", "a")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** Gjør modelloutput om til en scene vi kan tegne. null hvis det ikke er noe å redde. */
export function coerceScene(input: unknown): Scene | null {
  const raw = asRecord(input);
  if (!raw) return null;
  const title = clean(raw.title, 80);
  const layout = LAYOUTS.has(raw.layout as Layout) ? (raw.layout as Layout) : "flow";
  const spoken = (Array.isArray(raw.spoken) ? raw.spoken : [])
    .map((line) => clean(line, 220))
    .filter(Boolean)
    .slice(0, 5);
  if (!title || spoken.length < 2) return null;

  const used = new Set<string>();
  const elements: BoardElement[] = [];
  for (const item of Array.isArray(raw.elements) ? raw.elements : []) {
    const rec = asRecord(item);
    if (!rec) continue;
    const label = clean(rec.label, 48);
    const meaning = clean(rec.meaning, 180);
    if (!label || !meaning) continue;
    let id = slugify(clean(rec.id, 40) || label);
    if (!id) id = `del-${elements.length + 1}`;
    while (used.has(id)) id = `${id.slice(0, 20)}-${elements.length + 1}`;
    used.add(id);
    elements.push({
      id,
      label,
      kind: KINDS.has(rec.kind as Kind) ? (rec.kind as Kind) : "step",
      meaning,
      group: clean(rec.group, 32),
    });
    if (elements.length >= 6) break;
  }
  if (elements.length < 2) return null;

  const ids = new Set(elements.map((el) => el.id));
  const relations: Relation[] = [];
  for (const item of Array.isArray(raw.relations) ? raw.relations : []) {
    const rec = asRecord(item);
    if (!rec) continue;
    const from = slugify(clean(rec.from, 40));
    const to = slugify(clean(rec.to, 40));
    if (!ids.has(from) || !ids.has(to) || from === to) continue;
    relations.push({ from, to, label: clean(rec.label, 32) });
    if (relations.length >= 8) break;
  }

  const steps: Step[] = [];
  for (const item of Array.isArray(raw.steps) ? raw.steps : []) {
    const rec = asRecord(item);
    if (!rec) continue;
    const sentence = Number(rec.sentence);
    const reveal = (Array.isArray(rec.reveal) ? rec.reveal : [])
      .map((id) => slugify(clean(id, 40)))
      .filter((id) => ids.has(id));
    if (!Number.isInteger(sentence) || sentence < 0 || sentence >= spoken.length) continue;
    if (reveal.length === 0) continue;
    steps.push({ sentence, reveal: reveal.slice(0, 3) });
  }

  const seen = new Set(steps.flatMap((step) => step.reveal));
  const missing = elements.filter((el) => !seen.has(el.id)).map((el) => el.id);
  if (missing.length) {
    const last = spoken.length - 1;
    const tail = steps.find((step) => step.sentence === last);
    if (tail) tail.reveal.push(...missing);
    else steps.push({ sentence: last, reveal: missing });
  }
  if (steps.length === 0) {
    elements.forEach((el, index) => {
      steps.push({ sentence: Math.min(index, spoken.length - 1), reveal: [el.id] });
    });
  }

  let ideaSeen = false;
  for (const el of elements) {
    if (el.kind !== "idea") continue;
    if (ideaSeen) el.kind = "step";
    ideaSeen = true;
  }

  return {
    title,
    layout,
    spoken,
    elements,
    relations,
    steps,
    sources: filterSources(raw.sources),
  };
}

export function diagramOk(scene: Scene): boolean {
  if (scene.elements.length > 6 || scene.elements.length < 2) return false;
  if (scene.spoken.length < 2 || scene.spoken.length > 5) return false;
  if (scene.elements.some((el) => el.label.length > 24 || el.label.length < 1)) return false;
  if (scene.layout === "compare") {
    const groups = new Set(scene.elements.map((el) => el.group).filter(Boolean));
    if (groups.size !== 2) return false;
  }
  return true;
}

export function prepareScene(input: unknown): { presentation: "diagram" | "cards"; scene: Scene } | null {
  const scene = coerceScene(input);
  if (!scene) return null;
  if (!diagramOk(scene)) {
    return { presentation: "cards", scene: { ...scene, layout: "stack", relations: [] } };
  }
  return { presentation: "diagram", scene };
}
