-- افزودن: تخفیف/کد تخفیف، نظرسنجی سفر و نظرسنجی لیدر
-- اجرا: node scripts/migrate-coupons-reviews.js
-- (SQLite است؛ ستون‌های جدید با مقدار پیش‌فرض امن اضافه می‌شوند)

-- ۱) رزرو: کد تخفیف و مبلغ تخفیف
ALTER TABLE "Booking" ADD COLUMN "couponCode" TEXT;
ALTER TABLE "Booking" ADD COLUMN "discount" INTEGER NOT NULL DEFAULT 0;

-- ۲) پرداخت: مبلغ اصلی، تخفیف و کد
ALTER TABLE "Payment" ADD COLUMN "originalAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "discount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "couponCode" TEXT;

-- ۳) کد تخفیف / طرح ویژه
CREATE TABLE IF NOT EXISTS "Coupon" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL DEFAULT 'percent',
    "value" INTEGER NOT NULL,
    "maxDiscount" INTEGER,
    "minAmount" INTEGER NOT NULL DEFAULT 0,
    "maxUses" INTEGER NOT NULL DEFAULT 0,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "perUserLimit" INTEGER NOT NULL DEFAULT 1,
    "startsAt" DATETIME,
    "expiresAt" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Coupon_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX IF NOT EXISTS "Coupon_isActive_expiresAt_idx" ON "Coupon"("isActive", "expiresAt");

-- ۴) استفاده‌های هر کد
CREATE TABLE IF NOT EXISTS "CouponRedemption" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "couponId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "bookingId" INTEGER,
    "amount" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CouponRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CouponRedemption_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_userId_idx" ON "CouponRedemption"("couponId", "userId");
CREATE UNIQUE INDEX IF NOT EXISTS "CouponRedemption_couponId_bookingId_key" ON "CouponRedemption"("couponId", "bookingId");

-- ۵) نظرسنجی خودِ سفر (جدا از امتیاز لیدر)
CREATE TABLE IF NOT EXISTS "TripReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "tripId" INTEGER NOT NULL,
    "passengerId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TripReview_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TripReview_passengerId_fkey" FOREIGN KEY ("passengerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "TripReview_tripId_passengerId_key" ON "TripReview"("tripId", "passengerId");

-- ۶) تشخیص بسته‌شدن رزروهای سفرهای تمام‌شده
-- (رزروهایی که سفرشان گذشته ولی هنوز paid مانده‌اند)
UPDATE "Booking"
SET "status" = 'completed'
WHERE "status" = 'paid'
  AND "tripId" IN (SELECT "id" FROM "Trip" WHERE "endDate" < CAST(strftime('%s','now') AS INTEGER) * 1000);
