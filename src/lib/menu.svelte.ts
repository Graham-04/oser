import { mount } from "svelte";
import Dropdown, { type Option } from "../components/Dropdown.svelte";

// The same dropdown, for code that builds its page without Svelte.
export function mountDropdown<T extends string | number>(
  target: HTMLElement,
  props: {
    label: string;
    options?: Option<T>[];
    value?: T;
    search?: boolean;
    align?: "start" | "end";
  },
) {
  let options = $state.raw(props.options ?? []);
  let value = $state.raw(props.value ?? props.options?.[0]?.value);
  const menu = {
    target,
    onchange: undefined as ((value: T) => void) | undefined,
    get options() {
      return options;
    },
    set options(next) {
      options = next;
    },
    get value() {
      return value as T;
    },
    // Setting the value only shows it. Choosing one also reports the change.
    set value(next) {
      value = next;
    },
    get text() {
      return options.find((option) => option.value === value)?.label ?? "";
    },
    choose(next: T) {
      value = next;
      menu.onchange?.(next);
    },
  };
  mount(Dropdown<T>, {
    target,
    props: {
      label: props.label,
      search: props.search,
      align: props.align,
      get options() {
        return options;
      },
      get value() {
        return value;
      },
      onchange: menu.choose,
    },
  });
  return menu;
}
