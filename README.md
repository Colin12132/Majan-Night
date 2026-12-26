# Majan Night

Majan Night is an iPhone and Android app for hosting local Majan game nights. Each player creates an account, adds friends, and invites those friends to the games they host.

The Expo app lives in `mobile/`. The Next.js server in the repo root is the backend and database.

## What the app does

- Create an account with a username, email, and password
- Recover a forgotten username or password by email when Resend is configured
- Choose email alerts, including a master off switch, for open seats, invites, and friend requests
- Send and accept friend requests
- Host a game night and invite friends
- RSVP as Going, Maybe, or Can't
- Keep a private schedule: only the host and invited friends can see a game
- Log a winner after the night

A website link is not enough to open or edit someone else's games.

## Run locally

Start the backend:

```bash
npm install
env -u DATABASE_URL npm run dev
```

Open `http://127.0.0.1:3000` in a browser. On an Android phone, use the hosted test link or open the same site from a computer on your network.

To try friends and invites on one phone, create one account, sign out, then create a second account.

Start the Expo app:

```bash
cd mobile
npm install
npx expo start
```

Use Expo Go on a phone, or press `w` for the web preview of the mobile UI. The app talks to `http://127.0.0.1:3000` by default. Set `EXPO_PUBLIC_API_URL` when the backend is on another machine.

## Store builds later

App Store and Play Store builds need Apple and Google developer accounts, signing, and a hosted backend URL. This repo is the app and API those store builds will use.

## Storage

Local development uses PGlite when `DATABASE_URL` is unset. A hosted backend should use Postgres. Schema changes go in `migrations/`.

Email delivery uses Resend. Set `RESEND_API_KEY` and `EMAIL_FROM` when you want live mail. If those are unset, accounts, RSVPs, and recovery screens still work, and the app says email sending is not set up yet.
