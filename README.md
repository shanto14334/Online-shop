# DropbazarBD Partner API v1 — Node.js Server

DropbazarBD-এর অফিশিয়াল API ডকুমেন্টেশন (`https://dropbazarbd.com/api-docs`) অনুযায়ী তৈরি সম্পূর্ণ ওয়ার্কেবল Node.js + Express + TypeScript সার্ভার, যা GitHub-এর মাধ্যমে Render, Railway, Fly.io, DigitalOcean বা VPS-এ সরাসরি ডিপ্লয় করা যাবে।

## প্রধান ফিচারসমূহ

- **সম্পূর্ণ ১৩টি API এন্ডপয়েন্ট প্রক্সি**: Catalog, Posts, Locations (District/Thana), Orders (Preview, Place, List, Detail, Cancel) এবং Wallet।
- **নিরাপদ টোকেন ব্যবস্থাপনা**: `DROPBAZAR_API_TOKEN` এবং `DROPBAZAR_WEBHOOK_SECRET` শুধুমাত্র সার্ভারের এনভায়রনমেন্ট ভেরিয়েবলে থাকে।
- **HMAC-SHA256 Webhook Receiver**: `POST /api/webhooks/dropbazar` — কাঁচা রিকোয়েস্ট বডি (`rawBody`) ব্যবহার করে `X-Webhook-Signature` ভেরিফিকেশন (`crypto.timingSafeEqual`), টাইমস্ট্যাম্প রিপ্লে প্রটেকশন এবং `X-Webhook-Id` দিয়ে ডুপ্লিকেট ইভেন্ট প্রতিরোধ।
- **রেট লিমিট প্রটেকশন**: DropbazarBD-এর অফিশিয়াল লিমিট অনুযায়ী স্লাইডিং-উইন্ডো লিমিটার (`60/min` read, `20/min` orders, `30/min` preview, `10/min` cancel)।
- **আইডেম্পোটেন্সি সাপোর্ট**: `POST /api/dropbazar/orders` এ `Idempotency-Key` হেডার এবং `external_order_id` পাস করা হয় যাতে নেটওয়ার্ক টাইমআউটে ডুপ্লিকেট অর্ডার না হয়।
- **Docker ও Render রেডি**: `Dockerfile` এবং `render.yaml` সংযুক্ত রয়েছে।

## এনভায়রনমেন্ট ভেরিয়েবল

`.env.example` কপি করে `.env` তৈরি করুন (GitHub-এ `.env` কখনোই পুশ করবেন না):

```bash
DROPBAZAR_API_TOKEN=আপনার_dropbazarbd_bearer_token
DROPBAZAR_WEBHOOK_SECRET=আপনার_webhook_signing_secret
DROPBAZAR_BASE_URL=https://dropbazarbd.com/api/v1
CORS_ORIGINS=https://your-shop.com
PORT=3000
NODE_ENV=production
```

## লোকাল রান করার নিয়ম

```bash
npm install
npm run dev
```

প্রোডাকশন বিল্ড ও রান:

```bash
npm run build
npm run build:server
npm run start:prod
```

## GitHub দিয়ে ডিপ্লয় করার ধাপ (Render / Railway)

1. প্রজেক্টটি আপনার GitHub রিপোজিটরিতে পুশ করুন।
2. **Render.com** বা **Railway.app**-এ লগইন করে **New Web Service → Connect GitHub Repo** সিলেক্ট করুন।
3. **Build Command**: `npm install && npm run build && npm run build:server`
4. **Start Command**: `npm run start:prod`
5. **Environment Variables**-এ যুক্ত করুন:
   - `DROPBAZAR_API_TOKEN` (DropbazarBD ড্যাশবোর্ড → API ইন্টিগ্রেশন → API কি)
   - `DROPBAZAR_WEBHOOK_SECRET` (DropbazarBD ড্যাশবোর্ড → API ইন্টিগ্রেশন → Webhook)
   - `NODE_ENV=production`
6. ডিপ্লয় শেষ হলে DropbazarBD ড্যাশবোর্ডে গিয়ে Webhook URL দিন:
   `https://<your-deployed-domain>/api/webhooks/dropbazar`

## API এন্ডপয়েন্ট তালিকা

| Method | Server Route | Upstream DropbazarBD Route |
| --- | --- | --- |
| `GET` | `/api/health` | হেলথ চেক |
| `GET` | `/api/status` | সার্ভার কনফিগারেশন ও লিমিট |
| `GET` | `/api/dropbazar/categories` | `GET /categories` |
| `GET` | `/api/dropbazar/categories/:id/products` | `GET /categories/{id}/products` |
| `GET` | `/api/dropbazar/products` | `GET /products` |
| `GET` | `/api/dropbazar/products/:id` | `GET /products/{id}` |
| `GET` | `/api/dropbazar/posts` | `GET /posts` |
| `GET` | `/api/dropbazar/posts/:groupId` | `GET /posts/{groupId}` |
| `GET` | `/api/dropbazar/districts` | `GET /districts` |
| `GET` | `/api/dropbazar/districts/:id/thanas` | `GET /districts/{id}/thanas` |
| `POST` | `/api/dropbazar/orders/preview` | `POST /orders/preview` |
| `POST` | `/api/dropbazar/orders` | `POST /orders` |
| `GET` | `/api/dropbazar/orders` | `GET /orders` |
| `GET` | `/api/dropbazar/orders/:id` | `GET /orders/{id}` |
| `POST` | `/api/dropbazar/orders/:id/cancel` | `POST /orders/{id}/cancel` |
| `GET` | `/api/dropbazar/wallet` | `GET /wallet` |
| `POST` | `/api/webhooks/dropbazar` | Signed Webhook Receiver |
