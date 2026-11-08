// /privacy ও /terms — সার্ভার থেকে সরাসরি HTML (Google OAuth verification ও SEO র জন্য public, index-যোগ্য)
const SITE='https://paraffin.tech',UPDATED='২৯ অক্টোবর ২০২৬';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const contact=()=>{const m=String(process.env.CONTACT_EMAIL||'').trim();return m&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)?`<a href="mailto:${esc(m)}">${esc(m)}</a>`:'অ্যাপে লগইন করে “সাপোর্ট” পেজ থেকে'};
const PAGES={
privacy:{path:'/privacy',title:'প্রাইভেসি পলিসি | Paraffin (প্যারাফিন)',desc:'Paraffin (প্যারাফিন) কোন তথ্য নেয়, কেন নেয়, কীভাবে রাখে এবং Google দিয়ে সাইন ইন করলে কী ঘটে — সহজ ভাষায়।',h1:'প্রাইভেসি পলিসি',body:()=>`
<p>Paraffin (প্যারাফিন) — <a href="${SITE}/">paraffin.tech</a> — বাংলাদেশের শিক্ষার্থীদের জন্য একটি অনলাইন প্রস্তুতি প্ল্যাটফর্ম। তোমার তথ্য আমরা কীভাবে ব্যবহার করি, এই পাতায় সহজ ভাষায় লেখা আছে।</p>
<h2>১. আমরা কোন তথ্য নিই</h2>
<ul>
<li><b>একাউন্টের তথ্য:</b> নাম, স্কুল/কলেজ/কোচিংয়ের নাম, কিসের প্রস্তুতি নিচ্ছ (ক্লাস ৬–৮, SSC, HSC, ভর্তি, BCS), শ্রেণি/বিভাগ, ফোন নম্বর (ঐচ্ছিক) ও ইমেইল।</li>
<li><b>Google দিয়ে সাইন ইন করলে:</b> Google থেকে শুধু তোমার <b>নাম ও যাচাইকৃত ইমেইল ঠিকানা</b> পাই। তোমার Gmail-এর মেইল, কন্টাক্ট, Drive বা অন্য কোনো Google তথ্য আমরা চাই না, দেখিও না। Google দিয়ে খোলা একাউন্টে আমরা কোনো পাসওয়ার্ড রাখি না।</li>
<li><b>পাসওয়ার্ড:</b> ফোন/ইমেইল দিয়ে একাউন্ট খুললে পাসওয়ার্ড এনক্রিপ্ট (hash) করা অবস্থায় থাকে; আমরাও তা পড়তে পারি না।</li>
<li><b>পড়াশোনার তথ্য:</b> পরীক্ষার ফলাফল, দেওয়া উত্তর, বুকমার্ক, কোন প্রশ্ন পড়া হয়েছে।</li>
<li><b>ব্যবহারের তথ্য:</b> কোন পেজ কতক্ষণ দেখা হয়েছে, কখন লগইন করেছ — অ্যাপ ভালো করার জন্য।</li>
<li><b>পেমেন্ট (পেইড কোর্সে):</b> বিকাশ/নগদের মতো পদ্ধতির নাম, ট্রানজেকশন আইডি ও টাকার পরিমাণ। কার্ড বা ব্যাংক একাউন্টের তথ্য আমরা নিই না।</li>
<li><b>ঐচ্ছিক:</b> প্রোফাইল ছবি, এবং কোনো প্রশ্নে ভুল পেলে তুমি যে রিপোর্ট (লেখা/ছবি) পাঠাও।</li>
</ul>
<h2>২. কেন ব্যবহার করি</h2>
<ul><li>তোমার ক্লাস/বিভাগ অনুযায়ী সঠিক প্রশ্ন, পরীক্ষা ও কোর্স দেখাতে।</li><li>রেজাল্ট ও অগ্রগতি দেখাতে, কোর্সের অ্যাক্সেস দিতে।</li><li>একাউন্ট নিরাপদ রাখতে ও অপব্যবহার ঠেকাতে।</li><li>সাপোর্টে সাড়া দিতে এবং প্ল্যাটফর্ম উন্নত করতে।</li></ul>
<h2>৩. কার সাথে শেয়ার করি</h2>
<p>তোমার তথ্য <b>বিক্রি করি না</b>, বিজ্ঞাপনের জন্যও কাউকে দিই না। শুধু সেবা চালাতে যা দরকার: ওয়েবসাইট হোস্টিং (Hostinger), Google সাইন-ইন, ফন্ট ও স্ক্রিপ্ট লোড করার সেবা (Google Fonts, jsDelivr)। Paraffin-এর অ্যাডমিন ও অনুমোদিত শিক্ষক পরীক্ষার ফলাফল ও রিপোর্ট দেখতে পারেন। আইনি বাধ্যবাধকতা থাকলে প্রযোজ্য কর্তৃপক্ষকে তথ্য দিতে হতে পারে।</p>
<p>Google থেকে পাওয়া তথ্যের ব্যবহার Google API Services User Data Policy (Limited Use-এর শর্তসহ) মেনে চলে।</p>
<h2>৪. কুকি ও ব্রাউজার স্টোরেজ</h2>
<p>লগইন টোকেন, থিম (লাইট/ডার্ক) ও পছন্দ তোমার ব্রাউজারে (localStorage/sessionStorage) থাকে, যাতে বারবার লগইন করতে না হয়। আমরা বিজ্ঞাপন বা ট্র্যাকিং কুকি ব্যবহার করি না। Google সাইন-ইন বাটন Google-এর নিজের কুকি ব্যবহার করতে পারে।</p>
<h2>৫. নিরাপত্তা</h2>
<p>সাইটটি HTTPS-এ চলে এবং পাসওয়ার্ড hash করে রাখা হয়। তবে ইন্টারনেটে কোনো ব্যবস্থাই ১০০% নিরাপদ নয়; তাই নিজের একাউন্ট ও পাসওয়ার্ড গোপন রেখো।</p>
<h2>৬. তথ্য কতদিন রাখি, কীভাবে মুছবে</h2>
<p>একাউন্ট থাকা পর্যন্ত তথ্য রাখি। নিজের একাউন্ট ও তথ্য মুছে ফেলতে বা ঠিক করতে চাইলে নিচের যোগাযোগ মাধ্যমে জানাও; আমরা যথাসম্ভব দ্রুত ব্যবস্থা নেব (আইন অনুযায়ী যে তথ্য রাখা বাধ্যতামূলক, তা ছাড়া)।</p>
<h2>৭. কম বয়সীদের জন্য</h2>
<p>ক্লাস ৬–৮ এর শিক্ষার্থীরা অভিভাবকের জানার মধ্যে ব্যবহার করবে বলে আমরা আশা করি। অভিভাবক চাইলে সন্তানের তথ্য দেখতে বা মুছতে যোগাযোগ করতে পারেন।</p>
<h2>৮. পরিবর্তন</h2>
<p>এই পলিসি বদলালে এই পাতায় নতুন তারিখসহ দেখানো হবে।</p>
<h2>৯. যোগাযোগ</h2>
<p>প্রশ্ন বা অনুরোধ থাকলে: ${contact()}।</p>`},
terms:{path:'/terms',title:'শর্তাবলি | Paraffin (প্যারাফিন)',desc:'Paraffin (প্যারাফিন) ব্যবহারের নিয়ম ও শর্তাবলি — একাউন্ট, কনটেন্ট, পেইড কোর্স ও আচরণবিধি।',h1:'ব্যবহারের শর্তাবলি',body:()=>`
<p>Paraffin (প্যারাফিন) ব্যবহার করলে তুমি নিচের শর্তগুলো মেনে নিচ্ছ বলে ধরা হবে। শর্ত মানতে না চাইলে অনুগ্রহ করে সাইটটি ব্যবহার করো না।</p>
<h2>১. একাউন্ট</h2>
<ul><li>সঠিক তথ্য দিয়ে একাউন্ট খুলবে। একাউন্ট শুধু তোমার নিজের ব্যবহারের জন্য।</li><li>পাসওয়ার্ড বা লগইন গোপন রাখা তোমার দায়িত্ব। তোমার একাউন্টে যা ঘটে, তার দায় তোমার।</li><li>Google দিয়ে সাইন ইন করলে তোমার Google একাউন্টের নিরাপত্তাও তোমার দায়িত্ব।</li></ul>
<h2>২. ব্যবহারের নিয়ম</h2>
<ul><li>প্রশ্ন, নোট, বই, ভিডিও বা অন্য কনটেন্ট কপি করে বিক্রি, বিতরণ বা অন্য কোথাও প্রকাশ করা যাবে না।</li><li>লাইভ পরীক্ষা বা কুইজে অসদুপায় অবলম্বন, একাধিক একাউন্ট বানানো, সাইটে স্বয়ংক্রিয় টুল দিয়ে তথ্য টেনে নেওয়া বা সাইটের ক্ষতি করার চেষ্টা নিষিদ্ধ।</li><li>অন্যের সাথে অশালীন বা আপত্তিকর আচরণ করা যাবে না।</li></ul>
<h2>৩. কনটেন্ট ও মালিকানা</h2>
<p>Paraffin-এর প্রশ্ন, ব্যাখ্যা, নকশা ও অন্যান্য কনটেন্টের অধিকার Paraffin বা সংশ্লিষ্ট লাইসেন্সদাতার। তুমি এগুলো শুধু নিজের শেখার জন্য ব্যবহার করতে পারবে।</p>
<h2>৪. পেইড কোর্স ও পেমেন্ট</h2>
<p>কিছু কোর্স পেইড। বিকাশ/নগদের মাধ্যমে টাকা পাঠিয়ে ট্রানজেকশন আইডি দিলে আমরা যাচাই করে কোর্সের অ্যাক্সেস চালু করি। ভুল ট্রানজেকশন আইডি বা ভুয়া পেমেন্ট দিলে অ্যাক্সেস দেওয়া হবে না। পেমেন্টে সমস্যা বা ফেরত সংক্রান্ত অনুরোধ হলে যোগাযোগ করো — প্রতিটি ক্ষেত্র আলাদাভাবে দেখা হবে।</p>
<h2>৫. সঠিকতা ও ফলাফল</h2>
<p>আমরা প্রশ্ন ও উত্তর সঠিক রাখার চেষ্টা করি, তবে ভুল থাকতে পারে। ভুল পেলে প্রশ্নের নিচের রিপোর্ট অপশন দিয়ে জানিও। কোনো পরীক্ষায় নির্দিষ্ট ফলাফলের নিশ্চয়তা আমরা দিই না।</p>
<h2>৬. একাউন্ট স্থগিত বা বন্ধ</h2>
<p>শর্ত ভাঙলে বা অপব্যবহার দেখা গেলে আমরা একাউন্ট সাময়িক বা স্থায়ীভাবে বন্ধ করতে পারি।</p>
<h2>৭. সেবা পরিবর্তন ও দায়সীমা</h2>
<p>আমরা সেবার কোনো অংশ বদলাতে বা বন্ধ করতে পারি। সেবা যেমন আছে তেমন দেওয়া হয়; সাইট সবসময় নির্বিঘ্ন থাকবে বলে নিশ্চয়তা দিই না। আইন যতটুকু অনুমতি দেয়, তার বাইরে অপ্রত্যক্ষ ক্ষতির দায় আমরা নিই না।</p>
<h2>৮. প্রযোজ্য আইন</h2>
<p>এই শর্তাবলি বাংলাদেশের প্রচলিত আইন অনুযায়ী ব্যাখ্যা করা হবে।</p>
<h2>৯. প্রাইভেসি</h2>
<p>তোমার তথ্য আমরা কীভাবে ব্যবহার করি, তা <a href="/privacy">প্রাইভেসি পলিসিতে</a> আছে।</p>
<h2>১০. যোগাযোগ</h2>
<p>প্রশ্ন বা অভিযোগ থাকলে: ${contact()}।</p>`}};
const html=k=>{const p=PAGES[k];return `<!DOCTYPE html>
<html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${SITE}${p.path}"><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#16a34a"><meta name="application-name" content="Paraffin"><meta name="robots" content="index,follow">
<meta property="og:type" content="website"><meta property="og:site_name" content="Paraffin"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:url" content="${SITE}${p.path}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap">
<style>:root{--bg:#f4f8f6;--card:#fff;--border:#e2ece7;--text:#0d1712;--dim:#5b6d64;--accent:#16a34a}@media(prefers-color-scheme:dark){:root{--bg:#070b09;--card:#0e1512;--border:#1c2b23;--text:#f3f7f5;--dim:#8ba296;--accent:#22c55e}}
*{box-sizing:border-box;margin:0}body{font-family:'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif;background:var(--bg);color:var(--text);line-height:1.8;padding:0 16px 48px}
.w{max-width:760px;margin:0 auto}.top{padding:20px 0 8px;display:flex;align-items:center;gap:10px}.top a{color:var(--accent);font-weight:700;text-decoration:none;font-size:18px}
.c{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px 20px 8px;margin-top:8px}
h1{font-size:26px;font-weight:800;margin-bottom:4px}.d{color:var(--dim);font-size:13px;margin-bottom:12px}h2{font-size:17px;font-weight:700;margin:20px 0 6px}p,li{font-size:15px}p{margin:6px 0}ul{padding-left:22px;margin:6px 0}li{margin:4px 0}a{color:var(--accent)}
.f{margin-top:18px;font-size:13px;color:var(--dim);text-align:center}.f a{margin:0 6px}</style></head>
<body><div class="w"><div class="top"><a href="/">← Paraffin | প্যারাফিন</a></div>
<main class="c"><h1>${esc(p.h1)}</h1><div class="d">সর্বশেষ হালনাগাদ: ${UPDATED}</div>${p.body()}</main>
<div class="f"><a href="/privacy">প্রাইভেসি পলিসি</a>·<a href="/terms">শর্তাবলি</a>·<a href="/">হোম</a></div></div></body></html>`};
exports.html=html;exports.paths={'/privacy':'privacy','/terms':'terms'};
