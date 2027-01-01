import React, { useState, useEffect, useMemo } from "react";
import { Loader2, AlertCircle, RefreshCw, Search } from "lucide-react";
import { t, useLang } from "./i18n.js";
import { listOrgs, summary, setLicense, setSeats, renameOrg, orgHealth, activityNote } from "../data/admin.js";
import { pendingPayments, reviewPayment } from "../data/billing.js";

const NAVY = "#A8553A";
const BORDER = "#E2E8F0";
const TEXT = "#0F172A";
const MUTED = "#64748B";

const TONES = {
  ok:     { bg: "#ECFDF5", fg: "#047857" },
  warn:   { bg: "#FAF3E4", fg: "#7A5E22" },
  danger: { bg: "#FEF2F2", fg: "#A8322B" },
};

function Stat({ label, value, tone }) {
  const c = TONES[tone] || { bg: "#F1F5F9", fg: NAVY };
  return (
    <div className="rounded-xl p-3 text-center" style={{ backgroundColor: c.bg }}>
      <div className="text-2xl font-bold" style={{ color: c.fg }}>{value}</div>
      <div className="mt-0.5 text-[11px] font-semibold" style={{ color: c.fg }}>{label}</div>
    </div>
  );
}

/* ── لوحة إدارة المنصّة ───────────────────────────────────────────────────
   تظهر لمدير المنصّة فقط. الغرض منها إلغاء الحاجة لفتح SQL Editor نهائيًا:
   كل تفعيل أو تمديد أو إيقاف صار زرًا. */
export default function AdminPanel({ onToast, onError }) {
  const [orgs, setOrgs] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);
  const [payments, setPayments] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const [list, s, pay] = await Promise.all([
        listOrgs(),
        summary(),
        pendingPayments().catch(() => []),
      ]);
      setOrgs(list);
      setStats(s);
      setPayments(pay);
    } catch (e) {
      onError?.("تعذّر تحميل المكاتب: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const act = async (org, action, extra) => {
    setBusy(org.id + action);
    try {
      const msg = await setLicense(org.id, action, extra);
      onToast?.(`${org.name}: ${msg}`);
      await load();
    } catch (e) {
      onError?.(e.message);
    } finally {
      setBusy(null);
    }
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle
      ? orgs.filter(o =>
          o.name.toLowerCase().includes(needle) ||
          (o.ownerEmail || "").toLowerCase().includes(needle))
      : orgs;
    // الأقرب انتهاءً أولًا — هؤلاء من تحتاج الاتصال بهم اليوم
    return [...list].sort((a, b) => a.daysLeft - b.daysLeft);
  }, [orgs, q]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex flex-col items-center gap-3" style={{ color: MUTED }}>
          <Loader2 className="animate-spin" size={26} />
          <div className="text-sm">{t("جاري تحميل المكاتب…")}</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold" style={{ color: NAVY }}>{t("إدارة المنصّة")}</h2>
          <p className="mt-1 text-xs" style={{ color: MUTED }}>
            المكاتب المشتركة وحالة تراخيصها. هذه الصفحة لا تظهر لأي مكتب.
          </p>
        </div>
        <button onClick={load} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold"
                style={{ border: `1px solid ${BORDER}`, color: TEXT }}>
          <RefreshCw size={13} /> {t("تحديث")}
        </button>
      </div>

      {stats && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label={t("إجمالي المكاتب")} value={stats.total} />
          <Stat label={t("مشتركة")} value={stats.active} tone="ok" />
          <Stat label={t("تجربة")} value={stats.trial} tone="warn" />
          <Stat label={t("تنتهي خلال ٣ أيام")} value={stats.expiringSoon} tone="danger" />
          <Stat label={t("منتهية")} value={stats.expired} tone="danger" />
        </div>
      )}

      {stats?.expiringSoon > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg p-3 text-xs leading-5"
             style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>
            {stats.expiringSoon} {t("مكتب على وشك الانتهاء. هذه أفضل لحظة للاتصال —")}
            المكتب الذي يستخدم الأداة يوميًا يجدّد، والخامل يحتاج مكالمة شرح لا مكالمة بيع.
          </span>
        </div>
      )}

      {payments.length > 0 && (
        <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `2px solid ${TONES.warn.fg}` }}>
          <div className="mb-3 flex items-center gap-2 text-sm font-bold" style={{ color: TONES.warn.fg }}>
            <AlertCircle size={16} />
            طلبات دفع بانتظار المراجعة ({payments.length})
          </div>
          <div className="space-y-2">
            {payments.map(p => (
              <div key={p.id} className="rounded-lg p-3" style={{ backgroundColor: "#FFFBEB" }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold" style={{ color: NAVY }}>{p.org_name}</div>
                    <div className="mt-0.5 text-[11px]" style={{ color: MUTED }}>
                      {p.owner_email} · {p.plan_name}
                    </div>
                  </div>
                  <div className="text-sm font-bold" style={{ color: TEXT }}>
                    {Number(p.amount_egp).toLocaleString("ar-EG")} {t("ج.م")}
                  </div>
                </div>
                <div className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
                  الوسيلة: {p.method} {t("· المرجع:")} <span className="font-bold" style={{ color: TEXT }}>{p.reference || "—"}</span>
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={async () => {
                      try { onToast?.(await reviewPayment(p.id, true)); await load(); }
                      catch (e) { onError?.(e.message); }
                    }}
                    className="min-h-[38px] flex-1 rounded-lg px-3 py-2 text-xs font-bold text-white"
                    style={{ backgroundColor: "#047857" }}>
                    تأكّدت من التحويل — فعّل
                  </button>
                  <button
                    onClick={async () => {
                      try { onToast?.(await reviewPayment(p.id, false, "لم يُعثر على التحويل")); await load(); }
                      catch (e) { onError?.(e.message); }
                    }}
                    className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold"
                    style={{ border: `1px solid ${BORDER}`, color: "#A8322B" }}>
                    رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px]" style={{ color: MUTED }}>
            راجع وصول المبلغ في حسابك قبل التفعيل. التفعيل يمدّد الاشتراك فورًا.
          </p>
        </div>
      )}

      <div className="relative mt-4">
        <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: MUTED }} />
        <input
          className="w-full rounded-lg py-2 pr-9 pl-3 text-sm"
          style={{ border: `1px solid ${BORDER}` }}
          placeholder={t("ابحث باسم المكتب أو بريد المالك")}
          value={q}
          onChange={e => setQ(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 text-center text-sm" style={{ color: MUTED }}>
          {q ? "لا نتائج مطابقة" : "لا توجد مكاتب مسجّلة بعد."}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {filtered.map(org => {
            const h = orgHealth(org);
            const tone = TONES[h.tone];
            const isBusy = busy?.startsWith(org.id);
            return (
              <div key={org.id} className="rounded-xl p-4"
                   style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    {editing === org.id ? (
                      <input
                        autoFocus
                        defaultValue={org.name}
                        className="rounded-md px-2 py-1 text-sm font-bold"
                        style={{ border: `1px solid ${BORDER}` }}
                        onKeyDown={async e => {
                          if (e.key === "Enter") {
                            try {
                              await renameOrg(org.id, e.target.value);
                              setEditing(null);
                              await load();
                            } catch (err) { onError?.(err.message); }
                          }
                          if (e.key === "Escape") setEditing(null);
                        }}
                        onBlur={() => setEditing(null)}
                      />
                    ) : (
                      <div className="truncate text-sm font-bold" style={{ color: NAVY }}
                           onDoubleClick={() => setEditing(org.id)} title={t("نقرة مزدوجة لتعديل الاسم")}>
                        {org.name}
                      </div>
                    )}
                    <div className="mt-0.5 truncate text-xs" style={{ color: MUTED }}>
                      {org.ownerEmail} · {activityNote(org)}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: tone.bg, color: tone.fg }}>
                    {h.label}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: MUTED }}>
                  <span>{t("الأعضاء:")} {org.members} / {org.seats}</span>
                  {org.pending > 0 && <span style={{ color: "#7A5E22" }}>{t("بانتظار موافقة:")} {org.pending}</span>}
                  <span>{t("كود الدعوة:")} <code className="font-bold">{org.inviteCode}</code></span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button disabled={isBusy} onClick={() => act(org, "activate_month")}
                          className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                          style={{ backgroundColor: NAVY }}>
                    تفعيل شهر
                  </button>
                  <button disabled={isBusy} onClick={() => act(org, "activate_year")}
                          className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40"
                          style={{ backgroundColor: "#F6EAD6", color: "#7A5E22" }}>
                    تفعيل سنة
                  </button>
                  <button disabled={isBusy} onClick={() => act(org, "extend_trial", 7)}
                          className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40"
                          style={{ border: `1px solid ${BORDER}`, color: TEXT }}>
                    +٧ أيام تجربة
                  </button>
                  <div className="flex items-center gap-1 rounded-lg px-2 py-1"
                       style={{ border: `1px solid ${BORDER}` }}>
                    <span className="text-[11px] font-semibold" style={{ color: MUTED }}>{t("مقاعد")}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      defaultValue={org.seats}
                      disabled={isBusy}
                      className="w-12 rounded px-1 py-0.5 text-center text-xs font-bold"
                      style={{ border: `1px solid ${BORDER}`, color: TEXT }}
                      onBlur={async e => {
                        const n = Number(e.target.value);
                        if (!n || n === org.seats) return;
                        try { onToast?.(await setSeats(org.id, n)); await load(); }
                        catch (err) { onError?.(err.message); e.target.value = org.seats; }
                      }}
                      onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
                    />
                  </div>
                  {org.status === "suspended" ? (
                    <button disabled={isBusy} onClick={() => act(org, "reactivate")}
                            className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40"
                            style={{ border: `1px solid ${BORDER}`, color: "#047857" }}>
                      إعادة تفعيل
                    </button>
                  ) : (
                    <button disabled={isBusy} onClick={() => act(org, "suspend")}
                            className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-40"
                            style={{ border: `1px solid ${BORDER}`, color: "#A8322B" }}>
                      إيقاف
                    </button>
                  )}
                  {isBusy && <Loader2 className="animate-spin self-center" size={14} style={{ color: MUTED }} />}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-center text-[11px]" style={{ color: MUTED }}>
        الإيقاف لا يحذف بيانات المكتب — يبقى قادرًا على القراءة والتصدير.
      </p>
    </div>
  );
}
