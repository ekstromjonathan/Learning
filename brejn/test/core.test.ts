import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { createSession, openJson, passwordsMatch, readSession, sealJson } from "../src/auth.ts";
import { readJson } from "../src/http.ts";
import { isLegalTopic, modelRoute, MODELS } from "../src/config.ts";
import { GOLD } from "../src/gold.ts";
import { mockLesson } from "../src/mock.ts";
import { diagramOk, prepareScene } from "../src/scene.ts";
import { filterSources, hostAllowed } from "../src/sources.ts";

describe("modeller", () => {
  it("bruker Hydrogen som standard og Sol som fallback", () => {
    assert.deepEqual(modelRoute("fotballøkter for sjuåringer"), {
      model: MODELS.hydrogen,
      models: [MODELS.sol],
    });
  });

  it("bruker Neon på jus-tunge temaer", () => {
    assert.equal(isLegalTopic("EUs lønnstransparensdirektiv og EU AI Act"), true);
    assert.equal(modelRoute("EU AI Act").model, MODELS.neon);
    assert.deepEqual(modelRoute("direktiv om lønn").models, [MODELS.sol]);
    assert.equal(isLegalTopic("lage en Claude-plugin"), false);
  });
});

describe("kilder", () => {
  it("godtar bare https på den godkjente listen", () => {
    assert.equal(hostAllowed("eur-lex.europa.eu"), true);
    assert.equal(hostAllowed("www.fotball.no"), true);
    assert.equal(hostAllowed("docs.modelcontextprotocol.io"), true);
    assert.equal(hostAllowed("evil.com"), false);
    assert.equal(hostAllowed("fotball.no.evil.com"), false);
    const kept = filterSources([
      { title: "AI Act", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689" },
      { title: "Kapret", url: "https://evil.com/eur-lex.europa.eu" },
      { title: "Uten tls", url: "http://eur-lex.europa.eu/x" },
      { title: "Innlogging", url: "https://user:pw@docs.anthropic.com/a" },
    ]);
    assert.equal(kept.length, 1);
    assert.equal(kept[0]?.title, "AI Act");
  });
});

describe("tavle", () => {
  it("tegner gullsettet som diagram", () => {
    for (const pack of Object.values(GOLD)) {
      const prepared = prepareScene(pack.scene);
      assert.equal(prepared?.presentation, "diagram", pack.id);
      assert.equal(diagramOk(prepared!.scene), true);
      assert.ok(prepared!.scene.sources.length > 0, pack.id);
      for (const dive of Object.values(pack.dives)) {
        const deeper = prepareScene(dive);
        assert.equal(deeper?.presentation, "diagram");
      }
    }
  });

  it("faller tilbake til kort når etikettene er for lange", () => {
    const prepared = prepareScene({
      title: "Rot",
      layout: "flow",
      spoken: ["Første setning her.", "Andre setning her."],
      elements: [
        { id: "a", label: "Dette er en altfor lang etikett", kind: "idea", meaning: "En mening.", group: "" },
        { id: "b", label: "Kort", kind: "step", meaning: "En annen mening.", group: "" },
      ],
      relations: [],
      steps: [
        { sentence: 0, reveal: ["a"] },
        { sentence: 1, reveal: ["b"] },
      ],
      sources: [],
    });
    assert.equal(prepared?.presentation, "cards");
  });

  it("treffer de tre testtemaene i øvingsmodus", () => {
    assert.equal(mockLesson("lage en Claude-plugin fra et produkt").presentation, "diagram");
    assert.equal(mockLesson("Fotballøkter for 7-åringer fra NFF").quizKey, "fotball");
    assert.equal(mockLesson("EUs lønnstransparensdirektiv og EU AI Act").note?.includes("juridisk"), true);
    const dive = mockLesson("fotball", { id: "lek", label: "Lek", meaning: "Lek først." });
    assert.equal(dive.scene.title, "Lek først");
    const unknown = mockLesson("fletting av kurver");
    assert.equal(unknown.presentation, "cards");
    assert.equal(unknown.quizKey, "generic");
  });
});

const SECRET = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";

describe("økt", () => {
  it("sammenligner passord uten å lekke lengde i svaret", async () => {
    assert.equal(await passwordsMatch("riktig-passord", "riktig-passord"), true);
    assert.equal(await passwordsMatch("feil", "riktig-passord"), false);
    assert.equal(await passwordsMatch("riktig-passord-ekstra", "riktig-passord"), false);
  });

  it("signerer med sesjonsnøkkelen, ikke med et kort passord", async () => {
    const token = await createSession(SECRET, 1_000);
    assert.equal(await readSession(token, SECRET, 1_000 + 1000), true);
    assert.equal(await readSession(token, OTHER, 1_000 + 1000), false);
    assert.equal(await readSession(`${token}x`, SECRET, 1_000), false);
    assert.equal(await readSession(token, SECRET, 1_000 + 9 * 60 * 60 * 1000), false);
    await assert.rejects(() => createSession("kort"));
  });

  it("legger fasiten i en blob klienten ikke kan lese", async () => {
    const sealed = await sealJson(SECRET, { answer: 1, why: "Fordi." });
    assert.equal(sealed.includes("Fordi"), false);
    const opened = await openJson<{ answer: number; why: string }>(SECRET, sealed);
    assert.deepEqual(opened, { answer: 1, why: "Fordi." });
    assert.equal(await openJson(OTHER, sealed), null);
  });

  it("stopper en for lang body mens den leses", async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`{"password":"${"x".repeat(5000)}"}`));
        controller.close();
      },
    });
    const request = new Request("http://127.0.0.1/api/login", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit);
    await assert.rejects(() => readJson(request, 100), (error: { status?: number }) => error.status === 413);
  });
});

describe("palett", () => {
  it("bruker ikke Marker som tekstfarge", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.css"), "utf8");
    assert.equal(/(^|[^-])color:\s*(var\(--marker\)|#f5c443)/i.test(css), false);
  });

  it("holder tekstkontrast på AA", () => {
    const pairs: [string, string, number][] = [
      ["#12231f", "#f4f7f5", 4.5],
      ["#3d534c", "#f4f7f5", 4.5],
      ["#1f7a50", "#f4f7f5", 4.5],
      ["#b8392b", "#f4f7f5", 4.5],
      ["#12231f", "#f5c443", 4.5],
      ["#f4f7f5", "#173a33", 4.5],
      ["#8fd0f0", "#173a33", 4.5],
      ["#e8f4ee", "#0c1613", 4.5],
      ["#c5d9d0", "#0c1613", 4.5],
      ["#8ed9b0", "#0c1613", 4.5],
      ["#f0b2aa", "#0c1613", 4.5],
      ["#f4f7f5", "#1f7a50", 4.5],
      ["#fff7f5", "#b8392b", 4.5],
      ["#0e5c86", "#f4f7f5", 4.5],
      ["#9ed8f5", "#0c1613", 4.5],
    ];
    for (const [a, b, min] of pairs) {
      assert.ok(contrast(a, b) >= min, `${a} på ${b} er ${contrast(a, b).toFixed(2)}`);
    }
  });
});

function contrast(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const n = hex.replace("#", "");
    const channels = [0, 2, 4].map((index) => {
      const value = parseInt(n.slice(index, index + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (hi! + 0.05) / (lo! + 0.05);
}
