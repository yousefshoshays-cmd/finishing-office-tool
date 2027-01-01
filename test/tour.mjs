/* ════════════════════════════════════════════════════════════════════════
   الجولة — يفتح الأداة في متصفّح حقيقي ويمرّ على كل تبويب

   لماذا هذا الاختبار موجود؟ لأن تقسيم App.jsx أخرج `class ErrorBoundary`
   مع المكوّن الذي يسبقه. فبُني التطبيق بلا خطأ واحد، ومرّت ٦١٩ اختبارًا
   كلّها خضراء — ثم انهار عند أول فتح: «ErrorBoundary is not defined».

   والسبب أن اختبارات العرض تستورد المكوّنات مباشرةً، فلا تمرّ بالغلاف
   الذي يركّبها. فما من اختبارٍ كان يفتح الأداة كما يفتحها صاحبها.

   وهذا يفتحها: يسجّل الدخول، ينشئ مشروعًا، ويضغط كل تبويب، ويرصد كل
   خطأٍ في الصفحة. بطيء (ثوانٍ لا أجزاء منها) فلا يُشغَّل مع كل تعديل —
   بل قبل كل رفعة، وبعد كل نقل شيفرة من ملفٍ إلى ملف.
   ══════════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";

/*  المتصفّح قد لا يكون موجودًا — وهذا ليس فشلًا.

    خادم البناء لا متصفّح عليه، والجولة جزء من test:all. فلو رمت هنا
    لأسقطت البناء كلّه بسبب أداةٍ غائبة لا بسبب عطلٍ في الأداة —
    وهذا بالضبط ما فعلتْه أوّل مرّة رُفعت فيها.

    فالآن: إن وُجد متصفّح جالت، وإلّا أعلنت التخطّي وخرجت بنجاح.
    والمحلّي هو موضعها: هناك تُكتَب الشيفرة وهناك تُكتشف الانهيارات.  */
let chromium = null;
for (const where of ["/opt/npm-tools/node_modules/playwright/index.js", "playwright"]) {
  try { chromium = (await import(where)).default.chromium; break; } catch { /* نجرّب التالي */ }
}
if (!chromium) {
  console.log("⏭  الجولة تحتاج متصفّحًا (playwright) — غير موجود هنا، فتُخطّى.");
  console.log("    وهي تعمل على جهاز التطوير، حيث تُكتشف الانهيارات قبل الرفع.");
  process.exit(0);
}

const PORT = 8137;
let pass = 0, fail = 0;
const ok = (d, c) => { c ? pass++ : fail++; console.log(`${c ? "✅" : "❌"} ${d}`); };

const srv = spawn("python3", ["-m", "http.server", String(PORT)], { stdio: "ignore" });
await new Promise(r => setTimeout(r, 1200));

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on("pageerror", e => errors.push(String(e.message).slice(0, 120)));

try {
  await page.addInitScript(() => localStorage.setItem("boq_cloud_config", JSON.stringify({ disabled: true })));
  await page.goto(`http://127.0.0.1:${PORT}/?office=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  const body = () => page.evaluate(() => document.body.innerText);
  const broken = (t) => /تعذّر عرض|حدث خطأ غير متوقع|Something went wrong|is not defined/.test(t);

  /*  لو انهار أوّل مشهد، تُعلن الجولة السبب وتقف.

      ولولا ذلك لمضت تنتظر حقلًا لن يظهر ثلاثين ثانية، ثم خرجت
      بانتظارٍ منتهٍ لا يقول شيئًا — وهذا ما جرى أوّل مرّة جرّبتُها. */
  const first = await body();
  const firstOk = !broken(first);
  ok("الأداة تفتح بلا انهيار", firstOk);
  if (!firstOk) {
    console.log("\n   ما ظهر على الشاشة:");
    for (const l of first.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 4))
      console.log("     " + l.slice(0, 90));
    if (errors.length) console.log("   الخطأ: " + errors[0]);
    await browser.close(); srv.kill();
    console.log(`\n${"─".repeat(40)}\nنجح ${pass} · فشل ${fail}`);
    process.exit(1);
  }

  await page.locator("input:visible").first().fill("يوسف");
  await page.locator("button", { hasText: "بدء استخدام النظام" }).first().click();
  await page.waitForTimeout(2500);
  ok("الدخول يمرّ", !broken(await body()));

  const tab = async (label) => {
    const el = page.locator("button", { hasText: new RegExp("^\\s*" + label) }).first();
    if (!(await el.count())) return null;
    await el.click({ timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(1400);
    return await body();
  };

  /*  تبويبات «إدارة المكتب» لا تظهر إلا داخل قسمها — فيُفتح القسم أوّلًا.
      وهذا نفسه وجدناه بالجولة: كنتُ أبحث عن «لوحة التحكم» واسمها
      «لوحة المتابعة».  */
  for (const name of ["العملاء", "المقاولون", "إدارة المكتب", "لوحة المتابعة", "دفتر الأسعار", "الإعدادات"]) {
    const t = await tab(name);
    ok(`تبويب «${name}» يفتح`, t !== null && !broken(t));
  }

  await tab("العملاء");
  await page.locator("button", { hasText: "عميل جديد" }).first().click().catch(() => {});
  await page.waitForTimeout(2500);
  ok("إنشاء مشروع جديد", !broken(await body()));

  for (const name of ["المقايسة", "التحصيل", "الصرف", "المالية", "الغرف"]) {
    const t = await tab(name);
    ok(`تبويب المشروع «${name}»`, t === null || !broken(t));
  }

  ok(`لا أخطاء في الصفحة${errors.length ? ": " + errors[0] : ""}`, errors.length === 0);
} finally {
  await browser.close();
  srv.kill();
}

console.log(`\n${"─".repeat(40)}\nنجح ${pass} · فشل ${fail}`);
process.exit(fail ? 1 : 0);
