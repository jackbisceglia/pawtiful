---
name: page-owned-query-subscriptions
subject: Page-specific reads in applications with persistent shared components.
requirement: Declare a page-specific query on the pages or components that need
  its data. Avoid subscribing in a persistent mutation handler or shell and
  excluding unrelated routes by name. Keep genuinely shared reads and long-lived
  mutations at their common owner.
purpose: Let pages choose their own loading policy without making unrelated
  features aware of the route list.
---
