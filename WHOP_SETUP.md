# Whop access setup (draft)

Do not deploy until the Whop account and sandbox flow have been tested end to end. The roleplay API returns errors when configuration is absent or access cannot be checked.

1. Create a Whop OAuth app in the sandbox, then a separate production app. Add the exact redirect URI `https://sales-level-academy.vercel.app/api/auth/callback` to the production app. In the app permissions, enable `oauth:token_exchange`. For local testing, add `http://localhost:3000/api/auth/callback`.
2. Set these server-side environment variables in the corresponding Vercel environment: `WHOP_CLIENT_ID`, `WHOP_CLIENT_SECRET`, `WHOP_API_KEY` (with permission to check access), `WHOP_PRODUCT_ID` (the paid product, not the Whop business), `SESSION_SECRET` (random secret at least 32 characters), and `NEXT_PUBLIC_APP_URL` (the exact public origin). Never commit keys or expose them as `NEXT_PUBLIC_*` values.
3. Use `WHOP_SANDBOX=true` with sandbox API credentials and product ID for testing. Production and sandbox accounts, products and credentials are separate; use `false` or omit in production.
4. Verify account without a membership is denied, an active subscriber can start and continue conversations, and expired memberships are denied. Test sign-in, sign-out, multiple tabs, and direct POSTs to `/api/roleplay`. Test with actual Whop credentials before selling.

The standalone Vercel address remains publicly accessible as a page; the server roleplay endpoint checks Whop membership for every request. Members can cancel on Whop. API availability problems fail closed and temporarily prevent training. The integration uses Whop's documented OAuth flow and product access check: https://whop.com/blog/add-user-authentication/.
