import { Option, Schema } from "effect";

// Reject parts that URL.origin would silently discard.
export const ServiceOrigin = Schema.String.check(
  Schema.isPattern(/^https?:\/\/[^\s\\/@?#]+\/?$/i, {
    message: "Expected an HTTP or HTTPS origin",
  }),
  Schema.makeFilter(
    (value: string) => URL.canParse(value) || "Invalid service URL",
  ),
);

const withPort = (value: string, port: number) => {
  const url = new URL(value);

  url.port = port.toString();
  return url;
};

export const buildServiceUrl = (baseUrl: string, port: Option.Option<number>) =>
  Option.match(port, {
    onNone: () => new URL(baseUrl).origin,
    onSome: (value) => withPort(baseUrl, value).origin,
  });
