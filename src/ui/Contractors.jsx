/* ════════════════════════════════════════════════════════════════════════
   سجلّ المقاولين — الدليل والتقييم وحساب كلٍّ منهم

   خرجت هذه المجموعة من App.jsx ضمن تقسيمه، ومعها نماذجها وبطاقاتها
   لأنها لا تُستعمل خارجها.

   نفس الشيفرة، في ملفٍّ آخر، وApp.jsx يُعيد تصديرها.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { issueClientAccount, issueContractorAccount, portalUrl, resetClientPassword, revokeClientAccount } from "../data/portal.js";
import { isCloudMode } from "../data/storage.js";
import { fmt } from "../domain/catalogue.js";
import { TRADES, bookTotals, directory, rateContractor, removeContractor, searchRows, upsertContractor } from "../domain/contractorBook.js";
import { contractValue, newContractor } from "../domain/finance.js";
import { can } from "../domain/permissions.js";
import { Meta, MetaGrid, SectionHead } from "./editorial.jsx";
import { currency, t } from "./i18n.js";
import { BORDER, COPPER, DANGER, INK, MUTED, NAVY, PHASES, PHASE_SHORT, SAGE } from "./tokens.js";

function StatCard({ label, value, sub, accent, icon: Icon }) {
  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 11, paddingBottom: 4 }}>
      <span className="eyebrow">{t(label)}</span>
      <div className="num" style={{ marginTop: 4, fontSize: 26, fontWeight: 400, letterSpacing: "-0.02em", lineHeight: 1.25, color: accent && accent !== NAVY ? accent : INK }}>
        {value}
      </div>
      {sub && <div className="num" style={{ marginTop: 2, fontSize: 11.5, color: MUTED }}>{sub}</div>}
    </div>
  );
}

/* ═══════════ إصدار حساب الدخول ═══════════
   عميلًا كان أو مقاولًا، المنطق واحد: المكتب يضغط زرًا، فيولّد الخادم
   اسمًا وكلمة سر، ويسلّمهما المكتب بيده. لا تسجيل ذاتي — وهذا قرار
   متعمَّد: من يسجّل نفسه يحتاج تأكيد بريد واستعادة كلمة سر وبابًا
   مفتوحًا للتسجيل، وثلاثتها مخاطر بلا مقابل في أداة يعرف المكتب فيها
   عملاءه واحدًا واحدًا.

   كلمة السر تظهر مرة واحدة لأنها لا تُخزَّن أصلًا — يُخزَّن تجزيؤها.
   من نسيها يحصل على واحدة جديدة، ولا تُسترجع القديمة أبدًا. */
function PortalAccessPanel({ kind, id, name, onError, brand = {} }) {
  const [cred, setCred] = useState(null);
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState("");

  /* الرابط يحمل هوية المكتب معه، فتظهر صفحة الدخول باسم المكتب
     وصورته بدل صفحة بيضاء لا تدلّ على أحد. */
  const link = portalUrl(kind, brand);
  const run = async (what) => {
    setBusy(what); setCred(null);
    try {
      if (what === "issue") {
        setCred(kind === "contractor"
          ? await issueContractorAccount(name)
          : await issueClientAccount(id, name));
      } else if (what === "reset") {
        setCred(await resetClientPassword(id));
      } else if (what === "revoke") {
        await revokeClientAccount(id);
        onError?.("تم إيقاف دخول العميل");
      }
    } catch (ex) { onError?.(ex.message); }
    setBusy("");
  };

  const copy = (text, tag) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(tag); setTimeout(() => setCopied(""), 1600);
    }).catch(() => {});
  };

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginTop: 20 }}>
      <div className="h-section" style={{ marginBottom: 8 }}>
        {t(kind === "contractor" ? "دخول المقاول" : "دخول العميل")}
      </div>

      {!isCloudMode() && (
        <div style={{ fontSize: 11.5, color: DANGER, marginBottom: 8, lineHeight: 1.8 }}>
          {t("الوضع محلي — حسابات الدخول تحتاج تفعيل المزامنة السحابية من الإعدادات")}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={!isCloudMode() || !!busy || (kind === "contractor" && !name)}
                onClick={() => run("issue")}>
          {busy === "issue" ? "…" : t("إصدار حساب")}
        </button>
        {kind !== "contractor" && (
          <>
            <button className="btn" disabled={!!busy} onClick={() => run("reset")}>
              {busy === "reset" ? "…" : t("إعادة توليد كلمة السر")}
            </button>
            <button className="btn" disabled={!!busy} onClick={() => run("revoke")}
                    style={{ color: DANGER, borderColor: DANGER }}>
              {t("إيقاف الدخول")}
            </button>
          </>
        )}
      </div>

      {cred && (
        <div style={{ marginTop: 14, border: `1px solid ${INK}`, padding: "12px 14px" }}>
          <div className="metagrid" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))", columnGap: 14, borderTop: "none" }}>
            <Meta label={t("اسم المستخدم")} value={cred.username} />
            <Meta label={t("كلمة السر")} value={cred.password} />
          </div>
          <div style={{ fontSize: 11, color: DANGER, marginTop: 8 }}>
            {t("احفظ كلمة السر الآن — لن تظهر مرة أخرى")}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn" onClick={() => copy(cred.username + " / " + cred.password, "cred")}>
              {copied === "cred" ? t("تم النسخ") : t("نسخ") + " — " + t("اسم المستخدم") + " / " + t("كلمة السر")}
            </button>
            <button className="btn" onClick={() => copy(link, "link")}>
              {copied === "link" ? t("تم النسخ") : t("نسخ") + " — " + t("رابط الدخول")}
            </button>
          </div>
        </div>
      )}

      <div style={{ fontSize: 10.5, color: MUTED, marginTop: 10, lineHeight: 1.8, wordBreak: "break-all" }}>
        {t("رابط الدخول")}: {link}
      </div>
    </div>
  );
}

/* ============================= Client detail ============================= */
/* ═══════════ اللوحة المالية ═══════════
   الطبقة التي كانت غائبة: ما قيمة العقد بعد التغييرات؟ كم حُصِّل؟ كم صُرف؟
   تظهر بعد التعاقد فقط — قبله لا يوجد رقم ملزم يُقاس عليه. */
/* ═══════════ جدول الغرف ═══════════
   المعماري يفكر بالغرف لا بالبنود. تُدخل الغرف مرة، فتُشتق منها كميات
   الأرضيات والسكيرتنج وسيراميك الحوائط والأسقف تلقائيًا.
   الربط بأكواد البنود الثابتة — ولهذا كان إصلاح المعرّفات شرطًا لهذه الميزة. */
/* ═══════════ العمود الفقري الزمني ═══════════
   التبويبات تُخفي التسلسل. أول سؤال يخطر لمن يفتح صفحة مشروع هو
   "أين هو الآن؟" — وهذا الشريط يجيبه قبل أي شيء آخر. */

/* ═══════════ إضافة مقاول من قسم المقاولين ═══════════
   المقاول لا يعيش وحده في النظام: هو طرف في مشروع بقيمة تعاقد
   ومحتجز ضمان. لذلك يطلب النموذج المشروع أولًا — إضافة مقاول بلا
   مشروع تنتج اسمًا معلّقًا بلا حساب جارٍ ولا معنى.

   ولمن يعمل في عدة مشاريع: أضفه في كل مشروع بنفس الاسم، فيجمعه
   السجل تلقائيًا في بطاقة واحدة، ويكفيه حساب دخول واحد. */
function NewContractorForm({ clients, onSave, onCancel, fixedName = "" }) {
  const [clientId, setClientId] = useState(clients[0]?.id || "");
  const [name, setName] = useState(fixedName);
  const [trade, setTrade] = useState("");
  const [phase, setPhase] = useState("");
  const [value, setValue] = useState("");
  const [retention, setRetention] = useState(5);

  const client = clients.find(c => c.id === clientId);
  const canSave = !!clientId && name.trim().length > 1;

  const save = () => {
    if (!canSave) return;
    const seq = (client?.contractors || []).length + 1;
    const k = newContractor(clientId, seq, phase);
    onSave(clientId, {
      ...k,
      name: name.trim(),
      trade: trade.trim(),
      contractValue: Number(value) || 0,
      retentionPct: (Number(retention) || 0) / 100,
    });
  };

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 14, marginBottom: 18 }}>
      <div className="h-section mb-3">{t("مقاول جديد")}</div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-1 sm:grid-cols-2">
        <label className="block">
          <span className="eyebrow">{t("المشروع")}</span>
          <select className="inp" value={clientId} onChange={e => setClientId(e.target.value)}>
            {clients.length === 0 && <option value="">{t("— لا يوجد مشاريع —")}</option>}
            {clients.map(c => <option key={c.id} value={c.id}>{c.name || t("بدون اسم")}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="eyebrow">{t("اسم المقاول")}</span>
          <input className="inp" value={name} onChange={e => setName(e.target.value)}
                 placeholder={t("مثال: حسن السيد")} disabled={!!fixedName} />
        </label>

        <label className="block">
          <span className="eyebrow">{t("الصنعة")}</span>
          <input className="inp" value={trade} onChange={e => setTrade(e.target.value)}
                 placeholder={t("محارة · كهرباء · نجارة")} />
        </label>

        <label className="block">
          <span className="eyebrow">{t("المرحلة")}</span>
          <select className="inp" value={phase} onChange={e => setPhase(e.target.value)}>
            <option value="">{t("— بلا مرحلة —")}</option>
            {PHASES.map(p => <option key={p} value={p}>{t(p)}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="eyebrow">{t("قيمة التعاقد")}</span>
          <input className="inp num" type="number" inputMode="decimal" value={value}
                 onChange={e => setValue(e.target.value)} placeholder="0" />
        </label>

        <label className="block">
          <span className="eyebrow">{t("نسبة محتجز الضمان")} %</span>
          <input className="inp num" type="number" inputMode="decimal" value={retention}
                 onChange={e => setRetention(e.target.value)} />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" disabled={!canSave} onClick={save}>{t("حفظ")}</button>
        <button className="btn" onClick={onCancel}>{t("إلغاء")}</button>
        {!canSave && (
          <span style={{ fontSize: 11, color: MUTED }}>
            {t("اختر المشروع واكتب اسم المقاول")}
          </span>
        )}
      </div>
    </div>
  );
}

/* ═══════════ النجوم ═══════════
   التقييم رأي المكتب لا حساب آلي، فهو قابل للضغط مباشرة.
   صفر نجوم يعني «لم يُقيَّم» ويظهر مختلفًا عن نجمة واحدة. */
function Stars({ value = 0, onChange, size = 15 }) {
  const v = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" title={`${n} من ٥`}
                onClick={onChange ? (e) => { e.stopPropagation(); onChange(n === v ? 0 : n); } : undefined}
                style={{
                  background: "none", border: "none", padding: 0, lineHeight: 1,
                  cursor: onChange ? "pointer" : "default",
                  color: n <= v ? COPPER : "#D9D6D0", fontSize: size,
                }}>★</button>
      ))}
      {v === 0 && <span style={{ fontSize: 10, color: MUTED, marginInlineStart: 6 }}>{t("لم يُقيَّم")}</span>}
    </span>
  );
}

/* ═══════════ سجل مقاول في الدفتر ═══════════ */
function ContractorRecordForm({ initial, onSave, onCancel, onDelete }) {
  const [name, setName] = useState(initial?.name || "");
  const [phone, setPhone] = useState(initial?.phone || "");
  const [trades, setTrades] = useState(initial?.trades || []);
  const [rating, setRating] = useState(initial?.rating || 0);
  const [notes, setNotes] = useState(initial?.notes || "");

  const toggle = (tr) =>
    setTrades(list => list.includes(tr) ? list.filter(x => x !== tr) : [...list, tr]);

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 14, marginBottom: 20 }}>
      <div className="h-section mb-3">{initial ? t("تعديل بيانات المقاول") : t("مقاول جديد")}</div>

      <div className="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
        <label className="block">
          <span className="eyebrow">{t("اسم المقاول")}</span>
          <input className="inp" value={name} onChange={e => setName(e.target.value)}
                 placeholder={t("مثال: حسن السيد")} disabled={!!initial} />
        </label>
        <label className="block">
          <span className="eyebrow">{t("رقم الهاتف")}</span>
          <input className="inp num" value={phone} onChange={e => setPhone(e.target.value)}
                 inputMode="tel" placeholder="01xxxxxxxxx" dir="ltr" />
        </label>
      </div>

      <div style={{ marginTop: 12 }}>
        <span className="eyebrow">{t("الصنائع التي يعمل بها")}</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {TRADES.map(tr => {
            const on = trades.includes(tr);
            return (
              <button key={tr} type="button" onClick={() => toggle(tr)}
                      style={{
                        padding: "5px 11px", fontSize: 11.5, minHeight: 32,
                        border: `1px solid ${on ? INK : BORDER}`,
                        backgroundColor: on ? INK : "transparent",
                        color: on ? "#FFFFFF" : MUTED, cursor: "pointer",
                      }}>{t(tr)}</button>
            );
          })}
        </div>
      </div>

      <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span className="eyebrow">{t("التقييم")}</span>
        <Stars value={rating} onChange={setRating} size={19} />
      </div>

      <label className="block" style={{ marginTop: 10 }}>
        <span className="eyebrow">{t("ملاحظات")}</span>
        <input className="inp" value={notes} onChange={e => setNotes(e.target.value)}
               placeholder={t("التزامه بالمواعيد · جودة التشطيب · طريقة الحساب")} />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" disabled={name.trim().length < 2}
                onClick={() => onSave({ name: name.trim(), phone: phone.trim(), trades, rating, notes })}>
          {t("حفظ")}
        </button>
        <button className="btn" onClick={onCancel}>{t("إلغاء")}</button>
        {initial && onDelete && (
          <button className="btn" style={{ color: DANGER, borderColor: DANGER }} onClick={onDelete}>
            {t("حذف من الدفتر")}
          </button>
        )}
      </div>
    </div>
  );
}

/* ═══════════ دفتر المقاولين ═══════════
   ما يجيب عنه هذا القسم في ثلاث نظرات:
     مَن أعرف من الصنّاع؟ (اسم · هاتف · صنعة · تقييم)
     كم له وكم عليه؟      (حساب جارٍ لكل مشروع على حدة)
     وهل تجاوز تعاقده؟    (يُرصد بالأحمر قبل أن يتحوّل لنزاع)

   المقاول الذي عمل في مشروع ولم يُسجَّل في الدفتر يظهر هنا تلقائيًا —
   لا يضيع أحد لأن أحدًا نسي أن يملأ استمارة. */
function ContractorsRegistry({
  clients, currentMember, onOpenClient, onAddContractor, book, onSaveBook, brand = {},
}) {
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [editKey, setEditKey] = useState(null);
  const [assignKey, setAssignKey] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const maySeeCost = can(currentMember, "viewCostBasis");

  const rows = useMemo(() => directory(book, clients), [book, clients]);
  const visible = useMemo(() => searchRows(rows, q), [rows, q]);
  const totals = useMemo(() => bookTotals(rows), [rows]);

  if (!maySeeCost) {
    return <div className="py-16 text-center text-sm" style={{ color: MUTED, borderTop: `1px solid ${BORDER}` }}>
      {t("دفتر المقاولين متاح لمالك المكتب أو مدير المشاريع فقط.")}
    </div>;
  }

  const saveRecord = (rec) => {
    onSaveBook(upsertContractor(book, rec));
    setAdding(false); setEditKey(null);
  };

  return (
    <div>
      <SectionHead eyebrow={`${rows.length}`}
                   title={t("المقاولون")}
                   subtitle={t("دفتر المكتب — هاتف وصنعة وتقييم وحساب جارٍ في كل مشروع")}>
        <button className="btn btn-primary" onClick={() => { setAdding(v => !v); setEditKey(null); }}>
          <Plus size={15} /> {adding ? t("إلغاء") : t("مقاول جديد")}
        </button>
      </SectionHead>

      <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label={t("عدد المقاولين")} value={totals.contractors} />
        <StatCard label={t("قيمة التعاقدات")} value={fmt(totals.contracted)} sub={currency()} />
        <StatCard label={t("المصروف")} value={fmt(totals.paid)} sub={currency()} />
        <StatCard label={t("محتجز الضمان")} value={fmt(totals.retained)} sub={currency()} accent={COPPER} />
        <StatCard label={t("المتبقي لهم")} value={fmt(totals.remaining)} sub={currency()} accent={SAGE} />
      </div>

      {adding && <ContractorRecordForm onSave={saveRecord} onCancel={() => setAdding(false)} />}

      <input className="inp mb-6" placeholder={t("بحث بالاسم أو الهاتف أو الصنعة أو المشروع…")}
             value={q} onChange={e => setQ(e.target.value)} />

      {visible.length === 0 && (
        <div className="py-16 text-center text-sm" style={{ color: MUTED, borderTop: `1px solid ${BORDER}` }}>
          {rows.length === 0
            ? t("لا يوجد مقاولون بعد — اضغط «مقاول جديد» أو أسند مقاولًا داخل مشروع.")
            : "لا نتائج مطابقة لهذا البحث."}
        </div>
      )}

      {visible.map(r => {
        const open = openKey === r.key;
        return (
          <div key={r.key} style={{ borderTop: `1px solid ${INK}`, paddingTop: 13, marginBottom: 26 }}>
            {/* ── الترويسة: الاسم والتقييم والهاتف ── */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div style={{ minWidth: 0 }}>
                <div className="flex flex-wrap items-center gap-3">
                  <span style={{ fontSize: 17, fontWeight: 500 }}>{r.name}</span>
                  <Stars value={r.rating} onChange={(n) => onSaveBook(rateContractor(
                    upsertContractor(book, { key: r.key, name: r.name, phone: r.phone, trades: r.trades }),
                    r.key, n))} />
                  {!r.inBook && (
                    <span className="eyebrow" style={{ color: COPPER }}>{t("غير مسجّل في الدفتر")}</span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {r.phone
                    ? <a href={`tel:${r.phone}`} className="num" dir="ltr"
                         style={{ fontSize: 13, color: INK, textDecoration: "none", borderBottom: `1px solid ${BORDER}` }}>
                        {r.phone}
                      </a>
                    : <span className="eyebrow">{t("بلا رقم هاتف")}</span>}
                  {r.trades.length > 0 && (
                    <span style={{ fontSize: 11.5, color: MUTED }}>{r.trades.map(x => t(x)).join(" · ")}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button className="btn" style={{ minHeight: 36, padding: "7px 12px" }}
                        onClick={() => { setEditKey(editKey === r.key ? null : r.key); setAssignKey(null); }}>
                  {t("تعديل")}
                </button>
                {onAddContractor && (
                  <button className="btn" style={{ minHeight: 36, padding: "7px 12px" }}
                          onClick={() => { setAssignKey(assignKey === r.key ? null : r.key); setEditKey(null); }}>
                    {t("إسناد لمشروع")}
                  </button>
                )}
                <button className="btn" style={{ minHeight: 36, padding: "7px 12px" }}
                        onClick={() => setOpenKey(open ? null : r.key)}>
                  {open ? t("إخفاء الحساب") : t("الحساب الجاري")}
                </button>
              </div>
            </div>

            {/* ── الأرقام المجمّعة ── */}
            <MetaGrid cols={4} style={{ columnGap: 16, marginTop: 12 }} items={[
              { label: "قيمة التعاقدات", value: fmt(r.totals.contracted) },
              { label: "المصروف", value: fmt(r.totals.paid) },
              { label: "محتجز الضمان", value: fmt(r.totals.retained), color: COPPER },
              { label: "المتبقي له", value: fmt(r.totals.remaining),
                color: r.totals.remaining < 0 ? DANGER : SAGE },
            ]} />

            {r.overCount > 0 && (
              <div className="mt-2 text-[11.5px]" style={{ color: DANGER, fontWeight: 500 }}>
                تجاوز قيمة التعاقد في {r.overCount} {r.overCount === 1 ? "مشروع" : "مشاريع"}
              </div>
            )}

            {r.notes && <div className="mt-2 text-[11.5px]" style={{ color: MUTED }}>{r.notes}</div>}

            {editKey === r.key && (
              <ContractorRecordForm
                initial={r}
                onSave={saveRecord}
                onCancel={() => setEditKey(null)}
                onDelete={() => { onSaveBook(removeContractor(book, r.key)); setEditKey(null); }} />
            )}

            {assignKey === r.key && onAddContractor && (
              <NewContractorForm clients={clients} fixedName={r.name}
                                 onCancel={() => setAssignKey(null)}
                                 onSave={(clientId, contractor) => {
                                   onAddContractor(clientId, contractor);
                                   setAssignKey(null);
                                 }} />
            )}

            {/* ── الحساب الجاري: سطر لكل مشروع ── */}
            {open && (
              <div className="mt-4">
                {r.projects.length === 0
                  ? <div className="text-[12px]" style={{ color: MUTED }}>{t("لم يُسند إليه عمل بعد.")}</div>
                  : (
                    <table className="editorial">
                      <thead><tr>
                        <th>{t("المشروع")}</th>
                        <th>{t("المرحلة")}</th>
                        <th style={{ textAlign: "end" }}>{t("قيمة التعاقد")}</th>
                        <th style={{ textAlign: "end" }}>{t("المصروف")}</th>
                        <th style={{ textAlign: "end" }}>{t("محتجز")}</th>
                        <th style={{ textAlign: "end" }}>{t("الرصيد")}</th>
                      </tr></thead>
                      <tbody>
                        {r.projects.map((p, i) => (
                          <tr key={i}>
                            <td>
                              <button onClick={() => onOpenClient(p.clientId)}
                                      style={{ background: "none", border: "none", padding: 0,
                                               cursor: "pointer", color: INK, textDecoration: "underline" }}>
                                {p.clientName}
                              </button>
                            </td>
                            <td style={{ color: MUTED, fontSize: 11.5 }}>{p.phase ? t(PHASE_SHORT[p.phase] || p.phase) : "—"}</td>
                            <td className="num" style={{ textAlign: "end" }}>{fmt(p.contractValue)}</td>
                            <td className="num" style={{ textAlign: "end" }}>{fmt(p.paid)}</td>
                            <td className="num" style={{ textAlign: "end", color: COPPER }}>{fmt(p.retained)}</td>
                            <td className="num" style={{ textAlign: "end", fontWeight: 600,
                                     color: p.remaining < 0 ? DANGER : p.settled ? SAGE : INK }}>
                              {fmt(p.remaining)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
              </div>
            )}

            <PortalAccessPanel kind="contractor" id={r.key} name={r.name}
                               brand={brand}
                               onError={(m) => window.alert(m)} />
          </div>
        );
      })}
    </div>
  );
}

export { ContractorsRegistry, ContractorRecordForm, NewContractorForm, PortalAccessPanel, Stars, StatCard };
