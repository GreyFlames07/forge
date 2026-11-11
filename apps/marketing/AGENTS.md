# Marketing UI conventions

- Use Title Case for all calls to action: buttons, action links, navigation actions, confirmation actions and their accessible labels. Examples: “Get Started”, “Manage Billing”, “Create Project”, “Sign In” and “Continue to Checkout”.
- Keep short articles, conjunctions and prepositions lowercase inside labels (for example “to”, “and”, “with”), except verb particles such as “Sign In”. Preserve acronyms and brand names such as CLI, API, GitHub and Forge.
- Write the intended casing in the source text; do not use CSS text-transform to disguise sentence-case labels.
- Keep explanatory body copy in sentence case. Maintain the existing editorial visual style and responsive layouts.

- Account overview pages use a full-width heading/action row followed by aligned content sections. Keep actions with their related content; do not place unrelated actions in implicit grid rows. Use shrinkable grid tracks and wrap long labels. Verify account, workspace, billing and CLI approval layouts at phone, tablet and desktop widths after shared layout changes.

- Use the shared `ui/select.tsx` control for dropdowns so triggers and open menus follow the light/dark theme. Keep form controls and adjacent action buttons at a consistent 44px minimum height.
