---
name: shared-query-rendering-policy
subject: Multiple views that apply the same fallback policy to query results.
requirement: Keep the shared decision about when to show previous data, loading,
  or an error in one place when it requires combining multiple operations. Avoid
  repeating a non-obvious result pipeline in each view.
purpose: Let readers understand the view without having to reconstruct how
  several operations handle stale data.
---
