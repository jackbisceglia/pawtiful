---
name: transactional-locks
subject: Service operations that acquire a database row lock to protect a later
  statement.
requirement: Keep the lock and every dependent statement in the same
  transaction. When the operation can be called independently, establish the
  transaction inside it even if current callers already open one. If a caller
  must retain the lock after the operation returns, the caller must enclose the
  full sequence in a transaction.
purpose: Prevent a lock from expiring before the work it protects.
---
