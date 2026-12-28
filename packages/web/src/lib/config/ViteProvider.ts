import { ConfigProvider } from "effect";

export const ViteConfigProviderLayer = ConfigProvider.layer(ConfigProvider.fromUnknown(import.meta.env));
