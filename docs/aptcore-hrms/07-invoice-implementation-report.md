# 07 — Invoice Improvement Implementation Report

**Date:** 2026-11-27  
**Scope:** Phases 1–4 of the invoice management improvement roadmap  
**Primary artifact:** `index.html`  
**Status:** Implemented — Validation Pending (manual UAT)

---

## Summary

Template Builder branding now drives live invoice rendering through **generation-time snapshots**. Create/Edit, email RBAC gates, logo upload, and seed/copy consistency were completed in the existing prototype without a parallel invoice system.

---

## Phase 1 — Template Builder, branding, integration

| Item | Result |
|------|--------|
| Create / edit / duplicate / archive / delete templates | Done (`ACT.tbAction`) |
| Logo upload / preview / replace / remove | Done (PNG, JPG, WebP, SVG ≤ 350 KB; SVG sanitized) |
| Branding fields | Company name/address/email/phone, accent, heading, prefix, field toggles, payment instructions, notes, footer |
| Wire TB → generation | `tbSnapForEntity` snapshotted onto each new invoice in `ACT.generate` |
| Wire TB → `invoiceDoc` | Renders logo, accent band, heading, optional fields, notes/footer from snapshot |
| Issued invoices immutable | Snapshots on invoices; live TB edits do not rewrite them |
| Persistence | `sessionStorage` key `STORE_KEY + '-templates'` via `saveTB` / `loadTB` |

## Phase 2 — Create / Edit invoice

| Item | Result |
|------|--------|
| Batch create path | Preserved; gated by `canPerm('create')` |
| Listing Edit action | `invMenu` → Edit invoice… |
| Edit modal | Hours, rate, PO, tax, adjustment (+ reason); status lockdown |
| Verification `fix*` helpers | Unchanged |

## Phase 3 — Email workflow

| Item | Result |
|------|--------|
| Standard Invoice / Payment Reminder | Preserved selector + templates |
| Branding in email preview | Uses invoice template snapshot |
| Attachment limit | 25 MB constant enforced on send path |
| Seed “auto” reminder labels | Corrected to “Payment reminder (manual)” |
| RBAC | `send` / `payments` / `create` / `select` gates enforced for HR role preview |

## Phase 4 — Validation & cleanup

| Item | Result |
|------|--------|
| JS syntax verification | Passed (`scripts/verify-invoice-js.mjs`) |
| Tracker updates | I-01, I-02, I-03, I-05, I-08, I-10, I-11 → Implemented / Validation Pending |
| Applicator scripts | `scripts/apply-invoice-improvements*.mjs` (one-shot; already applied) |

---

## Business rules preserved

- Verify-before-send  
- 3-way verification checks  
- Manual reminders only  
- Partial payment reason required; overpayment blocked  
- Client approval ≠ payment  
- Invoice date = period end; numbering `{prefix}-{MMYY}-{seq}`  

---

## Suggested UAT checklist

1. Templates → edit TalentSync → upload logo → save → publish.  
2. Create batch for a TalentSync placement → preview shows logo/accent/heading.  
3. Change template accent after generate → old invoice preview unchanged.  
4. Invoices → ⋯ → Edit invoice on an awaiting row → change hours → save → verification reflects change.  
5. Verified invoice → Compose email → Standard Invoice / Reminder switch → send (simulated).  
6. Roles → HR → disable Send → open email blocked; disable Create → batch blocked.  
7. Soft-refresh page → templates and logos still present (sessionStorage).

---

## Out of scope (unchanged)

- Real PDF / SMTP / DB  
- Multi-line commercial items / discount / shipping (I-06 — needs stakeholder confirmation)  
- Auto-send reminders  
