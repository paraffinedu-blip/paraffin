const A=require('../activity'),r=require('express').Router(),db=require('../db'),bcrypt=require('bcryptjs'),jwt=require('../jwt'),{auth,pv,dropUser}=require('../middleware'),{fail}=require('../util'),{limit,fails}=require('../ratelimit'),crypto=require('crypto'),{deriveCat}=require('../catalog');
// token এ password-ছাপ (pv) থাকে → পাসওয়ার্ড বদলালে পুরোনো token বাতিল (middleware.js)
const sign=(u,hash)=>jwt.sign({id:u.id,role:u.role,...(hash?{pv:pv(hash)}:{})},process.env.JWT_SECRET);
const safeEq=(a,b)=>{const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)};
const DUMMY=bcrypt.hashSync('dummy-password',10); // user না থাকলেও bcrypt চালাই → সময় দেখে user আছে কিনা বোঝা যায় না
const MINPW=6;
// ---- phone / email helpers: Bangla digit, +880, 880 sob 01XXXXXXXXX te normalize ----
const en=s=>String(s||'').replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));
const normPhone=p=>{let d=en(p).replace(/[\s\-()]/g,'');if(d.startsWith('+880'))d='0'+d.slice(4);else if(d.startsWith('880'))d='0'+d.slice(3);return d};
const PH=/^01[3-9]\d{8}$/,EM=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
r.post('/register',limit('register',10,3600000),async(q,s)=>{try{const{name,password,exam_type,class_name,department,category}=q.body||{},inst=String((q.body||{}).institution||'').replace(/\s+/g,' ').trim(),phone=normPhone(q.body.phone),email=String(q.body.email||'').trim().toLowerCase();
 // ফোন অথবা Gmail — যেকোনো একটি দিলেই হবে, অন্যটি ঐচ্ছিক
 if(!String(name||'').trim()||!password||typeof password!=='string')return s.status(400).json({error:'নাম ও পাসওয়ার্ড দাও'});
 if(String(name).trim().length>100)return s.status(400).json({error:'নাম ১০০ অক্ষরের মধ্যে দাও'});
 if(inst.length<2)return s.status(400).json({error:'স্কুল/কলেজ/কোচিংয়ের নাম দাও'});
 if(inst.length>150)return s.status(400).json({error:'প্রতিষ্ঠানের নাম ১৫০ অক্ষরের মধ্যে দাও'});
 if(email.length>120)return s.status(400).json({error:'ইমেইল অনেক লম্বা'});
 if(String(password).length>72)return s.status(400).json({error:'পাসওয়ার্ড সর্বোচ্চ ৭২ অক্ষর'});
 if(email)return s.status(400).json({error:'Gmail দিয়ে একাউন্ট খুলতে “Google দিয়ে চালিয়ে যাও” বাটন ব্যবহার করো — শুধু Google এ থাকা আসল Gmail-ই চলবে'}); // টাইপ করা ইমেইল যাচাই করা যায় না → Gmail শুধু Google সাইন-ইন দিয়ে
 if(!phone)return s.status(400).json({error:'ফোন নম্বর দাও (Gmail দিয়ে খুলতে নিচের Google বাটন ব্যবহার করো)'});
 if(phone&&!PH.test(phone))return s.status(400).json({error:'ফোন নম্বর ঠিক নয় (যেমন: 01712345678)'});
  if(String(password).length<MINPW)return s.status(400).json({error:'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও'});
 const w=[],a=[];if(phone){w.push('phone=?');a.push(phone)}if(email){w.push('email=?');a.push(email)}
 const[dup]=await db.query('SELECT phone,email FROM users WHERE '+w.join(' OR '),a);
 if(dup.length)return s.status(400).json({error:phone&&dup.some(x=>x.phone===phone)?'এই ফোন নম্বর আগে থেকেই আছে — লগইন করো':'এই ইমেইল আগে থেকেই আছে — লগইন করো'});
 // purono/muchhe-fela user-er payment/result/bookmark (jar user ar nei) bad -- nahole notun user-er id er sathe mile giye onner "kena course" dekhay
 for(const t of['payments','results','bookmarks','book_bookmarks']){try{await db.query('DELETE FROM '+t+' WHERE user_id IS NOT NULL AND user_id NOT IN(SELECT id FROM users)')}catch(e){console.error('orphan clean',t,e.message)}}
 const hash=await bcrypt.hash(password,10);
 const ins=async()=>db.query('INSERT INTO users(name,phone,email,password_hash,exam_type,class_name,department,pf_no,category,institution) VALUES(?,?,?,?,?,?,?,?,?,?)',[String(name).trim(),phone||null,email||null,hash,String(exam_type||'').slice(0,100)||null,String(class_name||'').slice(0,100)||null,String(department||'').slice(0,100)||null,await db.nextPf(false),/^[a-z0-9_]{1,30}$/.test(category||'')?category:'',inst]);
 let x;try{[x]=await ins()}catch(e){if(e.code==='ER_BAD_NULL_ERROR'||e.code==='ER_DATA_TOO_LONG'){await db.fixUsers();[x]=await ins()}else if(e.code==='ER_BAD_FIELD_ERROR'){await db.query('ALTER TABLE users ADD COLUMN institution VARCHAR(150) NULL');[x]=await ins()}else throw e}
 A.log(x.insertId,'register',{sid:q.body&&q.body.sid,screen:'onboard',label:String(category||'').slice(0,30)});
 s.json({token:sign({id:x.insertId,role:'student'},hash),name:String(name).trim()});
}catch(e){console.error(e);s.status(e.code==='ER_DUP_ENTRY'?400:500).json({error:e.code==='ER_DUP_ENTRY'?'এই ফোন/ইমেইল আগে থেকেই আছে — লগইন করো':fail(e)});}});
// রেজিস্ট্রেশন ফর্মে সাজেশনের জন্য — শিক্ষার্থীরা যেসব প্রতিষ্ঠানের নাম দিয়েছে (একই নাম যেন বারবার ভিন্ন বানানে না আসে)
let INST_C={t:0,v:[]};
r.get('/institutions',limit('inst',60,60000),async(q,s)=>{try{if(Date.now()-INST_C.t>12e4){const[x]=await db.query("SELECT institution n,COUNT(*) c FROM users WHERE role='student' AND institution IS NOT NULL AND institution<>'' GROUP BY institution ORDER BY c DESC LIMIT 300");INST_C={t:Date.now(),v:x.map(z=>z.n)}}s.json(INST_C.v)}catch(e){s.json([])}});
// login: ফোন নম্বর অথবা ইমেইল — যেকোনো একটি দিলেই হবে (পুরোনো ক্লায়েন্টের জন্য body.phone ও চলবে)
r.post('/login',async(q,s)=>{try{
 const raw=String(q.body&&(q.body.id||q.body.phone||q.body.email)||'').trim().slice(0,150),isMail=raw.includes('@'),phone=normPhone(raw),email=raw.toLowerCase(),pwd=String(q.body&&q.body.password||'').slice(0,200);
 // brute-force রোধ: একই account এ ৮ বার ভুল / একই IP থেকে ৩০ বার ভুল হলে ১৫ মিনিট বন্ধ
 const acc='id:'+(isMail?email:phone||raw),kId=acc+'|'+q.ip,kIp='ip:'+q.ip,WIN=15*60*1000;
 // (১) একই IP থেকে একই account এ ৮ বার ভুল (২) একই IP থেকে ৩০ বার ভুল (৩) সব IP মিলিয়ে একই account এ ৬০ বার ভুল → ১৫ মিনিট বন্ধ
 // অন্য কেউ বাইরে থেকে ভুল দিয়ে তোমার account lock করে দিতে পারবে না (কারণ (১) IP-ভিত্তিক)
 if(fails.blocked(kId,8)||fails.blocked(kIp,30)||fails.blocked(acc,60))return s.status(429).json({error:fails.MSG});
 const bad=()=>{fails.add(kId,WIN);fails.add(kIp,WIN);fails.add(acc,WIN);return s.status(401).json({error:'ভুল ফোন/ইমেইল বা পাসওয়ার্ড'})};
 const AP=process.env.ADMIN_PHONE,AW=process.env.ADMIN_PASSWORD;
 if(AP&&AW&&(raw===AP||phone===normPhone(AP))&&safeEq(pwd,AW)){fails.clear(kId);return s.json({token:sign({id:0,role:'admin'}),name:'Admin',role:'admin'})}
 const[[u]]=isMail?await db.query('SELECT * FROM users WHERE email=?',[email]):await db.query('SELECT * FROM users WHERE phone IN(?,?)',[phone,raw]);
 if(!(await bcrypt.compare(pwd,u?u.password_hash:DUMMY))||!u)return bad();
 fails.clear(kId);
 if(u.banned&&u.role!=='admin')return s.status(403).json({error:'আপনার একাউন্ট ব্যান করা হয়েছে — সাপোর্টে যোগাযোগ করুন',banned:true});
 A.touch(u.id,'last_login_at');A.touch(u.id,'last_seen_at');A.log(u.id,'login',{sid:q.body&&q.body.sid,screen:'login'});
 s.json({token:sign(u,u.password_hash),name:u.name,role:u.role,category:deriveCat(u)});
}catch(e){console.error(e);s.status(500).json({error:fail(e)});}});

// ================= Google দিয়ে সাইন ইন / সাইন আপ (Google Identity Services) =================
// Client শুধু Google এর ID token পাঠায়; server Google এর tokeninfo দিয়ে যাচাই করে (aud = আমাদের GOOGLE_CLIENT_ID, ইমেইল verified, মেয়াদ বাকি)।
// নতুন Gmail হলে শিক্ষার্থীকে কিসের প্রস্তুতি/ক্লাস/বিভাগ/প্রতিষ্ঠান দিতেই হবে — না দিলে একাউন্ট হয় না।
const {CATS}=require('../catalog');
const GCID=()=>String(process.env.GOOGLE_CLIENT_ID||'').trim();
r.get('/config',(q,s)=>s.json({googleClientId:GCID()}));
async function gVerify(cred){
 if(!GCID())return{code:503,err:'Google লগইন এখনো চালু হয়নি — অন্য উপায়ে লগইন করো'};
 cred=String(cred||'');if(cred.length<100||cred.length>4000)return{code:400,err:'Google থেকে ভুল তথ্য এসেছে — আবার চেষ্টা করো',expired:true};
 const ac=new AbortController(),t=setTimeout(()=>ac.abort(),8000);
 try{const x=await fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(cred),{signal:ac.signal}),d=await x.json().catch(()=>({}));
  if(!x.ok||d.aud!==GCID()||!/^(https:\/\/)?accounts\.google\.com$/.test(String(d.iss||''))||!(d.email_verified===true||d.email_verified==='true')||!d.email||!d.sub||Number(d.exp)*1000<Date.now())return{code:401,err:'Google সাইন-ইন যাচাই হয়নি — আবার Google দিয়ে সাইন ইন করো',expired:true};
  return{sub:String(d.sub),email:String(d.email).trim().toLowerCase(),name:String(d.name||'').replace(/\s+/g,' ').trim().slice(0,100)}}
 catch(e){return{code:503,err:'Google এর সাথে যোগাযোগ হয়নি — আবার চেষ্টা করো'}}
 finally{clearTimeout(t)}}
let gcReady;const gcInit=()=>gcReady||(gcReady=db.query('ALTER TABLE users ADD COLUMN google_sub VARCHAR(40) NULL').catch(e=>{if(e.code!=='ER_DUP_FIELDNAME')console.error('google_sub col',e.message)}));
const gFind=async g=>{await gcInit();const[[u]]=await db.query('SELECT * FROM users WHERE google_sub=? OR email=? ORDER BY (google_sub=?) DESC LIMIT 1',[g.sub,g.email,g.sub]);return u||null};
r.post('/google',limit('google',40,900000),async(q,s)=>{try{
 const g=await gVerify(q.body&&q.body.credential);if(g.err)return s.status(g.code).json({error:g.err,expired:!!g.expired});
 const u=await gFind(g);
 if(!u)return s.json({needsSignup:true,name:g.name,email:g.email});
 if(u.role!=='student')return s.status(403).json({error:'এই একাউন্টে Google দিয়ে লগইন চলবে না — ফোন/ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করো'});
 if(u.google_sub!==g.sub)return s.status(409).json({error:'এই Gmail দিয়ে আগেই পাসওয়ার্ড দিয়ে একাউন্ট খোলা হয়েছে — ওই Gmail ও পাসওয়ার্ড দিয়ে লগইন করো'});
 if(u.banned)return s.status(403).json({error:'আপনার একাউন্ট ব্যান করা হয়েছে — সাপোর্টে যোগাযোগ করুন',banned:true});
 A.touch(u.id,'last_login_at');A.touch(u.id,'last_seen_at');A.log(u.id,'login',{sid:q.body&&q.body.sid,screen:'login',label:'google'});
 s.json({token:sign(u,u.password_hash),name:u.name,role:u.role,category:deriveCat(u)});
}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.post('/google-register',limit('google_reg',10,3600000),async(q,s)=>{try{
 const b=q.body||{},g=await gVerify(b.credential);if(g.err)return s.status(g.code).json({error:g.err,expired:!!g.expired});
 const name=String(b.name||'').replace(/\s+/g,' ').trim()||g.name,inst=String(b.institution||'').replace(/\s+/g,' ').trim(),phone=normPhone(b.phone),category=String(b.category||''),exam_type=String(b.exam_type||'').trim();
 // শিক্ষার্থীর ধরন বোঝার তথ্য বাধ্যতামূলক
 if(!name)return s.status(400).json({error:'নাম দাও'});
 if(name.length>100)return s.status(400).json({error:'নাম ১০০ অক্ষরের মধ্যে দাও'});
 if(inst.length<2)return s.status(400).json({error:'স্কুল/কলেজ/কোচিংয়ের নাম দাও'});
 if(inst.length>150)return s.status(400).json({error:'প্রতিষ্ঠানের নাম ১৫০ অক্ষরের মধ্যে দাও'});
 if(!exam_type||!CATS.includes(category))return s.status(400).json({error:'কিসের প্রস্তুতি নিচ্ছ, ক্লাস/বিভাগ — সব তথ্য দাও'});
 if(phone&&!PH.test(phone))return s.status(400).json({error:'ফোন নম্বর ঠিক নয় (যেমন: 01712345678)'});
 if(await gFind(g))return s.status(409).json({error:'এই Gmail দিয়ে আগে থেকেই একাউন্ট আছে — লগইন করো'});
 if(phone){const[d]=await db.query('SELECT id FROM users WHERE phone=?',[phone]);if(d.length)return s.status(400).json({error:'এই ফোন নম্বর আগে থেকেই আছে — ফোন ছাড়া চেষ্টা করো বা লগইন করো'})}
 for(const t of['payments','results','bookmarks','book_bookmarks']){try{await db.query('DELETE FROM '+t+' WHERE user_id IS NOT NULL AND user_id NOT IN(SELECT id FROM users)')}catch(e){console.error('orphan clean',t,e.message)}}
 const hash=await bcrypt.hash(crypto.randomBytes(24).toString('hex'),10); // পাসওয়ার্ড নেই (random) — শুধু Google দিয়েই ঢোকা যাবে
 const ins=async()=>db.query('INSERT INTO users(name,phone,email,password_hash,exam_type,class_name,department,pf_no,category,institution,google_sub) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[name,phone||null,g.email,hash,exam_type.slice(0,100),String(b.class_name||'').slice(0,100)||null,String(b.department||'').slice(0,100)||null,await db.nextPf(false),category,inst,g.sub]);
 let x;try{[x]=await ins()}catch(e){if(e.code==='ER_BAD_NULL_ERROR'||e.code==='ER_DATA_TOO_LONG'){await db.fixUsers();[x]=await ins()}else if(e.code==='ER_BAD_FIELD_ERROR'){await db.query('ALTER TABLE users ADD COLUMN institution VARCHAR(150) NULL').catch(()=>{});[x]=await ins()}else throw e}
 A.log(x.insertId,'register',{sid:b.sid,screen:'onboard',label:('g:'+category).slice(0,30)});
 s.json({token:sign({id:x.insertId,role:'student'},hash),name,category});
}catch(e){console.error(e);s.status(e.code==='ER_DUP_ENTRY'?400:500).json({error:e.code==='ER_DUP_ENTRY'?'এই ফোন/ইমেইল আগে থেকেই আছে — লগইন করো':fail(e)})}});

const hasAdmin=async()=>!!(process.env.ADMIN_PHONE&&process.env.ADMIN_PASSWORD)||(await db.query("SELECT id FROM users WHERE role='admin' LIMIT 1"))[0].length>0;
r.get('/setup-status',async(q,s)=>{try{s.json({needsSetup:!(await hasAdmin())})}catch(e){s.status(500).json({error:fail(e)})}});
r.post('/setup-admin',limit('setup',10,3600000),async(q,s)=>{try{
 if(await hasAdmin())return s.status(403).json({error:'Admin আগে থেকেই আছে'});
 const phone=normPhone(q.body.phone),pw=String(q.body.password||'');
 if(!PH.test(phone)||pw.length<6||pw.length>72)return s.status(400).json({error:'ফোন নম্বর ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দাও'});
 const[[u]]=await db.query('SELECT * FROM users WHERE phone=?',[phone]);let id,ph;
 if(u){if(!(await bcrypt.compare(pw,u.password_hash)))return s.status(401).json({error:'এই নম্বরে আগে একাউন্ট আছে — সেই পাসওয়ার্ড দাও'});await db.query("UPDATE users SET role='admin' WHERE id=?",[u.id]);id=u.id;ph=u.password_hash}
 else{ph=await bcrypt.hash(pw,10);id=(await db.query("INSERT INTO users(name,phone,password_hash,role,pf_no) VALUES('Admin',?,?,'admin',?)",[phone,ph,await db.nextPf(true)]))[0].insertId}
 s.json({token:sign({id,role:'admin'},ph),name:'Admin',role:'admin'});
}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// logged-in user-er PF ID (admin = 1, student = 2,3,...)
r.get('/me',auth,async(q,s)=>{try{if(!q.user.id)return s.json({pf:1,name:'Admin'});const[[u]]=await db.query('SELECT name,pf_no,role,phone,email,category,exam_type,class_name,department,created_at FROM users WHERE id=?',[q.user.id]);if(!u)return s.status(404).json({error:'user nai'});let inst='';try{const[[z]]=await db.query('SELECT institution FROM users WHERE id=?',[q.user.id]);inst=(z&&z.institution)||''}catch(e){}
 s.json({pf:u.pf_no||(u.role==='admin'?1:q.user.id+1),name:u.name,phone:u.phone,email:u.email||'',category:deriveCat(u),joined:u.created_at,exam_type:u.exam_type||'',class_name:u.class_name||'',department:u.department||'',institution:inst})}catch(e){s.status(500).json({error:fail(e)})}});

// ---- প্রোফাইল ছবি (ঐচ্ছিক): ব্রাউজার ছোট (২৫৬px) করে পাঠায়, এখানে data URL হিসেবে জমা থাকে ----
const AVRE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
r.get('/avatar',auth,async(q,s)=>{try{if(!q.user.id)return s.json({avatar:''});const[[u]]=await db.query('SELECT avatar FROM users WHERE id=?',[q.user.id]);s.json({avatar:(u&&u.avatar)||''})}catch(e){s.status(500).json({error:fail(e)})}});
r.put('/avatar',limit('avatar',20,3600000),auth,async(q,s)=>{try{if(!q.user.id)return s.status(400).json({error:'শিক্ষার্থী একাউন্ট দিয়ে লগইন করো'});const img=String(q.body&&q.body.image||'');
 if(!AVRE.test(img))return s.status(400).json({error:'শুধু ছবি (jpg/png/webp) দেওয়া যাবে'});if(img.length>60000)return s.status(400).json({error:'ছবি অনেক বড় — ছোট ছবি বেছে নাও'});
 await db.query('UPDATE users SET avatar=? WHERE id=?',[img,q.user.id]);s.json({ok:true})}catch(e){s.status(500).json({error:fail(e)})}});
r.delete('/avatar',auth,async(q,s)=>{try{if(q.user.id)await db.query('UPDATE users SET avatar=NULL WHERE id=?',[q.user.id]);s.json({ok:true})}catch(e){s.status(500).json({error:fail(e)})}});
// ================= পাসওয়ার্ড ভুলে গেলে (Forgot / Reset) =================
// Flow: student ফোন/ইমেইল দিয়ে রিকোয়েস্ট পাঠায় -> admin panel এ রিকোয়েস্ট দেখে 6-digit কোড তৈরি করে (৩০ মিনিট valid)
// -> student কোড + নতুন পাসওয়ার্ড দিয়ে রিসেট করে। কোড শুধু hash করে DB তে থাকে, ৫ বার ভুল হলে কোড বাতিল।
let rsReady;const rsInit=()=>rsReady||(rsReady=db.query('CREATE TABLE IF NOT EXISTS password_resets(user_id INT PRIMARY KEY, requested_at DATETIME NOT NULL, code_hash VARCHAR(100) NULL, expires_at DATETIME NULL, attempts INT DEFAULT 0) CHARACTER SET utf8mb4').catch(e=>{rsReady=null;throw e}));
const findUser=async raw=>{raw=String(raw||'').trim();if(!raw)return null;const isMail=raw.includes('@');const[[u]]=isMail?await db.query('SELECT id,role FROM users WHERE email=?',[raw.toLowerCase()]):await db.query('SELECT id,role FROM users WHERE phone IN(?,?)',[normPhone(raw),raw]);return u||null};
// ইমেইল OTP: শিক্ষার্থীর একাউন্টে Gmail থাকলে ৬ সংখ্যার কোড সরাসরি সেই ইমেইলে যায় (১০ মিনিট valid, ৬০ সেকেন্ডের আগে আবার পাঠানো যায় না)।
// ইমেইল না থাকলে / মেইল সেটআপ না থাকলে আগের মতো অ্যাডমিনের কাছে রিকোয়েস্ট যায়। কোড hash করে DB তে থাকে; ৫ বার ভুল হলে বাতিল।
const maskMail=e=>{const[a,b]=String(e).split('@');return a.slice(0,2)+'*'.repeat(Math.max(2,Math.min(6,a.length-2)))+'@'+b};
r.post('/forgot',limit('forgot',6,900000),async(q,s)=>{try{await rsInit();const u=await findUser(q.body.id);
 // user আছে কি নেই — বাইরে থেকে বোঝা যাবে না (একই উত্তর)
 let phone='',mailed=false,masked='',wait=0;try{const[[x]]=await db.query("SELECT v FROM settings WHERE k='support_phone'");phone=x?x.v:''}catch(e){}
 if(u&&u.role==='student'){
  const mailer=require('../mailer'),[[us]]=await db.query('SELECT name,email FROM users WHERE id=?',[u.id]),em=String((us&&us.email)||'').trim();
  if(em&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)&&mailer.enabled()){
   const[[old]]=await db.query('SELECT TIMESTAMPDIFF(SECOND,requested_at,NOW()) ago,code_hash,expires_at>NOW() live FROM password_resets WHERE user_id=?',[u.id]);
   if(old&&old.code_hash&&old.live&&old.ago<60){mailed=true;masked=maskMail(em);wait=60-old.ago}
   else{const code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
    await db.query('INSERT INTO password_resets(user_id,requested_at,code_hash,expires_at,attempts) VALUES(?,NOW(),?,DATE_ADD(NOW(),INTERVAL 10 MINUTE),0) ON DUPLICATE KEY UPDATE requested_at=NOW(),code_hash=VALUES(code_hash),expires_at=VALUES(expires_at),attempts=0',[u.id,await bcrypt.hash(code,8)]);
    try{await mailer.sendOtp(em,code,us.name,10);mailed=true;masked=maskMail(em);wait=60}
    catch(e){console.error('[mail] OTP পাঠানো যায়নি:',e.message);await db.query('UPDATE password_resets SET code_hash=NULL,expires_at=NULL WHERE user_id=?',[u.id])}}}
  if(!mailed)await db.query('INSERT INTO password_resets(user_id,requested_at,code_hash,expires_at,attempts) VALUES(?,NOW(),NULL,NULL,0) ON DUPLICATE KEY UPDATE requested_at=IF(code_hash IS NULL OR expires_at<NOW(),NOW(),requested_at)',[u.id])}
 s.json({ok:true,phone,mailed,masked,wait})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.post('/reset',limit('reset',15,900000),async(q,s)=>{try{await rsInit();const code=String(q.body.code||'').replace(/\D/g,''),pw=String(q.body.password||'');
 if(!code||code.length!==6)return s.status(400).json({error:'৬ সংখ্যার কোড দাও'});
 if(pw.length<MINPW||pw.length>72)return s.status(400).json({error:'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও'});
 const u=await findUser(q.body.id),bad=()=>s.status(400).json({error:'কোড ভুল অথবা মেয়াদ শেষ — আবার রিকোয়েস্ট করো'});
 if(!u)return bad();
 const[[rs]]=await db.query('SELECT * FROM password_resets WHERE user_id=? AND code_hash IS NOT NULL AND expires_at>NOW()',[u.id]);
 if(!rs||rs.attempts>=5)return bad();
 if(!(await bcrypt.compare(code,rs.code_hash))){await db.query('UPDATE password_resets SET attempts=attempts+1 WHERE user_id=?',[u.id]);return bad()}
 await db.query('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(pw,10),u.id]);
 await db.query('DELETE FROM password_resets WHERE user_id=?',[u.id]);dropUser(u.id);
 s.json({ok:true})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.rsInit=rsInit;
module.exports=r;
