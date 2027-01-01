/* حارس ثابت: اسمٌ محليّ يحجب معامل الدالة نفسها */
import fs from "fs";
import path from "path";

function strip(src) {                 // تعليقات ونصوص — لئلّا تُربك العدّ
  return src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "))
            .replace(/\/\/[^\n]*/g, m => " ".repeat(m.length))
            .replace(/"(?:[^"\\\n]|\\.)*"/g, m => '"' + " ".repeat(Math.max(0,m.length-2)) + '"')
            .replace(/'(?:[^'\\\n]|\\.)*'/g, m => "'" + " ".repeat(Math.max(0,m.length-2)) + "'")
            .replace(/`(?:[^`\\]|\\.)*`/g, m => "`" + " ".repeat(Math.max(0,m.length-2)) + "`");
}
function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|jsx)$/.test(f)) out.push(p);
  }
  return out;
}
const hits = [];
for (const file of walk("src")) {
  const src = strip(fs.readFileSync(file, "utf8"));
  const re = /(?:function\s+\w*\s*|=\s*(?:async\s+)?)\(([^()]*)\)\s*(?:=>\s*)?\{/g;
  let m;
  while ((m = re.exec(src))) {
    const params = m[1].split(",").map(s => s.trim().split(/[=:\s]/)[0]).filter(s => /^[A-Za-z_$][\w$]*$/.test(s));
    if (!params.length) continue;
    let i = src.indexOf("{", m.index + m[0].length - 1), depth = 0, end = i;
    for (; end < src.length; end++) {
      if (src[end] === "{") depth++;
      else if (src[end] === "}") { depth--; if (!depth) break; }
    }
    const body = src.slice(i, end);
    for (const pn of params) {
      const d = new RegExp("(?:^|[;{}\\n]|\\s)(?:const|let)\\s+" + pn + "\\s*=", "m");
      if (d.test(body)) {
        const line = src.slice(0, i + body.search(d)).split("\n").length;
        hits.push(`${file}:${line}  المعامل «${pn}» يحجبه تعريف محلي بنفس الاسم`);
      }
    }
  }
}
console.log(hits.length ? "❌ " + hits.length + " حالة:\n  " + hits.join("\n  ") : "✅ لا اسم محليّ يحجب معامل دالته");
process.exit(hits.length ? 1 : 0);
