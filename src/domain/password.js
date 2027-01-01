/* ════════════════════════════════════════════════════════════════════════
   قاعدة كلمة السر — في مكان واحد

   الشرط نفسه يُفحص في ثلاثة مواضع: شاشة العميل، وشاشة المكتب، والخادم.
   لو كُتب ثلاث مرات لاختلفت الثلاثة يومًا: يقبل موضعٌ ما يرفضه آخر،
   فيرى المستخدم زرًّا يعمل ثم رسالة رفض بعده. فكتبناه هنا مرة واحدة
   للشاشتين، والخادم يعيد فحصه لأن من ينادي الدالة مباشرة لا يمرّ بشاشة.
   ══════════════════════════════════════════════════════════════════════ */

export const MIN_PASSWORD = 8;

/*  يُرجع سببًا لا صحًّا وخطأً فقط: الشاشة تحتاج أن تقول للمستخدم
    ما الناقص بالضبط، لا أن تُطفئ الزر صامتة.  */
export function passwordCheck(oldPw, newPw, again) {
  const o = String(oldPw ?? "");
  const n = String(newPw ?? "");
  const a = String(again ?? "");
  if (!o) return { ok: false, code: "noOld" };
  if (n.trim().length < MIN_PASSWORD) return { ok: false, code: "short" };
  if (n !== a) return { ok: false, code: "mismatch" };
  /*  المقارنة بعد التشذيب لأنّ الخادم يشذّب قبلها —
      ولو اختلفا لقَبِل الزرُّ ما يرفضه الخادم بعده.  */
  if (n.trim() === o.trim()) return { ok: false, code: "same" };
  return { ok: true, code: "ok" };
}

/*  متى نُظهر التنبيه؟ لا نصرخ في وجه من لم يكتب بعد —
    التنبيه يظهر بعد أن يبدأ الكتابة فعلًا.  */
export const showShort    = (newPw) => String(newPw ?? "").length > 0 &&
                                       String(newPw ?? "").trim().length < MIN_PASSWORD;
export const showMismatch = (newPw, again) => String(again ?? "").length > 0 &&
                                              String(newPw ?? "") !== String(again ?? "");
