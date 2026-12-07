# GlowBridge AI

An AI-powered business and trade hub for **Maple Glow Naturals**, a fictional Vancouver skincare SME expanding into Great Britain.
BUSI 654 – Application of AI in Business, University Canada West · Group 2 final project.

GlowBridge AI brings everyday operations and GB trade support into one app, built on one shared product record:

| Area | Modules |
| --- | --- |
| Overview | Get started (sign-in, database setup, company profile) · Dashboard (KPIs, blocker digest, AI weekly report) · Product profiles |
| Business operations | Projects & approvals · Meeting recaps (AI action extraction) · Knowledge base Q&A · HR: onboarding plans and job descriptions |
| GB trade support | **Ingredient compliance checker (hero feature)** · Compliance checklist & AI label checker · Landed cost & GB pricing · Market research, marketing content, claims screening, distributor, negotiation and supply-chain briefs |

## How it is built

```
Browser (Vite web app, src/)  ──/api/ai──▶  Node/Express server (server/)  ──▶  Google Gemini
        │
        └── Firebase Auth (Google sign-in) + Cloud Firestore (products, tasks, checklist)
```

- **Rules decide, AI explains.** Compliance and pricing results come from fixed rules in `src/lib/rules.js` (unit-tested). Gemini only writes, summarises and explains.
- **The Gemini key stays on the server.** The browser calls `/api/ai`; it never sees the key.
- **Works without setup.** With no Firebase config the app runs in demo mode (data saved in the browser). With no Gemini key everything except the AI buttons still works.

```
glowbridge-ai/
├── index.html               page structure for all modules
├── src/
│   ├── main.js              UI logic for every module
│   ├── styles.css
│   ├── data/glowbridge_data.json   shared product database (from the team's Excel workbook)
│   └── lib/
│       ├── ai.js            calls the server's /api/ai
│       ├── firebase.js      Firebase app, Auth and Firestore setup
│       ├── store.js         reads/writes Firestore (or the browser in demo mode)
│       └── rules.js         ingredient screening, landed cost, blocker grouping
├── server/index.js          Express server: Gemini proxy + serves the built app
├── tests/rules.test.js      unit tests (npm test)
├── firestore.rules          Firestore security rules
├── docs/PROMPTS.md          the AI prompts used inside the app (for the prompt log)
└── .env.example             settings template
```

## 1. Run it on your computer

You need **Node.js 20 or newer** (check with `node -v`; download from nodejs.org).

```bash
cd glowbridge-ai
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Open `.env` and paste your Gemini API key (create one at https://aistudio.google.com/apikey) after `GEMINI_API_KEY=`.
Then:

```bash
npm run dev
```

Open **http://localhost:3000**. The app opens on *Get started*. Run the tests any time with `npm test`.

To run the production build: `npm run build` then `npm start`, and open http://localhost:8787.

## 2. Connect Firebase (storage + sign-in)

1. Go to https://console.firebase.google.com, **Add project** (e.g. `glowbridge-ai`). Google Analytics is optional.
2. **Build → Firestore Database → Create database.** Pick a location near your users (e.g. `europe-west2` London or `northamerica-northeast1`), start in **production mode**.
3. **Firestore → Rules:** replace the contents with `firestore.rules` from this repo and click **Publish**.
4. **Build → Authentication → Get started → Sign-in method → Google → Enable.** `localhost` is already an authorised domain; add your deployed domain later under *Settings → Authorised domains*.
5. **Project settings (gear) → Your apps → Web (`</>`) → Register app.** Copy the `firebaseConfig` values into the `VITE_FIREBASE_…` lines of `.env`.
6. Restart `npm run dev`. On **Get started**: *Sign in with Google* → *Load into Firestore* (copies the product database) → *Add sample launch tasks* (optional).

Now products, tasks, the compliance checklist and the company profile are stored in Firestore and shared by everyone who signs in.

## 3. Push the code to GitHub

1. Create an empty repository on https://github.com/new (e.g. `glowbridge-ai`). Don't add a README (this project has one).
2. In the project folder:

```bash
git init
git add .
git commit -m "GlowBridge AI: initial version"
git branch -M main
git remote add origin https://github.com/<your-username>/glowbridge-ai.git
git push -u origin main
```

`.env` is in `.gitignore`, so your keys are **not** uploaded. Check that `.env` does not appear on GitHub. If GitHub asks for a password, use a personal access token or sign in with GitHub Desktop.

To give teammates access: repository **Settings → Collaborators → Add people**.

## 4. Run it in Google AI Studio

1. Open https://aistudio.google.com and go to **Build**.
2. In the prompt box, open the **+ (Add files)** menu → **Import from GitHub**, authorise GitHub, and pick the `glowbridge-ai` repository.
3. AI Studio converts the project to its runtime and opens a live preview. If the preview shows build errors, ask the agent: *"Fix any build issues with the current code, keeping the existing file structure."*
4. **Gemini key:** AI Studio provides a Gemini key for the server. If the app says "AI is not configured", add `GEMINI_API_KEY` in the app's settings/secrets.
5. **Firebase:** ask the agent:
   > Set up Firebase Firestore and Firebase Authentication with Google sign-in for this app. Keep `src/lib/firebase.js` as the single place that creates the Firebase app, point it at the provisioned project's config, and apply the security rules in `firestore.rules`.

   Approve the setup when asked. Then in the preview: **Get started → Sign in → Load into Firestore**.
6. **Deploy** with AI Studio's deploy option (Cloud Run) to get a public URL for your professor. Add that URL to Firebase *Authentication → Settings → Authorised domains* so Google sign-in works there.
7. **Keep GitHub in sync:** connect the repository in AI Studio's **Settings → GitHub** tab to push AI Studio edits to GitHub and pull your local changes back.

## Data and limitations

Maple Glow Naturals, its products, costs, weights and ingredient concentrations are **fictional classroom data**, not formulations or safety assessments. Competitor prices are a small Boots sample observed on 28 November 2026. Ingredient checks cover only the rules stored in the database (currently salicylic acid, 2% w/w for the stated scope) and do not establish product safety or regulatory compliance. AI output is a draft for human review.

## Team

Vineet Kumar · Pei Hsuan Huang · Ogochukwu Juliet Okoye · Mae Dhannesie Abuzo · Palkin Verma
