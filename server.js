require('dotenv').config();
const express=require('express'),cors=require('cors'),path=require('path');
const app=express();
app.disable('x-powered-by');app.set('trust proxy',/^\d+$/.test(process.env.TRUST_PROXY||'')?+process.env.TRUST_PROXY:1); // Vercel proxy এর পেছনে — আসল client IP (rate limit এর জন্য)
// server crash না হয়: কোনো async error ধরা না পড়লেও process বন্ধ হবে না, শুধু log হবে
process.on('unhandledRejection',e=>console.error('unhandledRejection',e));process.on('uncaughtException',e=>console.error('uncaughtException',e));
{const k=process.env.JWT_SECRET;if(!k||k.length<32||/change_?me|^secret|secret$|password|12345/i.test(k)){console.error('❌ JWT_SECRET নেই বা দুর্বল — কমপক্ষে ৩২ অক্ষরের random secret দিতে হবে (না দিলে অন্য কেউ নকল login token বানাতে পারে)। সার্ভার চালু হলো না।');process.exit(1)}}
app.use((q,s,n)=>{s.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Strict-Transport-Security':'max-age=15552000'});n()});
app.use(cors());
// body size: সাধারণ request এ ছোট limit. বড় body (ছবি/bulk) শুধু login-করা admin বা সীমিত রুটে
const {auth,staff}=require('./middleware');
app.use('/api/admin',auth,staff,express.json({limit:'14mb'})); // শিক্ষক শুধু রিপোর্ট দেখতে পারে — বাকি সব routes/admin.js এ admin-only
app.use('/api/questions',(q,s,n)=>q.method==='GET'?n():auth(q,s,()=>staff(q,s,n)),express.json({limit:'14mb'}));
app.use('/api/books',(q,s,n)=>q.method==='GET'?n():auth(q,s,()=>require('./middleware').admin(q,s,n)),express.json({limit:'1mb'})); // GET সবার (student তালিকা দেখে), লেখা শুধু admin
app.use('/api/reports',express.json({limit:'3mb'})); // রিপোর্টে ছোট ছবি থাকতে পারে (≤2MB)
app.use(express.json({limit:'100kb'}));
// বড় JSON (প্রশ্নব্যাংক ইত্যাদি) gzip করে পাঠাই — ডাউনলোড অনেক ছোট হয়, অ্যাডমিন প্যানেল দ্রুত খোলে (নতুন package লাগে না)
{const zlib=require('zlib');app.use('/api',(q,s,n)=>{if(q.method!=='GET'||!/\bgzip\b/.test(q.headers['accept-encoding']||''))return n();const send=s.send;s.send=function(b){if(typeof b!=='string'||b.length<1024||s.getHeader('Content-Encoding'))return send.call(this,b);const me=this;zlib.gzip(b,{level:5},(e,z)=>{if(e)return send.call(me,b);me.setHeader('Content-Encoding','gzip');me.vary('Accept-Encoding');send.call(me,z)});return this};n()})}
// /api response kokhono cache hobe na (nahole ekjoner purchase/login data onno jon dekhte pare)
// cache: admin কিছু বদলালে (POST/PUT/DELETE) server memory cache সাথে সাথে মুছে যায়
app.use('/api',(q,s,n)=>{if(q.method!=='GET'&&!/^\/(live|activity|auth|results|payments|bookmarks|reads|reports)(\/|$)/.test(q.path))s.on('finish',()=>require('./cache').clear());n()}); // ping/activity/login এ cache মুছলে সবার জন্য site ধীর হতো
// সবার জন্য এক রকম public read → CDN/browser কয়েক সেকেন্ড cache করে (দ্রুত load, FreeDB এ চাপ কম). /exams বাদ — live state সময়ের উপর নির্ভর করে।
// user-specific বা লেখার রুট সবসময় no-store.
const PUBLIC_GET=/^\/(questions(\/meta)?|courses|mentors|notices|support|payment-info|books)\/?$/;
app.use('/api',(q,s,n)=>{if(q.method==='GET'&&PUBLIC_GET.test(q.path))s.set('Cache-Control','public, max-age=0, s-maxage=30, stale-while-revalidate=60');else{s.set('Cache-Control','no-store');s.vary('Authorization')}n()});
// Dhyan: require('...') ekhane literal thaka dorkar, nahole Vercel file bundle korte pare na
const use=(p,load,name)=>{try{app.use(p,load())}catch(e){console.error('LOAD FAIL',name,e.message);app.use(p,(q,s)=>s.status(500).json({error:'Load fail: '+name+' → '+e.message}))}};
// public health: শুধু db ok/fail (env/ভেতরের তথ্য বাইরে যায় না). বিস্তারিত: /api/admin/health (admin login লাগে)
app.get('/api/health',async(q,s)=>{try{await require('./db').query('SELECT 1');s.json({db:'ok'})}catch(e){console.error('health',e.message);s.status(500).json({db:'fail'})}});
use('/api/admin',()=>require('./routes/admin'),'routes/admin');
use('/api/auth',()=>require('./routes/auth'),'routes/auth');
use('/api/questions',()=>require('./routes/questions'),'routes/questions');
use('/api/notices',()=>require('./routes/notices'),'routes/notices');
use('/api/results',()=>require('./routes/results'),'routes/results');
use('/api/cron',()=>require('./routes/cron'),'routes/cron');
use('/api/live',()=>require('./routes/live'),'routes/live');
use('/api/vocab',()=>require('./routes/vocab'),'routes/vocab');
use('/api/activity',()=>require('./routes/activity'),'routes/activity');
use('/api',()=>require('./routes/content'),'routes/content');
// SEO: sitemap.xml ও robots.txt (Google এর জন্য)
{
  const SITE = 'https://paraffin.tech';
  const pages = ['/', '/privacy', '/terms']; // অ্যাপটা লগইন-ভিত্তিক SPA (hash route), তাই Google এর জন্য আলাদা public page শুধু '/'। নতুন public page হলে এখানে যোগ করুন

  app.get('/sitemap-pages.xml', (req, res) => {
    const urls = pages
      .map(p => `  <url><loc>${SITE}${p}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>daily</changefreq><priority>${p === '/' ? '1.0' : '0.3'}</priority></url>`)
      .join('\n');
    res.set('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
    );
  });

  { const Q = require('./qpage'); app.get('/sitemap.xml', Q.index); app.get('/sitemap-q-:n.xml', Q.sitemap); app.get('/q/:id', Q.page); }
  app.get('/robots.txt', (req, res) => {
    res.set('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml`
    );
  });
}
// আপলোড করা ছবি (ডিপ্লয় বদলালেও মুছে না, কারণ ফোল্ডারটা অ্যাপের বাইরে)
app.use('/uploads',express.static(require('./uploads').DIR,{maxAge:'30d',immutable:true,index:false,dotfiles:'ignore',setHeaders:s=>s.setHeader('X-Content-Type-Options','nosniff')}));
// static ফাইল: image ৭ দিন, js/css ১ দিন (index.html এ ?v=N দিয়ে নতুন version আসে), html সবসময় revalidate (ETag → 304, দ্রুত). admin ফাইল সবসময় revalidate।
let _idx;const idxHtml=()=>{if(_idx)return _idx;const root=path.join(__dirname,'public');let h=require('fs').readFileSync(path.join(root,'index.html'),'utf8');h=h.replace(/((?:js|css)\/[\w.-]+\.(?:js|css))\?v=\w+/g,(m,f)=>{try{return f+'?v='+require('crypto').createHash('md5').update(require('fs').readFileSync(path.join(root,f))).digest('hex').slice(0,8)}catch(e){return m}});return _idx=h};
app.get(['/','/index.html'],(q,s,n)=>{try{s.set('Cache-Control','public, max-age=0, s-maxage=60, must-revalidate');s.type('html').send(idxHtml())}catch(e){n()}});
app.use(express.static(path.join(__dirname,'public'),{setHeaders:(s,f)=>{const fp=f.replace(/\\/g,'/');
 if(/\/admin\//.test(fp)||/\.html?$/.test(fp))s.setHeader('Cache-Control','public, max-age=0, s-maxage=60, must-revalidate');
 else if(/\.(js|css)$/.test(fp))s.setHeader('Cache-Control','public, max-age=86400, stale-while-revalidate=604800');
 else s.setHeader('Cache-Control','public, max-age=604800, stale-while-revalidate=2592000')}}));
// /privacy ও /terms: public, index-যোগ্য পাতা (Google OAuth ও SEO র জন্য) — SPA fallback এর আগে
{const L=require('./pages');app.get(['/privacy','/privacy/','/terms','/terms/'],(q,s)=>{s.set('Cache-Control','public, max-age=0, s-maxage=300, must-revalidate');s.type('html').send(L.html(L.paths['/'+q.path.replace(/\//g,'')]))})}
// Clean URL (/dashboard, /qbank ...) refresh/share korle o index.html dey (SPA fallback). /api, /admin, /uploads ar file (.js .css .jpg) ager moto-i thake.
// Login-er pichoner page Google index korbe na (noindex); shudhu '/' index hobe.
app.get(/^\/(?!api\/|admin(?:\/|$)|uploads\/)\w+\/?$/,(q,s,n)=>{try{s.set({'Cache-Control':'public, max-age=0, s-maxage=60, must-revalidate','X-Robots-Tag':'noindex, follow'});s.type('html').send(idxHtml())}catch(e){n()}});
app.use((e,q,s,n)=>{if(e&&e.type==='entity.too.large')return s.status(413).json({error:'ডাটা অনেক বড়'});if(e&&(e.type==='entity.parse.failed'||e.status===400))return s.status(400).json({error:'ভুল request'});console.error(e);s.status(500).json({error:require('./util').fail(e)})});
app.listen(process.env.PORT||3000,()=>console.log('Paraffin: http://localhost:3000'));
module.exports=app;
