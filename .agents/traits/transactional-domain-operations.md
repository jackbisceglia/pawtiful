---
name: transactional-domain-operations
subject: Functions whose correctness depends on multiple database
  statements executing within a single transaction.
requirement: Establish the transaction within the function itself,
  regardless of whether its callers already provide one.
purpose: Ensure transactional correctness is enforced locally and
  independently of how the function is called.
---
