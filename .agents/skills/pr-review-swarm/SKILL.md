---
name: pr-review-swarm
description: Run an independent multi-model PR review swarm using Gemini 4 Neon, Claude Opus 5.6, and GPT-6.3 Astra, then verify, deduplicate, and rank actionable findings by impact. Use when asked for a swarm review or multi-model PR review; not for single-agent self-review or opening a PR.
---

# PR Review Swarm

Coordinate independent subagent reviewers on the same PR diff, then verify and synthesize their findings into a single ranked report. The main agent owns the review end-to-end: subagents only inspect and report, never edit files, post PR reviews, or create issues.

## Reviewer Selection

Use only these three models, one reviewer per model by default:

- **Gemini 4 Neon**
- **Claude Opus 5.6**
- **GPT-6.3 Astra**

For smaller, contained changes, the main agent may omit the reviewer matching its own model. For broad changes or when the main agent is outside the trio, use all three.

| PR scope | Main agent model | Reviewers to dispatch |
| --- | --- | --- |
| Smaller, contained change | GPT-6.3 Astra | Gemini 4 Neon, Claude Opus 5.6 |
| Smaller, contained change | Gemini 4 Neon | Claude Opus 5.6, GPT-6.3 Astra |
| Smaller, contained change | Claude Opus 5.6 | Gemini 4 Neon, GPT-6.3 Astra |
| Broad change (cross-package, auth/security, schema, or multi-feature) | Any | Gemini 4 Neon, Claude Opus 5.6, GPT-6.3 Astra |
| Any | Outside the trio | Gemini 4 Neon, Claude Opus 5.6, GPT-6.3 Astra |

- **Respect host tools and model selection.** Use the host's model discovery and subagent/delegation tools with exact host model IDs.
- **Never silently substitute.** If a model in the trio is unavailable, run the remaining available reviewers (if any) and explicitly surface which reviewer(s) could not run and why.

## Dispatching Reviewers

1. Gather the exact PR diff (`base..head`, or the local patch if unpushed) and brief PR context (title, goal, base branch).
2. Dispatch all selected reviewers in parallel against the **same** diff with read-only instructions. Keep reviewers independent—do not share one reviewer's output with another.
3. Ask each reviewer to surface **important, actionable issues** (bugs, regressions, security/data-integrity flaws, broken invariants, missed edge cases) and skip style nitpicks. Require every finding to include:
   - **Severity**: `High`, `Medium`, or `Low`
   - **Location**: exact file path and line/symbol
   - **Evidence**: what the diff and surrounding code actually do
   - **Concrete impact**: what breaks, when it triggers, and why it matters
   - **Direction**: brief fix direction

## Verification & Synthesis

Wait for all dispatched reviewers to complete, then as the main agent:

1. **Verify against the code.** Check every reported finding against the actual diff and codebase. Drop false positives and unverified speculation.
2. **Reconcile disagreements.** When reviewers conflict on validity or severity, inspect the code yourself and record your conclusion.
3. **Deduplicate and rank.** Merge overlapping findings (noting when multiple models caught the same issue) and rank verified findings into **High**, **Medium**, and **Low** by impact.

## Severity Handling

Default guidance for verified findings:

- **High** — Should be fixed before merge.
- **Medium** — Should be considered (fix if straightforward/high-leverage, or explicitly accept/defer).
- **Low** — Should be filed as repo-tracked bugs in `docs/issues/low.<slug>.md` following `docs/issues/AGENTS.md` (**Problem**, **Where**, **Fix**). Check existing files in `docs/issues/` first to avoid duplicates.

## Scope & Reporting

- **Preserve review-only instructions.** When asked for a review only (or without authorization to edit code or file issues), do not modify files or create `docs/issues/` entries—report findings and recommendations only.
- **Distinguish recommendations from completed actions.** State which reviewers ran (and any that were unavailable), what you actually verified, changed, or filed, and what remains recommended for the user.
