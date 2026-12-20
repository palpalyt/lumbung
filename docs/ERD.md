# Database schema (ERD)

SQLite through Prisma. The source of truth is [`api/prisma/schema.prisma`](../api/prisma/schema.prisma).

- **Every business-owned table has a `businessId`.** Each query filters by the `businessId` from the login token, which is how one shop can never see another's data.
- **Money columns are `Int`** holding whole Rupiah.

```mermaid
erDiagram
    Business ||--o{ User : employs
    Business ||--o{ Invite : sends
    Business ||--o{ Category : has
    Business ||--o{ Product : sells
    Business ||--o{ Supplier : buys-from
    Business ||--o{ PurchaseOrder : places
    Business ||--o{ Sale : records
    Business ||--o{ StockMovement : logs
    User ||--o{ RefreshToken : "logs in with"
    Category ||--o{ Product : groups
    Product ||--o{ ProductImage : shows
    Product ||--o{ SaleItem : "sold as"
    Product ||--o{ PurchaseOrderItem : "ordered as"
    Product ||--o{ StockMovement : "moves in"
    Supplier ||--o{ PurchaseOrder : receives
    PurchaseOrder ||--|{ PurchaseOrderItem : contains
    PurchaseOrder ||--o{ Attachment : "has paperwork"
    PurchaseOrder ||--o{ StockMovement : causes
    Sale ||--|{ SaleItem : contains
    Sale ||--o{ StockMovement : causes

    Business {
        string id PK
        string name
        string address
        string phone
    }
    User {
        string id PK
        string businessId FK
        string email UK
        string passwordHash
        Role role
        bool isActive
    }
    RefreshToken {
        string id PK
        string userId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt
    }
    Invite {
        string id PK
        string businessId FK
        string email
        string tokenHash UK
        datetime expiresAt
        datetime acceptedAt
    }
    Category {
        string id PK
        string businessId FK
        string name
    }
    Product {
        string id PK
        string businessId FK
        string categoryId FK
        string sku
        Unit unit
        int costPrice
        int sellPrice
        int stock
        int minStock
        datetime archivedAt
        datetime lowStockAlertedAt
    }
    ProductImage {
        string id PK
        string productId FK
        string filename UK
        int position
    }
    Supplier {
        string id PK
        string businessId FK
        string name
        string email
        datetime archivedAt
    }
    PurchaseOrder {
        string id PK
        string businessId FK
        string supplierId FK
        string number
        PurchaseOrderStatus status
        datetime expectedDate
        int totalCost
    }
    PurchaseOrderItem {
        string id PK
        string purchaseOrderId FK
        string productId FK
        int quantity
        int unitCost
    }
    Attachment {
        string id PK
        string purchaseOrderId FK
        string filename UK
        string originalName
        string mimeType
        int size
    }
    Sale {
        string id PK
        string businessId FK
        string number
        SaleStatus status
        PaymentMethod paymentMethod
        int total
        int totalCost
    }
    SaleItem {
        string id PK
        string saleId FK
        string productId FK
        string productName
        int unitPrice
        int unitCost
        int quantity
        int subtotal
    }
    StockMovement {
        string id PK
        string businessId FK
        string productId FK
        MovementType type
        int quantity
        int stockAfter
        AdjustmentReason reason
        string saleId FK
        string purchaseOrderId FK
    }
```

## Tables

| Table | What it holds |
|---|---|
| **Business** | One shop (a tenant). Everything else hangs off it. |
| **User** | Someone who logs in: the `OWNER` or a `STAFF` member. `isActive = false` blocks login and refresh. The password is a bcrypt hash. |
| **RefreshToken** | One row per login session. Only the SHA-256 hash of the token is stored; it is rotated on every refresh and revoked on logout. |
| **Invite** | A staff invitation: the SHA-256 hash of the link token, expires after 48 hours, marked `acceptedAt` once used. |
| **Category** | A shelf group such as "Sembako". Its first 3 letters start new SKUs. The name is unique per business. |
| **Product** | Something the shop sells. Holds prices, current `stock`, `minStock`, `archivedAt` (hidden but kept for history) and `lowStockAlertedAt` (at most one alert email per day). The SKU is unique per business. |
| **ProductImage** | Up to 5 photos per product; `position` 0 is the thumbnail. `filename` is a server-generated UUID. |
| **Supplier** | Who the shop buys from; `email` receives purchase orders. Archived instead of deleted once used. |
| **PurchaseOrder** | An order to a supplier, numbered `PO-YYYYMMDD-XXXX`, moving through `DRAFT → ORDERED → RECEIVED` (or `CANCELLED`). |
| **PurchaseOrderItem** | One product line on a PO: quantity and the unit cost the supplier quoted. |
| **Attachment** | The supplier's invoice or delivery note (PDF/JPEG/PNG), linked to a PO. |
| **Sale** | One checkout, numbered `INV-YYYYMMDD-XXXX`. `total` and `totalCost` are computed by the server. `VOIDED` sales stay on record but never count. |
| **SaleItem** | One line of a sale, with **snapshots** of the product name, price and cost at the moment of sale. |
| **StockMovement** | The stock ledger: every change (`SALE`, `SALE_VOID`, `PURCHASE`, `ADJUSTMENT`), signed `quantity`, the balance `stockAfter`, who did it and the sale or PO behind it. |

## Indexes

There are indexes on the columns lists filter and sort by:

- `businessId` plus `createdAt`, `status` or `name` on the business tables.
- `sku` and `categoryId` on Product.
- `productId` plus `createdAt` on StockMovement.
- The foreign keys of the item tables.
