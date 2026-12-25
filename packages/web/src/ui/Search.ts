import { Array, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { Button } from "./Button.js";
import { Input } from "./Input.js";

/** A search term, and the message that changes it. */
export type Search<M> = {
  readonly query: string;
  readonly onQuery: (query: string) => M;
};

export const matches = (query: string, texts: readonly string[]) => {
  const needle = Str.toLowerCase(Str.trim(query));

  return needle === "" || Array.some(texts, (text) => Str.includes(Str.toLowerCase(text), needle));
};

type SearchFieldOptions<M> = Search<M> & {
  readonly id: string;
  readonly label: string;
  readonly placeholder: string;
};

export const SearchField = <M>(h: Html.H<M>, { id, label, placeholder, query, onQuery }: SearchFieldOptions<M>) =>
  Input(h, { id, name: id, type: "search", "aria-label": label, placeholder, autocomplete: "off" })
    .value(query)
    .on("input", ({ value }) => onQuery(value));

type NoResultsOptions<M> = Search<M> & { readonly things: string };

export const NoResults = <M>(h: Html.H<M>, { things, query, onQuery }: NoResultsOptions<M>) =>
  h.div.class("card empty").attr("role", "status").children(
    h.p.class("p muted").children(`No ${things} match “${Str.trim(query)}”.`),
    Button(h, { label: "Clear search", size: "sm", onPress: onQuery("") }),
  );
