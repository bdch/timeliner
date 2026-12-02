export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

export function createChoiceButton(
  parent: HTMLElement,
  cls: string,
  label: string,
  onSelect: () => void,
): HTMLButtonElement {
  const button = parent.createEl("button", { cls, text: label });
  button.setAttribute("type", "button");
  button.addEventListener("click", onSelect);
  return button;
}

export function setChoiceState(button: HTMLButtonElement, active: boolean): void {
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("is-active", active);
}

export function createFilterSelect(
  parent: HTMLElement,
  name: string,
  label: string,
  options: readonly SelectOption[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  const wrap = parent.createEl("label", { cls: "ote-filter" });
  wrap.createSpan({ cls: "ote-filter-label", text: label });
  const select = wrap.createEl("select", { cls: "ote-filter-select" });
  select.dataset.filter = name;
  select.setAttribute("aria-label", label);
  fillSelect(select, options, value);
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

export function fillSelect(
  select: HTMLSelectElement,
  options: readonly SelectOption[],
  value: string,
): void {
  select.empty();

  for (const option of options) {
    const element = select.createEl("option", { text: option.label });
    element.value = option.value;
  }

  select.value = value;
}
