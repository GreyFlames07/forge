# Cross-product contracts

Versioned communication specifications shared by the CLI, dashboard and commercial service.

- `execution/`: local script configuration and optional result/evidence formats.
- `licensing/`: entitlement payloads, activation/refresh interfaces and verification test vectors.

Architecture/model schemas have one source of truth in `packages/model/schemas/`; reference them rather than copying them here. Product implementations consume or generate types from the canonical specifications. The CLI and dashboard validate execution evidence against these schemas.
