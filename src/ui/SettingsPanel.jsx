/* ════════════════════════════════════════════════════════════════════════
   الإعدادات — كل ما يُضبط مرّة ويُنسى

   خرجت هذه المجموعة من App.jsx ضمن تقسيمه. وكانت ٨١١ سطرًا داخل ملفٍ
   بلغ ٥٣٩٧ سطرًا، ومعه ٤٧ مكوّنًا يتشاركون نافذة واحدة — فكل تعديل في
   تسعير أو عميل يفتح الملف نفسه الذي فيه كلمات السرّ وحالة النظام،
   ويزيد احتمال أن يحجب اسمٌ اسمًا (وقد لُدغنا بذلك مرّتين).

   والمجموعة انتقلت كاملةً لأنها مغلقة: SettingsPanel يستعمل هذه الستّة
   ولا يستعملها أحدٌ سواه. ولو نُقل وحده لبقي يستوردها من App.jsx، فما
   ربحنا شيئًا سوى ملفٍ جديد يشير إلى القديم.

   ولم يتغيّر حرفٌ واحد من سلوكها: نفس الشيفرة، في ملفٍّ آخر. وApp.jsx
   يُعيد تصديرها، فكل استيرادٍ قائم — في الاختبارات وغيرها — يظلّ يعمل.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Download, ExternalLink, Plus, Save, ShieldCheck, Smartphone, Trash2, UploadCloud, Wifi } from "lucide-react";
import { clearCrashes, crashReport, readCrashes } from "../data/crashlog.js";
import { bucketStatus } from "../data/photos.js";
import { getCloudConfig, getSupabase, isCloudMode, setCloudConfig, withTimeout } from "../data/storage.js";
import { agreedProfitPct } from "../domain/finance.js";
import { passwordCheck, showMismatch, showShort } from "../domain/password.js";
import { ASSIGNABLE_ROLES, ROLES, can, roleLabel } from "../domain/permissions.js";
import { t, useLang } from "./i18n.js";
import { BORDER, DANGER, INK, MUTED, NAVY, SAGE, TEXT } from "./tokens.js";
import { APP_FEATURES, APP_VERSION } from "../version.js";

/* ── دعوة الفريق: كود المكتب ───────────────────────────────────────────────
   يراه المالك فقط. زملاؤه يكتبونه عند التسجيل فينضمّون لمكتبه لا لمكتب آخر. */
function TeamInvite({ license }) {
  const [copied, setCopied] = useState(false);
  if (!license?.inviteCode) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(license.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* المتصفح منع النسخ — الكود ظاهر ليُكتب يدويًا */ }
  };
  return (
    <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
      <div className="mb-2 h-section">{t("دعوة فريق المكتب")}</div>
      <p className="mb-3 text-xs leading-5 text-muted">
        {t("شارك هذا الكود مع مهندسي مكتبك. يكتبونه عند إنشاء حساب فينضمّون لمكتبك، ثم تعتمدهم من صفحة الفريق. لا تنشره علنًا.")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-lg px-3 py-2 text-base font-bold tracking-widest"
              style={{ backgroundColor: "#F1F5F9", color: NAVY }}>
          {license.inviteCode}
        </code>
        <button onClick={copy} className="rounded-lg px-3 py-2 text-xs font-bold"
                style={{ border: `1px solid ${BORDER}`, color: TEXT }}>
          {copied ? "✓ تم النسخ" : "نسخ"}
        </button>
        <span className="text-xs text-muted">
          الأعضاء: {license.membersCount} {t("من")} {license.seats} {t("مقعدًا")}
        </span>
      </div>
      {license.membersCount >= license.seats && (
        <div className="mt-2 text-xs font-semibold" style={{ color: "#7A5E22" }}>
          {t("اكتمل عدد المقاعد — تواصل معنا لزيادتها قبل إضافة عضو جديد.")}
        </div>
      )}
    </div>
  );
}

function Badge({ text, color }) {
  return (
    <span className="inline-flex items-center gap-1.5" style={{ fontSize: 11, fontWeight: 500, color: INK }}>
      <i className="stagedot" style={{ backgroundColor: color }} />
      {t(text)}
    </span>
  );
}

function Field({ label, children }) {
  return (
    <label className="block text-xs font-semibold text-muted">
      {label}
      {children}
    </label>
  );
}

/* ═══════════ حالة النظام ═══════════
   الشاشة التي كانت غائبة. ثلاث مرات كان السؤال واحدًا: «لا أرى الخانة»
   أو «لا أستطيع الرفع» — والإجابة في كل مرة إعدادٌ ناقص لا عطل في الأداة.
   هنا يفحص النظام نفسه ويقول ما ينقص وأين يُصلَح، بدل التخمين. */
function SystemCheck() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    const out = [];
    const cloud = isCloudMode();
    out.push({ k: t("المزامنة السحابية"), ok: cloud,
               v: cloud ? t("مفعّلة") : t("محلي — الحسابات ورفع الصور تحتاجها") });

    /* أي مشروع Supabase تخاطبه الأداة فعلًا؟
       سؤال يبدو تافهًا حتى تُشغَّل الهجرة في مشروع والأداة تخاطب آخر —
       عندها تقول الأداة «الدالة غير موجودة» ويقول المكتب «شغّلتها». */
    const cfgUrl = (getCloudConfig() || {}).url || "";
    out.push({ k: t("مشروع Supabase المرتبط"), ok: !!cfgUrl,
               v: cfgUrl || t("غير محدّد — قارنه بالمشروع الذي شغّلت فيه ملفات الهجرة") });

    const st = await bucketStatus();
    out.push({ k: t("مساحة الصور"), ok: st.ok, v: st.message });

    /* وجود دوال البوابة يُفحص بندائها فعلًا: الرد بخطأ «الدالة غير
       موجودة» يعني أن ملف الهجرة لم يُشغَّل بعد. */
    const sb = getSupabase();
    for (const [fn, label, file] of [
      ["portal_check", t("بوابة العميل"), "010_client_portal.sql"],
      ["storage_check", t("بوابة المقاول"), "011_storage_and_contractors.sql"],
    ]) {
      if (!cloud || !sb) { out.push({ k: label, ok: false, v: t("تحتاج المزامنة السحابية") }); continue; }
      try {
        const { error } = await withTimeout(sb.rpc(fn), 12000);
        /* رسالة الخادم تُعرض كما هي بجوار التفسير: إخفاؤها هو ما جعل
           التشخيص السابق مضلّلًا حين كانت الهجرة مُشغَّلة فعلًا. */
        out.push(error
          ? { k: label, ok: false,
              v: `شغّل ${file}، وإن كنت شغّلته فشغّل: notify pgrst, 'reload schema';  — رسالة الخادم: ${error.message}` }
          : { k: label, ok: true, v: "جاهزة" });
      } catch (e) {
        out.push({ k: label, ok: false, v: `تعذّر الفحص — ${e.message || "بلا رسالة"}` });
      }
    }

    setRows(out);
    setBusy(false);
  }, []);

  useEffect(() => { run(); }, [run]);

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginBottom: 24 }}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="h-section">{t("حالة النظام")}</span>
        <button className="btn" style={{ minHeight: 34, padding: "6px 12px" }} onClick={run} disabled={busy}>
          {busy ? "…" : t("إعادة الفحص")}
        </button>
      </div>

      <div className="mb-3 text-[11px]" style={{ color: MUTED }}>
        {t("نسخة الملفات المنشورة:")} <b className="num">{APP_VERSION}</b>
        {" — "}{APP_FEATURES.map(f => t(f)).join(" · ")}
      </div>

      {!rows && <div className="text-xs" style={{ color: MUTED }}>{t("جارٍ الفحص…")}</div>}
      {rows && rows.map(r => (
        <div key={r.k} style={{ display: "flex", gap: 10, alignItems: "flex-start",
                                borderBottom: `1px solid ${BORDER}`, padding: "9px 0" }}>
          <span style={{ fontSize: 13 }}>{r.ok ? "✅" : "❌"}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{r.k}</div>
            <div style={{ fontSize: 11.5, color: r.ok ? MUTED : DANGER, lineHeight: 1.7 }}>{r.v}</div>
          </div>
        </div>
      ))}

      <CrashPanel />
    </div>
  );
}

/* ──────────────────── الأعطال المسجّلة ────────────────────
   العطل يقع عند العميل فيغلق الصفحة ولا يخبرك. وما لا يُعرَف لا
   يُصلَح. هنا يظهر ما وقع على هذا الجهاز، بنصّ يُنسخ ويُرسَل. */
function CrashPanel() {
  const [list, setList] = useState(() => readCrashes());
  const [copied, setCopied] = useState(false);
  useLang();

  if (!list.length) {
    return (
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0" }}>
        <span style={{ fontSize: 13 }}>✅</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 500 }}>{t("الأعطال المسجّلة")}</div>
          <div style={{ fontSize: 11.5, color: MUTED }}>{t("لا أعطال على هذا الجهاز")}</div>
        </div>
      </div>
    );
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(crashReport(list)); setCopied(true); } catch {}
  };

  return (
    <div style={{ padding: "9px 0" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <span style={{ fontSize: 13 }}>⚠️</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 500 }}>
            {t("الأعطال المسجّلة")} — <b className="num">{list.length}</b>
          </div>
          <div style={{ fontSize: 11.5, color: MUTED, lineHeight: 1.85, marginTop: 2 }}>
            {t("وقعت على هذا الجهاز ولم تُرسَل لأحد. انسخها وأرسلها ليُعرف سببها.")}
          </div>

          {list.slice(0, 5).map((c, i) => (
            <div key={i} style={{ marginTop: 8, borderInlineStart: `2px solid ${BORDER}`, paddingInlineStart: 10 }}>
              <div className="num" style={{ fontSize: 10.5, color: MUTED }}>
                {c.at.slice(0, 16).replace("T", " ")}
                {c.count > 1 && ` · ${t("تكرّر")} ${c.count}`}
                {c.where && ` · ${c.where}`}
              </div>
              <div style={{ fontSize: 12, color: DANGER, wordBreak: "break-word" }}>{c.msg}</div>
            </div>
          ))}

          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" onClick={copy}
                    style={{ border: `1px solid ${INK}`, background: "transparent", padding: "6px 14px",
                             fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {copied ? t("نُسخت") : t("نسخ التقرير")}
            </button>
            <button type="button" onClick={() => { clearCrashes(); setList([]); }}
                    style={{ border: `1px solid ${BORDER}`, background: "transparent", padding: "6px 14px",
                             fontSize: 11.5, color: MUTED, cursor: "pointer", fontFamily: "inherit" }}>
              {t("مسح السجل")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────── شاشة الموقع على الهاتف ────────────────────
   نصف يومك في موقع، والأداة مبنيّة لمن يجلس إلى مكتب. هذه الشاشة
   ثلاثة أزرار لا أكثر — صورة · مصروف · زيارة — تعمل بلا إنترنت،
   وتُثبَّت على الشاشة الرئيسية كأنها تطبيق بلا متجر ولا تنزيل. */
function SiteScreenCard() {
  const [copied, setCopied] = useState(false);
  useLang();
  const url = (typeof window !== "undefined")
    ? `${window.location.origin}${window.location.pathname}?site=1` : "?site=1";

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* متصفّح قديم */ }
  };

  return (
    <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
      <div className="mb-1 flex items-center gap-2 text-sm font-bold text-navy">
        <Smartphone size={16} /> {t("شاشة الموقع — على هاتفك")}
      </div>
      <p className="mb-3 text-xs leading-6 text-muted">
        {t("افتح هذا الرابط من هاتفك وأنت في الموقع: صورة، مصروف، زيارة — ثلاثة أزرار لا أكثر. تعمل بلا إنترنت، وما تسجّله يُرفع وحده حين تعود الشبكة. ومن قائمة المتصفّح اختر «إضافة إلى الشاشة الرئيسية» فتصير أيقونة كأنها تطبيق.")}
      </p>
      <div className="num mb-3 break-all rounded-lg px-3 py-2 text-xs"
           style={{ backgroundColor: "#F6F5F3", border: `1px solid ${BORDER}`, direction: "ltr", textAlign: "left" }}>
        {url}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy}
                className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white bg-navy">
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? t("نُسخ") : t("نسخ الرابط")}
        </button>
        <a href="?site=1" target="_blank" rel="noopener"
           className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold"
           style={{ border: `1px solid ${INK}`, color: INK }}>
          <ExternalLink size={15} /> {t("فتحها الآن")}
        </a>
      </div>
    </div>
  );
}

/* ──────────────────── كلمة سر حساب المكتب ────────────────────
   الحساب على Supabase Auth، وتغيير كلمته من هناك يمرّ ببريد إلكتروني.
   ذلك يعمل، لكنه يخرجك من الأداة إلى صندوق بريد ثم إلى صفحة أخرى —
   وثلاث خطوات في ثلاثة أماكن تكفي ليؤجّلها المرء إلى الأبد.

   هنا في مكانها: نتحقّق أولًا من الكلمة الحالية بمحاولة دخول حقيقية،
   ثم نغيّرها. لماذا التحقّق ونحن داخل جلسة قائمة؟ لأن الجلسة تبقى مفتوحة
   على جهاز يُترك بلا قفل — فمن يجلس إليه دقيقةً ليس بالضرورة صاحبه. */
function OfficePassword({ email }) {
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);   /* { ok, text } */

  const short = showShort(newPw);
  const mismatch = showMismatch(newPw, again);
  const ready = passwordCheck(oldPw, newPw, again).ok && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true); setMsg(null);
    try {
      const sb = getSupabase();
      if (!sb) throw new Error("تغيير كلمة السر يحتاج تفعيل المزامنة السحابية");

      const { error: bad } = await withTimeout(
        sb.auth.signInWithPassword({ email: String(email || "").trim(), password: oldPw }), 15000);
      if (bad) throw new Error("كلمة السر الحالية غير صحيحة");

      const { error: upd } = await withTimeout(sb.auth.updateUser({ password: newPw }), 15000);
      if (upd) throw new Error(upd.message || "تعذّر تغيير كلمة السر");

      setOldPw(""); setNewPw(""); setAgain("");
      setMsg({ ok: true, text: "✅ تغيّرت كلمة السر — استعملها في الدخول القادم" });
    } catch (ex) {
      setMsg({ ok: false, text: ex.message || String(ex) });
    }
    setBusy(false);
  };

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginBottom: 24 }}>
      <div className="h-section mb-2">{t("كلمة سر حسابك")}</div>
      <div className="mb-3 text-[11px]" style={{ color: MUTED, lineHeight: 1.9 }}>
        حساب <span style={{ direction: "ltr", display: "inline-block" }}>{email || "—"}</span>.
        ثمانية أحرف على الأقل. لا تُخزَّن عندنا ولا يقرؤها أحد — نتحقّق من الحالية ثم نستبدلها.
      </div>

      <div style={{ display: "grid", gap: 12, maxWidth: 380 }}>
        <div>
          <div className="lbl mb-1">{t("كلمة السر الحالية")}</div>
          <input className="inp" type="password" autoComplete="current-password"
                 value={oldPw} onChange={e => setOldPw(e.target.value)} />
        </div>
        <div>
          <div className="lbl mb-1">{t("كلمة السر الجديدة")}</div>
          <input className="inp" type="password" autoComplete="new-password"
                 value={newPw} onChange={e => setNewPw(e.target.value)} />
          {short && <div className="mt-1 text-[11px]" style={{ color: MUTED }}>{t("ثمانية أحرف على الأقل")}</div>}
        </div>
        <div>
          <div className="lbl mb-1">{t("أعدها مرة أخرى")}</div>
          <input className="inp" type="password" autoComplete="new-password"
                 value={again} onChange={e => setAgain(e.target.value)} />
          {mismatch && <div className="mt-1 text-[11px]" style={{ color: DANGER }}>{t("الكلمتان غير متطابقتين")}</div>}
        </div>

        {msg && (
          <div className="text-[11.5px]" style={{ color: msg.ok ? SAGE : DANGER, lineHeight: 1.9 }}>
            {msg.text}
          </div>
        )}

        <div>
          <button onClick={submit} disabled={!ready} className="btn btn-primary"
                  style={{ opacity: ready ? 1 : 0.45, cursor: ready ? "pointer" : "not-allowed" }}>
            {busy ? "جاري الحفظ…" : "حفظ كلمة السر"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingsPanel({ settings, onSave, onExportBackup, onImportBackup, clientCount, team, currentMember, onAddMember, onRemoveMember, cloud, pendingMembers, onApproveMember, license }) {
  const [local, setLocal] = useState(settings);
  const fileInputRef = React.useRef(null);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("engineer");
  const [sbUrl, setSbUrl] = useState(getCloudConfig()?.url || "");
  const [sbKey, setSbKey] = useState(getCloudConfig()?.anonKey || "");
  const [wantSimpleMode, setWantSimpleMode] = useState(getCloudConfig()?.simpleMode || false);
  const [showSql, setShowSql] = useState(false);
  const currentSimpleMode = !!getCloudConfig()?.simpleMode;
  useEffect(() => setLocal(settings), [settings]);

  const SIMPLE_SQL_SCRIPT = `-- ⚠️ تحذير: لا تستخدم هذا الوضع مع رابط عام على الإنترنت.
-- أي شخص يفتح الرابط يحصل على صلاحية كاملة لقراءة وتعديل ومسح كل بيانات العملاء.
-- استخدمه فقط للتجربة المحلية، ثم أوقف Anonymous Sign-ins من Supabase فورًا.
-- SIMPLE / TESTING MODE — no per-person accounts, no approval step.
-- Anyone who opens the app with this project's URL + key gets full read/write
-- access instantly (via an anonymous session). Fine for early testing with your
-- own team; do NOT keep this on once real client data / real office use begins.
create table if not exists kv (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table kv enable row level security;

drop policy if exists "approved members read kv" on kv;
drop policy if exists "approved members insert kv" on kv;
drop policy if exists "approved members update kv" on kv;
drop policy if exists "approved members delete kv" on kv;
drop policy if exists "authenticated read" on kv;
drop policy if exists "authenticated insert" on kv;
drop policy if exists "authenticated update" on kv;
drop policy if exists "authenticated delete" on kv;

create policy "anyone authenticated read kv" on kv for select using (auth.role() = 'authenticated');
create policy "anyone authenticated insert kv" on kv for insert with check (auth.role() = 'authenticated');
create policy "anyone authenticated update kv" on kv for update using (auth.role() = 'authenticated');
create policy "anyone authenticated delete kv" on kv for delete using (auth.role() = 'authenticated');

alter publication supabase_realtime add table kv;

-- IMPORTANT: also go to Authentication → Providers in Supabase and enable
-- "Anonymous Sign-ins" — it's off by default and this mode needs it.`;

  const SQL_SCRIPT = `-- shared data store (clients, settings) — access gated by approved role below
create table if not exists kv (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- one row per real person, role assigned server-side only (never trusts the app)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'pending' check (role in ('pending','engineer','manager','owner')),
  created_at timestamptz not null default now()
);

-- first person ever to sign up becomes owner automatically; everyone after
-- starts 'pending' until an existing owner approves them from the app
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  is_first boolean;
begin
  select not exists(select 1 from public.profiles) into is_first;
  insert into public.profiles (id, email, name, role)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
    case when is_first then 'owner' else 'pending' end
  );
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table kv enable row level security;
alter table profiles enable row level security;

-- remove any older, less-strict policies from a previous version of this setup
drop policy if exists "authenticated read" on kv;
drop policy if exists "authenticated insert" on kv;
drop policy if exists "authenticated update" on kv;
drop policy if exists "authenticated delete" on kv;
drop policy if exists "approved members read kv" on kv;
drop policy if exists "approved members insert kv" on kv;
drop policy if exists "approved members update kv" on kv;
drop policy if exists "approved members delete kv" on kv;
drop policy if exists "authenticated read profiles" on profiles;
drop policy if exists "owners update profiles" on profiles;

-- kv: only people an owner has actually approved (role owner/engineer) may read or write
create policy "approved members read kv" on kv for select
  using (exists (select 1 from profiles where id = auth.uid() and role in ('owner','manager','engineer')));
create policy "approved members insert kv" on kv for insert
  with check (exists (select 1 from profiles where id = auth.uid() and role in ('owner','manager','engineer')));
create policy "approved members update kv" on kv for update
  using (exists (select 1 from profiles where id = auth.uid() and role in ('owner','manager','engineer')));
create policy "approved members delete kv" on kv for delete
  using (exists (select 1 from profiles where id = auth.uid() and role in ('owner','manager','engineer')));

-- profiles: anyone signed in can see the roster (needed to show pending/team lists);
-- only an existing owner can ever change someone's role — enforced twice (policy + trigger)
create policy "authenticated read profiles" on profiles for select
  using (auth.role() = 'authenticated');
create policy "owners update profiles" on profiles for update
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'owner'));

create or replace function public.prevent_self_role_escalation()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requester_role text;
begin
  select role into requester_role from profiles where id = auth.uid();
  if new.role is distinct from old.role and coalesce(requester_role,'') <> 'owner' then
    new.role := old.role;
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_role_change on profiles;
create trigger enforce_role_change before update on profiles
  for each row execute procedure public.prevent_self_role_escalation();

alter publication supabase_realtime add table kv;
alter publication supabase_realtime add table profiles;`;

  const enableCloud = () => {
    if (!sbUrl.trim() || !sbKey.trim()) return;
    setCloudConfig({ url: sbUrl.trim(), anonKey: sbKey.trim(), simpleMode: wantSimpleMode });
    window.location.reload();
  };
  const disableCloud = () => {
    setCloudConfig(null);
    window.location.reload();
  };
  const switchMode = () => {
    const cfg = getCloudConfig();
    if (!cfg) return;
    setCloudConfig({ ...cfg, simpleMode: !cfg.simpleMode });
    window.location.reload();
  };

  return (
    <div className="max-w-lg">
      <h2 className="mb-4 text-xl font-bold text-navy">{t("الإعدادات العامة")}</h2>

      <SystemCheck />

      {cloud && currentMember?.email && <OfficePassword email={currentMember.email} />}

      {/* صورة الصفحة الافتتاحية: أول ما يراه من يفتح رابط المكتب */}
      <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginBottom: 24 }}>
        <div className="h-section mb-2">{t("صورة الصفحة الافتتاحية")}</div>
        <div className="mb-2 text-[11px]" style={{ color: MUTED, lineHeight: 1.9 }}>
          {t("الصورة العريضة أعلى صفحة الدخول التي يفتحها العملاء والمقاولون. الصق رابط صورة (مشهد ريندر أو لقطة مشروع منجَز).")}
        </div>
        <input className="inp" placeholder="https://…" value={local.landingImage || ""}
               onChange={e => setLocal({ ...local, landingImage: e.target.value })} />
      </div>

      <div className="sheet p-4">
        <div className="mb-1 flex items-center gap-2 text-sm font-bold text-navy">
          <Wifi size={16} /> {t("المزامنة السحابية بين الأجهزة (اختياري)")}
        </div>
        <p className="mb-3 text-xs leading-6 text-muted">
          {t("بدون إعداد هذا القسم، الأداة تعمل محليًا على هذا الجهاز فقط. لو عايز كل مهندس يدخل من جهازه الشخصي ويشوف نفس البيانات لحظيًا، أنشئ مشروع مجاني على")}{" "}
          <a href="https://supabase.com" target="_blank" rel="noreferrer" style={{ color: NAVY, fontWeight: "bold" }}>Supabase</a>
          {" "}{t("(٥ دقائق)، وألصق بياناته هنا.")}
        </p>

        {cloud ? (
          <div className="rounded-lg p-3" style={{ backgroundColor: currentSimpleMode ? "#FEF3E2" : "#EDF2EE" }}>
            <div className="mb-2 flex items-center gap-1.5 text-sm font-bold" style={{ color: currentSimpleMode ? "#8A5A2B" : "#4A6152" }}>
              <Wifi size={14} /> {currentSimpleMode ? "المزامنة مفعّلة — وضع تجريبي مبسط (بدون صلاحيات)" : "المزامنة مفعّلة — وضع الصلاحيات الكامل"}
            </div>
            {currentSimpleMode && (
              <p className="mb-2 text-xs leading-6" style={{ color: "#7A5E22" }}>
                أي جهاز يفتح نفس الرابط والمفتاح بيدخل فورًا بدون تسجيل أو موافقة. مناسب للتجربة الآن فقط —
                لما تكون جاهز لبيانات عملاء حقيقية، ارجع هنا واضغط "التحويل لوضع الصلاحيات الكامل".
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button onClick={switchMode} className="rounded-md px-3 py-1.5 text-xs font-bold text-white" style={{ backgroundColor: currentSimpleMode ? "#4A6152" : "#8A5A2B" }}>
                {currentSimpleMode ? "التحويل لوضع الصلاحيات الكامل" : "التحويل للوضع التجريبي المبسط"}
              </button>
              <button onClick={disableCloud} className="rounded-md px-3 py-1.5 text-xs font-bold" style={{ backgroundColor: "#FFFFFF", color: "#A8322B", border: "1px solid #A8322B" }}>
                {t("تعطيل المزامنة والعودة للتخزين المحلي")}
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">
              عند التحويل بين الوضعين لأول مرة، شغّل كود الـ SQL المناسب في Supabase (زرار "إظهار كود الإعداد" تحت).
            </p>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-start gap-2 rounded-lg p-3 text-xs leading-6" style={{ backgroundColor: "#FCE9E9", color: "#8A1414" }}>
              <ShieldCheck size={16} className="mt-0.5 shrink-0" />
              <span>
                <b>{t("تحديث أمان مهم:")}</b>{" "}
                {t("النسخة الأولى من كود الإعداد كانت بتسمح لأي شخص يعمل حساب جديد يختار لنفسه صلاحية «مالك المكتب»، وكانت قاعدة البيانات مش بتفرّق فعليًا بين الأدوار. لو سبق وفعّلت المزامنة بكود قديم، لازم تشغّل الكود المناسب تحت مرة كمان (آمن تمامًا يتكرر) عشان يقفل الثغرة.")}
              </span>
            </div>
            <Field label="Supabase Project URL">
              <input className="inp" placeholder="https://xxxxx.supabase.co" value={sbUrl} onChange={e => setSbUrl(e.target.value)} />
            </Field>
            <Field label="Supabase anon public key">
              <input className="inp" placeholder="eyJhbGciOi..." value={sbKey} onChange={e => setSbKey(e.target.value)} />
            </Field>
            <label className="mb-3 flex items-start gap-2 rounded-lg p-3 text-xs leading-6" style={{ backgroundColor: "#FEF3E2", color: "#7A5E22", cursor: "pointer" }}>
              <input type="checkbox" className="mt-0.5" checked={wantSimpleMode} onChange={e => setWantSimpleMode(e.target.checked)} />
              <span>
                <b>{t("وضع تجريبي مبسط:")}</b>{" "}
                {t("بدون تسجيل حسابات فردية ولا موافقة مالك — أي جهاز يفتح الرابط يدخل فورًا بكل الصلاحيات. مناسب لتجربة الفريق للنظام دلوقتي، لكن غير آمن لبيانات عملاء حقيقية. تقدر ترجع تفعّل الصلاحيات الكاملة لاحقًا من نفس الشاشة دي بدون ما تفقد بياناتك.")}
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button disabled={!sbUrl.trim() || !sbKey.trim()} onClick={enableCloud} className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-40" style={{ backgroundColor: "#4A6152" }}>
                {t("تفعيل المزامنة السحابية")}
              </button>
              <button onClick={() => setShowSql(!showSql)} className="rounded-lg px-4 py-2 text-sm font-bold" style={{ border: `1px solid ${NAVY}`, color: NAVY }}>
                {showSql ? t("إخفاء") : t("إظهار")} {t("كود إعداد قاعدة البيانات (SQL)")}
              </button>
            </div>
            {showSql && (
              <div className="mt-3">
                <p className="mb-2 text-xs text-muted">
                  {t("شغّل كود واحد بس حسب الوضع اللي هتفعّله (آمن تمامًا تكرر التشغيل لاحقًا لو غيّرت رأيك):")}
                </p>
                <p className="mb-1 text-xs font-bold" style={{ color: "#8A5A2B" }}>{t("الوضع التجريبي المبسط:")}</p>
                <pre className="mb-3 overflow-x-auto rounded-lg p-3 text-xs" style={{ backgroundColor: "#1C1B19", color: "#E5E7EB", direction: "ltr", textAlign: "left" }}>
                  {SIMPLE_SQL_SCRIPT}
                </pre>
                <p className="mb-1 text-xs font-bold" style={{ color: "#4A6152" }}>{t("وضع الصلاحيات الكامل:")}</p>
                <pre className="overflow-x-auto rounded-lg p-3 text-xs" style={{ backgroundColor: "#1C1B19", color: "#E5E7EB", direction: "ltr", textAlign: "left" }}>
                  {SQL_SCRIPT}
                </pre>
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
        <div className="mb-3 text-sm font-bold text-navy">{t("فريق المكتب والصلاحيات")}</div>

        {currentSimpleMode ? (
          <div className="flex items-start gap-2 rounded-lg p-3 text-xs leading-6" style={{ backgroundColor: "#FEF3E2", color: "#7A5E22" }}>
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            الصلاحيات متوقفة مؤقتًا في الوضع التجريبي المبسط — كل من يفتح الرابط له كل الصلاحيات تلقائيًا.
            فعّل "وضع الصلاحيات الكامل" من قسم المزامنة السحابية فوق لاستخدام حسابات فردية وموافقة الأعضاء.
          </div>
        ) : (
        <>
        {cloud && can(currentMember, "manageTeam") && pendingMembers && pendingMembers.length > 0 && (
          <div className="mb-4 rounded-lg p-3" style={{ backgroundColor: "#FAF3E4" }}>
            <div className="mb-2 text-xs font-bold" style={{ color: "#7A5E22" }}>{t("طلبات انضمام بانتظار الموافقة (")}{pendingMembers.length})</div>
            <div className="flex flex-col gap-2">
              {pendingMembers.map(p => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
                  <div className="text-xs">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-muted">{p.email}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ASSIGNABLE_ROLES.map(r => (
                      <button
                        key={r}
                        onClick={() => onApproveMember(p.id, r)}
                        className="rounded-md px-2.5 py-1.5 text-xs font-bold"
                        style={{ backgroundColor: ROLES[r].color, color: ROLES[r].textOn }}
                      >
                        قبول كـ{ROLES[r].label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mb-3 flex flex-col gap-2">
          {team.map(m => (
            <div key={m.id} className="flex items-center justify-between rounded-lg px-3 py-2 bg-light">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{m.name}</span>
                <Badge text={roleLabel(m.role)} color={(ROLES[m.role] || ROLES.engineer).color} />
                {currentMember?.id === m.id && <span className="text-xs text-muted">{t("(أنت الآن)")}</span>}
              </div>
              {!cloud && team.length > 1 && (
                <button onClick={() => onRemoveMember(m.id)} className="text-gray-300 hover:text-red-500"><Trash2 size={15} /></button>
              )}
            </div>
          ))}
        </div>

        {!cloud && (
          <div className="flex flex-wrap items-center gap-2">
            <input className="flex-1 rounded-md px-2.5 py-1.5 text-xs" style={{ border: `1px solid ${BORDER}`, minWidth: 140 }} placeholder={t("اسم العضو الجديد")} value={newName} onChange={e => setNewName(e.target.value)} />
            <select className="rounded-md px-2 py-1.5 text-xs" style={{ border: `1px solid ${BORDER}` }} value={newRole} onChange={e => setNewRole(e.target.value)}>
              <option value="engineer">{t("مهندس")}</option>
              <option value="owner">{t("مالك المكتب")}</option>
            </select>
            <button
              onClick={() => { if (newName.trim()) { onAddMember(newName.trim(), newRole); setNewName(""); } }}
              className="flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-bold text-white bg-navy"
            >
              <Plus size={13} /> {t("إضافة")}
            </button>
          </div>
        )}

        <div className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-muted">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          {cloud
            ? t("كل مهندس بيسجّل حسابه بنفسه (بريد وكلمة سر حقيقيين)، ولازم مالك مكتب فعلي يوافق عليه من هنا قبل ما يشوف أي بيانات. الموافقة على الأدوار متحقّقة من قاعدة البيانات نفسها، مش من الواجهة فقط.")
            : t("كل مهندس بيشوف بس العملاء المعيّن عليهم كـ«مهندس مسؤول» (من صفحة تفاصيل العميل)، أما مالك المكتب فيشوف الكل. هذا تنظيم للعرض فقط داخل هذا الجهاز، وليس حماية أمنية حقيقية — أي شخص يفتح نفس الجهاز يقدر يوصل لكل البيانات المخزّنة فعليًا.")}
        </div>
        </>
        )}
      </div>

      <TeamInvite license={license} />

      <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
        <div className="mb-3 h-section">{t("هوية المكتب")}</div>
        {!(local.officeName || "").trim() && (
          <div className="mb-3 flex items-start gap-2 rounded-lg p-3 text-xs leading-5" style={{ backgroundColor: "#FAF3E4", color: "#7A5E22" }}>
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{t("أدخل اسم مكتبك قبل تصدير أي عقد أو عرض للعميل — بدونه سيظهر اسم عام في المستندات.")}</span>
          </div>
        )}
        <Field label={t("اسم المكتب")}>
          <input
            className="inp"
            placeholder={t("مثال: النخبة")}
            value={local.officeName || ""}
            onChange={e => setLocal({ ...local, officeName: e.target.value })}
            onKeyDown={e => { if (e.key === "Enter") onSave(local); }}
          />
        </Field>
        <Field label={t("هاتف المكتب")}>
          <input
            className="inp"
            placeholder="01xxxxxxxxx"
            inputMode="tel"
            value={local.officePhone || ""}
            onChange={e => setLocal({ ...local, officePhone: e.target.value })}
            onKeyDown={e => { if (e.key === "Enter") onSave(local); }}
          />
        </Field>
        <Field label={t("عنوان المكتب")}>
          <input
            className="inp"
            value={local.officeAddress || ""}
            onChange={e => setLocal({ ...local, officeAddress: e.target.value })}
            onKeyDown={e => { if (e.key === "Enter") onSave(local); }}
          />
        </Field>

        <div className="mb-3 mt-5 h-section">{t("النسب المالية")}</div>
        <Field label={t("نسبة أتعاب الإشراف الهندسي %")}>
          <input type="number" inputMode="decimal" step="0.1" className="inp" value={(local.supervisionPct * 100).toFixed(1)}
            onChange={e => setLocal({ ...local, supervisionPct: Number(e.target.value) / 100 })} />
        </Field>
        <Field label={t("نسبة احتياطي الأعمال غير المنظورة %")}>
          <input type="number" inputMode="decimal" step="0.1" className="inp" value={(local.contingencyPct * 100).toFixed(1)}
            onChange={e => setLocal({ ...local, contingencyPct: Number(e.target.value) / 100 })} />
        </Field>
        <Field label={t("نسبة ضريبة القيمة المضافة %")}>
          <input type="number" inputMode="decimal" step="0.1" className="inp" value={(local.vatPct * 100).toFixed(1)}
            onChange={e => setLocal({ ...local, vatPct: Number(e.target.value) / 100 })} />
        </Field>
        <Field label={t("نسبة الربح المتفق عليها مع العميل % — تُحصَّل بعد تسليم كل مرحلة")}>
          <input type="number" inputMode="decimal" step="0.5" min="0" className="inp"
            value={((local.agreedProfitPct || 0) * 100).toFixed(1)}
            onChange={e => setLocal({ ...local, agreedProfitPct: Number(e.target.value) / 100 })}
            onKeyDown={e => { if (e.key === "Enter") onSave(local); }} />
        </Field>
        {!(local.agreedProfitPct > 0) && (
          <div className="-mt-2 mb-3 text-[11px] leading-5" style={{ color: "#7A5E22" }}>
            {t("بصفر، جدول التحصيل هيعرض قيمة المراحل بدون أي ربح للمكتب. ده رقمك أنت — النظام لا يخترعه، لأن عقدًا مبنيًا على نسبة لم يتفق عليها أحد أسوأ من عقد بلا نسبة. يمكن تجاوز هذه النسبة لكل عميل على حدة من صفحة المقايسة.")}
          </div>
        )}
        <button onClick={() => onSave(local)} className="mt-2 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white bg-navy">
          <Save size={15} /> {t("حفظ الإعدادات")}
        </button>
      </div>

      {/*  شاشة الموقع — لا أحد يجد رابطًا لا يُعرض له.

           القيمة كلّها في أن تُفتح من الهاتف وأنت واقف في الشقّة، فلو
           بقي الرابط سرًّا في شريط العنوان لم تُستعمل مرّة.  */}
      <SiteScreenCard />

      <div className="mt-4 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
        <div className="mb-1 flex items-center gap-2 text-sm font-bold text-navy">
          <ShieldCheck size={16} /> {t("النسخ الاحتياطي والحفظ الدائم")}
        </div>
        <p className="mb-3 text-xs leading-6 text-muted">
          {t("بيانات")} {clientCount} {t("عميل محفوظة داخل هذا المتصفح على هذا الجهاز فقط (IndexedDB)، وتفضل موجودة حتى بعد إغلاق الجهاز أو قطع الإنترنت. لكنها لا تنتقل تلقائيًا لجهاز أو متصفح آخر — نزّل نسخة احتياطية بشكل دوري واحتفظ بها في مكان آمن (Google Drive مثلًا)، واستخدم «استيراد» على أي جهاز آخر لنقل نفس البيانات إليه.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={onExportBackup} className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white bg-gold">
            <Download size={15} /> {t("تصدير نسخة احتياطية")}
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold" style={{ border: `1px solid ${NAVY}`, color: NAVY }}>
            <UploadCloud size={15} /> {t("استيراد نسخة احتياطية")}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={e => { if (e.target.files?.[0]) onImportBackup(e.target.files[0]); e.target.value = ""; }}
          />
        </div>
      </div>

      <div className="mt-4 rounded-xl p-4 text-xs leading-6" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}`, color: MUTED }}>
        {t("هذه النسب تنعكس تلقائيًا على حساب كل عميل بمجرد الحفظ. البيانات محفوظة بشكل خاص، ولا يراها إلا من يستخدم هذا الجهاز والمتصفح.")}
      </div>
      <style>{`
        .inp { width: 100%; margin-top: 4px; margin-bottom: 12px; padding: 10px 2px; border: none; border-bottom: 1px solid #C9C6C0; border-radius: 0; background: transparent; font-size: 13.5px; font-family: inherit; color: #14110F; }
        .inp:focus { outline: none; border-bottom: 2px solid #14110F; }
      `}</style>
    </div>
  );
}

export { SettingsPanel, Badge, Field, OfficePassword, SiteScreenCard, SystemCheck, TeamInvite, CrashPanel };
