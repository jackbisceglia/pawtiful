---
name: shared-defaults-ownership
subject: Shared configuration and the components that consume it.
requirement: Keep common defaults in shared configuration. Define
  component-specific values in the component that owns them and pass them to
  shared helpers as needed. Avoid making a defaults module enumerate its
  consumers or select behavior by their names.
purpose: Keep the settings for a component discoverable together and let new
  components reuse defaults without editing a central registry.
---
A shared Worker helper can apply compatibility settings and strict ports. The API and Web declarations each choose their own port and subdomain.