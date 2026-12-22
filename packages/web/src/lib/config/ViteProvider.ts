import { ConfigProvider } from "effect";

export const ViteConfigProvider = ConfigProvider.layer(ConfigProvider.fromUnknown(import.meta.env));
