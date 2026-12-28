---
name: shared-generated-client-per-api
subject: Generated, typed HTTP clients used by queries and commands.
requirement: Provide one shared client per API.
applicability: When queries or commands are backed by a generated, typed HTTP client.
purpose: Avoid redundant client instances and give consumers a consistent client
  for each API.
---
