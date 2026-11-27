# 02 — Invoice Management

**Baseline:** Prior [Invoice Management Audit](a824e28f-864a-4db5-bb3f-c70daca9962e) re-verified against current `index.html`.  
**Scope:** Finance → Invoicing + Billing setup dependencies.  
**Runtime:** Simulated only (`index.html` L12–15).

---

## 1. Existing architecture

| Layer | Detail | Evidence |
|-------|--------|----------|
| Routes | overview, batch, verify, invoices, templates, vendor, vendordocs, reports | `VIEWS` L3502 |
| Models | Invoice via `inv()`, clients, placements, periods, payments, emails | `seed()` L1738+ |
| Live templates | `ENTITIES` TS / AP | L1684–1687 |
| Designer | `TB` object + `tbConfig` / snapshots | Template Builder |
| Persistence | Memory + `sessionStorage` (+ TB store) | `STORE_KEY`, `TB_STORE_KEY` |

### Dependency map

```
Clients / Placements / Calendars / ENTITIES
        ↓
  Create batch (vBatch) → generate() → invoices[]
        ↓
  Verification (checks / mAudit / approve)
        ↓
  Compose email (mEmail / sendEmail) → sent
        ↓
  Payments (savePayment) / Reminders (manual)
        ↓
  Preview (invoiceDoc)  [HTML mock PDF]

TB / tbPage ──✓── published config snapshotted into generate() → invoiceDoc()
```

---

## 2. Complete invoice lifecycle

| Status (`WF` L1983) | Meaning |
|---------------------|---------|
| `draft` | Generated, not submitted / saved as draft |
| `awaiting` | Awaiting verification |
| `correction` | Returned / Rejected — maker fixes |
| `verified` | Ready to send |
| `sent` | Email recorded; payment tracking starts |

**Client approval** is tracked separately once sent (`approval` object; L1986–1990) and is independent of verification and payment.

**Payment status** (`payStatus` L1973): Not Paid / Partially Paid / Paid — only when `status==='sent'`.

```mermaid
stateDiagram-v2
  [*] --> draft: generate mode=draft
  [*] --> awaiting: generate submit
  draft --> awaiting: submit path
  awaiting --> verified: approve
  awaiting --> correction: return
  correction --> awaiting: fix + resubmit
  verified --> sent: sendEmail
  sent --> sent: payment / reminder / approval update
```

---

## 3. Billing configuration

| Concern | Behavior | Class | Evidence |
|---------|----------|-------|----------|
| Client recurrence | weekly/biweekly/monthly/yearly/custom | Verified Existing | calendars / `saveRule` |
| Period generation | From rules | Verified Existing | period helpers ~1862+ |
| Terms | Client default; placement override | Verified Existing | ASSUMPTIONS L4057 |
| PO | required/optional/none | Verified Existing | client + checks |
| Recipients | Multiple + primary + contact CC | Verified Existing | L1693–1704, email helpers |
| Placement readiness | bill, pay, tsFormat, entity, dates | Verified Existing | readiness helpers ~2098 |

---

## 4. Timesheet verification

| Step | Behavior | Evidence |
|------|----------|----------|
| Batch upload | PNG/JPG/PDF, 10 MB, OCR **simulated** | `vBatch` steps ~2961+ |
| Receipt tracking | Sparse `timesheets` map | L1732–1735 |
| 3-way `checks()` | Party, hours vs expected, rate vs placement, pay rate, recipient, template | L2006–2031 |
| Approve gate | Blocked on mismatches | `ACT.approve` ~4610 |
| Late TS reason | Field on invoice | seed + UI |

**Note:** Nav “Timesheets” module is a stub — operational timesheets live inside the **invoice batch** flow, not Employee → Timesheets.

---

## 5. Invoice creation and editing

### Create (Verified Existing)

`#/batch` → `vBatch` — 4 steps: Period & consultants → Upload → Review hours → Generate (`ACT.generate` ~4580).

- Numbering: client prefix + MMYY + seq (`invNoParts` ~1976)  
- Total: `hours * rate + tax + adj` (`invTotal` ~1970)  
- No multi-line commercial items, discount, or shipping — **Confirmed Missing**

### Edit

| Expected | Finding | Class |
|----------|---------|-------|
| Edit on listing | `invMenu` → Edit invoice… (`openEditInvoice`) | Implemented |
| Dedicated edit screen | `mEditInv` modal — hours, rate, PO, tax, adj | Implemented |
| Status lockdown | Editable only for draft / awaiting / correction | Implemented |
| Verification fixes | `fixHours` / `fixPO` / `fixRate` still available | Verified Existing |
| Post-send financial edit | Locked outside editable statuses | Verified Existing |

---

## 6. Template Builder

| Capability | Status | Evidence |
|------------|--------|----------|
| Name, heading, company, address, accent, toggles | Full | `tbConfig` / `tbDesignerBody` |
| Logo image upload | Implemented | PNG/JPG/WebP/SVG, 350 KB, SVG sanitize |
| Library / versions / archive / duplicate / delete | Local prototype | `ACT.tbAction` |
| Entity link | `entityKey` TS/AP | Published template resolves per entity |
| Drives `invoiceDoc` | **Yes via snapshot** | `tbSnapForEntity` → `generate` → `invoiceDoc` |

**I-01:** Live invoices store `templateSnap` at generation; editing TB does not rewrite issued invoices.

---

## 7. Email workflows

Single composer: `mEmail` (~3807+).

| Type | When | Behavior |
|------|------|----------|
| Standard Invoice | verified or sent | Full total; may set `sent` |
| Payment Reminder | sent && balance > 0 | Balance-focused; history only |

- Reminders are **manual** (comments ~2054; settings suggest dates only)  
- Seed labels saying “auto” reminder are **data fiction** (L1742, N2 L1821) — UX Improvement / inconsistency  
- “Custom message” type: **Confirmed Missing**  
- Attachments: simulated PDF row; 25 MB text not enforced  
- Failure: `settings.simulateFailure`  
- Bulk send: `bulkSendNow` bypasses full compose — **Potential Risk / Needs Confirmation**

---

## 8. Payment tracking

| Rule | Status | Evidence |
|------|--------|----------|
| Record payment modal | Existing | `mPayment` / `savePayment` |
| Partial requires reason | Existing | savePayment rules |
| Overpayment blocked | Existing | Prior audit |
| Balance = total − paid | Existing | `balance` L1972 |
| Reversals | Missing | ASSUMPTIONS L4060 |
| Real gateway | Missing | Simulation header |

---

## 9. Reminder logic

| Item | Finding |
|------|---------|
| Settings UI | Reminder settings (`REM_DEFAULT` ~1909) |
| Auto-send | **Not implemented** — dates are suggestions |
| `canRemind` | Gates reminder send |
| Channels / max attempts | Configured in settings prototype |

---

## 10. Role-based permissions

| Permission toggle (TB) | Actually enforces |
|------------------------|-------------------|
| Customize templates | Yes (TB actions) |
| Create invoices | Banner only — batch ungated |
| Select templates | Banner only |
| Send invoices | Not checked in sendEmail |
| Record payments | Not checked in savePayment |

**Backend RBAC:** N/A. **I-05 P1** if roles are in product scope.

---

## 11. Confirmed missing functionality

1. Logo image upload for templates/invoices  
2. Full Edit Invoice screen / listing Edit  
3. Multi-line item CRUD; discount; shipping  
4. Real PDF generation  
5. TB → `invoiceDoc` / batch wiring  
6. Email type “Custom message”  
7. Real SMTP / APIs / DB  
8. Enforced create/send/payment RBAC outside TB  
9. Payment-instructions field; ship-to; configurable field labels  

---

## 12. Prioritized UX issues

| ID | Issue | Priority | Class |
|----|-------|----------|-------|
| I-01 | TB disconnected from live invoices | P1 | Confirmed Missing wiring |
| I-02 | No Edit on listing | P1 | Confirmed Missing |
| I-03 | No logo upload | P1 | Confirmed Missing |
| I-05 | RBAC toggles don’t gate flows | P1 | Potential Risk |
| I-04 | Email type discoverability history | P2 | UX Improvement (largely restored) |
| I-06 | No discount/shipping | P2 | Confirmed Missing (if required) |
| I-07 | Simulated PDF only | P2 | Confirmed Missing |
| I-08 | TB prefix/currency unused | P2 | UX Improvement |
| I-09 | Orphaned canvas/drag code | P3 | Dead code |
| I-10 | Seed “auto” reminder copy | P3 | UX Improvement |
| I-11 | Attachment size not enforced | P3 | Potential Risk |
| UX-table | Wide tables ~1600px | P2 | UX Improvement |

---

## 13. Recommended implementation phases

Preserve business rules: verify-before-send; 3-way checks; manual reminders; partial payment reason; client approval ≠ payment.

### Phase 1 — Trust & wiring
1. Freeze email-type UX to one behavior  
2. Label TB as preview-only **or** wire published branding into `invoiceDoc`  
3. Enforce or remove create/send/payment toggles  

### Phase 2 — Edit / create polish
1. Listing Edit → reuse `fix*` with status lockdown  
2. Keep batch as sole create path  

### Phase 3 — Branding
1. Logo upload into TB + live doc once wired  
2. Bind or hide unused prefix/currency  
3. Remove or finish canvas remnant  

### Phase 4 — UX / a11y
1. Responsive table strategy  
2. Align seed reminder copy with manual rule  
3. Document simulated limits consistently  

**No backend required for prototype phases.** Highest regression risk: `sendEmail` gates and shared `invoiceDoc`.

---

## 14. Established business rules to preserve

From code + Prototype notes (`ASSUMPTIONS` L4054–4068):

- Invoice date = period end (assumption #2)  
- Numbering = `{prefix}-{MMYY}-{seq}` (assumption #1)  
- Verification after generate, before send  
- Reminder automation off — user-initiated only  
- Vendor payout independent of client payment unless product changes “pay when paid”  
- Placement is source of truth for rates/template/format  

Next: [03 — Payroll](./03-payroll-management.md) · Tracker: [06](./06-implementation-tracker.md)
