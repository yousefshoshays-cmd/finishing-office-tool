/* ════════════════════════════════════════════════════════════════════════
   سجلّ الأعطال

   شاشة «حدث خطأ غير متوقع» كانت تكتب في سجل المتصفّح — وهو مكان لا
   يفتحه أحد. فالعطل يقع عند العميل، ويغلق هو الصفحة، ولا يصل خبره
   إلى المكتب أبدًا. وما لا يُعرَف لا يُصلَح.

   هنا يُسجَّل كل انهيار على الجهاز نفسه: لا خادم، ولا إنترنت، ولا
   طرف ثالث يرى بيانات عملائك. ثم يظهر في «حالة النظام» عند المكتب،
   ويظهر للعميل زرّ ينسخ نصًّا يرسله لك.

   ولماذا على الجهاز لا على الخادم؟ لأن الانهيار كثيرًا ما يقع قبل أن
   يقوم الاتصال أصلًا — وسجلّ يحتاج شبكةً ليُكتب لا يلتقط أسوأ الحالات.
   ══════════════════════════════════════════════════════════════════════ */

const KEY = "boq_crashes";
const KEEP = 20;          // يكفي للتشخيص ولا يُتخم التخزين

/*  نصّ قصير من الخطأ: رسالته وأول ثلاثة أسطر من أثره.
    الأثر كاملًا قد يبلغ آلاف الحروف ولا يزيد التشخيص شيئًا. */
function briefOf(error) {
  const msg = String(error?.message || error || "خطأ غير معروف");
  const stack = String(error?.stack || "").split("\n").slice(1, 4)
    .map(l => l.trim()).filter(Boolean).join(" ← ");
  return { msg: msg.slice(0, 300), stack: stack.slice(0, 500) };
}

export function recordCrash(error, where = "") {
  try {
    const list = readCrashes();
    const { msg, stack } = briefOf(error);

    /*  الانهيار المتكرّر يتكرّر بسرعة: عشرات المرات في ثوانٍ أحيانًا.
        فنَعُدّه مرة ونرفع عدّاده، وإلّا امتلأ السجل بعطل واحد. */
    const last = list[0];
    if (last && last.msg === msg && last.where === where) {
      last.count = (last.count || 1) + 1;
      last.at = new Date().toISOString();
      write(list);
      return last;
    }

    const entry = {
      at: new Date().toISOString(),
      where: String(where || "").slice(0, 60),
      msg, stack, count: 1,
      version: (typeof window !== "undefined" && window.__APP_VERSION__) || "",
    };
    write([entry, ...list].slice(0, KEEP));
    return entry;
  } catch {
    return null;   /* التخزين قد يكون معطّلًا — لا يُسقط التسجيلُ الصفحةَ */
  }
}

export function readCrashes() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function clearCrashes() {
  try { localStorage.removeItem(KEY); } catch {}
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {}
}

/*  نصّ يُنسخ ويُرسل للمكتب — مقروء بالعين، بلا أقواس ولا رموز. */
export function crashReport(list = readCrashes()) {
  if (!list.length) return "لا أعطال مسجّلة.";
  return list.map((c, i) =>
    `${i + 1}) ${c.at.slice(0, 16).replace("T", " ")}`
    + (c.count > 1 ? ` (تكرّر ${c.count} مرات)` : "")
    + (c.where ? `\n   الشاشة: ${c.where}` : "")
    + `\n   الخطأ: ${c.msg}`
    + (c.stack ? `\n   الموضع: ${c.stack}` : "")
  ).join("\n\n");
}

/*  الأعطال التي لا يلتقطها حاجز React: وعدٌ مرفوض، أو خطأ خارج الشجرة. */
export function watchGlobalErrors() {
  if (typeof window === "undefined" || window.__crashWatch) return;
  window.__crashWatch = true;
  window.addEventListener("error", (e) => recordCrash(e?.error || e?.message, "نافذة"));
  window.addEventListener("unhandledrejection", (e) => recordCrash(e?.reason, "وعد مرفوض"));
}
