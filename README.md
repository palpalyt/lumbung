# Lumbung

**A mini-ERP for small Indonesian shops (UMKM): products, stock, suppliers, purchase orders and sales in one place, so the shop stops counting stock in a notebook.**

*Lumbung* means "granary", the place a village keeps what it has.

![Owner dashboard](docs/screenshots/dashboard.png)

| Point of sale | Purchase order | Product with stock history |
|---|---|---|
| ![New sale](docs/screenshots/point-of-sale.png) | ![Purchase order](docs/screenshots/purchase-order.png) | ![Product](docs/screenshots/product.png) |

**Live demo:** _coming soon_ · **Video walkthrough:** see [`youtube.link`](youtube.link)

### Demo accounts

All demo accounts use the password **`Lumbung123`**. They are created by `pnpm db:reset`.

| Who | Email | Role | Business |
|---|---|---|---|
| Sri Wahyuni | `owner@sumberrejeki.id` | OWNER | Toko Sumber Rejeki |
| Rina | `rina@sumberrejeki.id` | STAFF | Toko Sumber Rejeki |
| Budi | `budi@sumberrejeki.id` | STAFF | Toko Sumber Rejeki |
| Bu Tini | `tini@warungbutini.id` | OWNER | Warung Bu Tini (a second shop, to show isolation) |

## Why I built this

Many small shops around campus run on a notebook or a spreadsheet:

- stock is counted by eye;
- reorders happen when a customer asks for something that has run out;
- nobody knows the real profit after a busy month.

Big ERP systems are too heavy and too expensive for a *toko kelontong*. Lumbung does the few things such a shop needs, and does them correctly:

- a fast checkout that can never sell stock that isn't there;
- a stock ledger that explains every unit;
- purchase orders that email the supplier;
- a dashboard that shows real gross profit.

It is my final project for **Framework Programming** (Informatics ITS), built with NestJS and React.

## User stories

1. **Owner registers a business and invites staff.**
   - An owner signs up with their shop and invites staff by email.
   - Staff accept the invite and set their own password.
   - The owner can deactivate a staff member, which ends their sessions at once.
2. **Owner manages products and categories.**
   - Each product has a name, SKU (auto-generated if left empty), category, unit, cost and selling price, stock, minimum stock, a description and up to 5 photos.
   - A product that was ever sold or ordered is archived instead of deleted.
3. **Staff and owner record sales.**
   - The point-of-sale screen covers search, cart, quantities, payment method (cash, transfer, QRIS) and an optional customer.
   - The server recomputes every price and decreases stock atomically, so two cashiers can never sell the same last unit.
   - Each sale gets a number like `INV-20261221-0001`.
4. **Owner manages suppliers and purchase orders.**
   - A purchase order (`PO-…`) moves `DRAFT → ORDERED → RECEIVED`, or is `CANCELLED`.
   - Sending it emails the supplier a clean order with the items and the expected date.
5. **Owner or staff receive goods.**
   - Marking a PO received adds every item to stock, writes the ledger and updates each cost price, in one transaction.
   - The supplier's invoice or delivery note is attached to the PO.
6. **Owner does a stock count (stock opname).**
   - Enter the counted quantity and a reason (damaged, expired, lost, count correction).
   - Every product has a stock history: each movement, the balance after it, who did it, and a link to the sale or PO.
7. **Owner sees the dashboard.**
   - Revenue, gross profit, number of sales and average sale for today, 7 days and 30 days.
   - A 30-day revenue vs profit chart, the top 5 products by quantity and by profit, the low-stock list and the inventory value.
   - Voided sales never count.
8. **Everyone gets email notifications.**
   - Staff invite.
   - Purchase order to the supplier.
   - Low-stock alert to the owner, at most once per product per day.

## Roles and permissions

Enforced on the server: a wrong role gets **403**, and another shop's record gets **404**, so the API never reveals that it exists.

| Action | OWNER | STAFF |
|---|---|---|
| Business settings, invite and deactivate staff | ✅ | ❌ 403 |
| Create, edit and archive products and categories; set prices | ✅ | ❌ 403 |
| View products | ✅ with cost price | ✅ cost price removed from the response |
| Record a sale | ✅ | ✅ |
| Void a sale (stock comes back) | ✅ | ❌ 403 |
| Manage suppliers; create and send purchase orders | ✅ | ❌ 403 |
| Receive a purchase order, attach the invoice | ✅ | ✅ |
| Stock adjustment | ✅ | ❌ 403 |
| Dashboard | ✅ revenue, profit, inventory value | "My sales today" and low stock |

## Tech stack

| Piece | Why |
|---|---|
| **NestJS 11** | Required by the course. Modules, guards, pipes and filters give a clear place for auth, validation and error handling. |
| **Prisma + SQLite** | Typed queries, migrations and transactions with zero database setup: the database is one file. Prisma also means no hand-written SQL strings, so there is no SQL injection. |
| **JWT (access + refresh)** | A short-lived access token kept in memory, plus a refresh token in an httpOnly cookie that is rotated and stored hashed (SHA-256). |
| **class-validator** | Every request body and query is validated by a DTO; unknown fields are rejected. |
| **Multer** | File uploads checked by mimetype and extension, with size limits (413) and server-generated file names. |
| **Nodemailer + Ethereal** | Real SMTP in production. In development, a free test inbox prints a preview link for every email. |
| **React 19 + Vite** | Fast dev server; a small, modern frontend. |
| **TanStack Query** | Server state with caching, loading states and refetching after a mutation. |
| **React Hook Form + Zod** | Forms with client-side validation that mirrors the server rules. |
| **Tailwind CSS v4** | The design tokens live in one `@theme` block. No component library: about 15 small components of our own. |
| **Recharts, motion** | The dashboard chart; small, reduced-motion-aware animations. |
| **Jest + Supertest** | End-to-end tests against a real (separate) SQLite database, plus unit tests for the pure logic. |

## Architecture

```mermaid
flowchart LR
    subgraph Browser
      W[React app<br/>TanStack Query<br/>access token in memory]
    end
    subgraph API[NestJS API /api]
      G[Guards<br/>JWT, Roles, Throttler] --> C[Controllers + DTO validation]
      C --> S[Services<br/>business rules, transactions]
      S --> P[(Prisma<br/>SQLite)]
      S --> F[(Uploads folder<br/>images, invoices)]
      S -. after commit .-> M[Mail service<br/>Nodemailer]
    end
    W -- "JSON + Bearer token" --> G
    W -- "httpOnly refresh cookie" --> G
    M --> E[SMTP / Ethereal]
```

- **Every request** passes the global guards in order: throttling, then the JWT (which loads the user and checks `isActive`), then roles.
- **Every query is scoped** by the `businessId` from the token, never by a value from the client.
- **Emails are sent after the transaction commits**, and a failed email is logged, never turned into a failed request.

More detail:

- [`docs/ERD.md`](docs/ERD.md): the database schema.
- [`docs/API.md`](docs/API.md): every endpoint.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): why things are the way they are.
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md): the video walkthrough.

## Run it

You need **Node 22+** and **pnpm**. It works on Windows, macOS and Linux.

```bash
pnpm install     # also creates api/.env from api/.env.example
pnpm db:reset    # creates the SQLite database and fills it with demo data
pnpm dev         # API on :3000 and web on :5173
```

- **Web:** http://localhost:5173
- **API:** http://localhost:3000/api
- **Swagger:** http://localhost:3000/api/docs

Emails: with `SMTP_HOST` empty, the API console prints an **Ethereal preview link** for every email it sends. Open that link to see the email.

## Tests

```bash
pnpm test:e2e    # end-to-end tests only
pnpm test        # unit + end-to-end
pnpm test:cov    # with a coverage report (api/coverage/lcov-report/index.html)
```

**125 tests, 97.4% statement coverage and 98.6% line coverage** of the backend. Coverage excludes `main.ts`, modules, DTOs and the seed.

The tests use a separate database (`api/prisma/test.db`, configured in `api/test/test.env`). Before each test, the database is cleaned and seeded with two shops: one with an owner and a staff member, and one with only an owner.

What they cover:

- **Auth:** register, login, refresh rotation, logout, wrong password, no token, deactivated user, invite → accept → login.
- **Isolation and roles:** another shop gets 404; staff on owner routes get 403.
- **Uploads:** PNG, JPEG and WebP; wrong type 400; too large 413; PDF invoices.
- **Sales:** stock decreases with ledger rows; selling more than the stock is rejected with nothing changed; **two sales racing for the last unit, exactly one wins**; voids; "Total is too large".
- **Purchase orders:** every valid and invalid status move, receiving adds stock, receiving twice is 400.
- **Adjustments, emails and the dashboard** numbers.
- **One full flow** from registration to the dashboard.

## Project structure

```
lumbung/
  api/                      NestJS API
    prisma/                 schema, migrations, seed (+ seed images)
    src/
      auth/ users/ business/            accounts, sessions, team
      products/ categories/ uploads/    catalogue and files
      sales/ stock/                     point of sale, ledger, adjustments, low-stock alerts
      suppliers/ purchase-orders/       buying stock
      dashboard/                        numbers (pure functions in dashboard-math.ts)
      mail/                             Nodemailer + HTML templates
      common/                           guards, decorators, pagination, money, time helpers
    test/                   end-to-end tests and helpers
  web/                      React app
    src/
      components/           ~15 small UI components built on the design tokens
      features/             pieces tied to one feature (auth, products, sales, stock, …)
      pages/                one file per screen
      lib/                  api client, formatting, types, small hooks
  docs/                     ERD, API, decisions, demo script, screenshots
```

## Stretch ideas

- Barcode scanning on the point-of-sale screen (camera or USB scanner).
- Printable / WhatsApp-shareable receipts.
- Average-cost inventory valuation instead of "latest cost".
- Customer accounts with *kasbon* (pay later) balances.
- Offline mode for the cashier when the internet drops.
- Multiple outlets (branches) per business with stock transfers.
