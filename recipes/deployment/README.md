# Project-owned deployment scripts

Use `.forge/scripts/deploy/<target>.sh` as a thin adapter to the project's established provider CLI,
package command or CI entrypoint. The external caller owns invocation and reads native status.
Document explicit target, prerequisites, arguments and effects in `--help` and a source-owned
`org.forge.script` Code extension. Link the relevant container/component/flow in `relates_to`.

Do not generate a successful stub when provider configuration is missing. Keep provider credentials
and workflow configuration with their native tools, with no Forge operation manifest or result
protocol. See the [direct script guide](../../skills/forge/references/native-scripts.md).
Forge's own `deploy/local.sh` starts only its local model viewer; it is not an application-hosting recipe.
