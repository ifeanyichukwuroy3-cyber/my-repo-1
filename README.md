# Nova AI — Video Studio

A responsive AI-video-creation website starter with:
- Text-to-video prompt composer and generation settings
- Image-to-video upload UI (the server adapter must be extended to send image files to your provider)
- Demo mode and job history stored in the browser
- Supabase email sign-up/sign-in for regular users
- Secure server-verified Admin access using a private owner passcode and an HTTP-only session cookie

## Run locally

1. Install Node.js 18 or newer.
2. Open a terminal in this folder.
3. Run `npm start`.
4. Visit http://localhost:3000.

No dependencies are required.

## Configure Admin / Owner access

Set these two environment variables on the server host (for Render, add them to the `nova-ai` Environment Group):

- `NOVA_OWNER_PASSCODE`: a private, randomly generated passcode of at least 20 characters.
- `NOVA_SESSION_SECRET`: a different private random value of at least 32 characters, used to sign sessions.

Generate each value separately using a trusted password manager or a secure random generator. Do not use the same value for both. Never put either value in `public/`, browser JavaScript, GitHub, or a chat message.

After both values are set and the service redeploys, open the site and enter the owner passcode in the **Nova AI Owner** panel. The server sets an HTTP-only, Secure, SameSite cookie that remains valid for up to 30 days on that browser. Ending the Admin session clears the cookie. The passcode itself is never stored in browser storage.

The Admin session bypasses the regular Supabase email sign-in requirement for the generation endpoint. Regular users can still use Supabase sign-up/sign-in.

## Important: connect a real video provider

The site currently runs in **demo mode**. It does not generate real video until you choose a provider and implement its API adapter. Provider APIs, pricing, output formats, and terms change, so choose a provider and follow its current official documentation.

To connect one:
1. Review a provider's age requirements, pricing, usage limits, and terms with a parent/guardian if needed.
2. Configure `VIDEO_PROVIDER`, `VIDEO_API_KEY`, and `VIDEO_API_URL` in the server host.
3. Implement the provider's authenticated request and job polling in the `/api/generate` route in `server.js`. Keep the API key on the server only.
4. Add the provider's job-status polling and final video URL handling. Do not trust arbitrary URLs supplied by a browser.
5. Restart the server and test safely.

The generic endpoint intentionally returns a clear setup message rather than pretending to render a video. It does not send your prompt to any third party in demo mode.

## Credits and plans

The Free and Creator cards are display-only examples. The daily credit reservation/completion flow and unlimited Owner credit entitlement are **not yet connected** to the generation route. Do not advertise real credit limits or unlimited real video generation until provider generation and server-side credit enforcement are implemented. No payment processing is enabled.

## Deployment

Deploy the Node app to a host that supports Node.js. Configure environment variables in the host dashboard; never upload `.env` or commit private keys. Use HTTPS in production.

## Google / Chrome publishing checklist

Chrome can open any public website URL once it is deployed. To make Nova AI discoverable in Google Search, connect a domain (optional), add a sitemap, and submit the site in Google Search Console. Search indexing is not instant or guaranteed.

This project includes a download button that appears when the server's `/api/generate` response includes a valid `videoUrl`. In demo mode no actual video is created, so there is nothing real to download yet. Your provider adapter must return a completed video URL before the button appears.
