---
id: customer_installation
name: Customer installation lifecycle
applies_to:
- container:workbench_cli
- container:commercial_browser
- flow:install_open_source_forge
- flow:install_open_source_forge/step:website
- flow:install_open_source_forge/step:download
- flow:install_open_source_forge/step:install
- flow:install_open_source_forge/step:dashboard
statement: Install Forge from one website command without customer-managed Python or wheel
  files, and support safe upgrade and uninstall.
acceptance_criteria:
- id: customer_install_lifecycle
  description: A native platform bundle includes its interpreter, dependencies, dashboard
    and skills; a checksum-verified website install creates the user-local forge and forge-model
    commands with shared active-runtime protection, upgrade verifies a staged runtime before
    switching, failures retain the working release, and uninstall preserves project files,
    agent skills, credentials and remote state.
  verification:
    required:
    - type: system.happy
      environment: live
- id: github_pages_installation
  description: The public website is served entirely as static files under a root or repository
    base path; direct links and refreshes work, pricing and identity pages are absent, and
    install and upgrade use verified public release assets including signed HTTPS redirects.
  verification:
    required:
    - type: system.happy
      environment: live
    additional:
    - type: distribution.public_origin
      environment: live
      dependencies:
      - external_system:github_releases
---
