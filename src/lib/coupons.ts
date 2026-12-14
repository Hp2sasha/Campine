import { db } from "@/lib/db";

export type CouponRow = {
  id: number;
  code: string;
  title: string;
  description: string | null;
  type: string;
  value: number;
  maxDiscount: number | null;
  minAmount: number;
  maxUses: number;
  usedCount: number;
  perUserLimit: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
};

export type CouponErrorKey =
  | "notFound"
  | "inactive"
  | "expired"
  | "notStarted"
  | "usedUp"
  | "userLimit"
  | "minAmount";

export type CouponCheck =
  | { ok: true; coupon: CouponRow; discount: number; amount: number; original: number }
  | { ok: false; error: CouponErrorKey };

export const MAX_DISCOUNT_SAFETY = 0;

/** کد تخفیف را نرمال می‌کند: حروف بزرگ، بدون فاصله. */
export function normalizeCouponCode(raw: string) {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9_-]/g, "");
}

export function isValidCouponCodeShape(code: string) {
  return /^[A-Z0-9_-]{3,32}$/.test(code);
}

/** مبلغ تخفیف را با توجه به نوع، سقف و مبلغ سبد حساب می‌کند. */
export function computeDiscount(coupon: CouponRow, amount: number) {
  let discount =
    coupon.type === "percent"
      ? Math.floor((amount * Math.min(100, Math.max(0, coupon.value))) / 100)
      : Math.max(0, coupon.value);

  if (coupon.maxDiscount != null && coupon.maxDiscount > 0) {
    discount = Math.min(discount, coupon.maxDiscount);
  }
  // تخفیف هرگز از مبلغ سبد بیشتر نمی‌شود و مبلغ نهایی منفی نمی‌شود
  discount = Math.max(0, Math.min(discount, amount));
  return discount;
}

export function couponStatusLabel(coupon: CouponRow, now = new Date()) {
  if (!coupon.isActive) return "inactive" as const;
  if (coupon.expiresAt && coupon.expiresAt.getTime() < now.getTime()) return "expired" as const;
  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) return "scheduled" as const;
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return "usedUp" as const;
  return "active" as const;
}

/**
 * اعتبار یک کد را برای یک کاربر و یک مبلغ سبد بررسی می‌کند.
 * منبع واحد حقیقت: هم پیش‌نمایش سمت صفحه و هم پرداخت از همین استفاده می‌کنند.
 */
export async function checkCoupon(opts: {
  code: string;
  userId: number;
  amount: number;
  bookingId?: number;
  now?: Date;
}): Promise<CouponCheck> {
  const now = opts.now ?? new Date();
  const code = normalizeCouponCode(opts.code);
  if (!code) return { ok: false, error: "notFound" };

  const coupon = (await db.coupon.findUnique({ where: { code } })) as CouponRow | null;
  if (!coupon) return { ok: false, error: "notFound" };
  if (!coupon.isActive) return { ok: false, error: "inactive" };
  if (coupon.expiresAt && coupon.expiresAt.getTime() < now.getTime()) {
    return { ok: false, error: "expired" };
  }
  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) {
    return { ok: false, error: "notStarted" };
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return { ok: false, error: "usedUp" };
  }
  if (opts.amount < coupon.minAmount) return { ok: false, error: "minAmount" };

  if (coupon.perUserLimit > 0) {
    const used = await db.couponRedemption.count({
      where: {
        couponId: coupon.id,
        userId: opts.userId,
        ...(opts.bookingId ? { bookingId: { not: opts.bookingId } } : {}),
      },
    });
    if (used >= coupon.perUserLimit) return { ok: false, error: "userLimit" };
  }

  const discount = computeDiscount(coupon, opts.amount);
  return {
    ok: true,
    coupon,
    discount,
    original: opts.amount,
    amount: Math.max(0, opts.amount - discount),
  };
}

/** قیمت نهایی یک رزرو بر اساس تخفیف ذخیره‌شده روی خود رزرو. */
export function bookingTotals(opts: {
  unitPrice: number;
  seats: number;
  discount?: number | null;
}) {
  const original = opts.unitPrice * opts.seats;
  const discount = Math.max(0, Math.min(opts.discount ?? 0, original));
  return { original, discount, amount: original - discount };
}
