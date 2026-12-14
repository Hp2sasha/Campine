import Link from "next/link";
import { getDict, getLocale } from "@/lib/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatToman, tripDays } from "@/lib/format";
import { bookingTotals } from "@/lib/coupons";
import PanelShell, { StatCard } from "@/components/PanelShell";

export const dynamic = "force-dynamic";

function Stars({ value, className = "" }: { value: number; className?: string }) {
  const full = Math.round(value);
  return (
    <span className={`text-amber-400 ${className}`} dir="ltr">
      {"★".repeat(full)}
      <span className="text-slate-300">{"★".repeat(Math.max(0, 5 - full))}</span>
    </span>
  );
}

export default async function PassengerHistoryPage() {
  const dict = getDict();
  const locale = getLocale();
  const user = await requireUser();
  const now = new Date();

  const bookings = await db.booking.findMany({
    where: { passengerId: user.id },
    include: {
      trip: { include: { leader: true } },
      payment: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // «انجام‌شده» = رزرو پرداخت‌شده‌ای که سفرش تمام شده (یا وضعیت completed دارد)
  const finished = bookings.filter(
    (b) =>
      ["paid", "completed"].includes(b.status) &&
      (b.trip.endDate.getTime() < now.getTime() || b.trip.status === "completed"),
  );

  const tripIds = finished.map((b) => b.tripId);
  const [tripReviews, leaderReviews] = await Promise.all([
    db.tripReview.findMany({
      where: { passengerId: user.id, tripId: { in: tripIds } },
      select: { tripId: true, rating: true, comment: true },
    }),
    db.leaderReview.findMany({
      where: { passengerId: user.id, tripId: { in: tripIds } },
      select: { tripId: true, rating: true, comment: true },
    }),
  ]);

  const tripReviewMap = new Map(tripReviews.map((r) => [r.tripId, r]));
  const leaderReviewMap = new Map(leaderReviews.map((r) => [r.tripId, r]));

  const totalSpent = finished.reduce((sum, b) => {
    const t = bookingTotals({
      unitPrice: b.trip.price,
      seats: b.seats,
      discount: b.discount,
    });
    return sum + (b.payment?.status === "paid" ? (b.payment.amount || t.amount) : t.amount);
  }, 0);

  const uniqueLeaders = new Set(finished.map((b) => b.trip.leaderId)).size;
  const ratedCount = finished.filter((b) => tripReviewMap.has(b.tripId)).length;

  return (
    <PanelShell user={user} active="history">
      <div className="mb-6">
        <h1 className="text-xl font-extrabold text-slate-900">{dict.history.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{dict.history.sub}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={dict.history.totalTrips} value={finished.length} accent="brand" />
        <StatCard label={dict.history.totalLeaders} value={uniqueLeaders} accent="blue" />
        <StatCard label={dict.history.spent} value={formatToman(totalSpent, locale)} accent="violet" />
      </div>

      {finished.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 p-16 text-center">
          <div className="text-5xl">🧭</div>
          <h2 className="mt-4 text-lg font-bold text-slate-800">{dict.history.empty}</h2>
          <p className="mt-2 text-sm text-slate-500">{dict.history.emptySub}</p>
          <Link
            href="/trips"
            className="mt-6 inline-flex rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white"
          >
            {dict.booking.browseTrips}
          </Link>
        </div>
      ) : (
        <>
          {ratedCount < finished.length && (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-semibold text-amber-800">
              ⭐ {dict.history.pendingReview} — {finished.length - ratedCount}{" "}
              {dict.history.title}
            </div>
          )}

          <div className="mt-6 space-y-4">
            {finished.map((b) => {
              const totals = bookingTotals({
                unitPrice: b.trip.price,
                seats: b.seats,
                discount: b.discount,
              });
              const tripReview = tripReviewMap.get(b.tripId);
              const leaderReview = leaderReviewMap.get(b.tripId);
              const trip = b.trip;

              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-1 gap-4">
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {trip.imageUrl ? (
                          <img
                            src={trip.imageUrl}
                            alt={trip.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-2xl">🏔️</div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/trips/${trip.id}`}
                            className="line-clamp-1 text-base font-bold text-slate-900 hover:text-brand-700"
                          >
                            {locale === "en" && trip.titleEn ? trip.titleEn : trip.title}
                          </Link>
                          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-bold text-green-700">
                            ✓ {dict.history.badgeCompleted}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {dict.common.code}: <b>{b.code}</b> · {dict.trips.leaderLabel}:{" "}
                          {trip.leader.name} · {tripDays(trip.startDate, trip.endDate)}{" "}
                          {dict.common.days}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {formatDate(trip.startDate, locale)} — {formatDate(trip.endDate, locale)}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                          <span className="font-bold text-brand-700">
                            {formatToman(totals.amount, locale)}
                          </span>
                          {totals.discount > 0 && (
                            <span className="rounded-full bg-green-50 px-2 py-0.5 font-bold text-green-700">
                              {dict.coupon.discount}: {formatToman(totals.discount, locale)}
                            </span>
                          )}
                          <span className="text-slate-400">
                            {dict.common.seats}: {b.seats}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
                        <div className="text-[10px] font-semibold text-slate-500">
                          {dict.history.tripRating}
                        </div>
                        <div className="text-sm">
                          {tripReview ? (
                            <Stars value={tripReview.rating} />
                          ) : (
                            <span className="text-xs font-bold text-slate-400">
                              {dict.history.notRated}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
                        <div className="text-[10px] font-semibold text-slate-500">
                          {dict.history.leaderRating}
                        </div>
                        <div className="text-sm">
                          {leaderReview ? (
                            <Stars value={leaderReview.rating} />
                          ) : (
                            <span className="text-xs font-bold text-slate-400">
                              {dict.history.notRated}
                            </span>
                          )}
                        </div>
                      </div>
                      <Link
                        href={`/panel/bookings/${b.id}/review`}
                        className={
                          tripReview
                            ? "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                            : "rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700"
                        }
                      >
                        {tripReview ? dict.rate.edit : `⭐ ${dict.history.rateNow}`}
                      </Link>
                    </div>
                  </div>

                  {(tripReview?.comment || leaderReview?.comment) && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {tripReview?.comment && (
                        <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-600">
                          <div className="mb-1 font-bold text-slate-500">
                            {dict.rate.tripSection}
                          </div>
                          {tripReview.comment}
                        </div>
                      )}
                      {leaderReview?.comment && (
                        <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-600">
                          <div className="mb-1 font-bold text-slate-500">
                            {dict.rate.leaderSection}
                          </div>
                          {leaderReview.comment}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </PanelShell>
  );
}
