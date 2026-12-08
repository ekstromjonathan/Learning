const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function svg(tag, className) {
  const node = document.createElementNS(SVG_NS, tag);
  if (className) node.setAttribute("class", className);
  return node;
}

function groupsOf(scene) {
  const groups = [];
  for (const item of scene.elements) {
    const name = item.group || "Mer";
    let bucket = groups.find((group) => group.name === name);
    if (!bucket) {
      bucket = { name, items: [] };
      groups.push(bucket);
    }
    bucket.items.push(item);
  }
  return groups;
}

export function pickLayout(scene, presentation, width) {
  if (presentation === "cards" || scene.layout === "stack") return "stack";
  if (scene.elements.length > 6) return "stack";
  if (scene.layout === "compare" && groupsOf(scene).length === 2) {
    return width >= 640 ? "compare" : "compare-stack";
  }
  if (scene.layout === "cycle" && width >= 720 && scene.elements.length <= 5) return "cycle";
  if (scene.layout === "tree" && scene.elements.length >= 2) {
    return width >= 680 ? "tree" : "flow-col";
  }
  if (scene.layout === "flow" && width >= 720 && scene.elements.length <= 4) return "flow-row";
  return "flow-col";
}

function relationsFor(scene, layout) {
  if (scene.relations.length && layout !== "stack") return scene.relations;
  if (layout === "compare" || layout === "compare-stack" || layout === "stack") return [];
  if (layout === "tree") {
    const root = scene.elements[0];
    return scene.elements.slice(1).map((item) => ({ from: root.id, to: item.id, label: "" }));
  }
  const links = [];
  for (let i = 1; i < scene.elements.length; i++) {
    links.push({ from: scene.elements[i - 1].id, to: scene.elements[i].id, label: "" });
  }
  if (layout === "cycle" && scene.elements.length > 2) {
    links.push({
      from: scene.elements[scene.elements.length - 1].id,
      to: scene.elements[0].id,
      label: "",
    });
  }
  return links;
}

function makeNode(item, onPick) {
  const node = el("div", `node kind-${item.kind}`);
  node.dataset.id = item.id;
  const ring = svg("svg", "ring");
  ring.setAttribute("viewBox", "0 0 100 100");
  ring.setAttribute("preserveAspectRatio", "none");
  ring.setAttribute("aria-hidden", "true");
  const shape = item.kind === "person" ? svg("ellipse") : svg("rect");
  if (item.kind === "person") {
    shape.setAttribute("cx", "50");
    shape.setAttribute("cy", "50");
    shape.setAttribute("rx", "46");
    shape.setAttribute("ry", "40");
  } else {
    shape.setAttribute("x", "2");
    shape.setAttribute("y", "2");
    shape.setAttribute("width", "96");
    shape.setAttribute("height", "96");
    shape.setAttribute("rx", item.kind === "idea" ? "10" : "8");
  }
  shape.setAttribute("pathLength", "100");
  ring.append(shape);
  const button = el("button", "node-btn");
  button.type = "button";
  button.disabled = true;
  button.setAttribute("aria-hidden", "true");
  button.textContent = item.label;
  const meaning = el("span", "visually-hidden");
  meaning.id = `mening-${item.id}`;
  meaning.textContent = item.meaning;
  button.setAttribute("aria-describedby", meaning.id);
  button.addEventListener("click", () => {
    if (!button.disabled) onPick(item);
  });
  node.append(ring, button, meaning);
  return node;
}

function curve(a, b) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(14, len * 0.06);
  return `M ${a.x} ${a.y} Q ${mx + (-dy / len) * bend} ${my + (dx / len) * bend} ${b.x} ${b.y}`;
}

export function createBoard(host, scene, presentation, onPick) {
  host.replaceChildren();
  const width = host.getBoundingClientRect().width || Math.min(window.innerWidth, 880) - 36;
  const layout = pickLayout(scene, presentation, width);
  const frame = el("figure", "board-frame");
  frame.setAttribute("aria-labelledby", "lesson-title");
  const diagram = el("div", "diagram");
  diagram.dataset.layout = layout;
  const wires = svg("svg", "wires");
  wires.setAttribute("aria-hidden", "true");
  const nodes = el("div", "nodes");

  const place = (item) => nodes.append(makeNode(item, onPick));
  if (layout === "compare" || layout === "compare-stack") {
    for (const group of groupsOf(scene)) {
      const section = el("section", "group");
      const heading = el("h2", "group-title");
      heading.textContent = group.name;
      section.append(heading);
      for (const item of group.items) section.append(makeNode(item, onPick));
      nodes.append(section);
    }
  } else if (layout === "tree") {
    place(scene.elements[0]);
    const children = el("div", "tree-children");
    for (const item of scene.elements.slice(1)) children.append(makeNode(item, onPick));
    nodes.append(children);
  } else if (layout === "cycle") {
    scene.elements.forEach((item, index) => {
      const node = makeNode(item, onPick);
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / scene.elements.length;
      node.style.setProperty("--x", `${50 + Math.cos(angle) * 34}%`);
      node.style.setProperty("--y", `${50 + Math.sin(angle) * 34}%`);
      nodes.append(node);
    });
  } else {
    for (const item of scene.elements) place(item);
  }

  diagram.append(wires, nodes);
  frame.append(diagram);
  host.append(frame);

  const links = relationsFor(scene, layout);

  function center(id) {
    const node = diagram.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!node) return null;
    const box = diagram.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    return {
      x: rect.left - box.left + rect.width / 2,
      y: rect.top - box.top + rect.height / 2,
    };
  }

  function draw() {
    const box = diagram.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    wires.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    wires.replaceChildren();
    for (const link of links) {
      const from = center(link.from);
      const to = center(link.to);
      if (!from || !to) continue;
      const on =
        diagram.querySelector(`[data-id="${CSS.escape(link.from)}"]`)?.classList.contains("is-on") &&
        diagram.querySelector(`[data-id="${CSS.escape(link.to)}"]`)?.classList.contains("is-on");
      const path = svg("path", on ? "is-on" : "");
      path.setAttribute("d", curve(from, to));
      path.setAttribute("pathLength", "100");
      wires.append(path);
    }
  }

  function reveal(ids) {
    for (const id of ids) {
      const node = diagram.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!node) continue;
      node.classList.add("is-on");
      const button = node.querySelector("button");
      if (button) {
        button.disabled = false;
        button.removeAttribute("aria-hidden");
      }
    }
    draw();
  }

  const observer = new ResizeObserver(() => draw());
  observer.observe(diagram);
  requestAnimationFrame(draw);

  return {
    reveal,
    revealAll() {
      reveal(scene.elements.map((item) => item.id));
    },
    reset() {
      for (const node of diagram.querySelectorAll(".node")) {
        node.classList.remove("is-on");
        const button = node.querySelector("button");
        if (button) {
          button.disabled = true;
          button.setAttribute("aria-hidden", "true");
        }
      }
      draw();
    },
    destroy() {
      observer.disconnect();
    },
  };
}
