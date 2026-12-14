import { getDict, getLocale } from "@/lib/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatToman } from "@/lib/format";
import { couponStatusLabel } from "@/lib/coupons";
import PanelShell, { StatCard } from "@/components/PanelShell";
import Alert from "@/components/Alert";
import {
  createCouponAction,
  deleteCouponAction,
  toggleCouponAction,
} from "@/lib/actions/coupons";

export const dynamic = "force-dynamic";

export default async function AdminCouponsPage({
  searchParams,
}: {
  searchParams: Record<string, string | undefined>;
}) {
  const dict = getDict();
  const locale = getLocale();
  const user = await requireUser(["admin"]);
  const now = new Date();

  const [coupons, redemptions, totals] = await Promise.all([
    db.coupon.findMany({
      include: { _count: { select: { redemptions: true } } },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    }),
    db.couponRedemption.findMany({
      include: {
        coupon: true,
        user: { select: { name: true, phone: true } },
        booking: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.couponRedemption.aggregate({ _sum: { amount: true }, _count: { _all: true } }),
  ]);

  const activeCount = coupons.filter((c) => couponStatusLabel(c as never, now) === "active").length;
  const errorKey = searchParams.error as keyof typeof dict.couponsAdmin | undefined;

  const statusBadge = (label: ReturnType<typeof couponStatusLabel>) => {
    const map = {
      active: ["bg-green-100 text-green-700", dict.couponsAdmin.active],
      inactive: ["bg-slate-100 text-slate-600", dict.couponsAdmin.inactiveLabel],
      expired: ["bg-red-100 text-red-700", dict.couponsAdmin.expired],
      scheduled: ["bg-amber-100 text-amber-700", dict.couponsAdmin.scheduled],
      usedUp: ["bg-slate-200 text-slate-600", dict.couponsAdmin.usedUp],
    } as const;
    const [cls, text] = map[label] ?? map.inactive;
    return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{text}</span>;
  };

  return (
    <PanelShell user={user} active="coupons">
      {searchParams.created && <Alert tone="success">{dict.couponsAdmin.created}</Alert>}
      {searchParams.updated && <Alert tone="info">{dict.couponsAdmin.updated}</Alert>}
      {searchParams.deleted && <Alert tone="info">{dict.couponsAdmin.deleted}</Alert>}
      {errorKey && (
        <Alert tone="error">{dict.couponsAdmin[errorKey] ?? dict.validation.fillFields}</Alert>
      )}

      <div className="mb-6">
        <h1 className="text-xl font-extrabold text-slate-900">{dict.couponsAdmin.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{dict.couponsAdmin.sub}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={dict.couponsAdmin.statsCoupons} value={activeCount} accent="brand" />
        <StatCard
          label={dict.couponsAdmin.statsRedemptions}
          value={totals._count._all}
          accent="blue"
        />
        <StatCard
          label={dict.couponsAdmin.statsDiscount}
          value={formatToman(totals._sum.amount ?? 0, locale)}
          accent="violet"
        />
      </div>

      {/* ساخت طرح جدید */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <h2 className="text-sm font-extrabold text-slate-900">{dict.couponsAdmin.new}</h2>
        <form action={createCouponAction} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={dict.couponsAdmin.code} hint="A-Z، ۰-۹، - و _" required>
            <input
              name="code"
              required
              dir="ltr"
              placeholder="NOWRUZ25"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold tracking-wider uppercase outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.titleField} required>
            <input
              name="title"
              required
              placeholder="طرح نوروزی"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.type}>
            <select
              name="type"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            >
              <option value="percent">{dict.couponsAdmin.typePercent}</option>
              <option value="amount">{dict.couponsAdmin.typeAmount}</option>
            </select>
          </Field>
          <Field label={dict.couponsAdmin.value} hint={dict.couponsAdmin.valueHint} required>
            <input
              name="value"
              required
              type="number"
              min={1}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.maxDiscount} hint={dict.couponsAdmin.maxDiscountHint}>
            <input
              name="maxDiscount"
              type="number"
              min={0}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.minAmount}>
            <input
              name="minAmount"
              type="number"
              min={0}
              defaultValue={0}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.maxUses} hint={dict.couponsAdmin.maxUsesHint}>
            <input
              name="maxUses"
              type="number"
              min={0}
              defaultValue={0}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.perUserLimit} hint={dict.couponsAdmin.perUserLimitHint}>
            <input
              name="perUserLimit"
              type="number"
              min={0}
              defaultValue={1}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.startsAt}>
            <input
              name="startsAt"
              type="date"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.expiresAt}>
            <input
              name="expiresAt"
              type="date"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <Field label={dict.couponsAdmin.description}>
            <input
              name="description"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </Field>
          <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-slate-700">
            <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
            {dict.couponsAdmin.active}
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
            >
              + {dict.couponsAdmin.create}
            </button>
          </div>
        </form>
      </div>

      {/* لیست طرح‌ها */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-slate-900">{dict.couponsAdmin.title}</h2>
        </div>
        {coupons.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <div className="text-4xl">🎟️</div>
            <p className="mt-3 text-sm font-bold text-slate-700">{dict.couponsAdmin.empty}</p>
            <p className="mt-1 text-xs text-slate-500">{dict.couponsAdmin.emptySub}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-right font-semibold">{dict.couponsAdmin.code}</th>
                  <th className="px-4 py-3 text-right font-semibold">{dict.couponsAdmin.titleField}</th>
                  <th className="px-4 py-3 text-right font-semibold">{dict.couponsAdmin.value}</th>
                  <th className="px-4 py-3 text-right font-semibold">{dict.couponsAdmin.usage}</th>
                  <th className="px-4 py-3 text-right font-semibold">{dict.couponsAdmin.expiresAt}</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    {dict.couponsAdmin.usedUp}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coupons.map((c) => {
                  const label = couponStatusLabel(c as never, now);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="font-mono text-sm font-extrabold tracking-wider text-slate-900" dir="ltr">
                          {c.code}
                        </div>
                        <div className="mt-1">{statusBadge(label)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{c.title}</div>
                        {c.description && (
                          <div className="text-xs text-slate-400">{c.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">
                        {c.type === "percent"
                          ? `${c.value}٪`
                          : formatToman(c.value, locale)}
                        {c.type === "percent" && c.maxDiscount ? (
                          <div className="text-[11px] font-normal text-slate-400">
                            {dict.couponsAdmin.maxDiscount}: {formatToman(c.maxDiscount, locale)}
                          </div>
                        ) : null}
                        {c.minAmount > 0 && (
                          <div className="text-[11px] font-normal text-slate-400">
                            {dict.couponsAdmin.minAmount}: {formatToman(c.minAmount, locale)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">
                          {c.usedCount}
                          {" / "}
                          {c.maxUses > 0 ? c.maxUses : dict.couponsAdmin.unlimited}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {dict.couponsAdmin.statsRedemptions}: {c._count.redemptions}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {c.expiresAt ? formatDate(c.expiresAt, locale) : dict.couponsAdmin.unlimited}
                        {c.startsAt && (
                          <div className="text-[11px] text-slate-400">
                            {dict.couponsAdmin.startsAt}: {formatDate(c.startsAt, locale)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          <form action={toggleCouponAction}>
                            <input type="hidden" name="id" value={c.id} />
                            <button className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50">
                              {c.isActive ? dict.couponsAdmin.toggleOff : dict.couponsAdmin.toggleOn}
                            </button>
                          </form>
                          <form action={deleteCouponAction}>
                            <input type="hidden" name="id" value={c.id} />
                            <button className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
                              {dict.couponsAdmin.delete}
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* آخرین استفاده‌ها */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-slate-900">
            {dict.couponsAdmin.redemptionsTitle}
          </h2>
        </div>
        {redemptions.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-400">
            {dict.couponsAdmin.noRedemptions}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {redemptions.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <div className="text-sm font-bold text-slate-800">
                    <span className="font-mono" dir="ltr">
                      {r.coupon.code}
                    </span>{" "}
                    — {r.user.name}
                    {r.user.phone ? ` (${r.user.phone})` : ""}
                  </div>
                  <div className="text-xs text-slate-400">
                    {r.booking?.code ? `${dict.common.code}: ${r.booking.code} · ` : ""}
                    {formatDate(r.createdAt, locale)}
                  </div>
                </div>
                <div className="text-sm font-bold text-green-700">
                  − {formatToman(r.amount, locale)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PanelShell>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-slate-600">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}
