import { Array, Match } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Icon } from "../ui/Icon.js";

type Kid<M> = View.Input<M>;

export const Hero = <M>(
  h: Html.H<M>,
  options: { readonly eyebrow: string; readonly title: string; readonly lead: string },
) =>
  h.header.class("docs-hero").children(
    h.p.class("eyebrow").children(options.eyebrow),
    h.h1.class("h1").children(options.title),
    h.p.class("lead").children(options.lead),
  );

export const Section = <M>(
  h: Html.H<M>,
  options: { readonly title: string; readonly description?: string | undefined },
  ...children: readonly Kid<M>[]
) =>
  h.section.class("docs-section").children(
    h.h2.class("h3").children(options.title),
    options.description !== undefined && h.p.class("desc").children(options.description),
    ...children,
  );

export type SpecimenLayout = "row" | "stack" | "grid-2" | "center";

export const Specimen = <M>(
  h: Html.H<M>,
  options: { readonly layout?: SpecimenLayout | undefined; readonly tint?: boolean | undefined },
  ...children: readonly Kid<M>[]
) =>
  h.div
    .class(
      "specimen",
      options.tint === true && "specimen--tint",
      options.layout !== undefined &&
        Match.value(options.layout).pipe(
          Match.when("center", () => "specimen--center"),
          Match.when(Match.is("row", "stack", "grid-2"), (layout) => layout),
          Match.exhaustive,
        ),
    )
    .children(...children);

export type State =
  | "default"
  | "hover"
  | "focus"
  | "active"
  | "disabled"
  | "loading"
  | "selected"
  | "error"
  | "long";

const StateLabels: Record<State, string> = {
  default: "Default",
  hover: "Hover",
  focus: "Focus-visible",
  active: "Active",
  disabled: "Disabled",
  loading: "Loading",
  selected: "Selected",
  error: "Error",
  long: "Long text",
};

export type MatrixRow<M> = {
  readonly label: string;
  readonly sub?: string | undefined;
  /** The cell for a state, or `undefined` when it doesn't apply. */
  readonly cell: (state: State) => View.Content<M> | undefined;
};

/** A rows × states table of specimens, inert so they aren't tab stops. */
export const StateMatrix = <M>(
  h: Html.H<M>,
  states: readonly State[],
  rows: readonly MatrixRow<M>[],
) =>
  h.table.class("state-grid").children(
    h.thead.children(
      h.tr.children(h.th, ...Array.map(states, (state) => h.th.key(state).children(StateLabels[state]))),
    ),
    h.tbody.children(
      Array.map(rows, (row) =>
        h.tr.key(row.label).children(
          h.td.children(row.label, row.sub !== undefined && h.small.children(row.sub)),
          ...Array.map(states, (state) =>
            h.td
              .key(state)
              .attr("inert", "")
              .children(row.cell(state) ?? h.span.class("caption").children("—")),
          ),
        ),
      ),
    ),
  );

/** A specimen's copy: the worst-case text in the "long" column, the usual text elsewhere. */
export const copyFor = (state: State, copy: { readonly usual: string; readonly long: string }) =>
  Match.value(state).pipe(
    Match.when("long", () => copy.long),
    Match.orElse(() => copy.usual),
  );

/** Pinned pointer state for a matrix cell. */
export const pinOf = (state: State) =>
  Match.value(state).pipe(
    Match.when(Match.is("hover", "focus", "active"), (pin) => pin),
    Match.orElse(() => undefined),
  );

/** A usage note: a check (or info) icon and a line of text. */
export const Note = <M>(
  h: Html.H<M>,
  icon: "check" | "info",
  ...children: readonly Kid<M>[]
) => h.li.children(Icon(h, icon), h.span.children(...children));
