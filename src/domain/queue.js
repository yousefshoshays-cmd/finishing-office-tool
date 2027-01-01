/* ════════════════════════════════════════════════════════════════════════
   طابور الانتظار — ما يُسجَّل في الموقع لا يضيع لأن الشبكة غابت

   شقّة تحت التشطيب كثيرًا ما تكون بلا تغطية: طابق ثالث، جدران خرسانة،
   وراوتر لم يُركَّب بعد. والمهندس يصوّر ويسجّل مصروفًا ثم يرى «تعذّر
   الحفظ»، فيؤجّل إلى المساء — ونصف ما يُؤجَّل يُنسى، ونصف ما يُكتب من
   الذاكرة يُكتب خطأً.

   فالقاعدة هنا: التسجيل ينجح دائمًا على الجهاز، والرفع يأتي لاحقًا
   وحده. والمهندس يرى عددًا صريحًا — «٣ بانتظار الشبكة» — لا وعدًا
   صامتًا؛ فما لا يُرى لا يُوثق به.

   وهذا الملف يحمل القاعدة وحدها: لا تخزين ولا شبكة ولا React.
   يأخذ طابورًا ويُعيد طابورًا، فيُختبر بلا متصفّح ولا خادم.
   ══════════════════════════════════════════════════════════════════════ */

export const QUEUE_KEY = "queue:pending";

/*  كم مرّة نعيد المحاولة قبل أن نتوقّف ونطلب تدخّل المكتب؟

    المحاولة اللانهائية ليست صبرًا بل عمًى: بند يفشل لسبب دائم (صورة
    أكبر من الحدّ، مشروع حُذف) سيفشل ألف مرّة، ويظلّ العدّاد يقول
    «بانتظار الشبكة» والشبكة سليمة. فبعد هذا الحدّ يُقال: هذا عالق،
    وهذا سببه.  */
export const MAX_TRIES = 5;

export const KINDS = ["photo", "expense", "visit"];

/*  بند جديد. المعرّف من الوقت والعشوائية معًا: الوقت وحده يتكرّر حين
    يُضغط زرّان في نفس الميلي ثانية، وهو يقع مع الضغط المزدوج.  */
export function makeItem(kind, clientId, payload, now = Date.now()) {
  if (!KINDS.includes(kind)) throw new Error(`نوع غير معروف: ${kind}`);
  if (!clientId) throw new Error("بند بلا مشروع");
  return {
    id: `q${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    kind,
    clientId,
    payload,
    at: new Date(now).toISOString(),
    tries: 0,
    lastError: "",
  };
}

export const enqueue = (queue, item) => [...(queue || []), item];

/*  ما زال يُحاوَل، وما توقّف.
    الفصل مقصود: العدد الذي يراه المهندس هو المنتظر فقط — وإلّا بقي
    رقمٌ لا ينقص أبدًا، فيتعوّد عليه ويكفّ عن النظر إليه. */
export const pending = (q) => (q || []).filter(i => i.tries < MAX_TRIES);
export const stuck   = (q) => (q || []).filter(i => i.tries >= MAX_TRIES);

export function counts(queue) {
  const q = queue || [];
  const p = pending(q), s = stuck(q);
  return {
    pending: p.length,
    stuck: s.length,
    photos:   p.filter(i => i.kind === "photo").length,
    expenses: p.filter(i => i.kind === "expense").length,
    visits:   p.filter(i => i.kind === "visit").length,
  };
}

/*  جملة عربية صحيحة العدد — لا «3 صورة» ولا «صور 3».
    التفصيل هنا ليس تأنّقًا: رسالة ركيكة تُقرأ كأنها عطل.  */
export function arabicCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

export function queueLabel(queue) {
  const c = counts(queue);
  if (!c.pending && !c.stuck) return "";
  const parts = [];
  if (c.photos)   parts.push(arabicCount(c.photos,   "صورة",  "صورتان",  "صور",      "صورة"));
  if (c.expenses) parts.push(arabicCount(c.expenses, "مصروف", "مصروفان", "مصروفات",  "مصروفًا"));
  if (c.visits)   parts.push(arabicCount(c.visits,   "زيارة", "زيارتان", "زيارات",   "زيارة"));
  let s = parts.length ? `${parts.join(" و")} بانتظار الشبكة` : "";
  if (c.stuck) s += `${s ? " · " : ""}${c.stuck} بند متعثّر — يحتاج مراجعة`;
  return s;
}

/*  نتيجة محاولة واحدة على بند واحد. لا ترمي: الفشل حالة لا استثناء،
    لأن انقطاع الشبكة هو الوضع المتوقّع هنا لا الطارئ. */
export function afterAttempt(item, ok, error = "") {
  if (ok) return null;                       // null = يُحذف من الطابور
  return { ...item, tries: item.tries + 1, lastError: String(error || "").slice(0, 200) };
}

/*  تمرير الطابور كلّه على مُرسِل.

    send(item) → true/false. نمرّ على المنتظر وحده، بالترتيب، ونُبقي
    ما فشل. والترتيب مقصود: مصروف سُجّل قبل آخر يجب أن يصل قبله، وإلّا
    بدا الكشف مضطربًا بلا سبب ظاهر.  */
export async function flush(queue, send) {
  const out = [];
  let sent = 0, failed = 0;
  for (const item of queue || []) {
    if (item.tries >= MAX_TRIES) { out.push(item); continue; }
    let ok = false, err = "";
    try { ok = await send(item) !== false; }
    catch (e) { ok = false; err = e && e.message || String(e); }
    if (ok) { sent++; continue; }
    failed++;
    out.push(afterAttempt(item, false, err));
  }
  return { queue: out, sent, failed };
}

/*  العبارة بالإنجليزية.

    ولماذا دالة مستقلّة لا ترجمة بالاستبدال؟ لأن الجمع في العربية
    أربع صيغ (صورة · صورتان · صور · صورة) وفي الإنجليزية صيغتان.
    فالعبارة تُبنى في كل لغة بقواعدها، لا تُترجم كلمةً كلمة — وإلّا
    خرجت «3 صورة» أو «2 photos waiting» في موضع «2 photos».  */
export function queueLabelEn(queue) {
  const c = counts(queue);
  if (!c.pending && !c.stuck) return "";
  const p = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts = [];
  if (c.photos)   parts.push(p(c.photos, "photo"));
  if (c.expenses) parts.push(p(c.expenses, "expense"));
  if (c.visits)   parts.push(p(c.visits, "visit"));
  let s = parts.length ? `${parts.join(" and ")} waiting for the network` : "";
  if (c.stuck) s += `${s ? " \u00b7 " : ""}${c.stuck} stuck — needs review`;
  return s;
}
