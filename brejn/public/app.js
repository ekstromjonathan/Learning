import { createBoard } from "./board.js";

const main = document.querySelector("#innhold");
const status = document.querySelector("#status");
const alertBox = document.querySelector("#alert");
const themeButton = document.querySelector("#theme");
const logoutButton = document.querySelector("#logout");
const homeButton = document.querySelector("#home");
const meta = document.querySelector('meta[name="color-scheme"]');

const IDEAS = [
  "Lage en Claude-plugin fra et produkt",
  "Fotballøkter for 7-åringer fra NFF",
  "EUs lønnstransparensdirektiv og EU AI Act",
];

const state = {
  mode: "mock",
  topic: "",
  stack: [],
  seen: [],
  points: 0,
  streak: 0,
  best: 0,
};

let board = null;
let playGen = 0;
let paused = false;
let resumeResolve = null;
let audio = null;
let audioUnlocked = false;
const speechCache = new Map();

function systemDark() {
  return matchMedia("(prefers-color-scheme: dark)").matches;
}

function renderedScheme() {
  if (meta.content === "dark" || meta.content === "light") return meta.content;
  return systemDark() ? "dark" : "light";
}

function applyScheme(content) {
  meta.content = content;
  try {
    if (content === "light" || content === "dark") localStorage.setItem("color-scheme", content);
    else localStorage.removeItem("color-scheme");
  } catch {
    /* Privat modus. Valget gjelder til siden lukkes. */
  }
  const dark = renderedScheme() === "dark";
  themeButton.textContent = dark ? "Lys" : "Mørk";
  themeButton.setAttribute("aria-label", dark ? "Bytt til lys modus" : "Bytt til mørk modus");
}

themeButton.addEventListener("click", () => {
  applyScheme(renderedScheme() === "dark" ? "light" : "dark");
});

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (meta.content === "light dark") applyScheme("light dark");
});

window.addEventListener("storage", (event) => {
  if (event.key !== "color-scheme") return;
  const next = event.newValue === "light" || event.newValue === "dark" ? event.newValue : "light dark";
  meta.content = next;
  const dark = renderedScheme() === "dark";
  themeButton.textContent = dark ? "Lys" : "Mørk";
  themeButton.setAttribute("aria-label", dark ? "Bytt til lys modus" : "Bytt til mørk modus");
});

function say(text) {
  status.textContent = "";
  status.textContent = text;
}

function showError(text) {
  alertBox.textContent = text || "";
}

function transition(update) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const focusHeading = () => {
    const heading = main.querySelector("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  };
  if (reduced || typeof document.startViewTransition !== "function") {
    update();
    focusHeading();
    return Promise.resolve();
  }
  const view = document.startViewTransition(() => update());
  return view.finished.then(focusHeading, focusHeading);
}

async function api(path, body) {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body
      ? { "content-type": "application/json", "x-brejn": "1" }
      : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = response.headers.get("content-type") || "";
  if (!type.includes("json")) {
    if (!response.ok) throw Object.assign(new Error("Noe gikk galt."), { status: response.status });
    return response;
  }
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "Noe gikk galt.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function halt() {
  playGen += 1;
  paused = false;
  window.speechSynthesis?.cancel();
  if (audio) {
    audio.pause();
    audio = null;
  }
  board?.destroy();
  board = null;
}

function button(label, className, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = className;
  node.textContent = label;
  node.addEventListener("click", onClick);
  return node;
}

function showGate() {
  halt();
  logoutButton.hidden = true;
  document.title = "Lås opp · Brejn";
  transition(() => {
    main.replaceChildren();
    const screen = document.createElement("div");
    screen.className = "screen";
    const h = document.createElement("h1");
    h.textContent = "Brejn";
    const lead = document.createElement("p");
    lead.className = "lead";
    lead.textContent = "Læreren tegner mens den forklarer. Skriv passordet for å komme inn.";
    const form = document.createElement("form");
    const label = document.createElement("label");
    label.htmlFor = "passord";
    label.textContent = "Passord";
    const row = document.createElement("div");
    row.className = "password-row";
    const input = document.createElement("input");
    input.id = "passord";
    input.name = "password";
    input.type = "password";
    input.autocomplete = "current-password";
    input.required = true;
    input.maxLength = 200;
    input.enterKeyHint = "done";
    const toggle = button("Vis passord", "ghost", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.textContent = show ? "Skjul passord" : "Vis passord";
    });
    row.append(input, toggle);
    const submit = document.createElement("button");
    submit.className = "primary";
    submit.type = "submit";
    submit.textContent = "Lås opp";
    form.append(label, row, submit);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showError("");
      submit.disabled = true;
      try {
        await api("/api/login", { password: input.value });
        const me = await api("/api/me");
        state.mode = me.mode;
        logoutButton.hidden = false;
        showHome();
      } catch (error) {
        showError(error.message);
        input.focus();
      } finally {
        submit.disabled = false;
      }
    });
    screen.append(h, lead, form);
    main.append(screen);
  });
}

function showHome(notice = "") {
  halt();
  state.stack = [];
  state.seen = [];
  state.topic = "";
  logoutButton.hidden = false;
  document.title = "Brejn";
  const ready = transition(() => {
    main.replaceChildren();
    const screen = document.createElement("div");
    screen.className = "screen";
    const h = document.createElement("h1");
    h.id = "sporsmal";
    h.textContent = "Hva vil du lære?";
    const lead = document.createElement("p");
    lead.className = "lead";
    lead.textContent = "Skriv et tema. Læreren svarer med stemme og tegner tavla, setning for setning.";
    const form = document.createElement("form");
    const label = document.createElement("label");
    label.htmlFor = "tema";
    label.textContent = "Tema";
    const input = document.createElement("input");
    input.id = "tema";
    input.name = "tema";
    input.type = "text";
    input.required = true;
    input.maxLength = 200;
    input.autocomplete = "off";
    input.enterKeyHint = "go";
    input.placeholder = "for eksempel fotballøkter for sjuåringer";
    const submit = document.createElement("button");
    submit.className = "primary";
    submit.type = "submit";
    submit.textContent = "Tegn det";
    form.append(label, input, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      startTopic(input.value);
    });
    const ideas = document.createElement("div");
    ideas.className = "ideas";
    const prompt = document.createElement("p");
    prompt.id = "forslag";
    prompt.textContent = "Eller prøv";
    const list = document.createElement("ul");
    list.setAttribute("aria-labelledby", "forslag");
    for (const idea of IDEAS) {
      const item = document.createElement("li");
      item.append(button(idea, "idea", () => startTopic(idea)));
      list.append(item);
    }
    ideas.append(prompt, list);
    const mode = document.createElement("p");
    mode.className = "mode";
    mode.textContent = state.mode === "mock" ? "Øvingsmodus. Ingen modell blir kalt." : "Live. Læreren bruker modellen.";
    screen.append(h, lead, form, ideas, mode);
    main.append(screen);
    showError(notice);
  });
  void ready;
}

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const buffer = ctx.createBuffer(1, 1, 22050);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
  ctx.resume().catch(() => {});
}

async function startTopic(topic) {
  unlockAudio();
  const clean = topic.trim();
  if (clean.length < 2) return;
  showError("");
  state.topic = clean;
  state.seen = [];
  state.points = 0;
  state.streak = 0;
  state.best = 0;
  main.replaceChildren(loading("Læreren finner krittet"));
  try {
    const lesson = await api("/api/lesson", { topic: clean });
    state.stack = [lesson];
    showLesson(lesson, true);
  } catch (error) {
    if (error.status === 401) return showGate();
    showHome(error.message);
  }
}

function loading(label) {
  const screen = document.createElement("div");
  screen.className = "screen";
  const progress = document.createElement("progress");
  progress.setAttribute("aria-label", label);
  const p = document.createElement("p");
  p.className = "lead";
  p.textContent = label;
  screen.append(progress, p);
  return screen;
}

async function showLesson(lesson, autoplay, notice = "") {
  halt();
  const gen = playGen;
  document.title = `${lesson.scene.title} · Brejn`;
  const screen = document.createElement("div");
  screen.className = "lesson";
  if (state.stack.length > 1) {
    const crumb = document.createElement("p");
    crumb.className = "crumb";
    const back = button(state.stack[0].scene.title, "", () => {
      state.stack = [state.stack[0]];
      showLesson(state.stack[0], false);
    });
    const here = document.createElement("span");
    here.textContent = lesson.scene.title;
    crumb.append(back, here);
    screen.append(crumb);
  }
  const h = document.createElement("h1");
  h.id = "lesson-title";
  h.textContent = lesson.scene.title;
  const progress = document.createElement("progress");
  progress.max = lesson.scene.spoken.length;
  progress.value = autoplay ? 0 : lesson.scene.spoken.length;
  progress.setAttribute("aria-label", "Setninger på tavla");
  const host = document.createElement("div");
  host.className = "board-host";
  const caption = document.createElement("p");
  caption.className = "caption";
  caption.setAttribute("aria-live", "polite");
  const tools = document.createElement("div");
  tools.className = "toolbar";
  const pause = button("Pause", "ghost", () => {
    paused = !paused;
    pause.textContent = paused ? "Fortsett" : "Pause";
    if (paused) {
      window.speechSynthesis?.pause();
      audio?.pause();
    } else {
      window.speechSynthesis?.resume();
      audio?.play().catch(() => {});
      resumeResolve?.();
      resumeResolve = null;
    }
  });
  const replay = button("Spill av igjen", "ghost", () => {
    unlockAudio();
    showLesson(lesson, true);
  });
  replay.hidden = true;
  const quiz = button("Til quizen", "primary", () => startQuiz());
  quiz.hidden = true;
  tools.append(pause, replay, quiz);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.hidden = true;
  hint.textContent = "Klikk et ord på tavla for å gå dypere.";
  screen.append(h, progress, host, caption, tools, hint);
  if (lesson.note) {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = lesson.note;
    screen.append(note);
  }
  screen.append(sourceBlock(lesson.scene.sources));
  const mode = document.createElement("p");
  mode.className = "mode";
  mode.textContent = lesson.mode === "mock" ? "Øvingsmodus" : lesson.model || "Live";
  screen.append(mode);

  await transition(() => {
    main.replaceChildren(screen);
    board = createBoard(host, lesson.scene, lesson.presentation, (item) => dive(item));
    showError(notice);
  });
  if (gen !== playGen) return;

  if (!autoplay) {
    board?.revealAll();
    caption.textContent = lesson.scene.spoken[lesson.scene.spoken.length - 1];
    pause.hidden = true;
    replay.hidden = false;
    quiz.hidden = false;
    hint.hidden = false;
    return;
  }
  playThrough(lesson, gen, { caption, progress, pause, replay, quiz, hint });
}

function requestSpeech(text) {
  const cached = speechCache.get(text);
  if (cached) return cached;
  const job = fetch("/api/speak", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", "x-brejn": "1" },
    body: JSON.stringify({ text }),
  })
    .then(async (response) => {
      const type = response.headers.get("content-type") || "";
      if (response.ok && type.startsWith("audio/")) return { kind: "audio", blob: await response.blob() };
      if (!response.ok) speechCache.delete(text);
      return { kind: "browser" };
    })
    .catch(() => {
      speechCache.delete(text);
      return { kind: "browser" };
    });
  speechCache.set(text, job);
  if (speechCache.size > 24) speechCache.delete(speechCache.keys().next().value);
  return job;
}

async function playThrough(lesson, gen, ui) {
  const spoken = lesson.scene.spoken;
  let upcoming = spoken[0] ? requestSpeech(spoken[0]) : null;
  for (let i = 0; i < spoken.length; i++) {
    if (gen !== playGen) return;
    const ids = lesson.scene.steps.filter((step) => step.sentence === i).flatMap((step) => step.reveal);
    board?.reveal(ids);
    ui.caption.textContent = spoken[i];
    ui.progress.value = i + 1;
    const clip = await upcoming;
    if (gen !== playGen) return;
    if (spoken[i + 1]) upcoming = requestSpeech(spoken[i + 1]);
    await playClip(clip, spoken[i], gen);
    if (gen !== playGen) return;
  }
  ui.pause.hidden = true;
  ui.replay.hidden = false;
  ui.quiz.hidden = false;
  ui.hint.hidden = false;
  say("Tavla er ferdig. Du kan klikke et ord, eller gå til quizen.");
}

async function playClip(clip, text, gen) {
  const started = performance.now();
  let spoke = false;
  if (clip?.kind === "audio") spoke = await playBlob(clip.blob, gen);
  if (!spoke && gen === playGen) {
    const statusName = await utterance(text, gen);
    spoke = statusName === "end" || statusName === "timeout";
  }
  const elapsed = performance.now() - started;
  if (gen === playGen && elapsed < 1100) await wait(1100 - elapsed, gen);
}

function utterance(text, gen) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) {
      resolve("missing");
      return;
    }
    const item = new SpeechSynthesisUtterance(text);
    item.lang = "nb-NO";
    item.rate = 0.98;
    const voice = window.speechSynthesis.getVoices().find((entry) => /^(nb|no)/i.test(entry.lang));
    if (voice) item.voice = voice;
    let done = false;
    let timer = 0;
    const started = performance.now();
    const limit = Math.min(10000, 1500 + text.length * 50);
    const finish = (name) => {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      resolve(name);
    };
    item.onend = () => finish("end");
    item.onerror = () => finish("error");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(item);
    timer = window.setInterval(() => {
      if (gen !== playGen) finish("error");
      else if (!paused && performance.now() - started > limit) finish("timeout");
      else if (!paused && performance.now() - started > 500 && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        finish("silent");
      }
    }, 150);
  });
}

function playBlob(blob, gen) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const player = new Audio(url);
    audio = player;
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      if (audio === player) audio = null;
      resolve(ok && gen === playGen);
    };
    player.onended = () => finish(true);
    player.onerror = () => finish(false);
    player.play().catch(() => finish(false));
    if (gen !== playGen) finish(false);
  });
}

function wait(ms, gen) {
  return new Promise((resolve) => {
    const step = () => {
      if (gen !== playGen || ms <= 0) {
        resolve();
        return;
      }
      if (paused) {
        resumeResolve = step;
        return;
      }
      const slice = Math.min(ms, 200);
      ms -= slice;
      window.setTimeout(step, slice);
    };
    step();
  });
}

async function dive(item) {
  showError("");
  const topic = state.topic;
  main.querySelector(".caption")?.replaceChildren(document.createTextNode("Læreren tegner videre …"));
  try {
    const lesson = await api("/api/lesson", {
      topic,
      focus: { id: item.id, label: item.label, meaning: item.meaning },
    });
    state.seen.push(item.label);
    state.stack.push(lesson);
    showLesson(lesson, true);
  } catch (error) {
    if (error.status === 401) return showGate();
    showError(error.message);
  }
}

function sourceBlock(sources) {
  const wrap = document.createElement("div");
  const heading = document.createElement("h2");
  heading.className = "sources-title";
  heading.textContent = "Kilder";
  wrap.append(heading);
  if (!sources?.length) {
    const empty = document.createElement("p");
    empty.className = "sources-empty";
    empty.textContent = "Ingen kilde i den godkjente listen denne gangen.";
    wrap.append(empty);
    return wrap;
  }
  const list = document.createElement("ul");
  list.className = "sources";
  for (const source of sources) {
    let href = "";
    try {
      const url = new URL(source.url);
      if (url.protocol === "https:") href = url.href;
    } catch {
      continue;
    }
    if (!href) continue;
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title;
    const host = document.createElement("span");
    host.className = "host";
    host.textContent = new URL(href).hostname.replace(/^www\./, "");
    item.append(link, host);
    list.append(item);
  }
  wrap.append(list);
  return wrap;
}

async function startQuiz() {
  halt();
  showError("");
  main.replaceChildren(loading("Læreren lager quizen"));
  try {
    const spoken = state.stack.flatMap((item) => item.scene.spoken);
    const quiz = await api("/api/quiz", { topic: state.topic, seen: state.seen, spoken });
    state.points = 0;
    state.streak = 0;
    state.best = 0;
    showQuestion(quiz, 0);
  } catch (error) {
    if (error.status === 401) return showGate();
    if (state.stack[0]) showLesson(state.stack.at(-1), false, error.message);
    else showHome(error.message);
  }
}

function showQuestion(quiz, index) {
  const question = quiz.questions[index];
  document.title = `Quiz · Brejn`;
  transition(() => {
    main.replaceChildren();
    const screen = document.createElement("div");
    screen.className = "lesson";
    const score = document.createElement("p");
    score.className = "score";
    score.textContent = `${state.points} poeng · ${state.streak} på rad`;
    const h = document.createElement("h1");
    h.textContent = question.prompt;
    const metaLine = document.createElement("p");
    metaLine.className = "hint";
    metaLine.textContent = `Spørsmål ${index + 1} av ${quiz.questions.length}`;
    const choices = document.createElement("div");
    choices.className = "choices";
    const verdict = document.createElement("p");
    verdict.className = "verdict";
    verdict.hidden = true;
    const next = button(index === quiz.questions.length - 1 ? "Se resultatet" : "Neste", "primary", () => {
      if (index === quiz.questions.length - 1) showResult(quiz);
      else showQuestion(quiz, index + 1);
    });
    next.hidden = true;
    question.choices.forEach((choice, choiceIndex) => {
      const node = button(choice, "choice", async () => {
        for (const child of choices.querySelectorAll("button")) child.disabled = true;
        try {
          const graded = await api("/api/quiz/grade", { seal: question.seal, choice: choiceIndex });
          if (graded.correct) {
            state.streak += 1;
            state.points += 10;
            state.best = Math.max(state.best, state.streak);
            node.classList.add("is-right");
            verdict.classList.add("good");
            verdict.textContent = `Riktig. ${graded.why}`;
          } else {
            state.streak = 0;
            node.classList.add("is-wrong");
            const correct = choices.querySelectorAll("button")[graded.answer];
            correct?.classList.add("is-right");
            verdict.classList.add("bad");
            verdict.textContent = `Feil. ${graded.why}`;
          }
          score.textContent = `${state.points} poeng · ${state.streak} på rad`;
          verdict.hidden = false;
          next.hidden = false;
          say(verdict.textContent);
        } catch (error) {
          if (error.status === 401) return showGate();
          showError(error.message);
          for (const child of choices.querySelectorAll("button")) child.disabled = false;
        }
      });
      choices.append(node);
    });
    screen.append(score, h, metaLine, choices, verdict, next);
    main.append(screen);
  });
}

function showResult(quiz) {
  document.title = "Ferdig · Brejn";
  transition(() => {
    main.replaceChildren();
    const screen = document.createElement("div");
    screen.className = "screen";
    const h = document.createElement("h1");
    h.textContent = state.streak === quiz.questions.length && state.points > 0 ? "Rent bord" : "Ferdig";
    const points = document.createElement("p");
    points.className = "result-points";
    points.textContent = `${state.points} poeng`;
    const detail = document.createElement("p");
    detail.className = "lead";
    detail.textContent = `Beste rekke i økta: ${state.best}. Poengene lagres ikke.`;
    const again = button("Nytt tema", "primary", () => showHome());
    screen.append(h, points, detail, again);
    main.append(screen);
  });
}

homeButton.addEventListener("click", () => {
  if (logoutButton.hidden) showGate();
  else showHome();
});

logoutButton.addEventListener("click", async () => {
  try {
    await api("/api/logout", {});
  } catch {
    /* Vi låser uansett lokalt. */
  }
  showGate();
});

applyScheme(meta.content || "light dark");

api("/api/me")
  .then((me) => {
    state.mode = me.mode;
    logoutButton.hidden = false;
    showHome();
  })
  .catch(() => showGate());
