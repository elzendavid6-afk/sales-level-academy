# Whop, AI and progress setup (draft)

Do not merge or deploy this draft to the production site until the checks below pass. Building is not a functional, payment or security test. Never paste secrets into chat, repository files, screenshots, logs or pull requests.

## Isolated preview

1. Use a separate Whop sandbox at https://sandbox.whop.com/. Create a test business, a test subscription product and a separate developer OAuth app in that sandbox. Sandbox and production are separate environments.
2. Select an exact, stable preview URL that Vercel has assigned to this draft and that is accessible to the sandbox test user. In the sandbox app's OAuth page register `https://<preview-host>/api/auth/callback` exactly. Do not use the production callback for a preview. Enable the app permission `oauth:token_exchange`; verify the sandbox account API key has access-check permission.
3. In the Vercel project, use Preview environment variables scoped to the draft branch, and set `WHOP_SANDBOX=true`, `WHOP_CLIENT_ID`, `WHOP_CLIENT_SECRET`, `WHOP_API_KEY`, `WHOP_PRODUCT_ID`, `SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `GEMINI_API_KEY` and `DATABASE_URL`. Values must correspond to this sandbox, preview origin and isolated test database. Set `NEXT_PUBLIC_APP_URL` to the exact preview origin only, without trailing path. All keys and SESSION_SECRET are server-only. SESSION_SECRET must be unique, cryptographically random and at least 32 characters. Separate test Gemini credentials and limits are advisable.
4. Use a separate test PostgreSQL database or isolated branch, never live customer data. Vercel Marketplace offers Neon and other integrations; verify the selected plan, pricing, region, environment and connection settings. The server requires `DATABASE_URL` with TLS. Provider integrations may use a different variable name; if so add the correct connection string as a sensitive Preview variable in Vercel.
5. In the test database provider's SQL editor, select the isolated test database and execute the full SQL in `db/academy.sql` once. The schema contains only CREATE TABLE/INDEX IF NOT EXISTS statements. Check tables `academy_progress`, `academy_attempts` and `academy_ai_calls` exist. Do not post the connection string or transcripts in GitHub or chat.
6. Redeploy this exact draft branch to Preview so environment variable changes take effect. Preview environment access protection and Whop callback URL must allow the intended testers. Confirm environment and revision before testing.

## Required tests before release

- A signed-out request and a direct POST to `/api/roleplay`, `/api/progress` and `/api/grade` must not reach AI or disclose progress.
- Test an active sandbox subscriber and a nonmember, then cancel/expire the subscription and verify access is revoked. Confirm the read-only account API key can check the product. Verify Whop private-app login behavior.
- Start level 1, have at least two exchanges and request AI feedback. Scores below 10 must not unlock level 2. A verified 10 must unlock only level 2. Test direct requests to locked levels, forged IDs, concurrent grading, independent user accounts and refresh/re-login on another device.
- Check AI responses, grading schema, conversation continuity, provider failures and session expiry using actual sandbox credentials and a working Gemini configuration. Test concurrent quota reservations and expiry against actual PostgreSQL. Verify the newest Vercel deployment uses this exact commit.
- Review OAuth/OIDC security (including authoritative issuer, signing keys and nonce validation) and test with genuine sandbox tokens. This draft must not be treated as standards-validated or production-ready without that review.
- Progress stores best scores per completed level, not full feedback history or resumption of an unfinished conversation across devices. A failed AI start may still create an attempt and consume part of the attempt limit.\n- AI grades can be inconsistent or manipulated, and 10/10 is not an objective certification. The 120 AI calls per user in a rolling 24-hour window is provisional, not a global spending cap. Set a budget/monitoring strategy and verify unit economics before sales.
- Conversation text is stored in the database. Attempts older than 90 days become inaccessible; physical cleanup runs only when that user creates a later attempt. Inactive users' older data is not automatically deleted. Establish retention, deletion, privacy and backup controls.

## Production only after validation

Use separate production credentials, paid product ID and production database; use the exact callback `https://sales-level-academy.vercel.app/api/auth/callback` and `NEXT_PUBLIC_APP_URL=https://sales-level-academy.vercel.app`. Set `WHOP_SANDBOX=false` or leave unset. Run the schema on the production database only when deliberately provisioning it. Verify the existing production Gemini key and all environment scopes; redeploying an old production version does not publish this draft.

Whop Content currently links to the Vercel site. A production website update appears when the customer follows that link, but Whop's product page and settings are managed separately.
