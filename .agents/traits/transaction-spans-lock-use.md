---
name: transaction-spans-lock-use
subject: Transactional locks protecting database statements within a method or
  its caller.
requirement: Keep locks through all statements they protect. If a caller needs a
  lock after the method returns, the caller must wrap the full operation in a
  transaction.
purpose: Prevent locks from being released before the operations that depend on
  them have finished.
---
