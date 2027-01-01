/* ════════════════════════════════════════════════════════════════════════
   المُرسِل — كيف يتحوّل بندٌ في الطابور إلى بيانات في المشروع

   الطابور لا يعرف ما معنى «مصروف» ولا أين يُكتب، وهذا مقصود: قاعدةٌ
   تعرف كل شيء لا تُختبر. هنا وحده يُعرف الطريق.

   وقاعدة واحدة تحكم كل ما هنا: الكتابة تُقرأ أولًا ثم تُكتب كاملة.
   المشروع سجلّ واحد في kv، فلو كتبنا من نسخة قديمة في الذاكرة ضاع
   ما سجّله المكتب على الكمبيوتر في نفس الدقيقة. فنقرأ السجلّ لحظة
   الكتابة، ونضيف إليه، ونحفظه — فلا يُمحى عمل أحد.
   ══════════════════════════════════════════════════════════════════════ */

import { storageGet, storageSet } from "./storage.js";
import { uploadPhoto, photosAvailable } from "./photos.js";

const key = (clientId) => `client:${clientId}`;

/*  معرّف ثابت مشتقّ من بند الطابور نفسه.

    لماذا لا معرّف جديد عند الإرسال؟ لأن الإرسال قد يُعاد: نجح الرفع
    ثم انقطعت الشبكة قبل أن يُحذف البند، فيُرسل ثانية. بمعرّف جديد
    يظهر المصروف مرّتين في كشف المقاول — وتكرار مصروف خطأٌ يُكلّف مالًا.
    وبالمعرّف المشتقّ يحلّ الثاني محلّ الأول فلا يتضاعف شيء.  */
const idFor = (item) => `site_${item.id}`;

async function patchClient(clientId, fn) {
  const c = await storageGet(key(clientId), null);
  if (!c) throw new Error("المشروع لم يعد موجودًا");
  const next = fn(c);
  await storageSet(key(clientId), next);
  return next;
}

/*  إدراج لا يتكرّر: إن وُجد سجلّ بنفس المعرّف استُبدل، وإلّا أُضيف. */
function upsert(list, row) {
  const arr = Array.isArray(list) ? list : [];
  const i = arr.findIndex(x => x && x.id === row.id);
  if (i === -1) return [...arr, row];
  const out = [...arr]; out[i] = { ...out[i], ...row }; return out;
}

async function sendExpense(item) {
  const { amount, note, phase, date, bill } = item.payload;
  let billPhoto = null;
  if (bill && photosAvailable()) {
    /*  صورة الفاتورة لا تمنع تسجيل المصروف: لو أخفق رفعها يُسجَّل
        المبلغ ويبقى بلا صورة. رقمٌ بلا صورة أنفع من لا رقم.  */
    try { billPhoto = (await uploadPhoto(item.clientId, `bill_${item.id}`, bill)).path; }
    catch { billPhoto = null; }
  }
  await patchClient(item.clientId, (c) => ({
    ...c,
    expenses: upsert(c.expenses, {
      id: idFor(item), amount: Number(amount) || 0,
      note: note || "", phase: phase || "", date: date || item.at.slice(0, 10),
      kind: "materials", source: "site", billPhoto,
    }),
  }));
  return true;
}

async function sendVisit(item) {
  const { percent, note, date } = item.payload;
  await patchClient(item.clientId, (c) => ({
    ...c,
    visits: upsert(c.visits, {
      id: idFor(item), percent: Number(percent) || 0,
      note: note || "", date: date || item.at.slice(0, 10),
      createdAt: item.at, source: "site",
    }),
  }));
  return true;
}

async function sendPhoto(item) {
  /*  الصور وحدها تحتاج الخادم فعلًا — وما عداها يُكتب محليًّا.
      فلو كان المكتب في الوضع المحلي، تبقى الصور في الطابور ولا
      تُعلَن كاذبةً أنها رُفعت. */
  if (!photosAvailable()) return false;
  const { files, phase, date } = item.payload;
  const visitId = `site_${item.id}`;
  const paths = [];
  for (const f of files || []) paths.push((await uploadPhoto(item.clientId, visitId, f)).path);
  if (!paths.length) return false;
  await patchClient(item.clientId, (c) => ({
    ...c,
    sitePhotos: upsert(c.sitePhotos, {
      id: idFor(item), paths, phase: phase || "",
      date: date || item.at.slice(0, 10), source: "site",
    }),
  }));
  return true;
}

export async function sendQueueItem(item) {
  if (item.kind === "expense") return sendExpense(item);
  if (item.kind === "visit")   return sendVisit(item);
  if (item.kind === "photo")   return sendPhoto(item);
  return false;
}
