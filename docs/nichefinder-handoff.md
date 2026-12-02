# 3JN Fund ↔ Niche Finder connection

Niche Finder (https://nichefinderhq.com) is offered to founders whose raise reached its goal on 3JN Fund. The founder
opens a Niche Finder account (its tools use Niche Finder credits; 3JN Fund charges nothing) and connects the raise, so
Niche Finder can take over go-to-market and setting up the business.

## On 3JN Fund

- When a raise reaches its goal, the founder gets a notification and email recommending Niche Finder.
- The founder dashboard shows, on each raise that reached its goal: the two steps (open a Niche Finder account,
  connect), **Connect to Niche Finder**, the connection status, **Disconnect**, and **Download your raise pack**.
- Niche Finder can start the connection itself by sending the founder to
  `/connect/nichefinder?return_to=<Niche Finder callback>&state=<random>` (not indexed by search engines).

## API (for Niche Finder's server)

| Method and path | Who | What |
|---|---|---|
| `GET /api/v1/partners/nichefinder/handoff/{token}` | Niche Finder, `Authorization: Bearer NICHEFINDER_API_KEY` | The raise pack; 410 once disconnected |
| `GET /api/v1/partners/nichefinder/handoff` | Signed-in founder | Their raises that reached their goal, with connection status |
| `POST /api/v1/partners/nichefinder/handoff` | Signed-in founder | Connect a raise (`projectId`, optional `returnTo`, `state`); replaces any earlier link |
| `DELETE /api/v1/partners/nichefinder/handoff?projectId=` | Signed-in founder | Disconnect |
| `GET /api/v1/partners/nichefinder/pack?projectId=` | Signed-in founder | Download the raise pack |

Rules: only raises that reached their goal; only the founder; `returnTo` must be https on nichefinderhq.com or a
subdomain; only the token's hash is stored; a connection lasts until disconnected (one-year safety limit).

## Settings (Vercel)

- `NICHEFINDER_API_KEY`: the same long random secret on both projects (admin Platform settings shows whether it is set).
- `NICHEFINDER_URL` (optional): where "Connect to Niche Finder" sends the founder; defaults to https://nichefinderhq.com.

The full brief for the Niche Finder side, ready to paste into a session on that repository, is in
`docs/nichefinder-import-prompt.md`.
