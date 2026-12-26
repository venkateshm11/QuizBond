# QuizBond

**Two minds. One quiz. Endless challenges.**

QuizBond is a private, two-person, game-show-inspired Progressive Web App (PWA) built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Lucide React**, and **Firebase (Spark plan compatible: Authentication + Cloud Firestore)**.

There are no public rooms, no spectators, no random matchmaking, and no payments — strictly one **Host** and one **Contestant** per private room, with a **permanently integrated real-time chat** visible right alongside the live question.

---

## Features

- **Firebase Auth & Profiles**: Email/password registration, login, logout, password reset, editable display name.
- **Booklet Import & Deterministic Parser**: Paste 20, 50, 100, 200, 500+ numbered questions in one go. Detects missing options, missing answers (never invents answers), duplicate numbers, and malformed blocks. Full review/edit/reorder/add/delete/preview screen before publishing.
- **Scalable Firestore Storage**: Questions are stored as individual documents (`quizzes/{quizId}/questions/{questionId}` and `rooms/{roomId}/questions/{questionId}`) — never crammed inside one document.
- **Private Two-Person Rooms**: Unique room ID, 6-character code, shareable invite link (`/join?code=XXXXXX`), optional designated Contestant email lock, waiting room with presence & ready toggle. A third account is blocked both in UI and Firestore Security Rules.
- **Permanent Live Quiz Arena**: Desktop 65% quiz / 35% chat side-by-side; mobile question & options at top with scrollable chat immediately underneath.
- **Manual Host Controls**: Start, Show/Hide Question, Pause/Resume, Lock/Unlock Answer, Reset Contestant Submission, Reveal Correct Answer, Show Explanation, Previous, Skip, Next, and End Quiz (with confirmation modal).
- **Integrated Real-Time Chat**: Persistent Firestore history, sender role badges, timestamps, emojis, quick preset funny messages, reply threading, unread indicator, question-linked metadata & filtering (`All`, `Q# Only`, `Jump Q#`).
- **Virtual Prize Ladder & Lifelines**: KBC-inspired configurable virtual prize ladder (no real money), 50:50, Simulated Audience Poll (clearly labeled simulated), Expert Hint, and Strict Examination Mode.
- **Spark-Safe Answer Security**: Unrevealed answers live strictly inside `rooms/{roomId}/answerKeys/{questionId}` (Host-only read/write). Lifelines (50:50, Simulated Audience Poll, Expert Hint) are activated exclusively by the Host directly from private `answerKeys` — Contestants cannot trigger lifelines or read answer keys.
- **Results, History & Statistics**: Complete question-by-question review, archived chat transcript, personal history, and live accuracy statistics.
- **Installable PWA**: Web app manifest, custom SVG & PNG icons (`192`, `512`, `maskable`), service worker app-shell caching, offline fallback page, and live connection badge (`Connected` / `Reconnecting` / `Offline`).
- **Subtle Web Audio Effects**: Original synthesized game-show cues with mute/unmute toggle.

---

## Architecture & Firestore Schema

```
users/{userId}                           # Profile & metadata (owner read/write)
quizzes/{quizId}                         # Host's private quiz library
  └── questions/{questionId}             # Individual quiz questions (Host-only)
roomCodes/{roomCode}                     # Short code -> roomId lookup (get-only, no list)
rooms/{roomId}                           # Live room state, ladder, lifelines
  ├── participants/{userId}              # Presence & ready status
  ├── questions/{questionId}             # Safe question text & A-D options (NO answers!)
  ├── answerKeys/{questionId}            # HOST-ONLY correctOption, explanation, hint
  ├── submissions/{questionId}           # Contestant answer submission
  ├── revealedAnswers/{questionId}       # Published by Host after reveal/end
  ├── lifelineRequests/{requestId}       # Locked (deprecated — Host activates directly)
  ├── chat/{messageId}                   # Immutable question-linked chat stream
  └── results/{userId}                   # Final summary saved on quiz end
history/{userId}/rooms/{roomId}          # Per-user history index for fast dashboards
```

> **Important Security Limitation (Firebase Spark Plan):** Without a trusted server/Cloud Functions, hiding `answerKeys` prevents Contestants from reading unrevealed answers, but a malicious Host (or modified Host client) is still trusted to reveal answers and compute results. For competitive integrity against untrusted Hosts, move answer validation and reveal logic to Cloud Functions or a dedicated backend in a future upgrade.

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Firebase**
   - Create a Firebase project on the **Spark (free)** plan in the [Firebase Console](https://console.firebase.google.com/).
   - Enable **Authentication → Sign-in method → Email/Password**.
   - Create a **Cloud Firestore** database.
   - Register a Web app and copy its SDK keys.
   - Copy `.env.example` to `.env` and fill in your values:
     ```env
     VITE_FIREBASE_API_KEY=...
     VITE_FIREBASE_AUTH_DOMAIN=...
     VITE_FIREBASE_PROJECT_ID=...
     VITE_FIREBASE_STORAGE_BUCKET=...
     VITE_FIREBASE_MESSAGING_SENDER_ID=...
     VITE_FIREBASE_APP_ID=...
     ```

3. **Deploy Firestore Security Rules & Indexes**
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use <YOUR_PROJECT_ID>
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```

4. **Run locally**
   ```bash
   npm run dev
   ```

5. **Run unit tests & production build**
   ```bash
   npm test
   npm run build
   ```

---

## Deploying to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the project into [Vercel](https://vercel.com/).
3. Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`.
4. Add all `VITE_FIREBASE_*` environment variables in Vercel Project Settings → Environment Variables.
5. Deploy! `vercel.json` is pre-configured with SPA rewrites, service-worker cache headers, manifest headers, and security headers.
6. In Firebase Console → Authentication → Settings → **Authorized domains**, add your Vercel domain (e.g. `your-app.vercel.app`).

---

## Booklet Format Example

```text
1. Which was the first metal used by humans?

A. Iron
B. Copper
C. Gold
D. Silver

Answer: B

Explanation: Copper was among the earliest metals used by humans.

2. Who founded the Mauryan Empire?

A. Ashoka
B. Chandragupta Maurya
C. Bindusara
D. Harsha

Answer: B

Explanation: Chandragupta Maurya established the Mauryan Empire.
```
