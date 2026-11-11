---
id: create-note-delivery
type: plan
title: Create Note Delivery
status: approved
refs:
  - flow:create_note
  - entity:note
acceptance_flows:
  - create_note
depends_on: []
---

# Create Note Delivery

Deliver the complete authenticated note-creation outcome, including rejection of invalid input and durable active-note state.

```mermaid
flowchart LR
  Member[Team member] --> UI[Notes UI]
  UI --> API[Create note API]
  API --> Store[(Notes store)]
```
