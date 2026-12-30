/* Paraffin math renderer
 * প্রশ্ন / অপশন / ব্যাখ্যায় LaTeX থাকলে KaTeX দিয়ে সুন্দর করে দেখায়।
 * $...$, $$...$$, \(...\), \[...\] — আর delimiter ছাড়া লেখা \text{H}_2\text{SO}_4, x^2, \frac{a}{b} ও চেনে।
 * কোনো render() বদলাতে হয় না: MutationObserver নিজেই নতুন লেখা ধরে।
 */
(function () {
  var SEL = window.MATH_SEL || '#app';
  var SKIP = 'script,style,textarea,input,select,option,.katex,.katex-display,[data-nomath]';

  // delimiter ছাড়া LaTeX চেনার regex
  var G = '\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\}'; // {..} (৩ স্তর পর্যন্ত nested)
  var CMD = '\\\\[a-zA-Z]+(?: (?=[A-Za-z0-9](?![A-Za-z])))?'; // \Delta x  (এক অক্ষরের আগের space সহ)
  var LR = '\\\\(?:left|right)(?:[\\[\\](){}|.]|\\\\[{}|])';          // \left[ \right) ইত্যাদি
  var PAR = '\\([A-Za-z0-9.+\\-*/^_=\\\\{}, ]*\\)';                  // (0.2) (4)^2 (a+b) — শুধু গণিতের অক্ষর থাকলে
  var SUP = '[_^](?:' + G + '|' + CMD + '|[0-9+\\-]|[A-Za-z](?![A-Za-z]))';
  var BASE = '(?:[A-Za-z0-9.]+|\\([^()]*\\)|[)\\]])';
  var LEAD = '(?:(?:[A-Za-z][A-Za-z0-9]*|[0-9]+(?:\\.[0-9]+)?|' + PAR + ')[ ]?[=+\\-*/<>][ ]?)*';   // v = , F = ma = ইত্যাদি (পরে গণিত থাকলে)
  var START = LEAD + '(?:(?:' + BASE + ')?' + SUP + '|(?:[0-9]+(?:\\.[0-9]+)?[ ]?)?(?:' + LR + '|' + CMD + '))';
  var CONT = '(?:' + LR + '|' + CMD + '|' + G + '|' + SUP + '|[ ]?' + PAR + '|[ ](?=\\\\[a-zA-Z])|[A-Za-z0-9]+(?:\\.[0-9]+)*|[ ]?[=+\\-*/<>][ ]?(?=[A-Za-z0-9\\\\{(]))';
  var BARE = new RegExp('(?:' + START + ')(?:' + CONT + ')*', 'g');
  var DELIM = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;


  // ---- KaTeX না এলে (CDN block / offline) fallback: LaTeX → সুন্দর Unicode (H₂SO₄, x², 0.01 mg/L) ----
  var SUPM = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','i':'ⁱ','x':'ˣ','y':'ʸ'};
  var SUBM = {'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','=':'₌','(':'₍',')':'₎','a':'ₐ','e':'ₑ','i':'ᵢ','n':'ₙ','x':'ₓ'};
  var SYM = {times:'×',div:'÷',pm:'±',cdot:'·',leq:'≤',le:'≤',geq:'≥',ge:'≥',neq:'≠',approx:'≈',infty:'∞',pi:'π',theta:'θ',alpha:'α',beta:'β',gamma:'γ',delta:'δ',lambda:'λ',mu:'μ',omega:'ω',sigma:'σ',phi:'φ',Delta:'Δ',Omega:'Ω',Sigma:'Σ',circ:'°',degree:'°',rightarrow:'→',to:'→',leftrightarrow:'↔',rightleftharpoons:'⇌',int:'∫',sum:'∑',sqrt:'√'};
  function mapAll(t, M) { var o = ''; for (var i = 0; i < t.length; i++) { if (!M[t[i]]) return null; o += M[t[i]]; } return o; }
  function uniFallback(t) {
    t = t.replace(/\\(?:text|mathrm|textbf|mathit|operatorname)\{([^{}]*)\}/g, '$1')
         .replace(/\\(?:left|right|displaystyle)\b\s*/g, '').replace(/\\[,;:! ]/g, ' ')
         .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
         .replace(/\\vec\{([^{}]*)\}/g, '$1\u20D7')
         .replace(/\\([A-Za-z]+)/g, function (m, n) { return SYM[n] !== undefined ? SYM[n] : m; });
    t = t.replace(/\^\s*(?:\{([^{}]{1,30})\}|([+\-]?\d{1,3}|[nxyi]))/g, function (m, a, b) { var x = (a !== undefined ? a : b), r = mapAll(x, SUPM); return r !== null ? r : '^(' + x + ')'; });
    t = t.replace(/_(?:\{([^{}]{1,30})\}|(\d{1,3}))/g, function (m, a, b) { var x = (a !== undefined ? a : b), r = mapAll(x, SUBM); return r !== null ? r : '_(' + x + ')'; });
    return t.replace(/\$/g, '');
  }
  function fallbackConvert(text) {
    var hit = false, out = text.replace(DELIM, function (m, a, b, c, d) { hit = true; return uniFallback(a || b || c || d); });
    out = out.replace(BARE, function (m) { hit = true; return uniFallback(m.replace(/\s+$/, '')) + (/\s+$/.test(m) ? ' ' : ''); });
    return hit ? esc(out) : null;
  }
  var katexFailed = false;
  function loadKatexFallback() {
    if (window.katex || window.__katexTry) return;
    window.__katexTry = true;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css'; document.head.appendChild(l);
    var sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js';
    sc.onload = function () { katexFailed = false; window.mathRender(); };
    sc.onerror = function () { katexFailed = true; window.mathRender(); };
    document.head.appendChild(sc);
    setTimeout(function () { if (!window.katex) { katexFailed = true; window.mathRender(); } }, 6000);
  }

  function render(tex, display) {
    try {
      return window.katex.renderToString(display ? tex : tex.replace(/\\frac\b/g, '\\dfrac'), { displayMode: !!display, throwOnError: true, strict: false, output: 'html' });
    } catch (e) { return null; }
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // এক টুকরো text → HTML (math অংশ KaTeX, বাকি escape করা)
  function convert(text) {
    if (!window.katex) return katexFailed ? fallbackConvert(text) : null;
    var out = '', last = 0, hit = false, m;
    function plain(seg) {
      var o = '', l = 0, f, re = /\d+\/\d+/g;
      while ((f = re.exec(seg))) {
        var pv = seg.charAt(f.index - 1), nx = seg.charAt(f.index + f[0].length);
        if (/[\w\/.]/.test(pv) || /[\w\/.]/.test(nx)) continue;
        var ab = f[0].split('/'), h = render('\\dfrac{' + ab[0] + '}{' + ab[1] + '}', false);
        if (!h) continue;
        o += esc(seg.slice(l, f.index)) + h; l = f.index + f[0].length; hit = true;
      }
      return o + esc(seg.slice(l));
    }
    function bare(chunk) {
      var o = '', l = 0, b;
      BARE.lastIndex = 0;
      while ((b = BARE.exec(chunk))) {
        var tex = b[0].replace(/\s+$/, '');
        if (!tex) { BARE.lastIndex++; continue; }
        var h = render(tex, false);
        o += plain(chunk.slice(l, b.index)) + (h || esc(tex));
        if (h) hit = true;
        l = b.index + tex.length;
        BARE.lastIndex = l;
      }
      return o + plain(chunk.slice(l));
    }
    DELIM.lastIndex = 0;
    while ((m = DELIM.exec(text))) {
      var tex = m[1] || m[2] || m[3] || m[4], disp = !!(m[1] || m[4]);
      var h = render(tex, disp);
      out += bare(text.slice(last, m.index)) + (h || esc(m[0]));
      if (h) hit = true;
      last = m.index + m[0].length;
    }
    out += bare(text.slice(last));
    return hit ? out : null;
  }

  function process(root) {
    var nodes = [];
    root.querySelectorAll(SEL).forEach(function (el) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          if (!/[\\^_$]|\d\/\d/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
          return n.parentElement && n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        }
      });
      while (w.nextNode()) nodes.push(w.currentNode);
    });
    nodes.forEach(function (n) {
      if (!n.parentNode) return;
      var html = convert(n.nodeValue);
      if (html === null) return;
      var span = document.createElement('span');
      span.className = 'mathwrap';
      span.innerHTML = html;
      n.parentNode.replaceChild(span, n);
    });
  }

  var obs, timer, kt;
  function loadKatexFallbackLater() { if (!kt) kt = setTimeout(loadKatexFallback, 2500); }

  function run() {
    if (!window.katex && !katexFailed) { loadKatexFallbackLater(); return; }
    if (obs) obs.disconnect();
    try { process(document); } catch (e) { console.warn('math render', e); }
    if (obs) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(run, 30); }

  function start() {
    obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    run();
  }
  window.addEventListener('load', function () { run(); });
  window.mathRender = run;
  window.mathConvert = convert;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
