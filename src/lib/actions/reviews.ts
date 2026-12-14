"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { sanitizeText, assertOrigin } from "@/lib/sanitize";

function rating(raw: FormDataEntryValue | null) {
  const n = Number(String(raw ?? ""));
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= 1 && r <= 5 ? r : null;
}

/**
 * مسافر برای یک سفرِ انجام‌شده، هم به «خودِ سفر» و هم به «لیدر» امتیاز ۱ تا ۵
 * می‌دهد. اگر قبلاً امتیاز داده باشد، همان رکوردها ویرایش می‌شوند.
 */
export async function submitTripRatingsAction(formData: FormData) {
  assertOrigin();
  const user = await requireUser();
  const bookingId = Number(String(formData.get("bookingId") ?? ""));
  const tripRating = rating(formData.get("tripRating"));
  const leaderRating = rating(formData.get("leaderRating"));
  const tripComment = sanitizeText(String(formData.get("tripComment") ?? ""), 1000);
  const leaderComment = sanitizeText(String(formData.get("leaderComment") ?? ""), 1000);

  if (!tripRating || !leaderRating) {
    redirect(`/panel/bookings/${bookingId}/review?error=rating`);
  }

  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { trip: true },
  });

  if (!booking || booking.passengerId !== user.id) {
    redirect("/panel/bookings?error=notfound");
  }

  // فقط برای سفرهای انجام‌شده و پرداخت‌شده
  const tripEnded =
    booking.trip.endDate.getTime() < Date.now() || booking.trip.status === "completed";
  const statusOk = ["paid", "completed"].includes(booking.status);
  if (!tripEnded || !statusOk) {
    redirect(`/panel/bookings/${bookingId}/review?error=noteligible`);
  }

  const common = {
    tripId: booking.tripId,
    passengerId: user.id,
  };

  await db.$transaction([
    db.tripReview.upsert({
      where: { tripId_passengerId: { tripId: booking.tripId, passengerId: user.id } },
      update: { rating: tripRating, comment: tripComment || null },
      create: { ...common, rating: tripRating, comment: tripComment || null },
    }),
    db.leaderReview.upsert({
      where: { tripId_passengerId: { tripId: booking.tripId, passengerId: user.id } },
      update: {
        rating: leaderRating,
        comment: leaderComment || null,
        leaderId: booking.trip.leaderId,
      },
      create: {
        ...common,
        rating: leaderRating,
        comment: leaderComment || null,
        leaderId: booking.trip.leaderId,
      },
    }),
  ]);

  revalidatePath("/panel/history");
  revalidatePath(`/panel/bookings/${bookingId}/review`);
  revalidatePath(`/trips/${booking.tripId}`);
  revalidatePath("/trips");
  revalidatePath("/leaders");
  revalidatePath(`/leaders/${booking.trip.leaderId}`);
  redirect(`/panel/bookings/${bookingId}/review?saved=1`);
}

/** سازگاری با نسخهٔ قبلی: فقط امتیاز لیدر (صفحات قدیمی که هنوز از این استفاده می‌کنند). */
export async function submitLeaderReviewAction(formData: FormData) {
  const tripRating = rating(formData.get("tripRating"));
  if (tripRating) {
    formData.set("leaderRating", String(tripRating));
    formData.set("tripRating", String(tripRating));
    return submitTripRatingsAction(formData);
  }
  const fallback = formData.get("rating");
  formData.set("tripRating", String(fallback ?? "5"));
  formData.set("leaderRating", String(fallback ?? "5"));
  return submitTripRatingsAction(formData);
}
