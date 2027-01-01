/* ════════════════════════════════════════════════════════════════════════
   هل هذه نسخة احتياطية حقيقية؟

   النسخة الكاذبة أسوأ من غيابها: من لا نسخة له يحتاط، ومن معه ملف
   فارغ يطمئنّ. وكان هذا يقع فعلًا — تنقطع الشبكة لحظةً فتُقرأ صفر
   سجلات، ويُكتب الملف، وتظهر رسالة «تم التصدير».

   القاعدة هنا لا في الشاشة، لتُختبَر بلا متصفّح ولتبقى واحدة مهما
   تعدّدت المواضع التي تستدعيها.
   ══════════════════════════════════════════════════════════════════════ */

/*  يُرجع سببًا لا صحًّا وخطأً، لأن الشاشة تحتاج أن تقول ما الخلل.

    clientCount هو ما تعرضه الشاشة الآن — وهو الشاهد: إن كان على
    الشاشة عملاء ولم يخرج منهم شيء، فالقراءة فشلت ولو لم تُعلن فشلها. */
export function backupCheck(entries, clientCount = 0) {
  const rows = Array.isArray(entries) ? entries : [];
  const projects = rows.filter(([k]) => String(k ?? "").startsWith("client:")).length;
  const records = rows.length;

  if (records === 0) {
    return clientCount > 0
      ? { ok: false, code: "emptyButHasClients", projects, records }
      : { ok: false, code: "nothingYet", projects, records };
  }
  if (clientCount > 0 && projects === 0) {
    return { ok: false, code: "noProjects", projects, records };
  }
  return { ok: true, code: "ok", projects, records };
}

export const BACKUP_MESSAGE = {
  emptyButHasClients: "لم تُقرأ أي بيانات رغم وجود عملاء — لم يُكتب ملف. تحقّق من الاتصال وأعد المحاولة.",
  nothingYet:         "لا توجد بيانات لحفظها بعد.",
  noProjects:         "النسخة لا تحوي أي مشروع رغم وجودها على الشاشة — لم يُكتب ملف.",
};

/*  ما يُقال بعد النجاح: عدد يراه المكتب، لا وعد يُصدّقه. */
export const backupDone = (r) => `حُفظت النسخة — ${r.projects} مشروعًا و${r.records} سجلًا`;

/* ════════════════════════════════════════════════════════════════════════
   وهل هذا الملف نسخةٌ لهذا البرنامج أصلًا؟

   كان الاستيراد يقبل أيّ ملف JSON فيه حقل entries مصفوفة — وهذا شرطٌ
   يصدُق على ملفات كثيرة لا علاقة لها بالمكتب. واستيرادُ ملفٍ غريب
   يكتب فوق البيانات القائمة، ولا تراجُع بعده.

   فنتحقّق من توقيع البرنامج نفسه قبل أن نكتب حرفًا واحدًا.
   ══════════════════════════════════════════════════════════════════════ */
export function readBackupFile(payload) {
  if (!payload || typeof payload !== "object") return { ok: false, code: "notJson" };
  if (payload.app !== "boq_office_db") return { ok: false, code: "foreignFile" };
  if (!Array.isArray(payload.entries)) return { ok: false, code: "noEntries" };
  if (payload.entries.length === 0) return { ok: false, code: "emptyFile" };

  /*  كل سجل يجب أن يكون زوجًا مفتاحُه نصّ — وإلّا فالملف تالف لا ناقص. */
  const bad = payload.entries.findIndex(
    (e) => !Array.isArray(e) || e.length < 2 || typeof e[0] !== "string" || !e[0]
  );
  if (bad !== -1) return { ok: false, code: "corrupt", at: bad + 1 };

  const projects = payload.entries.filter(([k]) => k.startsWith("client:")).length;
  return { ok: true, code: "ok", entries: payload.entries, projects,
           records: payload.entries.length, exportedAt: payload.exportedAt || "" };
}

export const RESTORE_MESSAGE = {
  notJson:     "هذا ليس ملفًا صالحًا.",
  foreignFile: "هذا الملف ليس نسخة احتياطية من هذا البرنامج — لم يُستورد شيء.",
  noEntries:   "الملف لا يحوي سجلات.",
  emptyFile:   "الملف نسخة فارغة — لا شيء لاستيراده.",
  corrupt:     "الملف تالف: سجلّ غير مفهوم.",
};

/*  بعد الكتابة: كم نجح وكم فشل؟ الرسالة تتبع الواقع لا النيّة. */
export function restoreOutcome(written, failed, projects) {
  if (failed > 0 && written === 0)
    return { ok: false, text: `تعذّرت كتابة أيّ سجل (${failed}). تحقّق من الاتصال — لم يتغيّر شيء.` };
  if (failed > 0)
    return { ok: false, text: `كُتب ${written} سجلًا وفشل ${failed}. النسخة غير مكتملة — أعد المحاولة قبل الاعتماد عليها.` };
  return { ok: true, text: `تمّ الاستيراد — ${projects} مشروعًا و${written} سجلًا` };
}
