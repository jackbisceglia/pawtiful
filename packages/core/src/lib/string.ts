import { Schema } from "effect";

export type StringPart = Schema.Schema.Type<typeof StringPart>;
export const StringPart = Schema.NullishOr(Schema.String);

const isStringPart = Schema.is(Schema.String);

const createBuilder = (parts: readonly string[]) => {
  const addParts = (...nextParts: readonly string[]) =>
    nextParts.length === 0 ? builder : createBuilder([...parts, ...nextParts]);
  const addPartsNullable = (...nextParts: readonly StringPart[]) => {
    const presentParts = nextParts.filter(isStringPart);

    return presentParts.length === 0
      ? builder
      : createBuilder([...parts, ...presentParts]);
  };
  const addPartsIf = (condition: boolean, ...nextParts: readonly string[]) =>
    condition ? addParts(...nextParts) : builder;

  const builder = {
    add: (part: string) => addParts(part),
    addNullable: (part: StringPart) => addPartsNullable(part),
    addIf: (condition: boolean, part: string) => addPartsIf(condition, part),
    addParts,
    addPartsNullable,
    addPartsIf,
    make: (delimiter = " ") => parts.join(delimiter),
  };

  return builder;
};

export const StringParts = (...parts: readonly string[]) =>
  createBuilder([...parts]);
