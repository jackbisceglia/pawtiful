---
name: transactional-domain-operations
subject: Functions whose correctness depends on multiple database statements
  sharing a transaction.
requirement: When a function relies on multiple statements sharing a
  transaction, establish it locally, even when callers already provide one.
  Hold each lock through the work it protects. Include every dependent
  statement, including writes delegated to other services. If the caller needs
  a lock beyond the function’s return, its transaction must cover that work
  too.
applicability: A single atomic statement needs no extra wrapper. A WITH
  statement containing multiple writes is one statement.
purpose: Prevent partial writes and premature lock release when composing
  operations.
---

SELECT FOR UPDATE followed by DELETE needs a local transaction even if every
caller already opens one. Without it the lock expires after the SELECT.
An insert built with a data-modifying CTE executes as one atomic statement.
