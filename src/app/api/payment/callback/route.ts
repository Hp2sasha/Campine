import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { bookingTotals, computeDiscount } from "@/lib/coupons";
import { verifyPayment } from "@/lib/zarinpal";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const authority = sp.get("Authority") ?? "";
  const status = sp.get("Status") ?? "";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  const payment = await db.payment.findFirst({
    where: { authority },
    include: { booking: { include: { trip: true } } },
  });
  if (!payment) {
    return NextResponse.redirect(new URL("/payment/result?status=failed", appUrl));
  }

  const bookingId = payment.bookingId;

  // Idempotency: اگر قبلا پرداخت شده، دوباره نزن
  if (payment.status === "paid") {
    return NextResponse.redirect(
      new URL(`/payment/result?status=success&booking=${bookingId}&ref=${payment.refId ?? ""}`, appUrl)
    );
  }

  if (status !== "OK") {
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "failed" },
    });
    return NextResponse.redirect(
      new URL(`/payment/result?status=failed&booking=${bookingId}`, appUrl)
    );
  }

  // مبلغِ زنده را از DB محاسبه کن (با تخفیفِ همان رزرو) — جلوی دستکاریِ قیمت
  const totals = bookingTotals({
    unitPrice: payment.booking.trip.price,
    seats: payment.booking.seats,
    discount: payment.booking.discount,
  });
  if (payment.amount !== totals.amount) {
    console.error(
      `[payment] amount mismatch booking=${bookingId} stored=${payment.amount} expected=${totals.amount}`
    );
    await db.payment.update({ where: { id: payment.id }, data: { status: "failed" } });
    return NextResponse.redirect(new URL(`/payment/result?status=failed&booking=${bookingId}`, appUrl));
  }

  const result = await verifyPayment({
    amountToman: totals.amount,
    authority,
  });

  if (!result.ok) {
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "failed" },
    });
    return NextResponse.redirect(
      new URL(`/payment/result?status=failed&booking=${bookingId}`, appUrl)
    );
  }

  // ثبت مصرف کد تخفیف (یک‌بار به ازای هر رزرو) + به‌روزرسانی شمارنده
  const usedCoupon = payment.booking.couponCode
    ? await db.coupon.findUnique({ where: { code: payment.booking.couponCode } })
    : null;

  const ops: unknown[] = [
    db.payment.update({
      where: { id: payment.id },
      data: {
        status: "paid",
        refId: result.refId,
        paidAt: new Date(),
        amount: totals.amount,
        originalAmount: totals.original,
        discount: totals.discount,
        couponCode: payment.booking.couponCode ?? null,
      },
    }),
    db.booking.update({
      where: { id: bookingId },
      data: { status: "paid" },
    }),
  ];

  if (usedCoupon) {
    const already = await db.couponRedemption.findUnique({
      where: { couponId_bookingId: { couponId: usedCoupon.id, bookingId } },
    });
    if (!already) {
      const amount = Math.max(
        0,
        Math.min(totals.discount, computeDiscount(usedCoupon as never, totals.original)),
      );
      ops.push(
        db.couponRedemption.create({
          data: {
            couponId: usedCoupon.id,
            userId: payment.booking.passengerId,
            bookingId,
            amount,
          },
        }),
        db.coupon.update({
          where: { id: usedCoupon.id },
          data: { usedCount: { increment: 1 } },
        })
      );
    }
  }

  // @ts-expect-error — آرایهٔ عملیاتِ Prisma
  await db.$transaction(ops);

  return NextResponse.redirect(
    new URL(
      `/payment/result?status=success&booking=${bookingId}&ref=${result.refId ?? ""}`,
      appUrl
    )
  );
}
