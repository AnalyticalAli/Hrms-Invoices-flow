# Invoicing screens audit — what repeats, what is extra

Date: 17 Dec 2026
Scope: every screen under **Finance → Invoicing** and **Billing setup** in `index.html` (13 screens).
Method: each screen was opened in the browser and its headings, cards, tabs, columns and buttons were read. Two skill sets were applied:

- **Wondelai `ux-heuristics`** (Steve Krug "Don't make me think" + Nielsen's 10 heuristics, severity 0–4).
- **Impeccable** audit, including its automatic scanner (`impeccable detect`) run on the Overview page.

No code was changed for this audit. Everything below is a recommendation.

---

## 1. The short answer

The invoicing area does its job: you can ask for timesheets, create invoices, check them, send them and record payment. The main problem is **the same information is shown in too many places**, often with **different numbers or different names**. A new finance person would ask "which number is the right one?" several times a day.

| Lens | Score | Meaning |
|---|---|---|
| UX heuristics (Krug + Nielsen) | **6 / 10** | Works, but several "huh?" moments from repetition and mismatched counts |
| Impeccable technical audit | **12 / 20** (Acceptable) | Good structure and labels; contrast and consistency need work |

---

## 2. Screen by screen

Legend: **Keep** = earns its place · **Trim** = keep the screen, remove parts · **Merge** = fold into another screen · **Question** = depends on a business decision

| # | Screen | Verdict | Why |
|---|---|---|---|
| 1 | Overview | **Trim** | Useful home, but money is shown 4 times (see section 3) and the Recent invoices table copies the full Invoices table |
| 2 | Consultant timesheets | **Keep** | The only place that lists every consultant's timesheet with a reminder button |
| 3 | Create invoice batch | **Keep** | The real work: period → upload → review hours → generate |
| 4 | Verification queue | **Keep** | Second-person check before an invoice goes out |
| 5 | Invoice & payments | **Keep / Trim** | Main list. Too many status columns (see section 4) |
| 6 | Vendor payments | **Keep** | Money going **out** to sub-vendors; nothing else shows this |
| 7 | Vendor invoice documents | **Question** | A file drawer. It does not block or unlock anything, and it is empty in sample data |
| 8 | Reports | **Merge / remove** | Almost every number repeats Overview or Invoice & payments. Only the "how old is the unpaid money" bar and the split by company are new |
| 9 | Invoice Templates | **Question** | Five tabs (library, visual designer, publishing, version history, roles). Heavy for a team that sends one invoice layout per company |
| 10 | Clients | **Keep** | Setup: who to bill, payment terms, invoice prefix |
| 11 | Consultants | **Keep / Merge** | Overlaps with Placements and with the HR Employees area |
| 12 | Placements | **Keep** | Setup: who works where, bill rate, pay rate |
| 13 | Billing calendars | **Trim** | Its "timesheets received / missing" columns and "Start batch" button repeat the Consultant timesheets page |

---

## 3. Things that repeat

### 3.1 The same unpaid money, four times on the Overview

On one screen the overdue/unpaid amount shows up as:

1. Top card **"Overdue client payments $215,480"**
2. **Needs your attention** list, filter "Overdue"
3. **Financial snapshot → "Overdue receivables $215,480"**
4. **Next 3 weeks** list of payments due

Cards 1 and 3 show the **exact same number** with different names ("client payments" vs "receivables").

**Suggestion:** keep the top card and the attention list. Remove "Overdue receivables" from the snapshot (or the whole snapshot if the top cards stay).

### 3.2 Reports repeats the Overview and the Invoices filters

| Reports tile | Already shown at |
|---|---|
| Invoices generated | Invoice & payments → All |
| Pending (not sent) | Overview "In verification" + "Ready to send" |
| Sent · unpaid | Invoice & payments → Sent · unpaid; Overview snapshot |
| Paid | Invoice & payments → Paid |
| Overdue | Overview top card; Invoice & payments → Overdue |
| Missing invoices | Overview top card; Consultant timesheets page |
| Client approval pending | Invoice & payments → Client approval column |

The **Missing invoices table** on Reports is the same list as **Consultant timesheets**, with the same "Ask for timesheet" buttons.

The **Progress summary** (button + history) is a simulated email of numbers the Overview already shows.

**Unique and worth keeping:** the aging bar (not yet due / 1–30 / 31–60 / 60+ days late) and the split by company (TalentSync vs APT IT), plus Export CSV. These could live on the Overview as one card, and the Reports page could go.

### 3.3 "Missing invoices" and "Timesheets" are the same job

- Overview top card **Missing invoices 13**
- Sidebar badge **Consultant timesheets 13**
- Timesheet approvals card on the Overview
- Reports → Missing invoices table
- Billing calendars → Timesheets missing column

Five places describe "a period ended and we don't have an invoice yet." Most of these happen because a timesheet hasn't arrived. Keep the timesheets page as the home for this, and let the others link to it.

### 3.4 The five-step strip appears on every screen

"Ask for timesheets → Create invoices → Check → Send → Get paid" with counts sits on top of 11 screens, including setup pages (Clients, Consultants, Placements, Calendars). On the Overview it's useful. On setup pages it adds noise.

**Suggestion:** show it on Overview only, or on the five work screens it describes.

### 3.5 Recent invoices on the Overview copies the full invoices table

It has the same 12 columns as Invoice & payments. On a homepage, 4 columns (invoice, client, amount, status) and a link to the full list would be enough.

### 3.6 Buttons and links that duplicate each other

| Duplicate | Where |
|---|---|
| **Billing setup** button on Overview | Also a sidebar group with the same name |
| **Start invoice batch** | Overview header, Verification queue header, Invoice & payments header, Billing calendars rows, Reports rows, sidebar |
| **Onboard consultant** | On both Consultants and Placements pages |
| **Prototype notes** | Sidebar and top bar |
| **Reports** | Two items named "Reports" in the sidebar (Invoicing and Payroll) |
| **Timesheets** | "Timesheets" under the HR section is an empty placeholder page; the real one is "Consultant timesheets" under Invoicing |
| **Settings** | Two items named "Settings" in the sidebar |

---

## 4. Details that don't help the user

### 4.1 Numbers that disagree between screens (most confusing issue)

| What | Screen A | Screen B | Screen C |
|---|---|---|---|
| Invoices being checked | Overview: **2** in verification, "1 blocked" | Verification queue: **3** ready to approve, **0** blocked | Invoice & payments: **4** in verification |
| Overdue | Overview top card: **18 invoices** | Overview attention filter: **Overdue 47** | Invoice & payments: **Overdue 18** |
| Vendor payouts | Sidebar badge: **29** | Vendor payments tab: **Open 54** | — |

Why it happens: each count is measuring something slightly different. For example, "Overdue 47" = 18 overdue client invoices **plus** 29 vendor payouts that are due. "Blocked" means one thing on the Overview and another on the queue. The user can't see that, so the numbers just look wrong.

**Suggestion:** one name = one meaning everywhere. If the attention list mixes client and vendor items, label the filter "Overdue (client + vendor)" or split them.

### 4.2 Too many status columns on the invoice list

Each invoice row shows **Invoice status**, **Payment status**, **Client approval**, **Next action**, plus **Outstanding balance** and **Due date**. That's 12 columns in total.

- **Client approval** is "Awaiting approval" on every sent invoice in the sample data, so the column tells you nothing. Your flowchart has *timesheet* approval, not *invoice* approval. **Question:** do your clients really approve invoices after receiving them? If not, remove the column.
- **Next action** already tells you what to do, so the three status columns could be reduced to one combined status (for example "Sent · 12 days late").

### 4.3 Same row, different main button

In **Needs your attention**, rows titled "Payment overdue · 52 days" sometimes show **Record payment** and sometimes **Set reminders** as the main button. Same title, different action. The user has to work out why. Each row also has a main button, a ">" button and a details toggle. That's three controls for one item.

### 4.4 Words that mean the same thing

| Used | Also used for the same thing |
|---|---|
| Consultant | Applicant name (Placements table header) |
| Entity | Company / TalentSync, APT IT |
| Overdue client payments | Overdue receivables |
| Invoice & payments (sidebar) | Invoices & payments (page title) |
| APT IT | "Aptit" (Invoice Templates heading) |
| Approval required (timesheets) | Review hours (button), Check (step 3) |

### 4.5 Screens that exist but don't connect to anything

- **Vendor invoice documents:** you can upload a vendor's invoice, but the invoice doesn't affect anything: not the client invoice, not the vendor payout. In your flowchart, this vendor invoice is the **starting point** of the vendor path. Right now it's just storage.
- **Progress summary:** a simulated email, not connected to real sending.
- **Placement margin:** shows "Pending" in most rows, so the margin your flowchart cares about isn't actually calculated anywhere.

### 4.6 Three separate "people" lists

- Finance → **Consultants**
- HR → **Employees** (placeholder)
- Payroll → employees for direct consultants

The same human can be in all three with no link between them.

---

## 5. Impeccable technical scan

Scanner run on the Overview page (`impeccable detect`). It found **one kind of problem: text contrast**. No layout, theming or pattern problems were flagged by the scanner.

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | 2 / 4 | White text on the blue primary buttons is 3.4–3.5 : 1 (needs 4.5 : 1). Sidebar section labels 2.6 : 1. Search placeholder 2.6 : 1. Blue badge text 4.1 : 1 (18 places). Good: buttons have clear spoken labels (e.g. "Send timesheet reminder to Riley Nguyen") |
| 2 | Performance | 3 / 4 | Fine for a prototype. Whole page re-renders on each action |
| 3 | Theming | 3 / 4 | Uses colour variables almost everywhere. Exception: the Reports aging bar uses four hard-coded colours |
| 4 | Responsive | 2 / 4 | Wide tables (12–13 columns) scroll sideways on small screens; cards stack correctly below 1100 px |
| 5 | Consistency (implementation integrity) | 2 / 4 | Counts and names disagree between screens (section 4.1, 4.4) |
| | **Total** | **12 / 20** | **Acceptable — real work needed on consistency and contrast** |

### Severity list

| Level | Issue |
|---|---|
| **P1 Major** | Counts disagree between screens (verification 2 / 3 / 4, overdue 18 / 47, vendor 29 / 54) |
| **P1 Major** | Primary button text contrast below WCAG AA (every blue button) |
| **P2 Minor** | Overdue money shown 4 times on Overview |
| **P2 Minor** | Reports page repeats Overview + Invoices filters |
| **P2 Minor** | Client approval column always "Awaiting approval" |
| **P2 Minor** | Two sidebar items called "Timesheets", two called "Reports", two called "Settings" |
| **P2 Minor** | Vendor invoice documents not connected to anything |
| **P3 Polish** | Five-step strip on setup pages; "Aptit" typo; "Applicant name" vs "Consultant" |

---

## 6. What earns its place (keep as is)

- **Create invoice batch.** Clear 4-step wizard, and it's the heart of the product.
- **Verification queue.** A real second check before money is asked for.
- **Invoice & payments.** One list for send, record payment and reminders.
- **Consultant timesheets.** One place to chase missing hours.
- **Vendor payments.** The only view of money going out.
- **Clients, Placements, Billing calendars.** Necessary setup.
- **Spoken labels on buttons.** Screen readers hear exactly which person or invoice a button acts on.
- **Payment reminder schedule.** Stops on its own when the client pays.

---

## 6b. Overview page audit (deep dive)

Measured in the browser: the Overview is **about 4,100 px tall (≈ 5 screens of scrolling)**. The attention list alone is 1,360 px.

| Section | Height | Verdict | Why |
|---|---|---|---|
| Header buttons (Billing setup, Start invoice batch) | — | **Trim** | "Billing setup" repeats the sidebar group |
| 5-step strip (Ask → Create → Check → Send → Get paid) | 270 px with cards | **Keep** | The clearest map of the whole flow |
| 4 top cards (In verification, Ready to send, Overdue, Missing invoices) | (same row) | **Remove 3 of 4** | In verification **2** = step "Check 2". Ready to send **1** = step "Send 1". Missing invoices **13** = step "Ask 11" + "Create 2". Only the overdue $ amount is new |
| Needs your attention | 1,360 px | **Trim** | 7 rows look identical ("Payment overdue · 52 days"); 5 filter tabs; "Overdue 47" mixes 18 client invoices with 29 vendor payouts |
| Timesheet approvals | 530 px | **Keep** | Only place on the home page for timesheet chasing |
| Financial snapshot | 370 px | **Replace** | "Overdue receivables $215,480" repeats the top card; "Outstanding $566,928" repeats step "Get paid" |
| Next 3 weeks | 560 px | **Remove or compress** | All 6 rows say the same thing: "5 Nov · Due in 10 days · Client · Client payment due". One line would do: "5 Nov · 6 invoices · $67,704 due" |
| Recent invoices | 560 px, 12 columns | **Remove or shrink** | Same table as Invoice & payments |

**Red on the page today:** overdue card icon + "18 invoices" chip, "1 blocked" chip, the red $215,480 in the snapshot, red sidebar badges (18, 29). The same overdue fact is coloured red three times.

### Proposed Overview (no Reports page needed)

```
┌ Staffing billing & invoices                       [Start invoice batch] ┐
│ ① Ask 11 ─ ② Create 2 ─ ③ Check 2 ─ ④ Send 1 ─ ⑤ Get paid 49           │  ← keeps all the counts
└─────────────────────────────────────────────────────────────────────────┘
┌ Needs your attention (top 5) ─────────────┐ ┌ Timesheet approvals ──────┐
│ Overdue · Blocked · Needs correction      │ │ Review hours / Send reminder│
│ 5 rows, grouped: "BOA · 3 invoices late"  │ │ (as today)                  │
└───────────────────────────────────────────┘ └─────────────────────────────┘
┌ Money owed to us ─────────────────────────────────── [Export CSV] ─────┐
│ Company    │ Not yet due │ 1–30 days late │ 31–60 days late │ 60+ │ Total │
│ TalentSync │   $211,552  │     $74,152    │     $70,576     │  –  │ $356,280 │
│ APT IT     │   $139,896  │     $48,576    │     $22,176     │  –  │ $210,648 │
│ Total      │   $351,448  │    $122,728    │     $92,752     │  –  │ $566,928 │
│ Received in Oct $20,592 · Owed to vendors $509,136                      │
└─────────────────────────────────────────────────────────────────────────┘
  (optional) Due soon: 5 Nov · 6 invoices · $67,704   → link
```

Colour rules for this table so the page stays calm:
- All amounts in normal text colour. Only the **31–60** and **60+** columns use red text, and only when the value is above zero.
- No red icons, no red chips, no coloured bar on the home page.
- Every cell is a link to the invoice list filtered to that company + age.
- Sidebar badges in neutral grey; red reserved for "blocked".

Result: about **2,000 px instead of 4,100 px**, the Reports page can be removed, and every number on the page appears once.

---

## 7. Suggested order of clean-up (when you decide to change code)

1. **Make counts agree.** One definition per word (overdue, blocked, in verification), used on every screen. → `/impeccable clarify`
2. **Fix button contrast.** Darken the primary blue so white text passes 4.5 : 1. → `/impeccable polish`
3. **Remove Reports.** Move the aging bar + company split onto the Overview as one card. → `/impeccable distill`
4. **Thin the Overview.** Drop the repeated "Overdue receivables", and shorten Recent invoices to 4 columns. → `/impeccable distill`
5. **Rename duplicates.** Fix the second "Timesheets" (or remove the placeholder), "Applicant name" → "Consultant", "Aptit" → "APT IT". → `/impeccable clarify`
6. **Decide on business questions** before touching these:
   - Do clients approve invoices? (keeps or removes the Client approval column)
   - Must a vendor invoice arrive before we bill the client? (decides whether Vendor invoice documents becomes a real step)
   - Do you need the full template designer, or one layout per company?
7. Final pass → `/impeccable polish`
