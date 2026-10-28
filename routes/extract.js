// PDF/ছবির একটি পেজ থেকে MCQ বের করে (AI vision). Browser পেজকে ছবি বানিয়ে পাঠায় (বাংলা PDF থেকে text copy করলে প্রায়ই ভাঙা আসে, ছবি পড়া নিরাপদ)।
// Provider: ANTHROPIC_API_KEY থাকলে Claude, নইলে GEMINI_API_KEY (Google AI Studio, free tier আছে). API key কখনো browser এ যায় না।
const{normSubject,CATS}=require('../catalog');
const BN='০১২৩৪৫৬৭৮৯',dig=s=>String(s==null?'':s).replace(/[০-৯]/g,c=>BN.indexOf(c));
const ENG=/^[A-Za-z0-9\u0980-\u09FF][A-Za-z0-9\u0980-\u09FF\u200c\u200d .&'()\/-]{0,59}$/;
const INST={'ঢাবি':'DU','ঢাকা বিশ্ববিদ্যালয়':'DU','রাবি':'RU','রাজশাহী বিশ্ববিদ্যালয়':'RU','চবি':'CU','চট্টগ্রাম বিশ্ববিদ্যালয়':'CU','জাবি':'JU','জাহাঙ্গীরনগর বিশ্ববিদ্যালয়':'JU','জবি':'JnU','জগন্নাথ বিশ্ববিদ্যালয়':'JnU','খুবি':'KU','খুলনা বিশ্ববিদ্যালয়':'KU','শাবিপ্রবি':'SUST','বুয়েট':'BUET','কুয়েট':'KUET','চুয়েট':'CUET','রুয়েট':'RUET','মেডিকেল':'MAT','বিসিএস':'BCS'};
function normYear(y){y=dig(y).trim().replace(/[–—_\/.]/g,'-').replace(/\s+/g,'');let m=y.match(/^(\d{4})-(\d{4})$/);if(m)return m[1]+'-'+m[2].slice(2);m=y.match(/^(\d{2})-(\d{2})$/);if(m)return(+m[1]>=90?'19':'20')+m[1]+'-'+m[2];m=y.match(/^(\d{4})-(\d{2})$/);if(m)return y;m=y.match(/^(19|20)\d{2}$/);return m?y:''}
function normInst(i){i=String(i||'').trim().replace(/[()\[\]]/g,'').replace(/\.+$/,'').replace(/\s+/g,' ');if(INST[i])return INST[i];return ENG.test(i)?i:''}

// ---- গণিতের চিহ্ন: AI LaTeX/`x^2` লিখলেও student অ্যাপে (যেখানে LaTeX render হয় না) সুন্দর Unicode দেখাবে: x², H₂O, √x, A⃗ ----
const SUP={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','−':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','i':'ⁱ','x':'ˣ','y':'ʸ','a':'ᵃ','b':'ᵇ','c':'ᶜ','d':'ᵈ','e':'ᵉ','f':'ᶠ','g':'ᵍ','h':'ʰ','j':'ʲ','k':'ᵏ','l':'ˡ','m':'ᵐ','o':'ᵒ','p':'ᵖ','r':'ʳ','s':'ˢ','t':'ᵗ','u':'ᵘ','v':'ᵛ','w':'ʷ','z':'ᶻ'};
const SUB={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','−':'₋','=':'₌','(':'₍',')':'₎','a':'ₐ','e':'ₑ','h':'ₕ','i':'ᵢ','j':'ⱼ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ','o':'ₒ','p':'ₚ','r':'ᵣ','s':'ₛ','t':'ₜ','u':'ᵤ','v':'ᵥ','x':'ₓ'};
const SYM={times:'×',div:'÷',pm:'±',mp:'∓',cdot:'·',leq:'≤',le:'≤',geq:'≥',ge:'≥',neq:'≠',ne:'≠',approx:'≈',equiv:'≡',sim:'∼',infty:'∞',pi:'π',theta:'θ',alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',varepsilon:'ε',lambda:'λ',mu:'μ',nu:'ν',omega:'ω',sigma:'σ',phi:'φ',varphi:'φ',rho:'ρ',tau:'τ',eta:'η',kappa:'κ',psi:'ψ',chi:'χ',zeta:'ζ',Delta:'Δ',Omega:'Ω',Sigma:'Σ',Phi:'Φ',Pi:'Π',Gamma:'Γ',Lambda:'Λ',Theta:'Θ',Psi:'Ψ',circ:'°',degree:'°',rightarrow:'→',to:'→',leftarrow:'←',Rightarrow:'⇒',leftrightarrow:'↔',rightleftharpoons:'⇌',int:'∫',oint:'∮',sum:'∑',prod:'∏',partial:'∂',nabla:'∇',angle:'∠',perp:'⊥',parallel:'∥',therefore:'∴',because:'∵',in:'∈',notin:'∉',subset:'⊂',cup:'∪',cap:'∩',emptyset:'∅',forall:'∀',exists:'∃',ldots:'…',dots:'…',cdots:'⋯',propto:'∝',hbar:'ħ',ell:'ℓ',prime:'′'};
const simple=s=>/^[\p{L}\p{N}.°′]+$/u.test(s);
function conv(s,M){let o='';for(const c of s){if(!M[c])return null;o+=M[c]}return o}
function uni(s){return String(s==null?'':s).replace(/[ \t]{2,}/g,' ').trim()} // LaTeX এখন student অ্যাপে KaTeX দিয়ে render হয়, তাই আর Unicode-এ বদলানো হয় না (পুরনো converter নিচে uniLegacy)
function uniLegacy(s){s=String(s==null?'':s);if(!/[\\^_$]/.test(s))return s;
 s=s.replace(/\$([^$\n]{1,200})\$/g,(m,a)=>/[\\^_]/.test(a)?a:m);
 s=s.replace(/\\(?:left|right|displaystyle|mathbf|boldsymbol)\b\s*/g,'').replace(/\\(?:text|mathrm|textbf|mathit|operatorname)\{([^{}]*)\}/g,'$1').replace(/\\[,;:! ]/g,' ').replace(/\\%/g,'%').replace(/\\&/g,'&');
 s=s.replace(/\^\s*\{?\s*\\circ\s*\}?/g,'°');
 const VUL={'1/2':'½','1/3':'⅓','2/3':'⅔','1/4':'¼','3/4':'¾','1/5':'⅕','1/8':'⅛'},one=a=>/^(?:\p{L}|\d+)$/u.test(a);
 for(let k=0;k<4;k++)s=s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g,(m,a,b,off,str)=>{a=a.trim();b=b.trim();if(VUL[a+'/'+b])return VUL[a+'/'+b];const f=(simple(a)?a:'('+a+')')+'/'+(simple(b)?b:'('+b+')');return/^[\p{L}\p{N}(]/u.test(str.slice(off+m.length))?'('+f+')':f});
 s=s.replace(/\\sqrt\[3\]\{([^{}]*)\}/g,(m,a)=>'∛'+(one(a)?a:'('+a+')')).replace(/\\sqrt\{([^{}]*)\}/g,(m,a)=>'√'+(one(a)?a:'('+a+')')).replace(/\\sqrt\s*([\p{L}\p{N}])/gu,'√$1');
 s=s.replace(/\\vec\{([^{}]*)\}/g,'$1\u20D7').replace(/\\(?:bar|overline)\{([^{}]*)\}/g,'$1\u0304').replace(/\\hat\{([^{}]*)\}/g,'$1\u0302');
 s=s.replace(/\\([A-Za-z]+)/g,(m,n)=>SYM[n]!==undefined?SYM[n]:(['sin','cos','tan','cot','sec','cosec','csc','log','ln','lim','max','min','exp'].includes(n)?n:m));
 s=s.replace(/\^\s*(?:\{([^{}]{1,30})\}|([+\-−]?\d{1,3}|[nxyi]))/g,(m,a,b)=>{const x=(a!==undefined?a:b).trim(),r=conv(x,SUP);return r!==null?r:'^('+x+')'});
 s=s.replace(/([\p{L}\p{N})\]])_(?:\{([^{}]{1,30})\}|(\d{1,3}))/gu,(m,pre,a,b)=>{const x=(a!==undefined?a:b).trim(),r=conv(x,SUB);return pre+(r!==null?r:'_('+x+')')});
 return s.replace(/\$/g,m=>m).replace(/[ \t]{2,}/g,' ').trim()}
const cleanOpt=o=>uni(String(o==null?'':o).trim()).replace(/^\(?\s*(?:[কখগঘঙ]|[A-Ea-e])\s*[\).\]:।]\s*/,'').trim();
const cleanQ=q=>uni(String(q==null?'':q).trim()).replace(/^[(\[]?\s*[\d০-৯]{1,3}\s*[\).\]:।]\s*/,'').trim();
function ansIdx(a){if(typeof a==='number')return Number.isInteger(a)&&a>=0&&a<5?a:-1;const s=String(a==null?'':a).replace(/[().\s]/g,'');if(/^[0-4]$/.test(s))return +s;const i='কখগঘঙ'.indexOf(s);if(s.length===1&&i>=0)return i;const j='ABCDE'.indexOf(s.toUpperCase());return s.length===1&&j>=0?j:-1}
function normBox(b){if(!Array.isArray(b)||b.length!==4)return null;const v=b.map(Number);if(v.some(n=>!Number.isFinite(n)))return null;if(v.some(n=>n>1000||n<0))return 'bad';let[y1,x1,y2,x2]=v;if(y1>y2)[y1,y2]=[y2,y1];if(x1>x2)[x1,x2]=[x2,x1];return(y2-y1<15||x2-x1<15)?null:[y1,x1,y2,x2].map(Math.round)}
// AI এর উত্তর → আমাদের DB র format (প্রতিষ্ঠান English, সাল 2021-22 ধরনের), সাথে সতর্কবার্তা
function normQ(x){const w=[];x=x||{};const q=cleanQ(x.q),opts=(Array.isArray(x.options)?x.options:[]).map(cleanOpt);while(opts.length<4)opts.push('');
 let ans=ansIdx(x.answer);if(ans>=0&&!opts[ans])ans=-1;
 if(!q)w.push('প্রশ্ন পড়া যায়নি');if(opts.filter(Boolean).length<4)w.push('৪টি অপশন পাওয়া যায়নি');
 if(ans<0)w.push('উত্তর পাওয়া যায়নি — বাছাই করো');else if(x.answer_basis==='solved')w.push('উত্তর AI বের করেছে — যাচাই করো');
 let box=normBox(x.figure_box);if(box==='bad'){box=null;w.push('ছবির জায়গা বোঝা যায়নি — ✂ "পেজ থেকে ছবি কাটো" দিয়ে নিজে কেটে নাও')}else if(x.has_figure&&!box)w.push('ছবি/চিত্র আছে — ✂ "পেজ থেকে ছবি কাটো" দিয়ে নিজে কেটে নাও');if(x.complete===false)w.push('প্রশ্ন পেজে কাটা পড়েছে');
 const src=[],seen=new Set();for(const p of(Array.isArray(x.sources)?x.sources:[])){const i=normInst(p&&p.i),y=normYear(p&&p.y);if(!i){if(p&&(p.i||p.y))w.push('উৎস বোঝা যায়নি: '+[p.i,p.y].filter(Boolean).join(' '));continue}const k=i+'|'+y;if(!seen.has(k)){seen.add(k);src.push({i,y})}}
 return{p:(Number.isInteger(+x.p)&&+x.p>=1&&+x.p<=6)?+x.p:1,n:Number.isInteger(+x.n)?+x.n:null,q,options:opts.slice(0,opts[4]?5:4),answer:ans,answer_basis:ans<0?null:(x.answer_basis==='solved'?'solved':'printed'),exp:uni(String(x.exp==null?'':x.exp).trim()),sources:src,chapter_no:(Math.round(+x.chapter_no)>=1&&Math.round(+x.chapter_no)<=99)?Math.round(+x.chapter_no):null,chapter:String(x.chapter||'').replace(/^\s*(?:অধ্যায়\s*)?[\d০-৯]{1,2}\s*[:.\-–)]\s*/,'').trim().slice(0,100),subject:normSubject(String(x.subject||'').trim().slice(0,100)),has_figure:!!(x.has_figure||box),figure_box:box,warn:w}}
function parseJson(t){t=String(t||'').replace(/^```(?:json)?/i,'').replace(/```\s*$/,'').trim();const a=Math.min(...['{','['].map(c=>{const i=t.indexOf(c);return i<0?1e9:i})),b=Math.max(t.lastIndexOf('}'),t.lastIndexOf(']'));if(a>=1e9||b<a)throw new Error('AI এর উত্তর পড়া যায়নি');const d=JSON.parse(t.slice(a,b+1));return Array.isArray(d)?d:(d.questions||[])}
const PROMPT=(o)=>`You are a precise OCR + data-entry assistant for a Bangladeshi exam-prep question bank. ${o.n>1?'You get '+o.n+' page images of a question paper / MCQ book (Bangla and/or English), in order (page 1 .. page '+o.n+'). For EVERY question return "p" = the 1-based number of the page image where the question STARTS, and make figure_box relative to THAT page image. Go through the pages in order and do not skip any page. If a question is cut at the bottom of one page and continues on the next page image, join it into one complete question (p = its first page).':'The image is ONE page of a question paper / MCQ book (Bangla and/or English).'}
Extract EVERY multiple-choice question on the page. Rules:
1. Copy text EXACTLY as printed. Keep Bangla as Bangla, English as English. Do not translate, correct, or reword anything. Keep every number, sign, unit and symbol exact.
2. MATH/SCIENCE NOTATION: write SIMPLE math in plain Unicode text. Powers x², 10⁻³, eⁿ; subscripts H₂SO₄, a₁; roots √x, ∛x, √(a+b); fractions ALWAYS as LaTeX $\\frac{a}{b}$ (e.g. $\\frac{2}{3}$, $\\frac{a+b}{c-d}$) so they show stacked; symbols π θ α β γ λ μ ω Δ Σ ∫ ∂ ∞ ≤ ≥ ≠ ≈ ± × ÷ · ° ′ ″ → ⇌ ∠ ⊥ ∥ ∴ ∵ ∈ ∪ ∩; vectors A⃗ (letter + U+20D7), unit vectors î ĵ k̂; ions Ca²⁺ SO₄²⁻; units m/s², kg·m. For COMPLEX math (fractions with compound parts, roots of expressions, integrals/limits with bounds, vectors with several letters, chemical equations with arrows) write LaTeX wrapped in single dollar signs, e.g. $\\frac{a+b}{c-d}$, $\\sqrt{b^2-4ac}$, $\\int_0^1 x\\,dx$, $\\vec{A}\\cdot\\vec{B}$ (these are rendered by KaTeX in the app). Never use markdown. Matrices/tables that cannot be written inline count as a figure (rule 8).
3. "q" = question text only, WITHOUT its serial number. "options" = 4 strings in printed order (or 5 strings ONLY when the page really prints a 5th option ঙ / E / (e) for that question — never invent a 5th option), WITHOUT labels (ক/খ/গ/ঘ or A/B/C/D or (a)(b)(c)(d)). If a question has only 2-3 options, still return what exists. If the OPTIONS themselves are pictures/diagrams, return options as ["ক","খ","গ","ঘ"] and put ALL four option pictures inside "figure_box".
4. "answer" = index 0-3 of the correct option (0=ক/A, 1=খ/B, 2=গ/C, 3=ঘ/D). Use it ONLY when the page itself shows the answer: a tick/circle/bold/highlight on an option, "উত্তর: গ"/"Ans: C", or an answer key on this page. ${o.solve?'If the page does NOT show the answer, solve the question yourself and still give the index, with "answer_basis":"solved".':'If the page does NOT show the answer, set "answer": null. NEVER guess.'} Otherwise "answer_basis":"printed".
5. "exp" = explanation/solution/ব্যাখ্যা exactly as printed under that question (apply rule 2 to its math), else "". Never invent an explanation.
6. "sources" = where the question appeared, if printed near it, e.g. "[DU 2021-22]", "(ঢাবি ২০২১-২২)", "JU 2018-19, RU 2013-14". Return a list of {"i": institution, "y": year}. Use the common English abbreviation for institution (ঢাবি→DU, রাবি→RU, চবি→CU, জাবি→JU, জবি→JnU, খুবি→KU, বুয়েট→BUET, মেডিকেল→MAT). Year as printed (e.g. "2021-22"). If none printed, [].
7. SUBJECT / PAPER / CHAPTER (important — every question needs them):
${o.subject?'- The admin already chose the subject "'+o.subject+'", so always return "subject": "".':'- "subject": detect it from the content/heading. '+(o.subjects&&o.subjects.length?'Existing subject names: '+JSON.stringify(o.subjects)+' — if one fits, reuse that EXACT spelling; otherwise ':'')+'use a short standard Bangla subject name (পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান, উচ্চতর গণিত, গণিত, ইংরেজি, বাংলা, তথ্য ও যোগাযোগ প্রযুক্তি, সাধারণ জ্ঞান …). The same subject must have the same spelling in every question.'}
${o.hsc?'- Papers: these are HSC/Admission questions and many subjects have two papers. For such a subject decide প্রথম পত্র or দ্বিতীয় পত্র — from a printed heading, otherwise from the NCTB HSC textbook chapter the question belongs to — and write the subject exactly as "<বিষয়> প্রথম পত্র" or "<বিষয়> দ্বিতীয় পত্র" (e.g. "জীববিজ্ঞান প্রথম পত্র", "রসায়ন দ্বিতীয় পত্র"). Single-paper subjects (e.g. তথ্য ও যোগাযোগ প্রযুক্তি) get no suffix.':'- Do NOT add প্রথম/দ্বিতীয় পত্র unless it is printed on the page.'}
- "chapter": ${o.chapter?'the admin already chose the chapter "'+o.chapter+'", so always return "chapter": "".':'ALWAYS fill it with the textbook chapter/topic name in Bangla (the NCTB book chapter title, without any chapter number) that the question belongs to; use "" only if truly impossible. Also give "chapter_no": the serial number of that chapter in the textbook (integer) when printed or when you are sure, else null.'+(o.chapters?' Existing chapters per subject: '+o.chapters+' — if one fits, reuse that EXACT spelling.':'')}
8. FIGURES: if a question depends on a picture / diagram / graph / circuit / geometric figure / table / structure, set "has_figure": true and "figure_box": [ymin, xmin, ymax, xmax] — integers 0-1000, relative to the page height/width (0,0 = top-left; 1000,1000 = bottom-right), a TIGHT box around ONLY the drawing(s) (exclude the question sentence and the option texts, but include labels/captions that are part of the drawing). If one question has several drawings, one box covering them all. Otherwise "figure_box": null.
9. "complete": false if the question or its options are cut off at the page edge.
10. Skip headers, footers, page numbers, ads, instructions, and any question you cannot read at all.
${o.hint?'Context: '+o.hint+'\n':''}Return ONLY JSON: {"questions":[{"p":number,"n":number|null,"q":string,"options":[string,string,string,string]|[string,string,string,string,string],"answer":0|1|2|3|4|null,"answer_basis":"printed"|"solved"|null,"exp":string,"sources":[{"i":string,"y":string}],"chapter":string,"chapter_no":number|null,"subject":string,"has_figure":boolean,"figure_box":[number,number,number,number]|null,"complete":boolean}]}. If the page has no questions return {"questions":[]}.`;
const MOCK=[{n:1,q:'১. দুইটি সমান মানের ভেক্টর কত কোণে ক্রিয়া করলে লব্ধি একটি ভেক্টরের সমান হবে?',options:['ক) 60°','খ) 90°','গ) 120°','ঘ) 180°'],answer:2,answer_basis:'printed',exp:'লব্ধি = 2A cos(θ/2); θ = 120°।',sources:[{i:'ঢাবি',y:'২২-২৩'},{i:'JU D Set-1',y:'2018-19'}],complete:true},{n:2,q:"The word 'especially' is a/an",options:['adjective','adverb','noun','verb'],answer:null,sources:[{i:'DU A',y:'2025-26'}],complete:true},{n:3,q:'চিত্রে $v = \\sqrt{2gh}$ হলে x^2 + H_2O কত?',options:['ক','খ','গ','ঘ'],answer:1,answer_basis:'printed',exp:'\\frac{1}{2}mv^2',subject:'পদার্থবিজ্ঞান',has_figure:true,figure_box:[300,100,520,900],complete:true}];
// ---- Gemini: আগে যেটা চলত (GEMINI_MODEL বা gemini-flash-latest) সেটাই প্রথমে; limit/429 হলে পরের মডেলে যায় ----
// GEMINI_MODELS=a,b,c দিয়ে তালিকা বদলানো যায়। কোনো মডেলকে স্থায়ীভাবে বাদ দেওয়া হয় না (শুধু 404 হলে ১০ মিনিট)।
const GMODELS=()=>{const l=(process.env.GEMINI_MODELS||'').split(',').map(x=>x.trim()).filter(Boolean);if(l.length)return l;const f=(process.env.GEMINI_MODEL||'gemini-flash-latest').trim();
 // সবগুলো আলাদা মডেল = আলাদা free quota। (Google docs, Oct 2026: gemini-3.5-flash, gemini-3.5-flash-lite, gemini-3.1-flash-lite চালু; 2.5 এর কিছু আর নেই → 404)
 return[...new Set([f,'gemini-3.5-flash','gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-flash-latest','gemini-flash-lite-latest'])]};
const DEAD={},NOTHINK={};
function retrySec(j,msg){let s=0;for(const x of((j.error&&j.error.details)||[])){const m=String(x.retryDelay||'').match(/([\d.]+)s/);if(m)s=Math.max(s,Math.ceil(+m[1]))}if(!s){const m=String(msg).match(/retry in ([\d.]+)s/i);if(m)s=Math.ceil(+m[1])}return s}
async function gemini(imgs,prompt,G){const t0=Date.now(),models=GMODELS(),errs=[];let minWait=1e9,dailyN=0,tried=0;
 for(const m of models){const now=Date.now();
  if(DEAD[m]>now){errs.push(m+': 404');continue}
  const left=57000-(now-t0);if(left<6000)break;tried++;
  const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent';let r,j,msg='';
  // থিঙ্কিং বন্ধ (দ্রুত) — যেকোনো 400 হলে thinkingConfig ছাড়া আবার (ঠিক আগের মতো)
  const cfgs=(process.env.GEMINI_THINKING==='default'||NOTHINK[m])?[null]:[{thinkingLevel:'minimal'},{thinkingBudget:0},null];
  for(let k=0;k<cfgs.length;k++){
   const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),Math.min(k?left:(imgs.length>1?50000:34000),left)),gc={temperature:0,responseMimeType:'application/json',maxOutputTokens:16000};if(cfgs[k])gc.thinkingConfig=cfgs[k];
   try{r=await fetch(url,{method:'POST',signal:ac.signal,headers:{'content-type':'application/json','x-goog-api-key':G},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt},...imgs.map(im=>({inline_data:{mime_type:im.mime,data:im.b64}}))]}],generationConfig:gc})});j=await r.json().catch(()=>({}))}
   catch(e){clearTimeout(tm);if(e.name==='AbortError'){r=null;msg='timeout';break}throw e}
   clearTimeout(tm);msg=(j.error&&j.error.message)||'';
   if(r.status===400&&k<cfgs.length-1&&!/API key|API_KEY/i.test(msg)){NOTHINK[m]=true;continue}break}
  if(!r){errs.push(m+': timeout');minWait=Math.min(minWait,10);continue}
  if(r.ok){const c=(j.candidates||[])[0];if(!c||!c.content){errs.push(m+': খালি উত্তর'+(j.promptFeedback&&j.promptFeedback.blockReason?' ('+j.promptFeedback.blockReason+')':''));continue}
   return{text:(c.content.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join(''),provider:'gemini:'+m}}
  if(r.status===404){DEAD[m]=Date.now()+6e5;tried--;errs.push(m+': 404');continue}
  if(r.status===429||r.status===500||r.status===503){const daily=/PerDay|per day|daily/i.test(msg+JSON.stringify(j.error||{}));if(daily)dailyN++;minWait=Math.min(minWait,daily?3600:Math.min(Math.max(retrySec(j,msg),8),45));errs.push(m+': '+r.status+' '+msg.replace(/\s+/g,' ').slice(0,110));continue}
  if(r.status===400&&/API key|API_KEY/i.test(msg))throw Object.assign(new Error(msg),{status:400});
  errs.push(m+': '+r.status+' '+msg.replace(/\s+/g,' ').slice(0,110))}
 const e=new Error('Gemini কোনো মডেল থেকে উত্তর পায়নি');e.status=429;e.wait=Math.min(Math.max(minWait,8),45);e.detail=errs.join(' | ').slice(0,400);e.daily=tried>0&&dailyN>=tried;throw e}
async function ai(imgs,prompt){const A=process.env.ANTHROPIC_API_KEY,G=process.env.GEMINI_API_KEY,ac=new AbortController(),tm=setTimeout(()=>ac.abort(),55000);
 try{
 if(process.env.EXTRACT_MOCK)return{text:JSON.stringify({questions:MOCK}),provider:'mock'};
 if(A){const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json','x-api-key':A,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.ANTHROPIC_MODEL||'claude-haiku-5-5',max_tokens:8000,temperature:0,messages:[{role:'user',content:[...imgs.map(im=>({type:'image',source:{type:'base64',media_type:im.mime,data:im.b64}})),{type:'text',text:prompt}]}]})}),j=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error((j.error&&j.error.message)||'Claude error '+r.status),{status:r.status});return{text:(j.content||[]).map(c=>c.text||'').join(''),provider:'claude'}}
 if(G)return await gemini(imgs,prompt,G);
 const e=new Error('AI key সেট করা নেই — Vercel Environment Variables এ GEMINI_API_KEY (বিনামূল্যে: aistudio.google.com/apikey) অথবা ANTHROPIC_API_KEY দাও, তারপর Redeploy করো');e.status=400;e.setup=true;throw e}
 finally{clearTimeout(tm)}}
const handler=async(q,s)=>{try{const b=q.body||{},list=(Array.isArray(b.images)&&b.images.length?b.images:[b.image]).slice(0,4),imgs=[];let tot=0;
 for(const it of list){const m=String(it||'').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/);if(!m)return s.status(400).json({error:'ছবি দাও (jpeg/png/webp)'});if(m[2].length>3.4e6)return s.status(413).json({error:'ছবি অনেক বড় (৩MB এর মধ্যে)'});tot+=m[2].length;imgs.push({mime:m[1],b64:m[2]})}
 if(!imgs.length)return s.status(400).json({error:'ছবি দাও (jpeg/png/webp)'});if(tot>4.1e6)return s.status(413).json({error:'ছবিগুলো মিলে অনেক বড়'});
 const subj=String(b.subject||'').trim().slice(0,80),chap=String(b.chapter||'').trim().slice(0,80),subjects=(Array.isArray(b.subjects)?b.subjects:[]).map(x=>String(x).trim().slice(0,80)).filter(Boolean).slice(0,80);
 const cats=(Array.isArray(b.categories)?b.categories:[]).filter(c=>CATS.includes(c)),hsc=cats.some(c=>/^(hsc_|adm_)/.test(c));
 // বিদ্যমান অধ্যায়ের তালিকা (একই বানানে মেলানোর জন্য) — ছোট রাখা হয়
 let chapters='';if(b.chapters&&typeof b.chapters==='object'){const keys=subj?[subj]:subjects,o={};for(const k of keys.slice(0,40)){const l=b.chapters[k];if(Array.isArray(l)&&l.length)o[k]=l.map(x=>String(x).slice(0,80)).slice(0,60)}chapters=JSON.stringify(o);if(chapters==='{}'||chapters.length>6000)chapters=''}
 const hint=[subj&&'subject: '+subj,chap&&'chapter: '+chap,cats.length&&'categories: '+cats.join(',')].filter(Boolean).join(', ');
 const out=await ai(imgs,PROMPT({n:imgs.length,solve:!!b.solve,hint,subject:subj,chapter:chap,subjects,hsc,chapters}));
 s.json({questions:parseJson(out.text).slice(0,60*imgs.length).map(normQ),provider:out.provider})}
 catch(e){const st=e.status||0;if(e.daily)return s.status(429).json({error:'আজকের Gemini free limit শেষ (যে মডেলগুলো চালু আছে সবগুলোর)। বাংলাদেশ সময় দুপুর ~১-২টায় reset হয় — তখন আবার চেষ্টা করো।'+(e.detail?' ['+e.detail+']':''),daily:true});
  if(st===429||st===503||st===529||e.name==='AbortError')return s.status(429).json({error:'AI এখন ব্যস্ত/limit শেষ — একটু পরে নিজে আবার চেষ্টা করবে'+(e.detail?' ['+e.detail+']':''),retry:true,wait:e.wait||0});
  if(e.setup)return s.status(400).json({error:e.message,setup:true});
  if(st===401||st===403||/API key|API_KEY|permission/i.test(e.message||''))return s.status(400).json({error:'AI API key ঠিক নয় বা অনুমতি নেই — Vercel এ key দেখো'});
  if(e instanceof SyntaxError||/AI এর উত্তর/.test(e.message||''))return s.status(502).json({error:'AI এর উত্তর বোঝা যায়নি — আবার চেষ্টা করো',retry:true});
  console.error('extract',e&&e.message);s.status(500).json({error:'এক্সট্র্যাক্ট হয়নি: '+String(e&&e.message||'').slice(0,200)})}};
handler.normQ=normQ;handler.normYear=normYear;handler.normInst=normInst;handler.parseJson=parseJson;
module.exports=handler;
