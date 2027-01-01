import { openDB } from "idb";
import { createClient } from "@supabase/supabase-js";


export const DB_NAME = "boq_office_db";
export const STORE = "kv";
export const CLOUD_CONFIG_KEY = "boq_cloud_config"; // raw localStorage key — must exist before we know which mode to use

// Built into this deployment so anyone opening the site is connected automatically —
// no copy/paste setup per device. The publishable key is safe to ship in client code
// by design; real protection comes from the database's row-level security policies,
// not from hiding this value. To point this deployment at a different Supabase
// project, just change these two lines and rebuild.
export const DEFAULT_SUPABASE_URL = "https://oovityllspqojxexkrxg.supabase.co";
export const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_xDKo_zVZU606enHf-RtOIw_e_uabv4Y";
// SECURITY: simple mode grants every anonymous visitor full read/write on all client
// data. It must never be the default for a publicly reachable deployment. The owner can
// still turn it on deliberately from Settings for offline testing.
export const DEFAULT_SIMPLE_MODE = false;

let dbPromise = null;
export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

export function getCloudConfig() {
  try {
    const raw = window.localStorage.getItem(CLOUD_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.disabled) return null; // person explicitly chose local-only
      if (parsed && parsed.url && parsed.anonKey) return parsed; // explicit override (e.g. switched modes)
    }
  } catch {
    /* fall through to default below */
  }
  if (DEFAULT_SUPABASE_URL && DEFAULT_SUPABASE_ANON_KEY) {
    return { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_ANON_KEY, simpleMode: DEFAULT_SIMPLE_MODE };
  }
  return null;
}
export function setCloudConfig(cfg) {
  try {
    if (cfg) window.localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
    else window.localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify({ disabled: true }));
  } catch (e) {
    console.error("setCloudConfig failed", e);
  }
}
export function isCloudMode() {
  const cfg = getCloudConfig();
  return !!(cfg && cfg.url && cfg.anonKey);
}
export function isSimpleMode() {
  const cfg = getCloudConfig();
  return !!(cfg && cfg.simpleMode);
}
let _supabaseClient = null;
export function getSupabase() {
  const cfg = getCloudConfig();
  if (!cfg || !cfg.url || !cfg.anonKey) return null;
  if (_supabaseClient && _supabaseClient.__url === cfg.url) return _supabaseClient;
  _supabaseClient = createClient(cfg.url, cfg.anonKey);
  _supabaseClient.__url = cfg.url;
  return _supabaseClient;
}

/* ════════════════════════════════════════════════════════════════════════
   «غير موجود» شيء، و«تعذّرت القراءة» شيء آخر

   كانت القراءة تعيد القيمة البديلة في الحالتين معًا. وهذا يعني أن
   إخفاق قراءة سجلٍّ واحد يُقرأ كأن السجلّ غير موجود — فيختفي المشروع
   من القائمة بلا أثر، ويرى المكتب تسعة من عشرة ولا يدري.

   فالآن: السجلّ الغائب يعيد البديل (وهذا صواب: الإعدادات لها افتراضي)،
   والقراءة المخفقة تُرمى.
   ══════════════════════════════════════════════════════════════════════ */
export async function localGet(key, fallback) {
  const db = await getDB();
  const v = await db.get(STORE, key);
  return v !== undefined ? v : fallback;
}
/* ════════════════════════════════════════════════════════════════════════
   الكتابة تُعلن فشلها — ولا تعود بـ false يبتلعها المنادي

   كانت localSet و cloudSet تلتقطان كل خطأ وتعيدان false. وكل موضع
   ينادي الحفظ في الأداة مكتوب هكذا:

       try { await storageSet(...) } catch { أظهر تحذيرًا }

   فلا يُرمى خطأ قطّ، ولا يُفحص الـ false — فالـ catch شيفرة ميّتة،
   والتحذير لا يظهر أبدًا. والأسوأ أن الشاشة تكون قد عرضت التعديل
   بالفعل (تحديث متفائل)، فيرى المكتب عمله أمامه وهو لم يُحفظ، ويغلق
   الصفحة فيضيع.

   وأخطر مواضعها طابور الموقع: مُرسِله يكتب ثم يُرجع «نجح»، فيُحذف
   البند من الطابور — فيضيع مصروفٌ سُجّل بلا تغطية، وهو عين ما بُني
   الطابور ليمنعه.

   فالآن تُرمى الأخطاء. ولا تغيير في أي موضع نداء: كلّها تتوقّع الرمي
   أصلًا، وهذا ما كان ينقصها.
   ══════════════════════════════════════════════════════════════════════ */

export async function localSet(key, value) {
  const db = await getDB();
  await db.put(STORE, value, key);
  return true;
}
export async function localDelete(key) {
  const db = await getDB();
  await db.delete(STORE, key);
  return true;
}
/*  وقائمة المفاتيح أخطر: إخفاقها يعيد مصفوفة فارغة، فيفتح المكتب
    أداته فيجدها بلا مشروع واحد — بلا خطأ ولا تفسير. */
export async function localListKeys(prefix) {
  const db = await getDB();
  const all = await db.getAllKeys(STORE);
  return all.filter((k) => typeof k === "string" && k.startsWith(prefix));
}
export async function localGetAllEntries() {
  const db = await getDB();
  const keys = await db.getAllKeys(STORE);
  return await Promise.all(keys.map(async (k) => [k, await db.get(STORE, k)]));
}

export function withTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}


/* معرّف مكتب المستخدم الحالي.
   بعد هجرة تعدّد المكاتب صار مفتاح kv مركّبًا (org_id, key)، فلا بد أن
   تحمل كل عملية حفظ معرّف المكتب صراحةً وإلا رفضتها قاعدة البيانات. */
let _orgId = null;
export async function getOrgId() {
  if (_orgId) return _orgId;
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const { data } = await sb.from("profiles").select("org_id").eq("id", user.id).maybeSingle();
    _orgId = data?.org_id || null;
    return _orgId;
  } catch {
    return null;
  }
}
export function clearOrgCache() { _orgId = null; }

export async function cloudGet(key, fallback) {
  const sb = getSupabase();
  if (!sb) throw new Error("لا يوجد اتصال بالخادم");
  const { data, error } = await withTimeout(sb.from("kv").select("value").eq("key", key).maybeSingle());
  if (error) throw new Error(error.message || "تعذّرت القراءة من الخادم");
  if (!data) return fallback;
  return data.value;
}
export async function cloudSet(key, value) {
  const sb = getSupabase();
  if (!sb) throw new Error("لا يوجد اتصال بالخادم");
  const orgId = await getOrgId();
  const row = { key, value, updated_at: new Date().toISOString() };
  if (orgId) row.org_id = orgId;
  const { error } = await withTimeout(
    sb.from("kv").upsert(row, orgId ? { onConflict: "org_id,key" } : undefined)
  );
  /*  خطأ الخادم يُرفع كما هو: رسالته تقول السبب (صلاحية؟ اتصال؟)،
      وبلاها يرى المكتب «تعذّر الحفظ» بلا ما يدلّه على التصرّف. */
  if (error) throw new Error(error.message || "تعذّرت الكتابة على الخادم");
  return true;
}
export async function cloudDelete(key) {
  const sb = getSupabase();
  if (!sb) throw new Error("لا يوجد اتصال بالخادم");
  const { error } = await withTimeout(sb.from("kv").delete().eq("key", key));
  if (error) throw new Error(error.message || "تعذّر الحذف من الخادم");
  return true;
}
export async function cloudListKeys(prefix) {
  const sb = getSupabase();
  if (!sb) throw new Error("لا يوجد اتصال بالخادم");
  const { data, error } = await withTimeout(sb.from("kv").select("key").like("key", prefix + "%"));
  if (error) throw new Error(error.message || "تعذّرت قراءة قائمة المشاريع");
  if (!Array.isArray(data)) throw new Error("ردّ الخادم غير مفهوم");
  return data.map((r) => r.key);
}
/*  قراءة كل شيء — للنسخة الاحتياطية وحدها.

    كانت تبتلع الخطأ وتعيد مصفوفة فارغة. والنتيجة أسوأ من الفشل:
    ينقطع الاتصال لحظةً، فيُكتب ملف نسخة احتياطية فارغ، وتظهر رسالة
    «تم التصدير»، فيطمئنّ المكتب إلى نسخة لا شيء فيها — ولا يكتشف ذلك
    إلا يوم يحتاجها. نسخة كاذبة أسوأ من لا نسخة، لأنها تمنع الاحتياط.

    الآن يُرفع الخطأ ليُقال صراحةً، ولا يُكتب ملف أصلًا.  */
export async function cloudGetAllEntries() {
  const sb = getSupabase();
  if (!sb) throw new Error("لا يوجد اتصال بالخادم");
  const { data, error } = await withTimeout(sb.from("kv").select("key,value"));
  if (error) throw new Error(error.message || "تعذّرت قراءة البيانات من الخادم");
  if (!Array.isArray(data)) throw new Error("ردّ الخادم غير مفهوم");
  return data.map((r) => [r.key, r.value]);
}

export async function storageGet(key, fallback) {
  return isCloudMode() ? cloudGet(key, fallback) : localGet(key, fallback);
}
export async function storageSet(key, value) {
  return isCloudMode() ? cloudSet(key, value) : localSet(key, value);
}
export async function storageDelete(key) {
  return isCloudMode() ? cloudDelete(key) : localDelete(key);
}
export async function storageListKeys(prefix) {
  return isCloudMode() ? cloudListKeys(prefix) : localListKeys(prefix);
}
export async function storageGetAllEntries() {
  return isCloudMode() ? cloudGetAllEntries() : localGetAllEntries();
}
