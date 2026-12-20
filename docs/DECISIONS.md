# Decisions

Short notes on the choices behind Lumbung, newest at the bottom of each section.

## Stack and setup

- **pnpm workspaces with `api/` and `web/`.** One repo, one `pnpm install`, and `pnpm dev` runs both apps with `concurrently`.
- **NestJS 11, not 12.** The course asked for NestJS 11; every `@nestjs/*` package is pinned to a version that supports Nest 11.
- **Prisma 6 instead of Prisma 7.** Prisma 6 talks to SQLite through its own bundled engine, so there is no native SQLite driver to compile on Windows, and its CommonJS client works with Jest and ts-jest without extra configuration.
- **SQLite with `connection_limit=1`.** SQLite allows one writer at a time anyway. With one connection, Prisma queues transactions one after another, so two sales racing for the last unit run in order and the second one sees the updated stock instead of hitting a "database is locked" error.
- **Env validation with class-validator.** The same library validates request DTOs, so there is one validation style in the whole API instead of adding Joi.
- **One `configureApp()` for `main.ts` and the tests.** Helmet, cookies, CORS, the `/api` prefix, the trimming pipe, the `ValidationPipe` and the Prisma error filter are applied in one function, so e2e tests run against exactly the same setup as production.
- **IDs are cuid strings.** They can't be guessed by counting up, and an unknown id is simply a 404.
- **Dates use a fixed UTC+7 offset.** Jakarta (WIB) has no daylight saving time, so "today" and the date in `INV-YYYYMMDD-XXXX` can be computed without a timezone library.

## Auth and access

- **Global guards instead of decorating every route.** `JwtAuthGuard` and `RolesGuard` are registered as `APP_GUARD`, so a new route is protected by default and has to opt out with `@Public()`. Forgetting a decorator can't open a hole.
- **The guard reloads the user from the database on each request.** It costs one small query, but a deactivated staff member is locked out immediately instead of after their 15-minute access token expires, and the role always comes from the database.
- **No Passport.** `@nestjs/jwt` plus a 40-line guard is easier to read and explain than a Passport strategy.
- **Refresh tokens are rotated and revoked with `updateMany(... revokedAt: null)`.** Only one request can use a refresh token, even if two tabs refresh at the same moment. The web app also shares one in-flight refresh between all callers for the same reason.
- **The refresh cookie has `path=/api/auth`**, so it is only sent to the auth routes, not with every API request.
- **Another business's record returns 404, not 403.** Every lookup includes `businessId` from the logged-in user. A 403 would confirm that the id exists in another shop.
- **Same message for unknown email and wrong password** (`401 Email or password is wrong`), so the login form can't be used to find out which emails are registered.
- **Email sending never fails a request.** `MailService.send` logs and swallows errors, and callers fire it after their transaction has committed.

## Money

- **All amounts are whole Rupiah in 32-bit `Int` columns** (max Rp 2.147.483.647). Floats are never used for money because they can't represent amounts exactly.
- **Guards keep every stored amount inside that range.** The DTOs cap a single price at Rp 100.000.000 and a line quantity at 10.000. After the server computes a sale or PO total, it rejects anything above Rp 2.000.000.000 with `400 Total is too large`. The cap is needed because even one line of 10.000 x Rp 100.000.000 would overflow the column.
- **Dashboard sums are never stored.** Revenue, profit and inventory value are added up in JavaScript (numbers are exact up to 2^53) when the dashboard is requested, so they can grow past the Int limit without breaking anything.

## Seed

- **The seed replays history in time order.** Purchase receipts and sales are sorted by time and applied one by one, so each `StockMovement.stockAfter` matches the product's real running balance.
- **The seed uses a fixed random seed**, so every `pnpm db:reset` produces the same demo story for the video.

## Products and uploads

- **Uploads go to memory first, then to disk.** Multer keeps the file in memory while the type and size are checked; only then does `FileStorageService` write it under a server-generated UUID name, and it deletes the files again if the database write fails.
- **Cost prices are removed for STAFF in the service, not hidden in the UI.** `hideCosts()` strips `costPrice`, `totalCost`, `unitCost` and `profit` from responses, so a staff member can't read them even with the browser's dev tools.
- **Archive instead of delete when history exists.** A product or supplier used by a sale or purchase order is archived (`archivedAt`), so old receipts and orders keep pointing at a real row.

## Sales and stock

- **Overselling is stopped by the database, not by a read-then-check.** Each sale line runs `updateMany({ where: { id, stock: { gte: qty } }, data: { stock: { decrement: qty } } })` inside a `$transaction`; if it matches 0 rows the whole transaction rolls back. SQLite with `connection_limit=1` also runs write transactions one at a time, which the race-condition test relies on.
- **Sale items store snapshots** (`productName`, `unitPrice`, `unitCost`), so repricing or renaming a product never rewrites an old receipt or its profit.
- **Voiding keeps the sale** with status `VOIDED` and writes `SALE_VOID` movements. The status change is a conditional update (`COMPLETED → VOIDED`), so voiding twice can't return the stock twice.
- **Every stock change writes a `StockMovement` with `stockAfter`.** The product page shows this ledger with the running balance; a product's opening stock is its first `ADJUSTMENT` movement, so the ledger always adds up to the current stock.
- **Low-stock alerts run after the commit** and mark `lowStockAlertedAt` before emailing, so the owner gets at most one email per product per Jakarta day. The email itself is not awaited, so a slow SMTP server never slows down the cashier.
- **Document numbers** (`INV-YYYYMMDD-XXXX`) count per business per Jakarta day, computed inside the same transaction as the sale.

## Suppliers and purchase orders

- **The status machine is a lookup table** (`po-status.ts`), so the allowed moves are readable at a glance and unit-tested on their own. Every change goes through one endpoint, `PATCH /purchase-orders/:id/status`.
- **Staff may only set `RECEIVED`.** Ordering and cancelling are owner decisions; confirming that goods arrived is what staff at the back door actually do.
- **Receiving sets each product's cost price to the latest unit cost.** It is the rule a shop owner understands ("what does a new one cost me?"). Old sales keep their own `unitCost` snapshot, so past profit does not change.
- **The PO unit cost comes from the owner**, unlike sale prices. It is the supplier's quote, which the server can't look up; the total is still computed on the server and capped by the money guard.
- **Only drafts can be edited** (`PUT` replaces the items). Once ordered, the PO is a promise to the supplier and only its status changes.
- **Attachments are served by a guarded route** that looks the file up through its purchase order's `businessId`, so another shop gets a 404. The web app fetches the file with the token and opens it as a blob URL, because a plain link can't send the `Authorization` header.

## Dashboard

- **"Voided sales never count" lives in one function**, `countedSalesWhere()` in `dashboard-math.ts`, which every dashboard query uses.
- **Sums are computed in JavaScript, never stored.** The service loads the last 30 days of completed sales (a few hundred rows for a small shop) and the pure functions in `dashboard-math.ts` add them up. JavaScript numbers are exact up to 9 quadrillion, so the Int column limit never applies to totals. The pure functions are unit-tested with hand-made data.
- **Top products use the sale items' cost snapshots**, so profit is what was really made at the time, even if the cost price has changed since.
- **Chart colours were checked with a colour-blindness validator.** The brand pink `accent` is too light for a line on the light card, so revenue uses `accent-strong` and profit uses `success` (they pass CVD separation). Because the pink is still slightly under 3:1 against the card, the chart has a legend and a "View as a table" option with the same numbers.
- **Staff get their own endpoint** (`/dashboard/staff`) with only their sales today and the low-stock list, instead of the owner's endpoint with fields removed.

## Testing and setup

- **One Jest config for unit and e2e tests**, so `pnpm test:cov` measures both together. E2E tests use a real SQLite file (`test.db`) migrated once in `globalSetup`, and every test starts from a clean fixture (two shops, three users).
- **The test settings are committed** as `api/test/test.env`. Every value is a fake placeholder and the database is a throwaway file, so a fresh clone can run the tests without copying anything. `setup-env.ts` refuses to run if the database URL doesn't contain "test".
- **`pnpm install` creates `api/.env` from `.env.example`** when it is missing (a one-line Node script, so it also works on Windows). The real `.env` is never committed.
- **The mail service is mocked in e2e tests** with a Jest spy on `MailService.send`, so tests assert who got which email without any network.
