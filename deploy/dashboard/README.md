# Local architecture viewer

Installed users run `forge launch`. Developers run `make cli-install`,
`npm --prefix apps/dashboard ci` and `make dashboard-dev`.

Forge binds its read-only server to `127.0.0.1`. It serves the configured repository's model
and bundled UI, with no hosted backend, remote project connector, authentication service,
workers, execution controls or runtime results. No deployment target is needed.
