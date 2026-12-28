---
name: retain-query-success-with-match-query-state
subject: Query views that should keep the last successful value after a failed refresh.
requirement: Use MatchQueryState to render query states while retaining the last
  successful value after a failed refresh.
purpose: Make the failed-refresh fallback explicit while preserving useful
  previously loaded data.
---
MatchQueryState wraps AsyncResult.match and handles the optional previous success only inside onFailure. This replaces the earlier approach of matching AsyncResult.value with Option.match and nesting AsyncResult.builder(result).onError(...).orElse(...) inside onNone for this use case.