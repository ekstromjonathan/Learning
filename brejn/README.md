# Brejn

Første prototype av Brejn: en læringsflate der læreren svarer med kort stemme mens forklaringen tegnes på en tavle, setning for setning. Klikk på et element for å gå dypere. Økta ender med en quiz på 3–5 spørsmål. Poeng og rekke gjelder bare denne økta. Ingen kontoer.

Appen ligger i denne mappa og rører ikke `spansk/`.

## Kjøre lokalt

```sh
cd brejn
npm install
cp .dev.vars.example .dev.vars
```

Sett `BREJN_PASSWORD` i `.dev.vars`. La `OPENROUTER_API_KEY` stå tom for **øvingsmodus**: de tre testtemaene kommer fra ferdige tavler, og ingen modell eller TTS blir kalt.

```sh
npm run dev
```

Åpne http://localhost:8787 og lås opp med passordet fra `.dev.vars`.

Øvingsmodus dekker:

- lage en Claude-plugin / connector fra et produkt
- fotballøkter for 7-åringer fra NFF
- EUs lønnstransparensdirektiv og EU AI Act

Andre temaer får en enkel kortvisning og en kort quiz, fortsatt uten modellkall.

## Live

Fyll inn `OPENROUTER_API_KEY` i `.dev.vars` og start på nytt. Da går tavle, quiz og stemme til OpenRouter. Uten gyldig økt skjer ingen av de kallene.

| Rolle | Modell | Når |
| --- | --- | --- |
| Standard | `google/gemini-4-hydrogen` | vanlige temaer |
| Jus | `google/gemini-4-neon` | direktiv, forordning, EU, lønn, AI Act, … |
| Fallback | `openai/gpt-6.2-sol` | OpenRouters `models`-liste hvis den første feiler |

Slugs er sjekket mot OpenRouter 8. desember 2026. Strukturert output via `response_format.json_schema`. Søk er `openrouter:web_search` med motor `exa` og `allowed_domains` fra `src/config.ts`. `route: "fallback"` brukes ikke; det feltet er utdatert.

Tavla får en scene med betydning, id-er og relasjoner. Koordinater kommer ikke fra modellen. `public/board.js` plasserer og animerer synkront med setningene. Blir scenen for lang eller for rotete, vises kort i stedet. Uten ordtidsstempler tegnes ett steg per setning.

## Stemme

Én bryter, `TTS_PROVIDER` i `wrangler.jsonc`:

| Verdi | Modell | Format |
| --- | --- | --- |
| `gemini-flash` (standard) | `google/gemini-3.8-flash-tts` | wav, stemme Kore |
| `gemini-flash-lite` | `google/gemini-3.8-flash-lite-tts` | wav, stemme Kore |
| `elevenlabs` | `elevenlabs/eleven-v4-turbo` | mp3, stemme george, `language_code: nb` |

Alle tre går gjennom OpenRouter med samme `OPENROUTER_API_KEY`. Gemini TTS avviser mp3, ElevenLabs avviser wav, så formatet følger leverandøren. I øvingsmodus leses setningen av nettleserens egen tale (`nb-NO`) hvis den finnes. Feiler live-TTS, skjer det samme, og tavla tegnes likevel.

Bytt verdien og deploy på nytt for å lytte. Ingen egen TTS-nøkkel trengs så lenge leverandøren ligger på OpenRouter.

## Kilder

Godkjente domener ligger i `SOURCE_DOMAINS` i `src/config.ts`:

- eur-lex.europa.eu
- nff.no
- fotball.no
- docs.anthropic.com
- platform.claude.com (docs.anthropic.com peker hit nå)
- modelcontextprotocol.io

Bare `https`-lenker på listen vises. Underdomener telles med.

## Secrets

Ikke legg nøkler i repo, klient, logger eller PR. Lokalt ligger de i `.dev.vars` (gitignorert). På Worker settes de slik:

```sh
npx wrangler secret put BREJN_PASSWORD
npx wrangler secret put OPENROUTER_API_KEY
```

`wrangler.jsonc` lister begge som `secrets.required`, så deploy stopper hvis en av dem mangler på Workeren. Tom API-nøkkel lokalt er øvingsmodus. For å deploye uten modellkall: sett en hvilken som helst ikke-tom `OPENROUTER_API_KEY` og `BREJN_FORCE_MOCK` til `"true"`.

Passordet sjekkes i Workeren (SHA-256 og sammenligning med fast tid). Gyldig innlogging setter en HttpOnly-cookie signert med HMAC, gyldig i 8 timer. Uten cookie svarer `/api/lesson`, `/api/quiz`, `/api/speak` og `/api/quiz/grade` 401 før noe kall går ut.

## Deploy

```sh
npx wrangler deploy
```

Kompatibilitetsdato er 2026-12-08. Statiske filer ligger i `public/`. Bare `/api/*` kjører Worker-scriptet først.

## Tester

```sh
npm test
npm run check
```

## Utenfor v1

Hukommelse over tid, kurs over uker, kontoer, PDF-opplasting og app-butikk.

## Ikke merge

Jonathan må si ja før noe merges. Carl · CEO reviewer.
