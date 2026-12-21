---
id: direct_native_scripts
from: requirement:canonical_native_entrypoints
to: component:repository_release_tools
---
Keep predictable test/deployment scripts as project-owned source interfaces. External agents and
software factories discover their arguments, prerequisites and effects through the model, inspect
help and invoke them through forge test/deploy. The test entrypoint delegates to one native check inventory;
local deployment starts only the loopback viewer. The CLI is a transparent native-script front door. There is no factory dispatcher, operation manifest,
run store or results-ingestion contract between the caller and these native tools.
