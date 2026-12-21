---
id: freshness_propagation
name: Freshness Propagation
statement: Flag downstream review when upstream changes are newer than its update or review.
acceptance_criteria:
- id: upstream_review
  description: Follow transitive upstream dependencies and compare timezone-aware update times;
    later downstream edits do not count as reviews and unknown dates are never fabricated.
  verification:
    required:
    - type: unit.happy
      environment: isolated
---
