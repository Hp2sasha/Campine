"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isValidCouponCodeShape, normalizeCouponCode } from "@/lib/coupons";

function str(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

function num(fd: FormData, key: string, fallback = 0) {
  const n = Number(str(fd, key).replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : fallback;
}

function dateOrNull(fd: FormData, key: string) {
  const raw = str(fd, key);
  if (!raw) return null;
  const d = new Date(`${raw}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const BACK = "/panel/admin/coupons";

/** ساخت طرح ویژه / کد تخفیف توسط مدیر. */
export async function createCouponAction(formData: FormData) {
  await requireUser(["admin"]);

  const code = normalizeCouponCode(str(formData, "code"));
  const title = str(formData, "title");
  const description = str(formData, "description");
  const type = str(formData, "type") === "amount" ? "amount" : "percent";
  const value = num(formData, "value");
  const maxDiscountRaw = str(formData, "maxDiscount");
  const maxDiscount = maxDiscountRaw ? num(formData, "maxDiscount") : null;
  const minAmount = Math.max(0, num(formData, "minAmount"));
  const maxUses = Math.max(0, num(formData, "maxUses"));
  const perUserLimit = Math.max(0, num(formData, "perUserLimit"));
  const startsAt = dateOrNull(formData, "startsAt");
  const expiresAt = dateOrNull(formData, "expiresAt");
  const isActive = str(formData, "isActive") !== "off";

  if (!isValidCouponCodeShape(code)) redirect(`${BACK}?error=invalidCode`);
  if (!title) redirect(`${BACK}?error=invalidTitle`);
  if (type === "percent" ? value < 1 || value > 100 : value < 1000) {
    redirect(`${BACK}?error=invalidValue`);
  }
  if (startsAt && expiresAt && expiresAt <= startsAt) {
    redirect(`${BACK}?error=invalidRange`);
  }

  const exists = await db.coupon.findUnique({ where: { code } });
  if (exists) redirect(`${BACK}?error=duplicate`);

  const admin = await requireUser(["admin"]);
  await db.coupon.create({
    data: {
      code,
      title,
      description: description || null,
      type,
      value,
      maxDiscount: type === "percent" && maxDiscount && maxDiscount > 0 ? maxDiscount : null,
      minAmount,
      maxUses,
      perUserLimit,
      startsAt,
      expiresAt,
      isActive,
      createdById: admin.id,
    },
  });

  revalidatePath(BACK);
  revalidatePath("/panel/admin");
  redirect(`${BACK}?created=${code}`);
}

/** فعال/غیرفعال کردن یک طرح. */
export async function toggleCouponAction(formData: FormData) {
  await requireUser(["admin"]);
  const id = num(formData, "id");
  const coupon = await db.coupon.findUnique({ where: { id } });
  if (!coupon) redirect(`${BACK}?error=notfound`);

  await db.coupon.update({
    where: { id },
    data: { isActive: !coupon!.isActive },
  });
  revalidatePath(BACK);
  redirect(`${BACK}?updated=${id}`);
}

/** حذف طرح (اگر استفاده شده باشد، غیرفعال می‌شود تا سوابق حفظ شود). */
export async function deleteCouponAction(formData: FormData) {
  await requireUser(["admin"]);
  const id = num(formData, "id");
  const coupon = await db.coupon.findUnique({
    where: { id },
    include: { _count: { select: { redemptions: true } } },
  });
  if (!coupon) redirect(`${BACK}?error=notfound`);

  if (coupon!._count.redemptions > 0) {
    await db.coupon.update({ where: { id }, data: { isActive: false } });
    revalidatePath(BACK);
    redirect(`${BACK}?updated=${id}`);
  }

  await db.coupon.delete({ where: { id } });
  revalidatePath(BACK);
  redirect(`${BACK}?deleted=${id}`);
}
