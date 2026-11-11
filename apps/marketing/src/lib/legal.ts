/** Draft identity supplied by the product owner; not confirmation of incorporation. */
export const LEGAL_VERSION = "2026-11-11-draft";
export const LEGAL_OPERATOR = "Forge Software Services Pty Ltd";
export const legalPages = {
  terms: {
    first: "Product Terms",
    second: "",
    intro: `Draft dated 11 November 2026, prepared for ${LEGAL_OPERATOR}. Operator registration, contact details and governing jurisdiction must be confirmed before commercial publication.`,
    rows: [
      [
        "Scope of these terms",
        "These terms describe use of the Forge website, account service, CLI, agent skills and customer-hosted dashboard. If you act for an organisation, you must have authority to manage its account and purchases. This draft does not establish that the proposed operator is incorporated or that commercial terms have been approved.",
      ],
      [
        "Accounts and access",
        "Keep your account details accurate, protect sign-in credentials and grant access only to people authorised to use your workspace and projects. Workspace owners manage membership and billing. Each person should use their own identity rather than share credentials.",
      ],
      [
        "Subscriptions",
        "Forge subscriptions support use across projects rather than charging for each application. Your checkout identifies the billing owner, billing interval, currency, price. Workspace access and paid operations depend on the applicable subscription and assigned permissions. Separate third-party licences continue to govern their respective components.",
      ],
      [
        "Billing and renewal",
        "Stripe processes payments. Check the amount, currency, interval and quantity before confirming checkout. Recurring subscriptions renew according to the terms displayed at checkout unless renewal is cancelled. Failed or overdue payments can affect paid access; returning from checkout alone does not establish payment or access.",
      ],
      [
        "Cancellation and refunds",
        "Manage renewal in your account. Cancelling renewal keeps access through the paid billing period shown in the account. Cancellation does not itself request a refund or delete account data. Any discretionary refund policy must be confirmed before commercial launch. Nothing in these terms excludes rights or remedies that cannot lawfully be excluded, including applicable Australian Consumer Law rights.",
      ],
      [
        "Your code and content",
        "You retain ownership of your code, models, annotations, decisions and customer-hosted evidence. Using Forge does not transfer that ownership to Forge. You are responsible for having permission to use content you provide and for controlling access to it. Account and billing services use the metadata needed to provide those services; ordinary licence checks do not require uploading your source code.",
      ],
      [
        "Forge software and third-party services",
        "Forge software and branding remain subject to their applicable intellectual-property rights and distribution licences. Your coding agent, identity provider, CI, payment provider and infrastructure are separate services with their own terms and costs. Do not redistribute software beyond the rights granted by its applicable licence.",
      ],
      [
        "Permitted use",
        "Use Forge only for systems and data you are authorised to access. Do not bypass access or licence controls, interfere with other users, expose their data, or use the service for unlawful activity. Automated tools must operate within the same permissions as the person or organisation authorising them.",
      ],
      [
        "Generated work and verification",
        "Review agent-generated changes and verify consequential operations before relying on them. Model declarations describe software; they do not certify that it is correct, secure or compliant. Test evidence establishes only the behaviour and environment actually exercised. You remain responsible for deployment decisions, credentials and customer-hosted backups.",
      ],
      [
        "Availability and changes",
        "Account services and integrations can be interrupted. Keep appropriate copies of customer-hosted artifacts and plan for interrupted network and licence checks. Service levels, change-notice periods and any additional suspension or termination rights require confirmation before commercial publication; this draft does not promise uninterrupted service.",
      ],
      [
        "Privacy and account closure",
        "The Privacy Notice describes account information and customer-hosted boundaries. Cancelling billing, closing an account and deleting data are separate actions. Automated account export and deletion are not currently provided in this website. A verified contact and request-handling process must be established before launch.",
      ],
      [
        "Questions, disputes and applicable law",
        "The support page shows the current availability of contact channels. A verified legal contact, complaint process and governing jurisdiction are still to be confirmed. No arbitration clause, exclusive forum, liability cap or waiver of mandatory rights is established by this draft.",
      ],
    ],
  },
  privacy: {
    first: "Privacy Notice",
    second: "",
    intro: `Draft dated 11 November 2026 for ${LEGAL_OPERATOR}. This describes the current implementation; contact details, retention policy and provider locations require confirmation before publication.`,
    rows: [
      [
        "Information used by the account service",
        "The account service processes identity information such as your name, email and identity-provider identifier; workspace and project names and identifiers; memberships, roles and invitations; subscription and membership details; and CLI device, session and licence records. It also records selected account actions for audit and operational purposes.",
      ],
      [
        "Why information is used",
        "These records support sign-in, workspace access, invitations, subscriptions, licence checks, billing reconciliation and investigation of operational or access problems. Information needed for these functions may be required to provide the corresponding service.",
      ],
      [
        "Identity and payment providers",
        "Supabase provides identity and account database services. Stripe processes checkout and payments; the Forge account interface can display payment-method summaries and invoices obtained from Stripe. Raw card details are entered into Stripe's payment interface. Social sign-in providers process authentication when you choose them. These providers have their own privacy terms.",
      ],
      [
        "Customer-hosted project data",
        "Source code, models, run history and operational evidence are held in your repository and chosen infrastructure. Ordinary account and licence requests do not upload those artifacts. If you connect a dashboard to GitHub, the configured dashboard backend retrieves repository content and retains a current branch cache to compile and refresh the model. The dashboard operator controls that cache and its deletion. Your chosen agent, hosting and integration providers may process that data under their own arrangements.",
      ],
      [
        "Browser and device storage",
        "The browser uses storage for sign-in state, authentication-flow continuity and preferences such as theme. The CLI uses operating-system credential storage for account credentials and local project/runtime storage for its work. Clearing browser or device storage may sign you out or reset preferences.",
      ],
      [
        "Sharing and overseas processing",
        "Identity, payment and infrastructure providers receive information needed for their services. Workspace members can see information permitted by their roles. Provider regions, overseas recipients and any additional disclosure arrangements must be documented before commercial launch; this draft does not promise that all data remains in Australia.",
      ],
      [
        "Retention and deletion",
        "Account, billing, membership and audit records currently persist without a complete automated retention or account-deletion workflow. Some expired CLI device/session records have scheduled cleanup. Before launch, retention periods, required financial-record preservation and deletion from backups must be defined. Cancelling a subscription does not erase these records.",
      ],
      [
        "Access, correction and complaints",
        "A verified privacy contact and process for access, correction, export, deletion requests and complaints must be established before commercial publication. The support page accurately shows whether a contact channel is available. Do not submit secrets or sensitive project data through an unverified channel.",
      ],
      [
        "Security and responsibility",
        "The implementation uses access controls, restricted database roles and protected transport for remote database connections. These controls do not guarantee security. You control access and backups for customer-hosted systems; deployment configuration and recovery procedures require separate verification.",
      ],
      [
        "Policy updates",
        "This notice should be updated when data practices change. Its draft date identifies this text, not a legal approval or effective launch date. Applicable privacy obligations and the final notice require review against the operator's actual activities.",
      ],
    ],
  },
};

// @forge:code
// id: commercial_legal_disclosures
// name: Commercial Legal Disclosures
// description: Draft terms and privacy disclosures grounded in account, membership, provider and customer-hosted data flows, with unresolved operator and retention details explicit.
// component: component:commercial_site
// @forge:end
