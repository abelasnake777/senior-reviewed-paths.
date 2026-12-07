# Senior-Reviewed Paths (concierge MVP)

A simple system for the concierge test described in the project paper. It has no dependencies.

## How to start it (no programming needed)

1. Install **Docker Desktop** from https://www.docker.com/products/docker-desktop/ and open it.
2. Download this project (green **Code** button, then **Download ZIP**, then unzip it) or `git clone` it.
3. Open a terminal in the project folder and run:

   ```bash
   docker compose up
   ```

4. Open **http://localhost:3000** in your browser.

To stop it, press `Ctrl + C` in the terminal. Your data is kept the next time you run `docker compose up`.

- Owner dashboard: http://localhost:3000/admin (password: `admin`; change `ADMIN_KEY` in `docker-compose.yml` before sharing it)
- To wipe all data and start fresh: `docker compose down -v`

### Without Docker (developers)

```bash
node server.js            # needs Node 18+, then open http://localhost:3000
```

## Pages

| URL | Who | What |
|---|---|---|
| `/` | Learner | Step 1: enter role, experience and email |
| `/path?u=…` | Learner | Step 2: the senior-reviewed path, "I started step 1", tick off skills |
| `/review?t=…` | Senior reviewer | Keep / Change / Remove each skill, then Approve, Edit or Reject (no account) |
| `/survey?u=…` | Learner | The 14-day survey (3 questions) |
| `/admin` | Product owner | Paths and review links, draft editor, test users, survey links, North Star and decision rule (default key: `admin`) |

## Rules built in (from the PRD)

- A path is shown to learners **only after a named senior approves it**. Unreviewed or AI-drafted paths stay hidden.
- Approving requires "I agree to be named as the reviewer". Learners then see the name, title, company and approval date.
- Editing a path in the dashboard sends it back to draft, so it needs a new review.
- Freshness: re-review is due 90 days after the last review. After that, learners see an "out of date" warning.
- Reviewers can note where they are unsure, and learners see that note.
- Decision rule: GO if at least 50% of survey answers followed the path because of the senior's name. STOP if fewer than 25% engaged. Otherwise PIVOT the trust signal.
- No payments, no 1:1 mentoring, no mobile app and no automated email (out of scope for the MVP). The owner copies the review and survey links and sends them by hand.
