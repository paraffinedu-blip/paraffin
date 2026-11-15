const r=require('express').Router(),db=require('../db'),{auth}=require('../middleware'),{fail}=require('../util'),{limit}=require('../ratelimit');
// শিক্ষার্থী পরীক্ষা শেষ করলে ফল সেভ। উত্তর সার্ভারে আবার মিলিয়ে দেখা হয় (ক্লায়েন্টের পাঠানো নম্বর বিশ্বাস করা হয় না)
// ---- লাইভ পরীক্ষা: একজন শিক্ষার্থী একবারই দিতে পারবে; সময় সার্ভারের ঘড়িতে চলে (বের হয়ে গেলেও থামে না) ----
const liveState=(e,now)=>{if(!e.is_live)return '';const a=Number(e.live_start)||0,b=Number(e.live_end)||0;return a&&now<a?'upcoming':(b&&now>b?'ended':'live')};
const LIVE_GRACE=60000; // জমা দেওয়ার সময় নেট ধীর হলে ১ মিনিট ছাড়
const normAns=ans=>(Array.isArray(ans)?ans:[]).slice(0,300).map(a=>{const raw=a&&a[1],v=Array.isArray(raw)?raw.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=4):(raw==null?-1:+raw);return[+(a&&a[0])||0,Array.isArray(v)?v:(Number.isInteger(v)&&v>=0&&v<=4?v:-1)]}).filter(a=>a[0]>0);
const parseAns=x=>{try{const a=JSON.parse(x);return Array.isArray(a)?a:[]}catch(e){return[]}};
const liveQ=async(sql,a)=>{try{return await db.query(sql,a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE'){await db.query(db.LIVEAT_T);return db.query(sql,a)}throw e}};
const getAt=async(uid,eid)=>(await liveQ('SELECT * FROM live_attempts WHERE user_id=? AND exam_id=?',[uid,eid]))[0][0]||null;
// উত্তর সার্ভারে মিলিয়ে নম্বর হিসাব + results এ সেভ
async function record(u,ex,eid,ans,negIn,tIn){
 // exam এর নিজস্ব (admin বাছাই করা) প্রশ্নের তালিকা থাকলে শুধু সেগুলোই গোনা হয়; মোট = ওই প্রশ্নসংখ্যা
 let exIds=null;try{const[xr]=await db.query('SELECT question_id FROM exam_questions WHERE exam_id=?',[eid]);if(xr.length){exIds=new Set(xr.map(x=>+x.question_id));ans=ans.filter(a=>exIds.has(+(a&&a[0])))}}catch(e){}
 const ids=[...new Set(ans.map(a=>+(a&&a[0])).filter(x=>x>0))],key={};
 if(ids.length){const[rows]=await db.query('SELECT * FROM questions WHERE id IN (?)',[ids]);rows.forEach(x=>{const l=String(x.answers||'').split(',').filter(t=>t!=='').map(Number).filter(n=>n>=0&&n<=4);key[x.id]=l.length>1?[...new Set(l)].sort((a,b)=>a-b):[+x.answer]})}
 let c=0,w=0;for(const a of ans){const id=+(a&&a[0]),raw=a&&a[1],sel=[...new Set((Array.isArray(raw)?raw:[raw]).map(Number))].filter(n=>Number.isInteger(n)&&n>=0&&n<=4).sort((x,y)=>x-y);if(!sel.length||!(id in key))continue;(sel.length===key[id].length&&sel.every((x,i)=>x===key[id][i]))?c++:w++}
 const total=exIds?exIds.size:ans.length,sk=Math.max(0,total-c-w),neg=Math.min(1,Math.max(0,+(ex&&ex.is_live?ex.neg_mark:negIn)||0)),marks=Math.max(0,+(c-w*neg).toFixed(2));
 const t=tIn==null||!Number.isFinite(+tIn)?null:Math.max(0,Math.min(86400,Math.round(+tIn)));
 const[dup]=await db.query('SELECT id FROM results WHERE user_id=? AND exam_id=? AND created_at>NOW()-INTERVAL 10 SECOND LIMIT 1',[u.id,eid]);
 if(dup.length)return{dup:true};
 const store=JSON.stringify(normAns(ans)),row=[u.id,eid,ex.title,Math.round(marks),total,c,w,sk,marks,t];
 try{await db.query('INSERT INTO results(user_id,exam_id,exam_title,score,total,correct,wrong,skipped,marks,time_sec,answers) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[...row,store.length<200000?store:null])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;await db.query('INSERT INTO results(user_id,exam_id,exam_title,score,total,correct,wrong,skipped,marks,time_sec) VALUES(?,?,?,?,?,?,?,?,?,?)',row)}
 require('../activity').log(u.id,'exam_submit',{screen:'exam',ref:eid,label:ex.title,meta:{c,w,sk,marks,t}});
 return{correct:c,wrong:w,skipped:sk,marks}}
const getEx=async eid=>(await db.query('SELECT id,title,is_live,live_start,live_end,duration_min,neg_mark FROM exams WHERE id=?',[eid]))[0][0];

// ---- সময় শেষ হয়ে গেছে কিন্তু জমা হয়নি এমন লাইভ চেষ্টাগুলো নিজে থেকেই ফলাফলে তোলা ----
// আগে: শিক্ষার্থী সময় শেষের পর অ্যাপ বন্ধ করে দিলে / নেট চলে গেলে তার সেভ করা উত্তর live_attempts এ পড়ে থাকত, results এ যেত না
// (শুধু সে নিজে আবার ঢুকলে ফল হতো)। এখন admin ফলাফল পাতা / শিক্ষার্থীর পাতা খুললেই বাকি সবার ফল সার্ভার নিজে জমা করে নেয়।
let _finAt=0,_finP=null;
function finalizeExpired(force){
 if(_finP)return _finP;
 if(!force&&Date.now()-_finAt<8000)return Promise.resolve(0);
 _finAt=Date.now();
 _finP=(async()=>{let n=0;try{
  const now=Date.now();
  const[rows]=await liveQ("SELECT a.user_id,a.exam_id,a.started_ms,a.ends_ms,a.answers,a.submitted FROM live_attempts a JOIN users u ON u.id=a.user_id AND u.role='student' JOIN exams e ON e.id=a.exam_id AND e.is_live=1 WHERE (a.submitted=0 AND a.ends_ms+?<?) OR (a.submitted=1 AND a.ends_ms+?<? AND a.answers IS NOT NULL AND a.answers NOT IN('','[]') AND NOT EXISTS(SELECT 1 FROM results r WHERE r.user_id=a.user_id AND r.exam_id=a.exam_id)) LIMIT 300",[LIVE_GRACE,now,LIVE_GRACE,now]);
  for(const a of rows){let claimed=false;
   try{
    const saved=parseAns(a.answers);
    if(!a.submitted){const[x]=await liveQ('UPDATE live_attempts SET submitted=1 WHERE user_id=? AND exam_id=? AND submitted=0',[a.user_id,a.exam_id]);if(!x.affectedRows)continue;claimed=true}
    if(!saved.length)continue;
    const[have]=await db.query('SELECT id FROM results WHERE user_id=? AND exam_id=? AND created_at>=FROM_UNIXTIME(?) LIMIT 1',[a.user_id,a.exam_id,Math.floor((+a.started_ms-5000)/1000)]);
    if(have.length)continue;
    const ex=await getEx(a.exam_id);if(!ex)continue;
    const secs=Math.max(0,Math.round((+a.ends_ms-+a.started_ms)/1000));
    const o=await record({id:a.user_id},ex,a.exam_id,saved,0,secs);if(o&&!o.dup)n++;
   }catch(e){console.error('finalizeExpired',a.user_id,a.exam_id,e.message);if(claimed)try{await liveQ('UPDATE live_attempts SET submitted=0 WHERE user_id=? AND exam_id=?',[a.user_id,a.exam_id])}catch(_){}}}
 }catch(e){console.error('finalizeExpired',e.message)}
 return n})().finally(()=>{_finP=null});
 return _finP}
r.finalizeExpired=finalizeExpired;
const DONE_MSG='তুমি এই লাইভ পরীক্ষা ইতোমধ্যে দিয়েছ — লাইভ পরীক্ষা একবারই দেওয়া যায়। পরীক্ষা শেষ হলে Previous Exam থেকে উত্তর দেখতে পারবে।';
// লাইভ পরীক্ষা শুরু / আবার ঢোকা: প্রথমবার হলে সময় শুরু হয়; আগে শুরু করে থাকলে বাকি সময় থেকেই চলে
r.post('/live/start',auth,limit('livestart',40,60000),async(q,s)=>{try{
 const u=q.user;if(!u)return s.status(401).json({error:'লাইভ পরীক্ষা দিতে লগইন করো'});const uid=u.id||0,stud=uid>0&&u.role==='student';
 const eid=+(q.body&&q.body.exam_id);const ex=eid&&await getEx(eid);if(!ex)return s.status(404).json({error:'পরীক্ষা পাওয়া যায়নি'});
 const now=Date.now(),st=liveState(ex,now);if(!ex.is_live)return s.json({ok:true,practice:true});
 let at=await getAt(uid,eid);
 if(at){
  if(at.submitted)return s.status(409).json({done:true,error:DONE_MSG});
  if(now>=at.ends_ms){ // সময় শেষ, জমা দেওয়া হয়নি → সেভ করা উত্তর দিয়েই ফল হয়ে যায়
   const saved=parseAns(at.answers);if(saved.length&&stud)await record({id:uid},ex,eid,saved,0,Math.round((at.ends_ms-at.started_ms)/1000));
   await liveQ('UPDATE live_attempts SET submitted=1 WHERE user_id=? AND exam_id=?',[uid,eid]);
   return s.status(409).json({done:true,error:'তোমার পরীক্ষার সময় শেষ হয়ে গেছে। '+(saved.length&&stud?'যে উত্তরগুলো দিয়েছিলে সেগুলো দিয়ে ফল জমা হয়েছে। ':'')+'পরীক্ষা শেষ হলে Previous Exam থেকে উত্তর দেখতে পারবে।'})}
  return s.json({ok:true,started_ms:+at.started_ms,ends_ms:+at.ends_ms,now,answers:parseAns(at.answers)})}
 if(st!=='live')return s.status(400).json({error:st==='upcoming'?'এই লাইভ পরীক্ষা এখনো শুরু হয়নি':'এই লাইভ পরীক্ষার সময় শেষ হয়ে গেছে'});
 if(stud){const[[d]]=await db.query('SELECT id FROM results WHERE user_id=? AND exam_id=? AND created_at>=FROM_UNIXTIME(?) LIMIT 1',[uid,eid,Math.floor((+ex.live_start||0)/1000)]);
  if(d)return s.status(409).json({done:true,error:DONE_MSG})}
 const ends=now+Math.max(1,+ex.duration_min||30)*60000;
 await liveQ('INSERT IGNORE INTO live_attempts(user_id,exam_id,started_ms,ends_ms) VALUES(?,?,?,?)',[uid,eid,now,ends]);
 at=await getAt(uid,eid);if(uid)require('../activity').log(uid,'live_start',{screen:'exam',ref:eid,label:ex.title});
 s.json({ok:true,started_ms:+at.started_ms,ends_ms:+at.ends_ms,now:Date.now(),answers:parseAns(at.answers)})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// চলার মাঝে উত্তর সার্ভারে জমা (অন্য ডিভাইস/ব্রাউজারে ঢুকলেও উত্তর থাকে)
r.post('/live/progress',auth,limit('liveprog',180,60000),async(q,s)=>{try{
 const u=q.user;if(!u)return s.json({ok:true});const eid=+(q.body&&q.body.exam_id);if(!eid)return s.json({ok:false});
 const a=normAns(q.body.answers);if(!a.length)return s.json({ok:true});
 await liveQ('UPDATE live_attempts SET answers=? WHERE user_id=? AND exam_id=? AND submitted=0 AND ends_ms+?>?',[JSON.stringify(a),u.id||0,eid,LIVE_GRACE,Date.now()]);s.json({ok:true})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// এই ব্যবহারকারীর লাইভ পরীক্ষার অবস্থা: {examId:{s:জমা দিয়েছে(1/0), e:শেষ হওয়ার সময়}} — Exam পেজে Join Now এর বদলে "দেওয়া হয়ে গেছে" দেখাতে
r.get('/live/mine',auth,async(q,s)=>{try{const u=q.user;if(!u)return s.json({});await finalizeExpired();const uid=u.id||0,out={};
 (await liveQ('SELECT exam_id,submitted,ends_ms FROM live_attempts WHERE user_id=?',[uid]))[0].forEach(x=>{out[x.exam_id]={s:x.submitted?1:0,e:+x.ends_ms}});
 if(uid>0&&u.role==='student'){const[ex]=await db.query('SELECT id,live_start,live_end,is_live FROM exams WHERE is_live=1'),now=Date.now();
  for(const e of ex){if(out[e.id]||liveState(e,now)!=='live')continue;const[[d]]=await db.query('SELECT id FROM results WHERE user_id=? AND exam_id=? AND created_at>=FROM_UNIXTIME(?) LIMIT 1',[uid,e.id,Math.floor((+e.live_start||0)/1000)]);if(d)out[e.id]={s:1,e:0}}}
 s.json(out)}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// শিক্ষার্থী পরীক্ষা শেষ করলে ফল সেভ। উত্তর সার্ভারে আবার মিলিয়ে দেখা হয় (ক্লায়েন্টের পাঠানো নম্বর বিশ্বাস করা হয় না)
r.post('/',auth,async(q,s)=>{try{
 const u=q.user;if(!u)return s.json({ok:false,skipped:true});const uid=u.id||0,stud=uid>0&&u.role==='student';
 const b=q.body||{},eid=+b.exam_id;let ans=Array.isArray(b.answers)?b.answers.slice(0,600):[],tIn=b.time_sec;
 if(!eid||!ans.length)return s.status(400).json({error:'bad request'});
 const ex=await getEx(eid);if(!ex)return s.status(404).json({error:'পরীক্ষা পাওয়া যায়নি'});
 const now=Date.now(),st=liveState(ex,now);let at=null,isLive=false;
 if(ex.is_live){at=await getAt(uid,eid);
  if(at){if(at.submitted)return s.json({ok:true,dup:true,already:true});isLive=true;
   if(now>at.ends_ms+LIVE_GRACE)ans=parseAns(at.answers); // সময় পেরিয়ে পাঠালে শুধু সময়ের মধ্যে সেভ হওয়া উত্তর ধরা হয়
   tIn=Math.round((Math.min(now,at.ends_ms)-at.started_ms)/1000)}
  else if(st==='live'){if(stud){const[[d]]=await db.query('SELECT id FROM results WHERE user_id=? AND exam_id=? AND created_at>=FROM_UNIXTIME(?) LIMIT 1',[uid,eid,Math.floor((+ex.live_start||0)/1000)]);if(d)return s.json({ok:true,dup:true,already:true})}isLive=true}}
 let out={};if(ans.length&&stud)out=await record({id:uid},ex,eid,ans,b.neg,tIn);
 if(isLive)await liveQ('INSERT INTO live_attempts(user_id,exam_id,started_ms,ends_ms,answers,submitted) VALUES(?,?,?,?,?,1) ON DUPLICATE KEY UPDATE submitted=1,answers=VALUES(answers)',[uid,eid,now,now,JSON.stringify(normAns(ans))]);
 if(!stud)return s.json({ok:false,skipped:true,live:isLive});
 s.json({ok:true,...out})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// ---- প্রোফাইলের পরিসংখ্যান (পরীক্ষা / মোট প্রশ্ন / সঠিক / ভুল → পয়েন্ট ও লেভেল) সার্ভারে জমা থাকে ----
// আগে এগুলো শুধু ব্রাউজারে (localStorage) থাকত, তাই লগআউট / ডিভাইস বদল / ক্যাশ মোছায় শূন্য হয়ে যেত
const STAT_T="CREATE TABLE IF NOT EXISTS user_stats(user_id INT NOT NULL PRIMARY KEY, q INT NOT NULL DEFAULT 0, r INT NOT NULL DEFAULT 0, w INT NOT NULL DEFAULT 0, e INT NOT NULL DEFAULT 0, last_k VARCHAR(24) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4";
const stat=async(sql,a)=>{try{return await db.query(sql,a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE'){await db.query(STAT_T);return db.query(sql,a)}throw e}};
const nn=(v,m)=>Math.max(0,Math.min(m,parseInt(v)||0));
r.get('/stats',auth,async(q,s)=>{try{const u=q.user;if(!u||(u.role!=='student'&&u.role!=='admin'))return s.json({q:0,r:0,w:0,e:0,has:true});const uid=u.id||0; // env-অ্যাডমিনের id=0 — অ্যাডমিনও শিক্ষার্থীর মতো অ্যাপ দেখে টেস্ট করে, তাই তারও হিসাব জমা থাকে
 const[[x]]=await stat('SELECT q,r,w,e FROM user_stats WHERE user_id=?',[uid]);
 if(x)return s.json({q:x.q,r:x.r,w:x.w,e:x.e,has:true});
 // এখনো সিঙ্ক হয়নি → আগের জমা পরীক্ষার ফল থেকে একটা শুরুর হিসাব
 const[[y]]=await db.query('SELECT COUNT(*) e,COALESCE(SUM(correct),0) r,COALESCE(SUM(wrong),0) w FROM results WHERE user_id=?',[uid]);
 s.json({q:+y.r+ +y.w,r:+y.r,w:+y.w,e:+y.e,has:false})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.post('/stats',auth,limit('stats',120,60000),async(q,s)=>{try{const u0=q.user;if(!u0||(u0.role!=='student'&&u0.role!=='admin'))return s.json({ok:false,skipped:true});const u={id:u0.id||0};
 const b=q.body||{};
 if(b.base){const R=nn(b.r,1e6),W=nn(b.w,1e6),E=nn(b.e,1e5),Q=Math.max(nn(b.q,2e6),R+W);
  await stat('INSERT INTO user_stats(user_id,q,r,w,e) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE q=GREATEST(q,VALUES(q)),r=GREATEST(r,VALUES(r)),w=GREATEST(w,VALUES(w)),e=GREATEST(e,VALUES(e))',[u.id,Q,R,W,E])}
 else{const R=nn(b.r,3000),W=nn(b.w,3000),E=nn(b.e,100),k=String(b.k||'').slice(0,24)||null;
  if(R||W||E)await stat('INSERT INTO user_stats(user_id,q,r,w,e,last_k) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE q=IF(last_k<=>VALUES(last_k) AND VALUES(last_k) IS NOT NULL,q,q+VALUES(q)),r=IF(last_k<=>VALUES(last_k) AND VALUES(last_k) IS NOT NULL,r,r+VALUES(r)),w=IF(last_k<=>VALUES(last_k) AND VALUES(last_k) IS NOT NULL,w,w+VALUES(w)),e=IF(last_k<=>VALUES(last_k) AND VALUES(last_k) IS NOT NULL,e,e+VALUES(e)),last_k=VALUES(last_k)',[u.id,R+W,R,W,E,k])}
 const[[x]]=await stat('SELECT q,r,w,e FROM user_stats WHERE user_id=?',[u.id]);s.json({ok:true,...(x||{q:0,r:0,w:0,e:0})})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// ---- আমার অ্যাক্টিভিটি: প্রোফাইলের পরীক্ষা / মোট প্রশ্ন / সঠিক / ভুল — ক্লিক করলে তালিকা ----
const uaQ=async(sql,a)=>{try{return await db.query(sql,a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE'){await db.query(db.UANS_T);return db.query(sql,a)}throw e}};
async function keyMap(ids){const key={};if(ids.length){const[rows]=await db.query('SELECT id,answer,answers FROM questions WHERE id IN (?)',[ids]);rows.forEach(x=>{const l=String(x.answers||'').split(',').filter(t=>t!=='').map(Number).filter(n=>n>=0&&n<=4);key[x.id]=l.length>1?[...new Set(l)].sort((a,b)=>a-b):[+x.answer]})}return key}
// পরীক্ষা/প্র্যাকটিস শেষে কোন প্রশ্নে কী উত্তর দিল (সঠিক/ভুল সার্ভারে মিলিয়ে নেওয়া হয়); প্রতিটি প্রশ্নের সর্বশেষ ফলই থাকে
r.post('/answers',auth,limit('uans',60,60000),async(q,s)=>{try{const u=q.user;if(!u)return s.json({ok:true});const uid=u.id||0;
 const items=normAns(q.body&&q.body.items).filter(a=>Array.isArray(a[1])?a[1].length:a[1]>=0);if(!items.length)return s.json({ok:true,n:0});
 const key=await keyMap([...new Set(items.map(a=>a[0]))]),rows=[];
 for(const[id,raw]of items){if(!(id in key))continue;const sel=[...new Set(Array.isArray(raw)?raw:[raw])].sort((a,b)=>a-b);rows.push([uid,id,(sel.length===key[id].length&&sel.every((x,i)=>x===key[id][i]))?1:0,sel.join(',')])}
 if(rows.length)await uaQ('INSERT INTO user_answers(user_id,question_id,correct,sel) VALUES ? ON DUPLICATE KEY UPDATE correct=VALUES(correct),sel=VALUES(sel),t=NOW()',[rows]);
 if(Math.random()<.01&&uid)db.query('DELETE FROM user_answers WHERE user_id=? AND t<NOW()-INTERVAL 180 DAY',[uid]).catch(()=>{});
 s.json({ok:true,n:rows.length})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.get('/my-questions',auth,async(q,s)=>{try{const u=q.user;if(!u)return s.json([]);
 const[rows]=await uaQ('SELECT question_id id,correct ok,sel,UNIX_TIMESTAMP(t)*1000 t FROM user_answers WHERE user_id=? ORDER BY t DESC,question_id DESC LIMIT 600',[u.id||0]);
 s.json(rows.map(x=>({id:x.id,ok:x.ok?1:0,sel:x.sel,t:+x.t})))}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.get('/history',auth,async(q,s)=>{try{const u=q.user;if(!u||!u.id)return s.json([]);await finalizeExpired();let rows;
 try{[rows]=await db.query('SELECT id,exam_id,exam_title,correct,wrong,skipped,marks,total,time_sec,created_at,(answers IS NOT NULL) has FROM results WHERE user_id=? ORDER BY id DESC LIMIT 100',[u.id])}
 catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;[rows]=await db.query('SELECT id,exam_id,exam_title,correct,wrong,skipped,marks,total,time_sec,created_at,0 has FROM results WHERE user_id=? ORDER BY id DESC LIMIT 100',[u.id])}
 s.json(rows)}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
r.get('/result/:rid',auth,async(q,s)=>{try{const u=q.user;if(!u||!u.id)return s.json({});
 const[[x]]=await db.query('SELECT exam_id,exam_title,answers,created_at FROM results WHERE id=? AND user_id=?',[+q.params.rid||0,u.id]);if(!x)return s.status(404).json({error:'পাওয়া যায়নি'});
 s.json({exam_id:x.exam_id,title:x.exam_title,created_at:x.created_at,answers:parseAns(x.answers)})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
// শেষ চেষ্টার উত্তরগুলো (Read Mode এ ভুল / বাদ দেওয়া প্রশ্ন ফিল্টারের জন্য)
r.get('/attempt/:id',auth,async(q,s)=>{try{const u=q.user;if(!u||!u.id)return s.json({});let x;try{[[x]]=await db.query('SELECT answers,created_at,correct,wrong,skipped,marks FROM results WHERE user_id=? AND exam_id=? AND answers IS NOT NULL ORDER BY id DESC LIMIT 1',[u.id,+q.params.id||0])}catch(e){if(e.code==='ER_BAD_FIELD_ERROR')return s.json({});throw e}
 if(!x)return s.json({});let a=[];try{a=JSON.parse(x.answers)}catch(e){}s.json({answers:Array.isArray(a)?a:[],created_at:x.created_at,correct:x.correct,wrong:x.wrong,skipped:x.skipped,marks:x.marks})}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});
module.exports=r;
