/* ════════════════════════════════════════════════════════════════════════
   عامل الخدمة — الأداة تفتح بلا إنترنت

   بلا هذا الملف لا تفتح الصفحة أصلًا في شقّة بلا تغطية: المتصفّح يطلب
   index.html من الخادم فيُخفق، فلا يرى المهندس شيئًا — ولا ينفعه أن
   بياناته محفوظة على الجهاز إن كان لا يستطيع فتح الشاشة ليراها.

   السياسة: الشبكة أولًا ثم المخزون.
     • تُجرَّب الشبكة دائمًا، فيرى المستخدم أحدث نسخة حين يكون موصولًا —
       وهذا يمنع مشكلة «رفعتُ تحديثًا ولا يظهر عنده».
     • وإن أخفقت، يُقدَّم آخر ما خُزّن — فتفتح الشاشة بلا إنترنت.

   ولماذا لا المخزون أولًا وهو أسرع؟ لأن الموقع يُحدَّث من المصدر عند كل
   رفعة، ونسخةٌ قديمة عالقة في هواتف الموقع أسوأ من ثانية انتظار.

   ولا نخزّن إلا ملفات الموقع نفسها: لا طلبات الخادم ولا الصور الموقّعة.
   تخزين ردّ من قاعدة البيانات يعني عرض رصيد قديم على أنه الحالي — ورقمٌ
   مالي قديم يُعرض كأنه جديد أسوأ من لا رقم.
   ══════════════════════════════════════════════════════════════════════ */

const CACHE = "boq-shell-v1";

/*  ما يُخزَّن مسبقًا: الهيكل وحده. الحزم المقسّمة (assets/*.js) تُخزَّن
    وقت طلبها، لأن أسماءها تحمل بصمة تتغيّر مع كل بناء فلا تُكتب هنا. */
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./assets/main.js",
];

self.addEventListener("install", (e) => {
  /*  addAll تُخفق كلّها إن أخفق ملف واحد — وملف مفقود يجب ألّا يمنع
      تخزين الباقي. فنضيف كلًّا على حدة ونتجاوز ما يُخفق. */
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;     // الخادم والصور: لا تُخزَّن

  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      /*  لا نخزّن إلا ردًّا سليمًا: تخزين صفحة خطأ ٤٠٤ يعني تقديمها
          بلا إنترنت كأنها الصفحة الصحيحة.  */
      if (res && res.ok) {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch {
      const hit = await caches.match(req);
      if (hit) return hit;
      /*  تنقّل بلا شبكة وبلا نسخة لهذا المسار: نُقدّم الهيكل.
          المسارات هنا فروق في ?query لا في المسار، فـ index.html يكفي. */
      if (req.mode === "navigate") {
        const shell = await caches.match("./index.html");
        if (shell) return shell;
      }
      throw new Error("offline");
    }
  })());
});
