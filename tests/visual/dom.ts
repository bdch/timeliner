interface DomElementInfo {
  cls?: string | string[];
  text?: string;
  attr?: Record<string, string>;
  title?: string;
}

/**
 * The real render code uses Obsidian's DOM helpers. The browser harness runs
 * it in plain Chromium, so this polyfill adds the same surface for the
 * helpers the timeline actually calls.
 */
export function installObsidianDom(): void {
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;

  if (typeof proto.createDiv === "function") {
    return;
  }

  proto.createEl = function (
    this: HTMLElement,
    tag: string,
    info?: DomElementInfo | string,
  ): HTMLElement {
    const element = document.createElement(tag);
    applyInfo(element, info);
    this.appendChild(element);
    return element;
  };

  proto.createDiv = function (
    this: HTMLElement,
    info?: DomElementInfo | string,
  ): HTMLDivElement {
    const element = document.createElement("div");
    applyInfo(element, info);
    this.appendChild(element);
    return element;
  };

  proto.createSpan = function (
    this: HTMLElement,
    info?: DomElementInfo | string,
  ): HTMLSpanElement {
    const element = document.createElement("span");
    applyInfo(element, info);
    this.appendChild(element);
    return element;
  };

  proto.empty = function (this: HTMLElement): void {
    this.replaceChildren();
  };

  proto.addClass = function (this: HTMLElement, ...classes: string[]): void {
    for (const value of classes) {
      for (const name of value.split(/\s+/)) {
        if (name) {
          this.classList.add(name);
        }
      }
    }
  };
}

function applyInfo(element: HTMLElement, info?: DomElementInfo | string): void {
  if (typeof info === "string") {
    element.className = info;
    return;
  }

  if (!info) {
    return;
  }

  if (info.cls) {
    element.className = Array.isArray(info.cls) ? info.cls.join(" ") : info.cls;
  }

  if (info.text) {
    element.textContent = info.text;
  }

  if (info.title) {
    element.title = info.title;
  }

  for (const [name, value] of Object.entries(info.attr ?? {})) {
    element.setAttribute(name, value);
  }
}
