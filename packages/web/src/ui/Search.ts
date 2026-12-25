import { Array, String as Str } from "effect";
import { Component } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { Button } from "./Button.js";
import { Input } from "./Input.js";

/** A search term, and the messages that change it. */
export type Search<M> = {
  readonly query: string;
  readonly onQuery: (query: string) => M;
  readonly onClear: M;
};

const SearchInput = Html.ref("SearchInput", "input");

/** Moves the focus to the search field. "Clear search" needs it, because that button goes away. */
export const focusSearch = HtmlCommand.focus(SearchInput, () => Component.noop);

export const matches = (query: string, texts: readonly string[]) => {
  const needle = Str.toLowerCase(Str.trim(query));

  return needle === "" || Array.some(texts, (text) => Str.includes(Str.toLowerCase(text), needle));
};

type SearchFieldOptions<M> = Omit<Search<M>, "onClear"> & {
  readonly id: string;
  readonly label: string;
  readonly placeholder: string;
};

export const SearchField = <M>(h: Html.H<M>, { id, label, placeholder, query, onQuery }: SearchFieldOptions<M>) =>
  Input(h, { id, name: id, type: "search", "aria-label": label, placeholder, autocomplete: "off" })
    .ref(SearchInput)
    .value(query)
    .on("input", ({ value }) => onQuery(value));

type NoResultsOptions<M> = Omit<Search<M>, "onQuery"> & { readonly things: string };

export const NoResults = <M>(h: Html.H<M>, { things, query, onClear }: NoResultsOptions<M>) =>
  h.div.class("card empty").attr("role", "status").children(
    h.p.class("p muted").children(`No ${things} match “${Str.trim(query)}”.`),
    Button(h, { label: "Clear search", size: "sm", onPress: onClear }),
  );
