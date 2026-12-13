# Cross-product contracts

Versioned execution specifications shared by the CLI and dashboard.

- `execution/`: local script configuration and optional result/evidence formats.
- `licensing/`: archived commercial entitlement/activation contracts and test vectors. These are not required by the open-source CLI or website.

Architecture/model schemas have one source of truth in `packages/model/schemas/`; reference them rather than copying them here. Product implementations consume or generate types from the canonical specifications. The CLI and dashboard validate execution evidence against these schemas.
