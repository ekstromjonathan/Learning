import type { Scene } from "./scene.ts";

export type GoldPack = {
  id: "connector" | "fotball" | "eu";
  note: string | null;
  scene: Scene;
  dives: Record<string, Scene>;
  quiz: GoldQuiz;
};

export type GoldQuiz = {
  title: string;
  questions: { prompt: string; choices: [string, string, string]; answer: number; why: string }[];
};

const connector: GoldPack = {
  id: "connector",
  note: null,
  scene: {
    title: "Fra produkt til Claude",
    layout: "flow",
    spoken: [
      "En connector er broen mellom produktet ditt og Claude.",
      "Du beskriver verktøyene Claude får lov til å kalle.",
      "Claude spør. Connectoren henter. Svaret kommer tilbake.",
      "Start med ett smalt verktøy, ikke med hele databasen.",
    ],
    elements: [
      {
        id: "produkt",
        label: "Produktet",
        kind: "step",
        meaning: "Produktet eier dataene og API-et.",
        group: "",
      },
      {
        id: "connector",
        label: "Connector",
        kind: "idea",
        meaning: "Connectoren er en MCP-server Claude kan bruke.",
        group: "",
      },
      {
        id: "verktoy",
        label: "Verktøy",
        kind: "example",
        meaning: "Verktøyene sier hva Claude kan be om.",
        group: "",
      },
      {
        id: "claude",
        label: "Claude",
        kind: "person",
        meaning: "Claude velger verktøy og svarer brukeren.",
        group: "",
      },
    ],
    relations: [
      { from: "produkt", to: "connector", label: "leser" },
      { from: "connector", to: "verktoy", label: "viser" },
      { from: "verktoy", to: "claude", label: "kalles" },
    ],
    steps: [
      { sentence: 0, reveal: ["produkt", "connector"] },
      { sentence: 1, reveal: ["verktoy"] },
      { sentence: 2, reveal: ["claude"] },
      { sentence: 3, reveal: ["connector"] },
    ],
    sources: [
      {
        title: "Bygg en MCP-server",
        url: "https://modelcontextprotocol.io/docs/develop/build-server",
      },
      {
        title: "Model Context Protocol",
        url: "https://modelcontextprotocol.io/",
      },
    ],
  },
  dives: {
    connector: {
      title: "Inne i connectoren",
      layout: "flow",
      spoken: [
        "Connectoren er en liten server som snakker MCP.",
        "Den viser verktøyene, og sjekker tillatelse før den henter noe.",
      ],
      elements: [
        { id: "mcp", label: "MCP", kind: "idea", meaning: "Språket Claude og serveren deler.", group: "" },
        { id: "lov", label: "Tillatelse", kind: "warning", meaning: "Bare det du har åpnet for, kan hentes.", group: "" },
        { id: "svar", label: "Svar", kind: "step", meaning: "Resultatet sendes tilbake til Claude.", group: "" },
      ],
      relations: [
        { from: "mcp", to: "lov", label: "" },
        { from: "lov", to: "svar", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["mcp"] },
        { sentence: 1, reveal: ["lov", "svar"] },
      ],
      sources: [
        {
          title: "Bygg en MCP-server",
          url: "https://modelcontextprotocol.io/docs/develop/build-server",
        },
      ],
    },
    verktoy: {
      title: "Ett verktøy",
      layout: "flow",
      spoken: [
        "Et verktøy har et navn, en kort forklaring og feltene det trenger.",
        "Claude fyller inn feltene. Connectoren gjør jobben i produktet.",
      ],
      elements: [
        { id: "navn", label: "Navn", kind: "step", meaning: "Et kort navn Claude kan velge.", group: "" },
        { id: "felt", label: "Felt", kind: "example", meaning: "Det Claude må fylle inn.", group: "" },
        { id: "handling", label: "Handling", kind: "idea", meaning: "Det produktet faktisk gjør.", group: "" },
      ],
      relations: [
        { from: "navn", to: "felt", label: "" },
        { from: "felt", to: "handling", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["navn", "felt"] },
        { sentence: 1, reveal: ["handling"] },
      ],
      sources: [
        {
          title: "Bygg en MCP-server",
          url: "https://modelcontextprotocol.io/docs/develop/build-server",
        },
      ],
    },
  },
  quiz: {
    title: "Connector",
    questions: [
      {
        prompt: "Hva er en connector her?",
        choices: ["En font på tavla", "En bro som gir Claude verktøy", "Et passord"],
        answer: 1,
        why: "Connectoren lar Claude kalle verktøy i produktet ditt.",
      },
      {
        prompt: "Hvem kaller verktøyet?",
        choices: ["Claude", "Passordet", "Tavla"],
        answer: 0,
        why: "Claude velger verktøy. Connectoren utfører kallet.",
      },
      {
        prompt: "Hva beskriver et verktøy?",
        choices: ["Fargen på tavla", "Hva Claude kan be om", "Brukerens passord"],
        answer: 1,
        why: "Verktøyet har navn, forklaring og felter.",
      },
      {
        prompt: "Hvorfor begrense hva connectoren kan hente?",
        choices: ["Det ser penere ut", "Tillatelse holder data inne", "Tavla tegnes raskere"],
        answer: 1,
        why: "Claude skal bare nå det du har åpnet for.",
      },
    ],
  },
};

const fotball: GoldPack = {
  id: "fotball",
  note: null,
  scene: {
    title: "Økt for sjuåringer",
    layout: "flow",
    spoken: [
      "Start med lek. Sjuåringer lærer når det er gøy.",
      "Alle skal ha en ball, så ingen står i kø.",
      "Små lag gjør at flere rører ballen oftere.",
      "Avslutt med ros og vann, mens smilet fortsatt er der.",
    ],
    elements: [
      { id: "lek", label: "Lek", kind: "idea", meaning: "Lek først. Drill kan vente.", group: "" },
      { id: "ball", label: "Mange baller", kind: "step", meaning: "En ball per barn mesteparten av tiden.", group: "" },
      { id: "lag", label: "Smålag", kind: "step", meaning: "To mot to eller tre mot tre, ikke stor bane.", group: "" },
      { id: "ros", label: "Ros", kind: "example", meaning: "Si hva barnet fikk til, og gi vann.", group: "" },
    ],
    relations: [
      { from: "lek", to: "ball", label: "" },
      { from: "ball", to: "lag", label: "" },
      { from: "lag", to: "ros", label: "" },
    ],
    steps: [
      { sentence: 0, reveal: ["lek"] },
      { sentence: 1, reveal: ["ball"] },
      { sentence: 2, reveal: ["lag"] },
      { sentence: 3, reveal: ["ros"] },
    ],
    sources: [
      {
        title: "Barne- og ungdomsfotball",
        url: "https://www.fotball.no/barn-og-ungdom/",
      },
    ],
  },
  dives: {
    lek: {
      title: "Lek først",
      layout: "flow",
      spoken: [
        "Korte leker der alle er med. Ingen venter på tur.",
        "Tagg og sisten varmer opp uten kø.",
      ],
      elements: [
        { id: "tagg", label: "Tagg", kind: "idea", meaning: "Alle løper. Ingen står i ro.", group: "" },
        { id: "sisten", label: "Sisten", kind: "step", meaning: "En enkel lek barna kan fra før.", group: "" },
        { id: "alle", label: "Alle med", kind: "example", meaning: "Hvis noen venter, er leken for liten.", group: "" },
      ],
      relations: [
        { from: "tagg", to: "sisten", label: "" },
        { from: "sisten", to: "alle", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["tagg", "alle"] },
        { sentence: 1, reveal: ["sisten"] },
      ],
      sources: [
        {
          title: "Barne- og ungdomsfotball",
          url: "https://www.fotball.no/barn-og-ungdom/",
        },
      ],
    },
    lag: {
      title: "Små lag",
      layout: "flow",
      spoken: [
        "To mot to gir mange berøringer.",
        "Bytt lag ofte, så alle møter nye medspillere.",
      ],
      elements: [
        { id: "to", label: "To mot to", kind: "idea", meaning: "Få spillere, mange touch.", group: "" },
        { id: "tre", label: "Tre mot tre", kind: "step", meaning: "Fortsatt lite nok til at alle er med.", group: "" },
        { id: "bytt", label: "Bytt ofte", kind: "example", meaning: "Nye lag holder leken levende.", group: "" },
      ],
      relations: [
        { from: "to", to: "tre", label: "" },
        { from: "tre", to: "bytt", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["to", "tre"] },
        { sentence: 1, reveal: ["bytt"] },
      ],
      sources: [
        {
          title: "Barne- og ungdomsfotball",
          url: "https://www.fotball.no/barn-og-ungdom/",
        },
      ],
    },
  },
  quiz: {
    title: "Fotballøkt",
    questions: [
      {
        prompt: "Hva bør økta starte med?",
        choices: ["Lang kø", "Lek", "Straffeløp"],
        answer: 1,
        why: "NFF-økter for de minste starter i lek, ikke i kø.",
      },
      {
        prompt: "Hvor ofte skal barna ha ball?",
        choices: ["Mesteparten av tiden", "Bare keeperen", "Hvert tiende minutt"],
        answer: 0,
        why: "Mange baller betyr at ingen står og venter.",
      },
      {
        prompt: "Hvorfor små lag?",
        choices: ["Banen blir større", "Flere rører ballen", "Treneren ser mindre"],
        answer: 1,
        why: "Færre på laget gir flere berøringer.",
      },
      {
        prompt: "Hvordan avsluttes økta?",
        choices: ["Med en prøve", "I stillhet", "Med ros og vann"],
        answer: 2,
        why: "Avslutt mens det fortsatt er gøy, og si hva de fikk til.",
      },
    ],
  },
};

const eu: GoldPack = {
  id: "eu",
  note: "Dette er en forklaring, ikke juridisk råd.",
  scene: {
    title: "To regler på jobb",
    layout: "compare",
    spoken: [
      "Lønnstransparensdirektivet handler om åpen lønn.",
      "Kriteriene skal være objektive, og ansatte kan spørre.",
      "AI Act sorterer KI-systemer etter risiko.",
      "Noen systemer i arbeidslivet kan være høy risiko.",
    ],
    elements: [
      {
        id: "spann",
        label: "Lønnsspenn",
        kind: "rule",
        meaning: "Arbeidsgiver skal kunne vise spennet for en stilling.",
        group: "Lønn",
      },
      {
        id: "kriterier",
        label: "Kriterier",
        kind: "rule",
        meaning: "Lønnskriterier skal være objektive og kjønnsnøytrale.",
        group: "Lønn",
      },
      {
        id: "risiko",
        label: "Risiko",
        kind: "warning",
        meaning: "AI Act deler systemer inn etter hvor stor risiko de har.",
        group: "KI",
      },
      {
        id: "hoy",
        label: "Høy risiko",
        kind: "idea",
        meaning: "Noen KI-systemer i ansettelser kan være høy risiko.",
        group: "KI",
      },
    ],
    relations: [],
    steps: [
      { sentence: 0, reveal: ["spann"] },
      { sentence: 1, reveal: ["kriterier"] },
      { sentence: 2, reveal: ["risiko"] },
      { sentence: 3, reveal: ["hoy"] },
    ],
    sources: [
      {
        title: "Lønnstransparensdirektivet (EU) 2023/970",
        url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023L0970",
      },
      {
        title: "AI Act, forordning (EU) 2024/1689",
        url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689",
      },
    ],
  },
  dives: {
    spann: {
      title: "Det som skal vises",
      layout: "flow",
      spoken: [
        "En ansatt skal kunne spørre om lønnsnivået sitt.",
        "Kriteriene bak lønna skal være til å forstå.",
      ],
      elements: [
        { id: "sporsmal", label: "Spørre rett", kind: "idea", meaning: "Ansatte kan be om lønnsinformasjon.", group: "" },
        { id: "niva", label: "Nivå", kind: "rule", meaning: "Spennet for stillingen skal kunne vises.", group: "" },
        { id: "apent", label: "Åpent", kind: "step", meaning: "Hemmelig lønn blir vanskeligere å forsvare.", group: "" },
      ],
      relations: [
        { from: "sporsmal", to: "niva", label: "" },
        { from: "niva", to: "apent", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["sporsmal", "niva"] },
        { sentence: 1, reveal: ["apent"] },
      ],
      sources: [
        {
          title: "Lønnstransparensdirektivet (EU) 2023/970",
          url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023L0970",
        },
      ],
    },
    hoy: {
      title: "Høy risiko",
      layout: "flow",
      spoken: [
        "KI som brukes i ansettelser kan havne i høy risiko.",
        "Da kreves dokumentasjon, datakvalitet og et menneske som kan overprøve.",
      ],
      elements: [
        { id: "ansett", label: "Ansettelse", kind: "warning", meaning: "KI i opptak kan være høy risiko.", group: "" },
        { id: "dok", label: "Dokumentasjon", kind: "rule", meaning: "Systemet må kunne forklares.", group: "" },
        { id: "menneske", label: "Menneske", kind: "person", meaning: "Noen skal kunne overprøve maskinen.", group: "" },
      ],
      relations: [
        { from: "ansett", to: "dok", label: "" },
        { from: "dok", to: "menneske", label: "" },
      ],
      steps: [
        { sentence: 0, reveal: ["ansett"] },
        { sentence: 1, reveal: ["dok", "menneske"] },
      ],
      sources: [
        {
          title: "AI Act, forordning (EU) 2024/1689",
          url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689",
        },
      ],
    },
  },
  quiz: {
    title: "EU-reglene",
    questions: [
      {
        prompt: "Hva handler lønnstransparensdirektivet om?",
        choices: ["Åpenhet om lønn", "Banestørrelse", "MCP-servere"],
        answer: 0,
        why: "Direktiv (EU) 2023/970 skal gjøre lønn mindre skjult.",
      },
      {
        prompt: "Hvordan skal lønnskriterier være?",
        choices: ["Hemmelige", "Objektive", "Tilfeldige"],
        answer: 1,
        why: "Kriteriene skal være objektive og kjønnsnøytrale.",
      },
      {
        prompt: "Hva sorterer AI Act systemene etter?",
        choices: ["Farge", "Risiko", "Alder på modellen"],
        answer: 1,
        why: "Forordning (EU) 2024/1689 er risikobasert.",
      },
      {
        prompt: "Hva kan være høy risiko?",
        choices: ["Alle fotballøkter", "Noen KI-systemer i arbeidslivet", "Passordet i Brejn"],
        answer: 1,
        why: "KI brukt i ansettelser kan falle i høy risiko.",
      },
    ],
  },
};

export const GOLD: Record<GoldPack["id"], GoldPack> = { connector, fotball, eu };

export function matchTopic(topic: string): GoldPack["id"] | null {
  const text = topic.toLowerCase();
  if (/claude|plugin|connector|\bmcp\b|anthropic/.test(text)) return "connector";
  if (/fotball|nff|7-år|7-ar|sjuår|sjuar|barnefotball/.test(text)) return "fotball";
  if (/lønn|lonn|transparen|ai[\s-]*act|kunstig intelligens|forordning|direktiv|\beu\b/.test(text)) return "eu";
  return null;
}

export const GENERIC_QUIZ: GoldQuiz = {
  title: "Øvingsmodus",
  questions: [
    {
      prompt: "Hva gjør Brejn i øvingsmodus?",
      choices: ["Bruker ferdige tavler", "Ringer en modell", "Oppretter en konto"],
      answer: 0,
      why: "Uten nøkkel brukes de tre innspilte temaene.",
    },
    {
      prompt: "Hvordan går du dypere i en forklaring?",
      choices: ["Last opp en PDF", "Klikk et element på tavla", "Lag en bruker"],
      answer: 1,
      why: "Et klikk ber om en ny, smalere tavle.",
    },
    {
      prompt: "Hvor lagres poengene?",
      choices: ["På en konto", "Bare i denne økta", "I en PDF"],
      answer: 1,
      why: "Poeng og rekke lever bare så lenge økta varer.",
    },
  ],
};
