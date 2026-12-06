"use strict";

// Fetch once and share the current configuration with the map.
const pageConfig = (async () => {
  const filename = "data/config.json";
  try {
    const response = await fetch(filename, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    throw new Error(`Could not load ${filename} (${error.message}).`);
  }
})();

// Render only paired bold markers as formatting. Other text stays literal.
function textNode(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function copyParagraphs(body) {
  if (!body.trim()) return [];
  const paragraphs = body.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/);
  return paragraphs.map(text => {
    const p = textNode("p");
    for (const part of text.split(/(\*\*[^*]+\*\*)/g)) {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        p.append(textNode("strong", part.slice(2, -2)));
      } else {
        p.append(document.createTextNode(part));
      }
    }
    return p;
  });
}

function buildUsageGuide(guide) {
  document.getElementById("usage-title").textContent = guide.heading;
  document.getElementById("usage-copy").append(...copyParagraphs(guide.body));
  document.getElementById("usage-guide").hidden = false;
}

// Render config copy as plain text and use native dialog focus handling.
function buildAboutPanel(about) {
  const trigger = document.getElementById("about-toggle");
  const dialog = document.getElementById("about-panel");
  const close = document.getElementById("about-close");
  trigger.textContent = about.buttonLabel;
  document.getElementById("about-title").textContent = about.title;
  close.textContent = about.closeLabel;

  for (const { heading, body } of about.sections) {
    const section = textNode("section");
    section.className = "about-section";
    section.append(textNode("h3", heading));
    section.append(...copyParagraphs(body));
    document.getElementById("about-sections").append(section);
  }

  trigger.addEventListener("click", () => {
    dialog.showModal();
    trigger.setAttribute("aria-expanded", "true");
    close.focus();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus();
  });
  trigger.hidden = false;
}

// Open the drawer independently of Leaflet and the map's data files.
pageConfig.then(config => {
  if (config.usageGuide) buildUsageGuide(config.usageGuide);
  if (config.aboutPanel) buildAboutPanel(config.aboutPanel);
}).catch(() => {
  // The map's startup handler reports a config fetch error.
});
