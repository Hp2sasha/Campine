# اجرای پروژه روی سیستم خودتان (گام‌به‌گام)

پیش‌نیاز: **Node.js 18.17 یا بالاتر** (نسخهٔ ۲۰ توصیه می‌شود) و `git`.

```bash
node -v    # باید v18.17+ باشد
```

---

## ۱) گرفتن کد

```bash
git clone https://github.com/Hp2sasha/Campine.git
cd Campine
git checkout arena/ad1160dd-campine     # شاخه‌ای که همهٔ این کارها روی آن است
```

> اگر از قبل کلون کرده‌اید: `git pull origin arena/ad1160dd-campine`

---

## ۲) ساخت فایل `.env`

فایل `.env` در گیت نیست (اطلاعات حساس)؛ از نمونه بسازید:

```bash
cp .env.example .env
```

مقدارها برای اجرای محلی از قبل درست‌اند. فقط اگر لازم شد:

| متغیر | توضیح |
|---|---|
| `DATABASE_URL` | `"file:./dev.db"` — همان دیتابیس نمونهٔ همراه ریپو |
| `SESSION_SECRET` | حداقل ۳۲ کاراکتر؛ با `openssl rand -base64 48` بسازید |
| `KAVENEGAR_API_KEY` | `mock` ⇒ کد پیامکی روی صفحه نشان داده می‌شود |
| `ZARINPAL_MERCHANT_ID` | `mock` ⇒ درگاه آزمایشی داخلی |

---

## ۳) نصب وابستگی‌ها

```bash
npm install
```

این دستور خودش کارهای لازم را انجام می‌دهد:

- `prisma generate` → کلاینت Prisma ساخته می‌شود
- اگر شبکه‌تان به `binaries.prisma.sh` دسترسی نداشت (فایروال/تحریم)، به‌طور خودکار
  مسیر جایگزین اجرا می‌شود و کلاینت با موتور WASM ساخته می‌شود
  (جزئیات: [RUN-WITHOUT-PRISMA-ENGINE.md](./RUN-WITHOUT-PRISMA-ENGINE.md))

---

## ۴) آماده‌سازی دیتابیس

**برای دیدن سایت با دادهٔ نمونه — فقط همین یک دستور:**

```bash
npm run db:reset
```

این کار دیتابیس را از نو می‌سازد و کاربران/سفرها/رزروها را می‌ریزد.

بعد برای امکانات جدید (کد تخفیف و امتیازدهی) دو اسکریپت کوچک هم اجرا کنید:

```bash
npm run db:migrate:coupons   # افزودن جدول‌های تخفیف و نظرسنجی سفر
npm run db:seed:demo         # چند کد تخفیف + یک سفر انجام‌شدهٔ نمونه
```

> اگر `prisma db push` به‌خاطر دسترسی نداشتن به اینترنت شکست خورد، از
> `npm run db:migrate:coupons` استفاده کنید؛ دیتابیس نمونهٔ همراه ریپو
> (`prisma/dev.db`) از قبل پر است و نیازی به reset ندارد — در این حالت
> کافی است سرور را بالا بیاورید.

---

## ۵) اجرا ✅

```bash
npm run dev
```

> خروجی موفق چیزی شبیه این است:
>
> ```
> ▲ Next.js 14.2.15
> - Local: http://localhost:3000
> ✓ Ready in 1.5s
> ```

اگر پورت ۳۰۰۰ اشغال بود:

```bash
npm run dev -- -p 3001
```

سپس در مرورگر:

```
http://localhost:3000
```

(برای بستن سرور: `Ctrl + C`)

### حالت تولید (اختیاری)

```bash
npm run build
npm run start
```

---

## ۶) ورود برای تست

ورود با **شماره موبایل + کد پیامکی** است. در حالت `mock` کد روی خودِ صفحهٔ ورود
نمایش داده می‌شود (نیازی به پیامک واقعی نیست).

| نقش | شماره |
|---|---|
| مدیر | `09121234567` |
| لیدر | `09121112233` |
| مسافر | `09351234567` |

کدهای تخفیف آماده در دیتابیس نمونه:

| کد | توضیح |
|---|---|
| `NOWRUZ25` | ۲۵٪ تخفیف تا سقف ۲ میلیون تومان |
| `WELCOME500` | ۵۰۰ هزار تومان تخفیف (حداقل سبد ۵ میلیون) |
| `SUMMER10` | نمونهٔ منقضی‌شده (برای تست خطا) |

---

---

## 🪟 اجرا روی ویندوز (PowerShell) — مهم

اگر خطای زیر را دیدید:

```
cp : Cannot find path 'C:\Windows\System32\.env.example' ...
npm error EPERM ... C:\Windows\System32\package-lock.json
```

یعنی **پروژه را دانلود نکرده‌اید و داخل پوشهٔ سیستمی ویندوز هستید.**
`C:\Windows\System32` پوشهٔ خود ویندوز است و اجازهٔ نوشتن ندارد؛ npm هم آنجا
`package.json` پیدا نمی‌کند. کافی است به پوشهٔ پروژه بروید.

### قدم ۱ — رفتن به یک پوشهٔ کاربری

```powershell
cd $HOME\Documents
```

(پوشهٔ `Documents` یا `Desktop` — هرگز `C:\Windows\...` نه)

### قدم ۲ — گرفتن پروژه

اگر Git دارید:

```powershell
git clone https://github.com/Hp2sasha/Campine.git
cd Campine
git checkout arena/ad1160dd-campine
```

اگر Git ندارید: از صفحهٔ مخزن → **Code → Download ZIP** → فایل را در
`Documents` از حالت فشرده خارج کنید → بعد `cd` به پوشهٔ `Campine`.

### قدم ۳ — بررسی اینکه در پوشهٔ درست هستید

```powershell
dir package.json
```

باید `package.json` را ببینید. اگر خطای «پیدا نشد» داد، با `cd` به پوشهٔ پروژه بروید.

### قدم ۴ — راه‌اندازی با یک دستور

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
```

این اسکریپت Node را چک می‌کند، `.env` می‌سازد، وابستگی‌ها را نصب می‌کند و
دیتابیس نمونه را آماده می‌کند.

### قدم ۵ — اجرا

```powershell
npm run dev
```

### نکتهٔ دستورها در PowerShell

دستور `cp` در PowerShell معادل `Copy-Item` است و کار می‌کند — **ولی فقط وقتی
فایل در همان پوشه باشد**. به‌جای آن می‌توانید از این استفاده کنید:

```powershell
Copy-Item .env.example .env
```

یا حتی ساده‌تر: فایل `.env.example` را در File Explorer کپی و به `.env`
تغییر نام دهید. (یا فقط `npm run setup` را بزنید؛ خودش این کار را می‌کند.)

### ترتیب کامل دستورها (ویندوز)

```powershell
cd $HOME\Documents
git clone https://github.com/Hp2sasha/Campine.git
cd Campine
git checkout arena/ad1160dd-campine
npm install
npm run setup
npm run dev
```

---

## ۷) اگر به مشکل خوردید

| خطا | راه‌حل |
|---|---|
| `SESSION_SECRET must be set` | فایل `.env` ساخته نشده → `cp .env.example .env` |
| `Cannot find module '@prisma/client'` | `npm install` کامل نشده → دوباره اجرا کنید |
| `PrismaClientInitializationError` / خطای دانلود موتور | `npm run prisma:client:offline` و دوباره `npm run dev` |
| `EADDRINUSE :3000` | پورت اشغال است: `npm run dev -- -p 3001` |
| صفحات باز می‌شوند ولی لیست خالی است | دیتابیس خالی است → `npm run db:reset` |
| بعد از تغییر `src/lib/db.ts` رفتار عوض نشد | سرور dev را ری‌استارت کنید (کلاینت کش می‌شود) |
| ویندوز: `EPERM ... C:\Windows\System32\package-lock.json` | در پوشهٔ سیستمی هستید → `cd $HOME\Documents\Campine` |
| ویندوز: `cp : Cannot find path ...` | فایل `.env.example` در آن پوشه نیست → اول به پوشهٔ پروژه بروید یا `npm run setup` بزنید |
| ویندوز: `running scripts is disabled` | `powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1` |

---

## خلاصهٔ چهارخطی (macOS / Linux)

```bash
cd مسیر/Campine
npm install
npm run setup      # .env + دیتابیس + دادهٔ نمونه
npm run dev        # → http://localhost:3000
```

## خلاصه (ویندوز / PowerShell)

```powershell
cd $HOME\Documents
git clone https://github.com/Hp2sasha/Campine.git
cd Campine
git checkout arena/ad1160dd-campine
npm install
npm run setup
npm run dev
```
