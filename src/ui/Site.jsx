/* ════════════════════════════════════════════════════════════════════════
   شاشة الموقع — الأداة في جيبك

   الأداة كلّها مبنيّة لمن يجلس إلى مكتب. ونصف يومك في موقع: ترى صرفًا،
   وتلتقط صورة، وتنهي زيارة — ثم تؤجّل التسجيل إلى المساء، فيضيع نصفه
   ويُكتب نصفه من الذاكرة.

   فالمشكلة ليست صِغَر الشاشة بل تأخّر البيانات. والمتأخّر لا يصلح لقرار.

   ولذلك هذه الشاشة ليست «الأداة مصغّرة»:
     • ثلاثة أزرار لا أكثر — صورة · مصروف · زيارة. وما عداها للمكتب.
     • أهداف لمس كبيرة (٦٤ بكسل فأكثر): إبهام، في الشمس، وربما بقفّاز.
     • التسجيل ينجح دائمًا على الجهاز، والرفع يأتي وحده حين تعود الشبكة.
     • لا قوائم ولا تبويبات ولا جداول: كل خطوة شاشة واحدة كاملة.

   ولماذا ملف مستقلّ لا تبويب داخل الأداة؟ لأن الموزّع يُحمّله وحده،
   فلا ينزّل المهندس في الموقع — على شبكة ضعيفة — التسعيرَ والعقودَ
   والتصديرَ وهو يريد أن يصوّر حائطًا.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useState, useEffect, useCallback } from "react";
import { Camera, Wallet, ClipboardCheck, ChevronRight, Check, X, CloudOff, Loader } from "lucide-react";
import { INK, PAPER, LINE, LINE_FIRM, MUTED, COPPER, SAGE, DANGER, PHASES } from "./tokens.js";
import { t, useLang, getLang } from "./i18n.js";
import { storageListKeys, storageGet } from "../data/storage.js";
import { migrateClient } from "../domain/pricing.js";
import { queueAdd, readQueue, onQueueChange, looksOnline, autoFlush, queueFlush } from "../data/queueStore.js";
import { sendQueueItem } from "../data/siteSync.js";
import { queueLabel, queueLabelEn } from "../domain/queue.js";

const LAST_KEY = "boq_site_last";
const today = () => new Date().toISOString().slice(0, 10);

/* أهداف اللمس: ٦٤ ارتفاعًا لا ٤٤. الفرق يُحسّ بالإبهام لا بالفأرة. */
const TAP = { minHeight: 64, fontFamily: "inherit", cursor: "pointer", width: "100%" };

function Shell({ title, onBack, children, foot }) {
  useLang();
  return (
    <div style={{ minHeight: "100dvh", background: PAPER, color: INK,
                  display: "flex", flexDirection: "column", fontFamily: "inherit" }}>
      <header style={{ borderBottom: `1px solid ${INK}`, padding: "18px 18px 14px",
                       display: "flex", alignItems: "center", gap: 12 }}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t("رجوع")}
                  style={{ border: 0, background: "transparent", padding: 6, cursor: "pointer",
                           color: INK, display: "flex" }}>
            <ChevronRight size={22} />
          </button>
        )}
        <div style={{ fontSize: 17, fontWeight: 500 }}>{title}</div>
      </header>
      <main style={{ flex: 1, padding: 18 }}>{children}</main>
      {foot && <footer style={{ borderTop: `1px solid ${LINE}`, padding: "12px 18px" }}>{foot}</footer>}
    </div>
  );
}

/*  شريط الانتظار: عدد صريح لا وعد صامت. يظهر فقط حين يكون ما يُنتظر. */
function QueueBar() {
  useLang();
  const [text, setText] = useState("");
  const refresh = useCallback(async () => {
    const q = await readQueue();
    setText(getLang() === "en" ? queueLabelEn(q) : queueLabel(q));
  }, []);
  useEffect(() => { refresh(); return onQueueChange(refresh); }, [refresh]);
  if (!text) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px",
                  border: `1px solid ${LINE_FIRM}`, fontSize: 12.5, color: MUTED, marginBottom: 14 }}>
      <CloudOff size={15} style={{ flexShrink: 0 }} />
      <span>{text}</span>
    </div>
  );
}

function Big({ icon: Icon, label, hint, onClick, tone = INK }) {
  return (
    <button type="button" onClick={onClick}
            style={{ ...TAP, minHeight: 88, border: `1px solid ${LINE_FIRM}`, background: PAPER,
                     display: "flex", alignItems: "center", gap: 16, padding: "0 18px",
                     textAlign: "start", marginBottom: 12 }}>
      <Icon size={26} style={{ color: tone, flexShrink: 0 }} />
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 17, fontWeight: 500 }}>{label}</span>
        <span style={{ display: "block", fontSize: 12.5, color: MUTED, marginTop: 2 }}>{hint}</span>
      </span>
    </button>
  );
}

function Done({ text, onMore, onBack }) {
  return (
    <div style={{ textAlign: "center", paddingTop: 40 }}>
      <Check size={44} style={{ color: SAGE }} />
      <div style={{ fontSize: 18, marginTop: 14 }}>{text}</div>
      <div style={{ fontSize: 12.5, color: MUTED, marginTop: 8, lineHeight: 1.9 }}>
        {looksOnline() ? t("يُرفع الآن.") : t("محفوظ على الجهاز — يُرفع وحده حين تعود الشبكة.")}
      </div>
      <button type="button" onClick={onMore}
              style={{ ...TAP, border: `1px solid ${INK}`, background: PAPER, marginTop: 28, fontSize: 15, fontWeight: 600 }}>
        {t("تسجيل آخر")}
      </button>
      <button type="button" onClick={onBack}
              style={{ ...TAP, border: 0, background: "transparent", marginTop: 4, fontSize: 14, color: MUTED }}>
        {t("رجوع للمشروع")}
      </button>
    </div>
  );
}

const field = { width: "100%", minHeight: 56, fontSize: 17, padding: "0 14px",
                border: `1px solid ${LINE_FIRM}`, background: PAPER, color: INK,
                fontFamily: "inherit", borderRadius: 0 };
const labelCss = { display: "block", fontSize: 12.5, color: MUTED, marginBottom: 6, marginTop: 18 };

export default function Site() {
  useLang();
  const [clients, setClients] = useState(null);
  const [client, setClient] = useState(null);
  const [screen, setScreen] = useState("menu");   // menu | photo | expense | visit | done
  const [doneText, setDoneText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  /*  التفريغ يبدأ مع الشاشة: عند الفتح، وعند عودة الشبكة، وعند
      العودة للتبويب. ثلاثتها لحظات يُرجَّح فيها وجود اتصال. */
  useEffect(() => autoFlush(sendQueueItem), []);

  useEffect(() => {
    (async () => {
      const keys = await storageListKeys("client:");
      const out = [];
      for (const k of keys) {
        const c = await storageGet(k, null);
        if (c) out.push(migrateClient(c));
      }
      out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      setClients(out);
      /*  يفتح على آخر مشروع عملتَ فيه: في الموقع تعود إلى نفس المشروع
          مرّات في اليوم، واختياره كل مرّة ضريبة بلا مقابل. */
      try {
        const last = localStorage.getItem(LAST_KEY);
        const m = last && out.find(c => c.id === last);
        if (m) setClient(m);
      } catch { /* التخزين قد يكون معطّلًا */ }
    })();
  }, []);

  const pick = (c) => {
    setClient(c);
    try { localStorage.setItem(LAST_KEY, c.id); } catch { /* لا يضرّ */ }
  };

  const record = async (kind, payload, text) => {
    setBusy(true); setErr("");
    try {
      await queueAdd(kind, client.id, payload);
      setDoneText(text);
      setScreen("done");
      /*  محاولة فورية إن بدا أن هناك شبكة — فالغالب أن يكون المهندس
          موصولًا، ولا معنى لانتظار حدثٍ لن يأتي. ولا ننتظر نتيجتها:
          التسجيل نجح فعلًا، والرفع تفصيل لاحق. */
      if (looksOnline()) queueFlush(sendQueueItem);
    } catch (e) {
      setErr(e && e.message || t("تعذّر الحفظ"));
    } finally {
      setBusy(false);
    }
  };

  if (clients === null)
    return <Shell title={t("الموقع")}><div style={{ color: MUTED, fontSize: 14 }}>{t("جارٍ التحميل…")}</div></Shell>;

  if (!client) {
    return (
      <Shell title={t("أي مشروع؟")}>
        <QueueBar />
        {clients.length === 0 && (
          <div style={{ color: MUTED, fontSize: 14, lineHeight: 1.9 }}>
            {t("لا مشاريع بعد. أنشئ مشروعًا من الأداة على الكمبيوتر، ثم افتح هذه الشاشة من الموقع.")}
          </div>
        )}
        {clients.map(c => (
          <button key={c.id} type="button" onClick={() => pick(c)}
                  style={{ ...TAP, border: 0, borderBottom: `1px solid ${LINE}`, background: "transparent",
                           display: "flex", alignItems: "center", justifyContent: "space-between",
                           padding: "0 2px", textAlign: "start" }}>
            <span>
              <span style={{ display: "block", fontSize: 16 }}>{c.name || t("بلا اسم")}</span>
              <span style={{ display: "block", fontSize: 12, color: MUTED, marginTop: 2 }}>
                {c.stage || "—"}{c.area ? ` · ${c.area} ${t("م²")}` : ""}
              </span>
            </span>
            <ChevronRight size={18} style={{ color: MUTED, transform: "scaleX(-1)" }} />
          </button>
        ))}
      </Shell>
    );
  }

  const back = () => { setScreen("menu"); setErr(""); };

  if (screen === "done")
    return <Shell title={client.name}><Done text={doneText} onMore={back} onBack={back} /></Shell>;

  if (screen === "menu") {
    return (
      <Shell title={client.name}
             foot={<button type="button" onClick={() => setClient(null)}
                           style={{ ...TAP, minHeight: 44, border: 0, background: "transparent",
                                    fontSize: 13, color: MUTED }}>{t("تغيير المشروع")}</button>}>
        <QueueBar />
        <Big icon={Camera}         label={t("صورة")}  hint={t("تُنسب للمشروع والمرحلة وتاريخ اليوم تلقائيًا")} onClick={() => setScreen("photo")} />
        <Big icon={Wallet}         label={t("مصروف")} hint={t("مبلغ وبند وصورة الفاتورة")}                      onClick={() => setScreen("expense")} tone={COPPER} />
        <Big icon={ClipboardCheck} label={t("زيارة")} hint={t("نسبة الإنجاز وملاحظة")}                           onClick={() => setScreen("visit")} tone={SAGE} />
      </Shell>
    );
  }

  const Err = err ? <div style={{ color: DANGER, fontSize: 13, marginTop: 14 }}>{err}</div> : null;
  const Submit = ({ label, onClick, disabled }) => (
    <button type="button" onClick={onClick} disabled={disabled || busy}
            style={{ ...TAP, border: `1px solid ${INK}`, background: disabled || busy ? "#F3F2F0" : INK,
                     color: disabled || busy ? MUTED : PAPER, fontSize: 16, fontWeight: 600, marginTop: 28 }}>
      {busy ? <Loader size={18} /> : label}
    </button>
  );

  if (screen === "photo")   return <PhotoScreen  client={client} onBack={back} onSave={record} Submit={Submit} Err={Err} />;
  if (screen === "expense") return <ExpenseScreen client={client} onBack={back} onSave={record} Submit={Submit} Err={Err} />;
  return <VisitScreen client={client} onBack={back} onSave={record} Submit={Submit} Err={Err} />;
}

/* ───────────────────────── صورة ───────────────────────── */
function PhotoScreen({ client, onBack, onSave, Submit, Err }) {
  useLang();
  const [files, setFiles] = useState([]);
  const [phase, setPhase] = useState(client.currentPhase || PHASES[2]);
  return (
    <Shell title={t("صورة من الموقع")} onBack={onBack}>
      <label style={labelCss}>{t("الصور")}</label>
      {/*  capture يفتح الكاميرا مباشرة على الهاتف بدل متصفّح الملفات —
           خطوة أقل، وفي الموقع كل خطوة تُحسب.  */}
      <input type="file" accept="image/*" capture="environment" multiple
             onChange={(e) => setFiles([...e.target.files])}
             style={{ ...field, minHeight: 64, paddingTop: 16 }} />
      {files.length > 0 && (
        <div style={{ fontSize: 13, color: SAGE, marginTop: 10 }}>
          {files.length === 1 ? t("صورة واحدة") : `${files.length} ${t("صور")}`} {t("جاهزة")}
        </div>
      )}
      <label style={labelCss}>{t("المرحلة")}</label>
      <select value={phase} onChange={(e) => setPhase(e.target.value)} style={field}>
        {PHASES.map(p => <option key={p} value={p}>{p}</option>)}
      </select>
      <div style={{ fontSize: 12, color: MUTED, marginTop: 14, lineHeight: 1.9 }}>
        {t("تُنسب تلقائيًا إلى")} «{client.name}» {t("وتاريخ اليوم — فلا شيء تكتبه.")}
      </div>
      {Err}
      <Submit label={t("حفظ")} disabled={!files.length}
              onClick={() => onSave("photo",
                { phase, date: today(), files, count: files.length },
                files.length === 1 ? t("حُفظت الصورة") : `${t("حُفظت")} ${files.length} ${t("صور")}`)} />
    </Shell>
  );
}

/* ───────────────────────── مصروف ───────────────────────── */
function ExpenseScreen({ client, onBack, onSave, Submit, Err }) {
  useLang();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState(client.currentPhase || PHASES[2]);
  const [bill, setBill] = useState(null);
  const n = Number(amount);
  return (
    <Shell title={t("مصروف")} onBack={onBack}>
      <label style={labelCss}>{t("المبلغ (ج.م)")}</label>
      {/*  inputMode=decimal يفتح لوحة الأرقام على الهاتف — لا حروف. */}
      <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
             inputMode="decimal" placeholder="0"
             style={{ ...field, minHeight: 72, fontSize: 30, fontWeight: 300, letterSpacing: ".02em" }} />
      <label style={labelCss}>{t("على ماذا؟")}</label>
      <input value={note} onChange={(e) => setNote(e.target.value)}
             placeholder={t("أسمنت، أجرة عمالة، …")} style={field} />
      <label style={labelCss}>المرحلة</label>
      <select value={phase} onChange={(e) => setPhase(e.target.value)} style={field}>
        {PHASES.map(p => <option key={p} value={p}>{p}</option>)}
      </select>
      <label style={labelCss}>{t("صورة الفاتورة (اختياري)")}</label>
      <input type="file" accept="image/*" capture="environment"
             onChange={(e) => setBill(e.target.files[0] || null)}
             style={{ ...field, minHeight: 64, paddingTop: 16 }} />
      {Err}
      <Submit label="حفظ" disabled={!(n > 0)}
              onClick={() => onSave("expense",
                { amount: n, note: note.trim(), phase, date: today(), bill },
                t("حُفظ المصروف"))} />
    </Shell>
  );
}

/* ───────────────────────── زيارة ───────────────────────── */
function VisitScreen({ client, onBack, onSave, Submit, Err }) {
  useLang();
  const [percent, setPercent] = useState(50);
  const [note, setNote] = useState("");
  return (
    <Shell title={t("زيارة موقع")} onBack={onBack}>
      <label style={labelCss}>{t("نسبة الإنجاز")}</label>
      <div className="num" style={{ fontSize: 52, fontWeight: 300, lineHeight: 1.1 }}>{percent}%</div>
      {/*  شريط لا حقل رقم: الإبهام يسحب أسرع مما يكتب، والدقّة هنا
           تقديرية أصلًا — فالعشرة خطوة كافية.  */}
      <input type="range" min="0" max="100" step="5" value={percent}
             onChange={(e) => setPercent(Number(e.target.value))}
             style={{ width: "100%", height: 44, marginTop: 10, accentColor: INK }} />
      <label style={labelCss}>{t("ملاحظة (اختياري)")}</label>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3}
                placeholder={t("ما رأيته اليوم…")}
                style={{ ...field, minHeight: 96, paddingTop: 14, resize: "vertical", lineHeight: 1.8 }} />
      {Err}
      <Submit label={t("حفظ الزيارة")}
              onClick={() => onSave("visit",
                { percent, note: note.trim(), date: today() },
                `${t("حُفظت الزيارة")} — ${percent}%`)} />
    </Shell>
  );
}
