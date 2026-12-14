import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, getLocale } from "@/lib/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import PanelShell from "@/components/PanelShell";
import Alert from "@/components/Alert";
import { submitTripRatingsAction } from "@/lib/actions/reviews";

export const dynamic = "force-dynamic";

function StarPicker({
  name,
  value,
  label,
  hint,
}: {
  name: string;
  value?: number;
  label: string;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold text-slate-700">{label}</div>
      {hint && <p className="mb-2 text-[11px] leading-5 text-slate-400">{hint}</p>}
      <div className="flex flex-row-reverse items-center justify-end gap-1" dir="ltr">
        {[5, 4, 3, 2, 1].map((n) => (
          <label key={n} className="cursor-pointer text-3xl leading-none">
            <input
              type="radio"
              name={name}
              value={n}
              defaultChecked={(value ?? 0) === n || (!value && n === 5)}
              className="peer sr-only"
            />
            <span className="text-slate-300 transition peer-checked:text-amber-400 hover:text-amber-300">
              ★
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export default async function RateTripPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: Record<string, string | undefined>;
}) {
  const dict = getDict();
  const locale = getLocale();
  const user = await requireUser();

  const bookingId = Number(params.id);
  if (!Number.isFinite(bookingId)) notFound();

  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { trip: { include: { leader: true } } },
  });

  if (!booking || booking.passengerId !== user.id) notFound();

  const trip = booking.trip;
  const tripEnded = trip.endDate.getTime() < Date.now() || trip.status === "completed";
  const eligible = tripEnded && ["paid", "completed"].includes(booking.status);

  const [tripReview, leaderReview] = await Promise.all([
    db.tripReview.findUnique({
      where: { tripId_passengerId: { tripId: trip.id, passengerId: user.id } },
    }),
    db.leaderReview.findUnique({
      where: { tripId_passengerId: { tripId: trip.id, passengerId: user.id } },
    }),
  ]);

  return (
    <PanelShell user={user} active="history">
      <div className="mx-auto max-w-2xl">
        {searchParams.saved && <Alert tone="success">{dict.rate.saved}</Alert>}
        {searchParams.error === "rating" && <Alert tone="error">{dict.rate.bothRequired}</Alert>}
        {searchParams.error === "noteligible" && (
          <Alert tone="error">{dict.rate.notEligible}</Alert>
        )}

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="border-b border-slate-100 pb-4">
            <div className="text-xs font-semibold text-slate-400">
              {dict.history.badgeCompleted} · {booking.code}
            </div>
            <h1 className="mt-1 text-xl font-extrabold text-slate-900">
              {locale === "en" && trip.titleEn ? trip.titleEn : trip.title}
            </h1>
            <div className="mt-1 text-sm text-slate-500">
              📍 {locale === "en" && trip.destinationEn ? trip.destinationEn : trip.destination} ·{" "}
              {dict.trips.leaderLabel}: {trip.leader.name} ·{" "}
              {formatDate(trip.endDate, locale)}
            </div>
          </div>

          {!eligible ? (
            <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
              {dict.rate.notEligible}
            </p>
          ) : (
            <form action={submitTripRatingsAction} className="mt-6 space-y-6">
              <input type="hidden" name="bookingId" value={booking.id} />

              <section className="rounded-2xl border border-slate-100 bg-slate-50/60 p-5">
                <StarPicker
                  name="tripRating"
                  value={tripReview?.rating}
                  label={dict.rate.tripSection}
                  hint={dict.rate.tripHint}
                />
              </section>

              <section className="rounded-2xl border border-slate-100 bg-slate-50/60 p-5">
                <StarPicker
                  name="leaderRating"
                  value={leaderReview?.rating}
                  label={dict.rate.leaderSection}
                  hint={dict.rate.leaderHint}
                />
              </section>

              <section>
                <div className="mb-2 text-xs font-bold text-slate-700">
                  {dict.rate.commentSection}
                </div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  {dict.rate.tripSection}
                </label>
                <textarea
                  name="tripComment"
                  rows={2}
                  defaultValue={tripReview?.comment ?? ""}
                  placeholder={dict.rate.tripCommentPh}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-500"
                />
                <label className="mb-1 mt-3 block text-[11px] font-semibold text-slate-500">
                  {dict.rate.leaderSection}
                </label>
                <textarea
                  name="leaderComment"
                  rows={2}
                  defaultValue={leaderReview?.comment ?? ""}
                  placeholder={dict.rate.leaderCommentPh}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-500"
                />
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href="/panel/history"
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  ← {dict.common.back}
                </Link>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
                >
                  ⭐ {tripReview ? dict.rate.edit : dict.rate.submit}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </PanelShell>
  );
}
