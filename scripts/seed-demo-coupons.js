#!/usr/bin/env node
/**
 * داده نمونه برای دمو: چند کد تخفیف + یک سفر گذشته + رزرو پرداخت‌شده
 * تا صفحهٔ «سفرهای انجام‌شده» و امتیازدهی و پرداخت با تخفیف قابل تست باشد.
 *
 *   node scripts/seed-demo-coupons.js
 */
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { PrismaLibSQL } = require("@prisma/adapter-libsql");
const { createClient } = require("@libsql/client");

const root = process.cwd();
const raw = process.env.DATABASE_URL ?? "file:./dev.db";
const file = raw.replace(/^file:/, "");
const url = `file:${path.isAbsolute(file) ? file : path.join(root, "prisma", file.replace(/^\.\//, ""))}`;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const coerce = (v) => (typeof v === "string" && ISO.test(v) ? Date.parse(v) : v);
const base = createClient({ url });
const client = {
  ...base,
  execute: (stmt) =>
    base.execute({
      ...stmt,
      args: Array.isArray(stmt.args) ? stmt.args.map(coerce) : stmt.args,
    }),
};
const db = new PrismaClient({ adapter: new PrismaLibSQL(client) });

const DAY = 86400000;

async function main() {
  const admin = await db.user.findFirst({ where: { role: "admin" } });
  const passenger = await db.user.findFirst({ where: { role: "passenger" } });

  const coupons = [
    {
      code: "NOWRUZ25",
      title: "طرح نوروزی",
      description: "۲۵٪ تخفیف تا سقف ۲ میلیون تومان",
      type: "percent",
      value: 25,
      maxDiscount: 2_000_000,
      minAmount: 0,
      maxUses: 100,
      perUserLimit: 1,
      expiresAt: new Date(Date.now() + 60 * DAY),
    },
    {
      code: "WELCOME500",
      title: "تخفیف خوش‌آمدگویی",
      description: "۵۰۰ هزار تومان تخفیف برای خرید بالای ۵ میلیون",
      type: "amount",
      value: 500_000,
      maxDiscount: null,
      minAmount: 5_000_000,
      maxUses: 0,
      perUserLimit: 1,
      expiresAt: new Date(Date.now() + 30 * DAY),
    },
    {
      code: "SUMMER10",
      title: "طرح تابستانه (منقضی)",
      description: "نمونهٔ کد منقضی‌شده",
      type: "percent",
      value: 10,
      maxDiscount: null,
      minAmount: 0,
      maxUses: 50,
      perUserLimit: 1,
      expiresAt: new Date(Date.now() - 5 * DAY),
    },
  ];

  for (const c of coupons) {
    await db.coupon.upsert({
      where: { code: c.code },
      update: { ...c, isActive: true, createdById: admin?.id ?? null },
      create: { ...c, isActive: true, createdById: admin?.id ?? null },
    });
  }
  console.log(`✔ ${coupons.length} coupon(s) ready`);

  // یک سفر گذشته با لیدر موجود بساز تا بخش «سفرهای انجام‌شده» پر شود
  const leader = await db.user.findFirst({ where: { role: "leader" } });
  if (!leader || !passenger) {
    console.log("! leader/passenger not found — skip demo trip");
    return;
  }

  const existing = await db.trip.findFirst({ where: { code: "TR-PAST1" } });
  const pastStart = new Date(Date.now() - 20 * DAY);
  const pastEnd = new Date(Date.now() - 17 * DAY);
  let trip = existing;
  if (!trip) {
    trip = await db.trip.create({
      data: {
        code: "TR-PAST1",
        title: "سفر گذشتهٔ نمونه — کویر ورزنه",
        destination: "ورزنه، اصفهان",
        description: "سفر نمونه‌ای که به پایان رسیده تا امتیازدهی و سوابق قابل مشاهده باشد.",
        includes: "اقامت\nصبحانه\nلیدر همراه",
        excludes: "ناهار\nبیمه",
        startDate: pastStart,
        endDate: pastEnd,
        price: 4_800_000,
        capacity: 20,
        status: "completed",
        leaderId: leader.id,
      },
    });
    console.log("✔ demo past trip created:", trip.code);
  }

  // رزرو پرداخت‌شده برای مسافر نمونه
  const booking = await db.booking.findFirst({
    where: { tripId: trip.id, passengerId: passenger.id },
  });
  const bk =
    booking ??
    (await db.booking.create({
      data: {
        code: "BK-PAST01",
        tripId: trip.id,
        passengerId: passenger.id,
        seats: 2,
        status: "completed",
        note: "دمو",
          couponCode: "NOWRUZ25",
        discount: 1_000_000,
      },
    }));

  const payment = await db.payment.findUnique({ where: { bookingId: bk.id } });
  if (!payment) {
    await db.payment.create({
      data: {
        bookingId: bk.id,
        amount: 8_600_000,
        originalAmount: 9_600_000,
        discount: 1_000_000,
        couponCode: "NOWRUZ25",
        status: "paid",
        refId: "MOCKREF-DEMO-0001",
        paidAt: pastEnd,
      },
    });
    console.log("✔ demo paid booking + payment created:", bk.code);
  } else {
    console.log("• demo booking already present:", bk.code);
  }

  // چند نظر عمومی روی یک سفر منتشرشده تا میانگین امتیاز سفر در صفحهٔ عمومی دیده شود
  const publicTrip = await db.trip.findFirst({ where: { status: "published" } });
  if (publicTrip) {
    const samples = [
      { passengerId: 6, rating: 5, comment: "مسیر و برنامه‌ریزی عالی بود، حتماً دوباره می‌آم." },
      { passengerId: 7, rating: 4, comment: "تجربهٔ خوبی بود؛ فقط زمان‌بندی کمی فشرده بود." },
    ];
    for (const s2 of samples) {
      const exists = await db.user.findUnique({ where: { id: s2.passengerId } });
      if (!exists) continue;
      await db.tripReview.upsert({
        where: { tripId_passengerId: { tripId: publicTrip.id, passengerId: s2.passengerId } },
        update: { rating: s2.rating, comment: s2.comment },
        create: { tripId: publicTrip.id, passengerId: s2.passengerId, rating: s2.rating, comment: s2.comment },
      });
      await db.leaderReview.upsert({
        where: { tripId_passengerId: { tripId: publicTrip.id, passengerId: s2.passengerId } },
        update: { rating: s2.rating, comment: null, leaderId: publicTrip.leaderId },
        create: {
          tripId: publicTrip.id,
          passengerId: s2.passengerId,
          rating: s2.rating,
          leaderId: publicTrip.leaderId,
        },
      });
    }
    console.log(`✔ public reviews seeded on trip ${publicTrip.code}`);
  }

  console.log("passenger demo account:", passenger.email, "/ phone:", passenger.phone);
}

main()
  .catch((e) => {
    console.error("✖", e.message || e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
