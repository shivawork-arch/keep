# Put KEEP on a server

Status: the setup below was built and started on a test machine. It has not been put online, and the Claude API
mode it uses has not been run against the real API yet.

## What you need

| Thing | Why |
|---|---|
| A Linux server with 8 GB RAM, 40 GB disk and Docker | KEEP used about 2 GB idle in testing, and the local `llama3.2:3b` model needs roughly 3 GB more while it writes a summary. 4 GB is too tight. |
| A domain name (or subdomain) pointing at the server | HTTPS certificates are given to names. Without HTTPS the login cookie is not sent, so login will not work. |
| An Anthropic API key | A server has no Claude Code login. Calls are billed separately from the server. |
| A GitHub token | KEEP reads pull requests and posts comments with it. |

**Budget check:** on 2026-12-28 Hetzner listed an 8 GB server (CX33) at €8.99 a month before VAT, and showed it as
not available. That is already about $10 without the API or a domain, so $10 a month does not cover everything.
Set a monthly spend limit for the key in the Anthropic Console as well: `DAILY_CALL_CAP` and `DAILY_TOKEN_CAP`
pause the non-urgent agents, but PR reviews keep running past them.

## Steps

Run these on the server. It is Linux, so these are bash commands.

1. **Open only three ports** in the server's firewall: 22 (SSH), 80 and 443.

2. **Get the code.** The repo is private, so use a read-only deploy key or a token.

   ```bash
   git clone https://github.com/shivawork-arch/keep.git && cd keep
   cp .env.example .env && chmod 600 .env
   ```

3. **Fill in `.env`.** Make new secrets; do not reuse the ones from your laptop. `openssl rand -hex 32` makes a good one.

   | Setting | Value |
   |---|---|
   | `KEEP_API_KEY`, `GITHUB_WEBHOOK_SECRET` | one new secret each |
   | `MONGO_ROOT_PASSWORD`, `NEO4J_PASSWORD` | letters and digits only, because they go inside an address |
   | `GITHUB_TOKEN`, `ANTHROPIC_API_KEY` | from GitHub and the Anthropic Console |
   | `DASHBOARD_PASSWORD` | 16+ characters, no `$` |
   | `KEEP_DOMAIN` | your domain, without `https://` |

   `MONGO_URI`, `NEO4J_URI` and `OLLAMA_URL` can stay as they are: the server file sets them itself.

4. **Start everything.** The first start also downloads about 2.5 GB of local models.

   ```bash
   echo 'COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml' >> .env   # so plain "docker compose" uses both files
   docker compose up -d --build
   docker compose ps
   ```

5. **Set up n8n.** It is not reachable from the internet. From your own computer, open a private path to it, then
   go to http://localhost:5678 and create the owner account:

   ```bash
   ssh -L 5678:localhost:5678 you@your-server
   ```

   Back on the server, load the key and the workflows:

   ```bash
   docker compose exec n8n sh /keep/setup.sh
   docker compose restart n8n
   ```

   The scheduled workflow names `shivawork-arch/keep-sandbox` in its Health Auditor and Guardrail Builder steps.
   Change it there if KEEP should watch another repo.

6. **Point GitHub at it.** In the watched repo: Settings → Webhooks → Add webhook. URL
   `https://YOUR-DOMAIN/github/webhook`, content type `application/json`, your `GITHUB_WEBHOOK_SECRET`, and the
   events Issues, Issue comments, Pull requests and Pushes.

## Check it

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-DOMAIN/              # 307: sent to the login page
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-DOMAIN/api/keep/stats  # 401: locked
docker compose exec backend python -c "import urllib.request as u; print(u.urlopen('http://localhost:8000/health').read().decode())"
```

The last line should say `ok` three times. Then log in, and open a small pull request in the watched repo.

## Who can reach what

| Reachable from the internet | Protected by |
|---|---|
| `/github/webhook` | GitHub's signature |
| Everything else on the domain (the dashboard) | the password; five wrong tries pause logins for a minute |

MongoDB, Neo4j, Ollama and n8n listen on `127.0.0.1` only. The backend has no public port at all.

## Look after it

- **Logs:** `docker compose logs -f backend`
- **Update:** `git pull && docker compose up -d --build`
- **Back up:** copy both databases, then move the files off the server. MongoDB holds the full records. Decisions
  can be rebuilt in Neo4j from it (`POST /sync/repair`), but links to rules and incidents cannot, so keep both.

  ```bash
  docker compose exec -T mongodb sh -c 'mongodump --archive --gzip --authenticationDatabase admin \
    -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD"' > keep-mongo.gz
  docker compose stop neo4j
  docker run --rm -v keep_neo4j_data:/data:ro -v "$PWD":/out alpine tar czf /out/keep-neo4j.tgz -C /data .
  docker compose start neo4j
  ```

- **Change the password or key:** edit `.env`, run `docker compose up -d`, and for `KEEP_API_KEY` also repeat step 5's
  two server commands. Either change logs everyone out of the dashboard.
- **Turn it off:** `docker compose down` keeps the data. Never add `-v`: that deletes it.
