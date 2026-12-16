---
name: effect-fn-transforms
subject: Operators applied to the result of an Effect.fn function.
requirement: Pass operators that apply to the whole call as trailing arguments
  to Effect.fn. Flag a pipe on the final yielded operation when its operators
  belong to the whole function, including shared error recovery. Keep an
  operator local when it targets one step, depends on a local binding or moving
  it would change which failures are handled or when work runs.
purpose: Keep the generator focused on the steps of the operation and make
  function-wide policies visible together.
---
When every database failure in a handler becomes a defect, pass Effect.catchTags(infrastructureDefects) after the generator. If only the last lookup may recover from a missing record, keep that recovery on the lookup.