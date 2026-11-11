# Social sign-in setup

The website supports Google, GitHub, Microsoft (Supabase provider `azure`) and existing email codes. Social buttons are shown only when Supabase reports that provider enabled. OAuth uses PKCE with a fixed same-origin callback; a callback code is exchanged once, the URL is cleared, and the user returns to the account with their monthly/annual selection. Provider failures do not expose raw messages or accept arbitrary redirect destinations. Signup buttons require consent. Provider sign-in can create a new Supabase user, including from the sign-in page; provider identity metadata is not organization membership or authorization.

## Required dashboard configuration

Open Authentication → Sign In / Providers in the Forge Supabase project. Each provider needs a separately registered OAuth application. Paste each application's client ID and secret into its Supabase provider settings, then enable it. Secrets belong in Supabase, never browser configuration or chat.

All three provider registrations use this authorized redirect/callback URL:

```text
https://jcsvfyupymnwmfdctyor.supabase.co/auth/v1/callback
```

This is the hosted Supabase URL, even when the Forge website runs locally.

In Supabase Authentication → URL Configuration, allow these exact app redirects for local development:

```text
http://localhost:4173/auth/callback
http://127.0.0.1:4173/auth/callback
```

Set the local Site URL to `http://localhost:4173`. Add the actual HTTPS production callback URL when the domain is chosen. Avoid broad production redirect wildcards. Use the same hostname to start and complete sign-in because PKCE verification state is stored in that browser origin.

## Provider registrations

- **Google:** create a Web application OAuth client in Google Auth Platform. Configure branding/audience, add `http://localhost:4173` and `http://127.0.0.1:4173` as local JavaScript origins, and add the Supabase callback above as the redirect URI. Add test users while the OAuth app is in testing. Enter the client ID and secret into Supabase's Google settings. [Official guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
- **GitHub:** register an OAuth App in GitHub Developer settings. Use the website as its homepage and the Supabase callback above as its authorization callback URL. Leave Device Flow disabled. Enter the ID and secret in Supabase's GitHub settings. No repository access is required for sign-in. [Official guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-github).
- **Microsoft:** register a Web application in Microsoft Entra ID with the Supabase callback above. For a public Forge service, choose organizational directories plus personal Microsoft accounts and use the common tenant. Create a client secret and paste its **value**, not its secret ID, into Supabase's Azure settings alongside the application client ID. The website requests the required email scope. Configure the recommended `xms_edov` optional claim per Supabase's guide so email verification is explicit; do not enable unverified email domains. Track the secret's expiry. [Official guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure).

## Verification and current status

As of the 2026-10-30 setup check, Supabase reports email enabled and Google/GitHub/Azure disabled. No OAuth app credentials or Supabase management token were supplied. Website implementation is complete; hosted activation and real provider sign-in remain pending.

After enabling each provider, reload sign-in and confirm its button appears. Test successful sign-in, consent denial, invalid/expired callback, return to the annual account selection, sign-out and a second sign-in. Verify that a valid identity still cannot access another organization's account or billing routes. Local tests cover provider selection, disabled-provider filtering, signup consent, safe failures, callback handling and duplicate-exchange protection; they do not replace real provider acceptance.
