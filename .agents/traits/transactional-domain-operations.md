---
name: transactional-domain-operations
subject: Independently callable methods whose correctness depends on multiple
  database statements sharing a transaction.
requirement: Establish the transaction inside the method, even if current
  callers already open one.
applicability: A single CRUD statement needs no explicit transaction. Private
  helpers used only within a transaction may rely on that transaction.
purpose: Keep domain operations safe both when called directly and when composed
  into a larger transaction.
---
