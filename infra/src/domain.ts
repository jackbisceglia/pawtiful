import { Schema, String } from "effect";

const Label = Schema.String.check(
  Schema.isBetweenLength(1, 63),
  Schema.isPattern(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i),
);
const isLabel = Schema.is(Label);
const decodeLabel = Schema.decodeSync(Label);

export class Domain {
  constructor(readonly name: string) {}

  subdomain(label: string): Domain {
    const normalized = isLabel(label)
      ? label
      : decodeLabel(String.kebabCase(label));

    return new Domain(`${normalized}.${this.name}`);
  }
}

export const domain = new Domain("pawtiful.fyi");
