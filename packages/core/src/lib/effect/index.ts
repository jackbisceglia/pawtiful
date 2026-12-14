import { Array, pipe, Schema } from "effect";

/** Rejects records whose top-level `_tag` differs from `details._tag`. */
export const hasMatchingDetailsTag = Schema.makeFilter(
  (row: {
    readonly _tag: string;
    readonly details: { readonly _tag: string };
  }) => row._tag === row.details._tag || "Row tag must match details tag",
);

type TaggedMember = Schema.Top & {
  readonly Type: { readonly _tag: string };
  readonly fields: {
    readonly _tag: { readonly schema: { readonly literal: string } };
  };
};

/**
 * `Schema.Union` of tagged structs plus `.tags`, the literal `_tag` values in
 * member order. Pass `.tags` to `Schema.Literals` and Drizzle enum columns so
 * the discriminator list is declared once.
 */
export function TaggedUnion<
  const Members extends readonly [TaggedMember, ...TaggedMember[]],
>(members: Members) {
  const schema = Schema.Union(members).pipe(Schema.toTaggedUnion("_tag"));
  const tags: Array.NonEmptyArray<
    Members[number]["fields"]["_tag"]["schema"]["literal"]
  > = pipe(
    members,
    Array.map((member) => member.fields._tag.schema.literal),
  );

  return Object.assign(schema, { tags });
}
