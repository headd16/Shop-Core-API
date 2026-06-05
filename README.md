# GearNest API

GearNest API is a production-style e-commerce backend for a gaming accessories store. I built it as a portfolio project that behaves like a real service: the code is split into NestJS modules, persistence goes through Prisma repositories, checkout uses database transactions, and operational concerns like validation, logging, rate limiting, security headers, Swagger, Docker, and seed data are included from the start.

The extra feature beyond a standard shop backend is a gamer-focused retention layer: authenticated users can keep a wishlist and a recently viewed list, which is capped to the latest 20 products.

## Stack

- Node.js, TypeScript, NestJS
- PostgreSQL with Prisma ORM
- Redis with `ioredis`
- JWT access tokens plus opaque rotating refresh tokens
- Stripe sandbox payment intents, webhooks, and refunds
- Docker and Docker Compose
- Swagger/OpenAPI at `/api/v1/docs`

## Architecture

The project uses feature modules instead of one large application service:

- `auth`: register, login, logout, refresh, email verification, password reset
- `users`: profile, password change, soft account deletion
- `products`: categories, product images, search, filters, sorting, pagination
- `inventory`: stock updates and low-stock alert publishing through Redis
- `cart`: persisted authenticated carts and total calculation
- `orders`: transactional checkout, order snapshots, order history, cancellation
- `payments`: Stripe intent creation, webhook idempotency, refunds
- `reviews`: ratings, comments, verified-purchase detection, averages
- `coupons`: percentage/fixed discounts, expiry, minimum order, usage limits
- `admin`: user management, order management, sales stats, top products
- `wishlist`: wishlist and recently viewed products

Controllers stay thin, services hold business decisions, and repositories isolate database access. The order flow is intentionally stricter than a tutorial implementation: it checks product availability, validates coupon rules, updates coupon usage limits safely, and decrements inventory inside a single database transaction.

## Getting Started

Copy the example environment:

```bash
cp .env.example .env
```

Start PostgreSQL and Redis:

```bash
docker compose up -d postgres redis
```

Install dependencies and generate Prisma Client:

```bash
npm install
npm run prisma:generate
```

Run the first migration and seed the database:

```bash
npm run prisma:migrate -- --name init
npm run seed
```

Start the API:

```bash
npm run start:dev
```

Open Swagger:

```text
http://localhost:3000/api/v1/docs
```

Seed users:

- Admin: `admin@gearnest.dev` / `Password123!`
- Customer: `player@gearnest.dev` / `Password123!`

## Docker

Build and run the full stack:

```bash
docker compose up --build
```

For a real deployment, replace every secret in `docker-compose.yml` with environment-specific secrets and run migrations separately as part of the release process:

```bash
npm run prisma:deploy
```

## Stripe Sandbox

Set these variables in `.env`:

```text
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

The payment flow is:

1. Create an order from the cart with `POST /api/v1/orders`.
2. Create a Stripe PaymentIntent with `POST /api/v1/payments/intent`.
3. Confirm the payment from a client or Stripe test tooling.
4. Stripe calls `POST /api/v1/payments/webhook`.
5. The API stores the webhook event id and updates payment/order state idempotently.

## Security Notes

- Passwords are hashed with bcrypt.
- Refresh tokens are opaque, hashed at rest, and rotated on refresh.
- JWT authentication and role-based access control are global guards.
- `helmet`, CORS allow-listing, validation pipes, and throttling are enabled globally.
- Password reset and email verification tokens are stored hashed and expire.
- Account and product deletion are soft deletes to protect historical orders.

## Useful Commands

```bash
npm run build
npm run test
npm run prisma:studio
npm run format
```

## CV Description

**GearNest API — Production-Style Gaming Accessories E-Commerce Backend**

Built a production-ready e-commerce backend using Node.js, TypeScript, NestJS, PostgreSQL, Prisma, Redis, JWT authentication, Stripe sandbox payments, role-based access control, inventory-safe checkout, coupon management, reviews, wishlist/recently-viewed features, Docker deployment, and Swagger API documentation.
