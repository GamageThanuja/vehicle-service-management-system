# Deployment Guide

## Environments & secrets

Copy and edit the env templates. **Change all secrets before production.**

| File | Key variables |
|------|---------------|
| `./.env` | `POSTGRES_*`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MINIO_*` |
| `backend/.env` | `DATABASE_URL`, `JWT_*`, `THROTTLE_*`, `CORS_ORIGIN`, `PORT` |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL` |

Generate strong secrets:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Option A — Docker Compose (recommended)

```bash
cp .env.example .env            # edit secrets
docker compose --profile app up --build -d
```
This starts PostgreSQL, the backend (runs `prisma migrate deploy` on boot), and the
frontend. Services:
- Frontend → http://localhost:3000
- Backend  → http://localhost:4000/api/v1
- Swagger  → http://localhost:4000/api/docs

Seed once (first deploy):
```bash
docker compose exec backend npx prisma db seed
```

Optional object storage (S3-compatible):
```bash
docker compose --profile storage up -d minio   # console :9001
```

## Option B — Manual / VM

```bash
# 1. Postgres (managed or docker compose up -d postgres)
# 2. Backend
cd backend && npm ci && npm run build
npx prisma migrate deploy && npx prisma db seed
NODE_ENV=production node dist/main.js
# 3. Frontend
cd frontend && npm ci && npm run build && npm run start
```
Run the Node processes under a supervisor (pm2, systemd) and place Nginx/Caddy in front for
TLS termination and reverse proxy.

## Production checklist
- [ ] Rotate `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` and DB credentials.
- [ ] Set `CORS_ORIGIN` to the real frontend origin (comma-separated for multiple).
- [ ] Serve over HTTPS; set secure headers at the proxy (Helmet already covers the app).
- [ ] Configure real email/SMS providers in `NotificationsService`.
- [ ] Point file storage to MinIO/S3 for uploads.
- [ ] Enable database backups and connection pooling.
- [ ] Configure log shipping and uptime monitoring.

## Database migrations
```bash
npm run prisma:migrate      # dev: create + apply
npm run prisma:deploy       # prod: apply committed migrations
npm run db:reset            # DANGER: drops & reseeds
```
