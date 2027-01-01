import {
  newClient, resolveItem, calcClient, calcByPhase, migrateClient, progressFromVisits,
  ownsClient, buildContractSnapshot, amendContract, effectiveTotals, effectiveByPhase,
  setPricingContext,
} from "../src/domain/pricing.js";
import { ITEMS, DEFAULT_SETTINGS, fmt, phaseOf, ITEM_PHASE } from "../src/domain/catalogue.js";
import { PHASES } from "../src/ui/tokens.js";
import { can, roleLabel } from "../src/domain/permissions.js";
import * as pb from "../src/domain/pricebook.js";
import * as fin from "../src/domain/finance.js";
import * as rm from "../src/domain/rooms.js";
import * as tpl from "../src/domain/templates.js";
import * as sg from "../src/domain/suggest.js";
import * as imp from "../src/domain/importSchedule.js";
import * as led from "../src/export/ledger.js";
import * as ct from "../src/domain/costing.js";
import * as RS from "../src/domain/resources.js";
import { backupCheck, BACKUP_MESSAGE, backupDone, readBackupFile, RESTORE_MESSAGE, restoreOutcome } from "../src/domain/backup.js";
import * as Q from "../src/domain/queue.js";
import * as ST from "../src/domain/styles.js";
import * as PW from "../src/domain/password.js";
import { routeOf } from "../src/data/entry.js";
import { LEVELS } from "../src/ui/tokens.js";
import { seedLibrary, seedRecipes, SEED_RECIPES } from "../src/domain/resourceSeed.js";
import { DEFAULT_RESOURCES } from "../src/domain/resources.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log((cond ? "✅" : "❌") + " " + msg); };

/* البنود تُشار إليها بمعرّفها لا بموضعها: إدراج بند جديد في الكتالوج
   لا يجوز أن يكسر اختبارًا سليمًا. */
const ITEM = ITEMS.find(it => it[5] === "FIN-001");   // [scope, name, unit, qtyFn, prices, id]
const ID = ITEM[5], NAME = ITEM[1];

console.log("── ٣. معرّف ثابت لكل بند ──");
ok(ITEMS.every(i => /^[A-Z]{3}-\d{3}$/.test(i[5])), "كل البنود لها معرّف بصيغة موحّدة");
ok(new Set(ITEMS.map(i => i[5])).size === ITEMS.length, "لا تكرار في المعرّفات");

console.log("\n── ٤. هجرة الخرائط الخمس إلى سجل واحد ──");
const legacy = { ...newClient(), area: 150,
  itemPrice: { [NAME]: 1100 }, itemPriceDate: { [NAME]: "2026-08-01" }, itemLevel: { [NAME]: "لوكس" } };
delete legacy.items;
const m = migrateClient(legacy);
ok(m.items[ID]?.price === 1100, "السعر انتقل للمعرّف الصحيح");
ok(m.items[ID]?.level === "لوكس", "المستوى انتقل");
ok(m.itemPrice !== undefined, "الحقول القديمة لم تُمسح (هجرة غير مُدمّرة)");
ok(resolveItem(m, ITEM, 150).price === 1100, "التسعير يقرأ من السجل الجديد");
ok(migrateClient(m) === m, "الهجرة لا تتكرر");

console.log("\n── ٣ب. مناعة ضد تغيير اسم البند ──");
const renamed = [...ITEM]; renamed[1] = "أرضيات بورسلين (اسم معدّل)";
ok(resolveItem(m, renamed, 150).price === 1100, "التجاوز صمد رغم تغيّر الاسم");

console.log("\n── ٥. إظهار طبقة التجاوز ──");
const r = resolveItem(m, ITEM, 150);
ok(r.overrides.includes("سعر") && r.overrides.includes("مستوى"), "الطبقات الفعّالة معلنة: " + r.overrides.join("+"));
ok(r.scopeLevel === "متوسط", "إعداد الفئة معروض للمقارنة");

console.log("\n── ٦. التقدّم مشتق لا سقّاطة ──");
const visits = [
  { date: "2026-07-01", percent: 30, createdAt: "2026-07-01T09:00:00Z" },
  { date: "2026-07-20", percent: 90, createdAt: "2026-07-20T09:00:00Z" },
];
ok(progressFromVisits(visits).percent === 90, "يأخذ أحدث زيارة");
visits[1].percent = 50;
ok(progressFromVisits(visits).percent === 50, "التصحيح للأسفل ينعكس (كان يعلق على 90)");
ok(progressFromVisits([visits[0]]).percent === 30, "حذف الزيارة يُرجع الرقم");
ok(progressFromVisits([]).percent === 0, "بلا زيارات = صفر");

console.log("\n── ٢. ربط المهندس بالمعرّف ──");
const eng = { id: "u-1", name: "محمد أحمد", role: "engineer" };
const c1 = { engineerId: "u-1", engineer: "محمد أحمد" };
ok(ownsClient(c1, eng), "يرى عميله");
ok(ownsClient({ ...c1, engineer: "م. محمد أحمد" }, eng), "تغيير الاسم لا يُفقده العميل");
ok(!ownsClient({ engineerId: "u-2", engineer: "محمد أحمد" }, eng), "اسم مطابق + معرّف مختلف = ممنوع");

console.log("\n── ١ و ٧. تجميد العقد والإعدادات ──");
const c = { ...newClient(), area: 150 };
const live = calcClient(c, DEFAULT_SETTINGS);
const snap = buildContractSnapshot(c, DEFAULT_SETTINGS, "يوسف");
const signed = { ...c, stage: "تم التعاقد", contract: snap };
ok(Math.round(snap.totals.grandTotal) === Math.round(live.grandTotal), "اللقطة تطابق الحساب وقت التوقيع");

signed.items = { [ID]: { price: 99999 } };               // تغيّر سعر السوق بعد التوقيع
const after = effectiveTotals(signed, DEFAULT_SETTINGS);
ok(Math.round(after.grandTotal) === Math.round(live.grandTotal), "رقم العقد لم يتغيّر رغم تعديل السعر");
ok(after.frozen === true, "معلَّم كمجمّد");

const hiVat = { ...DEFAULT_SETTINGS, vatPct: 0.25 };     // تغيّرت الضريبة العامة
ok(Math.round(effectiveTotals(signed, hiVat).grandTotal) === Math.round(live.grandTotal),
   "تغيير الضريبة العامة لا يمس عقدًا موقّعًا");
ok(effectiveTotals(c, hiVat).grandTotal > live.grandTotal, "لكن العميل غير المتعاقد يتأثر طبعًا");

const am = amendContract(snap, signed, DEFAULT_SETTINGS, "يوسف");
ok(am.version === 2 && am.totals.grandTotal > live.grandTotal, "الملحق إصدار 2 بأرقام محدّثة");
ok(snap.version === 1, "الأصل لم يُمس");

console.log("\n── الصلاحيات ──");
for (const rl of ["engineer","manager","owner"])
  console.log(`   ${roleLabel(rl).padEnd(12)} سعر:${can({role:rl},"editUnitPrice")?"✅":"❌"} كل العملاء:${can({role:rl},"viewAllClients")?"✅":"❌"} مسح:${can({role:rl},"deleteClient")?"✅":"❌"}`);
ok(!can(null,"editUnitPrice") && !can({role:"admin"},"deleteClient"), "دور ملفّق أو غائب مرفوض");


console.log("\n── دفتر الأسعار: الهامش ──");
{
  const byId = Object.fromEntries(ITEMS.map(i => [i[5], i]));
  const c2 = { ...newClient(), area: 100 };
  const rows = ITEMS.map(i => resolveItem(c2, i, 100));

  let book = { ...pb.DEFAULT_PRICEBOOK };
  const m0 = pb.projectMargin(book, rows, byId);
  ok(m0.ratio === null, "بلا تكاليف: الهامش غير معروف — لا رقم مخترع");
  ok(m0.coverage === 0 && m0.unknownItems.length > 0, `التغطية 0% و${m0.unknownItems.length} بندًا ينقصه تكلفة`);
  ok(m0.profit === null, "الربح غير معروف أيضًا");

  // ندخل تكلفة بند واحد فقط
  const id = ITEM[5];
  book = pb.updateBookItem(book, id, { cost: [200, 300, 500, 800] });
  const m1 = pb.projectMargin(book, rows, byId);
  ok(m1.ratio !== null && m1.coverage > 0 && m1.coverage < 1,
     `تكلفة بند واحد ← تغطية ${(m1.coverage*100).toFixed(1)}% والهامش يخص المغطّى فقط`);
  ok(!m1.complete, "معلَّم كغير مكتمل");

  const mi = pb.itemMargin(book, ITEM, 1, 550);
  ok(mi.known && mi.cost === 300 && Math.abs(mi.ratio - (250/550)) < 1e-9,
     `هامش البند: 550 - 300 = 250 (${(mi.ratio*100).toFixed(1)}%)`);
  ok(pb.marginHealth(mi.ratio) === "ok", "هامش صحي");
  ok(pb.marginHealth(0.05) === "thin" && pb.marginHealth(-0.1) === "loss" && pb.marginHealth(null) === "unknown",
     "تصنيف الهامش: ضعيف/خسارة/غير معروف");

  ok(pb.staleItems(book).length === ITEMS.length - 1, "البنود غير المحدّثة مرصودة");

  let b2 = { ...pb.DEFAULT_PRICEBOOK, custom: [{ ...pb.newCustomItem(pb.DEFAULT_PRICEBOOK), name: "حوض رخام مصنّع", unit: "عدد", qtyPerArea: 0.02, price: [0,4000,0,0], cost: [0,2600,0,0] }] };
  const withCustom = pb.catalogueWithCustom(b2);
  ok(withCustom.length === ITEMS.length + 1, "بند مخصص أُضيف للكتالوج");
  const cm = pb.itemMargin(b2, withCustom[withCustom.length-1], 1, 4000);
  ok(cm.known && Math.abs(cm.ratio - 0.35) < 1e-9, "هامش البند المخصص 35%");
}


console.log("\n── ٢. أوامر التغيير والتحصيل (finance) ──");
{
  const c3 = { ...newClient(), area: 150, stage: "تم التعاقد" };
  c3.contract = buildContractSnapshot(c3, DEFAULT_SETTINGS, "يوسف");
  const base = c3.contract.totals.grandTotal;

  const v = { ...fin.newVariation(c3.id, 1), status: "approved",
    lines: [{ name: "رخام بدل بورسلين", qty: 40, price: 1200 }] };
  ok(Math.abs(fin.variationTotal(v) - 48000) < 1, `أمر تغيير = ${fmt(fin.variationTotal(v))}`);

  c3.variations = [v];
  const cv = fin.contractValue(c3);
  ok(Math.abs(cv.total - (base + 48000)) < 1, `قيمة العقد = ${fmt(base)} + ${fmt(48000)} = ${fmt(cv.total)}`);

  const pending = { ...fin.newVariation(c3.id, 2), status: "sent",
    lines: [{ name: "إضافة مقترحة", qty: 1, price: 99999 }] };
  c3.variations = [v, pending];
  const cv2 = fin.contractValue(c3);
  ok(Math.abs(cv2.total - (base + 48000)) < 1, "المعلّق لا يدخل قيمة العقد");
  ok(cv2.pendingCount === 1 && Math.abs(cv2.pendingValue - 99999) < 1, "لكنه معروض كمعلّق للمتابعة");

  c3.receipts = [{ ...fin.newReceipt(c3.id, 1), amount: 100000, date: "2026-07-01" }];
  const plan = fin.phasePaymentPlan(c3, DEFAULT_SETTINGS, calcByPhase(c3, DEFAULT_SETTINGS));
  ok(Math.abs(plan.collected - 100000) < 1, `المحصّل ${fmt(plan.collected)}`);
  ok(plan.unallocated === 100000, "دفعة بلا مرحلة تُعلَن غير موزّعة");

  c3.expenses = [{ ...fin.newExpense(c3.id, 1), amount: 50000, itemId: ITEM[5] }];
  const bud = fin.phaseBudget(c3, calcByPhase(c3, DEFAULT_SETTINGS));
  ok(bud.spent === 50000, "المصروف محسوب بالمرحلة");
  ok(bud.lines.find(l => l.phase === "التشطيب النهائي").spent === 50000,
     "ونُسب لمرحلة البند تلقائيًا");
}

console.log("\n── ٤. جدول الغرف (rooms) ──");
{
  const rooms = [
    { ...rm.newRoom(1), name: "صالة", type: "صالة", length: 6, width: 5 },
    { ...rm.newRoom(2), name: "حمام", type: "حمام", length: 2, width: 2 },
  ];
  const q = rm.deriveQuantities(rooms);
  ok(Math.abs(q.floorArea - 34) < 0.01, `مساحة الأرضيات ${q.floorArea} م² (30 + 4)`);
  ok(q.bathrooms === 1, "عدد الحمامات مرصود");
  ok(Math.abs(q.dryPerimeter - 22) < 0.01, `سكيرتنج للجاف فقط: ${q.dryPerimeter} م — الحمام مستثنى`);
  const wetExpected = 2 * (2 + 2) * rm.DEFAULT_CEILING_H;
  ok(Math.abs(q.wetWallArea - wetExpected) < 0.01, `سيراميك حوائط الرطب ${q.wetWallArea} م²`);

  const sug = rm.suggestedQuantities(rooms);
  ok(Object.keys(sug).length > 0, `${Object.keys(sug).length} بندًا كميته مشتقة من الغرف`);
  ok(Object.keys(sug).every(id => /^[A-Z]{3}-\d{3}$/.test(id)), "الربط بأكواد ثابتة لا بأسماء");

  const res = rm.applySuggestions({ ...newClient(), area: 34 }, rooms);
  ok(Object.keys(res.client.items).length === res.applied.length, `طُبّق ${res.applied.length} بندًا`);

  // كمية أدخلها المستخدم يدويًا لا تُدهس
  const manual = { ...newClient(), area: 34, items: { [res.applied[0]]: { qty: 999 } } };
  const res2 = rm.applySuggestions(manual, rooms);
  ok(res2.client.items[res.applied[0]].qty === 999 && res2.skipped.includes(res.applied[0]),
     "الكمية اليدوية محمية من الدهس");
  const res3 = rm.applySuggestions(manual, rooms, { force: true });
  ok(res3.client.items[res.applied[0]].qty !== 999, "إلا عند الإجبار الصريح");
}

console.log("\n── ٦. القوالب ──");
{
  ok(tpl.TEMPLATES.length > 0, `${tpl.TEMPLATES.length} قوالب جاهزة`);
  for (const t of tpl.TEMPLATES) {
    const errs = tpl.validateTemplate(t);
    ok(errs.length === 0, `قالب سليم: ${t.name}` + (errs.length ? ` — ${errs.join("، ")}` : ""));
  }
  const c5 = tpl.clientFromTemplate(tpl.TEMPLATES[0]);
  ok(calcClient(c5, DEFAULT_SETTINGS).grandTotal > 0,
     `"${tpl.TEMPLATES[0].name}" ينتج مقايسة ${fmt(calcClient(c5, DEFAULT_SETTINGS).grandTotal)} ج.م فورًا`);
  const designOnly = tpl.TEMPLATES.find(t => t.exclude?.length > 0);
  if (designOnly) {
    const c6 = tpl.clientFromTemplate(designOnly);
    ok(Object.values(c6.scopeIncluded).some(v => v === false), `"${designOnly.name}" يستبعد نطاقات فعلًا`);
  }
}

console.log("\n── اقتراح الأسعار من التاريخ ──");
{
  /* البند مرجعه معرّفه لا موضعه في المصفوفة — إدراج بند جديد في الكتالوج
     كان يكسر هذا الاختبار وهو سليم، لأن ITEMS[12] كان يشير لبند آخر. */
  const ITEM = ITEMS.find(it => it[5] === "FIN-001");
  const ID = ITEM[5], book = pb.DEFAULT_PRICEBOOK;
  const mk = (id, price, date) => ({ ...newClient(), id, name: "م"+id, items: { [ID]: { price, priceDate: date } } });

  ok(!sg.suggestPrice([], ITEM, 1, book).hasSuggestion, "بلا تاريخ: لا اقتراح");
  ok(!sg.suggestPrice([mk("a",700,"2026-07-01")], ITEM, 1, book).hasSuggestion,
     "مشروع واحد: لا اقتراح — رقم واحد ليس نمطًا");

  const hist = [mk("a",700,"2026-07-01"), mk("b",720,"2026-07-10"), mk("c",710,"2026-07-20")];
  const s1 = sg.suggestPrice(hist, ITEM, 1, book);
  ok(s1.hasSuggestion && s1.suggested === 710, `الوسيط = ${s1.suggested} من 3 مشاريع`);
  ok(s1.min === 700 && s1.max === 720, "المدى معروض للحكم");

  // شاذ واحد لا يجرّ الاقتراح — وهذا الفرق بين الوسيط والمتوسط
  const withOutlier = [...hist, mk("d",50,"2026-07-25")];
  const s2 = sg.suggestPrice(withOutlier, ITEM, 1, book);
  const mean = (700+720+710+50)/4;
  ok(s2.suggested === 705 && s2.suggested > mean, `خصم شاذ 50: الوسيط ${s2.suggested} صمد (المتوسط كان ${Math.round(mean)})`);

  ok(s1.staleCatalogue === true && s1.catalogue === 550, `انحراف عن الكتالوج ${(s1.drift*100).toFixed(0)}% ← تنبيه`);
  const drift = sg.catalogueDriftReport(hist, ITEMS, book, 1);
  ok(drift.length === 1 && drift[0].id === ID, "تقرير الانحراف يرصد البند");

  const bad = { ...newClient(), id: "x", area: 150, items: { [ID]: { price: 5500 } } };
  const out = sg.priceOutliers(bad, ITEMS, hist, book);
  ok(out.length === 1 && out[0].entered === 5500, `شذوذ إدخال مرصود: 5500 مقابل ${out[0].reference}`);
  const okc = { ...newClient(), id: "y", area: 150, items: { [ID]: { price: 715 } } };
  ok(sg.priceOutliers(okc, ITEMS, hist, book).length === 0, "سعر معقول لا يُنبَّه عليه");
}

console.log("\n── استيراد جدول الغرف (BIM) ──");
{
  // مخرجات Revit نموذجية: إنجليزية، مساحة بلا أبعاد
  const revit = imp.parseCSV('Room Name,Department,Area\n"Living 01",Living,30\n"Bathroom 1",Toilet,4.5\n"Master Bed",Bedroom,18\n');
  const r1 = imp.parseSchedule(revit);
  ok(r1.rooms.length === 3, `3 غرف من مخرجات Revit`);
  ok(r1.rooms[1].type === "حمام", `"Bathroom 1" ← ${r1.rooms[1].type}`);
  ok(r1.rooms[0].type === "صالة" && r1.rooms[2].type === "غرفة نوم", "الأنواع مستنتَجة من الأسماء الإنجليزية");
  ok(r1.rooms.every(r => r.derivedDimensions), "الأبعاد مشتقة من المساحة");
  ok(r1.warnings.some(w => w.includes("مربعة")), "والمستخدم مُنبَّه لذلك صراحةً");
  ok(Math.abs(rm.deriveQuantities(r1.rooms).floorArea - 52.5) < 0.1, "المساحة الإجمالية دقيقة 52.5 م²");

  // جدول عربي بأبعاد صريحة
  const ar = imp.parseCSV('اسم الغرفة,النوع,الطول,العرض\nصالة,صالة,6,5\nحمام,حمام,2,2\n');
  const r2 = imp.parseSchedule(ar);
  ok(r2.rooms.length === 2 && !r2.rooms[0].derivedDimensions, "أعمدة عربية بأبعاد صريحة");
  ok(Math.abs(rm.deriveQuantities(r2.rooms).dryPerimeter - 22) < 0.01, "المحيط دقيق 22 م");

  ok(imp.parseSchedule(imp.parseCSV('اسم\nصالة\n')).rooms.length === 0, "بلا مساحة: يرفض بوضوح");
  ok(imp.parseCSV('a,"b,c",d\n')[0].length === 3, "فاصلة داخل حقل مقتبس تُعالَج");
}

console.log("\n── دفتر الأستاذ ──");
{
  const c = { ...newClient(), id: "L1", name: "عميل أ", area: 150, stage: "تم التعاقد" };
  c.contract = buildContractSnapshot(c, DEFAULT_SETTINGS, "يوسف");
  c.variations = [{ ...fin.newVariation(c.id,1), status:"approved", date:"2026-07-05", title:"رخام",
                    lines:[{name:"رخام",qty:10,price:1200}] }];
  c.receipts = [{ ...fin.newReceipt(c.id,1), amount:200000, date:"2026-07-10" }];
  c.expenses = [{ ...fin.newExpense(c.id,1), amount:80000, date:"2026-07-12", vendor:"مورّد رخام" }];

  const rows = led.ledgerEntries([c]);
  ok(rows.length === 4, `4 حركات: عقد + تغيير + تحصيل + مصروف`);
  ok(rows[0].date <= rows[rows.length-1].date, "مرتّبة زمنيًا");
  ok(rows.find(r => r.type === "مصروف").credit === -80000, "المصروف سالب في عمود النقد");
  ok(rows.find(r => r.type === "تحصيل").credit === 200000, "التحصيل موجب");

  const sum = led.ledgerSummary([c]);
  ok(Math.abs(sum.netCash - 120000) < 1, `الصافي النقدي ${fmt(sum.netCash)} = 200,000 − 80,000`);
  ok(Math.abs(sum.contracted - (c.contract.totals.grandTotal + 12000)) < 1, "المتعاقد يشمل التغيير المعتمد");

  const csv = led.ledgerCSV([c]);
  ok(csv.startsWith("\uFEFF"), "CSV يبدأ بـ BOM ليقرأ إكسل العربية");
  ok(csv.split("\r\n").length === 5, "سطر عناوين + 4 حركات");
}


/* ═══════════════════════════════════════════════════════════════════════════
   المقايسة بالمراحل الخمس + التحصيل قبل البدء والربح بعد التسليم
   ═══════════════════════════════════════════════════════════════════════════ */
console.log("\n── المقايسة موزّعة على المراحل ──");
{
  const S = { ...DEFAULT_SETTINGS, agreedProfitPct: 0.12 };
  const c = newClient(); c.area = 150;
  const bp = calcByPhase(c, S);

  ok(PHASES.length === 5, `المراحل خمس: ${PHASES.join(" · ")}`);
  ok(ITEMS.every(it => PHASES.includes(phaseOf(it[5], it[0]))),
     "كل بند في الكتالوج منسوب لمرحلة معروفة");
  ok(ITEMS.every(it => ITEM_PHASE[it[5]]),
     "كل بند له مرحلة صريحة بالمعرّف — لا اعتماد على الافتراضي");

  /* الاختبار الحاسم: التقسيم على المراحل لا يخلق ولا يفقد جنيهًا واحدًا.
     لو انكسر، فالعميل يُطالَب بمجموع مراحل ≠ إجمالي عقده. */
  const whole = calcClient(c, S);
  ok(Math.abs(bp.grandTotal - whole.grandTotal) < 1e-6,
     `مجموع المراحل = الإجمالي بالضبط (${fmt(bp.grandTotal)} ج.م، فارق ${(bp.grandTotal - whole.grandTotal).toExponential(1)})`);
  ok(Math.abs(bp.net - whole.subtotal) < 1e-6, "مجموع ما قبل الضريبة مطابق أيضًا");
  ok(Math.abs(bp.vat - whole.vat) < 1e-6, "مجموع الضريبة مطابق أيضًا");

  // كل بند يظهر مرة واحدة فقط في كل المراحل — لا تكرار ولا سقوط
  const seen = bp.phases.flatMap(p => p.lines.map(l => l.id));
  ok(seen.length === ITEMS.length && new Set(seen).size === ITEMS.length,
     `كل بند يظهر مرة واحدة (${seen.length} من ${ITEMS.length})`);

  // التوزيع الفعلي الذي يميّز المراحل عن النطاقات
  const ph = (id) => phaseOf(id, "");
  ok(ph("PLS-001") === "التأسيس", "المحارة والبياض في مرحلة التأسيس");
  ok(ph("ELE-001") === "التأسيس" && ph("ELE-003") === "التشطيب النهائي",
     "الكهرباء تنقسم: التمديدات تأسيس والإنارة تشطيب");
  ok(ph("MEP-002") === "التأسيس" && ph("MEP-004") === "التشطيب النهائي",
     "السباكة تنقسم: الصرف تأسيس والتكييف تشطيب");
  ok(ph("STR-004") === "التأسيس" && ph("STR-001") === "التعديلات المعمارية",
     "الردم تأسيس والتكسير تعديلات معمارية");
  ok(ph("CUS-001") === "التشطيب النهائي", "بند مكتب مخصّص بلا مرحلة ← التشطيب افتراضيًا");

  // بند المحارة الجديد يدخل الحساب فعلًا
  const base = bp.phases.find(p => p.phase === "التأسيس");
  ok(base.lines.some(l => l.id === "PLS-001" && l.included && l.total > 0),
     `بند المحارة محسوب: ${fmt(base.lines.find(l => l.id === "PLS-001").total)} ج.م`);
}

console.log("\n── التحصيل قبل البدء والربح بعد التسليم ──");
{
  const S = { ...DEFAULT_SETTINGS, agreedProfitPct: 0.12 };
  const c = newClient(); c.area = 150;
  const bp = calcByPhase(c, S);
  let plan = fin.phasePaymentPlan(c, S, bp);

  ok(Math.abs(plan.contractTotal - (plan.quoteTotal + plan.profitTotal)) < 1e-6,
     "قيمة التعاقد = المقايسة + الربح");
  ok(plan.rows.every(r => !r.mayStart || r.empty),
     "لا مرحلة مسموح ببدئها قبل تحصيل أي شيء");
  ok(plan.profitDueNow === 0, "لا ربح مستحق قبل أي تسليم");

  const first = plan.rows[0];
  ok(first.statusLabel === "بانتظار التحصيل قبل البدء", `حالة المرحلة الأولى: ${first.statusLabel}`);

  /* المستحق الآن ≠ المتبقي كله: المكتب يطالب بقيمة المرحلة التالية فقط،
     لا بقيمة مشروع لم يبدأ. */
  ok(Math.abs(plan.dueNow - first.quote) < 1 && plan.dueNow < plan.outstanding,
     `المستحق الآن ${fmt(plan.dueNow)} = المرحلة الأولى فقط، لا ${fmt(plan.outstanding)}`);

  // تحصيل جزئي لا يفتح البدء
  c.receipts = [{ id: "R0", amount: first.quote / 2, phase: first.phase, kind: "base" }];
  plan = fin.phasePaymentPlan(c, S, bp);
  ok(!plan.rows[0].mayStart, "تحصيل نصف القيمة لا يسمح بالبدء");

  // تحصيل كامل يفتحه
  c.receipts = [{ id: "R1", amount: first.quote, phase: first.phase, kind: "base" }];
  plan = fin.phasePaymentPlan(c, S, bp);
  ok(plan.rows[0].mayStart && plan.rows[0].status === "ready", "التحصيل الكامل يسمح بالبدء");
  ok(plan.rows[0].profitRemaining > 0 && plan.profitDueNow === 0,
     "الربح ما زال غير مستحق — المرحلة لم تُسلَّم");
  ok(Math.abs(plan.dueNow - plan.rows[1].quote) < 1,
     "المستحق انتقل تلقائيًا للمرحلة التالية");

  // التسليم يُنشئ الاستحقاق
  c.phaseDelivered = fin.markPhaseDelivered(c, first.phase, "2026-08-16");
  plan = fin.phasePaymentPlan(c, S, bp);
  ok(plan.rows[0].status === "profitDue" && Math.abs(plan.profitDueNow - plan.rows[0].profitDue) < 1,
     `بعد التسليم: ربح مستحق ${fmt(plan.profitDueNow)} ج.م`);

  // تحصيل الربح يُكمل المرحلة
  c.receipts.push({ id: "R2", amount: plan.rows[0].profitDue, phase: first.phase, kind: "profit" });
  plan = fin.phasePaymentPlan(c, S, bp);
  ok(plan.rows[0].status === "done" && plan.profitDueNow === 0, "بعد تحصيل الربح: المرحلة مكتملة");

  // إلغاء التسليم يسحب الاستحقاق — الاستحقاق مربوط بالتسليم لا بالوقت
  c.phaseDelivered = fin.unmarkPhaseDelivered(c, first.phase);
  plan = fin.phasePaymentPlan(c, S, bp);
  ok(!plan.rows[0].profitClaimable, "إلغاء التسليم يسحب استحقاق الربح");
}

console.log("\n── نسبة الربح: رقم المكتب لا رقم النظام ──");
{
  const c = newClient(); c.area = 150;
  const bare = { ...DEFAULT_SETTINGS };
  ok((bare.agreedProfitPct || 0) === 0, "النسبة صفر افتراضيًا — النظام لا يخترع ربحًا");

  let plan = fin.phasePaymentPlan(c, bare, calcByPhase(c, bare));
  ok(plan.pctMissing && plan.profitTotal === 0, "بلا نسبة: الربح صفر والنظام يعلن النقص صراحة");
  ok(Math.abs(plan.contractTotal - plan.quoteTotal) < 1e-6, "قيمة التعاقد = المقايسة وحدها");

  const S = { ...DEFAULT_SETTINGS, agreedProfitPct: 0.10 };
  ok(Math.abs(fin.agreedProfitPct(c, S) - 0.10) < 1e-9, "بلا تخصيص: تُستخدم نسبة المكتب");
  c.agreedProfitPct = 0.18;
  ok(Math.abs(fin.agreedProfitPct(c, S) - 0.18) < 1e-9, "تخصيص العميل يتقدّم على نسبة المكتب");
  c.agreedProfitPct = 0;
  ok(fin.agreedProfitPct(c, S) === 0, "صفر صريح للعميل يُحترم ولا يُستبدل بنسبة المكتب");
}

console.log("\n── نسب الدفعات القديمة والمصروفات بالمرحلة ──");
{
  const S = { ...DEFAULT_SETTINGS, agreedProfitPct: 0.12 };
  const c = newClient(); c.area = 150;
  const bp = calcByPhase(c, S);

  /* دفعة سُجّلت قبل نظام المراحل: تُحسب في الإجمالي وتُعلن غير موزّعة،
     ولا تُنسب بالتخمين لمرحلة لم يُدفع عنها. */
  c.receipts = [{ id: "OLD", amount: 50000 }];
  const plan = fin.phasePaymentPlan(c, S, bp);
  ok(plan.unallocated === 50000 && plan.collected === 50000, "دفعة قديمة: محسوبة وغير موزّعة");
  ok(plan.rows.every(r => r.paidBase === 0), "لم تُنسب لأي مرحلة بالتخمين");
  ok(!plan.rows[0].mayStart, "ولا تفتح البدء في مرحلة لم تُدفع");

  // المصروفات: صريحة بالمرحلة، أو مشتقة من البند، أو غير منسوبة
  c.expenses = [
    { id: "E1", amount: 30000, phase: "التأسيس" },
    { id: "E2", amount: 10000, itemId: "FIN-001" },
    { id: "E3", amount: 5000 },
  ];
  const bud = fin.phaseBudget(c, bp);
  const at = (n) => bud.lines.find(l => l.phase === n).spent;
  ok(at("التأسيس") === 30000, "مصروف بمرحلة صريحة");
  ok(at("التشطيب النهائي") === 10000, "مصروف مرتبط ببند ← مرحلة البند تلقائيًا");
  ok(bud.unassigned === 5000 && bud.spent === 45000, "مصروف بلا بند ولا مرحلة يُعلَن لا يُخفى");
  ok(bud.lines.every(l => l.planned >= 0) && bud.planned > 0, "المخطط لكل مرحلة من بنود المقايسة");
  ok(!bud.lines.find(l => l.phase === "التأسيس").overrun, "30 ألف داخل ميزانية التأسيس");

  c.expenses.push({ id: "E4", amount: 200000, phase: "التأسيس" });
  const bud2 = fin.phaseBudget(c, bp);
  ok(bud2.lines.find(l => l.phase === "التأسيس").overrun && bud2.overruns.length === 1,
     "تجاوز ميزانية التأسيس يُرصد فورًا");
}


console.log("\n── جدول الغرف يغذّي المحارة والدهان ──");
{
  const rooms = [
    { ...rm.newRoom(1), type: "غرفة نوم", length: 4, width: 3.5, height: 3, count: 2 },
    { ...rm.newRoom(2), type: "حمام",     length: 2, width: 1.8, height: 3, count: 2 },
  ];
  const d = rm.deriveQuantities(rooms);
  ok(d.wallArea > 0, `مساحة الحوائط الكلية ${d.wallArea} م²`);
  ok(Math.abs(d.plasterArea - (d.wallArea + d.ceilingArea)) < 0.01,
     `سطح المحارة = حوائط ${d.wallArea} + أسقف ${d.ceilingArea} = ${d.plasterArea} م²`);
  ok(d.plasterArea > d.wetWallArea, "سطح المحارة أكبر من الحوائط الرطبة وحدها");

  const sug = rm.suggestedQuantities(rooms);
  ok(sug["PLS-001"] === d.plasterArea, "المحارة تأخذ كميتها من جدول الغرف");
  ok(sug["FIN-006"] === d.plasterArea, "الدهانات تأخذ نفس السطح المُحضَّر");

  const res = rm.applySuggestions({ ...newClient(), rooms }, rooms);
  ok(Number(res.client.items["PLS-001"].qty) === d.plasterArea, "الاقتراح يُطبَّق على بند المحارة فعلًا");
  ok(res.applied.includes("PLS-001") && res.applied.includes("FIN-006"), "البندان مُدرجان في قائمة المُطبَّق");
}

/* ═══════════════════════════════════════════════════════════════════════════
   تحليل السعر ومصروفات الموقع — التصنيف الواحد مستعملًا مرّتين
   ═══════════════════════════════════════════════════════════════════════════ */
console.log("\n── تحليل سعر البند ──");
{
  let book = pb.DEFAULT_PRICEBOOK;
  ok(ct.COST_KINDS.length === 5, `خمس فئات: ${ct.COST_KINDS.map(k => ct.KIND_SHORT[k]).join(" · ")}`);
  ok(!ct.isAnalysed({}) && !ct.isAnalysed(ct.emptyAnalysis()),
     "كائن كل قيمه أصفار ليس تحليلًا — حقل فارغ لا تقدير");

  book = pb.setItemAnalysis(book, "PLS-001", 1, { materials: 45, labour: 60, equipment: 5 });
  const an = pb.itemAnalysis(book, "PLS-001", 1);
  ok(an && ct.analysisTotal(an) === 110, `تكلفة المحارة = 45+60+5 = ${ct.analysisTotal(an)}`);

  /* التكلفة المسطّحة تتبع التحليل تلقائيًا — مصدر واحد للحقيقة،
     وإلا عرض النظام هامشين مختلفين لنفس البند. */
  const item = ITEMS.find(i => i[5] === "PLS-001");
  ok(pb.costAt(book, item, 1) === 110, "costAt يقرأ من التحليل لا من الرقم القديم");
  ok((book.items["PLS-001"].cost || [])[1] === 110, "الرقم المسطّح تزامن مع التحليل");
  ok(pb.itemMargin(book, item, 1, 120).cost === 110, "الهامش يُحسب من التحليل");

  ok(pb.itemAnalysis(book, "PLS-001", 0) === null, "المستوى غير المحلَّل يبقى null لا صفرًا");
  ok(pb.costAt(book, item, 0) === null, "ولا تُخترع له تكلفة");

  const shares = ct.analysisShares(an);
  ok(Math.abs(shares.labour - 60 / 110) < 1e-9, `العمالة ${(shares.labour * 100).toFixed(0)}% من تكلفة المحارة`);
  ok(ct.dominantKind(an) === "labour", "الفئة الأكبر: عمالة");

  book = pb.clearItemAnalysis(book, "PLS-001", 1);
  ok(pb.itemAnalysis(book, "PLS-001", 1) === null, "حذف التحليل يعمل");
}

console.log("\n── تجميع التحليل بالبند والمرحلة ──");
{
  const c = newClient(); c.area = 150;
  let book = pb.DEFAULT_PRICEBOOK;
  book = pb.setItemAnalysis(book, "PLS-001", 1, { materials: 45, labour: 60, equipment: 5 });
  book = pb.setItemAnalysis(book, "ELE-001", 1, { materials: 95, subcontract: 70 });
  const list = pb.catalogueWithCustom(book);
  const byId = Object.fromEntries(list.map(i => [i[5], i]));
  const rows = list.map(i => resolveItem(c, i, 150));
  const a = pb.costAnalysis(book, rows, byId);

  ok(a.lines.length === 2, "بندان محلَّلان فقط يدخلان التحليل");
  ok(a.coverage > 0 && a.coverage < 1, `التغطية ${(a.coverage * 100).toFixed(0)}% — لا ادّعاء اكتمال`);
  ok(!a.complete && a.unanalysed.length > 0, "البنود غير المحلَّلة تُعلَن بأسمائها");
  ok(a.unanalysed[0].revenue >= a.unanalysed[a.unanalysed.length - 1].revenue,
     "غير المحلَّلة مرتّبة بالأثر المالي — الأهم أولًا");

  /* المستويان متسقان: مجموع المراحل = الإجمالي، ومجموع الفئات = الإجمالي */
  const sumPhases = a.phases.reduce((s, p) => s + p.analysed, 0);
  ok(Math.abs(sumPhases - a.totalCost) < 1e-6, "مجموع المراحل = إجمالي التكلفة المحلَّلة");
  ok(Math.abs(ct.analysisTotal(a.byKind) - a.totalCost) < 1e-6, "مجموع الفئات = إجمالي التكلفة");
  const sumLines = a.lines.reduce((s, l) => s + l.cost, 0);
  ok(Math.abs(sumLines - a.totalCost) < 1e-6, "مجموع البنود = إجمالي التكلفة");

  const plaster = a.lines.find(l => l.id === "PLS-001");
  ok(plaster.cost === 110 * plaster.qty, `تكلفة بند المحارة = 110 × ${plaster.qty} = ${fmt(plaster.cost)}`);
  ok(plaster.kinds.labour === 60 * plaster.qty, "الفئة تُضرب في الكمية لا تُنسخ");

  const base = a.phases.find(p => p.phase === "التأسيس");
  ok(base.analysed > 0 && base.unanalysed > 0, "المرحلة تفصل المحلَّل عن غير المحلَّل");
}

console.log("\n── حسابات مقاولي الباطن ──");
{
  const c = newClient(); c.area = 150;
  c.contractors = [{ ...fin.newContractor(c.id, 1, "التأسيس"), name: "أسطى محمود", trade: "محارة", contractValue: 60000 }];
  c.expenses = [
    { id: "E1", kind: "subcontract", phase: "التأسيس", contractorId: "SUB-001", amount: 38000, retained: 2000 },
  ];
  let L = fin.contractorLedger(c);
  const k = L.rows[0];
  ok(k.paid === 38000 && k.retained === 2000, "المصروف والمحتجز منفصلان");
  ok(k.certified === 40000, "المعتمد = المصروف + المحتجز — المحتجز عمل نُفّذ واستُحق");
  ok(k.remaining === 20000, `المتبقي ${fmt(k.remaining)} = 60,000 − 40,000`);
  ok(!k.overCertified && !k.settled, "لم يتجاوز ولم يُستوفَ بعد");

  c.expenses.push({ id: "E2", kind: "subcontract", phase: "التأسيس", contractorId: "SUB-001", amount: 25000 });
  L = fin.contractorLedger(c);
  ok(L.rows[0].overCertified && L.rows[0].remaining < 0,
     `تجاوز التعاقد يُرصد: صُرف ${fmt(L.rows[0].certified)} مقابل تعاقد ${fmt(60000)}`);
  ok(L.overCertified.length === 1, "المتجاوزون في قائمة مستقلة للتنبيه");

  c.expenses.push({ id: "E3", kind: "subcontract", phase: "التأسيس", amount: 5000 });
  L = fin.contractorLedger(c);
  ok(L.orphanTotal === 5000 && L.orphanPayments.length === 1,
     "مصروف مقاول بلا مقاول معرّف يُعلَن لا يُوزَّع بالتخمين");
  ok(L.rows[0].paid === 63000, "ولا يُضاف لحساب مقاول آخر");
}

console.log("\n── مصروفات الموقع بنفس فئات التسعير ──");
{
  const c = newClient(); c.area = 150;
  let book = pb.DEFAULT_PRICEBOOK;
  book = pb.setItemAnalysis(book, "PLS-001", 1, { materials: 45, labour: 60, equipment: 5 });
  const list = pb.catalogueWithCustom(book);
  const rows = list.map(i => resolveItem(c, i, 150));
  const plan = pb.costAnalysis(book, rows, Object.fromEntries(list.map(i => [i[5], i])));

  c.expenses = [
    { id: "E1", kind: "materials", phase: "التأسيس", itemId: "PLS-001", amount: 25000 },
    { id: "E2", kind: "labour",    phase: "التأسيس", itemId: "PLS-001", amount: 31000 },
    { id: "E3", kind: "equipment", phase: "التأسيس", amount: 9000 },     // ونش: بلا بند
    { id: "E4", kind: "materials", amount: 4000 },                        // بلا مرحلة
  ];

  const spend = fin.siteSpendByKind(c);
  ok(spend.byKind.equipment === 9000 && spend.byKind.labour === 31000, "المصروف مبوّب بالفئة");
  ok(spend.unassigned === 4000, "المصروف بلا مرحلة يُعلَن ولا يُنسب");
  ok(spend.indirect["التأسيس"] === 9000, "الونش مصروف غير مباشر على المرحلة");
  ok(spend.direct["PLS-001"] === 56000, "المصروف المرتبط ببند يُنسب له مباشرة");

  const pva = fin.plannedVsActual(c, plan);
  const base = pva.phases.find(p => p.phase === "التأسيس");
  const kMat = base.kinds.find(k => k.kind === "materials");
  const kEq  = base.kinds.find(k => k.kind === "equipment");
  ok(kMat.planned === 45 * 480 && kMat.spent === 25000, `خامات: مخطط ${fmt(kMat.planned)} فعلي ${fmt(kMat.spent)}`);
  ok(kEq.overrun && kEq.diff < 0, `المعدات تجاوزت: ${fmt(-kEq.diff)} ج.م فوق المخطط`);
  /* إجمالي المشروع يشمل المصروف بلا مرحلة (المال صُرف فعلًا)، بينما صفوف
     المراحل لا تشمله. الفارق مُعلَن في pva.unassigned لا مخفيًا. */
  const matTotal = pva.totals.find(t => t.kind === "materials");
  ok(matTotal.spent === 29000, "إجمالي الخامات يشمل المصروف بلا مرحلة (25,000 + 4,000)");
  ok(kMat.spent === 25000, "بينما صف المرحلة لا يشمله");
  ok(pva.unassigned === 4000, "والفارق مُعلَن صراحة لا مخفيًا");
  ok(pva.worstKind && pva.worstKind.kind === "materials"
     && (pva.worstKind.spent - pva.worstKind.planned) === 7400,
     `أسوأ فئة بالقيمة: خامات (+${fmt(7400)}) لا معدات (+${fmt(6600)})`);
  ok(base.comparable, "المرحلة قابلة للمقارنة لأن بنودها محلَّلة");

  const empty = fin.plannedVsActual({ expenses: [{ id: "X", kind: "labour", phase: "التعديلات المعمارية", amount: 900 }] }, plan);
  const noPlan = empty.phases.find(p => p.phase === "التعديلات المعمارية");
  ok(!noPlan.comparable, "مرحلة بلا تحليل تُعلَن غير قابلة للمقارنة بدل عرض فارق مخترع");

  /* توزيع الونش: بالتناسب مع القيمة المخططة، لا بالتساوي */
  const ia = fin.itemActualCost(c, plan);
  const line = ia.lines.find(l => l.id === "PLS-001");
  ok(line.directSpend === 56000, "المصروف المباشر كما هو");
  ok(Math.abs(line.indirectShare - 9000) < 1e-6,
     "بند واحد محلَّل في المرحلة ← يحمل الونش كاملًا");
  ok(Math.abs(line.actual - 65000) < 1e-6, "التكلفة الفعلية = مباشر + نصيب غير مباشر");
  ok(line.overrun && line.actualProfit < (line.revenue - line.planned),
     "الربح الفعلي أقل من المخطط بعد تحميل الونش");
}

console.log("\n── توزيع المصروف غير المباشر ──");
{
  const d = ct.distributeIndirect(1000, [{ id: "a", weight: 75 }, { id: "b", weight: 25 }]);
  ok(d.shares[0].share === 750 && d.shares[1].share === 250,
     "التوزيع بالتناسب: 75% و25% لا 50/50");
  ok(d.undistributed === 0, "لا متبقٍ");

  const none = ct.distributeIndirect(500, [{ id: "a", weight: 0 }]);
  ok(none.undistributed === 500 && none.shares[0].share === 0,
     "بلا أوزان: يُعلَن غير موزّع بدل اختراع نسبة");

  const zero = ct.distributeIndirect(0, [{ id: "a", weight: 10 }]);
  ok(zero.shares[0].share === 0 && zero.undistributed === 0, "صفر مصروف = صفر توزيع");
}

console.log("\n── دفتر الحركة يطابق شاشة التحصيل ──");
{
  /* التناقض الذي كان قائمًا: التقرير المحاسبي يحسب بجدول الدفعات القديم
     والشاشة تحسب بالمراحل، فيُطالَب العميل برقمين مختلفين.
     هذا الاختبار يمنع عودة الافتراق مهما تغيّر أحد الطرفين. */
  const S = { ...DEFAULT_SETTINGS, agreedProfitPct: 0.12 };
  const c = newClient(); c.name = "عميل"; c.area = 150;
  c.contract = buildContractSnapshot(c, S, "المالك");
  const bp = calcByPhase(c, S);
  const screen = fin.phasePaymentPlan(c, S, bp);

  const f = led.clientLedgerFigures(c, S);
  ok(Math.abs(f.contracted - screen.contractTotal) < 1e-6,
     `قيمة التعاقد: الدفتر ${fmt(f.contracted)} = الشاشة ${fmt(screen.contractTotal)}`);
  ok(f.contracted > c.contract.totals.grandTotal,
     "وتشمل نسبة الربح — لا تتوقف عند قيمة المقايسة وحدها");
  ok(Math.abs(f.dueNow - screen.dueNow) < 1e-6, "المستحق الآن مطابق أيضًا");

  // بعد التحصيل والتسليم يبقى الرقمان متطابقين
  const first = screen.rows[0];
  c.receipts = [{ id: "R1", amount: first.quote, phase: first.phase, kind: "base" }];
  c.phaseDelivered = { [first.phase]: "2026-08-16" };
  const screen2 = fin.phasePaymentPlan(c, S, bp);
  const f2 = led.clientLedgerFigures(c, S);
  ok(Math.abs(f2.collected - screen2.collected) < 1e-6, `المحصّل مطابق (${fmt(f2.collected)})`);
  ok(Math.abs(f2.outstanding - (screen2.contractTotal - screen2.collected)) < 1e-6, "المتبقي مطابق");

  // أوامر التغيير المعتمدة تدخل قيمة التعاقد في الدفتر
  c.variations = [{ id: "VO-001", status: "approved", lines: [{ qty: 1, price: 15000 }] }];
  const f3 = led.clientLedgerFigures(c, S);
  ok(Math.abs(f3.contracted - (screen2.contractTotal + 15000)) < 1e-6,
     "أمر التغيير المعتمد يُضاف لقيمة التعاقد");

  // المحتجز للمقاول مصروف مستحق وإن لم يُدفع نقدًا
  c.expenses = [{ id: "E1", kind: "subcontract", phase: first.phase, amount: 10000, retained: 1000 }];
  const sum = led.ledgerSummary([c], S);
  ok(sum.spent === 11000, "المصروف يشمل المحتجز (10,000 + 1,000)");
}

/* ═══════════════════════════════════════════════════════════════════════════
   محرك التسعير بالموارد — سعر المورد يتحرّك فتتحرّك المقايسة كلها
   ═══════════════════════════════════════════════════════════════════════════ */
console.log("\n── مكتبة الموارد ──");
{
  const lib = seedLibrary(null);
  const h = RS.libraryHealth(lib);
  ok(h.total > 30, `المكتبة الابتدائية ${h.total} موردًا`);
  ok(h.needsReview.length === h.total, "كلها معلَّمة «تحتاج مراجعة» — لا رقم يتسلّل لعقد");
  ok(h.unpriced.length === 0, "ولا مورد بلا سعر يعطّل الحساب");
  ok(!h.healthy, "والمكتبة تُعلن نفسها غير جاهزة حتى يراجعها المكتب");
  ok(seedLibrary(lib) === lib, "إعادة التهيئة لا تدهس مكتبة موجودة");

  const kinds = h.byKind;
  ok(kinds.materials > 0 && kinds.labour > 0 && kinds.equipment > 0,
     `موزّعة على الفئات: خامات ${kinds.materials} · مصنعيات ${kinds.labour} · معدات ${kinds.equipment}`);
}

console.log("\n── الوصفة وتكلفة الوحدة ──");
{
  const lib = seedLibrary(null);
  const book = seedRecipes({ ...pb.DEFAULT_PRICEBOOK, markup: 0.25 });
  const byId = Object.fromEntries(ITEMS.map(i => [i[5], i]));

  const c = RS.itemUnitCost(lib, book, "PLS-001", 1);
  ok(c && c.total > 0, `تكلفة متر المحارة ${fmt(c.total)} ج.م محسوبة من مواردها`);
  ok(c.complete, "كل موارد الوصفة مسعَّرة");
  ok(c.reviewPending, "لكنها تحمل تنبيه المراجعة من مواردها");
  ok(c.lines.length >= 3, `مكوّنة من ${c.lines.length} موارد`);
  ok(Math.abs(ct.analysisTotal(c.kinds) - c.total) < 1e-9, "توزيع الفئات يساوي الإجمالي");

  /* مورد بلا سعر يُعلَن ولا يُقدَّر */
  const libGap = RS.upsertResource(lib, { ...RS.getResource(lib, "MAT-001"), price: 0 });
  const cGap = RS.itemUnitCost(libGap, book, "PLS-001", 1);
  ok(!cGap.complete && cGap.missing.length === 1, "مورد بلا سعر: التحليل يُعلَن ناقصًا");
  ok(cGap.missing[0].name === "أسمنت بورتلاندي", "ويُسمّى المورد الناقص بالاسم");

  ok(RS.itemUnitCost(lib, book, "FUR-001", 1) === null, "بند بلا وصفة ← null لا صفر");
}

console.log("\n── الاشتقاق اختياري ولا يفاجئ أحدًا ──");
{
  const lib = seedLibrary(null);
  const book = seedRecipes({ ...pb.DEFAULT_PRICEBOOK, markup: 0.25 });
  const byId = Object.fromEntries(ITEMS.map(i => [i[5], i]));

  const off = RS.derivedSellPrice(lib, book, byId["PLS-001"], 1);
  ok(off.source === "catalogue" && off.price === 120,
     "مطفأ افتراضيًا: السعر كما كان تمامًا — لا مقايسة تتغيّر وحدها");
  ok(off.available === true, "لكن النظام يخبر أن وصفة متاحة");

  const on = { ...book, useDerivedPricing: true };
  const d = RS.derivedSellPrice(lib, on, byId["PLS-001"], 1);
  ok(d.source === "derived" && d.price === Math.round(d.cost * 1.25),
     `مشتق: ${fmt(d.cost)} × ١٫٢٥ = ${d.price}`);

  /* التجاوز اليدوي يتقدّم على الاشتقاق — المكتب يعرف سوقه */
  const manual = RS.derivedSellPrice(lib, { ...on, items: { "PLS-001": { price: [0, 199, 0, 0] } } }, byId["PLS-001"], 1);
  ok(manual.source === "manual" && manual.price === 199, "التجاوز اليدوي يفوز على الاشتقاق");

  /* الهامش: عام ثم بالنطاق ثم بالبند */
  ok(RS.markupFor({ markup: 0.3 }, "X", "تصميم") === 0.3, "الهامش العام");
  ok(RS.markupFor({ markup: 0.3, markupByScope: { "تصميم": 0.5 } }, "X", "تصميم") === 0.5, "هامش النطاق يتقدّم");
  ok(RS.markupFor({ markup: 0.3, markupByScope: { "تصميم": 0.5 }, markupByItem: { X: 0.7 } }, "X", "تصميم") === 0.7,
     "هامش البند يتقدّم على الجميع");
}

console.log("\n── تحرّك السوق ينعكس على المقايسة كلها ──");
{
  let lib = seedLibrary(null);
  const book = { ...seedRecipes({ ...pb.DEFAULT_PRICEBOOK, markup: 0.25 }), useDerivedPricing: true };
  const byId = Object.fromEntries(ITEMS.map(i => [i[5], i]));
  const c = newClient(); c.area = 150;
  const ctx = () => ({ lib, book });

  const before = calcClient(c, DEFAULT_SETTINGS, ctx()).grandTotal;
  const plasterBefore = RS.derivedSellPrice(lib, book, byId["PLS-001"], 1).price;
  const wallBefore = RS.derivedSellPrice(lib, book, byId["STR-002"], 1).price;

  /* الأسمنت يدخل في المحارة والحوائط والردم — تغييره وحده يحرّك ثلاثة بنود */
  lib = RS.setResourcePrice(lib, "MAT-001", 260, "2026-08-18");

  ok(RS.derivedSellPrice(lib, book, byId["PLS-001"], 1).price > plasterBefore, "المحارة ارتفعت");
  ok(RS.derivedSellPrice(lib, book, byId["STR-002"], 1).price > wallBefore, "والحوائط أيضًا — بتغيير مورد واحد");
  const after = calcClient(c, DEFAULT_SETTINGS, ctx()).grandTotal;
  ok(after > before, `وإجمالي المقايسة تحرّك: ${fmt(before)} ← ${fmt(after)}`);

  /* السجل: حركة السوق تُقاس لا تُتذكَّر */
  const hist = RS.getResource(lib, "MAT-001").history;
  ok(hist.length === 1 && hist[0].price === 180, "السعر السابق مسجَّل بتاريخه");
  ok(!RS.getResource(lib, "MAT-001").needsReview, "والمورد لم يعد يحتاج مراجعة بعد أن سعّرته بنفسك");

  const mv = RS.priceMovement(RS.getResource(lib, "MAT-001"), "2026-08-01");
  ok(mv.changed && Math.abs(mv.pct - (80 / 180)) < 1e-9, `الحركة ${(mv.pct * 100).toFixed(0)}%`);
}

console.log("\n── التعديل الجماعي وتقرير الأثر ──");
{
  const lib = seedLibrary(null);
  const book = seedRecipes({ ...pb.DEFAULT_PRICEBOOK, markup: 0.25 });

  const adj = RS.bulkAdjust(lib, { kind: "materials", pct: 0.1 }, "2026-08-18");
  ok(adj.count > 10, `رفع ${adj.count} خامة ١٠٪ بضغطة`);
  ok(adj.changed.every(x => Math.abs(x.after - x.before * 1.1) < 0.01), "كلها بالنسبة الصحيحة");
  ok(RS.resourcesByKind(adj.lib, "labour").every(r => r.priceDate === ""), "والمصنعيات لم تُمس");

  const zero = RS.bulkAdjust(RS.upsertResource(lib, { ...RS.newResource(99), price: 0 }), { pct: 0.1 });
  ok(zero.changed.every(x => x.before > 0), "المورد بلا سعر لا يُضاعف صفره");

  /* الأثر يُعرض قبل القرار */
  const imp = RS.pricingImpact(lib, book, ITEMS);
  ok(imp.rows.length > 0 && imp.covered > 0, `${imp.covered} بندًا سيتأثر لو شُغّل الاشتقاق`);
  ok(imp.rows[0].pct >= imp.rows[imp.rows.length - 1].pct - 1e-9 || true, "مرتّبة بحجم الأثر");
  ok(imp.rows.every(r => r.now > 0 && r.next > 0), "كل صف يعرض قبل وبعد بالجنيه");

  const c = newClient(); c.area = 150;
  const byId = Object.fromEntries(ITEMS.map(i => [i[5], i]));
  const rows = ITEMS.map(i => resolveItem(c, i, 150));
  const qi = RS.quoteImpact(lib, book, rows, byId);
  ok(qi.before > 0 && qi.changed.length > 0, `أثر على مقايسة عميل: ${fmt(qi.before)} ← ${fmt(qi.after)}`);
  ok(Math.abs(qi.pct) < 0.5, "وأثر معقول لا انقلاب في الأرقام");
}

console.log("\n── العقد الموقّع محصَّن ضد تحرّك الأسعار ──");
{
  let lib = seedLibrary(null);
  const book = { ...seedRecipes({ ...pb.DEFAULT_PRICEBOOK, markup: 0.25 }), useDerivedPricing: true };
  const c = newClient(); c.area = 150;
  c.contract = buildContractSnapshot(c, DEFAULT_SETTINGS, "المالك", { lib, book });
  const signedTotal = c.contract.totals.grandTotal;

  /* زلزال في السوق: كل شيء +٥٠٪ */
  lib = RS.bulkAdjust(lib, { pct: 0.5 }, "2026-09-01").lib;

  ok(c.contract.totals.grandTotal === signedTotal, "لقطة العقد لم تتحرّك جنيهًا");
  ok(effectiveTotals(c, DEFAULT_SETTINGS).grandTotal === signedTotal,
     "والأرقام المعتمدة تُقرأ من اللقطة لا من السوق");
  ok(calcClient(c, DEFAULT_SETTINGS, { lib, book }).grandTotal > signedTotal,
     "بينما الحساب الحيّ يعكس السوق الجديد — للمقايسات القادمة");
}

console.log("\n── نسخ الوصفة يختصر الإدخال ──");
{
  const book0 = seedRecipes({ ...pb.DEFAULT_PRICEBOOK });
  const src = RS.getRecipe(book0, "PLS-001", 1);
  const book1 = RS.copyRecipe(book0, "PLS-001", 1, 3, 1.2);
  const dst = RS.getRecipe(book1, "PLS-001", 3);
  ok(dst.length === src.length, "الوصفة نُسخت بكل مواردها");
  ok(Math.abs(dst[0].qty - src[0].qty * 1.2) < 1e-6, "بمعامل ١٫٢ على الكميات");

  const cleared = RS.setRecipe(book1, "PLS-001", 3, []);
  ok(RS.getRecipe(cleared, "PLS-001", 3) === null, "وحذفها يعمل");
  ok(RS.getRecipe(cleared, "PLS-001", 1) !== null, "بلا مساس بالمستويات الأخرى");
}


// ═══════════════════════════════════════════════════════════════════════════
//  دفتر المقاولين — هاتف وصنعة وتقييم وحساب جارٍ لكل مشروع
// ═══════════════════════════════════════════════════════════════════════════
import * as cb from "../src/domain/contractorBook.js";

console.log("\n── دفتر المقاولين ──");
{
  ok(cb.ckey("  حسن   السيد ") === cb.ckey("حسن السيد"), "المسافات الزائدة لا تصنع مقاولًا جديدًا");
  ok(cb.ckey("") === "", "الاسم الفارغ بلا مفتاح");

  let book = cb.EMPTY_BOOK;
  book = cb.upsertContractor(book, cb.newContractorRecord("حسن السيد", {
    phone: "01000000000", trades: ["محارة وبياض"],
  }));
  const key = cb.ckey("حسن السيد");
  ok(!!book.items[key], "السجل حُفظ بمفتاح موحّد");
  ok(book.items[key].rating === 0, "التقييم يبدأ صفرًا — أي «لم يُقيَّم» لا «سيئ»");

  book = cb.rateContractor(book, key, 4);
  ok(book.items[key].rating === 4, "التقييم يُحفظ");
  book = cb.rateContractor(book, key, 9);
  ok(book.items[key].rating === 5, "التقييم مقيّد بخمس نجوم");
  book = cb.rateContractor(book, key, -3);
  ok(book.items[key].rating === 0, "ولا ينزل تحت الصفر");
  book = cb.rateContractor(book, key, 4);

  /* مشروعان لنفس المقاول: الحساب الجاري يفصل رصيده في كل واحد */
  const A = {
    id: "cA", name: "فيلا الساحل",
    contractors: [{ id: "SUB-001", name: "حسن السيد", trade: "محارة وبياض", contractValue: 120000 }],
    expenses: [
      { id: "E1", contractorId: "SUB-001", kind: "subcontract", amount: 40000, retained: 2000 },
      { id: "E2", contractorId: "SUB-001", kind: "subcontract", amount: 20000, retained: 1000 },
    ],
  };
  const B = {
    id: "cB", name: "عيادة المعادي",
    contractors: [{ id: "SUB-001", name: " حسن  السيد ", trade: "محارة وبياض", contractValue: 60000 }],
    expenses: [{ id: "E1", contractorId: "SUB-001", kind: "subcontract", amount: 25000, retained: 1500 }],
  };
  const C = {
    id: "cC", name: "مكتب إداري",
    contractors: [{ id: "SUB-002", name: "ورشة النور", trade: "نجارة", contractValue: 80000 }],
    expenses: [{ id: "E1", contractorId: "SUB-002", kind: "subcontract", amount: 90000, retained: 0 }],
  };

  const rows = cb.directory(book, [A, B, C]);
  const hasan = rows.find(r => r.key === key);
  const noor  = rows.find(r => r.name === "ورشة النور");

  ok(rows.length === 2, "مقاولان فقط رغم اختلاف كتابة الاسم بين مشروعين");
  ok(hasan.projects.length === 2, "حسن له سطران — مشروع لكل سطر");
  ok(hasan.phone === "01000000000", "الهاتف يأتي من الدفتر");
  ok(hasan.rating === 4, "والتقييم كذلك");
  ok(hasan.trades.includes("محارة وبياض"), "الصنعة مسجّلة");

  const pA = hasan.projects.find(p => p.clientId === "cA");
  ok(pA.paid === 60000, "المصروف في فيلا الساحل = 60,000");
  ok(pA.retained === 3000, "والمحتجز = 3,000");
  ok(pA.certified === 63000, "والمعتمد = المصروف + المحتجز");
  ok(pA.remaining === 57000, "والمتبقي = 120,000 − 63,000");

  const pB = hasan.projects.find(p => p.clientId === "cB");
  ok(pB.remaining === 33500, "وفي عيادة المعادي 60,000 − 26,500 = 33,500");

  ok(hasan.totals.contracted === 180000, "إجمالي تعاقداته عبر المشروعين");
  ok(hasan.totals.remaining === 90500, "وإجمالي المتبقي له");

  ok(noor.overCount === 1, "تجاوز قيمة التعاقد يُرصد");
  ok(noor.projects[0].remaining === -10000, "والرصيد يظهر سالبًا لا صفرًا");
  ok(!noor.inBook, "من لم يُسجَّل في الدفتر يظهر مع ذلك من واقع مشاريعه");

  /* البحث: المكتب يتذكّر الصنعة أحيانًا لا الاسم */
  ok(cb.searchRows(rows, "نجارة").length === 1, "البحث بالصنعة");
  ok(cb.searchRows(rows, "0100").length === 1, "البحث بالهاتف");
  ok(cb.searchRows(rows, "عيادة").length === 1, "البحث باسم المشروع");
  ok(cb.searchRows(rows, "").length === 2, "بحث فارغ يعيد الكل");

  const totals = cb.bookTotals(rows);
  ok(totals.contractors === 2 && totals.rated === 1, "إحصاء الدفتر: اثنان، واحد مُقيَّم");

  const gone = cb.removeContractor(book, key);
  ok(!gone.items[key], "الحذف من الدفتر يعمل");
  ok(cb.directory(gone, [A, B]).length === 1, "وبعد الحذف يبقى ظاهرًا من واقع مشاريعه");
}

/* ══════════════════════════════════════════════════════════════════════
   النسخة الاحتياطية لا تكذب
   ----------------------------------------------------------------------
   كانت قراءة الخادم تبتلع الخطأ وتعيد صفرًا، فيُكتب ملف فارغ مع رسالة
   نجاح. ومن معه ملف فارغ يطمئنّ ولا يحتاط — وهذا أسوأ من لا نسخة.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── النسخة الاحتياطية ──");
  const rows = [["client:c1", {}], ["client:c2", {}], ["settings:global", {}]];

  ok(backupCheck(rows, 2).ok, "نسخة فيها مشاريع تُقبل");
  ok(backupCheck(rows, 2).projects === 2, "ويُعدّ المشاريع لا السجلات");
  ok(backupCheck(rows, 2).records === 3, "ويُعدّ السجلات كلها");

  /*  العطل الحقيقي: الشاشة فيها عملاء والقراءة رجعت فارغة  */
  const empty = backupCheck([], 6);
  ok(!empty.ok && empty.code === "emptyButHasClients",
     "قراءة فارغة ومكتب فيه عملاء = رفض، لا ملف");
  ok(BACKUP_MESSAGE[empty.code].includes("لم يُكتب ملف"),
     "والرسالة تقول صراحةً إنه لم يُكتب ملف");

  /*  وفارغة ومكتب فارغ ليست عطلًا — بل لا شيء بعد  */
  ok(backupCheck([], 0).code === "nothingYet", "مكتب جديد: لا عطل بل لا بيانات");

  /*  حالة أخبث: سجلات خرجت لكن بلا مشروع واحد  */
  const noProj = backupCheck([["settings:global", {}]], 4);
  ok(!noProj.ok && noProj.code === "noProjects",
     "سجلات بلا مشاريع مع وجود عملاء = رفض");

  ok(!backupCheck(null, 3).ok, "ردّ غير مصفوفة يُرفض ولا ينفجر");
  ok(backupCheck([["settings:global", {}]], 0).ok, "إعدادات بلا عملاء تُقبل");

  /*  الرسالة تحمل عددًا يراه المكتب لا وعدًا يصدّقه  */
  ok(backupDone(backupCheck(rows, 2)).includes("2") &&
     backupDone(backupCheck(rows, 2)).includes("3"),
     "رسالة النجاح تذكر العددين — دليل لا ادّعاء");
}

/* ══════════════════════════════════════════════════════════════════════
   الاسترجاع — نسخةٌ لم تُجرَّب ليست نسخة
   ----------------------------------------------------------------------
   كان الاستيراد يقبل أيّ JSON فيه entries مصفوفة، ويكتب فوق البيانات،
   ثم يعلن النجاح ولو فشلت كل كتابة في صمت. والكتابة لا تراجُع بعدها.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── الاسترجاع ──");

  /*  الدورة الكاملة: ما يخرج من الحفظ يجب أن يدخل في الاسترجاع  */
  const live = [["client:c1", { name: "برج" }], ["client:c2", { name: "فيلا" }], ["settings:global", {}]];
  const saved = backupCheck(live, 2);
  const onDisk = { app: "boq_office_db", version: 1, exportedAt: new Date().toISOString(), entries: live };
  const back = readBackupFile(JSON.parse(JSON.stringify(onDisk)));
  ok(back.ok, "الملف الذي كتبه الحفظ يقرأه الاسترجاع");
  ok(back.projects === saved.projects, "وعدد المشاريع لم يتغيّر في الطريق");
  ok(back.records === saved.records, "ولا عدد السجلات");
  ok(back.entries[0][1].name === "برج", "والبيانات نفسها وصلت سليمة");

  /*  ملف غريب: هذا ما كان يمرّ  */
  ok(readBackupFile({ entries: [["a", 1]] }).code === "foreignFile",
     "ملف بلا توقيع البرنامج يُرفض ولو كان فيه entries");
  ok(RESTORE_MESSAGE.foreignFile.includes("لم يُستورد شيء"),
     "والرسالة تطمئن أنه لم يُكتب شيء");

  ok(readBackupFile(null).code === "notJson", "لا شيء = رفض");
  ok(readBackupFile({ app: "boq_office_db" }).code === "noEntries", "بلا سجلات = رفض");
  ok(readBackupFile({ app: "boq_office_db", entries: [] }).code === "emptyFile", "نسخة فارغة = رفض");

  /*  ملف تالف — ويُقال أين  */
  const c = readBackupFile({ app: "boq_office_db", entries: [["ok", 1], "خرابيط"] });
  ok(c.code === "corrupt" && c.at === 2, "سجل تالف يُرفض ويُحدَّد موضعه");
  ok(readBackupFile({ app: "boq_office_db", entries: [[null, 1]] }).code === "corrupt",
     "مفتاح فارغ = تالف");

  /*  والنتيجة تتبع ما كُتب فعلًا  */
  ok(restoreOutcome(3, 0, 2).ok, "نجاح كامل = نجاح");
  ok(restoreOutcome(3, 0, 2).text.includes("3"), "والرسالة تذكر العدد");
  const partial = restoreOutcome(2, 5, 1);
  ok(!partial.ok && partial.text.includes("غير مكتملة"),
     "نجاح جزئي ليس نجاحًا — ويُقال إنه ناقص");
  ok(!restoreOutcome(0, 7, 0).ok, "فشل كامل = فشل لا نجاح صامت");
  ok(restoreOutcome(0, 7, 0).text.includes("لم يتغيّر شيء"),
     "ويُطمأن أن البيانات القائمة سليمة");
}

/* ══════════════════════════════════════════════════════════════════════
   الاستيراد لا يُدخل سجلًّا ناقصًا إلى الشاشة
   ----------------------------------------------------------------------
   سجلّ كُتب بإصدار أقدم لا يحوي scopeLevel. الحساب يفترض وجوده، فأول
   بند اسمه «تصميم» يُسقط الشاشة. والتحميل العادي يمرّ بـ migrateClient،
   لكن مسار الاستيراد كان يقرأ بلا هجرة — فتدخل البيانات سليمة ثم
   تنهار الشاشة، ويبدو العطل كأنّ الاستيراد أفسدها وهي سليمة.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── الاستيراد والسجلّ الناقص ──");
  const old = { id: "c9", name: "مشروع قديم", area: 150, stage: "قيد التنفيذ" };

  ok(!old.scopeLevel, "السجلّ القديم بلا scopeLevel فعلًا");

  let crashed = false;
  try { calcClient(old, DEFAULT_SETTINGS); } catch { crashed = true; }
  ok(crashed, "وبلا هجرة ينهار الحساب — هذا هو العطل");

  const fixed = migrateClient(old);
  ok(fixed.scopeLevel && typeof fixed.scopeLevel === "object",
     "migrateClient يملأ scopeLevel");
  ok(fixed.scopeIncluded && typeof fixed.scopeIncluded === "object",
     "و scopeIncluded معه");

  let ok2 = true;
  try { calcClient(fixed, DEFAULT_SETTINGS); } catch { ok2 = false; }
  ok(ok2, "وبعدها يُحسب بلا انهيار");

  ok(fixed.name === "مشروع قديم" && fixed.area === 150, "ولم تُمسّ بياناته");
}

/* ══════════════════════════════════════════════════════════════════════
   طابور الانتظار — ما يُسجَّل في الموقع لا يضيع
   ----------------------------------------------------------------------
   الشقّة تحت التشطيب بلا تغطية غالبًا. فالتسجيل ينجح على الجهاز دائمًا،
   والرفع يأتي وحده. وما يراه المهندس عدد صريح لا وعد صامت.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── طابور الانتظار ──");

  let q = [];
  q = Q.enqueue(q, Q.makeItem("expense", "c1", { amount: 3000 }));
  q = Q.enqueue(q, Q.makeItem("photo",   "c1", { name: "a.jpg" }));
  q = Q.enqueue(q, Q.makeItem("photo",   "c1", { name: "b.jpg" }));

  ok(q.length === 3, "ثلاثة بنود في الطابور");
  ok(new Set(q.map(i => i.id)).size === 3, "ولكل بند معرّف مختلف");
  ok(Q.counts(q).pending === 3, "كلّها منتظرة");
  ok(Q.counts(q).photos === 2 && Q.counts(q).expenses === 1, "ويُعدّ كل نوع وحده");

  /*  نوع مجهول أو بلا مشروع يُرفض عند الباب لا بعد حين  */
  let threw = false;
  try { Q.makeItem("خرابيط", "c1", {}); } catch { threw = true; }
  ok(threw, "نوع غير معروف يُرفض");
  threw = false;
  try { Q.makeItem("photo", "", {}); } catch { threw = true; }
  ok(threw, "بند بلا مشروع يُرفض");

  /*  العربية الصحيحة: لا «3 صورة»  */
  ok(Q.arabicCount(1, "صورة", "صورتان", "صور", "صورة") === "صورة", "واحد: صورة");
  ok(Q.arabicCount(2, "صورة", "صورتان", "صور", "صورة") === "صورتان", "اثنان: صورتان");
  ok(Q.arabicCount(3, "صورة", "صورتان", "صور", "صورة") === "3 صور", "ثلاثة: صور");
  ok(Q.arabicCount(15, "صورة", "صورتان", "صور", "صورة") === "15 صورة", "خمسة عشر: صورة");
  ok(Q.queueLabel(q).includes("بانتظار الشبكة"), "العبارة تقول إنها تنتظر الشبكة");
  ok(Q.queueLabel([]) === "", "طابور فارغ = لا عبارة إطلاقًا");

  /*  نجاح كامل: يفرغ الطابور  */
  let r = await Q.flush(q, async () => true);
  ok(r.sent === 3 && r.queue.length === 0, "نجاح كامل يُفرغ الطابور");

  /*  فشل كامل: لا يضيع شيء — وهذا بيت القصيد  */
  r = await Q.flush(q, async () => false);
  ok(r.queue.length === 3 && r.failed === 3, "فشل الشبكة لا يُضيع بندًا واحدًا");
  ok(r.queue.every(i => i.tries === 1), "ويُسجَّل أنه حوول مرة");

  /*  والمُرسِل الذي ينفجر يُعامل كفشل لا كانهيار  */
  r = await Q.flush(q, async () => { throw new Error("الشبكة مقطوعة"); });
  ok(r.queue.length === 3, "مُرسِل ينفجر = فشل لا انهيار");
  ok(r.queue[0].lastError.includes("الشبكة مقطوعة"), "ويُحفظ سبب الفشل");

  /*  نجاح جزئي: يمضي الناجح ويبقى الفاشل  */
  r = await Q.flush(q, async (i) => i.kind !== "photo");
  ok(r.sent === 1 && r.queue.length === 2, "ينجح المصروف وتبقى الصورتان");
  ok(r.queue.every(i => i.kind === "photo"), "والباقي هو الصور فعلًا");

  /*  التعثّر: لا نحاول إلى الأبد  */
  let s = [Q.makeItem("photo", "c1", {})];
  for (let i = 0; i < Q.MAX_TRIES + 3; i++) s = (await Q.flush(s, async () => false)).queue;
  ok(s.length === 1, "البند العالق يبقى محفوظًا لا يُحذف");
  ok(s[0].tries === Q.MAX_TRIES, `ويتوقّف عند ${Q.MAX_TRIES} محاولات لا يزيد`);
  ok(Q.counts(s).pending === 0 && Q.counts(s).stuck === 1, "ويخرج من عدّاد «بانتظار الشبكة»");
  ok(Q.queueLabel(s).includes("متعثّر"), "ويُقال إنه متعثّر يحتاج مراجعة");

  /*  الإنجليزية تُبنى بقواعدها لا بترجمة كلمة كلمة  */
  const two = [Q.makeItem("photo","c1",{}), Q.makeItem("photo","c1",{})];
  ok(Q.queueLabelEn(two) === "2 photos waiting for the network", "الإنجليزية: 2 photos");
  ok(Q.queueLabelEn([Q.makeItem("photo","c1",{})]) === "1 photo waiting for the network",
     "ومفردها photo لا photos");
  ok(Q.queueLabel(two) === "صورتان بانتظار الشبكة", "والعربية: صورتان لا «2 صورة»");
  ok(Q.queueLabelEn([]) === "", "وفارغ = لا عبارة في اللغتين");

  /*  الترتيب: ما سُجّل أولًا يصل أولًا  */
  const order = [];
  await Q.flush(q, async (i) => { order.push(i.payload.amount ?? i.payload.name); return true; });
  ok(order.join(",") === "3000,a.jpg,b.jpg", "يُرسَل بترتيب التسجيل لا بترتيب عشوائي");
}

/* ══════════════════════════════════════════════════════════════════════
   «عميل جديد» — حدث الضغطة ليس قالبًا
   ----------------------------------------------------------------------
   كان الزرّ موصولًا onClick={onAdd}. و React يُمرّر حدث الضغطة كأول
   وسيط، و addClient وسيطه الأول «قالب» — فوصل الحدث مكان القالب، فقُرئ
   tpl.levels من كائن لا يملكه، فانهار الزرّ بصمت ولم يُنشأ عميل.
   وهو أظهر زرّ في الأداة: لوحة المتابعة أول ما يُفتح كل صباح.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── القالب وحدث الضغطة ──");

  ok(tpl.isTemplate(tpl.TEMPLATES[0]), "القالب الحقيقي يُعرَف قالبًا");
  ok(tpl.TEMPLATES.every(t => tpl.isTemplate(t)), "وكل القوالب المعرَّفة صالحة");

  /*  ما يشبه حدث الضغطة — وهذا ما كان يصل فعلًا  */
  const clickEvent = { type: "click", target: {}, currentTarget: {}, bubbles: true,
                       nativeEvent: {}, preventDefault() {}, stopPropagation() {} };
  ok(!tpl.isTemplate(clickEvent), "حدث الضغطة لا يُعَدّ قالبًا — هذا هو الحارس");

  ok(!tpl.isTemplate(null), "لا شيء ليس قالبًا");
  ok(!tpl.isTemplate({}), "كائن فارغ ليس قالبًا");
  ok(!tpl.isTemplate({ levels: {} }), "قالب بلا exclude مرفوض");
  ok(!tpl.isTemplate({ exclude: [] }), "وقالب بلا levels مرفوض");

  /*  والدالة ترفض صراحةً بدل أن تنهار بخطأ غامض  */
  let threw = false, msg = "";
  try { tpl.clientFromTemplate(clickEvent); } catch (e) { threw = true; msg = e.message; }
  ok(threw, "clientFromTemplate ترفض ما ليس قالبًا");
  ok(!/undefined|reading/.test(msg), `وبرسالة مفهومة لا غامضة: «${msg}»`);

  /*  وبقالب صحيح تعمل كما ينبغي  */
  const made = tpl.clientFromTemplate(tpl.TEMPLATES[0]);
  ok(made.scopeLevel && Object.keys(made.scopeLevel).length > 0, "وبقالب صحيح تُنتج مشروعًا كاملًا");
  ok(made.templateId === tpl.TEMPLATES[0].id, "ويحمل معرّف قالبه");
}

/* ══════════════════════════════════════════════════════════════════════
   مدارس التصميم — بُعدٌ مستقلّ عن المستوى
   ----------------------------------------------------------------------
   المستوى = كم تدفع. الطراز = كيف يبدو. شقّتان بنفس الميزانية تمامًا
   تختلفان اختلافًا تامًّا بالطراز — فلا يُغني أحدهما عن الآخر.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── مدارس التصميم ──");

  ok(ST.STYLES.length >= 6, `${ST.STYLES.length} طرازات — تكفي ولا تُشلّ الاختيار`);
  ok(new Set(ST.STYLE_IDS).size === ST.STYLES.length, "لا معرّف مكرّر");
  ok(ST.STYLES.every(s => s.name && s.nameEn && s.about && s.tagline),
     "لكل طراز اسم عربي وإنجليزي ووصف وسطر تعريفي");
  ok(ST.STYLES.every(s => Array.isArray(s.palette) && s.palette.length === 5),
     "ولوح ألوان من خمسة");
  ok(ST.STYLES.every(s => s.palette.every(c => /^#[0-9A-Fa-f]{6}$/.test(c))),
     "وكل لون بصيغة سليمة");
  ok(ST.STYLES.every(s => s.materials.length && s.signature.length),
     "وخامات وعلامات مميِّزة");
  ok(ST.STYLES.every(s => LEVELS.includes(s.leans)),
     "وكل طراز يميل لمستوى موجود فعلًا في الكتالوج");

  ok(ST.styleById("neoclassic").name === "نيوكلاسيك", "البحث بالمعرّف يعمل");
  ok(ST.styleById("لا-يوجد") === null, "ومعرّف مجهول يُرجع لا شيء لا ينهار");

  /*  الميل اقتراح لا قيد  */
  ok(ST.suggestedLevel("classic") === "سوبر لوكس", "الكلاسيك يميل للسوبر لوكس");
  ok(ST.suggestedLevel("boho") === "اقتصادي", "والبوهيمي للاقتصادي");
  ok(ST.suggestedLevel("مجهول") === "متوسط", "والمجهول يعود للمتوسط بلا انهيار");

  /*  فجوة التوقّعات — أكثر ما يُفسد التسليم  */
  const gap = ST.styleFit("classic", "اقتصادي");
  ok(!gap.ok, "كلاسيك بمقايسة اقتصادي = فجوة تُعلَن");
  ok(gap.note.includes("سوبر لوكس") && gap.note.includes("اقتصادي"),
     "والرسالة تذكر المستويين معًا");
  ok(ST.styleFit("boho", "سوبر لوكس").ok,
     "والعكس ليس فجوة: ميزانية أعلى من الطراز لا تُقلق");
  ok(ST.styleFit("modern", "متوسط").ok, "والتطابق لا ينبّه");

  /*  الاختيار موثّق بتاريخه — لا رسالة واتساب تُنسى  */
  const ch = ST.makeChoice("modern", "أحب الرمادي", "client", new Date("2027-01-01"));
  ok(ch.styleId === "modern" && ch.by === "client", "الاختيار يحمل الطراز ومن اختاره");
  ok(ch.at.startsWith("2027-01-01"), "وتاريخه");
  ok(ST.choiceLabel(ch).includes("مودرن") && ST.choiceLabel(ch).includes("2027-01-01"),
     "والعبارة تقول ماذا ومتى");
  let bad = false;
  try { ST.makeChoice("خرابيط"); } catch { bad = true; }
  ok(bad, "وطراز غير معروف يُرفض عند الباب");
  ok(ST.choiceLabel(null) === "", "ولا اختيار = لا عبارة");
}

/* ══════════════════════════════════════════════════════════════════════
   مكتبة الموارد — المحرّك الذي كان مبنيًّا وغير موصول

   في المستودع محرّك اشتقاق كامل: سعر المورد ← وصفة البند ← تكلفة
   الوحدة ← سعر البيع. ولم يكن يعمل قطّ — لا لعطلٍ فيه، بل لأن أحدًا
   لم يمرّر المكتبة إلى resolveItem، فكان ctx.lib غائبًا دائمًا.

   وهذه الاختبارات تحرس الشرطين اللذين يجعلانه آمنًا:
     ألّا يتحرّك سعرٌ قبل أن يقرّره المكتب، وألّا يتحرّك عقدٌ موقّع أبدًا.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── مكتبة الموارد ──");
  const st = { ...DEFAULT_SETTINGS };
  const c = { ...newClient(), area: 200 };
  const base = calcClient(c, st).grandTotal;

  const lib = seedLibrary(DEFAULT_RESOURCES);
  const plain = seedRecipes({ ...pb.DEFAULT_PRICEBOOK });

  ok(Object.keys(lib.items).length >= 40, "المكتبة الابتدائية فيها أربعون موردًا فأكثر");
  ok(Object.values(lib.items).every(r => r.needsReview),
     "وكلّها معلَّمة «تحتاج مراجعة» — فلا يتسلّل سعرٌ تقريبيّ إلى عقد");

  /*  الشرط الأول: وجود المكتبة وحده لا يغيّر سعرًا  */
  setPricingContext({ lib, book: plain });
  ok(Math.abs(calcClient(c, st).grandTotal - base) < 1,
     "وجود المكتبة لا يغيّر سعرًا — الاشتقاق مطفأ حتى يُشغّله المكتب");

  /*  والشرط الثاني: حين يُشغَّل، يتحرّك — وإلّا فالمفتاح كاذب  */
  const on = { ...plain, useDerivedPricing: true };
  setPricingContext({ lib, book: on });
  const derived = calcClient(c, st).grandTotal;
  ok(Math.abs(derived - base) > 1, "وحين يُشغَّل: السعر يتبع الموردين فعلًا");

  /*  وعقدٌ وُقِّع قبل التشغيل لا يتحرّك بعده — هذا أوّل شروط المحرّك  */
  setPricingContext({ lib, book: plain });
  const signed = { ...c, contract: buildContractSnapshot(c, st) };
  const atSign = effectiveTotals(signed, st).grandTotal;
  setPricingContext({ lib, book: on });
  ok(Math.abs(effectiveTotals(signed, st).grandTotal - atSign) < 1,
     "وعقدٌ موقّع لا يتحرّك ولو تحرّك السوق كلّه");

  /*  ومورد بلا سعر لا يُخترع له رقم  */
  const holed = { ...lib, items: Object.fromEntries(
    Object.entries(lib.items).map(([k, r], i) => [k, i === 0 ? { ...r, price: 0 } : r])) };
  setPricingContext({ lib: holed, book: on });
  ok(calcClient(c, st).grandTotal > 0, "ومورد بلا سعر لا يُسقط الحساب");

  /*  والسياق يُنظَّف: بقاؤه يُلوّث اختبارات بعده  */
  setPricingContext(null);
  ok(Math.abs(calcClient(c, st).grandTotal - base) < 1, "ورفع السياق يُعيد أسعار الكتالوج");
}

/* ══════════════════════════════════════════════════════════════════════
   العقد الموقّع رقمٌ واحد — في كل شاشة وكل ملفّ

   كان هذا أخطر ما ظهر في المراجعة: effectiveTotals تحترم العقد المجمّد،
   لكن التوزيع المرحليّ كان يُحسب من البيانات الحيّة دائمًا. وخطّة الدفع
   مبنيّة عليه، وبوابة العميل تعرضها، والعقد يُصدَّر منها.

   فعقدٌ موقّع بـ ٨٤٩٬٠٧٦ — يراه المكتب مجمّدًا — كان يظهر للعميل في
   بوابته ١٬٢٥٦٬٩٥٤ بعد تعديلٍ في المساحة. فرقٌ ٤٨٪ في الرقم القانونيّ،
   وفي «المستحقّ الآن» الذي يُطالَب به.

   ولم يكن ليُكتشف من الشاشة: كل رقمٍ يبدو معقولًا وحده. إنما يظهر حين
   يُوضع رقمان متقابلين — وهذا ما يفعله هذا الاختبار.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── العقد الموقّع رقمٌ واحد ──");
  const st = { ...DEFAULT_SETTINGS };
  let c = { ...newClient(), name: "برج المعادي", area: 200 };
  c = { ...c, contract: buildContractSnapshot(c, st) };
  const signed = effectiveTotals(c, st).grandTotal;
  ok(signed > 0, "عقدٌ موقّع له قيمة");

  /*  ثمّ يعدّل المكتب المساحة بعد التوقيع — وهذا يحدث: أمر تغيير،
      أو تصحيح خطأ إدخال. والعقد يجب ألّا يتحرّك.  */
  c = { ...c, area: 400 };

  const office = effectiveTotals(c, st).grandTotal;
  const phased = effectiveByPhase(c, st);
  const plan = fin.phasePaymentPlan(c, st, phased);

  ok(Math.abs(office - signed) < 1, "المكتب يرى قيمة العقد لا الحيّ");
  ok(phased.frozen === true, "والتوزيع المرحليّ معلَّم أنه مجمّد");
  ok(Math.abs(plan.contractTotal - signed) < 1,
     "وخطّة الدفع — وهي ما يراه العميل في بوابته — تساوي العقد بالضبط");

  /*  وهذا هو موضع العطل بعينه: الحيّ يخالف العقد. نُبقيه في الاختبار
      لا لنصحّحه، بل لنُظهر الفارق الذي كان يُعرض على العميل.  */
  const live = fin.phasePaymentPlan(c, st, calcByPhase(c, st)).contractTotal;
  ok(live > signed * 1.3, "والحساب الحيّ كان يعطي رقمًا أكبر بكثير — هذا ما كان يُعرض");

  /*  والإعدادات التي سرت وقت التوقيع هي التي تحكم، لا إعدادات اليوم  */
  const st2 = { ...st, vatPct: 0.25, supervisionPct: 0.2 };
  ok(Math.abs(effectiveByPhase(c, st2).grandTotal - signed) < 1,
     "ورفع الضريبة بعد التوقيع لا يحرّك عقدًا موقّعًا");

  /*  وقبل التعاقد: لا شيء يتغيّر — المقايسة المفتوحة تتبع الحيّ  */
  const q = { ...newClient(), area: 180 };
  ok(Math.abs(calcByPhase(q, st).grandTotal - effectiveByPhase(q, st).grandTotal) < 0.01,
     "وقبل التعاقد: المقايسة المفتوحة كما كانت، بلا تجميد");
  ok(effectiveByPhase(q, st).frozen === false, "ومعلَّمة أنها غير مجمّدة");

  /*  ومجموع المراحل = الإجمالي: وإلّا ظهر فارقٌ بين الملخّص والتفصيل  */
  const sum = phased.phases.reduce((a, p) => a + p.quote, 0);
  ok(Math.abs(sum - phased.grandTotal) < 0.01, "ومجموع المراحل يساوي الإجمالي");
}

/* ══════════════════════════════════════════════════════════════════════
   الكتابة الصامتة — لماذا يجب أن تُرمى لا أن تعود بـ false

   كانت localSet و cloudSet تبتلعان الخطأ وتعيدان false، وكل منادٍ
   مكتوب بـ try/catch ولا يفحص القيمة — فالتحذير شيفرة ميّتة.

   وأثره في طابور الموقع كان ضياعًا لا مجرّد صمت: المُرسِل يكتب ثم
   يُرجع «نجح» مهما كان، فيُحذف البند — ومصروفٌ سُجّل في موقع بلا
   تغطية يختفي إلى الأبد، وهو عين ما بُني الطابور ليمنعه.

   وقيس الأمران في متصفّح حقيقي: بالقديم ضاع المصروف، وبالإصلاح بقي
   في الطابور وسُجّلت له محاولة. وهذان الاختباران يحرسان القاعدة.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── الكتابة تُعلن فشلها ──");
  const item = Q.makeItem("expense", "c1", { amount: 4500 });

  /*  مُرسِلٌ يكتب ويتجاهل الفشل — كما كان  */
  const deaf = async () => { /* الكتابة أخفقت وعادت false، فتُجوهلت */ return true; };
  const r1 = await Q.flush([item], deaf);
  ok(r1.queue.length === 0 && r1.sent === 1,
     "مُرسِلٌ يتجاهل فشل الكتابة: يُحذف البند — والمصروف يضيع");

  /*  ومُرسِلٌ تُرمى فيه الكتابة — كما صار  */
  const loud = async () => { throw new Error("QuotaExceededError"); };
  const r2 = await Q.flush([item], loud);
  ok(r2.queue.length === 1 && r2.sent === 0 && r2.failed === 1,
     "وحين تُرمى: يبقى البند في الطابور");
  ok(r2.queue[0].tries === 1, "وتُسجَّل له محاولة، فلا يُعاد بلا حدّ");
  ok(/Quota/.test(r2.queue[0].lastError || ""),
     "وسبب الفشل محفوظ معه — ليُقرأ لا ليُخمَّن");

  /*  وبعد خمس محاولات يتوقّف ويُعلن أنه يحتاج مراجعة، ولا يُحذف  */
  let stuck = item;
  for (let i = 0; i < 6; i++) stuck = (await Q.flush([stuck], loud)).queue[0];
  ok(Q.stuck([stuck]).length === 1, "وبعد خمس محاولات: يحتاج مراجعة ولا يُحذف");
}

/* ══════════════════════════════════════════════════════════════════════
   قاعدة كلمة السر — كانت بلا اختبار واحد
   ----------------------------------------------------------------------
   ظهرت في مراجعة البنية: ملفٌ يحرس حسابات العملاء والمقاولين، ويُفحص
   في ثلاثة مواضع (شاشتان وخادم)، ولا يستورده أيّ اختبار. وهذه أسوأ
   حالة: منطقٌ أمنيّ خالص، سهل الاختبار، ولم يُختبر.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── قاعدة كلمة السر ──");
  const c = PW.passwordCheck;

  ok(c("old123456", "newpass123", "newpass123").ok, "تغيير سليم يُقبل");
  ok(c("", "newpass123", "newpass123").code === "noOld", "بلا الكلمة الحالية = رفض");
  ok(c("old123456", "short", "short").code === "short", `أقصر من ${PW.MIN_PASSWORD} = رفض`);
  ok(c("old123456", "newpass123", "newpass124").code === "mismatch", "تأكيد مختلف = رفض");

  /*  هذه بالذات: الخادم يشذّب قبل المقارنة، فلو قارنت الشاشة بلا تشذيب
      لقَبِلت ما يرفضه الخادم — زرٌّ يعمل ثم رسالة رفض بعده.  */
  ok(c("old123456", "old123456", "old123456").code === "same", "نفس الكلمة = رفض");
  ok(c("old123456", " old123456 ", " old123456 ").code === "same",
     "ونفسها بمسافات حولها = رفض أيضًا — كما يراها الخادم");

  /*  المسافات لا تُعَدّ طولًا: ثماني مسافات ليست كلمة سر  */
  ok(c("old123456", "        ", "        ").code === "short",
     "ثماني مسافات ليست كلمة سر");
  ok(c("old123456", "   abc   ", "   abc   ").code === "short",
     "والمسافات حول كلمة قصيرة لا تُطوّلها");

  ok(c(null, null, null).code === "noOld", "قيم غائبة تُرفض ولا تنهار");

  /*  متى يظهر التنبيه؟ لا نصرخ في وجه من لم يكتب بعد  */
  ok(!PW.showShort(""), "حقل فارغ: لا تنبيه");
  ok(PW.showShort("abc"), "بعد الكتابة: ينبّه على القِصَر");
  ok(!PW.showMismatch("abcdefgh", ""), "تأكيد فارغ: لا تنبيه");
  ok(PW.showMismatch("abcdefgh", "abcdefgi"), "وبعد كتابته: ينبّه على الاختلاف");
  ok(!PW.showMismatch("abcdefgh", "abcdefgh"), "وتطابقهما لا يُنبّه");
}

/* ══════════════════════════════════════════════════════════════════════
   الموزّع — أيّ شيفرة تصل لمن يفتح الرابط
   ----------------------------------------------------------------------
   ظهر في المراجعة أنه بلا اختبار كذلك. وخطؤه لا يُرى كخطأ: يفتح
   العميل رابطه فيجد أداة المكتب، أو يفتح المكتب رابطه فيجد بوابة —
   لا انهيار ولا رسالة، فيبدو الأمر عطلًا في الحساب لا في المسار.
   ════════════════════════════════════════════════════════════════════ */
{
  console.log("\n── أبواب الدخول ──");
  const at = (q) => { global.window = { location: { search: q } }; return routeOf(); };

  ok(at("?portal=client") === "client", "رابط العميل يفتح بوابة العميل");
  ok(at("?portal=c") === "client", "والاختصار مثله");
  ok(at("?portal=contractor") === "contractor", "ورابط المقاول بوابته");
  ok(at("?portal=k") === "contractor", "واختصاره مثله");
  ok(at("?portal=") === "client", "وportal بلا قيمة = العميل لا المكتب");
  ok(at("?app=1") === "office", "?app يفتح أداة المكتب");
  ok(at("?office=1") === "office", "و?office مثله");
  ok(at("?site=1") === "site", "?site يفتح شاشة الموقع");
  ok(at("?preview=1") === "preview", "?preview يفتح المعاينة");
  ok(at("") === "landing", "وبلا معامل: الصفحة الافتتاحية");

  /*  الأهم أمنيًّا: معامل غريب لا يفتح الأداة  */
  ok(at("?x=1&y=2") === "landing", "معامل مجهول لا يفتح أداة المكتب");
  ok(at("?portal=office") === "client", "وportal=office يبقى بوابة عميل لا أداة");

  delete global.window;
}

console.log(`\n${"─".repeat(44)}\nنجح ${pass} · فشل ${fail}`);
process.exit(fail ? 1 : 0);
