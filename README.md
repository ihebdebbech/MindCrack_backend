MindCrack API: weekly challenges (Express + TypeScript + MongoDB)

Drop-in for your existing project (helmet, pino-http, request ids, /health are kept as they were).

1. Files


src/
  index.ts                     connect to Mongo, listen, graceful shutdown   (replaces your index.ts)
  app.ts                       your middleware + health check + routes + error handlers
  lib/weeks.ts                 week / id math
  lib/challenge.ts             validation of the POST body + response shaping
  lib/auth.ts                  x-api-key guard for the admin endpoint
  lib/db.ts                    mongoose connect / disconnect
  models/WeeklyChallenge.ts    one document per week (en + fr)
  routes/weeklyChallenges.ts   the two endpoints

Your old index.ts content now lives in app.ts (unchanged apart from the additions marked in comments), so the app can be tested without opening a port or a database connection.

2. Install
bash
npm install mongoose
# only if you don't have them yet:
npm install -D typescript tsx @types/node @types/express

Add to package.json:

json
"scripts": {
  "dev": "tsx watch --env-file=.env src/index.ts",
  "build": "tsc",
  "start": "node dist/index.js"
}
"type": "module" + the included tsconfig.json (NodeNext) is what I tested. Imports use the .js suffix (./app.js), which is required in that setup and is resolved to the .ts file by TypeScript.
--env-file needs Node 20.6+. In production don't use it: Railway/Render inject the variables.
3. Configure
Variable	What
MONGODB_URI	Atlas connection string (create a free cluster + database user)
ADMIN_API_KEY	long random string, only you use it: openssl rand -hex 32
PORT	set automatically by Railway/Render

MongoDB Atlas > Network Access: these hosts have no fixed outgoing IP, so allow 0.0.0.0/0 (the database user's password is what protects it, so make it strong).

Local: cp .env.example .env, fill it in, npm run dev.

4. Deploy (Railway or Render)

Build command npm run build, start command npm start, add the two env vars, deploy. Use your public URL as WeeklyChallengeAPI.baseURL in the app. Health check path: /health. The server handles SIGTERM, so deploys don't cut requests off.

5. Add a challenge

weekId is the Monday of the week (the string the app computes with WeekClock.weekID()). Add challenges ahead of time. The app only receives a week once it has started.

bash
curl -X POST https://YOUR-API/api/weekly-challenges \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_ADMIN_API_KEY" \
  -d '{
    "weekId": "2027-01-04",
    "category": "Tricks",
    "difficulty": "easy",
    "questionType": "textInput",
    "en": {
      "title": "The Plane Crash",
      "question": "A plane crashes on the border between France and Germany. Where do they bury the survivors?",
      "correctAnswer": "Nowhere",
      "knownWrongAnswers": ["France", "Germany", "on the border"],
      "hint": ["Focus on the word survivors.", "Think about what happens to people who live through an accident.", "Starts with N."],
      "explanation": "Survivors are alive, so they are not buried."
    },
    "fr": {
      "title": "Le crash d'"'"'avion",
      "question": "Un avion s'"'"'écrase à la frontière entre la France et l'"'"'Allemagne. Où enterre-t-on les survivants ?",
      "correctAnswer": "Nulle part",
      "knownWrongAnswers": ["En France", "En Allemagne", "À la frontière"],
      "hint": ["Concentrez-vous sur le mot survivants.", "Que fait-on pour des personnes qui ont survécu ?", "Commence par N."],
      "explanation": "Les survivants sont vivants, on ne les enterre donc pas."
    }
  }'
201 created, 409 that week already has one, 400 with the list of problems.
?overwrite=true replaces a week. Note: apps that already downloaded it keep their copy.
category: Mystery, geography, wordplay, Numbers, Tricks (case-insensitive). difficulty: easy, medium, hard. Both lists are at the top of src/lib/challenge.ts: update them when the app gets a new category/difficulty.
questionType: textInput (default) or multipleChoice (then give options in both languages). image isn't supported.
The server generates the puzzle id (>= 100000) from the week, so it never collides with bundled puzzles.
6. What the app calls

GET /api/weekly-challenge?week=2027-01-04&history=10 returns that week plus up to 10 earlier ones:

json
{
  "weekId": "2027-01-04",
  "en": { "puzzles": [ { "id": 100312, "...": "same shape as your puzzles.json" } ] },
  "fr": { "puzzles": [ { "...": "French text" } ] },
  "past": [ { "weekId": "2026-12-28", "en": { "puzzles": [ ... ] }, "fr": { "puzzles": [ ... ] } } ]
}

404 = no challenge for that week yet, or the week hasn't started anywhere on Earth (nobody can peek ahead).

Security notes
The admin key is only compared server-side and is redacted from the request logs (req.headers["x-api-key"]).
The GET endpoint is public and includes answers, like your bundled JSON. Add express-rate-limit if you worry about scraping.