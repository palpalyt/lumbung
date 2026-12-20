# Demo script (15–20 minutes)

A running order for the video: what to click, which code to open, and what to say. Times are a guide.

## Before you record

1. Run `pnpm db:reset`, so the data looks exactly like the seed, then `pnpm dev`.
2. Open three browser windows:
   - **A:** the owner, `owner@sumberrejeki.id`.
   - **B (private window):** the staff member, `rina@sumberrejeki.id`.
   - **C:** Swagger at `http://localhost:3000/api/docs`.
   - The password is always `Lumbung123`.
3. Keep the terminal with `pnpm dev` visible: the Ethereal email preview links are printed there.
4. In VS Code, open these files in tabs:
   - `api/src/sales/sales.service.ts`
   - `api/src/auth/auth.service.ts`
   - `api/src/common/guards/jwt-auth.guard.ts`
   - `api/src/common/guards/roles.guard.ts`
   - `api/src/purchase-orders/po-status.ts`
   - `api/src/purchase-orders/purchase-orders.service.ts`
   - `api/src/dashboard/dashboard-math.ts`
   - `api/src/uploads/upload-rules.ts`
   - `web/src/lib/api.ts`

---

## 0:00 – Intro (1 min)

> "This is Lumbung, a mini-ERP for small Indonesian shops. The owner and staff manage products, stock, suppliers, purchase orders and sales in one place. The backend is NestJS with Prisma and SQLite; the frontend is React. I'll go through the 8 user stories, then show the code behind the important rules, then the tests."

Show the landing page (`/`) briefly, then log in as the owner.

## 1:00 – Story 7: the dashboard (2 min)

In window **A**, on `/dashboard`:

- The numbers count up. Switch **Today / 7 days / 30 days**.
- Hover the chart (revenue vs gross profit) and open **View as a table**.
- Point at the top products, **Running low** and the inventory value.

> "Gross profit is revenue minus the cost of the goods sold. Voided sales never count."

**Code:** `api/src/dashboard/dashboard-math.ts`.

- `countedSalesWhere()`: *"This one function is the rule 'only COMPLETED sales count'. Every dashboard query uses it, so I can't forget the rule somewhere."*
- `summarize()`: *"The sums are done in JavaScript, not stored in the database. Money columns are 32-bit integers, but a JavaScript number is exact up to 9 quadrillion, so a big month can't overflow. These functions are unit-tested with hand-made numbers."*

## 3:00 – Story 1: register, invite staff, deactivate (2 min)

1. Log out, then on `/register` create a new shop (any name and email). Show the validation: a weak password is rejected.
   > "Register creates the business and its owner in one transaction."
2. Log back in as the Sumber Rejeki owner. Go to **Team → Invite**, enter `dewi@example.com`, and send.
3. In the terminal, open the **Ethereal preview link**: the invite email. Click its button, set a name and password on `/accept-invite`, and you're in as staff.
4. Back as the owner, **deactivate** Dewi. Reload Dewi's tab: she is logged out.

**Code:** `api/src/auth/auth.service.ts`.

- **Passwords** are hashed with bcrypt (`register`).
- **`refresh()`:**
  > "The refresh token lives in an httpOnly cookie, so JavaScript can't read it. In the database I only store its SHA-256 hash. If the database leaks, the tokens can't be used. I use SHA-256 and not bcrypt here because bcrypt only reads the first 72 bytes, and a JWT is longer than that."
  - Each refresh revokes the old token and issues a new one (rotation).
  - `updateMany where revokedAt: null` means the same token can't be used twice.

**Code:** `api/src/common/guards/jwt-auth.guard.ts`.

> "Every request loads the user from the database, so a deactivated user is blocked immediately, even with a valid token."

## 5:00 – Story 2: products and categories (2 min)

1. **Products:** search "beras", filter **Low** stock, sort by stock. Show the pagination at the bottom.
2. **Add product**, with the SKU left empty, and drag an image into the dropzone. Save: the SKU is generated, like `SEM-4K9ZQ`.
3. Try uploading a `.txt` file: it is refused.
4. Open a product that has sales and click **Archive**:
   > "It has history, so it is archived instead of deleted."

**Code:** `api/src/uploads/upload-rules.ts`.

> "The file's mimetype and extension must both be on the list and match each other. Too large is a 413. The server names the file with a random UUID; the client's file name is never used as a path."

**Staff view:** in window **B**, open the same product. There is no cost price.

> "That's not just hidden in the UI: `hideCosts()` removes it from the API response for staff."

## 7:00 – Story 3: point of sale (3 min)

In window **B** (Rina), open **New sale**:

1. Search, add a few products, change a quantity, pick **QRIS**, and save. The button pulses to a check, and the receipt link appears.
2. Show the receipt (`INV-…`).

**Code:** `api/src/sales/sales.service.ts`, `create()`.

- **Prices** come from the database, never from the request. Each sale item stores a snapshot of the name, price and cost.
  > "If the owner changes a price tomorrow, today's receipts and profit stay correct."
- **Stock** uses `updateMany` with `where: { stock: { gte: quantity } }` inside `$transaction`:
  > "The database checks and decreases the stock in one statement. If two cashiers sell the last bottle at the same moment, only one update matches; the other one gets 0 rows and its whole transaction rolls back. Reading the stock first and then writing would let both pass."
- `assertTotalWithinLimit()`: a total over Rp 2.000.000.000 is rejected, because money is a 32-bit Int.

**Low-stock email:** sell Minyak Goreng until it hits its minimum. A **Low stock** email appears in the terminal.

> "At most one alert per product per day: `lowStockAlertedAt` remembers when we last warned."

**Void:** in window **A** (owner), open that sale and click **Void sale**. The stock comes back. In window **B**, Rina has no Void button, and the API would answer 403.

## 10:00 – Story 6: stock ledger and adjustment (1.5 min)

1. Open the product → **Stock history**. Show the movements, the running **Stock after**, who did each one, and the link to the INV.
2. Click **Adjust stock** and enter a counted number lower than the stock, with reason **Damaged** and a note. Save.
3. The ledger shows the difference, for example `-3`.

> "Every stock change writes a movement with the balance after it, so every unit is explained."

## 11:30 – Stories 4 + 5: suppliers, purchase orders, receiving (3 min)

1. **Suppliers:** add one with an email.
2. **Purchase orders → New order:**
   - The products that need restocking are at the top of the picker.
   - Add 2 items; the unit cost is prefilled from the last price.
   - Save as a draft.
3. **Send to supplier:** the confirmation says who gets the email. Open the email preview: it has a table of items and the expected date.
4. Attach the supplier's invoice (the PDF dropzone). Click it: it opens inline.
5. In window **B** (Rina), open the same PO and click **Mark received**:
   > "Staff can receive goods, but can't order or cancel."
   - The stock goes up, and the product's history shows a **Goods received** row.

**Code:** `api/src/purchase-orders/po-status.ts`.

> "The status machine is a table: DRAFT can go to ORDERED or CANCELLED, ORDERED can go to RECEIVED or CANCELLED, and the end states go nowhere. Anything else is a 400."

**Code:** `purchase-orders.service.ts`, `receiveItems()`.

> "One transaction: the stock goes up, a ledger row is written, and the cost price becomes the latest price we paid. Old sales keep their own cost snapshot, so past profit doesn't change."

## 14:30 – Story 8 recap: emails (0.5 min)

Scroll the terminal: the invite, purchase order and low-stock emails each have a preview link.

> "Emails are sent after the database commits, and a failed email is only logged. A broken mail server never breaks a sale."

## 15:00 – Security: 401, 403, 404 (2 min)

In Swagger (window **C**) or the browser:

1. Call `GET /api/products` with no token: **401**.
2. Log in as `tini@warungbutini.id` (the other shop) and open a Sumber Rejeki product URL: the **404** page.
   > "Every query filters by the businessId from the token. Another shop's product isn't 'forbidden', it's 'not found'. A 403 would tell an attacker that the id exists."
3. As Rina, open `/team`: the **403** page. The API answers 403 too (`roles.guard.ts`).

**Code:** `web/src/lib/api.ts`.

> "The access token lives only in memory. On a 401 the client calls `/auth/refresh` once and retries; if that fails, the user is logged out."

## 17:00 – Tests and coverage (2 min)

```bash
pnpm test:cov
```

- Show **125 tests passing** and **~97% coverage**. Open `api/coverage/lcov-report/index.html`.
- Open `api/test/sales.e2e-spec.ts`, test *"lets exactly one of two sales racing for the last unit succeed"*:
  > "Two sales for the last unit are sent at the same time; exactly one gets 201, the other 400, and the stock ends at 0."
- Mention:
  - The full-flow test in `dashboard.e2e-spec.ts` goes from registration to the dashboard numbers.
  - The tests run against a separate `test.db`, never the development data.

## 19:00 – Closing (0.5 min)

> "Lumbung covers CRUD, JWT with refresh tokens and roles, tenant isolation, file uploads, email notifications, search with filters and pagination, and tested stock rules. Thanks for watching."
