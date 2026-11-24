// Public, SEO-friendly single-question pages (/q/:id) + question sitemaps.
// Google e keu prosner lekha search dile ei page ta khulbe. Shob prosno ekshathe pete sign up lagbe (app e).
const db=require('./db'),cache=require('./cache');
const SITE='https://paraffin.tech',PER=10000;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BN=['ক','খ','গ','ঘ','ঙ'];
const plain=s=>String(s==null?'':s).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const cut=(s,n)=>{s=plain(s);return s.length>n?s.slice(0,n-1).trim()+'…':s};
const answers=r=>{const l=String(r.answers||'').split(',').map(x=>x.trim()).filter(x=>x!=='').map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=4);return l.length>1?[...new Set(l)].sort((a,b)=>a-b):[+r.answer]};
const opts=r=>[r.option_a,r.option_b,r.option_c,r.option_d].concat(r.option_e?[r.option_e]:[]).map(x=>x==null?'':String(x));
const srcTag=r=>{try{const j=JSON.parse(r.sources);if(Array.isArray(j)&&j.length)return j.filter(p=>p&&(p.i||p.y)).map(p=>[p.i,p.y].filter(Boolean).join(' ')).join(', ')}catch(e){}return r.tag||[r.institution,r.year].filter(Boolean).join(' ')};
const okImg=u=>/^(https:\/\/|\/uploads\/)[^\s"'<>]{3,500}$/.test(String(u||''))?String(u):'';

function html(r,related){
 const o=opts(r),a=answers(r).filter(i=>o[i]!==undefined&&o[i]!==''),ans=a.map(i=>`(${BN[i]}) ${plain(o[i])}`).join(', ');
 const q=plain(r.question),title=cut(q,70)+' | Paraffin (প্যারাফিন)',desc=cut(q+(ans?' — সঠিক উত্তর: '+ans:''),155),url=SITE+'/q/'+r.id,tag=srcTag(r),img=okImg(r.image_url);
 const ld={'@context':'https://schema.org','@type':'QAPage',mainEntity:{'@type':'Question',name:q,text:q,answerCount:1,acceptedAnswer:{'@type':'Answer',text:ans+(r.explanation?' — '+cut(r.explanation,400):''),url}}};
 const rel=(related||[]).map(x=>`<li><a href="/q/${x.id}">${esc(cut(x.question,90))}</a></li>`).join('');
 return `<!DOCTYPE html>
<html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#16a34a"><meta name="application-name" content="Paraffin"><meta name="robots" content="index,follow,max-snippet:-1">
<meta property="og:type" content="article"><meta property="og:site_name" content="Paraffin"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>
<style>:root{--bg:#f4f8f6;--card:#fff;--border:#e2ece7;--text:#0d1712;--dim:#5b6d64;--accent:#16a34a;--tint:#e8f6ee}@media(prefers-color-scheme:dark){:root{--bg:#070b09;--card:#0e1512;--border:#1c2b23;--text:#f3f7f5;--dim:#8ba296;--accent:#22c55e;--tint:#10231a}}
*{box-sizing:border-box;margin:0}body{font-family:'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif;background:var(--bg);color:var(--text);line-height:1.7;padding:0 16px 48px}
.w{max-width:720px;margin:0 auto}.top{padding:18px 0 8px}.top a{display:inline-block;text-decoration:none}.top img{display:block;height:30px;width:auto}
.bc{font-size:13px;color:var(--dim);margin:2px 0 10px}.c{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:20px 18px;margin-top:8px}
h1{font-size:20px;font-weight:700;line-height:1.55}.tag{display:inline-block;font-size:12px;font-weight:700;color:var(--accent);background:var(--tint);padding:2px 10px;border-radius:99px;margin-bottom:10px}
.o{display:flex;gap:10px;border:1px solid var(--border);border-radius:12px;padding:10px 14px;margin-top:10px;font-size:16px}.o b{color:var(--dim)}.o.ok{border-color:var(--accent);background:var(--tint);font-weight:600}
.ex{margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--tint);font-size:15px}.ex b{color:var(--accent)}img.q{max-width:100%;border-radius:12px;margin-top:12px}
.cta{margin-top:16px;padding:18px;border-radius:18px;border:1px solid var(--accent);background:linear-gradient(180deg,var(--card),var(--tint));text-align:center}.cta b{font-size:17px;display:block;margin-bottom:4px}.cta p{font-size:14px;color:var(--dim);margin-bottom:12px}
.btn{display:inline-block;padding:11px 22px;border-radius:99px;font-weight:700;text-decoration:none;font-size:15px;margin:4px}.btn.p{background:var(--accent);color:#fff}.btn.s{border:1px solid var(--accent);color:var(--accent)}
h2{font-size:16px;margin:22px 0 6px}ul{padding-left:20px}li{margin:6px 0;font-size:15px}a{color:var(--accent)}.f{margin-top:20px;font-size:13px;color:var(--dim);text-align:center}.f a{margin:0 6px}</style></head>
<body><div class="w"><div class="top"><a href="/" aria-label="Paraffin"><picture><source media="(prefers-color-scheme: dark)" srcset="/img/logo-dark.png"><img src="/img/logo.png" alt="Paraffin | প্যারাফিন" width="112" height="30"></picture></a></div>
<div class="bc">${esc(r.subject||'')}${r.chapter?' › '+esc(r.chapter):''}</div>
<main class="c">${tag?`<span class="tag">${esc(tag)}</span>`:''}<h1>${esc(q)}</h1>${img?`<img class="q" src="${esc(img)}" alt="" loading="lazy">`:''}
${o.map((x,i)=>x?`<div class="o${a.includes(i)?' ok':''}"><b>(${BN[i]})</b><span>${esc(plain(x))}${a.includes(i)?' ✓':''}</span></div>`:'').join('')}
${ans?`<div class="ex"><b>সঠিক উত্তর:</b> ${esc(ans)}</div>`:''}${r.explanation?`<div class="ex"><b>ব্যাখ্যা:</b> ${esc(plain(r.explanation))}</div>`:''}</main>
<div class="cta"><b>আরও হাজার হাজার প্রশ্ন, পরীক্ষা ও মডেল টেস্ট</b><p>সব প্রশ্ন একসাথে পেতে এবং পরীক্ষা দিতে ফ্রি সাইন আপ করুন।</p><a class="btn p" href="/?join=1">ফ্রি সাইন আপ</a><a class="btn s" href="/?login=1">সাইন ইন</a></div>
${rel?`<h2>এই বিষয়ের আরও প্রশ্ন</h2><ul>${rel}</ul>`:''}
<div class="f"><a href="/privacy">গোপনীয়তা নীতি</a>·<a href="/terms">শর্তাবলী</a>·<a href="/">হোম</a></div></div></body></html>`}

const notFound=s=>s.status(404).set('X-Robots-Tag','noindex').type('html').send('<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>প্রশ্ন পাওয়া যায়নি | Paraffin</title><p style="font-family:sans-serif;padding:32px">প্রশ্নটি পাওয়া যায়নি। <a href="/">হোমে যান</a></p>');
// bot ke rate limit kora hobe na; manush/scraper ke IP-prothi limit (ekta ekta kore shob prosno tule nite na pare)
const hits=new Map(),BOT=/googlebot|bingbot|duckduckbot|yandex|baiduspider|facebookexternalhit|twitterbot|linkedinbot|slurp|applebot/i;
const limited=q=>{if(BOT.test(q.headers['user-agent']||''))return false;const now=Date.now(),k=q.ip;let a=hits.get(k);if(!a||a.r<now)a={c:0,r:now+600000};a.c++;hits.set(k,a);if(hits.size>20000)for(const[x,v]of hits)if(v.r<now)hits.delete(x);return a.c>200};
exports.html=html;exports.limited=limited;
exports.page=async(q,s)=>{try{const id=parseInt(q.params.id,10);if(!(id>0)||String(id)!==String(q.params.id))return notFound(s);
 if(limited(q))return s.status(429).set('Retry-After','600').type('text').send('অনেক বেশি অনুরোধ। কিছুক্ষণ পরে চেষ্টা করুন।');
 const[[r]]=await db.query('SELECT * FROM questions WHERE id=?',[id]);if(!r||!String(r.question||'').trim())return notFound(s);
 const rel=await db.query('SELECT id,question FROM questions WHERE subject=? AND id>? ORDER BY id LIMIT 6',[r.subject,id]).then(x=>x[0]).catch(()=>[]); // shared cache e rakha hoy na: hajar hajar /q/ page er key main cache (prosno list) ke thele ber kore dito; page e CDN cache already ache
 s.set({'Cache-Control':'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400','X-Robots-Tag':'index, follow'});s.type('html').send(html(r,rel))}catch(e){console.error('qpage',e.message);s.status(500).type('text').send('Server error')}};
// sitemap index -> /sitemap-pages.xml + /sitemap-q-N.xml (10000 prosno kore)
exports.index=async(q,s)=>{try{const n=await cache.get('qcount',3600,async()=>(await db.query('SELECT COUNT(*) n FROM questions'))[0][0].n),k=Math.ceil(n/PER),d=new Date().toISOString().slice(0,10);
 const u=['/sitemap-pages.xml',...Array.from({length:k},(_,i)=>'/sitemap-q-'+(i+1)+'.xml')].map(x=>`  <sitemap><loc>${SITE}${x}</loc><lastmod>${d}</lastmod></sitemap>`).join('\n');
 s.set('Cache-Control','public, max-age=3600');s.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${u}\n</sitemapindex>`)}catch(e){console.error('sitemap',e.message);s.status(500).type('text').send('error')}};
exports.sitemap=async(q,s)=>{try{const n=parseInt(q.params.n,10);if(!(n>=1))return s.status(404).end();
 const ids=await cache.get('qsm|'+n,3600,async()=>(await db.query('SELECT id FROM questions ORDER BY id LIMIT ? OFFSET ?',[PER,(n-1)*PER]))[0]);if(!ids.length)return s.status(404).end();
 s.set('Cache-Control','public, max-age=3600');s.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${ids.map(x=>`  <url><loc>${SITE}/q/${x.id}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`).join('\n')}\n</urlset>`)}catch(e){console.error('sitemap-q',e.message);s.status(500).type('text').send('error')}};
