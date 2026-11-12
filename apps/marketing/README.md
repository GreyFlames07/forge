# Forge marketing

React/TypeScript marketing website with a Supabase account integration and server-side Stripe billing integration. Provider configuration and live sandbox acceptance are still required; there is no deployed commercial authority yet.

Accounts own subscriptions and CLI installation access directly. Historical workspace tables are retained but have no active account or project routes.

- `npm run dev -- --port 4173 --strictPort`: local browser app; `/api` proxies to port 4175.
- `npm run server`: commercial API/worker and built SPA, requires server environment.
- `npm run db:migrate`: private commercial schema migration.
- `npm test`: browser and configuration tests; database tests require `TEST_DATABASE_URL`.
- `npm run test:integration`: full suite against disposable Docker Postgres, with provider test doubles.
- `npm run build`: browser production build and server/browser type-check.

See [account/billing setup](docs/accounts-billing.md), [architecture](docs/architecture.md), and [.env.example](.env.example). The support form remains a prototype and does not deliver messages. No customer repository, model, deployment credential or operational evidence is read by this website. Model-page examples are local illustrations, independent of customer/example repositories.

Public legal terms, tax/refund policies, hosting, SMTP and provider acceptance must be approved/configured before live launch. No prices are hardcoded as an approved offer: the UI fetches configured Stripe prices. Account export/deletion and the CLI licensing authority remain separate work.

The editorial design skill is versioned in `design/SKILL.md`.
