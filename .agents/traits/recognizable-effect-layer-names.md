---
name: recognizable-effect-layer-names
subject: Names bound to Effect Layer values in application code and tests.
requirement: Give standalone Layer values a descriptive PascalCase name ending
  in Layer, including local bindings. A qualified member such as Service.layer
  already identifies the value as a Layer.
purpose: Let readers recognize dependency wiring at the call site without
  inspecting definitions or inferred types.
---
In Layer.provide([ViteConfigProviderLayer, BrowserHttpClientLayer]), both names identify Layers. A name such as transport could also refer to an HTTP client or a request function.