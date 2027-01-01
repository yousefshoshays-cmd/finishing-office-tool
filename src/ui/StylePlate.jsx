/* ════════════════════════════════════════════════════════════════════════
   لوحة الطراز — فراغٌ يُرسم، لا كتلٌ تُرصّ

   المفروض هنا صورة مشروع منجَز، وهي خير من أي رسم. ولمّا لم تكن متاحة
   عند البناء، كان البديل السيّئ مربّعًا رماديًّا مكتوبًا فيه «صورة» —
   وهو يقول للعميل إن المكتب لم يُنهِ عمله.

   والمحاولة الأولى هنا كانت أسوأ من ذلك بقليل: حائط وأرضية وبضعة
   مستطيلات. تُقرأ ككتل مجرّدة لا كغرفة، والطرازات تتشابه لأن الفرق
   كان في اللون وحده.

   فأُعيدت على منظور نقطة واحدة: سقف وحائطان جانبيان وحائط خلفي
   وأرضية. العين تقرأ «غرفة» قبل أن تقرأ أي تفصيل — وهذا ما يفعله أي
   إسكتش معماري أول ما يُرسم. ثم يأتي الفرق بين الطرازات من أربعة:

     معالجة الحائط  (بانوهات · طوب مكشوف · مشربية · سادة)
     الفتحة         (شباك · قوس · بلا)
     صورة الأثاث    (كنبة مدفونة · منجّدة غنيّة · بأرجل رفيعة)
     معالجة السقف   (كرنيش · نور مخفي · نجفة · مواسير ظاهرة)

   ومكاسبها ليست اضطرارية فقط: لا ملف يُنزَّل فتفتح على شبكة الموقع،
   وتتبدّل مع ألوان الطراز فلا تتناقض صورة مع وصف، ولا حقوق نشر.
   وحين يرفع المكتب صورة لطراز تحلّ محلّ الرسم — الرسم أرضية لا سقف.
   ══════════════════════════════════════════════════════════════════════ */

import React from "react";

/*  هندسة الغرفة — ثابتة لكل الطرازات.

    الثبات مقصود: حين يتغيّر التكوين بين بطاقة وأخرى تُقارن العين
    التكوينات بدل أن تُقارن الطرازات. وهذا بالضبط ما يُفسد لوح
    المقارنة. فالغرفة واحدة، والطراز هو ما يملؤها.  */
const B = { x0: 92, x1: 252, y0: 48, y1: 136 };   // الحائط الخلفي
const W = 340, H = 212;                            // مساحة الرسم

/*  تظليل: نسبة خلط بين لون وأبيض/أسود — بلا مكتبة ألوان. */
function mix(hex, to, amt) {
  const h = hex.replace("#", "");
  const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  const t = to === "w" ? [255, 255, 255] : [0, 0, 0];
  const o = n.map((v, i) => Math.round(v + (t[i] - v) * amt));
  return `#${o.map(v => v.toString(16).padStart(2, "0")).join("")}`;
}

/*  الصور الحقيقية تسبق الرسم — بلا تعديل سطر واحد.

    يكفي وضع ملف باسم الطراز في مجلّد styles/ ليحلّ محلّ الرسم:
        styles/modern.jpg · styles/neoclassic.jpg · …
    فمن يرفع صورة مشروعه لا يُفترض فيه أن يفتح الشيفرة ليُسجّلها.

    وما لا يوجد يُجرَّب مرّة واحدة ثم يُحفظ أنه غير موجود: بلا هذا
    يُطلب الملف المفقود مع كل رسم للشاشة، فيمتلئ سجلّ الشبكة بـ٤٠٤
    ويبطؤ العرض على شبكة ضعيفة — وهي حال من يفتحها في الموقع.  */
const missing = new Set();
const imgSrc = (id) => `./styles/${id}.jpg`;

export default function StylePlate({ style, height = 190 }) {
  const [useImg, setUseImg] = React.useState(() => style && !missing.has(style.id));
  if (!style) return null;
  const [c0, c1, c2, c3, c4] = style.palette;
  const id = `sp-${style.id}`;

  /*  الأسطح: السقف أفتح، ثم الخلفي، ثم الجانبان، والأرضية أدفأ وأغمق.
      تدرّجٌ يصنع العمق بلا ظلال ولا تدرّجات ثقيلة.  */
  const ceil  = mix(c0, "w", 0.55);
  const back  = c0;
  const left  = mix(c1, "b", 0.10);
  const right = mix(c1, "b", 0.20);
  const floor = mix(c1, "b", 0.14);   // من الثانوي لا من لون الخامة: c2 قوي، فالأرضية منه تُوحِل

  const k = style.id;
  const hasPanels = k === "classic" || k === "neoclassic";
  const hasBrick  = k === "industrial";
  const hasMash   = k === "arabic";
  const hasWindow = k === "scandi" || k === "modern";
  const hasArch   = k === "arabic";
  const rich      = k === "classic" || k === "neoclassic";
  const legs      = k === "scandi" || k === "boho";
  const plants    = k === "boho";

  /*  الصورة: يُعرض معها شريط الخامات نفسه — فيبقى لوح الألوان موحّدًا
      بين الطرازات المصوَّرة والمرسومة، ولا تختلّ المقارنة.  */
  if (useImg) {
    return (
      <div style={{ position: "relative", height, overflow: "hidden", background: mix(c0, "w", 0.4) }}>
        <img src={imgSrc(style.id)} alt={`${style.name} — ${style.tagline}`} loading="lazy"
             onError={() => { missing.add(style.id); setUseImg(false); }}
             style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        <div style={{ position: "absolute", insetInline: 0, bottom: 0, height: 8, display: "flex" }}>
          {[c0, c1, c2, c3, c4].map((c, i) => (
            <span key={i} style={{ flex: 1, background: c }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={height}
         preserveAspectRatio="xMidYMid slice" role="img"
         aria-label={`${style.name} — ${style.tagline}`} style={{ display: "block" }}>
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={mix(floor, "b", 0.06)} />
          <stop offset="100%" stopColor={mix(floor, "w", 0.10)} />
        </linearGradient>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={mix(back, "w", 0.18)} />
          <stop offset="100%" stopColor={mix(back, "b", 0.04)} />
        </linearGradient>
        <clipPath id={`${id}-wall`}>
          <rect x={B.x0} y={B.y0} width={B.x1 - B.x0} height={B.y1 - B.y0} />
        </clipPath>
      </defs>

      {/* ── الأسطح الخمسة: المنظور يُقرأ قبل أي تفصيل ── */}
      <polygon points={`0,0 ${W},0 ${B.x1},${B.y0} ${B.x0},${B.y0}`} fill={ceil} />
      <polygon points={`0,0 ${B.x0},${B.y0} ${B.x0},${B.y1} 0,${H}`} fill={left} />
      <polygon points={`${W},0 ${B.x1},${B.y0} ${B.x1},${B.y1} ${W},${H}`} fill={right} />
      <polygon points={`0,${H} ${B.x0},${B.y1} ${B.x1},${B.y1} ${W},${H}`} fill={`url(#${id}-f)`} />
      <rect x={B.x0} y={B.y0} width={B.x1 - B.x0} height={B.y1 - B.y0} fill={`url(#${id}-b)`} />

      {/* حواف الفراغ — خط شَعري يُثبّت المنظور */}
      <g stroke={mix(c3, "w", 0.35)} strokeWidth=".7" opacity=".55" fill="none">
        <path d={`M0,0 L${B.x0},${B.y0} M${W},0 L${B.x1},${B.y0}`} />
        <path d={`M0,${H} L${B.x0},${B.y1} M${W},${H} L${B.x1},${B.y1}`} />
        <rect x={B.x0} y={B.y0} width={B.x1 - B.x0} height={B.y1 - B.y0} />
      </g>

      {/* ── معالجة الحائط الخلفي ── */}
      <g clipPath={`url(#${id}-wall)`}>
        {hasPanels && [0, 1, 2].map(i => (
          <g key={i} stroke={mix(c2, "b", 0.05)} fill="none">
            <rect x={B.x0 + 12 + i * 47} y={B.y0 + 14} width="34" height="58" strokeWidth="1.3" />
            <rect x={B.x0 + 17 + i * 47} y={B.y0 + 19} width="24" height="48" strokeWidth=".7" opacity=".7" />
          </g>
        ))}
        {hasBrick && [0, 1, 2, 3, 4, 5, 6].map(r => (
          <g key={r}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map(q => (
              <rect key={q} x={B.x0 - 10 + q * 22 + (r % 2 ? 11 : 0)} y={B.y0 + r * 13}
                    width="19" height="10" fill={mix(c2, r % 3 ? "b" : "w", 0.07)} opacity=".75" />
            ))}
          </g>
        ))}
        {hasMash && (
          <g>
            <rect x="142" y={B.y0 + 8} width="60" height="48" fill={mix(c0, "b", 0.10)} />
            {[0, 1, 2, 3].map(r => [0, 1, 2].map(q => (
              <rect key={`${r}${q}`} x={148 + q * 19} y={B.y0 + 13 + r * 11}
                    width="9" height="9" fill="none" stroke={c2} strokeWidth="1.1"
                    transform={`rotate(45 ${152.5 + q * 19} ${B.y0 + 17.5 + r * 11})`} />
            )))}
          </g>
        )}
        {hasWindow && (
          <g>
            <rect x="144" y={B.y0 + 8} width="56" height="46" fill={mix(c0, "w", 0.55)} />
            <rect x="144" y={B.y0 + 8} width="56" height="46" fill="none"
                  stroke={k === "scandi" ? c3 : c4} strokeWidth="1.8" />
            <line x1="172" y1={B.y0 + 8} x2="172" y2={B.y0 + 54}
                  stroke={k === "scandi" ? c3 : c4} strokeWidth="1.4" />
            {k === "scandi" && (
              <line x1="144" y1={B.y0 + 31} x2="200" y2={B.y0 + 31}
                    stroke={c3} strokeWidth="1.4" />
            )}
          </g>
        )}
        {hasArch && (
          <path d={`M${B.x0 + 6},${B.y1} v-38 a19 19 0 0 1 38 0 v38`}
                fill={mix(c0, "b", 0.12)} stroke={c2} strokeWidth="1.4" />
        )}
        {k === "minimal" && (
          <line x1={B.x0 + 20} y1={B.y0 + 30} x2={B.x0 + 72} y2={B.y0 + 30}
                stroke={c2} strokeWidth="1" opacity=".5" />
        )}
        {/* وزرة — تفصيلة صغيرة تُقنع العين أنها غرفة */}
        <rect x={B.x0} y={B.y1 - 5} width={B.x1 - B.x0} height="5"
              fill={rich ? mix(c2, "w", 0.25) : mix(c1, "b", 0.10)} />
      </g>

      {/* ── السقف ── */}
      {rich && (
        <>
          <polygon points={`${B.x0 - 26},${B.y0 - 9} ${B.x1 + 26},${B.y0 - 9} ${B.x1},${B.y0} ${B.x0},${B.y0}`}
                   fill={mix(c2, "w", 0.40)} />
          <line x1={B.x0} y1={B.y0 - 3} x2={B.x1} y2={B.y0 - 3} stroke={c2} strokeWidth=".8" opacity=".6" />
          <g stroke={c2} strokeWidth="1" fill="none">
            <path d={`M172,${B.y0 - 9} v10`} />
          </g>
          <ellipse cx="172" cy={B.y0 + 5} rx="9" ry="5.5" fill={mix(c2, "w", 0.18)} />
        </>
      )}
      {(k === "modern" || k === "minimal") && (
        <rect x={B.x0 + 16} y={B.y0 - 4} width={B.x1 - B.x0 - 32} height="2.2"
              fill={mix(c0, "w", 0.75)} opacity=".95" />
      )}
      {k === "industrial" && (
        <>
          <line x1="0" y1="26" x2={W} y2="26" stroke={c4} strokeWidth="3" opacity=".65" />
          <line x1="212" y1="26" x2="212" y2={B.y0 + 2} stroke={c4} strokeWidth="1.6" opacity=".65" />
          <circle cx="212" cy={B.y0 + 8} r="6.5" fill={c4} opacity=".8" />
        </>
      )}
      {(k === "boho" || k === "scandi") && (
        <>
          <line x1="228" y1="16" x2="228" y2={B.y0 + 2} stroke={c3} strokeWidth="1.2" opacity=".7" />
          <path d={`M219,${B.y0 + 2} h18 l-4.5,8 h-9 z`} fill={mix(c2, "w", 0.2)} />
        </>
      )}

      {/* ── السجادة: تثبّت الأثاث على الأرض وتمنع أن يبدو طائرًا ── */}
      <polygon points={`108,${B.y1 + 10} ${B.x1 - 16},${B.y1 + 10} ${B.x1 + 26},${H - 16} 62,${H - 16}`}
               fill={mix(c2, "w", k === "boho" ? 0.10 : 0.30)} opacity={k === "minimal" ? ".30" : ".75"} />

      {/* ── الكنبة: صورتها هي الفارق بين الطرازات ── */}
      <g>
        <rect x="136" y={B.y1 - 20} width="72" height="20"
              fill={rich ? mix(c3, "w", 0.12) : mix(c4, "w", k === "minimal" ? 0.55 : 0.12)} />
        <rect x="136" y={B.y1 - 26} width="72" height="7"
              fill={rich ? c2 : mix(c3, "w", k === "minimal" ? 0.4 : 0.05)} />
        {rich && (
          <>
            <rect x="132" y={B.y1 - 26} width="6" height="26" fill={c2} opacity=".85" />
            <rect x="206" y={B.y1 - 26} width="6" height="26" fill={c2} opacity=".85" />
          </>
        )}
        {legs
          ? <>
              <rect x="142" y={B.y1} width="3.5" height="9" fill={c3} />
              <rect x="200" y={B.y1} width="3.5" height="9" fill={c3} />
            </>
          : <rect x="136" y={B.y1} width="72" height="3" fill={mix(c4, "b", 0.1)} opacity=".35" />}
      </g>

      {plants && (
        <g>
          <rect x="218" y={B.y1 - 12} width="17" height="21" fill={mix(c2, "b", 0.12)} />
          <path d={`M226,${B.y1 - 12} C215,${B.y1 - 32} 219,${B.y1 - 52} 226,${B.y1 - 58}
                    C234,${B.y1 - 52} 238,${B.y1 - 32} 226,${B.y1 - 12}`} fill={c3} opacity=".7" />
        </g>
      )}
      {k === "minimal" && (
        <circle cx="228" cy={B.y1 - 6} r="6" fill={mix(c2, "b", 0.05)} opacity=".8" />
      )}

      {/* ── لوح الخامات: خمسة ألوان صريحة.
             المعماري يقرؤها أسرع من أي وصف، والعميل يربطها بما رآه. ── */}
      <rect x="0" y={H - 9} width={W} height="9" fill={mix(c0, "w", 0.5)} />
      {[c0, c1, c2, c3, c4].map((c, i) => (
        <rect key={i} x={i * (W / 5)} y={H - 8} width={W / 5} height="8" fill={c} />
      ))}
      <line x1="0" y1={H - 9} x2={W} y2={H - 9} stroke={mix(c4, "w", 0.6)} strokeWidth=".6" opacity=".5" />
    </svg>
  );
}
