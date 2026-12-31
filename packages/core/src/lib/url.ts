import { Option, Schema } from "effect";

// Reject parts that URL.origin would silently discard.
export const ServiceOrigin = Schema.String.check(
  Schema.isPattern(/^https?:\/\/[^\s\\/@?#]+\/?$/i, {
    message: "Expected an HTTP or HTTPS origin",
  }),
).pipe(Schema.decodeTo(Schema.URLFromString));

const withPort = (value: URL, port: number) => {
  const url = new URL(value);

  url.port = port.toString();
  return url;
};

export const buildServiceUrl = (baseUrl: URL, port: Option.Option<number>) =>
  Option.match(port, {
    onNone: () => baseUrl.origin,
    onSome: (value) => withPort(baseUrl, value).origin,
  });
