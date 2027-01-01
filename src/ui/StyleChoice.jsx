/* ════════════════════════════════════════════════════════════════════════
   اختيار الطراز — في بوابة العميل

   اليوم يحدث هذا في واتساب: يرسل العميل لقطات من بنترست، ويردّ المكتب
   بصور، ثم يُبنى على الفهم لا على المكتوب. وعند التسليم يقول أحدهما
   «أنا قلت» ويقول الآخر «أنت فهمت» — ولا ورقة بينهما.

   فالغرض هنا ليس تجميل الشاشة، بل أن يصير الاختيار مكتوبًا بتاريخه.
   والفائدة الأولى للمكتب لا للعميل: موافقة مؤرّخة تقطع النزاع.

   وثلاثة قرارات في البناء:
     • الاختيار لا يُحفظ بالضغطة الأولى — تُفتح البطاقة أولًا ليقرأ ما
       يعنيه الطراز فعلًا: خاماته وما يميّزه. فاختيارٌ من صورة وحدها
       ليس اختيارًا، وهو أصل سوء الفهم لا علاجه.
     • يمكن تغييره ما دام العقد لم يُوقَّع، ويُعرض آخر اختيار بتاريخه.
     • وبعد التوقيع يُعرض ولا يُغيَّر: تغيير الطراز بعد العقد أمرُ تغيير
       له ثمن، ومكانه المكتب لا البوابة.
   ══════════════════════════════════════════════════════════════════════ */

import React, { useState } from "react";
import { INK, PAPER, LINE, LINE_FIRM, MUTED, SAGE, DANGER, COPPER } from "./tokens.js";
import { t, useLang, getLang } from "./i18n.js";
import { STYLES, styleById, choiceLabel } from "../domain/styles.js";
import StylePlate from "./StylePlate.jsx";

const card = { border: `1px solid ${LINE}`, background: PAPER };

function Chips({ items, color }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
      {items.map((x, i) => (
        <span key={i} style={{ fontSize: 11.5, color: color || MUTED, border: `1px solid ${LINE}`,
                               padding: "3px 9px", lineHeight: 1.6 }}>{x}</span>
      ))}
    </div>
  );
}

export default function StyleChoice({ choice, locked = false, onChoose, busy = false, error = "" }) {
  useLang();
  const [open, setOpen] = useState(null);      // الطراز المفتوح للقراءة
  const [note, setNote] = useState("");
  const en = getLang() === "en";
  const chosen = choice && choice.styleId ? styleById(choice.styleId) : null;

  /* ── بعد التوقيع: يُعرض ولا يُغيَّر ── */
  if (locked && chosen) {
    return (
      <section style={{ ...card, padding: 18, marginBottom: 36 }}>
        <div className="h-section" style={{ marginBottom: 10 }}>{t("طراز التصميم")}</div>
        <div style={{ border: `1px solid ${LINE}` }}><StylePlate style={chosen} height={150} /></div>
        <div style={{ fontSize: 16, marginTop: 12 }}>{en ? chosen.nameEn : chosen.name}</div>
        <div style={{ fontSize: 12.5, color: MUTED, marginTop: 4, lineHeight: 1.9 }}>
          {choiceLabel(choice)} · {t("مثبَّت مع العقد — أي تغيير بعده يُراجَع مع المكتب.")}
        </div>
      </section>
    );
  }

  /* ── بطاقة مفتوحة: يقرأ ثم يختار ── */
  if (open) {
    const s = open;
    const isCurrent = chosen && chosen.id === s.id;
    return (
      <section style={{ ...card, padding: 18, marginBottom: 36 }}>
        <button type="button" onClick={() => setOpen(null)}
                style={{ border: 0, background: "transparent", color: MUTED, fontSize: 12.5,
                         cursor: "pointer", padding: 0, marginBottom: 12, fontFamily: "inherit" }}>
          ← {t("كل الطرازات")}
        </button>
        <div style={{ border: `1px solid ${LINE}` }}><StylePlate style={s} height={210} /></div>
        <div style={{ fontSize: 20, fontWeight: 300, marginTop: 14 }}>{en ? s.nameEn : s.name}</div>
        <div style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>{t(s.tagline)}</div>
        <p style={{ fontSize: 14, lineHeight: 2, marginTop: 12 }}>{t(s.about)}</p>

        <div style={{ fontSize: 11, letterSpacing: ".1em", color: MUTED, marginTop: 18 }}>
          {t("الخامات الغالبة")}
        </div>
        <Chips items={s.materials.map(x => t(x))} />
        <div style={{ fontSize: 11, letterSpacing: ".1em", color: MUTED, marginTop: 14 }}>
          {t("ما يميّزه")}
        </div>
        <Chips items={s.signature.map(x => t(x))} color={COPPER} />

        <label style={{ display: "block", fontSize: 12.5, color: MUTED, marginTop: 18, marginBottom: 6 }}>
          {t("ملاحظة للمكتب (اختياري)")}
        </label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2}
                  placeholder={t("مثلًا: أفضّل ألوانًا أفتح من الصورة")}
                  style={{ width: "100%", border: `1px solid ${LINE_FIRM}`, padding: "10px 12px",
                           fontSize: 14, fontFamily: "inherit", lineHeight: 1.9, resize: "vertical" }} />

        {error && <div style={{ color: DANGER, fontSize: 13, marginTop: 12 }}>{error}</div>}

        <button type="button" disabled={busy} onClick={() => onChoose(s.id, note)}
                style={{ width: "100%", minHeight: 52, marginTop: 14, fontFamily: "inherit",
                         border: `1px solid ${INK}`, background: busy ? "#F3F2F0" : INK,
                         color: busy ? MUTED : PAPER, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
          {busy ? t("جارٍ الحفظ…") : isCurrent ? t("تأكيد هذا الاختيار") : t("اخترتُ هذا الطراز")}
        </button>
        <div style={{ fontSize: 11.5, color: MUTED, marginTop: 8, lineHeight: 1.8 }}>
          {t("يصل اختيارك للمكتب فورًا بتاريخه. ويمكنك تغييره ما دام العقد لم يُوقَّع.")}
        </div>
      </section>
    );
  }

  /* ── المعرض ── */
  return (
    <section style={{ marginBottom: 36 }}>
      <div className="h-section" style={{ marginBottom: 4 }}>{t("طراز التصميم")}</div>
      <p style={{ fontSize: 13, color: MUTED, lineHeight: 1.95, marginBottom: 14 }}>
        {chosen
          ? `${t("اختيارك الحالي:")} ${en ? chosen.nameEn : chosen.name} — ${t("اضغط أي طراز لتقرأه أو تغيّره.")}`
          : t("اضغط على الطراز الذي يقترب مما تتخيّله لتقرأ خاماته وما يميّزه، ثم اختره. ويصل اختيارك للمكتب بتاريخه.")}
      </p>

      <div style={{ display: "grid", gap: 12,
                    gridTemplateColumns: "repeat(auto-fill, minmax(168px, 1fr))" }}>
        {STYLES.map(s => {
          const cur = chosen && chosen.id === s.id;
          return (
            <button key={s.id} type="button" onClick={() => { setNote(""); setOpen(s); }}
                    aria-label={`${s.name} — ${s.tagline}`}
                    style={{ padding: 0, background: PAPER, cursor: "pointer", textAlign: "start",
                             fontFamily: "inherit", display: "block", width: "100%",
                             border: `1px solid ${cur ? INK : LINE}`,
                             outline: cur ? `1px solid ${INK}` : "none" }}>
              <StylePlate style={s} height={128} />
              <span style={{ display: "block", padding: "10px 12px 12px" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 14.5 }}>{en ? s.nameEn : s.name}</span>
                  {cur && <span style={{ fontSize: 10.5, color: SAGE }}>✓ {t("اختيارك")}</span>}
                </span>
                <span style={{ display: "block", fontSize: 11.5, color: MUTED, marginTop: 2, lineHeight: 1.7 }}>
                  {t(s.tagline)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {chosen && (
        <div style={{ fontSize: 12, color: MUTED, marginTop: 12 }}>{choiceLabel(choice)}</div>
      )}
    </section>
  );
}
