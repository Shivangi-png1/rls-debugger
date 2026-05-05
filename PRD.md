# RLS Debugger — Product Requirements Document

**Status:** Draft  
**Date:** 2026-05-05  
**Author:** Shivangi Saxena

---

## 1. Problem Statement

Row Level Security (RLS) is Supabase's primary mechanism for securing data at the database layer. It is also the most consistent source of developer pain in the Supabase ecosystem.

### The Core Problem

When an RLS policy fails, Postgres returns a single, opaque message: `new row violates row-level security policy`. There is no indication of which policy failed, why it failed, what role was active, or what the expected behavior was. Developers are left to reason backward from a permission denial with no feedback loop.

This leads to:

- **Hours of wasted debugging time.** Engineers disable RLS entirely ("just to test") and forget to re-enable it, creating silent security holes.
- **Cargo-cult policy writing.** Developers copy-paste policies from docs or Stack Overflow without understanding them, leading to policies that are either too permissive or too restrictive in subtle ways.
- **Support ticket floods.** RLS policy issues are consistently among the top support categories for Supabase — often for bugs that could be caught in seconds with the right tooling.
- **Loss of confidence in RLS.** Teams that get burned by RLS bugs once often avoid it in the future, relying on application-layer guards instead — a weaker and more fragile security model.

### Why Now

LLMs are now capable enough to parse and reason about Postgres RLS policy syntax, understand role/JWT context, and produce corrected policies with explanations — in real time. A lightweight, AI-powered debugger can close this feedback loop instantly, without requiring Supabase to ship a major feature.

---

## 2. Target Personas

### Persona 1: The Solo Developer

**Profile:** Building a SaaS or consumer app alone, using Supabase as their full backend. Postgres fluency ranges from beginner to intermediate.

**Pain:** Hits an RLS wall mid-feature. Spends 2–4 hours reading docs, toggling policies on/off, inspecting JWT claims manually. May give up and use service role keys everywhere, bypassing RLS entirely.

**What they need:** Fast, plain-English diagnosis. A corrected policy they can paste in and trust. Test queries to confirm the fix works.

**Success looks like:** Ship the feature the same day instead of the next day.

---

### Persona 2: The Startup CTO

**Profile:** Managing a team of 2–5 engineers on Supabase. Strong technical background but not always in the weeds of each policy. Responsible for security posture and developer velocity.

**Pain:** Junior engineers introduce overly permissive or broken RLS policies. Code review doesn't catch logic errors in SQL policies. Post-incident root cause analysis is painful.

**What they need:** A way to audit policies for correctness, simulate policy behavior against specific roles and queries, and onboard new engineers to RLS concepts quickly.

**Success looks like:** Zero RLS-related production incidents. Engineers self-serve policy fixes without escalating.

---

### Persona 3: The Supabase Developer Advocate / Support Engineer

**Profile:** Internal Supabase team member answering questions on Discord, GitHub, and support tickets. Sees the same RLS failure patterns hundreds of times.

**Pain:** Diagnosing user-reported RLS issues requires asking for policy snippets, JWT contents, and query context — a slow, back-and-forth process. Most issues are variations of the same 10 root causes.

**What they need:** A shareable tool they can link users to for self-service diagnosis. A reference they can point to when a bug is caused by a common pattern (e.g., missing `auth.uid()` coercion, wrong schema qualification).

**Success looks like:** First-contact resolution rate for RLS tickets improves significantly. Advocates spend time on novel problems, not repetitive debugging.

---

## 3. Success Metrics

### Primary Metric

**Time to fix an RLS policy failure**  
- Baseline: 2+ hours (estimated from community anecdote and support ticket patterns)  
- Target: Under 5 minutes for issues where the policy, query, and role are known

### Secondary Metrics

| Metric | Baseline | Target | Measurement Method |
|---|---|---|---|
| Support ticket volume for RLS issues | Current Supabase support volume | 30% reduction | Supabase internal tracking |
| Developer confidence with RLS (survey) | ~3/10 (estimated) | 7/10+ | Post-debug satisfaction survey |
| Policy fix acceptance rate | N/A | >80% of suggested fixes accepted without modification | User feedback / edit tracking |
| Return usage within 30 days | N/A | >50% of users who debugged once return | Session analytics |

### Anti-metrics (things we must not optimize toward)

- **Raw session length** — longer sessions mean the tool is failing, not succeeding.
- **Number of AI calls per session** — more calls means the first answer was wrong.

---

## 4. Feature Prioritization

### P0 — Must ship for MVP

These features are required for the tool to be useful at all.

| Feature | Rationale |
|---|---|
| **Policy + query + role input** | Core input surface. Without all three, diagnosis is impossible. |
| **Plain-English explanation of failure** | The single biggest gap today. Postgres gives nothing; we give everything. |
| **Root cause identification** | Categorizes the failure class (e.g., missing `auth.uid()`, wrong table qualifier, role mismatch). Required for trust. |
| **Corrected policy with diff** | The payoff. Users don't just want to understand the bug — they want it fixed. |
| **Suggested test queries** | Closes the feedback loop. A fix without a test is just a guess. |
| **Confidence score** | Sets honest expectations. Low confidence should prompt the user to provide more context, not blindly apply the fix. |

### P1 — High value, ship soon after MVP

| Feature | Rationale |
|---|---|
| **JWT/claims context input** | Many RLS bugs involve `auth.jwt() ->> 'role'` or custom claims. Allowing users to paste their JWT payload dramatically improves diagnosis accuracy for authenticated-context failures. |
| **Multi-table policy analysis** | Real schemas involve foreign key joins and cross-table policies. Single-table analysis misses an entire class of bugs. (See Open Questions.) |
| **Common pattern library** | Pre-built detection for the 10 most common RLS failure patterns. Reduces AI cost and latency for frequent cases. |
| **Policy linter (without a failing query)** | Proactive audit of a policy before it causes an incident. Flags obvious issues: no `USING` clause, `true` returns, missing role qualifiers. |

### P2 — Meaningful but deferrable

| Feature | Rationale |
|---|---|
| **Policy simulation mode** | Allows testing a policy against a set of hypothetical users/rows without a real database. Powerful for onboarding and policy design. Requires significant additional scope. |
| **Team policy library** | Save and share policies across a team. Requires auth, storage, and a collaboration model — scope creep risk for early stage. |
| **Supabase CLI plugin (`supabase rls debug`)** | High-value for power users and CI. Requires coordination with Supabase CLI team and adds a dependency on their release cycle. |
| **Native dashboard integration** | The end state — debugging inline in the Supabase UI. Requires Supabase partnership and access to their platform codebase. High leverage, long timeline. |
| **Historical debug sessions** | Review past debug sessions for patterns or regression detection. Requires user accounts and session storage. |

---

## 5. How This Scales as a Real Supabase Product

The current tool is a standalone web app. The path to becoming a first-class Supabase product runs through progressively tighter platform integration.

### Stage 1: Standalone Tool (Now)

An independent web app users link to when they hit RLS issues. Zero integration required. Value is immediate and self-contained.

**Constraint:** Users must manually copy-paste their policy, query, and role. No live database context. Diagnosis is limited to what the user provides.

---

### Stage 2: Supabase CLI Plugin

```bash
supabase rls debug --query "select * from posts" --role authenticated
```

The CLI can pull the schema and policies directly from the local Supabase dev instance, eliminating manual copy-paste. This is the first real integration point and the fastest path to power-user adoption.

**What's needed:** Supabase CLI plugin API, schema introspection, local policy export.

---

### Stage 3: Real Query Execution Against Live Database

Rather than simulating policy logic, the tool executes the failing query against the user's actual database in the context of the specified role. This eliminates an entire class of false diagnoses caused by missing context (e.g., actual JWT claims, row values, trigger side effects).

**What's needed:** Supabase project connection (via `SUPABASE_URL` + `SERVICE_ROLE_KEY`), sandboxed query execution with role-switching (`SET LOCAL role`), read-only mode by default.

**Privacy consideration:** Requires explicit user opt-in, clear data handling disclosure, and no logging of query results. See Open Questions.

---

### Stage 4: Policy Simulation Mode

A sandboxed environment where users can define a schema, seed sample rows, specify a JWT context, and run queries against simulated policies — without touching a real database. This makes RLS testable in CI and shareable across teams.

**What's needed:** Embedded Postgres (e.g., PGlite via Wasm) or a sandboxed Supabase project per session. Policy simulation engine that respects all Postgres RLS semantics.

---

### Stage 5: Native Supabase Dashboard Integration

RLS debug surfaces inline in the policy editor. When a policy is saved, a lint check runs automatically. When an API error with a policy-related code is returned, a "Debug this error" button appears in the Supabase logs view.

**What's needed:** Supabase partnership, access to dashboard extension points, and native integration with the existing policy editor UI. This is a partnership conversation, not an engineering decision.

---

### Stage 6: Team Policy Library + Supabase Compliance Layer

Policies are versioned, searchable, and annotated with debug history. Teams can flag policies that have previously caused incidents. The library integrates with Supabase's role/permission model so only authorized team members can modify production policies.

**What's needed:** User accounts (Supabase Auth), policy storage (Supabase Database), team/org model.

---

## 6. Open Questions

### Accuracy Thresholds

**Question:** What confidence level is acceptable for the tool to suggest a fix without a strong caveat? 80%? 95%?

**Stakes:** A confidently wrong fix could introduce a security regression — a policy that is more permissive than the original. This is worse than no fix.

**Current thinking:** Display confidence score prominently. Below 70%, require the user to provide additional context (JWT payload, schema) before showing a suggested fix. Never present a fix as "correct" — always "suggested."

---

### Multi-table Policy Handling

**Question:** RLS policies on table A often reference table B (e.g., `EXISTS (SELECT 1 FROM memberships WHERE ...)`). How should the tool handle cross-table context when only one policy is provided?

**Options:**
1. Require users to provide all referenced table policies (friction, but accurate)
2. Infer intent from the SQL and flag that cross-table analysis is incomplete (lower friction, lower accuracy)
3. Block diagnosis for policies with cross-table references until Stage 3 (live execution)

**Current thinking:** Option 2 for MVP, with a clear "incomplete analysis" warning and a call to action to provide related policies.

---

### Pricing Model

**Question:** Is this a free tool, a freemium product, or a paid add-on to Supabase's existing plans?

**Considerations:**
- Free increases adoption and positions this as infrastructure, not a premium feature
- Freemium (e.g., 10 free debugs/month, unlimited for Pro) creates a monetization path without gating the core value
- Native Supabase integration could fold this into existing plan tiers

**Current thinking:** Free for standalone tool while building adoption. Revisit pricing when native dashboard integration is on the table.

---

### Data Privacy of User Schemas

**Question:** When users paste their RLS policies and queries, they are sharing their schema and (potentially) data access patterns. What are the obligations around storing, logging, or training on this data?

**Non-negotiables:**
- No logging of user-submitted policies or queries beyond the current session
- No use of submitted data for model training without explicit opt-in
- Clear, human-readable privacy disclosure before first use
- For Stage 3 (live query execution): additional consent flow, no result logging, read-only access by default

---

### Integration with Supabase's Existing Policy Editor

**Question:** Supabase already has a policy editor in the dashboard. Should this tool complement it, integrate with it, or eventually replace the debug experience within it?

**Current thinking:** Complement for now — the policy editor handles creation and management; this tool handles diagnosis. In Stage 5, the experiences merge. Avoid duplicating the editor's functionality (e.g., don't build a full policy creation UI).

---

*This document is a living artifact. Sections will be updated as product decisions are made and user feedback is gathered.*
