---
name: publish-requested-pr-updates
subject: Follow-up changes to an existing pull request the user has asked the
  agent to maintain.
requirement: After validating requested edits, commit and push them to the
  relevant pull request branch and verify the remote head. Keep dependent pull
  requests current when their base changes. Report blockers explicitly if edits
  remain local.
applicability: Only for already authorized PR work. Respect requests to keep
  changes local, exclude unrelated edits, and do not merge without permission.
purpose: Keep the reviewable pull request in sync with approved changes without
  repeated reminders to push.
---
