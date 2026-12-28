# KEEP dashboard

The Next.js app that shows KEEP's memory: the decision map, every decision, what KEEP caught on pull requests, and a
reading list for new developers. How to set up the whole project is in the [main README](../README.md).

```powershell
npm install
Copy-Item .env.example .env.local    # then fill in KEEP_API_KEY and DASHBOARD_PASSWORD
npm run dev                          # http://localhost:3000, with the backend running on port 8000
npm test                             # needs Node 22.18+
```

The browser never talks to the backend. `src/app/api/keep` passes on a short list of calls and adds the key on the server.
