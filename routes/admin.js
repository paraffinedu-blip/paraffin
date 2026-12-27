const r=require('express').Router(),db=require('../db'),{auth,admin,dropUser}=require('../middleware'),{fail}=require('../util'),{catStr,withCats}=require('../catalog');
// শিক্ষক (role='teacher') এখানে শুধু রিপোর্ট দেখতে পারে (GET /reports). বাকি সব শুধু admin।
r.use(auth,(q,s,n)=>{const role=q.user&&q.user.role;if(role==='admin')return n();if(role==='teacher'&&q.method==='GET'&&/^\/reports\/?$/.test(q.path))return n();s.status(403).json({error:'Admin only'})});
const h=f=>async(q,s)=>{try{s.json(await f(q))}catch(e){console.error(e);s.status(500).json({error:fail(e)})}};
const rows=async(sql,p)=>(await db.query(sql,p))[0];
const B=require('./backup'),zl=require('zlib'),{promisify}=require('util'),gunz=promisify(zl.gunzip),gzp=promisify(zl.gzip);
const del=t=>r.delete('/'+t+'/:id',h(async q=>{await db.query('DELETE FROM '+t+' WHERE id=?',[q.params.id]);return{ok:true}}));
r.get('/health',h(async q=>({seen_ip:q.ip,db:'ok',admin_env:!!(process.env.ADMIN_PHONE&&process.env.ADMIN_PASSWORD),jwt_secret:!!process.env.JWT_SECRET,jwt_strong:String(process.env.JWT_SECRET||'').length>=32,uploads:require('../uploads').DIR,google:!!process.env.GOOGLE_REFRESH_TOKEN})));
r.get('/stats',h(async()=>{const c=async w=>(await rows('SELECT COUNT(*) c FROM '+w))[0].c;
 return{students:await c("users WHERE role='student'"),questions:await c('questions'),courses:await c('courses'),exams:await c('exams'),books:await c('books'),pending:await c("payments WHERE status='pending'")}}));
r.get('/users',h(async()=>{const c='id,pf_no,name,phone,email,exam_type,class_name,department,role,created_at';for(const x of[c+',institution,banned,last_seen_at,last_login_at',c+',institution,banned',c+',banned',c]){try{return await rows('SELECT '+x+' FROM users ORDER BY id DESC LIMIT 3000')}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e}}return[]}));

// ---- শিক্ষক অ্যাকাউন্ট: admin বানায় / সরায় (শিক্ষক প্রশ্ন যোগ-এডিট ও রিপোর্ট দেখতে পারে) ----
const _en=s=>String(s||'').replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)),_np=p=>{let d=_en(p).replace(/[\s\-()]/g,'');if(d.startsWith('+880'))d='0'+d.slice(4);else if(d.startsWith('880'))d='0'+d.slice(3);return d};
const T_PH=/^01[3-9]\d{8}$/,T_EM=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let _roleOk=false;
const ensureRole=async()=>{if(_roleOk)return;try{const[[c]]=await db.query("SELECT COLUMN_TYPE t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'");if(c&&!/teacher/i.test(c.t||''))await db.query("ALTER TABLE users MODIFY role ENUM('student','admin','teacher') DEFAULT 'student'");_roleOk=true}catch(e){console.error('role enum',e.message)}};
r.get('/teachers',h(async()=>{try{return await rows("SELECT id,name,phone,email,created_at FROM users WHERE role='teacher' ORDER BY id DESC")}catch(e){return[]}}));
r.post('/teachers',h(async q=>{
 await ensureRole();
 const b=q.body||{};
 const promote=async u=>{if(u.role==='admin')return{error:'এটা অ্যাডমিন একাউন্ট'};if(u.role==='teacher')return{error:'ইনি আগে থেকেই শিক্ষক'};await db.query("UPDATE users SET role='teacher',banned=0 WHERE id=?",[u.id]);dropUser(u.id);return{ok:true,promoted:true}};
 if(b.id){const[[u]]=await db.query('SELECT id,role FROM users WHERE id=?',[+b.id]);return u?promote(u):{error:'ইউজার পাওয়া যায়নি'}} // শিক্ষার্থীর তালিকা থেকে সরাসরি
 const raw=String(b.login||'').trim();if(!raw)return{error:'শিক্ষকের ফোন নম্বর বা ইমেইল দাও'};
 const isMail=raw.includes('@'),email=isMail?raw.toLowerCase():'',phone=isMail?'':_np(raw);
 if(isMail&&!T_EM.test(email))return{error:'ইমেইল ঠিক নয়'};
 if(!isMail&&!T_PH.test(phone))return{error:'ফোন নম্বর ঠিক নয় (যেমন: 01712345678)'};
 const[[u]]=isMail?await db.query('SELECT id,role FROM users WHERE email=?',[email]):await db.query('SELECT id,role FROM users WHERE phone=?',[phone]);
 if(u)return promote(u); // আগে থেকে একাউন্ট আছে → সেটাকেই শিক্ষক বানাই
 // নতুন একাউন্ট: নাম ও পাসওয়ার্ড লাগবে
 const name=String(b.name||'').trim(),pw=String(b.password||'');
 if(!name)return{error:'এই নম্বরে কোনো একাউন্ট নেই — নতুন বানাতে শিক্ষকের নাম দাও'};
 if(name.length>100)return{error:'নাম ১০০ অক্ষরের মধ্যে দাও'};
 if(pw.length<6)return{error:'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও'};
 if(pw.length>72)return{error:'পাসওয়ার্ড সর্বোচ্চ ৭২ অক্ষর'};
 const hash=await require('bcryptjs').hash(pw,10);
 await db.query("INSERT INTO users(name,phone,email,password_hash,role,pf_no,category) VALUES(?,?,?,?,'teacher',?,'')",[name,phone||null,email||null,hash,await db.nextPf(false)]);
 return{ok:true,created:true}}));
// শিক্ষক থেকে সরানো: একাউন্ট মোছে না, সাধারণ শিক্ষার্থী হয়ে যায় (সাথে সাথে প্যানেলের access বন্ধ)
r.delete('/teachers/:id',h(async q=>{const id=+q.params.id;const[x]=await db.query("UPDATE users SET role='student' WHERE id=? AND role='teacher'",[id]);if(!x.affectedRows)return{error:'শিক্ষক পাওয়া যায়নি'};dropUser(id);return{ok:true}}));
// ---- ডেটাবেস ব্যাকআপ ----
r.get('/backups',h(async()=>{await B.autoIfDue();return B.list()}));
r.get('/backups/drive',h(async()=>{if(!B.driveReady())return{connected:false,files:[]};try{return{connected:true,files:await B.driveList()}}catch(e){return{connected:true,files:[],error:e.message}}}));
r.post('/backups/now',h(async()=>({ok:true,...await B.createBackup('manual')})));
r.delete('/backups/:id',h(async q=>{await db.query('DELETE FROM backups WHERE id=?',[+q.params.id]);return{ok:true}}));
// ?id=ব্যাকআপ-আইডি (না দিলে এখনকার লাইভ ডেটা)  &gz=1 হলে .sql.gz (বড় হলে Vercel এর ৪.৫MB সীমার জন্য)
r.get('/backup/download',async(q,s)=>{try{const id=+q.query.id||0;let sql,when=new Date();
 if(q.query.drive){const z=await B.driveGet(String(q.query.drive));sql=await gunz(z);when=new Date(+q.query.t||Date.now())}
 else if(id){await B.ensure();const[[b]]=await db.query('SELECT data,created_at FROM backups WHERE id=?',[id]);if(!b)return s.status(404).json({error:'ব্যাকআপ পাওয়া যায়নি'});sql=await gunz(b.data);when=new Date(b.created_at)}
 else sql=Buffer.from((await B.dump()).sql,'utf8');
 const stamp=new Date(when.getTime()+6*36e5).toISOString().slice(0,16).replace('T','_').replace(':','-'),name='paraffin-backup-'+stamp;
 if(q.query.gz==='1'){const z=await gzp(sql,{level:9});s.set({'Content-Type':'application/gzip','Content-Disposition':'attachment; filename="'+name+'.sql.gz"'});return s.send(z)}
 if(sql.length>4.2e6)return s.status(413).json({error:'ফাইল বড় — .sql.gz আকারে নামাতে হবে (phpMyAdmin এ সরাসরি import করা যায়)',gz:true});
 s.set({'Content-Type':'application/sql; charset=utf-8','Content-Disposition':'attachment; filename="'+name+'.sql"'});s.send(sql)}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// পরীক্ষার ফলাফল (শুধু student এর) — ?exam=ID দিলে ওই পরীক্ষার
r.get('/results',h(async q=>{const ex=+q.query.exam||0;
 try{await require('./results').finalizeExpired(true)}catch(e){console.error('finalize',e.message)} // সময় শেষ হওয়া সবার ফল আগে জমা
 try{return await rows("SELECT r.id,r.created_at,r.exam_id,COALESCE(e.title,r.exam_title) exam,r.correct,r.wrong,r.skipped,r.total,r.marks,r.score,r.time_sec,u.id uid,u.pf_no,u.name,u.phone,u.email,u.category,u.exam_type,u.class_name,u.department FROM results r JOIN users u ON u.id=r.user_id LEFT JOIN exams e ON e.id=r.exam_id WHERE u.role IN('student','admin','teacher')"+(ex?' AND r.exam_id=?':'')+' ORDER BY r.id DESC LIMIT 5000',ex?[ex]:[])}
 catch(e){if(e.code==='ER_BAD_FIELD_ERROR')return{error:'results টেবিলে নতুন column নেই — add_results_columns.sql চালাও'};throw e}}));
// হালকা 'পরিবর্তন হয়েছে কিনা' চেক — admin ফলাফল পাতা প্রতি ~১০ সেকেন্ডে এটা ডাকে; বদলালে তবেই পুরো তালিকা আবার আনে (লাইভ আপডেট)
r.get('/results/sig',h(async()=>{try{await require('./results').finalizeExpired()}catch(e){console.error('finalize',e.message)}
 const[[c]]=await db.query("SELECT COUNT(*) n,COALESCE(MAX(r.id),0) m FROM results r JOIN users u ON u.id=r.user_id WHERE u.role IN('student','admin','teacher')");let act=0;
 try{const[[a]]=await db.query('SELECT COUNT(*) c FROM live_attempts WHERE submitted=0 AND ends_ms>?',[Date.now()]);act=+a.c}catch(e){}
 return{n:+c.n,m:+c.m,active:act}}));
r.delete('/results/:id',h(async q=>{await db.query('DELETE FROM results WHERE id=?',[+q.params.id]);return{ok:true}}));
// শিক্ষার্থী ব্যান / আনব্যান (শুধু student; admin কে না)
r.post('/users/:id/ban',h(async q=>{const id=+q.params.id,ban=q.body&&q.body.banned?1:0;const[[u]]=await db.query('SELECT id,role FROM users WHERE id=?',[id]);
 if(!u)return{error:'শিক্ষার্থী পাওয়া যায়নি'};if(u.role!=='student')return{error:'অ্যাডমিন একাউন্ট ব্যান করা যায় না'};
 try{await db.query('UPDATE users SET banned=? WHERE id=?',[ban,id])}catch(e){if(e.code==='ER_BAD_FIELD_ERROR')return{error:'banned column নেই — add_banned.sql চালাও'};throw e}
 dropUser(id);return{ok:true,banned:!!ban}}));
// শিক্ষার্থী ডিলিট (payments/results/bookmarks FK দিয়ে সাথে মুছে যায়)
r.delete('/users/:id',h(async q=>{const id=+q.params.id;const[[u]]=await db.query('SELECT id,role FROM users WHERE id=?',[id]);
 if(!u)return{error:'শিক্ষার্থী পাওয়া যায়নি'};if(u.role!=='student')return{error:'অ্যাডমিন একাউন্ট ডিলিট করা যায় না'};
 for(const sql of['DELETE FROM user_stats WHERE user_id=?','DELETE FROM live_attempts WHERE user_id=?','DELETE FROM user_answers WHERE user_id=?','DELETE FROM password_resets WHERE user_id=?','UPDATE reports SET user_id=NULL WHERE user_id=?']){try{await db.query(sql,[id])}catch(e){}}
 await db.query('DELETE FROM users WHERE id=?',[id]);dropUser(id);return{ok:true}}));
r.get('/payments',h(()=>rows('SELECT p.id,p.trx_id,p.method,p.amount,p.status,p.created_at,u.name,u.phone,u.email,c.title course FROM payments p LEFT JOIN users u ON u.id=p.user_id LEFT JOIN courses c ON c.id=p.course_id ORDER BY p.id DESC LIMIT 300')));
r.put('/payments/:id',h(async q=>{if(!['pending','approved','rejected'].includes(q.body.status))throw new Error('bad status');await db.query('UPDATE payments SET status=? WHERE id=?',[q.body.status,q.params.id]);return{ok:true}}));
r.get('/support',h(async()=>{const x=await rows("SELECT k,v FROM settings WHERE k IN('support_phone','support_fb','support_links')"),o={};x.forEach(i=>o[i.k]=i.v);return{phone:o.support_phone||'',fb:o.support_fb||'',links:require('../supportlinks').parse(o.support_links)}}));
r.put('/support',h(async q=>{let ph=String(q.body.phone||'').replace(/[^0-9+]/g,'').slice(0,20),fb=String(q.body.fb||'').trim().slice(0,255);
 if(fb&&!/^https?:\/\//i.test(fb))fb='https://'+fb;
 const SL=require('../supportlinks');const sl=Array.isArray(q.body.links)?JSON.stringify(SL.clean(q.body.links)):null;
 for(const[k,v]of[['support_phone',ph],['support_fb',fb],...(sl===null?[]:[['support_links',sl]])])await db.query('INSERT INTO settings(k,v) VALUES(?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)',[k,v]);return{ok:true}}));
r.get('/payinfo',h(async()=>{const x=await rows("SELECT k,v FROM settings WHERE k IN('pay_bkash','pay_nagad','pay_rocket')"),o={};x.forEach(i=>o[i.k]=i.v);return{bkash:o.pay_bkash||'',nagad:o.pay_nagad||'',rocket:o.pay_rocket||''}}));
r.put('/payinfo',h(async q=>{for(const k of['bkash','nagad','rocket']){const v=String(q.body[k]||'').replace(/[^0-9+\-]/g,'').slice(0,20);await db.query('INSERT INTO settings(k,v) VALUES(?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)',['pay_'+k,v])}return{ok:true}}));
r.get('/notices',h(async()=>(await rows('SELECT * FROM notices ORDER BY id DESC')).map(withCats)));
// প্যাকেজ কার্ডের extra: আগের দাম (কাটা দাম), ব্যাজ (Popular), সাজানোর ক্রম
// কোর্সের রুটিন ইমেজ: একাধিক লিংক '|' দিয়ে জোড়া; শুধু /uploads/.., img/.. বা https:// লিংক চলবে
const routineOf=b=>(Array.isArray(b.routine_img)?b.routine_img:String(b.routine_img||'').split(/[|\n]/)).map(x=>String(x).trim()).filter(x=>/^(https?:\/\/|\/uploads\/|img\/)/i.test(x)).slice(0,12).join('|').slice(0,2000);
const pkx=b=>[String(b.old_price||'').trim().slice(0,20),String(b.badge||'').trim().slice(0,30),Math.max(-9999,Math.min(9999,parseInt(b.sort_order)||0)),routineOf(b),b.is_premium?1:0];
r.post('/courses',h(async q=>{const b=q.body;await db.query('INSERT INTO courses(title,tag,lessons,duration,price,is_free,description,syllabus,category,old_price,badge,sort_order,routine_img,is_premium) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[b.title,b.tag,+b.lessons||0,b.duration,b.is_free?'ফ্রি':b.price,b.is_free?1:0,b.description,(b.syllabus||'').split('\n').map(x=>x.trim()).filter(Boolean).join('|'),catStr(b),...pkx(b)]);return{ok:true}}));
// ---- exam <-> question bank: admin prosner bank theke question bachhai kore exam e jog kore ----
const saveExamQs=async(examId,raw)=>{const ids=[...new Set((Array.isArray(raw)?raw:[]).map(Number).filter(n=>Number.isInteger(n)&&n>0))].slice(0,1000);
 await db.query('DELETE FROM exam_questions WHERE exam_id=?',[examId]);if(!ids.length)return 0;
 const ok=new Set((await rows('SELECT id FROM questions WHERE id IN(?)',[ids])).map(x=>x.id)),keep=ids.filter(x=>ok.has(x));
 if(keep.length)await db.query('INSERT INTO exam_questions(exam_id,question_id,sort_order) VALUES ?',[keep.map((id,n)=>[examId,id,n])]);return keep.length};
// Live exam: is_live + (optional) shuru/shesh somoy (epoch ms)
const negOf=b=>[0.25,0.5].includes(+b.neg_mark)?+b.neg_mark:0; // নেগেটিভ মার্কিং: শুধু ০ / ০.২৫ / ০.৫
const liveOf=b=>{const on=b.is_live?1:0,st=Number(b.live_start)||null,en=Number(b.live_end)||null;if(on&&st&&en&&en<=st)throw new Error('Live শেষের সময় শুরুর সময়ের পরে দাও');return[on,on?st:null,on?en:null]};
r.post('/exams',h(async q=>{const b=q.body,[x]=await db.query('INSERT INTO exams(title,sub,year,duration_min,is_live,live_start,live_end,category,neg_mark) VALUES(?,?,?,?,?,?,?,?,?)',[b.title,b.sub,b.year,+b.duration_min||30,...liveOf(b),catStr(b),negOf(b)]);
 const n=Array.isArray(b.question_ids)?await saveExamQs(x.insertId,b.question_ids):0;return{ok:true,id:x.insertId,questions:n}}));
// পরীক্ষার প্রশ্ন + সঠিক উত্তর + ব্যাখ্যা (Answer Sheet ডাউনলোডের জন্য)
r.get('/exams/:id/sheet',h(async q=>{const[e]=await rows('SELECT id,title,sub,year,duration_min,is_live,live_start,live_end,neg_mark FROM exams WHERE id=?',[q.params.id]);if(!e)throw new Error('পরীক্ষা পাওয়া যায়নি');
 const qs=await rows('SELECT qn.* FROM exam_questions eq JOIN questions qn ON qn.id=eq.question_id WHERE eq.exam_id=? ORDER BY eq.sort_order,eq.question_id',[q.params.id]);if(!qs.length)throw new Error('এই পরীক্ষায় কোনো প্রশ্ন যুক্ত নেই');
 const al=x=>{const l=String(x.answers||'').split(',').map(s=>s.trim()).filter(s=>s!=='').map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=4);return l.length>1?[...new Set(l)].sort((a,b)=>a-b):[+x.answer]};
 return{exam:e,questions:qs.map(x=>({id:x.id,subject:x.subject,chapter:x.chapter,q:x.question,options:[x.option_a,x.option_b,x.option_c,x.option_d].concat(x.option_e?[x.option_e]:[]),answers:al(x),exp:x.explanation||'',image:x.image_url||''}))}}));
r.get('/exams/:id/questions',h(async q=>(await rows('SELECT question_id FROM exam_questions WHERE exam_id=? ORDER BY sort_order,question_id',[q.params.id])).map(x=>x.question_id)));
r.get('/reports',h(async q=>{const l=await rows('SELECT r.id,r.text,r.image,r.created_at,u.name,u.phone,q.question FROM reports r LEFT JOIN users u ON u.id=r.user_id LEFT JOIN questions q ON q.id=r.question_id ORDER BY r.id DESC LIMIT 200');return q.user.role==='admin'?l:l.map(x=>({...x,phone:''}))}));
['notices','courses','exams','reports','mentors'].forEach(del);

// ---- Mentors: add / edit / remove ----
const mBody=b=>{const name=String(b.name||'').trim(),kind=['founder','cto'].includes(b.kind)?b.kind:'teacher';if(!name)throw new Error('নাম দাও');return[name.slice(0,100),kind,String(b.role||'').trim().slice(0,120)||null,String(b.email||'').trim().slice(0,120)||null,(/^(https?:\/\/|img\/|\/)/i.test(String(b.photo_url||'').trim())?String(b.photo_url).trim().slice(0,255):null),String(b.whatsapp||'').replace(/[^\d+]/g,'').slice(0,20)||null,(w=>w?(/^https?:\/\//i.test(w)?w:'https://'+w).slice(0,255):null)(String(b.website||'').trim())]};
r.get('/mentors',h(()=>rows("SELECT * FROM mentors ORDER BY FIELD(kind,'founder','cto','teacher'),id")));
r.post('/mentors',h(async q=>{await db.query('INSERT INTO mentors(name,kind,role,email,photo_url,whatsapp,website) VALUES(?,?,?,?,?,?,?)',mBody(q.body));return{ok:true}}));
r.put('/mentors/:id',h(async q=>{await db.query('UPDATE mentors SET name=?,kind=?,role=?,email=?,photo_url=?,whatsapp=?,website=? WHERE id=?',[...mBody(q.body),q.params.id]);return{ok:true}}));
// ---- Course lessons (title + link). 'শিরোনাম | লিংক' লাইন ধরে একসাথেও যোগ করা যায় ----
const syncLessons=async cid=>{const n=(await rows('SELECT COUNT(*) c FROM course_lessons WHERE course_id=?',[cid]))[0].c;if(n)await db.query('UPDATE courses SET lessons=? WHERE id=?',[n,cid])};
r.get('/courses/:id/lessons',h(q=>rows('SELECT id,title,url FROM course_lessons WHERE course_id=? ORDER BY sort_order,id',[q.params.id])));
r.post('/courses/:id/lessons',h(async q=>{const cid=+q.params.id,list=(Array.isArray(q.body.lessons)?q.body.lessons:[]).map(x=>({title:String(x.title||'').trim().slice(0,200),url:String(x.url||'').trim().slice(0,500)})).filter(x=>x.title&&x.url);if(!list.length)throw new Error('শিরোনাম ও লিংক দাও');if(list.some(x=>!/^https?:\/\//i.test(x.url)))throw new Error('লিংক http:// বা https:// দিয়ে শুরু হতে হবে');
 const mx=(await rows('SELECT COALESCE(MAX(sort_order),0) m FROM course_lessons WHERE course_id=?',[cid]))[0].m;let i=mx;for(const x of list)await db.query('INSERT INTO course_lessons(course_id,title,url,sort_order) VALUES(?,?,?,?)',[cid,x.title,x.url,++i]);await syncLessons(cid);return{ok:true,added:list.length}}));
r.delete('/lessons/:id',h(async q=>{const[l]=await rows('SELECT course_id FROM course_lessons WHERE id=?',[q.params.id]);await db.query('DELETE FROM course_lessons WHERE id=?',[q.params.id]);if(l){const n=(await rows('SELECT COUNT(*) c FROM course_lessons WHERE course_id=?',[l.course_id]))[0].c;await db.query('UPDATE courses SET lessons=? WHERE id=?',[n,l.course_id])}return{ok:true}}));

// ---- Google Drive (folder + PDF upload). Browser uploads straight to Drive; server only creates the session ----
const gT=async()=>{const x=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID||'',client_secret:process.env.GOOGLE_CLIENT_SECRET||'',refresh_token:process.env.GOOGLE_REFRESH_TOKEN||'',grant_type:'refresh_token'})}).then(r=>r.json());if(!x.access_token)throw new Error('Google login fail: '+(x.error_description||x.error));return x.access_token};
const gH=async(e={})=>({Authorization:'Bearer '+await gT(),...e});
r.get('/drive/folders',h(async()=>{const x=await fetch('https://www.googleapis.com/drive/v3/files?pageSize=100&fields=files(id,name,parents)&q='+encodeURIComponent("mimeType='application/vnd.google-apps.folder' and trashed=false"),{headers:await gH()}).then(r=>r.json());if(x.error)throw new Error(x.error.message);return x.files}));
r.post('/drive/folder',h(async q=>{const x=await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name',{method:'POST',headers:await gH({'Content-Type':'application/json'}),body:JSON.stringify({name:q.body.name,mimeType:'application/vnd.google-apps.folder',parents:q.body.parentId?[q.body.parentId]:undefined})}).then(r=>r.json());if(x.error)throw new Error(x.error.message);return x}));
r.post('/drive/session',h(async q=>{const{name,size,origin,folderId}=q.body;const x=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',{method:'POST',headers:await gH({'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'application/pdf','X-Upload-Content-Length':String(size),Origin:origin}),body:JSON.stringify({name,parents:folderId?[folderId]:undefined})});const url=x.headers.get('location');if(!url)throw new Error('Session fail: '+await x.text());return{url}}));
r.post('/drive/finish',h(async q=>{const id=q.body.fileId;const x=await fetch('https://www.googleapis.com/drive/v3/files/'+id+'/permissions',{method:'POST',headers:await gH({'Content-Type':'application/json'}),body:JSON.stringify({role:'reader',type:'anyone'})});if(!x.ok)throw new Error(await x.text());return{url:'https://drive.google.com/uc?export=download&id='+id}}));

r.put('/courses/:id',h(async q=>{const b=q.body;await db.query('UPDATE courses SET title=?,tag=?,lessons=?,duration=?,price=?,is_free=?,description=?,syllabus=?,category=?,old_price=?,badge=?,sort_order=?,routine_img=?,is_premium=? WHERE id=?',[b.title,b.tag,+b.lessons||0,b.duration,b.is_free?'ফ্রি':b.price,b.is_free?1:0,b.description,(b.syllabus||'').split('\n').map(x=>x.trim()).filter(Boolean).join('|'),catStr(b),...pkx(b),q.params.id]);return{ok:true}}));
r.put('/exams/:id/live',h(async q=>{const on=q.body.is_live?1:0,[e]=await rows('SELECT live_end FROM exams WHERE id=?',[q.params.id]);if(!e)throw new Error('পরীক্ষা পাওয়া যায়নি');
 // purono (shesh hoye jaoa) somoy thakle Live chalu korar somoy segulo muche dei, nahole sathe sathe "ended" hoye jabe
 if(on&&Number(e.live_end)&&Number(e.live_end)<Date.now())await db.query('UPDATE exams SET is_live=1,live_start=NULL,live_end=NULL WHERE id=?',[q.params.id]);
 else await db.query('UPDATE exams SET is_live=? WHERE id=?',[on,q.params.id]);return{ok:true}}));
r.put('/exams/:id',h(async q=>{const b=q.body;await db.query('UPDATE exams SET title=?,sub=?,year=?,duration_min=?,is_live=?,live_start=?,live_end=?,category=?,neg_mark=? WHERE id=?',[b.title,b.sub,b.year,+b.duration_min||30,...liveOf(b),catStr(b),negOf(b),q.params.id]);
 const n=Array.isArray(b.question_ids)?await saveExamQs(+q.params.id,b.question_ids):undefined;return{ok:true,questions:n}}));
r.put('/notices/:id',h(async q=>{if(!String(q.body.text||'').trim())throw new Error('নোটিশ লেখো');await db.query('UPDATE notices SET text=?,category=? WHERE id=?',[q.body.text.trim(),catStr(q.body),q.params.id]);return{ok:true}}));
// ---- Book folders: create once, pick later ----
const nz=s=>String(s||'').split('/').map(x=>x.trim()).filter(Boolean).join(' / ');
r.get('/bfolders',h(async()=>[...(await rows('SELECT path FROM book_folders').catch(()=>[])).map(x=>x.path),...(await rows("SELECT DISTINCT folder path FROM books WHERE folder<>''").catch(()=>[])).map(x=>x.path)]));
r.post('/bfolders',h(async q=>{const name=String(q.body.name||'').replace(/\//g,' ').trim();if(!name)throw new Error('নাম দাও');const path=nz((q.body.parent?q.body.parent+' / ':'')+name);await db.query('INSERT IGNORE INTO book_folders(path) VALUES(?)',[path]);return{path}}));
r.delete('/bfolders',h(async q=>{const p=nz(q.body.path);if(!p)throw new Error('ফোল্ডার পাওয়া যায়নি');const used=(await rows('SELECT COUNT(*) c FROM books WHERE folder=? OR folder LIKE ?',[p,p+' / %']))[0].c;if(used)throw new Error('এই ফোল্ডারে '+used+'টি বই আছে — আগে বইগুলো মুছো');await db.query('DELETE FROM book_folders WHERE path=? OR path LIKE ?',[p,p+' / %']);return{ok:true}}));
r.put('/bfolders',h(async q=>{const p=nz(q.body.path),name=String(q.body.name||'').replace(/\//g,' ').trim();if(!p||!name)throw new Error('নতুন নাম দাও');const parts=p.split(' / ');parts[parts.length-1]=name;const np=parts.join(' / ');if(np===p)return{ok:true};
 const clash=(await rows('SELECT path FROM book_folders WHERE path=? OR path LIKE ?',[np,np+' / %']).catch(()=>[])).length+(await rows('SELECT id FROM books WHERE folder=? OR folder LIKE ?',[np,np+' / %']).catch(()=>[])).length;if(clash)throw new Error('এই নামে ফোল্ডার আগে থেকেই আছে');
 for(const x of await rows('SELECT path FROM book_folders WHERE path=? OR path LIKE ?',[p,p+' / %']).catch(()=>[]))await db.query('UPDATE book_folders SET path=? WHERE path=?',[np+x.path.slice(p.length),x.path]);
 for(const x of await rows('SELECT id,folder FROM books WHERE folder=? OR folder LIKE ?',[p,p+' / %']).catch(()=>[]))await db.query('UPDATE books SET folder=? WHERE id=?',[np+x.folder.slice(p.length),x.id]);
 return{ok:true}}));
// Drive: make (or find) the same nested folders in Google Drive, return the last folder id
r.post('/drive/ensure',h(async q=>{let parent='root';for(const seg of nz(q.body.path).split(' / ').filter(Boolean)){const nm=seg.replace(/\\/g,'\\\\').replace(/'/g,"\\'");const qq="mimeType='application/vnd.google-apps.folder' and trashed=false and name='"+nm+"' and '"+parent+"' in parents";const x=await fetch('https://www.googleapis.com/drive/v3/files?fields=files(id)&q='+encodeURIComponent(qq),{headers:await gH()}).then(r=>r.json());if(x.error)throw new Error(x.error.message);if(x.files&&x.files[0]){parent=x.files[0].id;continue}const c=await fetch('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:await gH({'Content-Type':'application/json'}),body:JSON.stringify({name:seg,mimeType:'application/vnd.google-apps.folder',parents:[parent]})}).then(r=>r.json());if(c.error)throw new Error(c.error.message);parent=c.id}return{id:parent==='root'?'':parent}}));

// ---- পাসওয়ার্ড রিসেট রিকোয়েস্ট: student ভুলে গেলে admin কোড তৈরি করে student কে জানায় ----
const rsT=()=>require('./auth').rsInit();
r.get('/resets',h(async()=>{await rsT();return rows("SELECT u.id,u.pf_no,u.name,u.phone,u.email,p.requested_at,(p.code_hash IS NOT NULL AND p.expires_at>NOW()) has_code FROM password_resets p JOIN users u ON u.id=p.user_id ORDER BY p.requested_at DESC LIMIT 100")}));
r.post('/users/:id/reset-code',h(async(q)=>{await rsT();const id=+q.params.id;const[[u]]=await db.query("SELECT id FROM users WHERE id=? AND role='student'",[id]);if(!u)return{error:'শিক্ষার্থী পাওয়া যায়নি'};
 const code=String(require('crypto').randomInt(0,1000000)).padStart(6,'0'),hash=await require('bcryptjs').hash(code,10);
 await db.query('INSERT INTO password_resets(user_id,requested_at,code_hash,expires_at,attempts) VALUES(?,NOW(),?,DATE_ADD(NOW(),INTERVAL 30 MINUTE),0) ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),expires_at=VALUES(expires_at),attempts=0',[id,hash]);
 return{ok:true,code,minutes:30}}));
r.delete('/resets/:id',h(async(q)=>{await rsT();await db.query('DELETE FROM password_resets WHERE user_id=?',[+q.params.id]);return{ok:true}}));
// ---- ইউজার অ্যাক্টিভিটি (কে কী দেখছে/করছে) ----
const dayN=q=>Math.max(1,Math.min(90,parseInt(q.query.days)||7));
r.get('/activity/summary',h(async q=>{const d=dayN(q);
 const one=async(sql,a)=>{try{return(await rows(sql,a))[0]||{}}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return{};throw e}},many=async(sql,a)=>{try{return await rows(sql,a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return[];throw e}};
 const[t,w,rg,scr,crs,daily,fun]=await Promise.all([
  one('SELECT COUNT(*) events,COUNT(DISTINCT user_id) users,COUNT(DISTINCT sid) visitors FROM user_activity WHERE created_at>=CURDATE()'),
  one('SELECT COUNT(DISTINCT user_id) users FROM user_activity WHERE created_at>=NOW()-INTERVAL 7 DAY'),
  one('SELECT COUNT(DISTINCT user_id) users,COUNT(DISTINCT sid) visitors,COUNT(*) events FROM user_activity WHERE created_at>=NOW()-INTERVAL ? DAY',[d]),
  many("SELECT screen,COUNT(*) c,COUNT(DISTINCT COALESCE(user_id,sid)) u FROM user_activity WHERE event='view' AND screen<>'' AND created_at>=NOW()-INTERVAL ? DAY GROUP BY screen ORDER BY c DESC LIMIT 12",[d]),
  many("SELECT a.ref_id id,COALESCE(c.title,MAX(a.label)) title,SUM(a.event='course_view') views,SUM(a.event='course_buy') buys,SUM(a.event='pay_submit') paid FROM user_activity a LEFT JOIN courses c ON c.id=a.ref_id WHERE a.event IN('course_view','course_buy','pay_submit') AND a.ref_id IS NOT NULL AND a.created_at>=NOW()-INTERVAL ? DAY GROUP BY a.ref_id,c.title ORDER BY views DESC LIMIT 10",[d]),
  many('SELECT DATE(created_at) d,COUNT(*) events,COUNT(DISTINCT user_id) users FROM user_activity WHERE created_at>=CURDATE()-INTERVAL 13 DAY GROUP BY DATE(created_at) ORDER BY d'),
  many("SELECT event,COUNT(*) c FROM user_activity WHERE created_at>=NOW()-INTERVAL ? DAY AND event IN('course_view','course_buy','pay_submit','exam_start','exam_submit','login','register') GROUP BY event",[d])]);
 return{days:d,today:t,week:w,range:rg,screens:scr,courses:crs,daily,funnel:fun}}));
// ফিড: ?uid=  ?event=  ?days=  ?before=<id>  (সর্বোচ্চ ১০০টি)
r.get('/activity',h(async q=>{const w=[],a=[],uid=parseInt(q.query.uid)||0,ev=String(q.query.event||'').replace(/[^a-z0-9_]/g,'').slice(0,30),bf=parseInt(q.query.before)||0,d=dayN({query:{days:q.query.days||30}});
 if(uid){w.push('a.user_id=?');a.push(uid)}if(ev){w.push('a.event=?');a.push(ev)}if(bf){w.push('a.id<?');a.push(bf)}w.push('a.created_at>=NOW()-INTERVAL ? DAY');a.push(d);
 try{return await rows('SELECT a.id,a.created_at,a.event,a.screen,a.ref_id,a.label,a.meta,a.sid,a.user_id uid,u.pf_no,u.name,u.phone FROM user_activity a LEFT JOIN users u ON u.id=a.user_id WHERE '+w.join(' AND ')+' ORDER BY a.id DESC LIMIT 100',a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return[];throw e}}));
// একজন শিক্ষার্থীর সারসংক্ষেপ
r.get('/activity/user/:id',h(async q=>{const id=+q.params.id;try{const[[u]]=await db.query('SELECT id,pf_no,name,phone,email,created_at,last_login_at,last_seen_at FROM users WHERE id=?',[id]);if(!u)return{error:'শিক্ষার্থী পাওয়া যায়নি'};
 const ev=await rows('SELECT event,COUNT(*) c FROM user_activity WHERE user_id=? GROUP BY event ORDER BY c DESC',[id]),sc=await rows("SELECT screen,COUNT(*) c FROM user_activity WHERE user_id=? AND event='view' AND screen<>'' GROUP BY screen ORDER BY c DESC LIMIT 8",[id]);
 return{user:u,events:ev,screens:sc}}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return{error:'এখনো কোনো অ্যাক্টিভিটি জমা হয়নি'};throw e}}));

// Vocab Baaz (বই / গ্রুপ / শব্দ) — routes/vocab.js এ; admin-only (উপরের r.use এ আটকানো)
r.use('/vocab',require('./vocab').admin);

module.exports=r;
