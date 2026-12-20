# Lumbung API

Base URL: `http://localhost:3000/api`. Interactive docs (Swagger): `http://localhost:3000/api/docs`.

- **Auth:** send `Authorization: Bearer <accessToken>`. The refresh token is an httpOnly cookie (`lumbung_refresh`, path `/api/auth`).
- **Roles:** `OWNER`, `STAFF`. "Any" means any logged-in user of the business.
- **Errors:**
  - `400` invalid input or a forbidden state change.
  - `401` not logged in, or the session expired.
  - `403` wrong role.
  - `404` not found, *or it belongs to another business*.
  - `409` duplicate value.
  - `413` file too large.
- **Lists** take `page` and `limit` (default 20, max 100) and return `{ data, meta: { page, limit, total, totalPages } }`.
- **Money** is a whole number of Rupiah (`25000` = Rp 25.000).
- **Costs:** STAFF responses never contain `costPrice`, `totalCost`, `unitCost` or `profit`.

## Auth

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create a business and its OWNER in one transaction; starts a session |
| POST | `/auth/login` | Public | Email + password → access token; sets the refresh cookie |
| POST | `/auth/refresh` | Public (cookie) | Rotate the refresh token, return a new access token |
| POST | `/auth/logout` | Public (cookie) | Revoke the refresh token, clear the cookie (204) |
| GET | `/auth/me` | Any | The current user and business |
| GET | `/auth/invites/:token` | Public | Check an invite link (business name, email) |
| POST | `/auth/accept-invite` | Public | Set name + password for an invite; creates the STAFF user |

## Team and business

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/users` | OWNER | Team members |
| GET | `/users/invites` | OWNER | Pending invites |
| POST | `/users/invite` | OWNER | Invite staff by email (link valid 48 h) |
| PATCH | `/users/:id/active` | OWNER | Deactivate or reactivate a staff member (revokes their sessions) |
| GET | `/business` | Any | Shop name, address, phone |
| PATCH | `/business` | OWNER | Update the shop details |

## Products and categories

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/products` | Any | List. Filters: `q` (name or SKU), `categoryId`, `stockStatus=in\|low\|out`, `archived`, `sort=name\|stock\|price\|newest` |
| GET | `/products/:id` | Any | One product with images |
| POST | `/products` | OWNER | Create; SKU generated if empty; opening stock becomes the first ledger entry |
| PATCH | `/products/:id` | OWNER | Update fields; `archived: false` restores |
| DELETE | `/products/:id` | OWNER | Delete, or archive if it has sales or POs (`{ archived }`) |
| POST | `/products/:id/images` | OWNER | Upload up to 5 images (`images`, JPEG/PNG/WebP, 2 MB each) |
| DELETE | `/products/:id/images/:imageId` | OWNER | Remove an image |
| GET | `/files/products/:filename` | Public | Stream a product image |
| GET | `/categories` | Any | List with product counts; `q` |
| POST | `/categories` | OWNER | Create |
| PATCH | `/categories/:id` | OWNER | Rename |
| DELETE | `/categories/:id` | OWNER | Delete (409 while products use it) |

## Sales and stock

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/sales` | Any | Record a sale: `items[{ productId, quantity }]`, `paymentMethod`, `customerName?`. Server computes prices; stock decreases atomically |
| GET | `/sales` | Any | List. Filters: `q` (number or customer), `status`, `paymentMethod`, `from`, `to`, `createdById` |
| GET | `/sales/:id` | Any | Receipt with item snapshots |
| POST | `/sales/:id/void` | OWNER | Void a completed sale; stock comes back |
| GET | `/stock/movements` | Any | Stock ledger. Filters: `productId`, `type`, `from`, `to` |
| POST | `/stock/adjustments` | OWNER | Stock opname: `productId`, `countedQuantity`, `reason`, `note?` |

## Suppliers and purchase orders

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/suppliers` | OWNER | List; `q`, `archived` |
| GET | `/suppliers/:id` | OWNER | One supplier |
| POST | `/suppliers` | OWNER | Create |
| PATCH | `/suppliers/:id` | OWNER | Update; `archived: true/false` |
| DELETE | `/suppliers/:id` | OWNER | Delete, or archive if it has POs |
| GET | `/purchase-orders` | Any | List. Filters: `status`, `supplierId`, `from`, `to` |
| GET | `/purchase-orders/:id` | Any | One PO with items and attachments |
| POST | `/purchase-orders` | OWNER | Create a DRAFT: `supplierId`, `items[{ productId, quantity, unitCost }]`, `expectedDate?`, `note?` |
| PUT | `/purchase-orders/:id` | OWNER | Replace a DRAFT's contents |
| PATCH | `/purchase-orders/:id/status` | OWNER; STAFF only for `RECEIVED` | `ORDERED` (emails the supplier), `RECEIVED` (adds stock), `CANCELLED` |
| POST | `/purchase-orders/:id/attachments` | Any | Upload an invoice or delivery note (`file`, PDF/JPEG/PNG, 5 MB) |
| GET | `/purchase-orders/:id/attachments/:attachmentId` | Any | Stream the file inline (guarded) |
| DELETE | `/purchase-orders/:id/attachments/:attachmentId` | OWNER | Remove an attachment (204) |

## Dashboard

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/dashboard` | OWNER | Revenue, profit, sales count and average for today / 7 / 30 days; 30-day chart; top 5 products; low stock; inventory value; onboarding steps |
| GET | `/dashboard/staff` | Any | Your own sales today and the low-stock list |
