/* ════════════════════════════════════════════════════════════════════════
   المراحل — المقايسة والتحصيل والصرف وكشف المقاول

   خرجت هذه المجموعة من App.jsx ضمن تقسيمه. وهي قلب الأداة العمليّ:
   ما الذي في كل مرحلة، وما حُصِّل منها، وما صُرِف عليها، وما للمقاول.

   ومعها مكوّناتها الصغيرة (DayLabourForm · InvoicePhoto · KindBar ·
   SummaryRow) لأن نقلها وحدها كان سيُبقيها تستورد من App.jsx، فلا
   يتغيّر شيء سوى ظهور ملفٍّ جديد يشير إلى القديم.

   ولم يتغيّر حرفٌ من سلوكها: نفس الشيفرة في ملفٍّ آخر، وApp.jsx يُعيد
   تصديرها فتظلّ اختباراتها تستورد منه كما كانت.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useMemo, useRef, useState } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import { photosAvailable, signedUrls, uploadPhoto } from "../data/photos.js";
import { fmt } from "../domain/catalogue.js";
import { ckey, directory } from "../domain/contractorBook.js";
import { COST_KINDS, KIND_COLOR, KIND_LABEL, KIND_SHORT } from "../domain/costing.js";
import { agreedProfitPct, contractValue, contractorLedger, markPhaseDelivered, newContractor, newExpense, newReceipt, phaseBudget, phasePaymentPlan, plannedVsActual, unmarkPhaseDelivered } from "../domain/finance.js";
import { can } from "../domain/permissions.js";
import { DEFAULT_PRICEBOOK, catalogueWithCustom, costAnalysis } from "../domain/pricebook.js";
import { calcByPhase, resolveItem, effectiveByPhase} from "../domain/pricing.js";
import { currency, t } from "./i18n.js";
import { BORDER, INK, LIGHT, MUTED, NAVY, PHASES, PHASE_COLORS, PHASE_SHORT, SAGE, TEXT } from "./tokens.js";

/* ═══════════════════ المقايسة موزّعة على المراحل الخمس ═══════════════════
   هذا هو العرض الذي يُقدَّم للعميل: كل مرحلة بقيمتها كاملة، وما يُحصَّل
   قبل بدئها وما يُحصَّل بعد تسليمها. الأرقام نفسها الموجودة في ملخص السعر
   — لكن مقسّمة على تسلسل التنفيذ بدل نطاقات العمل. */
function PhaseBOQ({ client, settings, currentMember, onChange }) {
  const byPhase = useMemo(() => effectiveByPhase(client, settings), [client, settings]);
  const plan = useMemo(() => phasePaymentPlan(client, settings, byPhase), [client, settings, byPhase]);
  const [openPhase, setOpenPhase] = useState(null);
  const mayEditPrice = can(currentMember, "editUnitPrice");
  const usingOfficeDefault = client.agreedProfitPct === undefined || client.agreedProfitPct === "" || client.agreedProfitPct === null;

  return (
    <div className="sheet mt-4 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-navy">{t("المقايسة بمراحل التنفيذ الخمس")}</div>
          <div className="text-[11px] text-muted">
            {t("قيمة كل مرحلة تُحصَّل كاملة قبل بدء العمل فيها · نسبة الربح تُحصَّل بعد تسليم المرحلة وقبولها")}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="lbl">{t("نسبة الربح المتفق عليها")}</span>
          <input
            type="number" inputMode="decimal" step="0.5" min="0" max="100"
            disabled={!mayEditPrice}
            className="w-20 rounded-md px-2 py-1 text-xs font-bold disabled:opacity-40"
            style={{ border: `1px solid ${plan.pctMissing ? "#A8322B" : BORDER}`, textAlign: "center" }}
            value={usingOfficeDefault ? "" : (Number(client.agreedProfitPct) * 100).toFixed(1)}
            placeholder={((Number(settings.agreedProfitPct) || 0) * 100).toFixed(1)}
            onChange={e => onChange({
              agreedProfitPct: e.target.value === "" ? undefined : Number(e.target.value) / 100,
            })}
          />
          <span className="text-xs font-bold text-muted">%</span>
        </div>
      </div>

      {plan.pctMissing && (
        <div className="mb-3 rounded-lg px-3 py-2 text-[11px] font-semibold"
             style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
          {t("لم تُحدَّد نسبة الربح — كل أعمدة الربح ستظهر صفرًا. اضبطها هنا لهذا العميل، أو من الإعدادات لكل العملاء.")}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {plan.rows.map((row, i) => {
          const p = byPhase.phases[i];
          const color = PHASE_COLORS[row.phase] || NAVY;
          const isOpen = openPhase === row.phase;
          return (
            <div key={row.phase} className="rounded-lg" style={{ border: `1px solid ${BORDER}`, opacity: row.empty ? 0.55 : 1 }}>
              <button
                onClick={() => setOpenPhase(isOpen ? null : row.phase)}
                className="flex w-full flex-wrap items-center gap-2 p-3 text-right"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: color }}>{row.order}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold" style={{ color }}>{t(row.phase)}</span>
                  <span className="block text-[10px] text-muted">
                    {row.empty ? t("لا بنود مُضمَّنة") : `${row.itemCount} ${t("بند")} · ${t("بنود")} ${fmt(row.base)} ${t("+ إشراف واحتياطي وضريبة")}`}
                  </span>
                </span>
                <span className="text-left">
                  <span className="lbl block">{t("قبل البدء")}</span>
                  <span className="num block text-sm font-bold text-navy">{fmt(row.quote)}</span>
                </span>
                <span className="text-left" style={{ minWidth: 88 }}>
                  <span className="lbl block">{t("بعد التسليم")}</span>
                  <span className="num block text-sm font-bold" style={{ color: row.profitDue > 0 ? "#4A6152" : MUTED }}>
                    {fmt(row.profitDue)}
                  </span>
                </span>
                <span className="text-left" style={{ minWidth: 92 }}>
                  <span className="lbl block">{t("إجمالي المرحلة")}</span>
                  <span className="num block text-sm font-bold" style={{ color: "#7A5E22" }}>{fmt(row.phaseTotal)}</span>
                </span>
                <ChevronLeft size={14} style={{ transform: isOpen ? "rotate(-90deg)" : "none", color: MUTED }} />
              </button>

              {isOpen && !row.empty && (
                <div className="border-t px-3 py-2" style={{ borderColor: BORDER }}>
                  {p.lines.filter(l => l.included).map(l => (
                    <div key={l.id} className="flex items-center justify-between gap-2 border-b py-1 last:border-0"
                         style={{ borderColor: "var(--color-line)" }}>
                      <span className="min-w-0 flex-1 text-[11px]">{l.name}</span>
                      <span className="text-[10px] text-muted">{Math.round(l.qty * 100) / 100} {l.unit}</span>
                      <span className="num w-24 text-left text-[11px] font-bold text-navy">{fmt(l.total)} {t("ج.م")}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex flex-col gap-0.5 text-[11px]">
                    <div className="flex justify-between"><span className="text-muted">{t("إجمالي البنود")}</span><span className="num font-bold">{fmt(p.base)}</span></div>
                    {p.supervision > 0 && <div className="flex justify-between"><span className="text-muted">{t("إشراف هندسي")}</span><span className="num">{fmt(p.supervision)}</span></div>}
                    {p.contingency > 0 && <div className="flex justify-between"><span className="text-muted">{t("احتياطي")}</span><span className="num">{fmt(p.contingency)}</span></div>}
                    <div className="flex justify-between"><span className="text-muted">{t("ضريبة القيمة المضافة")}</span><span className="num">{fmt(p.vat)}</span></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 border-t pt-3" style={{ borderColor: BORDER }}>
        <SummaryRow label={t("إجمالي المقايسة (يُحصَّل قبل المراحل)")} value={plan.quoteTotal} />
        <SummaryRow label={`${t("إجمالي الربح")} ${plan.pct > 0 ? `(${(plan.pct * 100).toFixed(1)}%)` : ""} ${t("— بعد التسليمات")}`} value={plan.profitTotal} />
        <SummaryRow label={t("إجمالي قيمة التعاقد")} value={plan.contractTotal} bold />
      </div>
    </div>
  );
}

/* ═══════════════════ جدول التحصيل بالمراحل ═══════════════════
   العمود الفقري النقدي للمشروع: ما يجب تحصيله قبل كل مرحلة،
   وما يُستحق بعد تسليمها — ومنع اعتبار مرحلة جاهزة قبل تحصيلها. */
function PhaseCollection({ client, settings, currentMember, onChange }) {
  const byPhase = useMemo(() => effectiveByPhase(client, settings), [client, settings]);
  const plan = useMemo(() => phasePaymentPlan(client, settings, byPhase), [client, settings, byPhase]);
  const mayCollect = can(currentMember, "editUnitPrice");

  const addReceiptFor = (row, kind) => {
    const list = [...(client.receipts || [])];
    const rc = newReceipt(client.id, list.length + 1, row.phase, kind);
    rc.amount = Math.round(kind === "profit" ? row.profitRemaining : row.baseRemaining);
    rc.note = `${kind === "profit" ? t("ربح") : t("قيمة")} — ${t(row.phase)}`;
    onChange({ receipts: [...list, rc] });
  };
  const toggleDelivered = (row) => {
    onChange({
      phaseDelivered: row.deliveredAt
        ? unmarkPhaseDelivered(client, row.phase)
        : markPhaseDelivered(client, row.phase),
    });
  };

  const STATUS_STYLE = {
    empty:     { bg: "#F4F1EC", fg: "#8C8880" },
    awaiting:  { bg: "#FBEDEC", fg: "#A8322B" },
    ready:     { bg: "#E8EEF7", fg: "#A8553A" },
    profitDue: { bg: "#FAF3E4", fg: "#8A5A2B" },
    done:      { bg: "#EDF2EE", fg: "#4A6152" },
  };

  return (
    <div className="sheet p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="h-section">{t("جدول التحصيل بالمراحل")}</span>
        <span className="text-[11px] text-muted">{t("نسبة الربح")} {(plan.pct * 100).toFixed(1)}%</span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#EDF2EE" }}>
          <div className="lbl">{t("المحصّل")}</div>
          <div className="num text-sm font-bold" style={{ color: "#4A6152" }}>{fmt(plan.collected)}</div>
        </div>
        <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: plan.dueNow > 0 ? "#FBEDEC" : "#F4F1EC" }}>
          <div className="lbl">{t("المستحق الآن")}</div>
          <div className="num text-sm font-bold" style={{ color: plan.dueNow > 0 ? "#A8322B" : MUTED }}>{fmt(plan.dueNow)}</div>
        </div>
        <div className="rounded-lg p-2.5 text-center bg-light">
          <div className="lbl">{t("المتبقي على التعاقد")}</div>
          <div className="num text-sm font-bold text-navy">{fmt(plan.outstanding)}</div>
        </div>
      </div>

      {plan.unallocated > 0 && (
        <div className="mb-3 rounded-lg px-3 py-2 text-[11px] font-semibold" style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
          {fmt(plan.unallocated)} {t("ج.م محصّلة غير منسوبة لأي مرحلة — دفعات سُجّلت قبل تفعيل نظام المراحل. انسبها من قائمة الدفعات أدناه.")}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {plan.rows.map(row => {
          const st = STATUS_STYLE[row.status];
          const color = PHASE_COLORS[row.phase] || NAVY;
          return (
            <div key={row.phase} className="rounded-lg p-3" style={{ border: `1px solid ${BORDER}`, opacity: row.empty ? 0.5 : 1 }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: color }}>{row.order}</span>
                <span className="min-w-0 flex-1 text-sm font-bold" style={{ color }}>{t(row.phase)}</span>
                <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: st.bg, color: st.fg }}>
                  {row.statusLabel}
                </span>
              </div>

              {!row.empty && (
                <>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {/* الدفعة الأولى — قبل البدء */}
                    <div className="rounded-lg p-2.5" style={{ backgroundColor: row.baseSettled ? "#EDF2EE" : "#FAFBFC", border: `1px solid ${BORDER}` }}>
                      <div className="flex items-baseline justify-between">
                        <span className="lbl">{t("قيمة المرحلة — قبل البدء")}</span>
                        <span className="num text-sm font-bold text-navy">{fmt(row.quote)}</span>
                      </div>
                      <div className="mt-1 h-1 w-full" style={{ backgroundColor: "#E4DFD7" }}>
                        <div style={{ height: 4, width: `${row.quote > 0 ? Math.min(100, (row.paidBase / row.quote) * 100) : 100}%`, backgroundColor: "#4A6152" }} />
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-[10px] text-muted">
                          {t("محصّل")} {fmt(row.paidBase)} {t("· متبقٍ")} {fmt(row.baseRemaining)}
                        </span>
                        {mayCollect && row.baseRemaining > 0.5 && (
                          <button onClick={() => addReceiptFor(row, "base")}
                                  className="text-[10px] font-bold underline" style={{ color: NAVY }}>
                            {t("تسجيل تحصيل")}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* الدفعة الثانية — بعد التسليم */}
                    <div className="rounded-lg p-2.5" style={{ backgroundColor: row.deliveredAt && row.profitSettled ? "#EDF2EE" : "#FAFBFC", border: `1px solid ${BORDER}` }}>
                      <div className="flex items-baseline justify-between">
                        <span className="lbl">{t("نسبة الربح — بعد التسليم")}</span>
                        <span className="num text-sm font-bold" style={{ color: "#4A6152" }}>{fmt(row.profitDue)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-[10px] text-muted">
                          {row.deliveredAt
                            ? `${t("سُلّمت")} ${row.deliveredAt} · ${t("محصّل")} ${fmt(row.paidProfit)}`
                            : t("غير مستحقة — المرحلة لم تُسلَّم بعد")}
                        </span>
                        {mayCollect && row.profitClaimable && row.profitRemaining > 0.5 && (
                          <button onClick={() => addReceiptFor(row, "profit")}
                                  className="text-[10px] font-bold underline" style={{ color: "#4A6152" }}>
                            {t("تسجيل تحصيل")}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {!row.mayStart ? (
                      <span className="text-[11px] font-bold" style={{ color: "#A8322B" }}>
                        ⛔ {t("لا تبدأ التنفيذ — لم يُحصَّل")} {fmt(row.baseRemaining)} {t("ج.م من قيمة المرحلة")}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold" style={{ color: "#4A6152" }}>
                        {t("✅ قيمة المرحلة محصّلة — مسموح بالبدء")}
                      </span>
                    )}
                    {mayCollect && (
                      <button onClick={() => toggleDelivered(row)}
                              className="rounded-md px-2.5 py-1 text-[11px] font-bold"
                              style={{
                                backgroundColor: row.deliveredAt ? "#FFFFFF" : NAVY,
                                color: row.deliveredAt ? "#A8322B" : "#FFFFFF",
                                border: `1px solid ${row.deliveredAt ? "#A8322B" : NAVY}`,
                              }}>
                        {row.deliveredAt ? t("إلغاء تعليم التسليم") : t("تعليم المرحلة مُسلَّمة")}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* شريط نِسَب الفئات — يُستعمل في التحليل وفي المقارنة */
function KindBar({ kinds, total }) {
  const sum = total || COST_KINDS.reduce((s, k) => s + (kinds[k] || 0), 0);
  if (!(sum > 0)) return null;
  return (
    <>
      <div className="flex h-2 w-full overflow-hidden rounded" style={{ backgroundColor: "#E4DFD7" }}>
        {COST_KINDS.filter(k => (kinds[k] || 0) > 0).map(k => (
          <div key={k} title={`${t(KIND_LABEL[k])} — ${fmt(kinds[k])} ${t("ج.م")}`}
               style={{ width: `${((kinds[k] || 0) / sum) * 100}%`, backgroundColor: KIND_COLOR[k] }} />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px]">
        {COST_KINDS.filter(k => (kinds[k] || 0) > 0).map(k => (
          <span key={k} style={{ color: KIND_COLOR[k] }}>
            {KIND_SHORT[k]} <b className="num">{fmt(kinds[k])}</b> ({(((kinds[k] || 0) / sum) * 100).toFixed(0)}%)
          </span>
        ))}
      </div>
    </>
  );
}

/* ═══════════════════ تحليل تكلفة المشروع ═══════════════════
   الوجه المخطَّط من المعادلة: كم قدّرنا لكل فئة، مرحلةً مرحلة وبندًا بندًا.
   يُعرض فقط لمن يرى أساس التكلفة — المهندس المنفّذ لا يرى تكاليف المكتب. */
function CostAnalysis({ client, priceBook, currentMember }) {
  const [openPhase, setOpenPhase] = useState(null);
  const analysis = useMemo(() => {
    const list = catalogueWithCustom(priceBook);
    const rows = list.map(it => resolveItem(client, it, Number(client.area) || 0));
    return costAnalysis(priceBook, rows, Object.fromEntries(list.map(i => [i[5], i])));
  }, [client, priceBook]);

  if (!can(currentMember, "viewCostBasis")) return null;

  return (
    <div className="sheet mt-4 p-4">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="h-section">{t("تحليل تكلفة المشروع")}</span>
        <span className="num text-sm font-bold text-navy">{fmt(analysis.totalCost)} {t("ج.م")}</span>
      </div>
      <div className="mb-3 text-[11px] text-muted">
        {t("من دفتر الأسعار — بنفس التصنيف الذي تُسجَّل به مصروفات الموقع، فتصبح المقارنة ممكنة.")}
      </div>

      {analysis.totalCost > 0 && (
        <div className="mb-3"><KindBar kinds={analysis.byKind} total={analysis.totalCost} /></div>
      )}

      {!analysis.complete && (
        <div className="mb-3 rounded-lg px-3 py-2 text-[11px] leading-5"
             style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
          {analysis.coverage === 0
            ? t("لا يوجد بند محلَّل بعد — حلّل البنود من دفتر الأسعار ليصبح لهذا التقرير معنى.")
            : `${t("التحليل يغطي")} ${(analysis.coverage * 100).toFixed(0)}${t("% من قيمة المشروع —")} ${analysis.unanalysed.length} ${t("بندًا بلا تحليل.")}`}
          {analysis.unanalysed.length > 0 && (
            <div className="mt-1">{t("أكبرها:")} {analysis.unanalysed.slice(0, 3).map(u => t(u.name)).join(" · ")}</div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {analysis.phases.filter(p => p.total > 0).map(p => {
          const isOpen = openPhase === p.phase;
          return (
            <div key={p.phase} className="rounded-lg p-2.5" style={{ border: `1px solid ${BORDER}` }}>
              <button onClick={() => setOpenPhase(isOpen ? null : p.phase)}
                      className="flex w-full flex-wrap items-baseline justify-between gap-2 text-right">
                <span className="text-xs font-bold" style={{ color: PHASE_COLORS[p.phase] || NAVY }}>{t(p.phase)}</span>
                <span className="num text-xs font-bold text-navy">
                  {fmt(p.analysed)} {t("ج.م")}
                  {p.unanalysed > 0 && <span className="mr-1 font-normal text-muted"> (+{fmt(p.unanalysed)} {t("غير محلَّل")})</span>}
                </span>
              </button>
              {p.analysed > 0 && <div className="mt-1.5"><KindBar kinds={p.kinds} total={p.analysed} /></div>}

              {isOpen && p.items.length > 0 && (
                <div className="mt-2 border-t pt-2" style={{ borderColor: BORDER }}>
                  {p.items.map(l => (
                    <div key={l.id} className="border-b py-1 last:border-0" style={{ borderColor: "var(--color-line)" }}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[11px] font-semibold">{l.name}</span>
                        <span className="text-[10px] text-muted">
                          تكلفة الوحدة <b className="num">{fmt(l.unitCost)}</b> × {Math.round(l.qty * 100) / 100} {l.unit}
                          {" = "}<b className="num" style={{ color: NAVY }}>{fmt(l.cost)}</b>{" · ربح "}
                          <b className="num" style={{ color: l.profit >= 0 ? "#4A6152" : "#A8322B" }}>{fmt(l.profit)}</b>
                          {l.ratio != null && ` (${(l.ratio * 100).toFixed(0)}%)`}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-2 text-[9px]">
                        {COST_KINDS.filter(k => (l.kinds[k] || 0) > 0).map(k => (
                          <span key={k} style={{ color: KIND_COLOR[k] }}>{KIND_SHORT[k]} {fmt(l.kinds[k])}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════ حسابات مقاولي الباطن ═══════════════════ */

/* ═══════════ عامل باليومية ═══════════
   الفرق عن المقاول ليس في الحجم بل في طبيعة الالتزام: المقاول متعاقد
   بقيمة معلومة يُقاس عليها رصيده ومحتجزه، واليوميّة أجر يُدفع لقاء
   أيام عمل انتهت. لذلك تُسجَّل هنا مصروفَ عمالة لا حسابًا جاريًا —
   وتظهر فورًا في مقارنة المخطط بالفعلي تحت فئة «عمالة». */
function DayLabourForm({ onSave, onCancel }) {
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const [days, setDays] = useState("1");
  const [phase, setPhase] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const total = (Number(rate) || 0) * (Number(days) || 0);
  const canSave = name.trim().length > 1 && total > 0;

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginBottom: 16 }}>
      <div className="h-section mb-3">{t("عامل باليومية")}</div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block" style={{ flex: "1 1 150px" }}>
          <span className="eyebrow">{t("اسم العامل / المعلّم")}</span>
          <input className="inp" value={name} onChange={e => setName(e.target.value)}
                 placeholder={t("مثال: عم رجب — نقاشة")} style={{ marginBottom: 0 }} />
        </label>
        <label className="block" style={{ width: 120 }}>
          <span className="eyebrow">{t("الأجر اليومي")}</span>
          <input className="inp num" type="number" inputMode="decimal" value={rate}
                 onChange={e => setRate(e.target.value)} style={{ marginBottom: 0 }} />
        </label>
        <label className="block" style={{ width: 90 }}>
          <span className="eyebrow">{t("عدد الأيام")}</span>
          <input className="inp num" type="number" inputMode="decimal" value={days}
                 onChange={e => setDays(e.target.value)} style={{ marginBottom: 0 }} />
        </label>
        <label className="block" style={{ width: 150 }}>
          <span className="eyebrow">{t("المرحلة")}</span>
          <select className="inp" value={phase} onChange={e => setPhase(e.target.value)}
                  style={{ marginBottom: 0 }}>
            <option value="">{t("— بلا مرحلة —")}</option>
            {PHASES.map(p => <option key={p} value={p}>{t(PHASE_SHORT[p])}</option>)}
          </select>
        </label>
        <label className="block" style={{ width: 140 }}>
          <span className="eyebrow">{t("التاريخ")}</span>
          <input className="inp" type="date" value={date}
                 onChange={e => setDate(e.target.value)} style={{ marginBottom: 0 }} />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={!canSave}
                onClick={() => onSave({ name: name.trim(), rate, days, phase, date })}>
          {t("حفظ المصروف")}
        </button>
        <button className="btn" onClick={onCancel}>{t("إلغاء")}</button>
        <span className="num" style={{ fontSize: 13 }}>
          {t("الإجمالي:")} <b>{fmt(total)}</b> {currency()}
        </span>
      </div>
    </div>
  );
}

function ContractorLedger({ client, book, onChange }) {
  const led = useMemo(() => contractorLedger(client), [client]);
  const [dayForm, setDayForm] = useState(false);

  /* الدفتر هو المصدر: المكتب يسجّل المقاول مرة واحدة باسمه وهاتفه،
     ثم يختاره في كل مشروع بدل أن يعيد كتابة اسمه — فلا يتفرّق الاسم
     إلى صيغتين ولا ينقسم حسابه الجاري إلى حسابين. */
  const known = useMemo(() => directory(book, []), [book]);
  const already = new Set((client.contractors || []).map(k => ckey(k.name)));

  const add = () => {
    const list = [...(client.contractors || [])];
    onChange({ contractors: [...list, newContractor(client.id, list.length + 1)] });
  };

  const addFromBook = (key) => {
    const rec = known.find(r => r.key === key);
    if (!rec) return;
    const list = [...(client.contractors || [])];
    onChange({ contractors: [...list, {
      ...newContractor(client.id, list.length + 1),
      name: rec.name,
      trade: rec.trades[0] || "",
    }] });
  };

  /* عامل باليومية ليس مقاولًا: لا تعاقد له فلا رصيد ولا محتجز ضمان.
     يُسجَّل مصروف عمالة مباشرة، فيدخل في مقارنة المخطط بالفعلي
     ولا يُفسد حسابات المقاولين بصفوف بلا قيمة تعاقد. */
  const addDayLabour = ({ name, rate, days, phase, date }) => {
    const list = [...(client.expenses || [])];
    const e = newExpense(client.id, list.length + 1, phase, "labour");
    onChange({ expenses: [...list, {
      ...e,
      date: date || e.date,
      vendor: name,
      amount: (Number(rate) || 0) * (Number(days) || 0),
      note: `يومية ${fmt(Number(rate) || 0)} × ${Number(days) || 0} يوم`,
    }] });
    setDayForm(false);
  };
  const patch = (id, p) =>
    onChange({ contractors: (client.contractors || []).map(k => k.id === id ? { ...k, ...p } : k) });
  const remove = (id) =>
    onChange({ contractors: (client.contractors || []).filter(k => k.id !== id) });

  return (
    <div className="sheet p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="h-section">{t("حسابات مقاولي الباطن والعمالة")}</span>
        <div className="flex flex-wrap items-center gap-2">
          <select className="inp" style={{ width: 210, marginBottom: 0 }} value=""
                  onChange={e => { if (e.target.value) addFromBook(e.target.value); }}>
            <option value="">{t("— اختر من دفتر المقاولين —")}</option>
            {known.filter(r => !already.has(r.key)).map(r => (
              <option key={r.key} value={r.key}>
                {r.name}{r.trades.length ? ` · ${r.trades[0]}` : ""}{r.phone ? ` · ${r.phone}` : ""}
              </option>
            ))}
          </select>
          <button onClick={() => setDayForm(v => !v)} className="btn">
            <Plus size={14} /> {t("عامل باليومية")}
          </button>
          <button onClick={add} className="btn btn-primary"><Plus size={14} /> {t("مقاول جديد")}</button>
        </div>
      </div>

      {known.length === 0 && (
        <div className="mb-3 text-[11px]" style={{ color: MUTED }}>
          {t("دفتر المقاولين فارغ — سجّل مقاوليك مرة واحدة من قسم «المقاولون» باسمهم وهاتفهم، ثم اخترهم هنا في كل مشروع.")}
        </div>
      )}

      {dayForm && <DayLabourForm onSave={addDayLabour} onCancel={() => setDayForm(false)} />}

      {led.rows.length === 0 ? (
        <div className="py-3 text-center text-xs text-muted">
          {t("لا يوجد مقاولون. أضف المقاول بقيمة تعاقده، ثم اربط مصروفاته به ليُحسب المتبقي والمحتجز تلقائيًا. ولتسجيل خصم عليه — تأخير أو عيب تنفيذ — سجّله مصروفًا ثم اضغط «اجعله خصمًا».")}
        </div>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["قيمة التعاقدات", led.contracted, NAVY],
              ["مصروف فعلي", led.paid, "#A8553A"],
              ["محتجز ضمان", led.retained, "#8A5A2B"],
              ["متبقٍ لهم", led.remaining, "#4A6152"]].map(([lbl, val, col]) => (
              <div key={lbl} className="rounded-lg p-2 text-center bg-light">
                <div className="lbl">{lbl}</div>
                <div className="num text-sm font-bold" style={{ color: col }}>{fmt(val)}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            {led.rows.map(k => (
              <div key={k.id} className="rounded-lg p-2.5" style={{ border: `1px solid ${k.overCertified ? "#A8322B" : BORDER}` }}>
                <div className="flex flex-wrap items-center gap-2">
                  <input className="inp" style={{ width: 130, marginBottom: 0 }} placeholder={t("اسم المقاول")}
                    value={k.name} onChange={e => patch(k.id, { name: e.target.value })} />
                  <input className="inp" style={{ width: 100, marginBottom: 0 }} placeholder={t("الصنعة")}
                    value={k.trade} onChange={e => patch(k.id, { trade: e.target.value })} />
                  <select className="inp" style={{ width: 140, marginBottom: 0 }} value={k.phase || ""}
                    onChange={e => patch(k.id, { phase: e.target.value })}>
                    <option value="">{t("— المرحلة —")}</option>
                    {PHASES.map(p => <option key={p} value={p}>{t(PHASE_SHORT[p])}</option>)}
                  </select>
                  <input className="inp num" style={{ width: 110, marginBottom: 0 }} type="number" inputMode="decimal"
                    placeholder={t("قيمة التعاقد")} value={k.contractValue || ""}
                    onChange={e => patch(k.id, { contractValue: Number(e.target.value) || 0 })} />
                  <span className="code">{k.id}</span>
                  <button onClick={() => remove(k.id)} className="text-xs" style={{ color: "#A8322B" }}>✕</button>
                </div>

                <div className="mt-2 h-1.5 w-full" style={{ backgroundColor: "#E4DFD7" }}>
                  <div style={{ height: 6, width: `${Math.min(100, k.progress * 100)}%`,
                                backgroundColor: k.overCertified ? "#A8322B" : "#4A6152" }} />
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-[10px]">
                  <span className="text-muted">{t("مستخلصات")} <b className="num">{k.payments}</b></span>
                  <span className="text-muted">{t("مصروف")} <b className="num">{fmt(k.paid)}</b></span>
                  <span style={{ color: "#8A5A2B" }}>{t("محتجز")} <b className="num">{fmt(k.retained)}</b></span>
                  <span className="text-muted">{t("معتمد")} <b className="num">{fmt(k.certified)}</b></span>
                  <span style={{ color: k.remaining < 0 ? "#A8322B" : "#4A6152" }}>
                    متبقٍ <b className="num">{fmt(k.remaining)}</b>
                  </span>
                </div>
                {k.overCertified && (
                  <div className="mt-1 text-[10px] font-bold" style={{ color: "#A8322B" }}>
                    ⛔ المصروف تجاوز قيمة التعاقد بـ {fmt(-k.remaining)} {t("ج.م — راجع قبل أي صرف آخر")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {led.orphanTotal > 0 && (
        <div className="mt-3 rounded-lg px-3 py-2 text-[11px] font-semibold" style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
          {fmt(led.orphanTotal)} {t("ج.م مصروفات مقاولي باطن غير منسوبة لمقاول معيّن")}
          ({led.orphanPayments.length} {t("مصروف) — انسبها ليظهر متبقي كل مقاول بدقة.")}
        </div>
      )}
    </div>
  );
}

/* المصروف الفعلي مقابل مقايسة كل مرحلة — للمالك ومدير المشاريع فقط */

/* ═══════════ صورة الفاتورة ═══════════
   فاتورة الخامات ورقة تضيع. تُرفع هنا بجوار المصروف نفسه، فتبقى
   مربوطة بالبند والمرحلة والمورد — لا في مجلد صور منفصل يُنسى.
   الرابط موقّت لأن التخزين خاص، فيُطلب عند الضغط لا عند فتح الصفحة. */
function InvoicePhoto({ clientId, expense, onSet }) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const available = photosAvailable();
  if (!available) return null;

  const pick = async (ev) => {
    const file = (ev.target.files || [])[0];
    ev.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadPhoto(clientId, "invoice", file);
      onSet(res.path);
    } catch (ex) { window.alert(ex.message); }
    setBusy(false);
  };

  const open = async () => {
    const urls = await signedUrls([expense.photoPath]);
    const u = urls[expense.photoPath];
    if (u) window.open(u, "_blank", "noopener");
  };

  return (
    <span className="flex items-center gap-1.5">
      <button type="button" className="btn" style={{ minHeight: 34, padding: "6px 10px" }}
              disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? "…" : t("صورة الفاتورة")}
      </button>
      {expense.photoPath && (
        <button type="button" onClick={open} className="eyebrow"
                style={{ background: "none", border: "none", cursor: "pointer", color: SAGE }}>
          ✓ {t("عرض")}
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={pick} />
    </span>
  );
}

function PhaseSpend({ client, settings, priceBook, onChange }) {
  const byPhase = useMemo(() => effectiveByPhase(client, settings), [client, settings]);
  const bud = useMemo(() => phaseBudget(client, byPhase), [client, byPhase]);
  const analysis = useMemo(() => {
    const list = catalogueWithCustom(priceBook || DEFAULT_PRICEBOOK);
    const rows = list.map(it => resolveItem(client, it, Number(client.area) || 0));
    return costAnalysis(priceBook || DEFAULT_PRICEBOOK, rows, Object.fromEntries(list.map(i => [i[5], i])));
  }, [client, priceBook]);
  const pva = useMemo(() => plannedVsActual(client, analysis), [client, analysis]);
  const contractors = client.contractors || [];
  const [openPhase, setOpenPhase] = useState(null);

  const addExpense = (phase) => {
    const list = [...(client.expenses || [])];
    onChange({ expenses: [...list, newExpense(client.id, list.length + 1, phase)] });
  };
  const patchExpense = (id, patch) => {
    onChange({ expenses: (client.expenses || []).map(e => e.id === id ? { ...e, ...patch } : e) });
  };
  const removeExpense = (id) => onChange({ expenses: (client.expenses || []).filter(e => e.id !== id) });

  return (
    <div className="sheet p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="h-section">{t("مصروفات الموقع مقابل المقايسة")}</span>
        <button onClick={() => addExpense("")} className="btn btn-primary"><Plus size={14} /> {t("مصروف")}</button>
      </div>
      <div className="mb-3 text-[11px] leading-5 text-muted">
        {t("كل مصروف يُصنَّف بنفس فئات تحليل السعر — فيصبح السؤال قابلًا للإجابة: هل التجاوز في الخامة أم في العمالة أم في المقاول؟ المصروف بلا بند (ونش، نقل، أمن) يُعتبر غير مباشر ويُوزَّع على بنود مرحلته بالتناسب.")}
      </div>

      {/* الإجمالي بالفئة: مخطط مقابل فعلي */}
      {(pva.plannedTotal > 0 || pva.spentTotal > 0) && (
        <div className="mb-3 rounded-lg p-3" style={{ border: `1px solid ${BORDER}` }}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <span className="lbl">{t("إجمالي المشروع بالفئة")}</span>
            <span className="text-[11px]">
              <span className="text-muted">{t("مخطط")} </span>
              <b className="num">{fmt(pva.plannedTotal)}</b>
              <span className="text-muted"> {t("· فعلي")} </span>
              <b className="num" style={{ color: pva.diff < 0 ? "#A8322B" : "#4A6152" }}>{fmt(pva.spentTotal)}</b>
            </span>
          </div>
          {pva.totals.filter(x => x.planned > 0 || x.spent > 0).map(kd => {
            const max = Math.max(kd.planned, kd.spent) || 1;
            return (
              <div key={kd.kind} className="mb-1.5">
                <div className="flex items-baseline justify-between text-[10px]">
                  <span style={{ color: KIND_COLOR[kd.kind] }}>{t(KIND_LABEL[kd.kind])}</span>
                  <span className="num">
                    <span className="text-muted">{fmt(kd.planned)}</span>
                    {" → "}
                    <b style={{ color: kd.overrun ? "#A8322B" : "#4A6152" }}>{fmt(kd.spent)}</b>
                    {kd.overrun && <span style={{ color: "#A8322B" }}> (+{fmt(-kd.diff)})</span>}
                  </span>
                </div>
                <div className="mt-0.5 flex gap-0.5">
                  <div style={{ height: 5, width: `${(kd.planned / max) * 100}%`, backgroundColor: KIND_COLOR[kd.kind], opacity: 0.35 }} />
                </div>
                <div className="flex gap-0.5">
                  <div style={{ height: 5, width: `${(kd.spent / max) * 100}%`, backgroundColor: kd.overrun ? "#A8322B" : KIND_COLOR[kd.kind] }} />
                </div>
              </div>
            );
          })}
          {pva.worstKind && (
            <div className="mt-2 text-[10px] font-bold" style={{ color: "#A8322B" }}>
              {t("أكبر تجاوز في")} {t(KIND_LABEL[pva.worstKind.kind])}: {fmt(pva.worstKind.spent - pva.worstKind.planned)} {t("ج.م فوق المخطط")}
            </div>
          )}
          {pva.coverage < 1 && (
            <div className="mt-1 text-[10px]" style={{ color: "#7A5E22" }}>
              {t("التحليل يغطي")} {(pva.coverage * 100).toFixed(0)}{t("% من المشروع — المقارنة تخصّ المحلَّل وحده.")}
            </div>
          )}
        </div>
      )}

      {/* كل مرحلة: قيمة المقايسة، المصروف، والتفصيل بالفئة */}
      <div className="flex flex-col gap-2">
        {bud.lines.map((l) => {
          const ph = pva.phases.find(x => x.phase === l.phase);
          const isOpen = openPhase === l.phase;
          return (
            <div key={l.phase} className="rounded-lg p-2.5" style={{ border: `1px solid ${BORDER}`, opacity: l.empty ? 0.5 : 1 }}>
              <button onClick={() => setOpenPhase(isOpen ? null : l.phase)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 text-right">
                <span className="text-xs font-bold" style={{ color: PHASE_COLORS[l.phase] || NAVY }}>{t(l.phase)}</span>
                <span className="num text-xs font-bold" style={{ color: l.overrun ? "#A8322B" : "#4A6152" }}>
                  {fmt(l.spent)} / {fmt(l.planned)} {t("ج.م")}
                </span>
              </button>
              <div className="mt-1 h-1.5 w-full" style={{ backgroundColor: "#E4DFD7" }}>
                <div style={{ height: 6, width: `${Math.min(100, l.ratio * 100)}%`, backgroundColor: l.overrun ? "#A8322B" : "#4A6152" }} />
              </div>
              {l.overrun && (
                <div className="mt-1 text-[10px] font-bold" style={{ color: "#A8322B" }}>
                  تجاوز {fmt(-l.diff)} {t("ج.م فوق قيمة بنود المقايسة")}
                </div>
              )}
              {ph && ph.indirect > 0 && (
                <div className="mt-1 text-[10px]" style={{ color: "#7A5E22" }}>
                  منها {fmt(ph.indirect)} {t("ج.م مصروفات غير مباشرة (معدات ونقل وخلافه) تُوزَّع على بنود المرحلة")}
                </div>
              )}

              {isOpen && ph && (
                <div className="mt-2 border-t pt-2" style={{ borderColor: BORDER }}>
                  {!ph.comparable ? (
                    <div className="text-[10px]" style={{ color: "#7A5E22" }}>
                      {t("لا يوجد تحليل سعر لبنود هذه المرحلة — المقارنة بالفئة بلا معنى حتى تُحلَّل من دفتر الأسعار.")}
                    </div>
                  ) : ph.kinds.filter(k => !k.silent).map(k => (
                    <div key={k.kind} className="flex items-baseline justify-between border-b py-1 last:border-0 text-[10px]"
                         style={{ borderColor: "var(--color-line)" }}>
                      <span style={{ color: KIND_COLOR[k.kind] }}>{KIND_LABEL[k.kind]}</span>
                      <span className="num">
                        <span className="text-muted">{t("مخطط")} {fmt(k.planned)}</span>
                        {" · "}
                        <b style={{ color: k.overrun ? "#A8322B" : "#4A6152" }}>{t("فعلي")} {fmt(k.spent)}</b>
                        {k.overrun && <span style={{ color: "#A8322B" }}> (+{fmt(-k.diff)})</span>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(client.expenses || []).length > 0 && (
        <div className="mt-3 border-t pt-3" style={{ borderColor: BORDER }}>
          <div className="lbl mb-2">{t("سجل مصروفات الموقع")}</div>
          <div className="flex flex-col gap-2">
            {(client.expenses || []).map(e => (
              <div key={e.id} className="rounded-lg p-2" style={{ backgroundColor: LIGHT }}>
                <div className="flex flex-wrap items-center gap-2">
                  <input className="inp" style={{ width: 128, marginBottom: 0 }} type="date"
                    value={e.date || ""} onChange={ev => patchExpense(e.id, { date: ev.target.value })} />
                  <select className="inp" style={{ width: 140, marginBottom: 0 }}
                    value={COST_KINDS.includes(e.kind) ? e.kind : "other"}
                    onChange={ev => patchExpense(e.id, { kind: ev.target.value })}>
                    {COST_KINDS.map(k => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}
                  </select>
                  <select className="inp" style={{ width: 140, marginBottom: 0 }} value={e.phase || ""}
                    onChange={ev => patchExpense(e.id, { phase: ev.target.value })}>
                    <option value="">{t("— بلا مرحلة —")}</option>
                    {PHASES.map(p => <option key={p} value={p}>{t(PHASE_SHORT[p])}</option>)}
                  </select>
                  <input className="inp num" style={{ width: 100, marginBottom: 0 }} type="number" inputMode="decimal" placeholder={t("المبلغ")}
                    value={e.amount || ""} onChange={ev => patchExpense(e.id, { amount: Number(ev.target.value) || 0 })} />
                  <input className="inp flex-1" style={{ minWidth: 110, marginBottom: 0 }} placeholder={t("المورد / البيان")}
                    value={e.vendor || ""} onChange={ev => patchExpense(e.id, { vendor: ev.target.value })} />
                  <input className="inp" style={{ width: 118, marginBottom: 0 }} placeholder={t("رقم الفاتورة")}
                    value={e.invoiceNo || ""} onChange={ev => patchExpense(e.id, { invoiceNo: ev.target.value })} />
                  <button onClick={() => removeExpense(e.id)} className="text-xs" style={{ color: "#A8322B" }}>✕</button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <select className="inp" style={{ width: 160, marginBottom: 0 }} value={e.itemId || ""}
                    onChange={ev => patchExpense(e.id, { itemId: ev.target.value })}>
                    <option value="">{t("— غير مباشر (يُوزَّع) —")}</option>
                    {analysis.lines.filter(l => !e.phase || l.phase === e.phase)
                      .map(l => <option key={l.id} value={l.id}>{l.name.slice(0, 30)}</option>)}
                  </select>
                  <InvoicePhoto clientId={client.id} expense={e}
                                onSet={(path) => patchExpense(e.id, { photoPath: path })} />
                  {e.kind === "subcontract" && (
                    <>
                      <select className="inp" style={{ width: 150, marginBottom: 0 }} value={e.contractorId || ""}
                        onChange={ev => patchExpense(e.id, { contractorId: ev.target.value })}>
                        <option value="">{t("— المقاول —")}</option>
                        {contractors.map(k => <option key={k.id} value={k.id}>{k.name || k.id}</option>)}
                      </select>
                      <input className="inp num" style={{ width: 120, marginBottom: 0 }} type="number" inputMode="decimal"
                        placeholder={t("محتجز ضمان")} value={e.retained || ""}
                        onChange={ev => patchExpense(e.id, { retained: Number(ev.target.value) || 0 })} />
                      {/*  الخصم ليس نوعًا ثالثًا من الحركات، بل مستخلص بالسالب:
                          يُنقص ما صُرف له فيرتفع المتبقي بنفس القدر. كان يعمل
                          حسابيًا ولا تقوله الشاشة — فمن أراد خصمًا لم يعرف من
                          أين. الآن زرّ يقلب الإشارة، والسطر يُعلن نفسه خصمًا.  */}
                      <button type="button"
                        onClick={() => patchExpense(e.id, { amount: -Math.abs(Number(e.amount) || 0) })}
                        disabled={Number(e.amount) <= 0}
                        title={t("يقلب المبلغ إلى سالب فيُسجَّل خصمًا على المقاول")}
                        style={{ border: `1px solid ${BORDER}`, background: "transparent", padding: "3px 10px",
                                 fontSize: 11, cursor: Number(e.amount) > 0 ? "pointer" : "default",
                                 opacity: Number(e.amount) > 0 ? 1 : 0.35, fontFamily: "inherit" }}>
                        {t("اجعله خصمًا")}
                      </button>
                      {Number(e.amount) < 0 && (
                        <span style={{ fontSize: 11, fontWeight: 600, color: "#A8322B" }}>
                          {t("خصم على المقاول — يُنقص المصروف ويرفع المتبقي له")}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs font-bold">
            <span className="text-muted">{t("إجمالي المصروف")}</span>
            <span className="num" style={{ color: bud.remaining < 0 ? "#A8322B" : TEXT }}>{fmt(bud.spent)} {t("ج.م")}</span>
          </div>
          {pva.unassigned > 0 && (
            <div className="mt-1 text-[10px]" style={{ color: "#7A5E22" }}>
              منها {fmt(pva.unassigned)} {t("ج.م بلا مرحلة — لا تدخل مقارنة أي مرحلة حتى تُنسب.")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════ سجل المقاولين عبر كل المشاريع ═══════════════════
   المقاول الواحد يعمل غالبًا في أكثر من مشروع، وحساباته كانت مبعثرة
   داخل صفحة كل عميل. هنا يُجمَع بالاسم: كم تعاقد معه إجمالًا، وكم صُرف،
   وكم محتجز لديك، وأين تجاوز. هذا سؤال المكتب لا سؤال المشروع. */

function SummaryRow({ label, value, bold }) {
  return (
    <div className="mb-1.5 flex items-center justify-between text-sm" style={{ color: "#F2EBE2" }}>
      <span style={{ fontWeight: bold ? 700 : 400, color: bold ? "#FFFFFF" : "#F2EBE2" }}>{label}</span>
      <span style={{ fontWeight: bold ? 700 : 600, color: "#FFFFFF" }}>{fmt(value)} {t("ج.م")}</span>
    </div>
  );
}

export { PhaseSpend, PhaseBOQ, PhaseCollection, CostAnalysis, ContractorLedger, DayLabourForm, InvoicePhoto, KindBar, SummaryRow };
