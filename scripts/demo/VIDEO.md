# Demo video: shot list

About 3 minutes. Set up with "Before class" in [DEMO.md](DEMO.md) first, and copy the pull request texts from there.

**Before you press record**
- Close `.env`, terminals and any tab that shows a token or the webhook secret. Log in to the dashboard first.
- Say, and show as a caption for the whole video: **"Sample data. The team and its decisions are made up."**
- Record the screen at 1920x1080 with the browser at 125% zoom, so the comments can be read.
- KEEP takes about 25 seconds to answer. Keep recording and cut the wait afterwards.

| Time | Show | Say |
|---|---|---|
| 0:00 | A plain title card: KEEP | "Teams decide things in pull request comments, then forget them. Six months later someone repeats the same mistake. KEEP remembers." |
| 0:15 | Dashboard map. Click "Fixed retry intervals for outbound calls" | "This is the team's memory. Bright circles are decisions, linked to the files they govern and the people who made them. Here is one: fixed retry intervals, never exponential backoff, and the reason why." |
| 0:35 | Open the pull request from `demo-payment-retry` | "A new developer adds retries to payments. It looks harmless." |
| 0:50 | KEEP's comment. Scroll slowly | "KEEP found the old decisions this breaks. It quotes the line, the decision, and who made it. With no idempotency key, this could charge a customer twice." |
| 1:20 | Reply `keep: accidental`, then KEEP's answer | "I tell it that was a mistake, and the decisions stand. Only people with write access can give KEEP commands." |
| 1:35 | The `demo-orders-pagination` pull request and its comment | "No decision mentions this file. KEEP matched it by meaning, not by file name." |
| 1:55 | Merge the `demo-refund-queue` pull request. KEEP records KEEP-D-025. Refresh the map | "It also learns. This pull request explained a new rule, so KEEP saved it. Nobody wrote a document." |
| 2:20 | Ask: `Why do charges need an idempotency key?` | "Anyone can ask why, and see the decisions behind the answer light up." |
| 2:40 | The "How it fits together" diagram in the README | "GitHub calls FastAPI, n8n routes the event, Claude judges, and MongoDB and Neo4j hold the memory. The code decides what is allowed. Claude only judges and writes." |
| 2:55 | Title card with the repo address | "KEEP. Your codebase remembers." |

**Afterwards:** watch it once only for secrets: address bars, notifications, terminal text.
