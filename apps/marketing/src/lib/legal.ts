export const LEGAL_VERSION = "open-source-draft";
export const LEGAL_OPERATOR = "Forge maintainers";
export const legalPages = {
  terms: {
    first: "Using Forge",
    second: "",
    intro:
      "Forge runs on your infrastructure without a Forge account or subscription.",
    rows: [
      [
        "Software licence",
        "Forge is distributed under the MIT licence. See LICENSE in the repository and release package for the full permission and warranty terms. Third-party components retain their own licences.",
      ],
      [
        "Your work",
        "You retain your code, models, scripts and verification evidence. Review generated changes and protect your credentials and backups.",
      ],
      [
        "Third-party services",
        "Your coding agents, CI, GitHub and infrastructure providers have their own terms and costs. Forge does not grant access to those services.",
      ],
      [
        "Verification",
        "Model declarations do not certify software correctness or security. Test results describe only the source and environment actually exercised.",
      ],
    ],
  },
  privacy: {
    first: "Privacy and Local Data",
    second: "",
    intro: "Forge has no account, billing or installation-activation service.",
    rows: [
      [
        "Project data",
        "The local dashboard reads your selected repository. Model files, runtime history and evidence remain on infrastructure you control.",
      ],
      [
        "Website and downloads",
        "The website host can receive standard request information such as IP address, requested path and browser headers. Retention depends on the actual hosting configuration.",
      ],
      [
        "Browser storage",
        "The website stores preferences such as theme. It does not store Forge account sessions.",
      ],
      [
        "Integrations",
        "Connecting a coding agent, GitHub or cloud provider sends data to that provider under its own terms. Configure only services you authorise.",
      ],
      [
        "Uninstall",
        "Uninstall removes the managed application while preserving your projects and locally stored data. Remove that data separately when you choose.",
      ],
    ],
  },
};
// @forge:code
// id: commercial_legal_disclosures
// name: Open Source Use and Privacy
// description: Explain repository licensing, customer-owned data and public download request boundaries
//   without account or billing services.
// component: component:commercial_site
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This record renders fixed or caller-supplied presentation without a validation or
//       rejection contract. Content/semantics are tested; access decisions and invalid-domain input
//       belong to callers.
//     owner: Forge maintainers
//     review_condition: The record gains input validation, permission logic, external I/O or a failure
//       branch.
// @forge:end
