# Nova AI — Video Studio

A responsive AI-video-creation website with:
- Text-to-video and image-to-video creation modes
- Runway video task submission and status polling (server-side)
- Video playback and download link when a provider task completes
- Demo mode when no provider is configured
- Supabase email sign-up/sign-in for regular users
- Server-verified Owner Admin access using a private passcode and HTTP-only session cookie

## Run locally

1. Install Node.js 18 or newer.
2. Open a terminal in this folder.
3. Run `npm start`.
4. Visit http://localhost:3000.

No extra dependencies are required; the server uses Node's built-in fetch.

## Configure Admin / Owner access

Set these two environment variables on the server host (for Render, add them to the `nova-ai` Environment Group):

- `NOVA_OWNER_PASSCODE`: a private, randomly generated passcode of at least 20 characters.
- `NOVA_SESSION_SECRET`: a different private random value of at least 32 characters, used to sign sessions.

Generate each value separately using a trusted password manager or secure random generator. Do not use the same value for both. Never put either value in `public/`, browser JavaScript, GitHub, or a chat message.

After both values are set and the service redeploys, open the site and enter the owner passcode in the **Nova AI Owner** panel. The server sets an HTTP-only, Secure, SameSite cookie that remains valid for up to 30 days on that browser. Ending the Admin session clears the cookie. The passcode itself is never stored in browser storage.

## Connect Runway video generation

The project includes a server-side Runway adapter for both text-to-video and image-to-video. The provider key is never sent to the browser.

**Important:** Provider generation can consume paid credits. A parent/guardian must review the provider's current age requirements, terms, pricing, and usage limits and handle any account or billing setup. Do not add a payment method or use paid credits without their approval. This integration does not include a free video-generation allowance.

After an adult has approved and configured an appropriate provider account, add these variables to the Render `nova-ai` Environment Group:

- `VIDEO_PROVIDER` = `runway`
- `RUNWAYML_API_SECRET` = the private API key supplied by the provider

Keep `RUNWAYML_API_SECRET` private. Never put it in GitHub, `public/`, browser code, or a chat message. The server uses the Runway API version `2024-11-06` and model `seedance2_5` by default. An optional `RUNWAY_MODEL` variable can override the model only if the provider account has access to that model.

The current adapter:
- Sends text prompts to the provider's text-to-video endpoint.
- Sends PNG/JPG/WEBP starting images (up to 3.5 MB) to its image-to-video endpoint.
- Polls task status from the server and displays the completed MP4 result.
- Limits real provider generation to the Owner Admin session while credit enforcement is unfinished, to prevent regular users from triggering unexpected provider charges.

The website's 5-second and 10-second choices and its 16:9, 9:16, and 1:1 ratios are mapped to the provider request. Provider availability, model access, output and prices can vary by account and region. Check the provider's current official documentation before enabling generation.

Official API documentation: https://docs.dev.runwayml.com/api/

## Credits and plans

The Free and Creator cards are display-only examples. The daily credit reservation/completion flow and unlimited Owner credit entitlement are **not yet connected** to real generation. Real generation is restricted to the Owner Admin until server-side credit enforcement is implemented. Do not advertise real credit limits or unlimited Owner video generation yet. No payment processing is enabled in Nova AI.

## Deployment

Deploy the Node app to a host that supports Node.js. Configure environment variables in the host dashboard; never upload `.env` or commit private keys. Use HTTPS in production.

## Google / Chrome publishing checklist

Chrome can open any public website URL once it is deployed. To make Nova AI discoverable in Google Search, connect a domain (optional), add a sitemap, and submit the site in Google Search Console. Search indexing is not instant or guaranteed.
