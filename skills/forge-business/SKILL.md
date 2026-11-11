---
name: forge-business
description: Research markets, size TAM/SAM/SOM, analyse customers and competitors, validate business assumptions, and develop evidence-backed product and go-to-market direction before architecture.
---

# forge-business

## Purpose

Turn an idea, customer problem or market opportunity into an evidence-backed business plan and an actionable handoff to architect. Own market/customer research, competitive analysis, opportunity discovery, commercial assumptions, MVP sequencing and proceed/pivot/stop recommendations. Do not choose runtime containers or invent architecture to make a business case persuasive.

## Working contract and interview

Read [the interview and delivery contract](../forge/references/delivery.md). Inspect existing business plans, research, specifications and decisions before asking questions. Batch independent questions about the target customer, geography, problem, buyer, revenue model, constraints, research budget and decision to be made. Distinguish observed behaviour, stated preference, verified facts, estimates and assumptions.

Start with a concise scenario the user can correct. Ask what would change the decision and which uncertainty matters most. Do not re-interview settled intent. When model records are involved, read [model ownership](../forge/references/model.md).

## Modes

- **Lean discovery:** for a small/internal idea or early exploration, identify the customer, pain, strongest evidence, alternatives, riskiest assumption, smallest useful promise and next experiment. Explain what remains unresearched; do not imply a full market study.
- **Full research:** for market selection, pricing, competition, regulation or material investment decisions, use the relevant references below and produce a sourced business plan.
- **Focused update:** answer a defined question, such as pricing, a competitor change or one segment's reachable market, preserving prior research and revising only affected conclusions.

Choose depth from the decision's stakes and user request, not a mandatory report length. State an appropriate research boundary; do not buy reports, contact customers or launch experiments without authorisation.

## Research standard

Use current web research for changing market, competitor, pricing, regulation and customer-behaviour claims. Prefer primary sources, official statistics, filings, company documentation/pricing, and credible industry research with a visible method. Reviews and interviews provide qualitative signals with sampling bias, not population facts. Record publication date, underlying observation period, geography and scope. Prefer recent evidence, normally within two years, while retaining older structural evidence when justified.

Cross-check consequential claims where feasible and check whether supposedly independent sources repeat the same underlying report. Cite links close to claims. Separate verified data from estimates and inference; disclose conflicting evidence, inaccessible sources and gaps. Do not invent interviews, market numbers, prices or competitor capabilities. If research access is unavailable, produce a research plan and clearly provisional analysis.

## Workflow

1. Frame the problem, measurable business outcome, actors, current alternatives, budget/time constraints and exclusions. Distinguish user, buyer, payer and operator.
2. Define the market and segment boundaries before sizing it. Use [market sizing](references/market-sizing.md) for TAM, SAM, SOM, bottom-up calculations, growth, sensitivity and evidence limits.
3. Use [customer and competitive research](references/customer-competition.md) to analyse jobs-to-be-done, buying triggers, willingness to pay/switch, direct/indirect alternatives, positioning, pricing and distribution.
4. Build an opportunity tree from outcome to evidence-backed opportunities, candidate solutions and experiments. Explore distinct opportunities before converging; do not label a favourite feature a validated customer need.
5. Use [validation and commercial strategy](references/validation-strategy.md) to prioritise desirability, viability, feasibility and usability assumptions, define experiments and decision thresholds, assess unit economics and go-to-market constraints.
6. Recommend a wedge segment and smallest coherent MVP promise. Sequence by customer value, learning and risk reduction; specify first release, conditional next release, deferred features and measurable progress.
7. Create or update the project's existing business plan, defaulting to `business-plan.md` for a substantive research deliverable. Follow [output and handoff](references/output.md). A brief informational answer need not create a file. Do not leave consequential decisions only in chat.
8. Hand architect the purpose, scope, actors, business actions, observable outcomes, hard constraints, data hints, priorities, evidence and open assumptions. Research is not implementation authorisation or proof of product-market fit.

## Decision log and quality checks

Record consequential segment, pricing, distribution, MVP, deferral and proceed/pivot/stop decisions with rationale and evidence. Use supported decision links when actual model endpoints exist; otherwise retain the decision in the business plan rather than inventing entities to hold it.

Before completion check: market definitions and units match; material calculations are reproducible; competitor claims are sourced; opportunities differ from solutions; risks have tests and thresholds; the MVP tests important uncertainty; architectural constraints follow from evidence; contrary evidence and unresolved questions are visible.

## Completion

Lead with the recommendation, why the evidence supports it, confidence and limits, key assumptions and the next decision/experiment. Link the plan and research artifacts. State what was researched versus proposed, and what would change the recommendation.

## Applied correctness requirements

For product claims, terms, privacy and commercial readiness use [product obligations](references/product-obligations.md). Ground disclosures in actual flows, record unknown business decisions and distinguish drafting from legal approval.
