import React, { useState, useEffect, useMemo, useCallback , useRef} from "react";
import {
  Users, LayoutDashboard, Settings, Plus, Trash2, Download,
  Phone, MapPin, Ruler, ChevronLeft, Save, X, AlertCircle, Loader2,
  FileSpreadsheet, ExternalLink, FileText, PartyPopper, UploadCloud, ShieldCheck, Wifi, ChevronDown, CreditCard, Mail,
  Smartphone, Copy, Check } from "lucide-react";

import {
  getCloudConfig, setCloudConfig, isCloudMode, isSimpleMode, getSupabase, withTimeout,
  storageGet, storageSet, storageDelete, storageListKeys, storageGetAllEntries, clearOrgCache,
  DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY,
} from "./data/storage.js";
import { fetchMyProfile, fetchAllProfiles, approveProfile } from "./data/profiles.js";
import { newVisit, loadVisits, saveVisit, deleteVisitEntry } from "./data/visits.js";
import { DEFAULT_PRICEBOOK, catalogueWithCustom, projectMargin, updateBookItem, staleItems, itemMargin, marginHealth, newCustomItem,
  itemAnalysis, setItemAnalysis, costAnalysis } from "./domain/pricebook.js";
import {
  COST_KINDS, KIND_LABEL, KIND_SHORT, KIND_COLOR, analysisTotal, analysisShares,
} from "./domain/costing.js";
/* كانت هاتان الدالتان تُستخدمان دون استيراد — تبويب دفتر الأسعار كان ينهار عند كل فتح. */
import { catalogueDriftReport, priceOutliers } from "./domain/suggest.js";
import { fetchLicense, licenseNotice, LICENSE_UNKNOWN } from "./data/license.js";
/* لوحة الإدارة تُحمَّل عند الطلب: مدير واحد فقط يحتاجها، فلا داعي لتحميلها للجميع. */
const AdminPanel = React.lazy(() => import("./ui/AdminPanel.jsx"));
const Portal = React.lazy(() => import("./ui/Portal.jsx"));
const Landing = React.lazy(() => import("./ui/Landing.jsx"));
const PortalPreview = React.lazy(() => import("./ui/PortalPreview.jsx"));
const BillingPanel = React.lazy(() => import("./ui/BillingPanel.jsx"));
import { amIPlatformAdmin } from "./data/admin.js";
import { parseSchedule, parseCSV } from "./domain/importSchedule.js";
import {
  VARIATION_STATUS, newVariation, variationTotal, contractValue,
  newReceipt, newExpense,
  phasePaymentPlan, phaseBudget, agreedProfitPct, markPhaseDelivered, unmarkPhaseDelivered,
  newContractor, contractorLedger, plannedVsActual, siteSpendByKind, itemActualCost,
} from "./domain/finance.js";
import { ROOM_TYPES, DEFAULT_CEILING_H, newRoom, roomMetrics, deriveQuantities, suggestedQuantities, applySuggestions } from "./domain/rooms.js";
import {
  TRADES, EMPTY_BOOK, ckey, newContractorRecord, upsertContractor, removeContractor,
  rateContractor, directory, bookTotals, searchRows,
} from "./domain/contractorBook.js";
import { TEMPLATES, clientFromTemplate, isTemplate } from "./domain/templates.js";
import { STYLES, styleById, styleFit, choiceLabel, suggestedLevel } from "./domain/styles.js";
import StylePlate from "./ui/StylePlate.jsx";
import { photosAvailable, uploadPhoto, listPhotos, deletePhoto, signedUrls, humanSize, PHOTO_BUCKET, bucketStatus,
         uploadGalleryPhoto, deleteGalleryPhoto, galleryPublicUrl } from "./data/photos.js";
import { ROLES, ASSIGNABLE_ROLES, PERMISSIONS, can, roleLabel } from "./domain/permissions.js";
import { backupCheck, BACKUP_MESSAGE, backupDone, readBackupFile, RESTORE_MESSAGE, restoreOutcome } from "./domain/backup.js";
import { recordCrash, readCrashes, clearCrashes, crashReport, watchGlobalErrors } from "./data/crashlog.js";
import { passwordCheck, showShort, showMismatch } from "./domain/password.js";
import {
  ProjectCover, StagePill, SectionHead, Frame, Meta, MetaGrid,
  Eyebrow, Rule, LangToggle, CoverUpload,
} from "./ui/editorial.jsx";
import { t, useLang, applyDocumentLang, currency } from "./ui/i18n.js";
import Resources from "./ui/Resources.jsx";
import { setPricingContext } from "./domain/pricing.js";
import { DEFAULT_RESOURCES } from "./domain/resources.js";
import { PriceBookPanel, FullItemBOQ, RoomSchedule, FinancePanel } from "./ui/ProjectTools.jsx";
import { ContractorsRegistry, ContractorRecordForm, NewContractorForm, PortalAccessPanel, Stars, StatCard } from "./ui/Contractors.jsx";
import { PhaseSpend, PhaseBOQ, PhaseCollection, CostAnalysis, ContractorLedger, DayLabourForm, InvoicePhoto, KindBar, SummaryRow } from "./ui/Phases.jsx";
import { SettingsPanel, Badge, Field, OfficePassword, SiteScreenCard, SystemCheck, TeamInvite, CrashPanel } from "./ui/SettingsPanel.jsx";
import { APP_VERSION, APP_FEATURES } from "./version.js";
import {
  issueClientAccount, resetClientPassword, revokeClientAccount,
  issueContractorAccount, portalUrl, isPortalRoute,
} from "./data/portal.js";
import { routeOf, doorUrls, forgetEntry } from "./data/entry.js";
import { ITEMS, SPECS, fmt, DEFAULT_SETTINGS, officeLine } from "./domain/catalogue.js";
import {
  newClient, resolveItem, calcClient, calcByPhase, migrateClient, progressFromVisits,
  ownsClient, linkEngineer, buildContractSnapshot, amendContract, effectiveTotals, effectiveByPhase } from "./domain/pricing.js";
import {
  NAVY, NAVY_DARK, GOLD, LIGHT, BORDER, TEXT, MUTED,
  LEVELS, LEVEL_COLORS, SCOPES, STAGES, STAGE_COLORS,
  PHASES, PHASE_COLORS, PHASE_SHORT,
  SECTIONS, CLAY, CLAY_DARK, SAGE, COPPER, DANGER, INK, PAPER, STONE, LINE,
} from "./ui/tokens.js";

/* الشاشة الافتتاحية لكل قسم — الضغط على القسم يفتحها مباشرة */
const SECTION_HOME = { office: "dashboard", clients: "clients", contractors: "contractors" };
/* مكتبات التصدير (exceljs / docx / pptxgenjs) تزن أكثر من 1.3 ميجابايت مجتمعة.
   تُحمَّل الآن عند أول ضغطة على زر تصدير فقط، لا عند فتح التطبيق. */
const loadDocx  = () => import("./export/docx.js");
const loadPptx  = () => import("./export/pptx.js");
const loadExcel = () => import("./export/excel.js");

const generateContractDocx = async (...a) => (await loadDocx()).generateContractDocx(...a);
const downloadDocx = async (...a) => (await loadDocx()).downloadDocx(...a);
const buildAndDownloadClientPptx = async (...a) => (await loadPptx()).buildAndDownloadClientPptx(...a);
const exportFullBOQ = async (...a) => (await loadExcel()).exportFullBOQ(...a);
const exportLedger = async (...a) => (await import("./export/ledger.js")).exportLedger(...a);
const exportPipelineSummary = async (...a) => (await loadExcel()).exportPipelineSummary(...a);

/* ============================= Excel control hub ============================= */

/* ── حوار تأكيد للعمليات المدمّرة ─────────────────────────────────────────
   الحذف بضغطة واحدة كان أخطر عيب في الأداة: لا سؤال، لا تراجع، لا نسخة.
   هنا نطلب تأكيدًا صريحًا، ونجبر المستخدم على كتابة اسم العميل قبل الحذف. */

/* استخراج رسالة مفهومة من خطأ Supabase.
   أخطاء GoTrue أحيانًا تصل بجسم فارغ ({}) فتضيع المعلومة تمامًا،
   لذا نجمع كل الحقول المتاحة ونترجم الشائع منها للعربية. */
function authErrorText(err) {
  if (!err) return "خطأ غير معروف";
  const raw = [err.message, err.error_description, err.error, err.msg, err.hint, err.details]
    .filter(v => typeof v === "string" && v.trim() && v.trim() !== "{}")
    .join(" · ");
  const code = err.status || err.code;

  const map = [
    [/already registered|already exists/i, "هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول أو استخدم بريدًا آخر."],
    [/Database error saving new user/i, "فشل إنشاء الحساب في قاعدة البيانات. غالبًا لم تُشغَّل سكربتات الترحيل، أو كود الدعوة غير صحيح."],
    [/كود الدعوة/,                        "كود الدعوة غير صحيح. تأكّد منه مع مالك المكتب."],
    [/Password should be at least/i,      "كلمة المرور قصيرة — استخدم ٦ أحرف على الأقل."],
    [/Unable to validate email|invalid format/i, "صيغة البريد الإلكتروني غير صحيحة."],
    [/rate limit|too many/i,              "محاولات كثيرة خلال وقت قصير. انتظر دقائق ثم أعد المحاولة."],
    [/signup.*disabled/i,                 "التسجيل معطّل في إعدادات Supabase."],
    [/email.*not.*confirm/i,              "لم يُؤكَّد البريد بعد. افتح رابط التأكيد في بريدك."],
  ];
  for (const [re, msg] of map) if (re.test(raw)) return msg;

  if (raw) return raw;
  if (code) return `الخادم أعاد الرمز ${code} بلا تفاصيل. راجع Supabase → Logs → Auth للسبب الدقيق.`;
  return "الخادم لم يرسل تفاصيل. راجع Supabase → Logs → Auth للسبب الدقيق.";
}

function ConfirmDialog({ open, title, body, confirmLabel = "تأكيد", danger, requireText, onConfirm, onCancel }) {
  const [typed, setTyped] = useState("");
  useEffect(() => { if (open) setTyped(""); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onCancel?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  const ok = !requireText || typed.trim() === String(requireText).trim();
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-3 sm:items-center sm:p-4" style={{ backgroundColor: "rgba(15,23,42,0.55)" }} onClick={onCancel}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl p-5 shadow-xl sm:p-6" style={{ backgroundColor: "#FFFFFF", fontFamily: "inherit" }} onClick={e => e.stopPropagation()}>
        <div className="mb-2 flex items-center gap-2 text-base font-bold" style={{ color: danger ? "#A8322B" : NAVY }}>
          <AlertCircle size={18} /> {title}
        </div>
        <div className="mb-4 text-sm leading-relaxed" style={{ color: MUTED }}>{body}</div>
        {requireText && (
          <div className="mb-4">
            <div className="mb-1.5 text-xs font-semibold" style={{ color: TEXT }}>
              للتأكيد، اكتب: <span className="font-bold" style={{ color: "#A8322B" }}>{requireText}</span>
            </div>
            <input
              autoFocus
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ border: `1px solid ${BORDER}` }}
              value={typed}
              onChange={e => setTyped(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && ok) onConfirm?.(); }}
            />
          </div>
        )}
        <div className="flex gap-2">
          <button
            disabled={!ok}
            onClick={onConfirm}
            className="flex-1 rounded-lg py-2.5 text-sm font-bold text-white disabled:opacity-40"
            style={{ backgroundColor: danger ? "#A8322B" : NAVY }}
          >
            {confirmLabel}
          </button>
          <button onClick={onCancel} className="flex-1 rounded-lg py-2.5 text-sm font-bold" style={{ border: `1px solid ${BORDER}`, color: TEXT }}>
            {t("إلغاء")}
          </button>
        </div>
      </div>
    </div>
  );
}


/* ── شريط حالة الترخيص ─────────────────────────────────────────────────────
   يظهر أعلى التطبيق. رسالته تتدرّج: معلومة → تحذير → إنذار.
   لا يمنع الاستخدام بنفسه؛ المنع في قاعدة البيانات. */
function LicenseBanner({ license, onUpgrade }) {
  const notice = licenseNotice(license);
  if (!notice) return null;
  const tones = {
    info:  { bg: "#EFF6FF", fg: "#1E40AF" },
    warn:  { bg: "#FAF3E4", fg: "#7A5E22" },
    error: { bg: "#FEF2F2", fg: "#A8322B" },
  };
  const tone = tones[notice.tone] || tones.info;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold"
         style={{ backgroundColor: tone.bg, color: tone.fg }}>
      <AlertCircle size={14} className="shrink-0" />
      <span>{notice.text}</span>
      {onUpgrade && (
        <button onClick={onUpgrade}
                className="rounded-md px-2.5 py-1.5 text-[11px] font-bold text-white"
                style={{ backgroundColor: tone.fg }}>
          {license.canWrite ? t("اشترك الآن") : t("تفعيل الاشتراك")}
        </button>
      )}
    </div>
  );
}

function ClientsTable({ clients, settings, currentMember, priceBook, onUpdate }) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("date_desc");

  const visible = useMemo(() => {
    let list = clients.filter(c => !query.trim() ||
      (c.name || "").toLowerCase().includes(query.trim().toLowerCase()) ||
      (c.engineer || "").toLowerCase().includes(query.trim().toLowerCase()));
    const calcOf = (c) => effectiveTotals(c, settings).grandTotal;
    switch (sortBy) {
      case "value_desc": list = [...list].sort((a, b) => calcOf(b) - calcOf(a)); break;
      case "value_asc": list = [...list].sort((a, b) => calcOf(a) - calcOf(b)); break;
      case "progress_desc": list = [...list].sort((a, b) => (b.progressPercent || 0) - (a.progressPercent || 0)); break;
      case "name_asc": list = [...list].sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar")); break;
      default: list = [...list].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
    return list;
  }, [clients, query, sortBy, settings]);

  const SortHeader = ({ label, sortKey }) => (
    <th className="p-3 text-center font-bold">
      <button onClick={() => setSortBy(sortKey)} className="inline-flex items-center gap-1 hover:opacity-80">
        {label}
        <ChevronDown size={12} style={{ opacity: sortBy === sortKey ? 1 : 0.4 }} />
      </button>
    </th>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-navy">{t("ملفات ومستندات العملاء")}</h2>
          <p className="mt-1 text-xs text-muted">{t("مقايسة، عقد، عرض تقديمي وكشف حركة — لكل عميل، من مكان واحد.")}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => exportPipelineSummary(clients, settings)} className="btn btn-primary">
            <Download size={15} /> {t("ملخص كل العملاء")}
          </button>
          {/* للمحاسب: كشف حركة موحّد بدل نقل الأرقام شفهيًا */}
          <button onClick={() => exportLedger(clients, settings)} className="btn btn-gold" title={t("كشف حركة بكل العقود والتحصيلات والمصروفات")}>
            <FileSpreadsheet size={15} /> {t("دفتر الحركة للمحاسب")}
          </button>
        </div>
      </div>

      {clients.length > 0 && (
        <div className="mb-3">
          <input
            placeholder={t("بحث بالاسم أو المهندس المسؤول...")}
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full max-w-sm rounded-lg py-2 px-3 text-sm"
            style={{ border: `1px solid ${BORDER}` }}
          />
        </div>
      )}

      {clients.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ backgroundColor: "#FFFFFF", border: `1px dashed ${BORDER}`, color: MUTED }}>
          {t("لا يوجد عملاء بعد.")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl shadow-sm" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr style={{ backgroundColor: NAVY, color: "#FFFFFF" }}>
                <SortHeader label={t("العميل")} sortKey="name_asc" />
                <th className="p-3 text-center font-bold">{t("المهندس المسؤول")}</th>
                <SortHeader label={t("التقدم بالموقع")} sortKey="progress_desc" />
                <th className="p-3 text-center font-bold">{t("المرحلة")}</th>
                <SortHeader label={t("الإجمالي")} sortKey="value_desc" />
                <th className="p-3 text-center font-bold">{t("المقايسة")}</th>
                <th className="p-3 text-center font-bold">{t("العرض التقديمي")}</th>
                <th className="p-3 text-center font-bold">{t("العقد")}</th>
                <th className="p-3 text-right font-bold">{t("رابط مجلد الملفات")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c, i) => {
                const calc = effectiveTotals(c, settings);
                const contractReady = c.stage === "تم التعاقد" || c.stage === "قيد التنفيذ" || c.stage === "تم التسليم";
                return (
                  <tr key={c.id} style={{ backgroundColor: i % 2 ? "#FFFFFF" : LIGHT, borderTop: `1px solid ${BORDER}` }}>
                    <td className="p-3 font-semibold">{c.name || "بدون اسم"}</td>
                    <td className="p-3 text-center text-xs text-muted">{c.engineer || "—"}</td>
                    <td className="p-3 text-center">
                      {c.progressPercent > 0 ? (
                        <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ backgroundColor: "#EDF2EE", color: "#4A6152" }}>{c.progressPercent}%</span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                    <td className="p-3 text-center"><Badge text={c.stage} color={STAGE_COLORS[c.stage] || MUTED} /></td>
                    <td className="p-3 text-center font-bold text-navy">{fmt(calc.grandTotal)} {t("ج.م")}</td>
                    <td className="p-3 text-center">
                      <button onClick={() => exportFullBOQ(c, settings, { includeCost: can(currentMember, "viewCostBasis"), priceBook })} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-bold" style={{ backgroundColor: "#EDF2EE", color: "#4A6152" }}>
                        <FileSpreadsheet size={13} /> {t("تحميل")}
                      </button>
                    </td>
                    <td className="p-3 text-center">
                      <button onClick={() => buildAndDownloadClientPptx(c, calc, settings)} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-bold" style={{ backgroundColor: "#DCE6F5", color: "#6B5B7B" }}>
                        <FileText size={13} /> {t("تحميل")}
                      </button>
                    </td>
                    <td className="p-3 text-center">
                      {contractReady ? (
                        <button onClick={() => generateContractDocx(c, calc, settings).then(d => downloadDocx(`عقد_${c.name || "عميل"}.docx`, d))} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-bold" style={{ backgroundColor: "#F6EAD6", color: "#7A5E22" }}>
                          <FileText size={13} /> {t("تحميل العقد")}
                        </button>
                      ) : (
                        <span className="text-xs text-muted">{t("بعد التعاقد")}</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          value={c.folderLink || ""}
                          onChange={e => onUpdate(c.id, { folderLink: e.target.value })}
                          placeholder={t("الصق رابط مجلد Google Drive هنا")}
                          className="flex-1 rounded-md px-2 py-1.5 text-xs"
                          style={{ border: `1px solid ${BORDER}` }}
                        />
                        {c.folderLink && (
                          <a href={c.folderLink} target="_blank" rel="noreferrer" className="text-navy">
                            <ExternalLink size={15} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 rounded-xl p-4 text-xs leading-6" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}`, color: MUTED }}>
        <AlertCircle size={14} className="mt-0.5 shrink-0" />
        <span>
          "المقايسة الكاملة" تُصدَّر بنفس الـ 44 بندًا المستخدمة في ملف المكتب الأساسي، بأسعار ومستويات هذا العميل تحديدًا.
          "العقد" يظهر تلقائيًا للتحميل بمجرد وصول العميل لمرحلة "تم التعاقد" من تبويب العملاء، ويكون مملوءًا بجدول الدفعات الفعلي المحسوب من إجمالي سعره.
          رابط مجلد الملفات مكان تخزّن فيه نسخ العرض التقديمي واستمارة التفضيلات ونموذج التسليم الخاصة بهذا العميل (Google Drive أو أي مساحة تخزين تستخدمها).
        </span>
      </div>
    </div>
  );
}

/* ============================= Lightweight SVG charts (no extra dependency) ============================= */
function StageValueChart({ stats }) {
  const maxVal = Math.max(1, ...STAGES.map(s => stats.byStage[s].value));
  return (
    <div className="flex flex-col gap-2.5">
      {STAGES.map(s => {
        const val = stats.byStage[s].value;
        const pct = (val / maxVal) * 100;
        return (
          <div key={s} className="flex items-center gap-3">
            <span className="shrink-0 text-xs font-semibold text-ink" style={{ width: 96 }}>{t(s)}</span>
            <div className="relative h-6 flex-1 overflow-hidden rounded bg-light">
              <div
                className="absolute inset-y-0 right-0 rounded transition-all"
                style={{ width: val > 0 ? `max(${pct}%, 4px)` : 0, backgroundColor: STAGE_COLORS[s] || NAVY }}
              />
            </div>
            <span className="shrink-0 text-left text-xs font-bold tabular-nums text-navy" style={{ width: 78 }}>
              {val > 0 ? fmt(val) : "—"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function MonthlyTrendChart({ clients, settings }) {
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("ar-EG", { month: "short" }) });
  }
  const byMonth = Object.fromEntries(months.map(m => [m.key, { count: 0, value: 0 }]));
  clients.forEach(c => {
    const key = (c.createdAt || "").slice(0, 7);
    if (byMonth[key]) {
      byMonth[key].count += 1;
      byMonth[key].value += effectiveTotals(c, settings).grandTotal;
    }
  });
  const maxVal = Math.max(1, ...months.map(m => byMonth[m.key].value));
  const label = (v) => v >= 1000000 ? (v / 1000000).toFixed(1) + "م" : v >= 1000 ? Math.round(v / 1000) + "ألف" : fmt(v);

  return (
    <div className="flex items-end justify-between gap-2" style={{ height: 190 }}>
      {months.map(m => {
        const val = byMonth[m.key].value;
        // 78% كحد أقصى لارتفاع العمود: يترك مساحة مضمونة للرقم فوقه مهما بلغت القيمة
        const pct = val > 0 ? Math.max((val / maxVal) * 78, 2) : 0;
        return (
          <div key={m.key} className="flex flex-1 flex-col items-center justify-end gap-1" style={{ height: "100%" }}>
            <span className="num" style={{ minHeight: 14, fontSize: 10.5, color: MUTED }}>
              {val > 0 ? label(val) : ""}
            </span>
            <div
              className="w-full transition-all"
              style={{ height: `${pct}%`, maxWidth: 46, backgroundColor: val > 0 ? INK : "transparent" }}
            />
            <span style={{ fontSize: 10.5, color: MUTED }}>{m.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ============================= App ============================= */
/* تبويبات كل قسم — تُبنى من الصلاحية والحالة لا من قائمة ثابتة */
function buildSubTabs(section, currentMember, license, isAdmin) {
  if (section === "office") {
    return [
      { key: "dashboard", label: "لوحة المتابعة", Icon: LayoutDashboard },
      ...(can(currentMember, "viewCostBasis")
        ? [{ key: "pricebook", label: "دفتر الأسعار", Icon: Ruler },
           { key: "resources", label: "مكتبة الموارد", Icon: FileSpreadsheet }] : []),
      { key: "settings", label: "الإعدادات", Icon: Settings },
      ...(license?.loaded && license.status !== "local"
        ? [{ key: "billing", label: "الاشتراك", Icon: CreditCard }] : []),
      ...(isAdmin ? [{ key: "admin", label: "إدارة المنصّة", Icon: ShieldCheck }] : []),
    ];
  }
  if (section === "clients") return [{ key: "clients", label: "كل العملاء", Icon: Users }];
  return [{ key: "contractors", label: "سجل المقاولين", Icon: Ruler }];
}

function AppInner() {
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [priceBook, setPriceBook] = useState(DEFAULT_PRICEBOOK);
  /*  مكتبة الموارد — أسعار الموردين التي تُشتقّ منها أسعار البنود.
      كان المحرّك موجودًا بلا مكانٍ يحفظ مكتبته، فلا يعمل أبدًا. */
  const [resources, setResources] = useState(DEFAULT_RESOURCES);

  /*  يُضبَط أثناء الرسم لا بعده: لو ضُبط في useEffect لرُسمت أوّل شاشة
      بأسعار الكتالوج ثم قفزت — ورقمٌ يقفز أمام عميلٍ جالس أسوأ من
      انتظارٍ قصير.  */
  useMemo(() => { setPricingContext({ lib: resources, book: priceBook }); return null; },
          [resources, priceBook]);
  const [tab, setTab] = useState("dashboard");
  const [section, setSection] = useState("office");   // office | clients | contractors
  /* دفتر المقاولين: بيانات مكتب لا بيانات مشروع، فيُخزَّن مستقلًا
     ويبقى بعد إغلاق المشاريع التي عمل فيها المقاول. */
  const [contractorBook, setContractorBook] = useState(EMPTY_BOOK);

  /* ═══ اللغة ═══
     الاختيار محفوظ محليًا ويُطبَّق على عنصر html نفسه، فينقلب اتجاه
     الصفحة كاملًا بلا شرط في كل شاشة. الخطّاف هنا ليعيد تصيير الشجرة
     عند التبديل — موضعه قبل أي return مبكّر التزامًا بقواعد الخطّافات. */
  const lang = useLang();
  useEffect(() => { applyDocumentLang(); }, [lang]);

  /* روابط أغلفة المشاريع — موقّتة لأن مساحة الصور خاصة.
     غيابها لا يعطّل شيئًا: المشروع بلا صورة يعرض واجهة معمارية مولَّدة. */
  const [coverUrls, setCoverUrls] = useState({});

  /* تحميل روابط الأغلفة عند توفّر المزامنة. الفشل صامت عمدًا:
     غلاف ناقص يجب ألّا يمنع المكتب من العمل. */
  useEffect(() => {
    let alive = true;
    const paths = clients.map(c => c.coverPath || c.lastPhotoPath).filter(Boolean);
    if (!paths.length || !photosAvailable()) { setCoverUrls({}); return; }
    signedUrls([...new Set(paths)]).then(u => { if (alive) setCoverUrls(u); }).catch(() => {});
    return () => { alive = false; };
  }, [clients]);

  const [selectedId, setSelectedId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [errorToast, setErrorToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [license, setLicense] = useState(LICENSE_UNKNOWN);
  const [isAdmin, setIsAdmin] = useState(false);
  /* readOnly: الاشتراك منتهٍ. الأزرار تختفي، والكتابة مرفوضة من قاعدة البيانات أصلًا. */
  const readOnly = license.loaded && !license.canWrite;
  /* مرجع حتى تراه الدوال المحفوظة بـ useCallback دون إعادة إنشائها */
  const readOnlyRef = useRef(readOnly);
  useEffect(() => { readOnlyRef.current = readOnly; }, [readOnly]);
  const [team, setTeam] = useState([]);
  const [pendingMembers, setPendingMembers] = useState([]);
  const [currentMember, setCurrentMember] = useState(null);
  const [pendingApproval, setPendingApproval] = useState(false);
  const cloud = isCloudMode();
  const simpleMode = cloud && isSimpleMode();

  const reloadAll = useCallback(async () => {
    const settingsVal = await storageGet("settings:global", DEFAULT_SETTINGS);
    setSettings(settingsVal);
    setPriceBook(await storageGet("settings:pricebook", DEFAULT_PRICEBOOK));
    setResources(await storageGet("settings:resources", DEFAULT_RESOURCES));
    setContractorBook(await storageGet("settings:contractors", EMPTY_BOOK));
    const keys = await storageListKeys("client:");
    const loaded = [];
    for (const k of keys) {
      const c = await storageGet(k, null);
      // الهجرة تحدث في الذاكرة عند القراءة، وتُحفظ عند أول تعديل.
      // لا نكتب على القرص هنا حتى لا نلمس بيانات لم يطلب المستخدم تغييرها.
      if (c) loaded.push(migrateClient(c));
    }
    loaded.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    setClients(loaded);
    if (!isCloudMode()) {
      const teamVal = await storageGet("settings:team", []);
      setTeam(teamVal);
      return teamVal;
    }
    return [];
  }, []);

  // Simple mode: zero-friction shared access for early testing. Any device that opens
  // this URL gets an anonymous Supabase session automatically — no signup, no approval,
  // full read/write for everyone. This intentionally has NO real access control; it exists
  // so the whole office can pile in and test the sheets/mood board/data together while the
  // real per-person login (see checkCloudStatus below) is switched off temporarily.
  const ensureSimpleSession = useCallback(async () => {
    const sb = getSupabase();
    const { data } = await withTimeout(sb.auth.getSession(), 8000);
    let user = data?.session?.user;
    if (!user) {
      const { data: signData, error } = await withTimeout(sb.auth.signInAnonymously(), 10000);
      if (error) {
        // الوضع المبسط مقفول على الخادم (وهو الصواب)، لكن هذا المتصفح لا يزال
        // يحمل إعدادًا قديمًا محفوظًا يطلبه. ننتقل تلقائيًا للوضع الكامل بدل
        // إظهار خطأ لا مخرج منه — المستخدم لا يجب أن يعرف شيئًا عن localStorage.
        const msg = String(error.message || "").toLowerCase();
        if (msg.includes("anonymous") || msg.includes("disabled")) {
          const cfg = getCloudConfig();
          if (cfg) setCloudConfig({ ...cfg, simpleMode: false });
          // simpleMode مشتقّة من localStorage وقت الرسم، لا حالة React — فإعادة
          // التحميل هي الطريقة الموثوقة لالتقاط الإعداد الجديد مرة واحدة.
          window.location.reload();
          return;
        }
        throw error;
      }
      user = signData.user;
    }
    let displayName = "";
    try { displayName = window.localStorage.getItem("boq_display_name") || ""; } catch {}
    setCurrentMember({ id: user.id, name: displayName || "زائر (وضع تجريبي)", role: "owner", email: "" });
    setPendingApproval(false);
  }, []);

  // Cloud mode: check this browser's actual signed-in Supabase user against the
  // server-side profiles table. Role comes only from the database, never from
  // anything the client claims — that's what closes the self-appointment hole.
  const checkCloudStatus = useCallback(async () => {
    const sb = getSupabase();
    const { data } = await withTimeout(sb.auth.getSession(), 8000);
    const user = data?.session?.user;
    if (!user) { setCurrentMember(null); setPendingApproval(false); return; }
    const profile = await fetchMyProfile(user.id);
    if (!profile || profile.role === "pending") {
      setCurrentMember(null);
      setPendingApproval(true);
      return;
    }
    setPendingApproval(false);
    setCurrentMember({ id: profile.id, name: profile.name, role: profile.role, email: profile.email });
    const all = await fetchAllProfiles();
    setTeam(all.filter(p => p.role !== "pending").map(p => ({ id: p.id, name: p.name, role: p.role, email: p.email })));
    setPendingMembers(all.filter(p => p.role === "pending"));
  }, []);

  const [connectionError, setConnectionError] = useState(false);
  const [connectionErrorDetail, setConnectionErrorDetail] = useState("");

  /*  مهلة الاتصال عشر ثوانٍ. عشر ثوانٍ أمام دوّارة صامتة تبدو للمستخدم
      عطلًا لا انتظارًا، فيغلق الصفحة قبل أن تنتهي. بعد أربع ثوانٍ نقول
      له ما يجري ونضع بين يديه مخرجًا فوريًا للعمل محليًا.  */
  const [slowStart, setSlowStart] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setConnectionError(false);
      setConnectionErrorDetail("");
      setSlowStart(false);
      const slowTimer = setTimeout(() => setSlowStart(true), 4000);
      try {
        if (simpleMode) {
          await withTimeout(ensureSimpleSession(), 10000);
          await withTimeout(reloadAll(), 10000);
        } else if (cloud) {
          await withTimeout(checkCloudStatus(), 10000);
          await withTimeout(reloadAll(), 10000);
        } else {
          const teamVal = await withTimeout(reloadAll(), 10000);
          const session = await storageGet("session:current", null);
          if (session && teamVal.some(m => m.id === session.memberId)) {
            setCurrentMember(teamVal.find(m => m.id === session.memberId));
          }
        }
      } catch (e) {
        console.error("startup failed", e);
        /*  كان هذا يُعلن الخطأ في الوضع السحابي وحده، فإخفاق القراءة
            على الجهاز يمرّ صامتًا: تُفتح الأداة فارغة بلا مشروع واحد
            ولا كلمة تفسير — وهذا أسوأ ما يراه مكتبٌ بياناته عنده.
            فالآن يُعلَن في الحالتين، وبنصٍّ يخصّ كلًّا منهما.  */
        setConnectionError(true);
        setConnectionErrorDetail(e?.message || String(e));
      }
      clearTimeout(slowTimer);
      setSlowStart(false);
      setLoading(false);
    })();
  }, [cloud, simpleMode, reloadAll, checkCloudStatus, ensureSimpleSession]);

  // Realtime sync: when cloud mode is active, refresh data automatically when any
  // teammate on another device changes clients, settings, or the team roster — and
  // instantly unlock a pending user's screen the moment an owner approves them.
  useEffect(() => {
    if (!cloud || (!currentMember && !pendingApproval)) return;
    const sb = getSupabase();
    let channel = sb.channel("kv-and-profile-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "kv" }, () => {
        reloadAll();
      });
    if (!simpleMode) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        checkCloudStatus();
      });
    }
    channel.subscribe();
    return () => { sb.removeChannel(channel); };
  }, [cloud, simpleMode, currentMember, pendingApproval, reloadAll, checkCloudStatus]);

  const saveTeam = async (next) => {
    setTeam(next);
    await storageSet("settings:team", next);
  };
  const addTeamMember = async (name, role, email) => {
    const member = { id: "m" + Date.now() + Math.floor(Math.random() * 1000), name, role, email: email || "" };
    await saveTeam([...team, member]);
    return member;
  };
  const removeTeamMember = async (id) => {
    await saveTeam(team.filter(m => m.id !== id));
  };
  const signIn = async (member) => {
    setCurrentMember(member);
    if (!cloud) await storageSet("session:current", { memberId: member.id });
  };
  const signOut = async () => {
    setCurrentMember(null);
    setPendingApproval(false);
    /* مسح كل ما يخصّ المكتب السابق قبل دخول مستخدم آخر.
       بدون هذا، يُكتب عمل المستخدم الجديد في مكتب من سبقه. */
    clearOrgCache();
    setClients([]);
    setSelectedId(null);
    setLicense(LICENSE_UNKNOWN);
    setIsAdmin(false);
    setTab("dashboard"); setSection("office");
    if (cloud) {
      const sb = getSupabase();
      await sb.auth.signOut();
    } else {
      await storageDelete("session:current");
    }
  };
  const approveMember = async (id, role) => {
    const ok = await approveProfile(id, role);
    if (ok) {
      showToast("تم قبول العضو");
      await checkCloudStatus();
    } else {
      showToast("تعذرت الموافقة — تأكد إنك مسجّل دخول كمالك مكتب");
    }
  };

  /*  الترخيص وصلاحية المنصّة يُقرآن من الخادم، وكلاهما يحتاج جلسة قائمة.

      كان الفحص يجري مرة واحدة عند تركيب الشاشة — أي قبل أن تُستعاد
      الجلسة من المتصفّح. فيردّ الخادم «لا جلسة» فيُفهم «لست مديرًا»،
      ويثبت على ذلك حتى إعادة تحميل الصفحة. وهذا هو سبب ظهور تبويب
      «إدارة المنصّة» مرة وغيابه مرة: سباق بين الفحص واستعادة الجلسة،
      لا عطل ثابت — ولذلك بدا عشوائيًا.

      الآن يُعاد الفحص كلما تغيّر من هو الداخل فعلًا.  */
  useEffect(() => {
    let alive = true;
    fetchLicense().then(l => { if (alive) setLicense(l); }).catch(() => {});
    amIPlatformAdmin().then(v => { if (alive) setIsAdmin(v); }).catch(() => {});
    return () => { alive = false; };
  }, [currentMember?.id, cloud]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2200); };
  const showError = (msg) => { setErrorToast(msg); setTimeout(() => setErrorToast(null), 5000); };

  /* أي عملية تلمس الشبكة أو التخزين تمر من هنا. قبل ذلك كان الفشل صامتًا:
     ينقطع الإنترنت في الموقع، فيظن المستخدم أن بياناته حُفظت وهي لم تُحفظ. */
  const guard = useCallback(async (fn, failMsg = "تعذّر إتمام العملية — تحقّق من الاتصال وأعد المحاولة") => {
    try {
      return await fn();
    } catch (err) {
      console.error("[operation failed]", err);
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      setErrorToast(offline ? "لا يوجد اتصال بالإنترنت — لم يتم الحفظ" : failMsg);
      setTimeout(() => setErrorToast(null), 5000);
      return undefined;
    }
  }, []);

  const saveClient = useCallback(async (client) => {
    if (readOnlyRef.current) {
      setErrorToast("الاشتراك منتهٍ — لا يمكن الحفظ. يمكنك التصدير والاحتفاظ ببياناتك.");
      setTimeout(() => setErrorToast(null), 5000);
      return;
    }
    setSaving(true);
    try {
      await storageSet("client:" + client.id, client);
    } catch (err) {
      console.error("[saveClient failed]", err);
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      setErrorToast(offline
        ? "⚠️ لا يوجد اتصال — التعديل الأخير لم يُحفظ. لا تغلق الصفحة."
        : "⚠️ تعذّر حفظ التعديل الأخير. لا تغلق الصفحة وأعد المحاولة.");
      setTimeout(() => setErrorToast(null), 6000);
    } finally {
      setSaving(false);
    }
  }, []);

  const updateClient = (id, patch) => {
    setClients(prev => {
      const before = prev.find(c => c.id === id);
      const next = prev.map(c => (c.id === id ? { ...c, ...patch } : c));
      const updated = next.find(c => c.id === id);
      saveClient(updated);
      if (patch.stage === "تم التعاقد" && before && before.stage !== "تم التعاقد") {
        showToast("🎉 العقد جاهز للتحميل — من تفاصيل العميل أو لوحة تحكم إكسل");
      }
      return next;
    });
  };

  // القالب اختياري: بدونه عميل فارغ، ومعه مقايسة كاملة جاهزة للتعديل
  const addClient = async (template = null) => {
    /*  حزام أمان فوق الإصلاح: ما ليس قالبًا لا يُعامل كقالب.
        الجذر أُصلح في موضع الزرّ، وهذا يمنع أن يعيده توصيلٌ خاطئ
        في المستقبل — فالعطل نفسه وقع في زرّ واحد من ثلاثة.  */
    const tpl = isTemplate(template) ? template : null;
    const c = tpl ? clientFromTemplate(tpl) : newClient();
    if (currentMember && currentMember.role === "engineer") {
      c.engineer = currentMember.name;
      c.engineerId = currentMember.id;
    }
    setClients(prev => [c, ...prev]);
    await saveClient(c);
    setSelectedId(c.id);
    setTab("clients"); setSection("clients");
    showToast(tpl ? `${t("عميل جديد من قالب")} "${t(tpl.name)}"` : t("تمت إضافة عميل جديد"));
  };

  const performDeleteClient = async (id) => {
    await guard(async () => {
      await storageDelete("client:" + id);
      setClients(prev => prev.filter(c => c.id !== id));
      if (selectedId === id) setSelectedId(null);
      showToast("تم حذف العميل");
    }, "تعذّر حذف العميل — لم يُحذف شيء. تحقّق من الاتصال.");
  };

  /* الحذف لا يحدث مباشرة أبدًا: يفتح حوار تأكيد يطلب كتابة اسم العميل. */
  const deleteClient = (id) => {
    const c = clients.find(x => x.id === id);
    if (!c) return;
    setConfirmState({
      title: "حذف العميل نهائيًا",
      body: `سيُحذف العميل "${c.name || "بدون اسم"}" وكل ما يخصّه: المقايسة، أوامر التغيير، الدفعات، الزيارات والصور. لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف نهائي",
      danger: true,
      requireText: c.name || "حذف",
      onConfirm: async () => { setConfirmState(null); await performDeleteClient(id); },
    });
  };

  const saveSettings = async (next) => {
    setSettings(next);
    const ok = await guard(async () => { await storageSet("settings:global", next); return true; },
      "تعذّر حفظ الإعدادات — تحقّق من الاتصال");
    if (ok) showToast("تم حفظ الإعدادات");
  };

  /*  النسخة الاحتياطية لا تُكتب إلا إن كان فيها ما يُحفظ.

      المكتب لا يفتح الملف ليعدّه — يقرأ رسالة النجاح ويطمئن. فإن كانت
      الرسالة تُقال بلا شرط، صارت وعدًا لا خبرًا. لذلك نعدّ ما خرج
      فعلًا، ونرفض الكتابة إن كان صفرًا والمكتب فيه عملاء، ونقول العدد
      في الرسالة — ليكون ما يراه دليلًا لا ادّعاءً. */
  const exportBackup = async () => {
    await guard(async () => {
      const entries = await storageGetAllEntries();

      const verdict = backupCheck(entries, clients.length);
      if (!verdict.ok) throw new Error(BACKUP_MESSAGE[verdict.code]);

      const payload = { app: "boq_office_db", version: 1, exportedAt: new Date().toISOString(), entries };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `نسخة_احتياطية_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(backupDone(verdict));
    }, "تعذّر تصدير النسخة الاحتياطية");
  };

  const importBackup = async (file) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text);

      /*  يُفحص الملف كاملًا قبل أن نكتب حرفًا — فالكتابة لا تراجُع بعدها.

          واسمه `backup` لا `file`: المعامل اسمه file، و`const file` هنا
          يحجبه داخل كتلة try كلّها، فينهار السطر الأول قبل أن يبدأ.
          صياغةٌ سليمة وانهيارٌ وقت التشغيل — مرّ من البناء ومن ٥٢٢
          اختبارًا، ولم يظهر إلا بالتجربة في متصفّح حقيقي. وهو ثاني مرّة
          يلدغنا فيها اسمٌ محليّ يحجب ما حوله.  */
      const backup = readBackupFile(payload);
      if (!backup.ok) { showToast(RESTORE_MESSAGE[backup.code] || "ملف غير صالح"); return; }

      /*  ونَعُدّ ما كُتب فعلًا. كان يكفي أن تمرّ الحلقة لتظهر رسالة نجاح،
          ولو فشلت كل كتابة في صمت.  */
      let written = 0, failed = 0;
      for (const [key, value] of backup.entries) {
        try { await storageSet(key, value); written++; }
        catch (e) { failed++; console.error("تعذّرت كتابة", key, e); }
      }
      const res = restoreOutcome(written, failed, backup.projects);
      if (!res.ok) { showToast(res.text); recordCrash(new Error(res.text), "استيراد نسخة"); }
      // reload from storage
      const settingsVal = await storageGet("settings:global", DEFAULT_SETTINGS);
      setSettings(settingsVal);
      const keys = await storageListKeys("client:");
      const loaded = [];
      for (const k of keys) {
        const c = await storageGet(k, null);
        /*  migrateClient هنا كما في التحميل العادي — وكان ناقصًا.

            والنسخة المستوردة هي أرجح مصدر لسجلّ ناقص: كُتبت بإصدار
            أقدم لم يكن يعرف scopeLevel بعد. فتدخل البيانات سليمة ثم
            تنهار الشاشة عند أول بند اسمه «تصميم» — ويبدو العطل كأنّ
            الاستيراد أفسد البيانات، وهي سليمة.

            وتعليق migrateClient نفسه كان يحذّر من هذا الطريق بالاسم:
            «من أين يأتي سجلّ ناقص؟ من نسخة احتياطية قديمة، أو استيراد».
            الحارس كان مكتوبًا، والباب الذي حذّر منه وحده بلا حارس.  */
        if (c) loaded.push(migrateClient(c));
      }
      loaded.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setClients(loaded);
      if (res.ok) showToast(res.text);
    } catch (e) {
      console.error(e);
      showToast("تعذّر قراءة ملف النسخة الاحتياطية");
    }
  };

  const selected = clients.find(c => c.id === selectedId) || null;

  const visibleClients = useMemo(() => {
    if (!currentMember || can(currentMember, "viewAllClients")) return clients;
    return clients.filter(c => ownsClient(c, currentMember));
  }, [clients, currentMember]);

  const pipelineStats = useMemo(() => {
    const byStage = Object.fromEntries(STAGES.map(s => [s, { count: 0, value: 0 }]));
    let totalValue = 0;
    visibleClients.forEach(c => {
      const calc = effectiveTotals(c, settings);
      const stage = STAGES.includes(c.stage) ? c.stage : STAGES[0];
      byStage[stage].count += 1;
      byStage[stage].value += calc.grandTotal;
      totalValue += calc.grandTotal;
    });
    return { byStage, totalValue, count: visibleClients.length };
  }, [visibleClients, settings]);

  /*  ═══ مُجمِّع مال المكتب — يجيب سؤال الصباح: «أين مالي؟» ═══
      لا محرّك جديد: يلفّ الدوال القائمة (contractValue · phasePaymentPlan ·
      phaseBudget) على كل عملاء المكتب ويجمع. يحترم العزل: يعمل على
      visibleClients وحدها — فمن لا يرى كل العملاء لا يُجمَّع له غير عملائه. */
  const moneyStats = useMemo(() => {
    let contracted = 0, collected = 0, spent = 0, profit = 0;
    const dueRows = [], pendingRows = [], overrunRows = [];
    for (const c of visibleClients) {
      const byPhase = effectiveByPhase(c, settings);
      const cv = contractValue(c);
      const plan = phasePaymentPlan(c, settings, byPhase);
      const budget = phaseBudget(c, byPhase);
      contracted += cv.total || 0;
      collected += plan.collected || 0;
      spent += budget.spent || 0;
      profit += (c.receipts || [])
        .filter(r => r.kind === "profit").reduce((s, r) => s + (Number(r.amount) || 0), 0);

      if ((plan.dueNow || 0) > 0.5)
        dueRows.push({ id: c.id, name: c.name || t("بدون اسم"), amount: plan.dueNow });
      if ((cv.pendingValue || 0) > 0.5)
        pendingRows.push({ id: c.id, name: c.name || t("بدون اسم"), amount: cv.pendingValue, count: cv.pendingCount });
      if ((budget.overruns || []).length)
        overrunRows.push({ id: c.id, name: c.name || t("بدون اسم"),
                           amount: budget.overruns.reduce((s, o) => s + (o.spent - o.planned), 0) });
    }
    dueRows.sort((a, b) => b.amount - a.amount);
    pendingRows.sort((a, b) => b.amount - a.amount);
    overrunRows.sort((a, b) => b.amount - a.amount);
    return {
      contracted, collected, spent, profit,
      remaining: Math.max(0, contracted - collected),
      dueRows, pendingRows, overrunRows,
    };
  }, [visibleClients, settings]);

  if (loading) {
    return (
      <div className="flex h-[600px] items-center justify-center" style={{ fontFamily: "inherit" }}>
        <div className="flex flex-col items-center gap-3 text-muted">
          <Loader2 className="animate-spin" size={28} />
          <div className="text-sm">{t("جاري تحميل بيانات العملاء…")}</div>
          {slowStart && (
            <div style={{ textAlign: "center", maxWidth: 320 }}>
              <div style={{ fontSize: 12, color: MUTED, lineHeight: 1.9, marginBottom: 10 }}>
                {t("الاتصال بالخادم يستغرق وقتًا أطول من المعتاد. ننتظر عشر ثوانٍ ثم نعرض لك الخيارات — أو ابدأ الآن على النسخة المحفوظة في هذا الجهاز.")}
              </div>
              <button
                onClick={() => { setLoading(false); setSlowStart(false); }}
                style={{ border: `1px solid ${LINE}`, background: PAPER, padding: "7px 16px",
                         fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
                {t("المتابعة ببيانات هذا الجهاز")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (connectionError) {
    return (
      <div className="flex min-h-[700px] items-center justify-center" style={{ backgroundColor: LIGHT }}>
        <div className="w-full max-w-md rounded-2xl p-8 text-center shadow-sm" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
          <div className="mb-2 text-lg font-bold" style={{ color: "#A8322B" }}>
            {cloud ? t("تعذر الاتصال بالخادم السحابي") : t("تعذّرت قراءة بياناتك من هذا الجهاز")}
          </div>
          <p className="mb-3 text-sm leading-6 text-muted">
            {cloud
              ? t("تأكد من صحة رابط ومفتاح Supabase في الإعدادات، ومن اتصالك بالإنترنت. بياناتك المحلية السابقة لم تتأثر.")
              : t("بياناتك لم تُمسح — لكن المتصفّح منع القراءة. جرّب إعادة المحاولة، أو افتح الأداة في نافذة عادية لا نافذة تصفّح خفي.")}
          </p>
          {connectionErrorDetail && (
            <div className="mb-5 rounded-lg p-3 text-left text-xs" style={{ backgroundColor: "#FCE9E9", color: "#8A1414", direction: "ltr", wordBreak: "break-word" }}>
              {connectionErrorDetail}
            </div>
          )}
          <button
            onClick={() => window.location.reload()}
            className="mb-2 w-full rounded-lg py-2.5 text-sm font-bold text-white"
            style={{ backgroundColor: "#4A6152" }}
          >
            {t("إعادة المحاولة")}
          </button>
          {cloud && (
            <button
              onClick={() => { setCloudConfig(null); window.location.reload(); }}
              className="w-full rounded-lg py-2.5 text-sm font-bold text-white bg-navy"
            >
              {t("تعطيل المزامنة السحابية والعودة للتخزين المحلي")}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (pendingApproval) {
    return <PendingApprovalScreen onSignOut={signOut} onRefresh={checkCloudStatus} />;
  }

  if (!currentMember) {
    return cloud
      ? <CloudAuthGate onAuthSuccess={checkCloudStatus} />
      : <IdentityGate team={team} onAddMember={addTeamMember} onSignIn={signIn} />;
  }

  /* تبويبات القسم الحالي — حساب عادي لا خطّاف:
     هذا الموضع يقع بعد return مبكّر، ووضع useMemo هنا يخالف قواعد
     الخطّافات ويُسقط التطبيق لحظة تسجيل الدخول. */
  const subTabs = buildSubTabs(section, currentMember, license, isAdmin);

  return (
    <div className="min-h-[700px] w-full" style={{ backgroundColor: PAPER, color: TEXT }}>
      {/* ═══ الترويسة ═══
          كتلة كحلية عريضة تحمل شعارًا وأقراصًا ملوّنة = مظهر لوحة تحكّم.
          المكاتب المعمارية تفعل العكس: شريط أبيض، اسم المكتب بوزن عادي،
          وخط شَعري واحد يفصله عمّا تحته. الانتباه للمحتوى لا للترويسة. */}
      <header style={{ backgroundColor: PAPER, borderBottom: `1px solid ${BORDER}` }}>
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-5 pb-3 sm:px-9">
          <div className="min-w-0">
            <div style={{ fontSize: 15.5, fontWeight: 600, letterSpacing: "-0.01em", color: INK }} className="truncate">
              {settings?.officeName || t("نظام متابعة العملاء والتسعير")}
            </div>
            <Eyebrow style={{ marginTop: 3 }}>{officeLine(settings)}</Eyebrow>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <LangToggle />
            <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i className="stagedot" style={{ backgroundColor: simpleMode ? DANGER : cloud ? SAGE : MUTED }} />
              {simpleMode ? t("وضع تجريبي مبسط (بدون صلاحيات)") : cloud ? t("مزامنة سحابية مفعّلة") : t("محلي (بدون مزامنة)")}
            </span>
            {simpleMode ? (
              <span className="eyebrow">{currentMember.name}</span>
            ) : (
              <button onClick={signOut} className="eyebrow" style={{ background: "none", border: "none", cursor: "pointer", color: INK }}>
                {currentMember.name} · {roleLabel(currentMember.role)} — {t("تبديل")}
              </button>
            )}
          </div>
        </div>

        {/* ═══ الأقسام الثلاثة ═══
            نص عارٍ تحته خط عند النشاط — لا أقراص ولا أيقونات ملوّنة. */}
        <nav className="-mx-1 flex overflow-x-auto px-5 sm:px-9" style={{ scrollbarWidth: "none" }} aria-label={t("الأقسام الرئيسية")} data-nav="sections">
          {SECTIONS.map(({ key, label }) => {
            const active = section === key;
            return (
              <button
                key={key}
                onClick={() => { setSection(key); setTab(SECTION_HOME[key]); }}
                aria-current={active ? "page" : undefined}
                className="navsec shrink-0"
                style={{ color: active ? INK : MUTED }}
              >
                {t(label)}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ═══ تبويبات القسم الحالي ═══ */}
      {subTabs.length > 1 && (
        <div className="flex overflow-x-auto border-b px-5 sm:px-9"
             style={{ backgroundColor: PAPER, borderColor: BORDER, scrollbarWidth: "none" }}
             aria-label={t("أقسام فرعية")} data-nav="subtabs">
          {subTabs.map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <button key={key} onClick={() => setTab(key)}
                aria-current={active ? "page" : undefined}
                className="navsub shrink-0"
                style={{ color: active ? INK : MUTED }}>
                {t(label)}
              </button>
            );
          })}
        </div>
      )}

      {toast && (
        <div className="fixed left-1/2 top-4 z-50 max-w-[92vw] -translate-x-1/2 rounded-lg px-4 py-2 text-center text-sm font-semibold text-white shadow-lg" style={{ backgroundColor: "#4A6152" }}>
          {toast}
        </div>
      )}

      {errorToast && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-[60] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white shadow-lg"
          style={{ backgroundColor: "#A8322B" }}
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{errorToast}</span>
          <button onClick={() => setErrorToast(null)} className="shrink-0 opacity-80" aria-label={t("إغلاق التنبيه")}>
            <X size={15} />
          </button>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title}
        body={confirmState?.body}
        confirmLabel={confirmState?.confirmLabel}
        danger={confirmState?.danger}
        requireText={confirmState?.requireText}
        onConfirm={confirmState?.onConfirm}
        onCancel={() => setConfirmState(null)}
      />

      <LicenseBanner license={license} onUpgrade={() => { setTab("billing"); setSection("office"); }} />

      <div className="px-5 py-8 sm:px-9 sm:py-11">
        {tab === "dashboard" && (
          <Dashboard stats={pipelineStats} money={moneyStats} onAdd={addClient} clients={visibleClients} settings={settings} onOpenClient={(id) => { setSelectedId(id); setTab("clients"); setSection("clients"); }} />
        )}

        {tab === "clients" && !selected && (
          <>
            <ClientList coverUrls={coverUrls} clients={visibleClients} onAdd={addClient} onSelect={setSelectedId} onDelete={deleteClient} settings={settings} />
            {visibleClients.length > 0 && (
              <div className="mt-8 border-t pt-6" style={{ borderColor: BORDER }}>
                <ClientsTable clients={visibleClients} settings={settings} currentMember={currentMember} priceBook={priceBook} onUpdate={updateClient} />
              </div>
            )}
          </>
        )}

        {tab === "clients" && selected && (
          <ClientDetail
            client={selected}
            settings={settings}
            saving={saving}
            team={team}
            currentMember={currentMember}
            priceBook={priceBook}
            contractorBook={contractorBook}
            allClients={clients}
            onBack={() => setSelectedId(null)}
            onChange={(patch) => updateClient(selected.id, patch)}
            onDelete={() => deleteClient(selected.id)}
          />
        )}

        {tab === "resources" && (
          <Resources
            lib={resources}
            book={priceBook}
            onSaveLib={async (next) => { setResources(next); await storageSet("settings:resources", next); }}
            onSaveBook={async (next) => { setPriceBook(next); await storageSet("settings:pricebook", next); }}
          />
        )}

        {tab === "pricebook" && (
          <PriceBookPanel
            clients={clients}
            book={priceBook}
            currentMember={currentMember}
            onSave={async (next) => { setPriceBook(next); await storageSet("settings:pricebook", next); }}
          />
        )}

        {tab === "billing" && (
          <React.Suspense fallback={
            <div className="flex h-64 items-center justify-center text-muted">
              <Loader2 className="animate-spin" size={24} />
            </div>
          }>
            <BillingPanel license={license} onToast={showToast} onError={showError} />
          </React.Suspense>
        )}

        {tab === "admin" && isAdmin && (
          <React.Suspense fallback={
            <div className="flex h-64 items-center justify-center text-sm text-muted">
              <Loader2 className="animate-spin" size={24} />
            </div>
          }>
            <AdminPanel onToast={showToast} onError={showError} />
          </React.Suspense>
        )}

        {tab === "contractors" && (
          <ContractorsRegistry
            clients={visibleClients}
            currentMember={currentMember}
            book={contractorBook}
            brand={{ name: settings?.officeName, image: settings?.landingImage }}
            onSaveBook={async (next) => {
              setContractorBook(next);
              await storageSet("settings:contractors", next);
            }}
            onOpenClient={(id) => { setSelectedId(id); setTab("clients"); setSection("clients"); }}
            onAddContractor={(clientId, contractor) => {
              const c = clients.find(x => x.id === clientId);
              if (!c) return;
              updateClient(clientId, { contractors: [...(c.contractors || []), contractor] });
              showToast("أُضيف المقاول إلى " + (c.name || "المشروع"));
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsPanel
            settings={settings} onSave={saveSettings}
            onExportBackup={exportBackup} onImportBackup={importBackup}
            clientCount={clients.length}
            team={team} currentMember={currentMember}
            onAddMember={addTeamMember} onRemoveMember={removeTeamMember}
            cloud={cloud}
            pendingMembers={pendingMembers} onApproveMember={approveMember}
            license={license}
          />
        )}
      </div>
    </div>
  );
}

/* ============================= Dashboard ============================= */
export function Dashboard({ stats, money, onAdd, clients, settings, onOpenClient }) {
  const recent = clients.slice(0, 5);
  const m = money || { contracted: 0, collected: 0, spent: 0, profit: 0, remaining: 0, dueRows: [], pendingRows: [], overrunRows: [] };
  const actions = [
    ...m.dueRows.map(r => ({ ...r, kind: "due" })),
    ...m.pendingRows.map(r => ({ ...r, kind: "pending" })),
    ...m.overrunRows.map(r => ({ ...r, kind: "overrun" })),
  ];
  return (
    <div>
      <SectionHead eyebrow={t("المكتب")}
                   title={t("أين مالك اليوم")}
                   subtitle={officeLine(settings)}>
        {/*  () => onAdd() لا onAdd.

             React يُمرّر حدث الضغطة كأول وسيط. و addClient وسيطه الأول
             «قالب»، فكان الحدث يصل مكان القالب — فيُقرأ tpl.levels من
             كائن حدثٍ لا يملكه، فينهار الزرّ ولا يُنشأ عميل.

             وهو أظهر زرّ في الأداة: لوحة المتابعة أول ما يُفتح كل صباح.  */}
        <button onClick={() => onAdd()} className="btn btn-primary shrink-0">
          <Plus size={15} /> {t("عميل جديد")}
        </button>
      </SectionHead>

      {/* ═══ شريط المال: خمسة أرقام تجيب سؤال الصباح قبل أي شيء ═══
          قيمة التعاقدات هي المتعاقَد عليه فعلًا (لا خط الأعمال المتفائل).
          المتبقّي تحصيله بالنحاسي لأنه ما يستدعي فعلًا. */}
      <div className="mb-9 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label={t("قيمة التعاقدات")} value={fmt(m.contracted)} sub={currency()} />
        <StatCard label={t("المحصّل")} value={fmt(m.collected)} sub={currency()} accent={SAGE} />
        <StatCard label={t("المتبقّي تحصيله")} value={fmt(m.remaining)} sub={currency()} accent={COPPER} />
        <StatCard label={t("المصروف")} value={fmt(m.spent)} sub={currency()} />
        <StatCard label={t("الربح المحقّق")} value={fmt(m.profit)} sub={currency()} accent={SAGE} />
      </div>

      {/* ═══ يحتاج إجراءً: المال المعرّض للخطر، كل سطر يقودك لصاحبه ═══ */}
      <div className="mb-11" style={{ borderTop: `2px solid ${INK}`, paddingTop: 14 }}>
        <div className="mb-3 h-section">{t("يحتاج إجراءً")}</div>
        {actions.length === 0 ? (
          <div className="text-sm" style={{ color: MUTED, padding: "6px 0 2px" }}>
            {t("لا شيء معلّق — كل المستحقّات محصّلة ولا تجاوزات")}
          </div>
        ) : (
          <div className="flex flex-col">
            {actions.map((a, i) => (
              <button key={a.kind + a.id + i} onClick={() => onOpenClient(a.id)}
                      className="flex items-center justify-between py-3 text-start transition-colors hover:opacity-60"
                      style={{ borderBottom: `1px solid ${LINE}`, background: "none", cursor: "pointer" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <i className="stagedot" style={{ backgroundColor:
                    a.kind === "due" ? COPPER : a.kind === "overrun" ? DANGER : MUTED }} />
                  <span style={{ minWidth: 0 }}>
                    <b className="truncate" style={{ fontWeight: 500, fontSize: 14 }}>{a.name}</b>
                    <span style={{ display: "block", fontSize: 11, color: MUTED }}>
                      {a.kind === "due" ? t("دفعة مستحقّة لم تُحصَّل")
                        : a.kind === "pending" ? `${t("أمر تغيير معلّق")}${a.count ? ` (${a.count})` : ""}`
                        : t("مرحلة تجاوزت ميزانيتها")}
                    </span>
                  </span>
                </span>
                <span className="num" style={{ fontSize: 14, whiteSpace: "nowrap",
                      color: a.kind === "overrun" ? DANGER : INK }}>
                  {fmt(a.amount)} {currency()}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ═══ خط الأعمال — يُخفَّض تحت المال لا فوقه ═══ */}
      <div className="mb-6 h-section" style={{ borderTop: `1px solid ${INK}`, paddingTop: 14 }}>
        {t("خط الأعمال")}
      </div>
      <div className="mb-10 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4 lg:grid-cols-7">
        <StatCard label={t("إجمالي العملاء")} value={stats.count} />
        <StatCard label={t("إجمالي قيمة خط الأعمال")} value={fmt(stats.totalValue)} sub={currency()} accent={COPPER} />
        {STAGES.map(s => (
          <StatCard key={s} label={t(s)} value={stats.byStage[s].count} sub={fmt(stats.byStage[s].value) + " " + currency()} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 14 }}>
          <div className="mb-5 h-section">{t("قيمة خط الأعمال حسب المرحلة")}</div>
          {stats.count > 0 ? <StageValueChart stats={stats} /> : (
            <div className="flex h-40 items-center justify-center text-sm text-muted">{t("لا يوجد بيانات بعد")}</div>
          )}
        </div>
        <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 14 }}>
          <div className="mb-5 h-section">{t("نمو خط الأعمال آخر 6 أشهر")}</div>
          {clients.length > 0 ? <div className="gridpaper"><MonthlyTrendChart clients={clients} settings={settings} /></div> : (
            <div className="flex h-40 items-center justify-center text-sm text-muted">{t("لا يوجد بيانات بعد")}</div>
          )}
        </div>
      </div>

      <div className="mt-10" style={{ borderTop: `1px solid ${INK}`, paddingTop: 14 }}>
        <div className="mb-4 h-section">{t("توزيع خط الأعمال حسب المرحلة (بعدد العملاء)")}</div>
        <div className="flex h-2 w-full overflow-hidden" style={{ backgroundColor: STONE }}>
          {STAGES.map(s => {
            const pct = stats.count ? (stats.byStage[s].count / stats.count) * 100 : 0;
            return pct > 0 ? <div key={s} style={{ width: pct + "%", backgroundColor: STAGE_COLORS[s] }} title={t(s)} /> : null;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          {STAGES.map(s => <Badge key={s} text={`${t(s)} (${stats.byStage[s].count})`} color={STAGE_COLORS[s]} />)}
        </div>
      </div>

      <div className="mt-10" style={{ borderTop: `1px solid ${INK}`, paddingTop: 14 }}>
        <div className="mb-3 h-section">{t("أحدث العملاء")}</div>
        {recent.length === 0 && <div className="text-sm" style={{ color: MUTED }}>{t("لا يوجد عملاء بعد")}</div>}
        <div className="flex flex-col">
          {recent.map(c => {
            const calc = effectiveTotals(c, settings);
            return (
              <button key={c.id} onClick={() => onOpenClient(c.id)}
                      className="flex items-center justify-between py-3 text-start transition-colors hover:opacity-60"
                      style={{ borderBottom: `1px solid ${BORDER}` }}>
                <div className="flex items-center gap-4">
                  <Badge text={c.stage} color={STAGE_COLORS[c.stage] || MUTED} />
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{c.name || t("بدون اسم")}</span>
                </div>
                <span className="num" style={{ fontSize: 13.5, color: INK }}>{fmt(calc.grandTotal)} {currency()}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================= Client list ============================= */
function ClientList({ clients, onAdd, onSelect, onDelete, settings, coverUrls = {} }) {
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [sortBy, setSortBy] = useState("date_desc");

  const visible = useMemo(() => {
    let list = clients.filter(c => {
      const matchesQuery = !query.trim() || (c.name || "").toLowerCase().includes(query.trim().toLowerCase()) ||
        (c.engineer || "").toLowerCase().includes(query.trim().toLowerCase());
      const matchesStage = !stageFilter || c.stage === stageFilter;
      return matchesQuery && matchesStage;
    });
    const calcOf = (c) => effectiveTotals(c, settings).grandTotal;
    switch (sortBy) {
      case "value_desc": list = [...list].sort((a, b) => calcOf(b) - calcOf(a)); break;
      case "value_asc": list = [...list].sort((a, b) => calcOf(a) - calcOf(b)); break;
      case "name_asc": list = [...list].sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar")); break;
      case "date_asc": list = [...list].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "")); break;
      default: list = [...list].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
    return list;
  }, [clients, query, stageFilter, sortBy, settings]);

  return (
    <div>
      <SectionHead
        eyebrow={`${visible.length}${visible.length !== clients.length ? ` / ${clients.length}` : ""}`}
        title={t("العملاء")}
        subtitle={t("مشاريع المكتب — اضغط أي مشروع لفتح تفاصيله")}>
        <button onClick={() => onAdd()} className="btn btn-primary">
          <Plus size={15} /> {t("عميل فارغ")}
        </button>
      </SectionHead>

      <div className="mb-7 flex flex-wrap items-center gap-2">
        {TEMPLATES.map(tpl => (
          <button
            key={tpl.id || tpl.name}
            onClick={() => onAdd(tpl)}
            className="btn"
            title={`${tpl.area} ${t("م²")}`}
          >
            {t(tpl.name)}
          </button>
        ))}
      </div>

      {clients.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1" style={{ minWidth: 180 }}>
            <input
              placeholder={t("بحث بالاسم أو المهندس المسؤول...")}
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="inp"
            />
          </div>
          <select value={stageFilter} onChange={e => setStageFilter(e.target.value)} className="inp" style={{ width: "auto", minWidth: 150 }}>
            <option value="">{t("كل المراحل")}</option>
            {STAGES.map(s => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="inp" style={{ width: "auto", minWidth: 150 }}>
            <option value="date_desc">{t("الأحدث أولاً")}</option>
            <option value="date_asc">{t("الأقدم أولاً")}</option>
            <option value="value_desc">{t("الأعلى قيمة")}</option>
            <option value="value_asc">{t("الأقل قيمة")}</option>
            <option value="name_asc">{t("الاسم (أ-ي)")}</option>
          </select>
        </div>
      )}

      {clients.length === 0 ? (
        <div className="py-20 text-center" style={{ borderTop: `1px solid ${BORDER}`, color: MUTED, fontSize: 13 }}>
          {t("لا يوجد عملاء بعد. اضغط \"عميل جديد\" للبدء.")}
        </div>
      ) : visible.length === 0 ? (
        <div className="py-20 text-center" style={{ borderTop: `1px solid ${BORDER}`, color: MUTED, fontSize: 13 }}>
          {t("لا يوجد عملاء مطابقين لهذا البحث/الفلتر.")}
        </div>
      ) : (
        /* شبكة المشاريع: الصورة أولًا بنسبة ثابتة، ثم البيانات تحتها كركن
           مخطط. لا صندوق يحيط بالبطاقة ولا ظل — الفراغ وحده يفصلها. */
        <div className="grid grid-cols-1 gap-x-7 gap-y-11 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(c => {
            const calc = effectiveTotals(c, settings);
            return (
              <button key={c.id} onClick={() => onSelect(c.id)}
                      className="text-start" style={{ cursor: "pointer", background: "none", border: "none", padding: 0 }}>
                <ProjectCover client={c} urls={coverUrls} height={null} ratio="4 / 3" />

                <div style={{ paddingTop: 13 }}>
                  <StagePill stage={c.stage} onDark={false} />
                  <div style={{ fontSize: 16.5, fontWeight: 500, marginTop: 6, letterSpacing: "-0.01em" }} className="truncate">
                    {c.name || t("بدون اسم")}
                  </div>
                  <div className="eyebrow truncate" style={{ marginTop: 1 }}>
                    {c.address || t("بدون عنوان")}
                  </div>

                  {(c.stage === "قيد التنفيذ" || c.progressPercent > 0) && (
                    <div style={{ marginTop: 11, height: 2, backgroundColor: STONE }}>
                      <div style={{ width: `${c.progressPercent || 0}%`, height: 2, backgroundColor: INK }} />
                    </div>
                  )}

                  <div className="metagrid" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))", columnGap: 14, marginTop: 13 }}>
                    <Meta label={t("المساحة")} value={`${c.area} ${t("م²")}`} />
                    <Meta label={t("المهندس")} value={c.engineer || "—"} />
                    <Meta label={calc.frozen ? "قيمة العقد" : "تقديري"} value={`${fmt(calc.grandTotal)} ${currency()}`} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══════════ معرض العميل ═══════════
   ما يراه العميل في بوابته. مفصول عن صور التوثيق الداخلي في مساحة
   معلنة، لأن بوابة العميل تُفتح بلا جلسة مستخدم فلا سبيل فيها لرابط
   موقّت. والفصل يحمي الخصوصية: ما يُرفع هنا يعلم المكتب أنه معروض.

   الترتيب مقصود أيضًا: أول صورة هي بطلة المعرض وتأخذ ضعف المساحة —
   فيقرأ العميل مشهدًا لا شبكة مربّعات متساوية. */
function ClientGallery({ client, onChange }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const gallery = client.gallery || [];

  const pick = async (ev) => {
    const files = Array.from(ev.target.files || []);
    ev.target.value = "";
    if (!files.length) return;
    setBusy(true); setErr("");
    const added = [];
    for (const f of files) {
      try { added.push(await uploadGalleryPhoto(client.id, f)); }
      catch (ex) { setErr(ex.message); }
    }
    if (added.length) onChange({ gallery: [...gallery, ...added] });
    setBusy(false);
  };

  const remove = async (item) => {
    await deleteGalleryPhoto(item.path);
    onChange({ gallery: gallery.filter(g => g.path !== item.path) });
  };

  const move = (i, dir) => {
    const next = [...gallery];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange({ gallery: next });
  };

  if (!photosAvailable()) return null;

  return (
    <div style={{ borderTop: `1px solid ${INK}`, paddingTop: 12, marginTop: 22 }}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="h-section">{t("معرض العميل")}</span>
        <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? t("جاري الرفع…") : "إضافة صور"}
        </button>
      </div>
      <div className="mb-3 text-[11px]" style={{ color: MUTED, lineHeight: 1.9 }}>
        {t("هذه الصور وحدها يراها العميل في بوابته. الأولى هي صورة الواجهة عنده.")}
      </div>

      {err && <div className="mb-2 text-[11px]" style={{ color: DANGER }}>{err}</div>}

      {gallery.length === 0 ? (
        <div className="py-8 text-center text-[12px]" style={{ color: MUTED }}>
          {t("لا صور بعد — ارفع لقطات التنفيذ أو مشاهد الريندر.")}
        </div>
      ) : (
        <div className="gallery">
          {gallery.map((g, i) => (
            <div key={g.path} className="frame" style={{ cursor: "default" }}>
              <img src={g.url || galleryPublicUrl(g.path)} alt="" loading="lazy" />
              <div style={{ position: "absolute", insetInlineStart: 6, top: 6, display: "flex", gap: 4 }}>
                <button onClick={() => move(i, -1)} title={t("تقديم")}
                        style={{ background: "rgba(10,9,8,.72)", color: "#fff", border: "none",
                                 width: 26, height: 26, cursor: "pointer", fontSize: 13 }}>›</button>
                <button onClick={() => move(i, 1)} title={t("تأخير")}
                        style={{ background: "rgba(10,9,8,.72)", color: "#fff", border: "none",
                                 width: 26, height: 26, cursor: "pointer", fontSize: 13 }}>‹</button>
                <button onClick={() => remove(g)} title={t("حذف")}
                        style={{ background: "rgba(158,43,34,.85)", color: "#fff", border: "none",
                                 width: 26, height: 26, cursor: "pointer", fontSize: 13 }}>✕</button>
              </div>
              {i === 0 && (
                <span style={{ position: "absolute", insetInlineEnd: 6, top: 6, background: "rgba(10,9,8,.72)",
                               color: "#fff", fontSize: 9.5, padding: "3px 8px", letterSpacing: ".1em" }}>
                  {t("الواجهة")}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pick} />
    </div>
  );
}

/* ═══════════ غلاف المشروع ═══════════
   لماذا مكوّن كامل لا زر رفع؟ لأن ثلاثة أشياء كانت تفشل بصمت:

     ١· الزر كان يظهر فقط في الوضع السحابي، فمن يعمل محليًا لا يرى
        وسيلة لإضافة صورة أصلًا ويظن الميزة غير موجودة.
     ٢· فشل الرفع كان يظهر بعد اختيار الملف — بعد أن يكون المستخدم
        بذل جهدًا — بدل أن يُعرَف الخلل قبله.
     ٣· من لم يُنشئ مساحة التخزين بعد كان يقف بلا بديل. ولذلك أُضيف
        لصق رابط صورة: يعمل بلا أي إعداد، وبلا استهلاك مساحة.

   منطقة الصورة نفسها صارت قابلة للضغط — لأن الفراغ الذي يقول
   «أضف صورة المشروع» يُتوقَّع منه أن يستجيب للضغط. */
function ProjectHeader({ client, coverUrl, calc, onChange }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [urlMode, setUrlMode] = useState(false);
  const [urlVal, setUrlVal] = useState(client.coverUrl || "");
  const canUpload = photosAvailable();

  const pick = async (ev) => {
    const file = (ev.target.files || [])[0];
    ev.target.value = "";
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const res = await uploadPhoto(client.id, "cover", file);
      onChange({ coverPath: res.path, coverUrl: "" });
      setMsg("");
    } catch (ex) {
      /* لا نكتفي برسالة الخادم: نفحص المساحة ونقول ما العمل */
      const st = await bucketStatus();
      setMsg(st.ok ? (ex.message || "تعذّر الرفع") : st.message);
    }
    setBusy(false);
  };

  const openPicker = () => {
    if (!canUpload) { setUrlMode(true); setMsg("الوضع محلي — استخدم رابط صورة، أو فعّل المزامنة السحابية للرفع"); return; }
    fileRef.current?.click();
  };

  const saveUrl = () => {
    onChange({ coverUrl: urlVal.trim(), coverPath: urlVal.trim() ? "" : client.coverPath });
    setUrlMode(false);
  };

  const shown = client.coverUrl || coverUrl || "";

  return (
    <div className="mb-9">
      <div onClick={openPicker} style={{ cursor: "pointer" }} title={t("صورة الغلاف")}>
        <ProjectCover client={{ ...client, coverUrl: shown || undefined }} height={null} ratio="16 / 7">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <StagePill stage={client.stage} onDark={!!shown} />
              <div className="truncate" style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", marginTop: 4 }}>
                {client.name || t("بدون اسم")}
              </div>
            </div>
          </div>
        </ProjectCover>
      </div>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <MetaGrid cols={4} style={{ flex: "1 1 420px", columnGap: 22 }} items={[
          { label: t("المساحة"), value: `${client.area} ${t("م²")}` },
          { label: "المهندس", value: client.engineer || "—" },
          { label: "الحالة", value: t(client.stage) },
          { label: calc.frozen ? "قيمة العقد" : "تقديري", value: `${fmt(calc.grandTotal)} ${currency()}` },
        ]} />

        <div className="flex flex-col items-stretch gap-2" style={{ minWidth: 220 }}>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={busy} onClick={openPicker}>
              {busy ? t("جاري الرفع…") : t("رفع صورة")}
            </button>
            <button type="button" className="btn" onClick={() => setUrlMode(v => !v)}>
              {t("رابط صورة")}
            </button>
            {shown && (
              <button type="button" className="btn"
                      onClick={() => { onChange({ coverUrl: "", coverPath: "" }); setUrlVal(""); }}
                      style={{ color: DANGER, borderColor: DANGER }}>
                {t("حذف")}
              </button>
            )}
          </div>

          {urlMode && (
            <div className="flex items-center gap-2">
              <input className="inp" placeholder="https://…" value={urlVal}
                     onChange={e => setUrlVal(e.target.value)} style={{ marginBottom: 0 }} />
              <button type="button" className="btn btn-primary" onClick={saveUrl}>{t("حفظ")}</button>
            </div>
          )}

          {msg && <div style={{ fontSize: 11, color: DANGER, lineHeight: 1.7 }}>{msg}</div>}
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
    </div>
  );
}

/* ═══════════ تنبيهات التسعير ═══════════
   لا يمنع شيئًا — يعرض للمراجعة فقط. المكتب أدرى بسعره، لكن
   صفرًا زائدًا في الإدخال خطأ صامت يكلّف عقدًا كاملًا. */
function PriceAnomalies({ client, allClients, priceBook, currentMember }) {
  const outliers = useMemo(
    () => priceOutliers(client, ITEMS, allClients || [], priceBook || DEFAULT_PRICEBOOK),
    [client, allClients, priceBook]
  );
  if (!can(currentMember, "editUnitPrice") || outliers.length === 0) return null;
  return (
    <div className="sheet mt-4 p-3" style={{ borderColor: "#8A5A2B" }}>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: "#8A5A2B" }}>
        <AlertCircle size={14} /> {t("أسعار تستحق المراجعة")}
      </div>
      {outliers.map(o => (
        <div key={o.id} className="flex flex-wrap items-baseline gap-x-2 text-[11px]">
          <span className="code">{o.id}</span>
          <span className="font-semibold text-ink">{o.name}</span>
          <span className="num text-muted">
            أدخلت <b style={{ color: "#A8322B" }}>{fmt(o.entered)}</b> {t("— المعتاد لديك قرابة")} <b>{fmt(o.reference)}</b>
          </span>
        </div>
      ))}
      <div className="mt-1.5 text-[10px] text-muted">
        {t("قد يكون مقصودًا. هذا تنبيه لا منع.")}
      </div>
    </div>
  );
}

function ProjectSpine({ client }) {
  const idx = Math.max(0, STAGES.indexOf(client.stage));
  return (
    <div className="sheet mb-4 p-3">
      <div className="flex items-center">
        {STAGES.map((st, i) => {
          const done = i < idx, here = i === idx;
          const color = done || here ? (STAGE_COLORS[st] || NAVY) : "var(--color-line-firm)";
          return (
            <React.Fragment key={st}>
              <div className="flex flex-col items-center" style={{ minWidth: 0, flex: "0 0 auto" }}>
                <span
                  style={{
                    width: here ? 12 : 8, height: here ? 12 : 8, borderRadius: "50%",
                    backgroundColor: done || here ? color : "#FFFFFF",
                    border: `2px solid ${color}`,
                  }}
                />
                <span
                  className="mt-1 whitespace-nowrap text-[10px]"
                  style={{ color: here ? color : "var(--color-muted)", fontWeight: here ? 700 : 500 }}
                >
                  {t(st)}
                </span>
              </div>
              {i < STAGES.length - 1 && (
                <span className="mx-1 flex-1" style={{ height: 2, backgroundColor: i < idx ? (STAGE_COLORS[STAGES[i + 1]] || NAVY) : "var(--color-line)" }} />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* ما عُلّق على هذه النقطة من أحداث موثّقة */}
      {(client.contract || (client.variations || []).length > 0 || client.progressPercent > 0) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t pt-2 text-[10px]" style={{ borderColor: "var(--color-line)" }}>
          {client.contract && <span className="text-muted">{t("عقد مجمّد ·")} <b className="num text-ink">{client.contract.signedAt}</b></span>}
          {(client.variations || []).length > 0 && (
            <span className="text-muted">{t("أوامر تغيير ·")} <b className="num text-ink">{(client.variations || []).length}</b></span>
          )}
          {client.progressPercent > 0 && (
            <span className="text-muted">{t("تنفيذ ·")} <b className="num text-ink">{client.progressPercent}%</b>{client.lastVisitAt ? ` حتى ${client.lastVisitAt}` : ""}</span>
          )}
        </div>
      )}
    </div>
  );
}

function ClientDetail({ client, settings, priceBook, contractorBook, allClients, saving, team, currentMember, onBack, onChange, onDelete }) {
  const calc = useMemo(() => effectiveTotals(client, settings), [client, settings]);
  const margin = useMemo(() => {
    if (!can(currentMember, "viewCostBasis")) return null;
    const list = catalogueWithCustom(priceBook);
    const rows = list.map(it => resolveItem(client, it, Number(client.area) || 0));
    return projectMargin(priceBook, rows, Object.fromEntries(list.map(i => [i[5], i])));
  }, [client, priceBook, currentMember]);
  const [innerTab, setInnerTab] = useState("pricing"); // pricing | site

  /* ═══ غلاف المشروع ═══
     الرابط موقّت لأن التخزين خاص، فيُطلب عند فتح المشروع لا مرة واحدة.
     موضع الخطّاف هنا قبل أي return مبكّر التزامًا بقواعد الخطّافات. */
  const [coverUrl, setCoverUrl] = useState("");
  const coverPath = client.coverPath || client.lastPhotoPath;
  useEffect(() => {
    let alive = true;
    if (!coverPath || !photosAvailable()) { setCoverUrl(""); return; }
    signedUrls([coverPath]).then(u => { if (alive) setCoverUrl(u[coverPath] || ""); }).catch(() => {});
    return () => { alive = false; };
  }, [coverPath]);

  /* ورقة المصروفات تُدرج فقط لمن يرى أساس التكلفة — المهندس يصدّر المقايسة
     والتحصيل، ولا يصدّر ما دفعه المكتب لمورديه. */
  const exportExcel = () => exportFullBOQ(client, settings, { includeCost: can(currentMember, "viewCostBasis"), priceBook });

  return (
    <div>
      <button onClick={onBack} className="eyebrow mb-6 flex items-center gap-1"
              style={{ background: "none", border: "none", cursor: "pointer" }}>
        <ChevronLeft size={13} /> {t("رجوع")}
      </button>

      <ProjectHeader client={client} coverUrl={coverUrl} calc={calc} onChange={onChange} />

      {(client.stage === "تم التعاقد" || client.stage === "قيد التنفيذ" || client.stage === "تم التسليم") && (
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3 py-4"
             style={{ borderTop: `1px solid ${INK}`, borderBottom: `1px solid ${BORDER}` }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 500 }}>{t("العقد جاهز للتحميل بجدول دفعات محسوب فعليًا")}</div>
            <div className="num" style={{ fontSize: 11.5, color: MUTED, marginTop: 2 }}>
              {fmt(calc.grandTotal)} {currency()} {t("— ملف Word قابل للتعديل")}
            </div>
          </div>
          <button
            onClick={() => generateContractDocx(client, calc, settings).then(d => downloadDocx(`عقد_${client.name || "عميل"}.docx`, d))}
            className="btn btn-primary">
            <FileText size={15} /> {t("تحميل العقد")}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* left: basic info */}
        <div className="lg:col-span-1">
          <div className="sheet p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-sm font-bold text-navy">{t("بيانات العميل")}</div>
              <div className="flex items-center gap-2">
                {saving && <Loader2 className="animate-spin text-muted" size={14} />}
                <button onClick={onDelete} className="text-gray-300 hover:text-red-500"><Trash2 size={16} /></button>
              </div>
            </div>
            <Field label={t("اسم العميل")}><input className="inp" value={client.name} onChange={e => onChange({ name: e.target.value })} /></Field>
            <Field label={t("رقم الهاتف")}><input className="inp" value={client.phone} onChange={e => onChange({ phone: e.target.value })} /></Field>
            <Field label={t("عنوان المشروع")}><input className="inp" value={client.address} onChange={e => onChange({ address: e.target.value })} /></Field>
            <Field label={t("المساحة (م²)")}><input type="number" inputMode="decimal" className="inp" value={client.area} onChange={e => onChange({ area: e.target.value })} /></Field>
            <Field label={t("مرحلة العميل")}>
              <select
                className="inp"
                value={client.stage}
                onChange={e => {
                  const stage = e.target.value;
                  // عند أول وصول لـ"تم التعاقد" تُلتقط لقطة مجمّدة للمقايسة
                  // والإعدادات. بعدها لا تتغير أرقام العقد مهما عُدّلت الأسعار.
                  if (stage === "تم التعاقد" && !client.contract) {
                    onChange({ stage, contract: buildContractSnapshot(client, settings, currentMember?.name || "") });
                  } else {
                    onChange({ stage });
                  }
                }}
              >
                {STAGES.map(s => <option key={s} value={s}>{t(s)}</option>)}
              </select>
            </Field>
            <Field label={t("المهندس المسؤول")}>
              <select
                className="inp"
                value={client.engineerId || ""}
                onChange={e => {
                  const m = team.find(x => x.id === e.target.value);
                  onChange({ engineerId: e.target.value, engineer: m ? m.name : "" });
                }}
              >
                <option value="">{t("— غير محدد —")}</option>
                {team.map(m => <option key={m.id} value={m.id}>{m.name}{m.role === "owner" ? ` (${t("المالك")})` : ""}</option>)}
              </select>
            </Field>
            <Field label={t("الأسلوب المفضل")}><input className="inp" value={client.style} onChange={e => onChange({ style: e.target.value })} /></Field>
            <Field label={t("ملاحظات")}>
              <textarea className="inp" rows={3} value={client.notes} onChange={e => onChange({ notes: e.target.value })} />
            </Field>
          </div>

          <PortalAccessPanel kind="client" id={client.id} name={client.name}
                             brand={{ name: settings?.officeName, image: settings?.landingImage }}
                             onError={(m) => window.alert(m)} />

          <ClientGallery client={client} onChange={onChange} />

          <button className="btn mt-4 w-full"
                  onClick={() => window.open(`${doorUrls().base}?preview=client&id=${client.id}`, "_blank", "noopener")}>
            {t("معاينة بوابة العميل")}
          </button>

          <button onClick={exportExcel} className="btn mt-5 w-full">
            <Download size={15} /> {t("تصدير")} — Excel
          </button>
          <button onClick={() => buildAndDownloadClientPptx(client, calc, settings)} className="btn mt-2 w-full">
            <FileText size={15} /> {t("تصدير")} — PowerPoint
          </button>
          <div className="mt-2 flex items-start gap-1.5 text-xs text-muted">
            <AlertCircle size={13} className="mt-0.5 shrink-0" />
            {t("كل الملفات هنا تُبنى لحظيًا من بيانات هذا العميل — أي تعديل بالمستويات أو الأسعار يظهر فورًا في أي ملف جديد تصدّره، بلا حاجة لتحديث يدوي.")}
          </div>
        </div>

        {/* right: scope selection + calc */}
        <div className="lg:col-span-2">
          <ProjectSpine client={client} />
          <div className="mb-4 flex gap-1 rounded-lg p-1 bg-light">
            <button
              onClick={() => setInnerTab("pricing")}
              className="flex-1 rounded-md py-2 text-sm font-bold transition-colors"
              style={{ backgroundColor: innerTab === "pricing" ? NAVY : "transparent", color: innerTab === "pricing" ? "#FFFFFF" : TEXT }}
            >
              {t("التسعير والمقايسة")}
            </button>
            <button
              onClick={() => setInnerTab("site")}
              className="flex-1 rounded-md py-2 text-sm font-bold transition-colors"
              style={{ backgroundColor: innerTab === "site" ? NAVY : "transparent", color: innerTab === "site" ? "#FFFFFF" : TEXT }}
            >
              {t("سجل متابعة الموقع")}{client.progressPercent > 0 ? ` (${client.progressPercent}%)` : ""}
            </button>
            {client.contract && (
              <button
                onClick={() => setInnerTab("finance")}
                className="flex-1 rounded-md py-2 text-sm font-bold transition-colors"
                style={{ backgroundColor: innerTab === "finance" ? NAVY : "transparent", color: innerTab === "finance" ? "#FFFFFF" : TEXT }}
              >
                {t("المالية")}
              </button>
            )}
          </div>

          {innerTab === "finance" && client.contract && (
            <FinancePanel
              client={client}
              settings={settings}
              priceBook={priceBook}
              contractorBook={contractorBook}
              currentMember={currentMember}
              onChange={onChange}
            />
          )}

          {innerTab === "pricing" && (
            <>
          {/*  الطراز قبل المستوى: العميل يختار «كيف يبدو»، والمكتب يترجمه
               إلى «كم يكلّف». ووضعُهما متجاورين يُظهر الفجوة إن وُجدت.  */}
          <StyleRow client={client} onChange={onChange} />

          <div className="sheet p-4">
            <div className="mb-3 text-sm font-bold text-navy">{t("مستوى التشطيب لكل نطاق عمل")}</div>
            <div className="flex flex-col gap-3">
              {SCOPES.map(scope => (
                <div key={scope} className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 bg-light">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={client.scopeIncluded[scope]}
                      onChange={e => onChange({ scopeIncluded: { ...client.scopeIncluded, [scope]: e.target.checked } })}
                    />
                    <span className="text-sm font-semibold">{t(scope)}</span>
                  </div>
                  <div className="flex gap-1">
                    {LEVELS.map(lv => (
                      <button
                        key={lv}
                        disabled={!client.scopeIncluded[scope]}
                        onClick={() => onChange({ scopeLevel: { ...client.scopeLevel, [scope]: lv } })}
                        className="rounded-md px-2.5 py-1 text-xs font-bold transition-colors disabled:opacity-30"
                        style={{
                          backgroundColor: client.scopeLevel[scope] === lv ? LEVEL_COLORS[lv] : "#FFFFFF",
                          color: client.scopeLevel[scope] === lv ? "#FFFFFF" : TEXT,
                          border: `1px solid ${client.scopeLevel[scope] === lv ? LEVEL_COLORS[lv] : BORDER}`,
                        }}
                      >
                        {t(lv)}
                      </button>
                    ))}
                  </div>
                  <div className="w-full text-left text-sm font-bold sm:w-auto text-navy">
                    {client.scopeIncluded[scope] ? `${fmt(calc.byScope[scope])} ${t("ج.م")}` : "—"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <PhaseBOQ client={client} settings={settings} currentMember={currentMember} onChange={onChange} />
          <CostAnalysis client={client} priceBook={priceBook} currentMember={currentMember} />

          <PriceAnomalies client={client} allClients={allClients} priceBook={priceBook} currentMember={currentMember} />
          <RoomSchedule client={client} onChange={onChange} />
          <FullItemBOQ client={client} onChange={onChange} currentMember={currentMember} />

          <div className="mt-4 rounded-xl p-4 bg-navy">
            <div className="mb-3 text-sm font-bold text-white">{t("ملخص السعر")}</div>
            <SummaryRow label={t("إجمالي بنود التنفيذ")} value={calc.execTotal} />
            <SummaryRow label={t("أتعاب الإشراف الهندسي")} value={calc.supervision} />
            <SummaryRow label={t("احتياطي أعمال غير منظورة")} value={calc.contingency} />
            <SummaryRow label={t("التصميم")} value={calc.byScope["تصميم"]} />
            <SummaryRow label={t("الفرش والأثاث")} value={calc.byScope["الفرش والأثاث"]} />
            <div className="my-2 h-px" style={{ backgroundColor: "#6B5B7B" }} />
            <SummaryRow label={t("الإجمالي قبل الضريبة")} value={calc.subtotal} bold />
            <SummaryRow label={t("ضريبة القيمة المضافة")} value={calc.vat} />
            <div className="mt-3 flex items-center justify-between px-3 py-2.5 bg-gold" style={{ borderRadius: 2 }}>
              <span className="text-sm font-bold" style={{ color: "#1C1B19" }}>{t("الإجمالي النهائي المستحق")}</span>
              <span className="num text-lg font-bold" style={{ color: "#1C1B19" }}>{fmt(calc.grandTotal)} {t("ج.م")}</span>
            </div>

            {/* الهامش — الرقم الذي لم يكن النظام يعرفه إطلاقًا.
                يُعرض فقط لمن يملك صلاحية رؤية التكلفة: المهندس المنفّذ لا يراه. */}
            {can(currentMember, "viewCostBasis") && margin && (
              <div className="sheet mt-3 p-3">
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="lbl">{t("هامش الربح المتوقع")}</span>
                  {margin.ratio == null ? (
                    <span className="text-sm font-semibold text-muted">{t("غير معروف")}</span>
                  ) : (
                    <span
                      className="num text-lg font-semibold"
                      style={{ color: marginHealth(margin.ratio, priceBook.minMargin) === "ok" ? "#4A6152"
                             : marginHealth(margin.ratio, priceBook.minMargin) === "thin" ? "#8A5A2B" : "#A8322B" }}
                    >
                      {(margin.ratio * 100).toFixed(1)}%
                    </span>
                  )}
                </div>
                {margin.ratio != null && (
                  <div className="mb-2 flex justify-between text-xs text-muted">
                    <span>{t("تكلفة")} <b className="num">{fmt(margin.cost)}</b></span>
                    <span>{t("ربح")} <b className="num">{fmt(margin.profit)}</b></span>
                  </div>
                )}
                {/* الصدق هنا أهم من الرقم: نقول بوضوح كم من المشروع نعرف تكلفته */}
                {!margin.complete && (
                  <div className="text-[10px]" style={{ color: "#7A5E22" }}>
                    {margin.coverage === 0
                      ? `${t("لا توجد تكاليف مُدخلة —")} ${margin.unknownItems.length} ${t("بندًا. أدخلها من دفتر الأسعار.")}`
                      : `${t("الهامش يخص")} ${(margin.coverage * 100).toFixed(0)}${t("% من قيمة المشروع فقط —")} ${margin.unknownItems.length} ${t("بندًا بلا تكلفة.")}`}
                  </div>
                )}
                {margin.weakItems.length > 0 && (
                  <div className="mt-2 border-t pt-2 text-[10px]" style={{ borderColor: "var(--color-line)", color: "#A8322B" }}>
                    بنود تحت الحد الأدنى للهامش: {margin.weakItems.slice(0, 3).map(w => w.name).join(" · ")}
                  </div>
                )}
              </div>
            )}
          </div>
            </>
          )}

          {innerTab === "site" && <SiteVisitLog client={client} onChange={onChange} />}
        </div>
      </div>

      <style>{`
        .inp { width: 100%; margin-top: 4px; margin-bottom: 12px; padding: 10px 2px; border: none; border-bottom: 1px solid #C9C6C0; border-radius: 0; background: transparent; font-size: 13.5px; font-family: inherit; color: #14110F; }
        .inp:focus { outline: none; border-bottom: 2px solid #14110F; }
      `}</style>
    </div>
  );
}

/* ============================= Site visit log ============================= */
/* ═══════════ صور الزيارة ═══════════
   الروابط موقّتة لأن مساحة التخزين خاصة — صور مواقع العملاء ليست محتوى عامًا.
   الضغط يحدث في المتصفح قبل الرفع (انظر data/photos.js). */
function VisitPhotos({ clientId, visit }) {
  const [items, setItems] = useState([]);
  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const available = photosAvailable();

  const refresh = useCallback(async () => {
    if (!available) return;
    const list = await listPhotos(clientId, visit.id);
    setItems(list);
    if (list.length) setUrls(await signedUrls(list.map(i => i.path)));
  }, [clientId, visit.id, available]);

  useEffect(() => { refresh(); }, [refresh]);

  const onPick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true); setErr("");
    let saved = 0;
    for (const f of files) {
      try { await uploadPhoto(clientId, visit.id, f); saved++; }
      catch (ex) { setErr(ex.message); }
    }
    setBusy(false);
    if (saved) await refresh();
  };

  const remove = async (path) => {
    if (await deletePhoto(path)) refresh();
  };

  if (!available) return null;

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn" style={{ border: "1px solid var(--color-line)", color: NAVY, cursor: "pointer" }}>
          <UploadCloud size={14} /> {busy ? "جاري الرفع…" : "إضافة صور"}
          <input type="file" accept="image/*" multiple className="hidden" onChange={onPick} disabled={busy} />
        </label>
        {items.length > 0 && <span className="text-[10px] text-muted">{items.length} {t("صورة")}</span>}
      </div>
      {err && <div className="mt-1 text-[10px]" style={{ color: "#A8322B" }}>{err}</div>}
      {items.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {items.map(it => (
            <div key={it.path} className="relative" style={{ width: 84, height: 84 }}>
              {urls[it.path] ? (
                <a href={urls[it.path]} target="_blank" rel="noreferrer">
                  <img src={urls[it.path]} alt={t("صورة موقع")} style={{ width: 84, height: 84, objectFit: "cover", border: "1px solid var(--color-line)", borderRadius: 2 }} />
                </a>
              ) : (
                <div className="bg-light" style={{ width: 84, height: 84, borderRadius: 2 }} />
              )}
              <button
                onClick={() => remove(it.path)}
                className="absolute text-white"
                style={{ top: 2, left: 2, background: "rgba(0,0,0,.55)", borderRadius: 2, padding: "1px 3px" }}
                aria-label={t("حذف الصورة")}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SiteVisitLog({ client, onChange }) {
  const [visits, setVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(() => newVisit(client.id));

  const reload = useCallback(async () => {
    setLoadingVisits(true);
    const v = await loadVisits(client.id);
    setVisits(v);
    setLoadingVisits(false);
  }, [client.id]);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { setDraft(newVisit(client.id)); setShowForm(false); }, [client.id]);

  // التقدّم يُشتق دائمًا من أحدث زيارة — لا يرتفع فقط، بل يعكس الواقع.
  // تصحيح نسبة خاطئة أو حذف زيارة يُرجع الرقم كما ينبغي.
  const syncProgress = async () => {
    const all = await loadVisits(client.id);
    const { percent, lastVisitAt } = progressFromVisits(all);
    if (percent !== (client.progressPercent || 0) || lastVisitAt !== (client.lastVisitAt || "")) {
      onChange({ progressPercent: percent, lastVisitAt });
    }
  };

  const submitVisit = async () => {
    const visit = { ...draft, percent: Number(draft.percent) || 0 };
    await saveVisit(visit);
    await syncProgress();
    setDraft(newVisit(client.id));
    setShowForm(false);
    reload();
  };

  const removeVisit = async (id) => {
    await deleteVisitEntry(client.id, id);
    await syncProgress();
    reload();
  };

  return (
    <div className="mt-5 rounded-xl p-4" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="text-sm font-bold text-navy">{t("سجل متابعة الموقع")}</div>
          {client.progressPercent > 0 && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: "#EDF2EE", color: "#4A6152" }}>
              نسبة الإنجاز الحالية: {client.progressPercent}%
            </span>
          )}
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white bg-navy">
          <Plus size={14} /> {t("تسجيل زيارة جديدة")}
        </button>
      </div>

      {showForm && (
        <div className="mb-4 rounded-lg p-3 bg-light">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t("تاريخ الزيارة")}>
              <input type="date" className="inp" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Field label={t("اسم المهندس القائم بالزيارة")}>
              <input className="inp" value={draft.engineer} onChange={e => setDraft({ ...draft, engineer: e.target.value })} />
            </Field>
            <Field label={`نسبة الإنجاز الإجمالية: ${draft.percent}%`}>
              <input type="range" min="0" max="100" step="5" className="w-full" value={draft.percent} onChange={e => setDraft({ ...draft, percent: Number(e.target.value) })} />
            </Field>
            <Field label={t("مجلد صور خارجي (اختياري — الرفع المباشر متاح بعد الحفظ)")}>
              <input className="inp" placeholder={t("رابط Google Drive أو مشابه")} value={draft.photoLink} onChange={e => setDraft({ ...draft, photoLink: e.target.value })} />
            </Field>
          </div>
          <Field label={t("ملاحظات الزيارة")}>
            <textarea className="inp" rows={3} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} />
          </Field>
          <button onClick={submitVisit} disabled={!draft.date} className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-40" style={{ backgroundColor: "#4A6152" }}>
            {t("حفظ الزيارة")}
          </button>
        </div>
      )}

      {loadingVisits ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted">
          <Loader2 className="animate-spin" size={16} /> {t("جاري تحميل السجل…")}
        </div>
      ) : visits.length === 0 ? (
        <div className="rounded-lg p-6 text-center text-sm" style={{ backgroundColor: LIGHT, color: MUTED }}>
          {t("لا يوجد زيارات مسجّلة بعد لهذا العميل.")}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {visits.map(v => (
            <div key={v.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg p-3 bg-light">
              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span>{v.date}</span>
                  <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white bg-navy">{v.percent}%</span>
                  {v.engineer && <span className="text-xs font-normal text-muted">{t("بواسطة")} {v.engineer}</span>}
                </div>
                {v.notes && <div className="mt-1 text-xs leading-5 text-ink">{v.notes}</div>}
                {v.photoLink && (
                  <a href={v.photoLink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-navy">
                    <ExternalLink size={12} /> {t("مجلد خارجي")}
                  </a>
                )}
                <VisitPhotos clientId={client.id} visit={v} />
              </div>
              <button onClick={() => removeVisit(v.id)} className="text-gray-300 hover:text-red-500"><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================= Identity gate (local role simulation) ============================= */
function IdentityGate({ team, onAddMember, onSignIn }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const createOwner = async () => {
    if (!name.trim()) return;
    setBusy(true);
    const member = await onAddMember(name.trim(), "owner");
    await onSignIn(member);
    setBusy(false);
  };

  return (
    <div className="flex min-h-[700px] w-full items-center justify-center" style={{ backgroundColor: LIGHT }}>
      <div className="w-full max-w-md rounded-2xl p-8 shadow-sm" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
        <div className="mb-1 text-center text-lg font-bold text-navy">{t("نظام متابعة العملاء والتسعير")}</div>
        <div className="mb-6 text-center text-xs text-muted">{t("مكتب الاستشارات المعمارية")}</div>

        {team.length === 0 ? (
          <>
            <div className="mb-4 text-sm font-semibold text-ink">{t("أول مرة تفتح الأداة — أدخل اسمك لإنشاء حساب مالك المكتب")}</div>
            <input className="inp" placeholder={t("اسمك الكامل")} value={name} onChange={e => setName(e.target.value)} />
            <button disabled={busy || !name.trim()} onClick={createOwner} className="mt-3 w-full rounded-lg py-2.5 text-sm font-bold text-white disabled:opacity-40 bg-navy">
              {t("بدء استخدام النظام كمالك للمكتب")}
            </button>
          </>
        ) : (
          <>
            <div className="mb-3 text-sm font-semibold text-ink">{t("من أنت؟")}</div>
            <div className="flex flex-col gap-2">
              {team.map(m => (
                <button key={m.id} onClick={() => onSignIn(m)} className="flex items-center justify-between rounded-lg px-4 py-2.5 text-sm font-semibold" style={{ border: `1px solid ${BORDER}` }}>
                  <span>{m.name}</span>
                  <Badge text={roleLabel(m.role)} color={(ROLES[m.role] || ROLES.engineer).color} />
                </button>
              ))}
            </div>
            <div className="mt-4 text-center text-xs text-muted">
              مش لاقي اسمك؟ اطلب من مالك المكتب يضيفك من تبويب "الإعدادات".
            </div>
          </>
        )}
        <style>{`
          .inp { width: 100%; margin-top: 4px; margin-bottom: 12px; padding: 10px 2px; border: none; border-bottom: 1px solid #C9C6C0; border-radius: 0; background: transparent; font-size: 13.5px; font-family: inherit; color: #14110F; }
          .inp:focus { outline: none; border-bottom: 2px solid #14110F; }
        `}</style>
      </div>
    </div>
  );
}

/* ============================= Cloud auth gate (real login, shared across devices) ============================= */
export function CloudAuthGate({ onAuthSuccess }) {
  const [mode, setMode] = useState("signin"); // signin | signup
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState(false);
  const [joinMode, setJoinMode] = useState("join"); // join = بكود دعوة | create = مكتب جديد
  const [inviteCode, setInviteCode] = useState("");
  const [officeName, setOfficeName] = useState("");

  const handleSignIn = async () => {
    setError(""); setBusy(true);
    try {
      const sb = getSupabase();
      const { error: err } = await withTimeout(sb.auth.signInWithPassword({ email: email.trim(), password }), 10000);
      if (err) { setError("تعذّر تسجيل الدخول — " + authErrorText(err)); setBusy(false); return; }
      await onAuthSuccess();
    } catch (e) {
      setError("تعذر الاتصال بالخادم — تأكد من صحة رابط ومفتاح Supabase في الإعدادات ومن اتصالك بالإنترنت. (" + (e?.message || "") + ")");
    }
    setBusy(false);
  };

  const handleSignUp = async () => {
    setError(""); setBusy(true);
    try {
      const sb = getSupabase();
      const { data, error: err } = await withTimeout(
        sb.auth.signUp({
          email: email.trim(),
          password,
          options: { data: {
            name: name.trim(),
            invite_code: joinMode === "join" ? inviteCode.trim().toUpperCase() : "",
            office_name: joinMode === "create" ? officeName.trim() : "",
          } },
        }),
        10000
      );
      if (err) { setError("تعذّر إنشاء الحساب — " + authErrorText(err)); setBusy(false); return; }
      if (!data.session) {
        setPendingConfirm(true);
        setBusy(false);
        return;
      }
      await onAuthSuccess();
    } catch (e) {
      setError("تعذر الاتصال بالخادم — تأكد من صحة رابط ومفتاح Supabase في الإعدادات ومن اتصالك بالإنترنت. (" + (e?.message || "") + ")");
    }
    setBusy(false);
  };

  return (
    /* باب فريق المكتب بنفس تقسيمة بوابتَي العميل والمقاول: نصف يحمل
       الهوية ونصف للنموذج. ثلاثة أبواب بثلاث هيئات مختلفة كانت تبدو
       ثلاثة أنظمة لا نظامًا واحدًا. */
    <div className="loginsplit">
      <aside className="loginart">
        <div className="blueprint" />
        <div className="loginartveil" />
        <div className="loginartbody">
          <Eyebrow style={{ color: "#DCD6CC" }}>{t("باب فريق المكتب")}</Eyebrow>
          <div className="loginartname">{t("نظام متابعة العملاء والتسعير")}</div>
          <div className="loginartline">
            {t("المشاريع والمقايسات والتحصيل ودفتر المقاولين — بحساب بريد وكلمة سر.")}
          </div>
          <a href={doorUrls().base} className="eyebrow"
             style={{ color: "#FFFFFF", display: "inline-block", marginTop: 18,
                      borderBottom: "1px solid rgba(255,255,255,.5)", textDecoration: "none" }}>
            {t("لست من فريق المكتب؟ اختر بابك ←")}
          </a>
        </div>
      </aside>

      <main className="loginform">
      <div className="w-full max-w-md">
        <div className="mb-1 text-center text-lg font-bold text-navy">{t("نظام متابعة العملاء والتسعير")}</div>
        <div className="mb-1 flex items-center justify-center gap-1.5 text-xs" style={{ color: "#4A6152" }}>
          <Wifi size={13} /> {t("وضع المزامنة السحابية مفعّل")}
        </div>
        <div className="mb-6 text-center text-xs text-muted">{t("مكتب الاستشارات المعمارية")}</div>

        {pendingConfirm ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                 style={{ backgroundColor: "#ECFDF5" }}>
              <Mail size={26} style={{ color: "#047857" }} />
            </div>
            <div className="mb-2 text-base font-bold text-navy">{t("تفقّد بريدك الإلكتروني")}</div>
            <p className="mb-4 text-sm leading-6 text-muted">
              أرسلنا رابط تأكيد إلى <span className="font-bold" style={{ color: TEXT }}>{email}</span>.
              اضغط الرابط لتفعيل حسابك، ثم عد إلى هنا لتسجيل الدخول.
            </p>
            <div className="rounded-lg p-3 text-right text-xs leading-6" style={{ backgroundColor: "#F8FAFC", color: MUTED }}>
              <div className="mb-1 font-bold" style={{ color: TEXT }}>{t("لم تجد الرسالة؟")}</div>
              • تحقّق من مجلد البريد المزعج (Spam)<br />
              • قد تستغرق دقيقة أو دقيقتين<br />
              {t("• تأكّد من صحة البريد الذي كتبته")}
            </div>
            <button
              onClick={() => { setPendingConfirm(false); setMode("signin"); }}
              className="mt-4 w-full rounded-lg py-2.5 text-sm font-bold"
              style={{ border: `1px solid ${BORDER}`, color: TEXT }}>
              {t("أكّدت بريدي — سجّل الدخول")}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex rounded-lg p-1 bg-light">
              <button onClick={() => setMode("signin")} className="flex-1 rounded-md py-1.5 text-sm font-bold" style={{ backgroundColor: mode === "signin" ? NAVY : "transparent", color: mode === "signin" ? "#FFFFFF" : TEXT }}>{t("تسجيل الدخول")}</button>
              <button onClick={() => setMode("signup")} className="flex-1 rounded-md py-1.5 text-sm font-bold" style={{ backgroundColor: mode === "signup" ? NAVY : "transparent", color: mode === "signup" ? "#FFFFFF" : TEXT }}>{t("حساب جديد")}</button>
            </div>

            {mode === "signup" && (
              <>
                <input className="inp" placeholder={t("اسمك الكامل")} value={name} onChange={e => setName(e.target.value)} />

                <div className="mb-3 flex gap-1 rounded-lg p-1" style={{ backgroundColor: "#F1F5F9" }}>
                  <button onClick={() => setJoinMode("join")} className="flex-1 rounded-md py-1.5 text-xs font-bold"
                    style={{ backgroundColor: joinMode === "join" ? "#FFFFFF" : "transparent", color: TEXT }}>
                    {t("انضمام لمكتب")}
                  </button>
                  <button onClick={() => setJoinMode("create")} className="flex-1 rounded-md py-1.5 text-xs font-bold"
                    style={{ backgroundColor: joinMode === "create" ? "#FFFFFF" : "transparent", color: TEXT }}>
                    {t("مكتب جديد")}
                  </button>
                </div>

                {joinMode === "join" ? (
                  <>
                    <input className="inp tracking-widest" placeholder={t("كود الدعوة")} value={inviteCode}
                      onChange={e => setInviteCode(e.target.value.toUpperCase())} />
                    <div className="mb-3 flex items-start gap-1.5 text-xs leading-5 text-muted">
                      <ShieldCheck size={13} className="mt-0.5 shrink-0" />
                      {t("اطلب الكود من مالك مكتبك. بعد التسجيل يظل حسابك بانتظار موافقته.")}
                    </div>
                  </>
                ) : (
                  <>
                    <input className="inp" placeholder={t("اسم المكتب")} value={officeName}
                      onChange={e => setOfficeName(e.target.value)} />
                    <div className="mb-3 flex items-start gap-1.5 text-xs leading-5 text-muted">
                      <ShieldCheck size={13} className="mt-0.5 shrink-0" />
                      {t("ستكون مالك هذا المكتب، وتبدأ بتجربة مجانية ١٤ يومًا. بياناتك معزولة تمامًا عن أي مكتب آخر.")}
                    </div>
                  </>
                )}
              </>
            )}
            <input className="inp" type="email" placeholder={t("البريد الإلكتروني")} value={email} onChange={e => setEmail(e.target.value)} />
            <input className="inp" type="password" placeholder={t("كلمة المرور")} value={password} onChange={e => setPassword(e.target.value)} />
            {error && <div className="mb-3 text-xs font-semibold" style={{ color: "#A8322B" }}>{error}</div>}
            <button
              disabled={busy || !email.trim() || !password}
              onClick={mode === "signin" ? handleSignIn : handleSignUp}
              className="mt-1 w-full rounded-lg py-2.5 text-sm font-bold text-white disabled:opacity-40 bg-navy"
            >
              {busy ? "جاري التنفيذ…" : mode === "signin" ? "دخول" : "إنشاء الحساب والدخول"}
            </button>
          </>
        )}
        <button
          onClick={() => { setCloudConfig(null); window.location.reload(); }}
          className="mt-4 w-full text-center text-xs font-semibold underline text-muted"
        >
          {t("تعذّر الدخول؟ ارجع مؤقتًا للوضع المحلي")}
        </button>
        <style>{`
          .inp { width: 100%; margin-top: 4px; margin-bottom: 12px; padding: 10px 2px; border: none; border-bottom: 1px solid #C9C6C0; border-radius: 0; background: transparent; font-size: 13.5px; font-family: inherit; color: #14110F; }
          .inp:focus { outline: none; border-bottom: 2px solid #14110F; }
        `}</style>
      </div>
      </main>
    </div>
  );
}

/* ============================= Pending approval screen ============================= */
function PendingApprovalScreen({ onSignOut, onRefresh }) {
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    const interval = setInterval(() => { onRefresh(); }, 15000);
    return () => clearInterval(interval);
  }, [onRefresh]);

  return (
    <div className="flex min-h-[700px] w-full items-center justify-center" style={{ backgroundColor: LIGHT }}>
      <div className="w-full max-w-md rounded-2xl p-8 text-center shadow-sm" style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}>
        <div className="mb-3 flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: "#FAF3E4" }}>
            <Loader2 size={26} className="animate-spin" style={{ color: "#7A5E22" }} />
          </div>
        </div>
        <div className="mb-2 text-lg font-bold text-navy">{t("حسابك بانتظار الموافقة")}</div>
        <p className="mb-5 text-sm leading-6 text-muted">
          {t("تم إنشاء حسابك بنجاح، لكن لازم مالك المكتب يوافق عليك أولاً قبل ما تقدر تدخل على بيانات العملاء. الصفحة هتفتح تلقائيًا فور الموافقة — تقدر تسيبها مفتوحة أو ترجع بعد شوية.")}
        </p>
        <button
          onClick={async () => { setChecking(true); await onRefresh(); setChecking(false); }}
          className="mb-2 w-full rounded-lg py-2.5 text-sm font-bold text-white disabled:opacity-50 bg-navy"
          disabled={checking}
        >
          {checking ? "جاري التحقق…" : "تحقق الآن"}
        </button>
        <button onClick={onSignOut} className="w-full text-center text-xs font-semibold underline text-muted">
          {t("تسجيل الخروج")}
        </button>
      </div>
    </div>
  );
}

/* ============================= Settings ============================= */
/* ──────────────────── طراز التصميم في الأداة ────────────────────
   العميل يختاره من بوابته، والمكتب يراه هنا — ويملك تغييره إن اتُّفق
   على غيره في اجتماع. والمهم ليس العرض بل التنبيه: «اختار كلاسيك
   والمقايسة اقتصادي» إنذارٌ مبكّر لفجوة توقّعات، وهي أكثر ما يُفسد
   التسليم، وأرخص ما يُعالَج قبل التوقيع. */
function StyleRow({ client, onChange }) {
  const [open, setOpen] = useState(false);
  useLang();
  const choice = client.designChoice || null;
  const chosen = choice ? styleById(choice.styleId) : null;

  /*  مستوى «الغالب» للمقارنة: أكثر مستوى تكرارًا بين النطاقات المشمولة.
      لا متوسط حسابي — المستويات أسماء لا أرقام، ومتوسطها لا معنى له.  */
  const level = (() => {
    const counts = {};
    for (const sc of SCOPES) {
      if (!client.scopeIncluded?.[sc]) continue;
      const lv = client.scopeLevel?.[sc];
      if (lv) counts[lv] = (counts[lv] || 0) + 1;
    }
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || "";
  })();
  const fit = chosen ? styleFit(chosen.id, level) : { ok: true, note: "" };

  const pick = (id) => {
    onChange({ designChoice: { styleId: id, note: "", by: "office", at: new Date().toISOString() } });
    setOpen(false);
  };

  return (
    <div className="sheet mb-3 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-navy">{t("طراز التصميم")}</div>
        <button onClick={() => setOpen(v => !v)} className="btn text-xs">
          {open ? t("إغلاق") : chosen ? t("تغيير الطراز") : t("اختيار طراز")}
        </button>
      </div>

      {chosen ? (
        <div className="flex flex-wrap items-center gap-3">
          <div style={{ width: 132, border: `1px solid ${BORDER}`, flexShrink: 0 }}>
            <StylePlate style={chosen} height={82} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="text-sm font-semibold">{t(chosen.name)}</div>
            <div className="text-xs" style={{ color: MUTED, marginTop: 2 }}>
              {choice.by === "client" ? choiceLabel(choice) : t("اختاره المكتب")}
            </div>
          </div>
        </div>
      ) : (
        <div className="text-xs leading-6" style={{ color: MUTED }}>
          {t("لم يختر العميل طرازًا بعد. يظهر له في بوابته، أو اخترْه أنت هنا إن اتُّفق عليه في اجتماع.")}
        </div>
      )}

      {!fit.ok && (
        <div className="mt-3 p-3 text-xs leading-6"
             style={{ border: `1px solid ${DANGER}`, color: DANGER }}>
          ⚠️ {t(fit.note)}
        </div>
      )}

      {open && (
        <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(128px, 1fr))" }}>
          {STYLES.map(st => (
            <button key={st.id} onClick={() => pick(st.id)} type="button"
                    style={{ padding: 0, background: "#FFFFFF", cursor: "pointer", textAlign: "start",
                             fontFamily: "inherit", width: "100%",
                             border: `1px solid ${chosen && chosen.id === st.id ? INK : BORDER}` }}>
              <StylePlate style={st} height={76} />
              <span style={{ display: "block", padding: "6px 8px", fontSize: 12 }}>{t(st.name)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================= Stability wrapper ============================= */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("App crashed:", error, info);
    /*  يُسجَّل على الجهاز ليظهر في «حالة النظام» — فالسجل الذي
        لا يراه أحد لا يُصلِح شيئًا.  */
    recordCrash(error, this.props.where || "أداة المكتب");
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, textAlign: "center", color: "#1C1B19" }}>
          <h2 style={{ color: "#A8322B", marginBottom: 10 }}>{t("حدث خطأ غير متوقع في التطبيق")}</h2>
          <p style={{ color: "#6E6A63", marginBottom: 16 }}>
            {t("بياناتك محفوظة بأمان في المتصفح ولم تتأثر. حاول تحديث الصفحة، ولو استمرت المشكلة استخدم نسخة احتياطية سابقة من تبويب الإعدادات.")}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ backgroundColor: "#A8553A", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px", fontWeight: "bold", cursor: "pointer" }}
          >
            {t("إعادة تحميل الصفحة")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}


function StorageUnsupported() {
  return (
    <div style={{ padding: 40, textAlign: "center", color: "#1C1B19" }}>
      <h2 style={{ color: "#A8322B", marginBottom: 10 }}>{t("هذا المتصفح لا يدعم التخزين الدائم")}</h2>
      <p style={{ color: "#6E6A63" }}>
        {t("يرجى فتح هذه الأداة من متصفح حديث (Chrome / Edge / Firefox / Safari) خارج وضع التصفح الخفي، لضمان حفظ بياناتك بشكل دائم.")}
      </p>
    </div>
  );
}

export default function App() {
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    if (!("indexedDB" in window)) setSupported(false);
  }, []);

  /* ═══ الأبواب الثلاثة ═══
     موقع واحد يخدم ثلاث فئات، ولكل فئة رابطها:
       ?app=1            فريق المكتب
       ?portal=client    العميل
       ?portal=contractor المقاول
     ومن يفتح الجذر بلا معامل يرى الصفحة الافتتاحية فيختار بابه.
     كل بوابة تُحمَّل عند طلبها وحدها فلا تُثقل الأخرى. */
  const route = routeOf();

  if (route === "client" || route === "contractor") {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: "#83807A" }}>…</div>}>
          <Portal kindHint={route} />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (route === "preview") {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: "#83807A" }}>…</div>}>
          <PortalPreview />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (route === "landing") {
    return (
      <ErrorBoundary>
        <React.Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: "#83807A" }}>…</div>}>
          <Landing />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (!supported) return <StorageUnsupported />;
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
export { SettingsPanel, Badge, Field, OfficePassword, SiteScreenCard, SystemCheck, TeamInvite, CrashPanel };
export { PhaseSpend, PhaseBOQ, PhaseCollection, CostAnalysis, ContractorLedger, DayLabourForm, InvoicePhoto, KindBar, SummaryRow };
export { ContractorsRegistry, ContractorRecordForm, NewContractorForm, PortalAccessPanel, Stars, StatCard };
export { PriceBookPanel, FullItemBOQ, RoomSchedule, FinancePanel };
