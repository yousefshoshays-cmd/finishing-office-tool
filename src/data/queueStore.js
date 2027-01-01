/* ════════════════════════════════════════════════════════════════════════
   الطابور على الجهاز — الجسر بين القاعدة والواقع

   القاعدة في domain/queue.js بلا تخزين ولا شبكة. هنا نصلها بالاثنين:
   نحفظ الطابور في IndexedDB (لا localStorage)، لأن IndexedDB يقبل
   الصور نفسها كـ Blob — وlocalStorage لا يقبل إلا نصًّا، فيحتاج تحويل
   الصورة إلى base64، وهو يُضخّمها الثلث ويصطدم بحدّ الخمسة ميجابايت
   من أول صورتين. والصور هي أكثر ما ينتظر الشبكة.

   ولماذا تخزين محليّ دائمًا، حتى في وضع المزامنة؟ لأن الطابور هو ما
   يحمي من غياب الخادم — فلا يصحّ أن يحتاج الخادمَ ليُقرأ.
   ══════════════════════════════════════════════════════════════════════ */

import { localGet, localSet } from "./storage.js";
import { QUEUE_KEY, enqueue, flush, counts, queueLabel, makeItem } from "../domain/queue.js";

export async function readQueue() {
  const q = await localGet(QUEUE_KEY, []);
  return Array.isArray(q) ? q : [];
}

export async function writeQueue(q) {
  await localSet(QUEUE_KEY, Array.isArray(q) ? q : []);
  notify();
  return q;
}

/*  التسجيل. يُرجع الطابور بعد الإضافة ليُحدَّث العدّاد فورًا —
    فالمهندس يحتاج أن يرى أثر ضغطته في نفس اللحظة، لا بعد دورة. */
export async function queueAdd(kind, clientId, payload) {
  const q = enqueue(await readQueue(), makeItem(kind, clientId, payload));
  await writeQueue(q);
  return q;
}

export async function queueCounts() { return counts(await readQueue()); }
export async function queueText()   { return queueLabel(await readQueue()); }

/*  تفريغ الطابور. send(item) → true/false.

    قفلٌ بسيط يمنع تشغيلين متوازيين: عودة الشبكة قد تُطلق الحدث
    مرتين، وبلا قفل تُرفع الصورة مرّتين ويظهر المصروف مرّتين في
    الكشف — وتكرارُ مصروفٍ في حساب مقاول خطأٌ يُكلّف مالًا. */
let running = false;
export async function queueFlush(send) {
  if (running) return { skipped: true, sent: 0, failed: 0 };
  running = true;
  try {
    const before = await readQueue();
    if (!before.length) return { sent: 0, failed: 0 };
    const r = await flush(before, send);
    await writeQueue(r.queue);
    return { sent: r.sent, failed: r.failed };
  } finally {
    running = false;
  }
}

/*  من يريد أن يعرف أن العدّاد تغيّر — الشاشة تسمع ولا تسأل كل ثانية. */
const listeners = new Set();
export function onQueueChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { for (const fn of listeners) { try { fn(); } catch { /* مستمع واحد لا يُسقط البقية */ } } }

/*  هل نحن على الشبكة؟ navigator.onLine يكذب أحيانًا (شبكة بلا إنترنت)،
    فنعامله كمؤشّر لا كحقيقة: نحاول الرفع، والفشل يُعيد البند للطابور. */
export const looksOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/*  يُستدعى مرّة: يُفرّغ عند عودة الشبكة وعند فتح الصفحة. */
export function autoFlush(send) {
  if (typeof window === "undefined" || window.__queueWatch) return () => {};
  window.__queueWatch = true;
  const run = () => { if (looksOnline()) queueFlush(send); };
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) run(); });
  run();
  return () => window.removeEventListener("online", run);
}
