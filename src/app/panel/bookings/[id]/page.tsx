import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, getLocale } from "@/lib/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatToman, tripDays } from "@/lib/format";
import PanelShell from "@/components/PanelShell";
import PrintButton from "@/components/PrintButton";
import StatusBadge, { bookingStatusTone } from "@/components/StatusBadge";
import { applyCouponAction, cancelBookingAction } from "@/lib/actions/bookings";
import { bookingTotals } from "@/lib/coupons";

export const dynamic = "force-dynamic";

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: Record<string, string | undefined>;
}) {
  const dict = getDict();
  const locale = getLocale();
  const user = await requireUser();

  const id = Number(params.id);
  if (!Number.isFinite(id)) notFound();

  const booking = await db.booking.findUnique({
    where: { id },
    include: {
      trip: { include: { leader: true } },
      passenger: true,
      payment: true,
    },
  });

  if (!booking) notFound();
  const isOwner = booking.passengerId === user.id;
  const isLeader = booking.trip.leaderId === user.id;
  const isAdmin = user.role === "admin";
  if (!isOwner && !isLeader && !isAdmin) notFound();

  const trip = booking.trip;
  const totals = bookingTotals({
    unitPrice: trip.price,
    seats: booking.seats,
    discount: booking.discount,
  });
  const canEditCoupon = isOwner && ["pending", "approved"].includes(booking.status);

  const tripEnded = trip.endDate.getTime() < Date.now();
  const myReview = isOwner
    ? await db.leaderReview.findUnique({
        where: {
          tripId_passengerId: { tripId: trip.id, passengerId: user.id },
        },
      })
    : null;
  const myTripReview = isOwner
    ? await db.tripReview.findUnique({
        where: {
          tripId_passengerId: { tripId: trip.id, passengerId: user.id },
        },
      })
    : null;

  return (
    <PanelShell user={user} active="bookings">
      <div className="mx-auto max-w-3xl">
        {/* Printable booking sheet */}
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-card print-border">
          {/* Print-only header */}
          <div className="print-only mb-6 border-b pb-4 text-center">
            <div className="text-xl font-extrabold">{dict.brand}</div>
            <div className="text-xs text-slate-500">{dict.print.footer}</div>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
            <div>
              <div className="text-xs font-semibold text-slate-400">
                {dict.booking.invoice} · {dict.common.code}: {booking.code}
              </div>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                {locale === "en" && trip.titleEn ? trip.titleEn : trip.title}
              </h2>
              <div className="mt-1 text-sm text-slate-500">
                📍 {locale === "en" && trip.destinationEn ? trip.destinationEn : trip.destination}
              </div>
            </div>
            <StatusBadge
              label={dict.statuses.booking[booking.status as keyof typeof dict.statuses.booking]}
              tone={bookingStatusTone[booking.status] ?? "gray"}
            />
          </div>

          <div className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
            <Row k={dict.booking.passenger} v={booking.passenger.name} />
            <Row k={dict.common.email} v={booking.passenger.email ?? "—"} dir="ltr" />
            <Row k={dict.common.phone} v={booking.passenger.phone || "—"} dir="ltr" />
            <Row k={dict.trips.leaderLabel} v={trip.leader.name} />
            <Row
              k={dict.common.dates}
              v={`${formatDate(trip.startDate, locale)} — ${formatDate(trip.endDate, locale)}`}
            />
            <Row
              k={dict.common.duration}
              v={`${tripDays(trip.startDate, trip.endDate)} ${dict.common.days}`}
            />
            <Row k={dict.trip.tripCode} v={trip.code} dir="ltr" />
            <Row k={dict.common.seats} v={String(booking.seats)} />
            <Row k={dict.payment.unitPrice} v={formatToman(trip.price, locale)} />
            {totals.discount > 0 && (
              <>
                <Row k={dict.coupon.original} v={formatToman(totals.original, locale)} />
                <Row
                  k={`${dict.coupon.discount}${booking.couponCode ? ` (${booking.couponCode})` : ""}`}
                  v={`− ${formatToman(totals.discount, locale)}`}
                />
              </>
            )}
            <Row k={dict.booking.totalAmount} v={formatToman(totals.amount, locale)} />
            <Row k={dict.common.createdAt} v={formatDateTime(booking.createdAt, locale)} />
            <Row
              k={dict.booking.paidAt}
              v={
                booking.payment?.paidAt
                  ? formatDateTime(booking.payment.paidAt, locale)
                  : dict.booking.notPaid
              }
            />
            {booking.payment?.refId ? (
              <Row k={dict.booking.paymentRef} v={booking.payment.refId} dir="ltr" />
            ) : null}
          </div>

          {booking.note && (
            <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="text-xs font-semibold text-slate-400">{dict.trip.noteLabel}</div>
              <p className="mt-1 text-slate-600">{booking.note}</p>
            </div>
          )}

          {booking.leaderNote && (
            <div className="mt-3 rounded-2xl bg-amber-50 p-4 text-sm">
              <div className="text-xs font-semibold text-amber-600">
                {dict.leader.rejectReason || dict.common.note}
              </div>
              <p className="mt-1 text-amber-800">{booking.leaderNote}</p>
            </div>
          )}

          <div className="signature-line print-signature">
            <div className="text-xs text-slate-400">{dict.print.signatureLabel}</div>
            <div className="text-xs text-slate-400">
              {dict.brand} — {dict.print.generatedAt}: {formatDateTime(new Date(), locale)}
            </div>
          </div>

          <p className="mt-6 text-center text-[10px] text-slate-300">
            {dict.print.officialNote}
          </p>
        </div>

        {/* Rating: separate scores for the trip and the leader */}
        {isOwner && tripEnded && ["paid", "completed"].includes(booking.status) && (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{dict.rate.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{dict.rate.sub}</p>
              </div>
              <Link
                href={`/panel/bookings/${booking.id}/review`}
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
              >
                ⭐ {myReview || myTripReview ? dict.rate.edit : dict.rate.submit}
              </Link>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-xs font-semibold text-slate-500">{dict.history.tripRating}</div>
                <div className="mt-1 text-xl text-amber-500" dir="ltr">
                  {myTripReview
                    ? "★".repeat(myTripReview.rating) + "☆".repeat(5 - myTripReview.rating)
                    : dict.history.notRated}
                </div>
                {myTripReview?.comment && (
                  <p className="mt-2 text-xs leading-6 text-slate-600">{myTripReview.comment}</p>
                )}
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="text-xs font-semibold text-slate-500">{dict.history.leaderRating}</div>
                <div className="mt-1 text-xl text-amber-500" dir="ltr">
                  {myReview
                    ? "★".repeat(myReview.rating) + "☆".repeat(5 - myReview.rating)
                    : dict.history.notRated}
                </div>
                {myReview?.comment && (
                  <p className="mt-2 text-xs leading-6 text-slate-600">{myReview.comment}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Coupon / discount */}
        {canEditCoupon && (
          <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-card print-hide">
            <h3 className="text-lg font-extrabold text-slate-900">{dict.coupon.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{dict.coupon.sub}</p>

            {searchParams.coupon === "applied" && (
              <div className="mt-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">
                {dict.coupon.applied}
              </div>
            )}
            {searchParams.coupon === "removed" && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
                {dict.coupon.removed}
              </div>
            )}
            {searchParams.coupon &&
              !["applied", "removed", "locked"].includes(searchParams.coupon) && (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {
                    dict.coupon[
                      (searchParams.coupon as keyof typeof dict.coupon) ?? "invalid"
                    ] ?? dict.coupon.invalid
                  }
                </div>
              )}

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 px-4 py-3 text-center">
                <div className="text-[10px] font-semibold text-slate-500">{dict.coupon.original}</div>
                <div className="mt-1 text-sm font-bold text-slate-700">
                  {formatToman(totals.original, locale)}
                </div>
              </div>
              <div className="rounded-xl bg-green-50 px-4 py-3 text-center">
                <div className="text-[10px] font-semibold text-green-700">{dict.coupon.discount}</div>
                <div className="mt-1 text-sm font-bold text-green-700">
                  {formatToman(totals.discount, locale)}
                </div>
              </div>
              <div className="rounded-xl bg-brand-50 px-4 py-3 text-center">
                <div className="text-[10px] font-semibold text-brand-700">{dict.coupon.payable}</div>
                <div className="mt-1 text-sm font-bold text-brand-700">
                  {formatToman(totals.amount, locale)}
                </div>
              </div>
            </div>

            <form action={applyCouponAction} className="mt-4 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={booking.id} />
              <input type="hidden" name="back" value={`/panel/bookings/${booking.id}`} />
              <input
                name="code"
                defaultValue={booking.couponCode ?? ""}
                placeholder={dict.coupon.placeholder}
                dir="ltr"
                className="min-w-[180px] flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold tracking-wider outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
              >
                {dict.coupon.apply}
              </button>
              {booking.couponCode && (
                <button
                  type="submit"
                  name="code"
                  value=""
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  {dict.coupon.remove}
                </button>
              )}
            </form>
            <p className="mt-2 text-[11px] text-slate-400">{dict.coupon.appliedNote}</p>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/panel/bookings"
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
          >
            ← {dict.common.back}
          </Link>
          <div className="flex flex-wrap gap-2">
            {booking.status === "approved" && isOwner && (
              <form action="/api/payment/initiate" method="POST">
                <input type="hidden" name="bookingId" value={booking.id} />
                <button
                  type="submit"
                  className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
                >
                  💳 {dict.booking.payNow}
                </button>
              </form>
            )}
            {["pending", "approved"].includes(booking.status) &&
              (isOwner || isLeader || isAdmin) && (
                <form action={cancelBookingAction}>
                  <input type="hidden" name="id" value={booking.id} />
                  <input type="hidden" name="back" value={`/panel/bookings/${booking.id}`} />
                  <button
                    type="submit"
                    className="rounded-xl border border-red-200 bg-white px-5 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-50"
                  >
                    {dict.common.cancel}
                  </button>
                </form>
              )}
            <PrintButton label={dict.booking.printInvoice} />
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

function Row({ k, v, dir }: { k: string; v: string; dir?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-dashed border-slate-100 pb-2">
      <span className="text-slate-400">{k}</span>
      <span className={`text-end font-bold text-slate-800 ${dir === "ltr" ? "font-mono text-xs" : ""}`} dir={dir}>
        {v}
      </span>
    </div>
  );
}
