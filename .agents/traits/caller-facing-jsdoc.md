---
name: caller-facing-jsdoc
subject: Existing JSDoc on declarations in source code.
requirement: Check each comment against the exact declaration it annotates.
  A service summary must describe the service's overall responsibility.
  Flag a service summary about one error, operation or deadline even if true.
  Document side effects on the method, limits on the field and error semantics
  on the error. Remove restatements of names, signatures and validation code.
  Keep implementation rationale beside the code it explains.
applicability: Ignore absent JSDoc, license notices and tooling directives.
purpose: Make editor hovers useful at the point of use.
---

An error can explain a time boundary or ownership policy that triggers it. A summary of
the service can explain which resources it manages and for whom.
