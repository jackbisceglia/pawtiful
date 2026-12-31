import { ConfigProvider, Layer } from "effect";

import { ApiClientLayer } from "../lib/api/layer.js";

export const TestConfigLayer = ConfigProvider.layer(
  ConfigProvider.fromUnknown({
    VITE_API_URL_BASE: "https://api.example.com",
    VITE_WEB_URL_BASE: "https://staging.pawtiful.fyi",
  }),
);

export const TestApiClientLayer = ApiClientLayer.pipe(Layer.provideMerge(TestConfigLayer));
