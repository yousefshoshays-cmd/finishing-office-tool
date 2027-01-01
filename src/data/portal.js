import { createClient } from "@supabase/supabase-js";
import {
  getSupabase, getCloudConfig, withTimeout,
  DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY,
} from "./storage.js";

/* ════════════════════════════════════════════════════════════════════════
   بوابة العميل والمقاول
   ------------------------------------------------------------------------
   الفكرة: لا يسجّل العميل ولا المقاول نفسه أبدًا. المكتب يضغط زرًا،
   فيولّد الخادم اسم مستخدم وكلمة سر، ويسلّمهما المكتب بيده.

   كلمة السر لا تُخزَّن — يُخزَّن تجزيؤها فقط. لذلك تظهر مرة واحدة عند
   الإصدار، وبعدها لا سبيل لقراءتها، وإنما إعادة توليدها. هذا مقصود:
   كلمة سر يمكن استرجاعها ليست سرًا.

   الدخول يمرّ بدالة واحدة في قاعدة البيانات تُرجِع بيانات صاحب الحساب
   وحده. لا جلسة، ولا صلاحية على أي جدول — فلا يوجد ما يُوسَّع نطاقه
   من المتصفح مهما جرى العبث به.
   ══════════════════════════════════════════════════════════════════════ */

/*  زائر البوابة قد يفتح الرابط من جهاز لم يُضبط عليه المكتب قط،
    فلا توجد إعدادات في متصفحه — نرجع للإعدادات الافتراضية.  */
let _anon = null;
export function portalClient() {
  const existing = getSupabase();
  if (existing) return existing;
  const cfg = getCloudConfig() || {};
  const url = cfg.url || DEFAULT_SUPABASE_URL;
  const key = cfg.anonKey || DEFAULT_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!_anon) _anon = createClient(url, key);
  return _anon;
}

/*  ترجمة أخطاء الخادم.

    درس من خطأ سابق: كانت الرسالة المترجَمة تحلّ محلّ رسالة الخادم
    فتُخفيها — فيقرأ المكتب «شغّل الهجرة» وهو قد شغّلها فعلًا، ولا يبقى
    أمامه دليل. الآن الترجمة تُضاف ولا تُلغي: التفسير أولًا ثم النصّ
    الأصلي بين قوسين، فيبقى ما يُرسَل للفحص.  */
function rpcError(error) {
  const msg = String(error?.message || "");
  const raw = msg ? ` (${msg})` : "";
  const low = msg.toLowerCase();

  if (msg.includes("غير صحيحة")) return "اسم المستخدم أو كلمة السر غير صحيحة";
  if (low.includes("failed to fetch")) return "تعذّر الاتصال — تحقّق من الإنترنت";

  /* الدالة غير موجودة، أو موجودة والخادم لم يحدّث فهرسه بعد.
     الثانية شائعة في Supabase بعد تشغيل الهجرة مباشرة، وعلاجها
     سطر واحد: notify pgrst, 'reload schema'; */
  if (low.includes("does not exist") || low.includes("schema cache") || low.includes("pgrst202")) {
    return "الخادم لا يجد دالة البوابة — إمّا أن الهجرة لم تُشغَّل في هذا المشروع، "
         + "أو شُغّلت ولم يُحدَّث فهرس الخادم بعد. الحل: شغّل في SQL Editor: "
         + "notify pgrst, 'reload schema';" + raw;
  }
  if (low.includes("permission denied") || low.includes("not authorized")) {
    return "لا تملك صلاحية إصدار الحسابات — لمالك المكتب أو مدير المشاريع فقط" + raw;
  }
  return msg || "حدث خطأ غير متوقع";
}

/* ───────── ما يستدعيه المكتب ───────── */

export async function issueClientAccount(clientId, clientName) {
  const sb = getSupabase();
  if (!sb) throw new Error("إصدار الحسابات يحتاج تفعيل المزامنة السحابية");
  const { data, error } = await withTimeout(
    sb.rpc("issue_client_account", { p_client_key: `client:${clientId}`, p_client_name: clientName || "" }), 15000);
  if (error) throw new Error(rpcError(error));
  const row = Array.isArray(data) ? data[0] : data;
  return { username: row?.out_username, password: row?.out_password };
}

export async function resetClientPassword(clientId) {
  const sb = getSupabase();
  if (!sb) throw new Error("يحتاج تفعيل المزامنة السحابية");
  const { data, error } = await withTimeout(
    sb.rpc("reset_client_password", { p_client_key: `client:${clientId}` }), 15000);
  if (error) throw new Error(rpcError(error));
  const row = Array.isArray(data) ? data[0] : data;
  return { username: row?.out_username, password: row?.out_password };
}

export async function revokeClientAccount(clientId) {
  const sb = getSupabase();
  if (!sb) throw new Error("يحتاج تفعيل المزامنة السحابية");
  const { error } = await withTimeout(
    sb.rpc("revoke_client_account", { p_client_key: `client:${clientId}` }), 15000);
  if (error) throw new Error(rpcError(error));
  return true;
}

export async function issueContractorAccount(name) {
  const sb = getSupabase();
  if (!sb) throw new Error("إصدار الحسابات يحتاج تفعيل المزامنة السحابية");
  const { data, error } = await withTimeout(
    sb.rpc("issue_contractor_account", { p_name: name }), 15000);
  if (error) throw new Error(rpcError(error));
  const row = Array.isArray(data) ? data[0] : data;
  return { username: row?.out_username, password: row?.out_password };
}

/*  الحسابات المُصدَرة — بلا كلمات سر، فهي غير موجودة أصلًا  */
export async function listPortalAccounts() {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await withTimeout(sb.rpc("my_portal_accounts"), 15000);
  if (error) return [];
  return data || [];
}

/* ───────── ما يستدعيه العميل أو المقاول ───────── */

export async function portalLogin(username, password) {
  const sb = portalClient();
  if (!sb) throw new Error("تعذّر الاتصال بالخادم");
  const { data, error } = await withTimeout(
    sb.rpc("portal_login", { p_username: username, p_password: password }), 20000);
  if (error) throw new Error(rpcError(error));
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("اسم المستخدم أو كلمة السر غير صحيحة");
  return {
    kind: row.out_kind || "client",
    key: row.out_key,
    name: row.out_name,
    orgName: row.out_org_name,
    payload: row.out_payload,
  };
}

/*  تغيير كلمة السر — يفعله صاحب الحساب بنفسه.

    الدالة في الخادم تُرجع نصًّا لا خطأ، لأن رفع الخطأ هناك يمحو سطر
    تسجيل المحاولة الفاشلة فيبطل حدّ المحاولات. الاصطلاح: ما بدأ بـ ✅
    نجاح، وما سواه رسالة نعرضها كما هي.  */
export async function changePortalPassword(username, oldPassword, newPassword) {
  const sb = portalClient();
  if (!sb) throw new Error("تعذّر الاتصال بالخادم");
  const { data, error } = await withTimeout(
    sb.rpc("portal_change_password", {
      p_username: String(username || "").trim(),
      p_old: oldPassword,
      p_new: newPassword,
    }), 20000);
  if (error) throw new Error(rpcError(error));
  const msg = String(Array.isArray(data) ? data[0] : data || "");
  if (!msg.startsWith("✅")) throw new Error(msg || "تعذّر تغيير كلمة السر");
  return msg;
}

/*  اختيار العميل لطراز التصميم.

    يُرسَل اسم المستخدم وكلمة السر مع كل نداء لأن البوابة بلا حالة على
    الخادم: لا جلسة تُحفظ، وكل إجراء يُعيد التوثيق بنفسه. وهذا أضيق
    بابًا من جلسة مفتوحة، وهو نفس ما يفعله تغيير كلمة السر.  */
export async function setPortalStyle(username, password, styleId, note = "") {
  const sb = portalClient();
  if (!sb) throw new Error("تعذّر الاتصال بالخادم");
  const { data, error } = await withTimeout(
    sb.rpc("portal_set_style", {
      p_username: String(username || "").trim(),
      p_password: password,
      p_style_id: styleId,
      p_note: String(note || "").slice(0, 500),
    }), 20000);
  if (error) {
    /*  الخادم الذي لم تُشغَّل عليه الهجرة بعد يقول «function does not
        exist» — وهي رسالة لا تعني شيئًا للمكتب. نترجمها إلى ما يفعله.  */
    const raw = String(error.message || "");
    if (/does not exist|schema cache|PGRST202/i.test(raw))
      throw new Error("هذه الميزة تحتاج تشغيل ملف الهجرة 019 على قاعدة البيانات مرّة واحدة.");
    throw new Error(rpcError(error));
  }
  return Array.isArray(data) ? data[0] : data;
}

/*  رابط البوابة الذي يُسلَّم لصاحب الحساب.
    نفس الموقع بمعامل واحد — لا نطاق جديد ولا استضافة إضافية. */
export function portalUrl(kind = "client", brand = {}) {
  if (typeof window === "undefined") return "";
  const { origin, pathname } = window.location;
  const base = `${origin}${pathname.replace(/index\.html$/, "")}`;
  const q = new URLSearchParams();
  q.set("portal", kind === "contractor" ? "contractor" : "client");
  /* هوية المكتب تُحمل في الرابط نفسه: صفحة الدخول تُفتح قبل أي تحقّق،
     فلا سبيل لقراءة إعدادات المكتب من قاعدة البيانات في تلك اللحظة. */
  if (brand.name) q.set("o", brand.name);
  if (brand.image) q.set("bg", brand.image);
  return `${base}?${q.toString()}`;
}

/* هوية المكتب على صفحة الدخول: من الرابط أولًا، ثم من آخر زيارة محفوظة
   في متصفح صاحب الحساب — فتظهر الهوية ولو نُسخ الرابط مجرّدًا لاحقًا. */
const BRAND_KEY = "boq_portal_brand";
export function portalBrand() {
  let fromUrl = { name: "", image: "" };
  try {
    const q = new URLSearchParams(window.location.search);
    fromUrl = { name: q.get("o") || "", image: q.get("bg") || "" };
  } catch {}
  if (fromUrl.name || fromUrl.image) {
    try { localStorage.setItem(BRAND_KEY, JSON.stringify(fromUrl)); } catch {}
    return fromUrl;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(BRAND_KEY) || "null");
    if (saved && (saved.name || saved.image)) return saved;
  } catch {}
  return { name: "", image: "" };
}

/*  هل فُتحت الصفحة كبوابة لا كأداة مكتب؟ */
export function isPortalRoute() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("portal");
}
