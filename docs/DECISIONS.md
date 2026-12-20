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
