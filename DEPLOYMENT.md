# DEPOT SCHOLAR360 — Deployment, Database & Operations Guide

**Prepared by:** Amponsah Dennis, MIT | **D.A ROYAL XPRESS** (*Learn • Build • Innovate*)  
**Destination:** POLICE DEPOT 1 JHS, Accra–Tesano, Greater Accra, Ghana  
**GitHub & Supabase Org:** `daroyalenterprise-gh`

---

## 1. Architecture Summary

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, React Router, jsPDF (`jspdf-autotable`), SheetJS (`xlsx`).
- **Backend:** Express (`server.ts`) with Firebase Admin ID token verification, server-side RBAC, Drizzle ORM (`pg` Pool), and Meta WhatsApp Business Cloud API integration.
- **Database:** PostgreSQL (provisioned via Google Cloud SQL for PostgreSQL in AI Studio, with version-controlled SQL migrations in `supabase/migrations/0001_initial_schema.sql` for Supabase parity).

## 2. Environment Variables

Configure secrets in AI Studio Secrets or your production host (never commit `.env` files to GitHub):

- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (injected automatically in AI Studio Cloud SQL)
- `WHATSAPP_ACCESS_TOKEN` (Meta WhatsApp Business Cloud API permanent token)
- `WHATSAPP_PHONE_NUMBER_ID` (Meta WhatsApp Phone Number ID)
- `WHATSAPP_BUSINESS_ACCOUNT_ID`
- `WHATSAPP_TEMPLATE_NAME` (default: `depot_scholar_report_card`)
- `WHATSAPP_API_VERSION` (default: `v21.0`)

## 3. Running Tests, Lint, and Build

```bash
npm test        # Runs automated unit tests for grading, Best Six, dual rankings, and phone validation
npm run lint    # TypeScript type-checking (tsc --noEmit)
npm run build   # Builds production Vite client bundle to dist/
npm start       # Starts production Express server on port 3000
```

## 4. Database Backup & Recovery

1. **Logical Backup:** Run `pg_dump -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" -F c -f depot_scholar360_backup.dump`.
2. **Schema Migration Parity:** `supabase/migrations/0001_initial_schema.sql` mirrors `src/db/schema.ts` for standalone Supabase PostgreSQL deployments (`supabase db push`).
3. **Recovery:** Restore via `pg_restore -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" depot_scholar360_backup.dump`.
