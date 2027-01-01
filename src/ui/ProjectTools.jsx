/* ════════════════════════════════════════════════════════════════════════
   أدوات المشروع — دفتر الأسعار · المقايسة الكاملة · جدول الغرف · المالية

   خرجت هذه المكوّنات من App.jsx ضمن تقسيمه. وكلٌّ منها مغلقٌ على نفسه:
   لا يستورد من App.jsx شيئًا، ولا يستورده منه أحدٌ سوى الشاشة التي
   تعرضه — فنقلُها لا يُنشئ تبعيّةً جديدة، بل يزيل واحدة.

   نفس الشيفرة، في ملفٍّ آخر، وApp.jsx يُعيد تصديرها.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useMemo, useState } from "react";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { ITEMS, fmt } from "../domain/catalogue.js";
import { COST_KINDS, KIND_COLOR, KIND_LABEL, KIND_SHORT, analysisShares, analysisTotal } from "../domain/costing.js";
import { VARIATION_STATUS, contractValue, newReceipt, newVariation, variationTotal } from "../domain/finance.js";
import { parseCSV, parseSchedule } from "../domain/importSchedule.js";
import { can } from "../domain/permissions.js";
import { catalogueWithCustom, itemAnalysis, itemMargin, marginHealth, setItemAnalysis, staleItems, updateBookItem } from "../domain/pricebook.js";
import { resolveItem } from "../domain/pricing.js";
import { ROOM_TYPES, applySuggestions, deriveQuantities, newRoom, roomMetrics } from "../domain/rooms.js";
import { catalogueDriftReport } from "../domain/suggest.js";
import { ContractorLedger, PhaseCollection, PhaseSpend, SummaryRow } from "./Phases.jsx";
import { t } from "./i18n.js";
import { BORDER, LEVELS, LEVEL_COLORS, LIGHT, NAVY, PHASES, PHASE_SHORT, TEXT } from "./tokens.js";

function RoomSchedule({ client, onChange }) {
  const [importMsg, setImportMsg] = useState([]);
  const rooms = client.rooms || [];
  const q = deriveQuantities(rooms);
  const setRooms = (next) => onChange({ rooms: next });

  const apply = (force) => {
    const res = applySuggestions({ ...client, rooms }, rooms, { force });
    onChange({ items: res.client.items, area: q.floorArea || client.area });
  };

  return (
    <div className="sheet mt-4 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="h-section">{t("جدول الغرف")}</span>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setRooms([...rooms, newRoom(rooms.length + 1)])} className="btn btn-primary">
            <Plus size={14} /> {t("غرفة")}
          </button>
          <label className="btn" style={{ border: "1px solid var(--color-line)", color: NAVY, cursor: "pointer" }}
                 title={t("صدّر Room Schedule من Revit إلى CSV واستورده هنا")}>
            <UploadCloud size={14} /> {t("استيراد من BIM")}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              const res = parseSchedule(parseCSV(await f.text()));
              setImportMsg(res.warnings);
              if (res.rooms.length) setRooms([...rooms, ...res.rooms]);
            }} />
          </label>
        </div>
      </div>

      {importMsg.length > 0 && (
        <div className="mb-2 p-2 text-[10px]" style={{ background: "#FAF3E4", border: "1px solid #E8C97A", borderRadius: 2 }}>
          {importMsg.map((w, i) => <div key={i} style={{ color: "#7A5E22" }}>• {w}</div>)}
        </div>
      )}
      {rooms.length === 0 ? (
        <div className="py-4 text-center text-xs text-muted">
          {t("أدخل الغرف يدويًا، أو استورد Room Schedule من نموذج Revit مباشرة — فتُحسب كميات الأرضيات والسكيرتنج وسيراميك الحمامات تلقائيًا.")}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {rooms.map((r, i) => {
              const m = roomMetrics(r);
              return (
                <div key={r.id || i} className="flex flex-wrap items-center gap-2">
                  <input className="inp" style={{ width: 120 }} placeholder={t("الاسم")}
                    value={r.name || ""} onChange={e => setRooms(rooms.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                  <select className="inp" style={{ width: 110 }} value={r.type}
                    onChange={e => setRooms(rooms.map((x, j) => j === i ? { ...x, type: e.target.value } : x))}>
                    {Object.keys(ROOM_TYPES).map(rt => <option key={rt} value={rt}>{t(rt)}</option>)}
                  </select>
                  <input className="inp num" style={{ width: 74 }} type="number" inputMode="decimal" placeholder={t("طول")}
                    value={r.length || ""} onChange={e => setRooms(rooms.map((x, j) => j === i ? { ...x, length: Number(e.target.value) || 0 } : x))} />
                  <input className="inp num" style={{ width: 74 }} type="number" inputMode="decimal" placeholder={t("عرض")}
                    value={r.width || ""} onChange={e => setRooms(rooms.map((x, j) => j === i ? { ...x, width: Number(e.target.value) || 0 } : x))} />
                  <span className="num text-xs text-muted" style={{ width: 70 }}>{m.area} {t("م²")}</span>
                  <button onClick={() => setRooms(rooms.filter((_, j) => j !== i))} className="text-gray-300 hover:text-red-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-4" style={{ borderColor: "var(--color-line)" }}>
            <div><span className="lbl">{t("أرضيات")}</span><span className="tb-value">{q.floorArea} {t("م²")}</span></div>
            <div><span className="lbl">{t("سكيرتنج")}</span><span className="tb-value">{q.dryPerimeter} {t("م")}</span></div>
            <div><span className="lbl">{t("حوائط رطبة")}</span><span className="tb-value">{q.wetWallArea} {t("م²")}</span></div>
            <div><span className="lbl">{t("حمامات")}</span><span className="tb-value">{q.bathrooms}</span></div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => apply(false)} className="btn btn-gold">{t("تطبيق على المقايسة")}</button>
            <button onClick={() => apply(true)} className="btn" style={{ border: "1px solid var(--color-line)", color: NAVY }}>
              {t("تطبيق واستبدال اليدوي")}
            </button>
          </div>
          <div className="mt-1.5 text-[10px] text-muted">
            {t("التطبيق العادي لا يمس أي كمية أدخلتها بنفسك — الاستبدال يدهسها.")}
          </div>
        </>
      )}
    </div>
  );
}

function FinancePanel({ client, settings, priceBook, contractorBook, currentMember, onChange }) {
  const maySeeCost = can(currentMember, "viewCostBasis");
  const cv = contractValue(client);

  const addVariation = () => {
    const list = [...(client.variations || [])];
    onChange({ variations: [...list, newVariation(client.id, list.length + 1)] });
  };
  const patchVariation = (id, patch) => {
    onChange({ variations: (client.variations || []).map(v => v.id === id ? { ...v, ...patch } : v) });
  };
  const addReceipt = () => {
    const list = [...(client.receipts || [])];
    onChange({ receipts: [...list, newReceipt(client.id, list.length + 1)] });
  };
  const patchReceipt = (id, patch) => {
    onChange({ receipts: (client.receipts || []).map(r => r.id === id ? { ...r, ...patch } : r) });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* التحصيل بالمراحل — العمود الفقري النقدي للمشروع */}
      <PhaseCollection client={client} settings={settings} currentMember={currentMember} onChange={onChange} />

      {/* قيمة العقد */}
      <div className="sheet p-4">
        <div className="mb-3 h-section">{t("قيمة العقد")}</div>
        <SummaryRow label={`${t("الأصل — متعاقد")} ${client.contract.signedAt}`} value={cv.base} />
        <SummaryRow label={t("أوامر تغيير معتمدة")} value={cv.variations} />
        <SummaryRow label={t("القيمة الحالية")} value={cv.total} bold />
        {cv.pendingCount > 0 && (
          <div className="mt-2 text-xs" style={{ color: "#8A5A2B" }}>
            {cv.pendingCount} {t("أمر تغيير بانتظار موافقة العميل بقيمة")} {fmt(cv.pendingValue)} {t("ج.م — غير محتسبة أعلاه")}
          </div>
        )}
      </div>

      {/* أوامر التغيير */}
      <div className="sheet p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="h-section">{t("أوامر التغيير")}</span>
          <button onClick={addVariation} className="btn btn-gold"><Plus size={14} /> {t("أمر جديد")}</button>
        </div>
        {(client.variations || []).length === 0 ? (
          <div className="py-4 text-center text-xs text-muted">
            {t("لا توجد أوامر تغيير. سجّل هنا أي طلب من العميل بعد التعاقد ليُوثَّق بقيمته وتاريخه.")}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {(client.variations || []).map(v => (
              <div key={v.id} className="flex flex-wrap items-center gap-2 border-b pb-2" style={{ borderColor: "var(--color-line)" }}>
                <input className="inp flex-1" style={{ minWidth: 140 }} placeholder={t("وصف التغيير")}
                  value={v.title || ""} onChange={e => patchVariation(v.id, { title: e.target.value })} />
                <input className="inp num" style={{ width: 110 }} type="number" inputMode="decimal" placeholder={t("القيمة")}
                  value={v.lines?.[0]?.price ?? ""} disabled={!maySeeCost}
                  onChange={e => patchVariation(v.id, { lines: [{ name: v.title || "تغيير", qty: 1, price: Number(e.target.value) || 0 }] })} />
                <select className="inp" style={{ width: 150 }} value={v.status}
                  onChange={e => patchVariation(v.id, { status: e.target.value })}>
                  {Object.entries(VARIATION_STATUS).map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
                </select>
                <span className="num text-xs font-bold text-navy" style={{ width: 90 }}>{fmt(variationTotal(v))} {t("ج.م")}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* سجل الدفعات — كل دفعة منسوبة لمرحلة ونوع، وإلا لم تُحتسب في جدول التحصيل */}
      <div className="sheet p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="h-section">{t("سجل الدفعات")}</span>
          <button onClick={addReceipt} className="btn btn-primary"><Plus size={14} /> {t("دفعة")}</button>
        </div>
        {(client.receipts || []).length === 0 ? (
          <div className="py-4 text-center text-xs text-muted">
            {t("لا توجد دفعات مسجّلة. سجّلها من جدول التحصيل أعلاه ليُنسب كل مبلغ لمرحلته تلقائيًا.")}
          </div>
        ) : (
          <>
            <div className="mb-2 text-[11px] text-muted">
              {t("دفعة بلا مرحلة تُحسب في الإجمالي لكنها لا تفتح البدء في أي مرحلة — انسبها هنا.")}
            </div>
            <div className="flex flex-col gap-2">
              {(client.receipts || []).map(r => (
                <div key={r.id} className="flex flex-wrap items-center gap-2">
                  <input className="inp" style={{ width: 130 }} type="date"
                    value={r.date || ""} onChange={e => patchReceipt(r.id, { date: e.target.value })} />
                  <select className="inp" style={{ width: 150 }}
                    value={r.phase || ""}
                    onChange={e => patchReceipt(r.id, { phase: e.target.value })}>
                    <option value="">{t("— بلا مرحلة —")}</option>
                    {PHASES.map(p => <option key={p} value={p}>{t(PHASE_SHORT[p])}</option>)}
                  </select>
                  <select className="inp" style={{ width: 110 }}
                    value={r.kind === "profit" ? "profit" : "base"}
                    onChange={e => patchReceipt(r.id, { kind: e.target.value })}>
                    <option value="base">{t("قيمة المرحلة")}</option>
                    <option value="profit">{t("نسبة الربح")}</option>
                  </select>
                  <input className="inp num" style={{ width: 110 }} type="number" inputMode="decimal" placeholder={t("المبلغ")}
                    value={r.amount || ""} onChange={e => patchReceipt(r.id, { amount: Number(e.target.value) || 0 })} />
                  <input className="inp flex-1" style={{ minWidth: 110 }} placeholder={t("ملاحظة")}
                    value={r.note || ""} onChange={e => patchReceipt(r.id, { note: e.target.value })} />
                  <button onClick={() => onChange({ receipts: (client.receipts || []).filter(x => x.id !== r.id) })}
                          className="text-xs" style={{ color: "#A8322B" }}>✕</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* المقاولون ومصروفات الموقع — للمالك والمدير فقط */}
      {maySeeCost && <ContractorLedger client={client} book={contractorBook} onChange={onChange} />}
      {maySeeCost && (
        <PhaseSpend client={client} settings={settings} priceBook={priceBook} onChange={onChange} />
      )}
    </div>
  );
}

/* ============================= Full itemized BOQ editor (per-item overrides) ============================= */
function FullItemBOQ({ client, onChange, currentMember }) {
  const [expanded, setExpanded] = useState(false);
  const mayEditPrice = can(currentMember, "editUnitPrice");
  const area = Number(client.area) || 0;
  const recs = client.items || {};
  const customCount = Object.keys(recs).filter(k => Object.keys(recs[k] || {}).length > 0).length;

  // كل التعديلات تمر من هنا: مفتاح واحد (معرّف البند) وسجل واحد.
  // لم يعد ممكنًا أن تتفرّق قيم البند الواحد بين خرائط متوازية.
  const patchItem = (id, field, value) => {
    const next = { ...recs };
    const rec = { ...(next[id] || {}) };
    if (value === undefined || value === "") delete rec[field];
    else rec[field] = value;
    if (Object.keys(rec).length === 0) delete next[id];
    else next[id] = rec;
    onChange({ items: next });
  };

  const setPriceOverride = (id, value) => {
    const next = { ...recs };
    const rec = { ...(next[id] || {}) };
    if (value === "" || value === undefined) { delete rec.price; delete rec.priceDate; }
    else { rec.price = value; rec.priceDate = new Date().toISOString().slice(0, 10); }
    if (Object.keys(rec).length === 0) delete next[id]; else next[id] = rec;
    onChange({ items: next });
  };

  const resetItem = (id) => {
    const next = { ...recs }; delete next[id];
    onChange({ items: next });
  };

  const resetAll = () => onChange({ items: {} });

  let currentScope = null;

  return (
    <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="text-sm font-bold text-navy">{t("المقايسة الكاملة القابلة للتعديل (")}{ITEMS.length} {t("بند)")}</div>
          {customCount > 0 && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
              {customCount} {t("تخصيص يدوي")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {customCount > 0 && (
            <button onClick={resetAll} className="text-xs font-semibold underline" style={{ color: "#A8322B" }}>
              {t("إعادة الكل للوضع الافتراضي")}
            </button>
          )}
          <button onClick={() => setExpanded(!expanded)} className="rounded-lg px-3 py-1.5 text-xs font-bold text-white bg-navy">
            {expanded ? t("إخفاء") : t("عرض وتعديل كل البنود")}
          </button>
        </div>
      </div>

      {!expanded && (
        <p className="mt-2 text-xs leading-6 text-muted">
          {t("الجدول أعلاه بيتحكم في المستوى على مستوى الفئة كاملة. افتح هنا لو محتاج تغيّر مستوى أو كمية أو سعر وحدة أو تضمين بند واحد بعينه بشكل مستقل — مفيد لتغيّرات سعر السوق أثناء التنفيذ أو اختلاف سعر التوريد بين عميل وآخر. أي تعديل بيتزامن فورًا زي باقي البيانات.")}
        </p>
      )}

      {expanded && (
        <div className="mt-3 flex flex-col gap-0.5">
          <div className="hidden grid-cols-12 gap-2 px-2 pb-1 text-[10px] font-bold sm:grid text-muted">
            <div className="col-span-3">{t("البند")}</div>
            <div className="col-span-2">{t("الكمية")}</div>
            <div className="col-span-2">{t("المستوى")}</div>
            <div className="col-span-2">{t("سعر الوحدة")}</div>
            <div className="col-span-2">{t("الإجمالي")}</div>
            <div className="col-span-1"></div>
          </div>
          {ITEMS.map((item, i) => {
            const [scope, name, unit] = item;
            const r = resolveItem(client, item, area);
            const showScopeHeader = scope !== currentScope;
            currentScope = scope;
            const rec = recs[r.id] || {};
            const isCustom = r.overrides.length > 0;
            return (
              <React.Fragment key={name}>
                {showScopeHeader && (
                  <div className="mt-3 mb-1 text-xs font-bold text-muted">{t(scope)}</div>
                )}
                <div
                  className="grid grid-cols-12 items-center gap-2 px-2 py-2"
                  style={{ backgroundColor: isCustom ? "#FFFBEB" : (i % 2 ? "#FFFFFF" : LIGHT) }}
                >
                  <div className="col-span-12 flex items-center gap-2 sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={r.included}
                      onChange={e => patchItem(r.id, "included", e.target.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold leading-4">{name}</span>
                      <span className="code mt-0.5 inline-block">{r.id}</span>
                    </span>
                  </div>
                  <div className="col-span-6 sm:col-span-2">
                    <input
                      type="number" inputMode="decimal"
                      disabled={!r.included}
                      className="w-full rounded-md px-2 py-1 text-xs disabled:opacity-40"
                      style={{ border: `1px solid ${BORDER}` }}
                      value={rec.qty !== undefined ? rec.qty : Math.round(r.qty * 100) / 100}
                      onChange={e => patchItem(r.id, "qty", e.target.value)}
                    />
                    <span className="text-[10px] text-muted">{unit}</span>
                  </div>
                  <div className="col-span-6 sm:col-span-2">
                    <select
                      disabled={!r.included}
                      className="w-full rounded-md px-1.5 py-1 text-xs disabled:opacity-40"
                      style={{ border: `1px solid ${BORDER}` }}
                      value={rec.level || ""}
                      onChange={e => patchItem(r.id, "level", e.target.value || undefined)}
                    >
                      <option value="">{t("افتراضي الفئة")}</option>
                      {LEVELS.map(lv => <option key={lv} value={lv}>{t(lv)}</option>)}
                    </select>
                  </div>
                  <div className="col-span-6 sm:col-span-2">
                    <input
                      type="number" inputMode="decimal"
                      disabled={!r.included || !mayEditPrice}
                      readOnly={!mayEditPrice}
                      title={mayEditPrice ? "" : "تعديل سعر الوحدة متاح لمدير المشاريع أو مالك المكتب فقط"}
                      className="w-full rounded-md px-2 py-1 text-xs font-semibold disabled:opacity-40"
                      style={{ border: `1px solid ${r.hasPriceOverride ? "#B08A3E" : BORDER}`, color: r.hasPriceOverride ? "#7A5E22" : TEXT, backgroundColor: mayEditPrice ? "transparent" : "#F4F1EC", cursor: mayEditPrice ? "auto" : "not-allowed" }}
                      value={rec.price !== undefined ? rec.price : Math.round(r.price)}
                      onChange={e => { if (mayEditPrice) setPriceOverride(r.id, e.target.value); }}
                    />
                    {r.overrides.length > 0 && (
                      <span className="text-[9px] font-semibold" style={{ color: "#7A5E22" }}>
                        تجاوز فردي: {r.overrides.join(" · ")} {t("— يتخطى إعداد الفئة (")}{r.scopeLevel})
                      </span>
                    )}
                    {r.hasPriceOverride && (
                      <span className="text-[9px] text-muted">
                        كان {fmt(r.basePrice)} {t("— عُدّل")} {r.priceDate}
                      </span>
                    )}
                  </div>
                  <div className="col-span-6 text-left text-xs font-bold sm:col-span-2 text-navy">
                    {r.included ? fmt(r.total) + " ج.م" : "—"}
                  </div>
                  <div className="col-span-4 text-left sm:col-span-1">
                    {isCustom && (
                      <button onClick={() => resetItem(r.id)} title={t("إعادة الافتراضي")} className="text-xs" style={{ color: "#A8322B" }}>↺</button>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================= دفتر الأسعار =============================
   أثمن ما يملكه المكتب: خلاصة تكاليف كل مشروع نفّذه. كان مدفونًا في الكود
   ولا يُعدَّل إلا بمبرمج — الآن يملكه المكتب ويحدّثه بنفسه. */
function PriceBookPanel({ book, onSave, currentMember, clients }) {
  const [q, setQ] = useState("");
  const mayEdit = can(currentMember, "editUnitPrice");
  const list = useMemo(() => catalogueWithCustom(book), [book]);
  const stale = useMemo(() => new Set(staleItems(book).map(x => x.id)), [book]);
  // ما تتجاوز سعره يدويًا في كل مرة — علامة أن الكتالوج نفسه متأخر عن السوق
  const drift = useMemo(
    () => catalogueDriftReport(clients || [], catalogueWithCustom(book), book, 1),
    [clients, book]
  );

  const visible = list.filter(it =>
    !q.trim() || it[1].includes(q.trim()) || it[5].toLowerCase().includes(q.trim().toLowerCase()));

  const setCost = (id, levelIdx, value) => {
    const entry = (book.items || {})[id] || {};
    const cost = [...(entry.cost || [0, 0, 0, 0])];
    cost[levelIdx] = Number(value) || 0;
    onSave(updateBookItem(book, id, { cost }));
  };

  /* تحليل سعر البند: أي بند مفتوح الآن وعند أي مستوى */
  const [openAnalysis, setOpenAnalysis] = useState(null);   // { id, levelIdx }
  const patchAnalysis = (id, levelIdx, kind, value) =>
    onSave(setItemAnalysis(book, id, levelIdx, { [kind]: Number(value) || 0 }));

  if (!mayEdit) {
    return <div className="sheet p-6 text-center text-sm text-muted">
      {t("دفتر الأسعار متاح لمدير المشاريع أو مالك المكتب فقط.")}
    </div>;
  }

  return (
    <div className="sheet p-4">
      <div className="mb-1 h-section">{t("دفتر أسعار المكتب")}</div>
      <p className="mb-3 text-xs text-muted">
        {t("أدخل تكلفة الوحدة لكل مستوى. بدونها يقدّر النظام التكلفة، ويظل رقم الهامش غير موثوق. البند الذي لم يُحدَّث منذ 6 أشهر معلَّم — أسعار السوق تتحرك بسرعة.")}
      </p>

      <input className="inp mb-3" placeholder={t("بحث بالاسم أو الكود…")} value={q} onChange={e => setQ(e.target.value)} />

      <div className="overflow-x-auto">
      {drift.length > 0 && (
        <div className="sheet mb-3 p-3" style={{ borderColor: "#B08A3E" }}>
          <div className="mb-2 text-xs font-bold" style={{ color: "#7A5E22" }}>
            {t("بنود تسعّرها فعليًا بغير سعر الكتالوج")}
          </div>
          {drift.slice(0, 6).map(d => (
            <div key={d.id} className="flex flex-wrap items-baseline gap-x-2 text-[11px]">
              <span className="code">{d.id}</span>
              <span className="font-semibold text-ink">{d.name}</span>
              <span className="num text-muted">
                الكتالوج <b>{fmt(d.catalogue)}</b> {t("· المعتاد لديك")} <b style={{ color: "#4A6152" }}>{fmt(d.suggested)}</b>
                {" "}({d.drift > 0 ? "+" : ""}{(d.drift * 100).toFixed(0)}{t("% من")} {d.samples} {t("مشاريع)")}
              </span>
            </div>
          ))}
          <div className="mt-1.5 text-[10px] text-muted">
            {t("مستنتَج من مشاريعك أنت — لا من أي مصدر خارجي. حدّث الكتالوج ليوفّر عليك التجاوز اليدوي كل مرة.")}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs">
          <thead>
            <tr className="border-b" style={{ borderColor: "var(--color-line)" }}>
              <th className="p-2 text-right lbl">{t("البند")}</th>
              {LEVELS.map(lv => <th key={lv} className="p-2 text-center lbl">{t(lv)}</th>)}
              <th className="p-2 text-center lbl">{t("الهامش")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.slice(0, 60).map(it => {
              const [, name, unit, , prices, id] = it;
              const entry = (book.items || {})[id] || {};
              const m = itemMargin(book, it, 1, prices[1]);
              return [
                <tr key={id} className="border-b" style={{ borderColor: "var(--color-line)" }}>
                  <td className="p-2">
                    <span className="block font-semibold leading-4">{t(name)}</span>
                    <span className="code mt-0.5 inline-block">{id}</span>
                    {stale.has(id) && <span className="mr-1 text-[9px]" style={{ color: "#8A5A2B" }}>{t("غير محدَّث")}</span>}
                  </td>
                  {LEVELS.map((lv, i) => (
                    <td key={lv} className="p-1 text-center">
                      <div className="num text-[10px] text-muted">{t("بيع")} {prices[i]}</div>
                      <input
                        type="number" inputMode="decimal"
                        className="num w-16 rounded px-1 py-0.5 text-center text-[11px]"
                        style={{ border: "1px solid var(--color-line)" }}
                        placeholder={t("تكلفة")}
                        value={entry.cost?.[i] || ""}
                        onChange={e => setCost(id, i, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="p-2 text-center">
                    {m.known ? (
                      <span
                        className="num font-bold"
                        style={{ color: marginHealth(m.ratio, book.minMargin) === "ok" ? "#4A6152"
                               : marginHealth(m.ratio, book.minMargin) === "thin" ? "#8A5A2B" : "#A8322B" }}
                      >
                        {(m.ratio * 100).toFixed(0)}%
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted">—</span>
                    )}
                  </td>
                </tr>,
                /* ═══ تحليل سعر البند: من أين تتكوّن التكلفة فعلًا ═══ */
                <tr key={id + "-an"} className="border-b" style={{ borderColor: "var(--color-line)" }}>
                  <td colSpan={LEVELS.length + 2} className="px-2 pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setOpenAnalysis(
                          openAnalysis?.id === id ? null : { id, levelIdx: openAnalysis?.levelIdx ?? 1 })}
                        className="rounded px-2 py-0.5 text-[10px] font-bold"
                        style={{ border: `1px solid ${BORDER}`, color: NAVY }}
                      >
                        {openAnalysis?.id === id ? t("إخفاء التحليل") : t("تحليل السعر")}
                      </button>
                      {LEVELS.map((lv, i) => itemAnalysis(book, id, i) && (
                        <span key={lv} className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                              style={{ backgroundColor: "#EDF2EE", color: "#4A6152" }}>
                          {lv} {t("محلَّل")}
                        </span>
                      ))}
                    </div>

                    {openAnalysis?.id === id && (
                      <div className="mt-2 rounded-lg p-2.5" style={{ backgroundColor: LIGHT, border: `1px solid ${BORDER}` }}>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="lbl">{t("تحليل تكلفة")} {unit} {t("واحد عند مستوى:")}</span>
                          {LEVELS.map((lv, i) => (
                            <button key={lv} onClick={() => setOpenAnalysis({ id, levelIdx: i })}
                              className="rounded px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: openAnalysis.levelIdx === i ? LEVEL_COLORS[lv] : "#FFFFFF",
                                color: openAnalysis.levelIdx === i ? "#FFFFFF" : TEXT,
                                border: `1px solid ${openAnalysis.levelIdx === i ? LEVEL_COLORS[lv] : BORDER}`,
                              }}>{lv}</button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {COST_KINDS.map(k => {
                            const cur = itemAnalysis(book, id, openAnalysis.levelIdx) || {};
                            return (
                              <div key={k} style={{ minWidth: 96 }}>
                                <div className="text-[9px] font-bold" style={{ color: KIND_COLOR[k] }}>{KIND_SHORT[k]}</div>
                                <input type="number" inputMode="decimal" placeholder="0"
                                  className="num w-full rounded px-1 py-0.5 text-center text-[11px]"
                                  style={{ border: `1px solid ${BORDER}` }}
                                  value={cur[k] || ""}
                                  onChange={e => patchAnalysis(id, openAnalysis.levelIdx, k, e.target.value)} />
                              </div>
                            );
                          })}
                          <div style={{ minWidth: 110 }}>
                            <div className="text-[9px] font-bold text-muted">{t("إجمالي التكلفة")}</div>
                            <div className="num rounded px-1 py-0.5 text-center text-[11px] font-bold"
                                 style={{ border: `1px solid ${BORDER}`, backgroundColor: "#FFFFFF" }}>
                              {fmt(analysisTotal(itemAnalysis(book, id, openAnalysis.levelIdx) || {}))}
                            </div>
                          </div>
                          <div style={{ minWidth: 90 }}>
                            <div className="text-[9px] font-bold text-muted">{t("سعر البيع")}</div>
                            <div className="num rounded px-1 py-0.5 text-center text-[11px] font-bold"
                                 style={{ border: `1px solid ${BORDER}`, backgroundColor: "#FFFFFF", color: NAVY }}>
                              {fmt(prices[openAnalysis.levelIdx])}
                            </div>
                          </div>
                        </div>
                        {(() => {
                          const an = itemAnalysis(book, id, openAnalysis.levelIdx);
                          if (!an) return (
                            <div className="mt-2 text-[10px] text-muted">
                              أدخل ما تدفعه فعليًا لكل فئة عن {unit} {t("واحد. المجموع يصبح تكلفة البند،")}
                              ويُقارَن لاحقًا بمصروفات الموقع بنفس التصنيف.
                            </div>
                          );
                          const shares = analysisShares(an);
                          const total = analysisTotal(an);
                          const sell = prices[openAnalysis.levelIdx];
                          return (
                            <>
                              <div className="mt-2 flex h-2 w-full overflow-hidden rounded" style={{ backgroundColor: "#E4DFD7" }}>
                                {COST_KINDS.filter(k => (an[k] || 0) > 0).map(k => (
                                  <div key={k} title={KIND_LABEL[k]}
                                       style={{ width: `${shares[k] * 100}%`, backgroundColor: KIND_COLOR[k] }} />
                                ))}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 text-[10px]">
                                {COST_KINDS.filter(k => (an[k] || 0) > 0).map(k => (
                                  <span key={k} style={{ color: KIND_COLOR[k] }}>
                                    {KIND_SHORT[k]} {(shares[k] * 100).toFixed(0)}%
                                  </span>
                                ))}
                                <span className="font-bold" style={{ color: sell > total ? "#4A6152" : "#A8322B" }}>
                                  الهامش {sell > 0 ? (((sell - total) / sell) * 100).toFixed(0) : 0}%
                                  {" "}({fmt(sell - total)} {t("ج.م لكل")} {unit})
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
        </div>
      </div>
      {visible.length > 60 && (
        <div className="mt-2 text-center text-xs text-muted">{t("يُعرض 60 من")} {visible.length} {t("— استخدم البحث")}</div>
      )}
    </div>
  );
}

export { PriceBookPanel, FullItemBOQ, RoomSchedule, FinancePanel };
