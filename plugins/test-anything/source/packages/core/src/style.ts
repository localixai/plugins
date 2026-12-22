/**
 * The report page's styles: the lab's dark palette with neutral greys, one sans for everything but
 * code and paths, tabular numbers, and the browser's own surfaces (selection, focus, scrollbars,
 * links) themed from the same palette. Severity is a word in its colour, never a filled badge.
 */
export const STYLE = `
:root{color-scheme:dark;--page:#0b0b0b;--raised:#121211;--sunk:#080808;--line:#222221;--line-strong:#2e2e2c;
--text:#f4f4f2;--text-2:#b0b0ad;--text-3:#8b8b87;--critical:#ff7a6e;--major:#f2a35e;
--sans:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Inter,sans-serif;
--mono:ui-monospace,'SF Mono','JetBrains Mono',Menlo,Consolas,monospace}
*{box-sizing:border-box}
html{background:var(--page);scrollbar-color:var(--line-strong) transparent}
body{margin:0;color:var(--text);font:15px/1.55 var(--sans);font-variant-numeric:tabular-nums;
-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
::selection{background:#3a3a37;color:var(--text)}
:focus-visible{outline:2px solid var(--text);outline-offset:2px;border-radius:4px}
a{color:inherit;text-decoration:underline;text-decoration-color:#4a4a47;text-underline-offset:3px}
a:hover{text-decoration-color:var(--text-2)}
main{max-width:920px;margin:0 auto;padding:56px 32px 80px}
header{padding-bottom:32px;border-bottom:1px solid var(--line)}
h1{font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-0.015em;margin:0}
.target{margin:8px 0 0;color:var(--text-2);font-size:14px;overflow-wrap:anywhere}
.summary{margin:20px 0 0;font-size:17px}
.counts{display:flex;flex-wrap:wrap;gap:8px 40px;margin:20px 0 0}
.counts div{display:flex;flex-direction:column-reverse}
.counts dt{font-size:13px;color:var(--text-3)}
.counts dd{margin:0;font-size:24px;line-height:1.2;font-weight:600}
.counts .none dd{color:var(--text-3);font-weight:500}
.counts .critical dd{color:var(--critical)}.counts .major dd{color:var(--major)}
section{margin-top:56px}
h2{font-size:18px;line-height:1.3;font-weight:600;margin:0 0 4px}
.count{color:var(--text-3);font-weight:500;margin-left:6px}
.finding{padding:28px 0;border-bottom:1px solid var(--line)}
.finding:last-child{border-bottom:0}
h3{font-size:16px;line-height:1.4;font-weight:600;margin:0;text-wrap:balance}
.meta{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0 0;font-size:13px;color:var(--text-2)}
.meta span{overflow-wrap:anywhere}
.sev{font-weight:600;color:var(--text-2)}
.sev.critical{color:var(--critical)}.sev.major{color:var(--major)}
.facts{display:grid;grid-template-columns:88px 1fr;gap:6px 16px;margin:18px 0 0;font-size:14px}
.facts dt{color:var(--text-3)}.facts dd{margin:0}
.steps{margin:16px 0 0;padding-left:22px;font-size:14px;color:var(--text-2)}
.steps li{padding-left:4px;margin:3px 0}
.steps li::marker{color:var(--text-3)}
.media{margin-top:20px;max-width:880px}
figure{margin:0;min-width:0}
figure a{display:block;text-decoration:none}
img,video{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:contain;object-position:top;border:1px solid var(--line-strong);border-radius:8px;background:var(--sunk)}
p,dd,li,figcaption{text-wrap:pretty}
figcaption{margin-top:8px;font-size:12px;color:var(--text-3)}
.log{margin:16px 0 0;padding:12px 14px;background:var(--raised);border:1px solid var(--line);border-radius:8px;
font:12px/1.6 var(--mono);color:var(--text-2);white-space:pre-wrap;overflow-wrap:anywhere}
.table{margin-top:16px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:12px;font-weight:500;color:var(--text-3);text-align:left;padding:0 12px 10px;border-bottom:1px solid var(--line-strong);white-space:nowrap}
td{padding:12px;border-bottom:1px solid var(--line);vertical-align:top}
th:first-child,td:first-child{padding-left:0}
.num{text-align:right;white-space:nowrap}
.path{font:12px/1.6 var(--mono);color:var(--text-2);overflow-wrap:anywhere}
code{font:12.5px var(--mono);background:var(--raised);border:1px solid var(--line);border-radius:4px;padding:1px 5px}
.note{margin:16px 0 0;font-size:14px;color:var(--text-2)}
.sheet{margin-top:16px}.sheet img{aspect-ratio:auto}
@media (max-width:600px){main{padding:32px 20px 56px}h1{font-size:22px}.counts{gap:8px 28px}
.facts{grid-template-columns:1fr;gap:2px}.facts dd{margin-bottom:8px}}
`
