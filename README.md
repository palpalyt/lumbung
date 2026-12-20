# Lumbung

A mini-ERP for small Indonesian shops (UMKM): products, stock, suppliers, purchase orders and sales in one place.

> Work in progress. The full README (screenshots, user stories, architecture, tests) is written when the features are done.

## Run it

```bash
pnpm install
cp api/.env.example api/.env
pnpm db:reset
pnpm dev
```

Web: http://localhost:5173 · API: http://localhost:3000/api · Swagger: http://localhost:3000/api/docs
