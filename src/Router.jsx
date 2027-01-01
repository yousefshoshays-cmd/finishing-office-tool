import React from "react";
import { routeOf } from "./data/entry.js";
import { recordCrash, watchGlobalErrors } from "./data/crashlog.js";

/* ════════════════════════════════════════════════════════════════════════
   الموزّع — من يفتح الموقع، أي شيفرة تصله؟

   كان التوزيع داخل App.jsx، فكانت النتيجة أنّ العميل الذي يفتح بوابته
   يُنزّل أداة المكتب كاملة قبل أن يرى شيئًا: التسعير والعقود والتصدير
   وكل ما لا يخصّه. قسناها فوجدناها ٦١٤ كيلوبايت من الشيفرة على شاشة
   لا تعرض إلا نموذج دخول.

   الموزّع هنا لا يعرف شيئًا عن أداة المكتب — يستوردها كسولًا مثل
   البوابات. فمن قصد بابه نزل بابه وحده.
   ══════════════════════════════════════════════════════════════════════ */

const Portal        = React.lazy(() => import("./ui/Portal.jsx"));
const Landing       = React.lazy(() => import("./ui/Landing.jsx"));
const PortalPreview = React.lazy(() => import("./ui/PortalPreview.jsx"));
const Site          = React.lazy(() => import("./ui/Site.jsx"));
const Office        = React.lazy(() => import("./App.jsx"));

/*  حاجز أخطاء مستقل: لو استوردنا حاجز App.jsx لعاد الملف كله معه،
    فيسقط الغرض من التقسيم.  */
class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { recordCrash(err, "الموزّع"); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ padding: 40, textAlign: "center", fontFamily: "inherit" }}>
        <div style={{ fontSize: 15, marginBottom: 8 }}>تعذّر عرض الصفحة</div>
        <div style={{ fontSize: 12, color: "#83807A", marginBottom: 16 }}>
          {String(this.state.err?.message || this.state.err)}
        </div>
        <button onClick={() => window.location.reload()}
                style={{ border: "1px solid #E2E0DC", background: "#fff", padding: "8px 18px", cursor: "pointer" }}>
          إعادة التحميل
        </button>
      </div>
    );
  }
}

const Waiting = <div style={{ padding: 40, textAlign: "center", color: "#83807A" }}>…</div>;

export default function Router() {
  /*  الأعطال خارج شجرة React لا يلتقطها حاجز — فنراقبها هنا مرة واحدة. */
  watchGlobalErrors();
  const route = routeOf();
  const Screen =
    route === "client" || route === "contractor" ? Portal :
    route === "site" ? Site :
    route === "preview" ? PortalPreview :
    route === "landing" ? Landing : Office;

  return (
    <Boundary>
      <React.Suspense fallback={Waiting}>
        {route === "client" || route === "contractor"
          ? <Screen kindHint={route} />
          : <Screen />}
      </React.Suspense>
    </Boundary>
  );
}
