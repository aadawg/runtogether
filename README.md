# RunTogether

RunTogether is a free MVP web app for live supported runs. A runner starts a run, shares a link, streams route points with the Browser Geolocation API, and receives real-time cheers from a supporter through Supabase Realtime.

## Features

- Home page with Start Run and Join Run
- Runner page with Start / Stop, location permission, elapsed time, distance, pace, latest speed, and share link
- Supporter page with a live street map, latest location, preset cheer buttons, and custom messages
- Runner live feed with real-time named cheers and optional browser text-to-speech
- Supporter names and active supporter list on the runner page
- GPS accuracy filtering to reduce noisy jumps and bad route points
- Phone-friendly runner mode with optional screen wake lock
- Installable web app metadata for mobile browsers
- Supabase tables for `runs`, `route_points`, `cheers`, and `supporters`
- Vercel-ready Next.js app with no paid services required for the MVP

## Tech Stack

- Next.js App Router
- TypeScript
- Supabase Database and Realtime
- Browser Geolocation API
- OpenStreetMap tiles with no map API key

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a free Supabase project at [supabase.com](https://supabase.com).

3. In Supabase, open the SQL Editor and run the contents of:

   ```bash
   supabase/schema.sql
   ```

   Run this again after pulling updates. It is written to be safe to re-run and adds newer columns/tables when needed.

4. Copy the environment file:

   ```bash
   cp .env.example .env.local
   ```

5. Add your Supabase project values to `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

6. Start the app:

   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000).

## Testing On Your Computer

1. Open the app in a desktop browser at [http://localhost:3000](http://localhost:3000).
2. Tap **Start Run**.
3. Allow location access.
4. Copy the share link.
5. Open the share link in another browser window or on another device.
6. Send a preset or custom cheer.
7. Confirm the runner feed updates in real time and optionally reads the cheer aloud.

Computer testing is only a preview. `localhost` means "this device," so a phone cannot use your Mac's `localhost:3000` URL.

## Testing On A Real Phone

The practical MVP path is to deploy to Vercel first, then open the Vercel HTTPS URL on the runner's phone.

1. Deploy the app to Vercel.
2. Open the Vercel URL on the runner phone.
3. Tap **Start Run**.
4. Allow location access.
5. Keep the RunTogether tab open while running.
6. Copy the share link and send it to a supporter.
7. The supporter opens the link on their own phone or computer and sends cheers.

The runner page includes a **Keep screen awake** option. If the browser supports the Screen Wake Lock API, the phone screen stays awake while the run tab is open. If the phone is locked or the browser is sent to the background, mobile browsers may pause live GPS updates. That is a browser limitation, not a Supabase limitation.

## Deploying To Vercel

1. Create a GitHub repository for this project.
2. Push the project folder to that repository.
3. In Vercel, choose **Add New Project**.
4. Import the GitHub repository.
5. Add these environment variables in Vercel before deploying:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

6. Deploy.
7. Open the Vercel HTTPS URL on the runner phone.

For this app, Vercel is better than a local Wi-Fi URL because phone geolocation is most reliable on HTTPS.

## Database Notes

The MVP uses public Row Level Security policies so anonymous runners and supporters can create and view runs without accounts. That keeps the first version frictionless, but a production version should add authenticated users, runner-owned update permissions, rate limiting, and unguessable private tokens for write actions.

## Useful Commands

```bash
npm run dev
npm run build
npm run typecheck
```
