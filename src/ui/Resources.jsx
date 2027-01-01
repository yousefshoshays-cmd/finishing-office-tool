/* ════════════════════════════════════════════════════════════════════════
   مكتبة الموارد — الشاشة التي كانت ناقصة

   في المستودع محرّكٌ كامل لاشتقاق الأسعار: سعر المورد ← وصفة البند ←
   تكلفة الوحدة ← سعر البيع. ٣٤٩ سطرًا، إحدى وعشرون دالّة، اثنان وأربعون
   موردًا مبدئيًّا وعشر وصفات، وسجلّ تاريخيّ لكل تغيير سعر.

   ولم يكن يعمل. لا لعطلٍ فيه، بل لأن أحدًا لم يوصله بشيء: لا شاشة
   تُدخل الأسعار، ولا مكان يحفظها، ولا مُنادٍ يمرّر المكتبة إلى
   resolveItem — فكان `ctx.lib` غائبًا دائمًا، والاشتقاق لا يقع أبدًا.

   هذه الشاشة هي الوصلة. وثلاث قواعد من المحرّك تظهر فيها صراحةً:

     ١) الاشتقاق مُطفأ حتى يُشغّله المكتب بنفسه — وقبل أن يُشغّله يرى
        تقرير الأثر: أيّ البنود يتغيّر، وبكم. لا يتحرّك سعرٌ في مقايسةٍ
        مفتوحة دون أن يقرّره صاحبها ويراه.
     ٢) لا يُخترع سعر. المورد بلا سعر يبقى صفرًا معلنًا، والبند الذي
        يعتمد عليه يُعلَّم «تحليل ناقص» — لا يُعطى رقمًا يبدو صحيحًا.
     ٣) أسعار البذرة معلَّمة «تحتاج مراجعة» حتى يكتب المكتب سعره بنفسه،
        لأن رقمًا تقريبيًّا يتسلّل إلى عقدٍ موقّع أسوأ من غيابه.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useMemo, useState } from "react";
import { AlertCircle, Check, Save, Plus } from "lucide-react";
import {
  resourceList, resourcesByKind, setResourcePrice, upsertResource, newResource,
  libraryHealth, bulkAdjust, pricingImpact, marketMovementReport,
} from "../domain/resources.js";
import { seedLibrary, seedRecipes } from "../domain/resourceSeed.js";
import { COST_KINDS, KIND_LABEL } from "../domain/costing.js";
import { ITEMS } from "../domain/catalogue.js";
import { fmt } from "../domain/catalogue.js";
import { t } from "./i18n.js";
import { INK, MUTED, LINE, SAGE, COPPER, DANGER, BORDER } from "./tokens.js";

const box = { border: `1px solid ${LINE}`, background: "#FFFFFF" };

function Stat({ n, label, tone }) {
  return (
    <div style={{ ...box, padding: "10px 12px", minWidth: 104 }}>
      <div className="num" style={{ fontSize: 22, color: tone || INK }}>{n}</div>
      <div style={{ fontSize: 12, color: MUTED }}>{t(label)}</div>
    </div>
  );
}

export default function Resources({ lib, book, onSaveLib, onSaveBook }) {
  const [kind, setKind] = useState(COST_KINDS[0]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [pct, setPct] = useState("");
  const [showImpact, setShowImpact] = useState(false);

  const health = useMemo(() => libraryHealth(lib), [lib]);
  const rows = useMemo(() => resourcesByKind(lib, kind), [lib, kind]);
  const impact = useMemo(
    () => (showImpact ? pricingImpact(lib, book, ITEMS) : null),
    [showImpact, lib, book]
  );
  const movement = useMemo(() => {
    const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    return marketMovementReport(lib, since);
  }, [lib]);

  const empty = health.total === 0;
  const derived = book?.useDerivedPricing === true;

  const say = (m) => { setNote(m); setTimeout(() => setNote(""), 4000); };

  async function seed() {
    setBusy(true);
    try {
      await onSaveLib(seedLibrary(lib));
      await onSaveBook(seedRecipes(book));
      say("بدأت المكتبة باثنين وأربعين موردًا وعشر وصفات — وكلّها معلَّمة «تحتاج مراجعة» حتى تكتب أسعارك.");
    } finally { setBusy(false); }
  }

  async function price(id, value) {
    const v = Number(value);
    if (!(v >= 0)) return;
    await onSaveLib(setResourcePrice(lib, id, v));
  }

  async function adjust() {
    const p = Number(pct);
    if (!p) return;
    setBusy(true);
    try {
      await onSaveLib(bulkAdjust(lib, { kind, pct: p / 100 }));
      say(`عُدِّل ${rows.length} موردًا في «${KIND_LABEL[kind]}» بنسبة ${p}% — وسُجّل كل تغيير بتاريخه.`);
      setPct("");
    } finally { setBusy(false); }
  }

  async function toggleDerived(on) {
    setBusy(true);
    try {
      await onSaveBook({ ...book, useDerivedPricing: on });
      say(on
        ? "الاشتقاق يعمل الآن: أسعار البنود تتبع موردَيها. والعقود الموقّعة مجمّدة لا تتأثر."
        : "عاد التسعير إلى الكتالوج. مكتبتك محفوظة كما هي.");
    } finally { setBusy(false); }
  }

  if (empty) {
    return (
      <div style={{ ...box, padding: 20, maxWidth: 620 }}>
        <div style={{ fontSize: 17, color: INK, marginBottom: 8 }}>{t("مكتبة الموارد")}</div>
        <p style={{ fontSize: 13, lineHeight: 1.9, color: MUTED, marginBottom: 14 }}>
          {t("بدل أن تعدّل سعر كل بند يدويًا كلّما تحرّك السوق، تُدخل سعر المورد مرّة — شيكارة الأسمنت، يومية المعلّم — فيتحرّك كل بند يستعمله.")}
        </p>
        <button onClick={seed} disabled={busy}
          style={{ ...box, borderColor: INK, background: INK, color: "#FFFFFF", padding: "10px 16px", fontSize: 13, cursor: "pointer" }}>
          {t("ابدأ بمكتبة السوق المصري")}
        </button>
        <p style={{ fontSize: 12, color: MUTED, marginTop: 10 }}>
          {t("أسعارها تقريبية ومعلَّمة «تحتاج مراجعة» — لتعمل من أول دقيقة، ولا تتسلّل إلى عقد قبل أن تراجعها.")}
        </p>
      </div>
    );
  }

  return (
    <div>
      {note && (
        <div style={{ ...box, borderColor: SAGE, padding: "10px 12px", marginBottom: 12, fontSize: 13, color: INK }}>
          {note}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <Stat n={health.total} label="موردًا" />
        <Stat n={health.ready} label="جاهز" tone={SAGE} />
        <Stat n={health.needsReview.length} label="يحتاج مراجعة" tone={health.needsReview.length ? COPPER : MUTED} />
        <Stat n={health.unpriced.length} label="بلا سعر" tone={health.unpriced.length ? DANGER : MUTED} />
        <Stat n={health.stale.length} label="سعره قديم" tone={health.stale.length ? COPPER : MUTED} />
      </div>

      {/* الاشتقاق: لا يُشغَّل قبل أن يُرى أثره */}
      <div style={{ ...box, padding: 14, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontSize: 14, color: INK }}>
              {t("اشتقاق أسعار البنود من المكتبة")}
              <span className="num" style={{ marginInlineStart: 8, fontSize: 12, color: derived ? SAGE : MUTED }}>
                {derived ? t("يعمل") : t("مطفأ")}
              </span>
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 4, lineHeight: 1.8 }}>
              {derived
                ? t("سعر كل بند له وصفة يُحسب من موردَيه. والعقود الموقّعة مجمّدة لا تتأثر.")
                : t("الأسعار الآن من الكتالوج. قبل التشغيل، طالع الأثر: أيّ البنود يتغيّر وبكم.")}
            </div>
          </div>
          <button onClick={() => setShowImpact(v => !v)}
            style={{ ...box, padding: "8px 12px", fontSize: 12, cursor: "pointer", color: INK }}>
            {showImpact ? t("إخفاء الأثر") : t("طالع الأثر قبل التشغيل")}
          </button>
          <button onClick={() => toggleDerived(!derived)} disabled={busy}
            style={{ ...box, padding: "8px 14px", fontSize: 12, cursor: "pointer",
                     borderColor: derived ? LINE : INK,
                     background: derived ? "#FFFFFF" : INK, color: derived ? INK : "#FFFFFF" }}>
            {derived ? t("أطفئ الاشتقاق") : t("شغّل الاشتقاق")}
          </button>
        </div>

        {showImpact && impact && (
          <div style={{ marginTop: 12, borderTop: `1px solid ${LINE}`, paddingTop: 10 }}>
            {impact.rows.length === 0 ? (
              <div style={{ fontSize: 13, color: MUTED }}>
                {t("لا بند له وصفة كاملة بعد — فالاشتقاق لن يغيّر شيئًا. أضف وصفات من دفتر الأسعار.")}
              </div>
            ) : (
              <>
                <div style={{ fontSize: 13, color: INK, marginBottom: 8 }}>
                  {impact.covered} {t("بندًا له وصفة")} · <span style={{ color: COPPER }}>{impact.up.length} {t("يرتفع")}</span> · <span style={{ color: SAGE }}>{impact.down.length} {t("ينخفض")}</span>
                  {impact.incomplete.length > 0 && (
                    <span style={{ color: DANGER }}> · {impact.incomplete.length} {t("تحليله ناقص")}</span>
                  )}
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ color: MUTED, textAlign: "start" }}>
                        <th style={{ padding: "4px 6px", textAlign: "start" }}>{t("البند")}</th>
                        <th style={{ padding: "4px 6px", textAlign: "start" }}>{t("المستوى")}</th>
                        <th style={{ padding: "4px 6px", textAlign: "end" }}>{t("الآن")}</th>
                        <th style={{ padding: "4px 6px", textAlign: "end" }}>{t("يصير")}</th>
                        <th style={{ padding: "4px 6px", textAlign: "end" }}>{t("الفارق")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {impact.rows.slice(0, 12).map((r, i) => (
                        <tr key={i} style={{ borderTop: `1px solid ${LINE}` }}>
                          <td style={{ padding: "5px 6px", color: INK }}>
                            {t(r.name)}
                            {!r.complete && <span style={{ color: DANGER, marginInlineStart: 6 }}>{t("ناقص")}</span>}
                          </td>
                          <td className="num" style={{ padding: "5px 6px", color: MUTED }}>{r.levelIdx + 1}</td>
                          <td className="num" style={{ padding: "5px 6px", textAlign: "end" }}>{fmt(r.now)}</td>
                          <td className="num" style={{ padding: "5px 6px", textAlign: "end" }}>{fmt(r.next)}</td>
                          <td className="num" style={{ padding: "5px 6px", textAlign: "end", color: r.diff > 0 ? COPPER : SAGE }}>
                            {r.diff > 0 ? "+" : ""}{Math.round(r.pct * 100)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {impact.rows.length > 12 && (
                  <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>
                    {t("وأكثر")} — {impact.rows.length - 12}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* حركة السوق: ما تحرّك فعلًا في تسعين يومًا */}
      {movement && movement.rows && movement.rows.length > 0 && (
        <div style={{ ...box, padding: 12, marginBottom: 14 }}>
          <div style={{ fontSize: 13, color: INK, marginBottom: 6 }}>{t("تحرّك في آخر تسعين يومًا")}</div>
          <div style={{ fontSize: 12, color: MUTED, lineHeight: 2 }}>
            {movement.rows.slice(0, 6).map((r, i) => (
              <span key={i} style={{ marginInlineEnd: 14 }}>
                {t(r.name)} <span className="num" style={{ color: r.pct > 0 ? COPPER : SAGE }}>
                  {r.pct > 0 ? "+" : ""}{Math.round(r.pct * 100)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* الموارد، مصنّفة كما يشتري المكتب */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {COST_KINDS.map(k => (
          <button key={k} onClick={() => setKind(k)}
            style={{ ...box, padding: "6px 12px", fontSize: 12, cursor: "pointer",
                     borderColor: k === kind ? INK : LINE, color: k === kind ? INK : MUTED }}>
            {t(KIND_LABEL[k])} <span className="num">{health.byKind[k] || 0}</span>
          </button>
        ))}
      </div>

      <div style={{ ...box, padding: 12 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: MUTED }}>{t("تعديل جماعي لهذا التصنيف")}</span>
          <input value={pct} onChange={e => setPct(e.target.value)} inputMode="decimal" placeholder="%"
            style={{ ...box, width: 72, padding: "6px 8px", fontSize: 13, textAlign: "center" }} />
          <button onClick={adjust} disabled={busy || !pct}
            style={{ ...box, padding: "6px 12px", fontSize: 12, cursor: "pointer", color: INK }}>
            {t("طبّق")}
          </button>
          <span style={{ fontSize: 11, color: MUTED }}>
            {t("يُسجَّل كل تغيير بتاريخه — حركة السوق تُقاس لا تُتذكَّر.")}
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ color: MUTED }}>
                <th style={{ padding: "6px 8px", textAlign: "start" }}>{t("المورد")}</th>
                <th style={{ padding: "6px 8px", textAlign: "start" }}>{t("الوحدة")}</th>
                <th style={{ padding: "6px 8px", textAlign: "end" }}>{t("السعر")}</th>
                <th style={{ padding: "6px 8px", textAlign: "start" }}>{t("آخر تحديث")}</th>
                <th style={{ padding: "6px 8px", textAlign: "start" }}>{t("الحالة")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} style={{ borderTop: `1px solid ${LINE}` }}>
                  <td style={{ padding: "6px 8px", color: INK }}>{t(r.name)}</td>
                  <td style={{ padding: "6px 8px", color: MUTED }}>{t(r.unit)}</td>
                  <td style={{ padding: "6px 8px", textAlign: "end" }}>
                    <input defaultValue={r.price || ""} inputMode="decimal"
                      onBlur={e => { if (String(e.target.value) !== String(r.price || "")) price(r.id, e.target.value); }}
                      style={{ ...box, width: 96, padding: "5px 8px", fontSize: 13, textAlign: "end" }} />
                  </td>
                  <td className="num" style={{ padding: "6px 8px", color: MUTED, fontSize: 12 }}>
                    {r.priceDate || "—"}
                  </td>
                  <td style={{ padding: "6px 8px", fontSize: 12 }}>
                    {!(Number(r.price) > 0)
                      ? <span style={{ color: DANGER }}>{t("بلا سعر")}</span>
                      : r.needsReview
                        ? <span style={{ color: COPPER }}>{t("تحتاج مراجعة")}</span>
                        : <span style={{ color: SAGE }}>{t("سعرك أنت")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <div style={{ fontSize: 13, color: MUTED, padding: 8 }}>{t("لا موارد في هذا التصنيف بعد.")}</div>
        )}
      </div>
    </div>
  );
}
