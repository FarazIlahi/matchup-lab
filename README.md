# Matchup Lab

Matchup Lab is a fan-made web app for building hypothetical Valorant teams. A signed-in user chooses a map and creates two five-player lineups with ranks, agents, and optional playstyle notes. Gemini returns an explained estimate of which lineup may have an edge.

The estimate is for fun and discussion. It uses only the information entered by the user; it does not use match history, live game data, or guaranteed win probabilities. Matchup Lab is not affiliated with Riot Games.

## Features

- Create an account, sign in, and sign out.
- Choose a map and build both teams using agent and rank pickers.
- Leave player names blank; the app uses the selected agent name or a placement name.
- Randomize a full team or selected matchup details.
- Save matchups to the signed-in user's history.
- Ask Gemini for a structured analysis and view the result in a report with agent icons, a visual lineup snapshot, key factors, and win conditions.
- View saved matchups from the dashboard and history pages.
- Search and filter match history by title, player, agent, rank, map, analysis result, and date; sort by newest or oldest.
- Delete a saved matchup after confirming the choice.

## Technology

- HTML, CSS, and browser JavaScript for the frontend.
- Node.js and Express for the HTTP server and API routes.
- MongoDB for accounts, saved matchups, and login sessions.
- Google Gemini API for the matchup explanation.
- `bcryptjs` to hash passwords and `express-session` to manage sign-in sessions.

## Run locally

Requirements: Node.js with npm, a MongoDB database, and a Gemini API key/model enabled for that key.

1. Open a terminal in this project folder.
2. Install packages:

   ```bash
   npm ci
   ```

3. Copy `.env.example` to `.env` and fill in the values below. Keep the real values private.
4. Start the server:

   ```bash
   npm start
   ```

5. Open `http://localhost:3000` in a browser.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port for the web server; defaults to `3000` locally. Render sets this automatically, so do not set it in Render. |
| `MONGODB_URI` | MongoDB connection string. |
| `MONGODB_DB` | Database name; defaults to `matchupLab`. |
| `SESSION_SECRET` | Random private value used to sign session cookies. Required in production. |
| `GEMINI_API_KEY` | Private API key used by the server for Gemini requests. |
| `GEMINI_MODEL` | Gemini model name enabled for the API key. |
| `GEMINI_FALLBACK_MODEL` | Optional backup model used if the primary model is overloaded; the code defaults to `gemini-3.6-flash`. |
| `NODE_ENV` | Set to `production` in Render to enable production cookie and proxy settings. |

Keep `.env` private. It is excluded from Git by `.gitignore`. Do not put API keys in frontend JavaScript, paste secrets into issues or chat, or commit them to GitHub. In Render, add each value in the service's Environment settings. Use a unique production `SESSION_SECRET`; do not use the local fallback secret.

## Deploy on Render

The app is deployed as a Render Node web service connected to the `main` branch of the GitHub repository. For a new service, use these settings:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root directory | Leave blank; the app is at the repository root. |
| Build command | `npm ci` |
| Start command | `npm start` |
| Environment | Add `NODE_ENV=production` and the required secrets listed above. Render supplies `PORT`. |

Add the service's outbound IP ranges to the MongoDB Atlas project's **Security > Network Access** list. In Render, find the ranges under the service's **Connect > Outbound** menu. Add the listed CIDR ranges instead of opening Atlas to all IP addresses. Once the Render service is linked to GitHub, pushes to its linked branch trigger a new deploy.

## Demo account

The project memo requires a test account with username `test` and password `test`. After the server successfully connects to MongoDB, it automatically creates this account if missing and resets its password to `test`. The password is stored as a bcrypt hash. The account is intended only for the class demonstration.

You do not need to run a separate seed command for normal startup. To manually create or reset the demo account, configure `.env` to point to the intended database, make sure Atlas permits your computer's current IP, and run:

```bash
npm run seed:demo
```

The manual seed script resets the demo account's password but does not change its existing email or creation date. Verify `test` / `test` by signing in through the deployed app before submitting the credentials.

## Authentication and sessions

The app includes separate signup and sign-in pages. Signup validates the username, email, and an eight-character minimum password, then hashes the password with bcrypt before storing it. Login accepts a username or email and compares the submitted password with the stored hash. Successful signup or login creates a server-side Express session stored in MongoDB; protected dashboard, matchup, and history API routes require that signed-in session. Signing out destroys the session.

## Database schema

The app uses three MongoDB collections:

### `users`

| Field | Description |
| --- | --- |
| `_id` | MongoDB-generated user ID. |
| `username` | User's chosen username; unique. |
| `email` | Lowercase email address; unique. |
| `passwordHash` | Bcrypt hash of the password. The plain password is not stored. |
| `createdAt` | Account creation date. |

### `matchups`

| Field | Description |
| --- | --- |
| `_id` | MongoDB-generated matchup ID. |
| `userId` | ID of the account that owns this matchup. |
| `title` | User title, or a map-based default. |
| `map` | Map selected for the hypothetical game. |
| `teamA`, `teamB` | Five players per team. Each has `name`, `rank`, `agent`, and `playstyleNote`. |
| `analysis` | Gemini's structured result; `null` until analyzed. |
| `createdAt` | Date the matchup was saved. |
| `analyzedAt` | Date the latest analysis was saved. |

### `sessions`

Managed by `connect-mongo`. It stores Express login sessions so a user can stay signed in between requests. The session cookie is HTTP-only and uses `SameSite=Lax`; it is secure in production. In production the Express app trusts the hosting proxy so HTTPS session cookies work behind Render.

## Gemini input and output

When the user requests an analysis, the server reads the saved matchup and sends Gemini the map and both five-player teams. Each player includes their name, rank, agent, and optional playstyle note. The prompt asks Gemini to use only those details, avoid inventing statistics or patch information, and return JSON.

The expected JSON fields are:

```json
{
  "predictedWinner": "Team A | Team B | Even",
  "advantage": "slight | moderate | strong",
  "summary": "Plain-language explanation",
  "keyFactors": ["Factor affecting the matchup"],
  "teamAWinConditions": ["What Team A could do well"],
  "teamBWinConditions": ["What Team B could do well"]
}
```

The server checks the response fields before saving the analysis. The browser presents the result as a report with the estimate, key factors, and possible win conditions for each team.

## Main API routes

| Method and route | Purpose |
| --- | --- |
| `POST /api/auth/signup` | Validate signup details, hash the password, create an account, and sign the user in. |
| `POST /api/auth/login` | Check the password against its stored hash and start a session. |
| `POST /api/auth/logout` | End the current session. |
| `GET /api/auth/me` | Return the current signed-in user. |
| `GET /api/matchups` | List the signed-in user's saved matchups. |
| `POST /api/matchups` | Validate and save a matchup for the signed-in user. |
| `DELETE /api/matchups/:id` | Delete one of that user's matchups after checking ownership. |
| `GET /api/matchups/:id` | Load one of that user's matchups. |
| `POST /api/matchups/:id/analyze` | Ask Gemini to analyze the saved matchup and store the result. |
| `GET /api/status` | Report whether the server, MongoDB settings, and Gemini settings are configured. |

Matchup routes require a signed-in session. The server validates team size and required player ranks/agents, checks Gemini's response format, and returns readable errors for failed requests.

## Project pages

- `public/index.html` — public landing page
- `public/signup.html` and `public/login.html` — account pages
- `public/dashboard.html` — signed-in home page
- `public/new-matchup.html` — matchup builder
- `public/history.html` — saved matchups
- `public/matchup.html` — analysis report

Frontend scripts are in `public/js/`. Express routes and database/API code are in `src/`; `server.js` starts the HTTP server.

## Submission checklist

- Keep the complete project and current README in the GitHub repository. Confirm `.env` is not committed.
- Keep the deployed app available at its public Render URL.
- Store MongoDB, Gemini, and session secrets in Render's private Environment settings.
- Verify the automatically created `test` / `test` account can sign in through the live app.
- Submit the GitHub repository URL, Render app URL, and verified demo login details.
- Be prepared to explain the authentication flow, MongoDB collections, Gemini input/output, and how the app validates and displays the analysis.
