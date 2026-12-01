const SVG_NS = "http://www.w3.org/2000/svg";

type IconPart =
  | { readonly tag: "path"; readonly d: string }
  | { readonly tag: "circle"; readonly cx: string; readonly cy: string; readonly r: string }
  | {
      readonly tag: "rect";
      readonly x: string;
      readonly y: string;
      readonly width: string;
      readonly height: string;
      readonly rx: string;
    }
  | {
      readonly tag: "line";
      readonly x1: string;
      readonly y1: string;
      readonly x2: string;
      readonly y2: string;
    };

/**
 * Small inline subset of Lucide. The engine must stay free of the `obsidian`
 * runtime module so the Node tests can import it directly.
 */
const ICONS: Record<string, readonly IconPart[]> = {
  "file-text": [
    { tag: "path", d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" },
    { tag: "path", d: "M14 2v4a2 2 0 0 0 2 2h4" },
    { tag: "path", d: "M10 9H8" },
    { tag: "path", d: "M16 13H8" },
    { tag: "path", d: "M16 17H8" },
  ],
  "file-plus": [
    { tag: "path", d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" },
    { tag: "path", d: "M14 2v4a2 2 0 0 0 2 2h4" },
    { tag: "path", d: "M9 15h6" },
    { tag: "path", d: "M12 18v-6" },
  ],
  pencil: [
    {
      tag: "path",
      d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
    },
    { tag: "path", d: "m15 5 4 4" },
  ],
  "list-plus": [
    { tag: "path", d: "M11 12H3" },
    { tag: "path", d: "M16 6H3" },
    { tag: "path", d: "M16 18H3" },
    { tag: "path", d: "M18 9v6" },
    { tag: "path", d: "M21 12h-6" },
  ],
  check: [{ tag: "path", d: "M20 6 9 17l-5-5" }],
  x: [
    { tag: "path", d: "M18 6 6 18" },
    { tag: "path", d: "m6 6 12 12" },
  ],
  flag: [
    {
      tag: "path",
      d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z",
    },
    { tag: "line", x1: "4", y1: "22", x2: "4", y2: "15" },
  ],
  target: [
    { tag: "circle", cx: "12", cy: "12", r: "10" },
    { tag: "circle", cx: "12", cy: "12", r: "6" },
    { tag: "circle", cx: "12", cy: "12", r: "2" },
  ],
  "refresh-cw": [
    { tag: "path", d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" },
    { tag: "path", d: "M21 3v5h-5" },
    { tag: "path", d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" },
    { tag: "path", d: "M8 16H3v5" },
  ],
  "check-square": [
    { tag: "path", d: "m9 11 3 3L22 4" },
    {
      tag: "path",
      d: "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    },
  ],
  bookmark: [
    { tag: "path", d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" },
  ],
  "layout-dashboard": [
    { tag: "rect", x: "3", y: "3", width: "7", height: "9", rx: "1" },
    { tag: "rect", x: "14", y: "3", width: "7", height: "5", rx: "1" },
    { tag: "rect", x: "14", y: "12", width: "7", height: "9", rx: "1" },
    { tag: "rect", x: "3", y: "16", width: "7", height: "5", rx: "1" },
  ],
  scissors: [
    { tag: "circle", cx: "6", cy: "6", r: "3" },
    { tag: "path", d: "M8.12 8.12 12 12" },
    { tag: "path", d: "M20 4 8.12 15.88" },
    { tag: "circle", cx: "6", cy: "18", r: "3" },
    { tag: "path", d: "M14.8 14.8 20 20" },
  ],
  circle: [{ tag: "circle", cx: "12", cy: "12", r: "10" }],
};

export function renderIcon(parent: HTMLElement, name: string): void {
  const parts = ICONS[name] ?? ICONS.circle ?? [];

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  for (const part of parts) {
    const element = document.createElementNS(SVG_NS, part.tag);

    if (part.tag === "path") {
      element.setAttribute("d", part.d);
    } else if (part.tag === "circle") {
      element.setAttribute("cx", part.cx);
      element.setAttribute("cy", part.cy);
      element.setAttribute("r", part.r);
    } else if (part.tag === "rect") {
      element.setAttribute("x", part.x);
      element.setAttribute("y", part.y);
      element.setAttribute("width", part.width);
      element.setAttribute("height", part.height);
      element.setAttribute("rx", part.rx);
    } else {
      element.setAttribute("x1", part.x1);
      element.setAttribute("y1", part.y1);
      element.setAttribute("x2", part.x2);
      element.setAttribute("y2", part.y2);
    }

    svg.appendChild(element);
  }

  parent.appendChild(svg);
}
