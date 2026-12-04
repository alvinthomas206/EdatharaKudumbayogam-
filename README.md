# Edathara Kudumbayogam

A family website for exploring Edathara’s heritage and staying in touch across generations. Visitors can browse the public pages. Registered relatives can create a profile, and committee-approved members can explore the family tree and use the private community features.

![Edathara Kudumbayogam homepage on desktop](docs/screenshots/homepage.png)

## Inside the app

- **Family tree** — search for relatives, open profile cards, expand branches, pinch to zoom, drag to pan, or use **Find me** to locate your linked account. The relationship finder explains how two selected people are connected.
- **Member profiles** — crop a square profile photo, choose or enter a family branch, and manage sharing preferences for contact details and an optional home map link.
- **Community** — browse the directory, chat, share photo posts, and send wishes on birthdays and important dates.
- **Administration** — review membership requests, maintain family relationships, manage announcements, and upload private meeting minutes and archive attachments.

| Mobile signup | Relationship finder |
| --- | --- |
| ![Signup form on a phone](docs/screenshots/signup.png) | ![Finding a relationship between two sample relatives](docs/screenshots/relationship.png) |

## Run locally

Install Node.js 22.18 or newer and run the following from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The build prepares the page templates, compiles Tailwind CSS and browser TypeScript, and bundles the Firebase client. To test the production build locally, run `npm run build` followed by `npm start`.

## Services and configuration

Firebase Authentication manages accounts. Firestore stores member profiles, relationships, messages, and archive metadata. The browser configuration in `src/browser/firebase-project.ts` points to the existing Edathara project. Use a separate Firebase project for development that involves test signups or data changes.

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_FIREBASE_API_KEY` to the web API key from Firebase Project Settings. Configure these through the hosting environment when deploying.

| Setting | Purpose |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Required for Firebase sign-in and data access. Set it before building. The browser receives this key. |
| `SUPABASE_STORAGE_SECRET_KEY` | Server-only Supabase secret for uploads and downloads. Family Archives uses the private `family-archive` bucket. |
| `FIREBASE_WEB_API_KEY` | Optional server override for the configured Firebase project's web API key. |
| `CONTACT_WRITER_EMAIL`, `CONTACT_WRITER_PASSWORD`, `CONTACT_RATE_SECRET` | Credentials for the authorized contact-form writer and a rate-limit secret of at least 32 characters. |

Backend configuration lives in `backend/`. Review the differences against the active Firestore rules before applying changes. Deploying the website does not publish these rules or create storage buckets.

## Connect to Vercel

When ready, import this repository into Vercel. Choose **Next.js**, leave the **Root Directory** at the repository root, use `npm ci` to install and `npm run build` to build, and keep the default Next.js output setting. Select Node.js **24.x**. Set the server variables for the intended environments and authorize the deployment domain in Firebase Authentication before testing sign-in.

## Project layout

| Path | Contents |
| --- | --- |
| `src/app/` | Next.js page routes and server API endpoints |
| `src/templates/`, `src/legacy/` | Page markup, URL compatibility, and response policies |
| `src/browser/`, `js/` | Browser-side TypeScript and JavaScript |
| `src/server/` | Authenticated media, archive, and contact handlers |
| `Photos/`, `icons/`, root CSS files | Source assets and styles |
| `scripts/prepare-site.mts` | Generates public assets and page modules at build time |
| `tests/` | Unit, browser, and Firestore emulator checks |

## Checks

Run `npm test`, `npm run typecheck`, and `npm run build` before publishing. For browser checks, install Chromium with `npx playwright install chromium` and run `npm run test:browser` after building. Set `EDATHARA_HTML_SITE` to an original HTML checkout to include desktop and mobile layout comparisons. Run `npm run test:rules` against a local Firestore emulator loaded with `backend/firestore.rules` on port 8085.

