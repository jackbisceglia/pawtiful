---
name: group-dependent-optional-fields
subject: Effect schemas for nullable API data whose fields are always present or
  absent together.
requirement: Model the group as one Schema.OptionFromNullOr containing a struct
  with required fields. Keep independently optional fields separate.
purpose: Prevent partially populated states while representing an absent group
  as null in JSON.
---
