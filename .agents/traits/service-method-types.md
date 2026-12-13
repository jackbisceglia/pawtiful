---
name: service-method-types
subject: Effect layers implementing a service with separately declared methods.
requirement: 'Define one module-scoped type Service alias for the service
  interface and type each public method by indexing that alias, for example
  const get: Service["get"]. Avoid a separate type alias for each method.'
purpose: Keep method signatures tied to the service contract while minimizing
  repeated declarations.
---
`type Service = Events["Service"];`