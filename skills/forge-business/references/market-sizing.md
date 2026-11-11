# Market sizing and trajectory

## Define the market first

Specify customer unit (person, seat, organisation, site or transaction), use case, geography, time horizon, currency, revenue model and segment boundaries. Distinguish market spend, customer counts, transaction value and vendor revenue. Never multiply a transaction-value market by subscription pricing or add overlapping segments.

- **TAM:** annual revenue opportunity if all eligible demand for the defined offering were served; not every adjacent industry's spending.
- **SAM:** the portion serviceable under the actual product, geographic, regulatory, language, integration and delivery constraints.
- **SOM:** revenue plausibly obtainable over an explicit horizon given acquisition channels, sales/delivery capacity, conversion, adoption and retention. It is not an arbitrary percentage of TAM.

For an internal product, prioritise reachable users, addressable costs, time saved and adoption; do not force a subscription market model onto it.

## Bottom-up method

1. Estimate eligible units by segment using authoritative counts or a justified sample. Record source/date, inclusions, exclusions and deduplication. Missing counts are unknowns or explicitly labelled estimates.
2. Estimate annual revenue per unit from observed spend, verified competitor pricing or a clearly unvalidated price hypothesis. Distinguish list price from realised price; account for seats, discounts, usage and free users. Willingness to pay is not proved by a competitor's price.
3. Calculate segment TAM = eligible units × annual revenue per unit, then sum nonoverlapping segments. For usage/transaction models, show the separate frequency/value/take-rate assumptions and avoid counting both gross volume and net revenue.
4. Build SAM by applying evidenced serviceability restrictions. Explain each filter; avoid multiplying correlated percentages as though independent.
5. Build SOM from reachable accounts/leads, qualified opportunities, conversion, sales cycle, onboarding capacity and cohort retention over the horizon. Bound acquisition by feasible channel and team capacity. Separate year-end annualised recurring revenue from revenue actually recognised during the year.

Use a top-down industry estimate as a cross-check, not a substitute for matching customer/use-case boundaries. Explain material disagreement between approaches rather than averaging incompatible figures.

## Worked arithmetic, not market evidence

Illustrative inputs only: 10,000 eligible organisations × 600 currency units/year = 6 million annual TAM. If 3,000 can actually use the initial offering, SAM = 1.8 million. If 400 qualified opportunities convert at 20%, the acquired cohort contains 80 accounts. At 90% retention after each account has completed one full year, 72 remain, representing 43,200 in retained-cohort annualised revenue, subject to capacity. This is not calendar-year-end ARR when acquisitions are spread through the year; that needs acquisition and churn timing. It does not establish full-year recognised revenue or validate those input rates. Replace every assumed input with evidence or label it explicitly.

## Uncertainty and growth

Show a low/base/high range using coherent scenarios. Maintain an assumptions table: variable, unit, source/date, value/range, confidence, rationale and sensitivity. Identify the few assumptions driving the conclusion and the fastest way to improve them. Avoid decimal precision unsupported by the evidence.

For growth, distinguish historical from forecast values and nominal growth from real/volume growth. If computing CAGR, use `(end/start)^(1/years) - 1` with matching definitions and periods. Consider saturation, substitutions, regulation, economic conditions and technology changes. A growing market does not prove a reachable profitable niche.

Output the calculation, segment table, sources, exclusions, ranges and constraints. State when credible sizing is unavailable instead of presenting a research firm's broad headline as a validated TAM. Do not extrapolate a few customer conversations to an entire population without a defensible sampling method.
