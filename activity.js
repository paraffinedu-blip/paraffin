// User activity log (কে কখন কী দেখল/করল) — FreeDB এর connection কম, তাই সব লেখা batch করে একটি INSERT এ যায়।
// Client: public/js/app.js এর track() → POST /api/activity (প্রতি ~8 সেকেন্ডে একবার, একসাথে ২৫টি পর্যন্ত)
// Server: login / register / payment / exam জমা দেওয়ার সময় সরাসরি log() — এগুলো ক্লায়েন্ট ফাঁকি দিতে পারে না।
const db=require('./db');
const EV=/^[a-z][a-z0-9_]{1,29}$/,SCR=/^[a-z0-9_]{1,30}$/;
const sidOf=s=>String(s||'').replace(/[^\w-]/g,'').slice(0,40);
const cut=(s,n)=>{s=String(s==null?'':s).replace(/[\u0000-\u001f]/g,' ').trim();return s?s.slice(0,n):null};
const row=(uid,sid,e)=>{
 const ev=String(e&&e.e||'');if(!EV.test(ev))return null;
 const sc=String(e.s||'').toLowerCase();
 let meta=null;if(e.m&&typeof e.m==='object'){try{const j=JSON.stringify(e.m);if(j.length<=500)meta=j}catch(_){}}else if(e.m!=null)meta=cut(e.m,500);
 const ref=Number.isInteger(+e.r)&&+e.r>0&&+e.r<2147483647?+e.r:null;
 return[uid||null,sid,ev,SCR.test(sc)?sc:'',ref,cut(e.l,160),meta]};
let healing=null;
async function insert(rows){
 if(!rows.length)return;
 const sql='INSERT INTO user_activity(user_id,sid,event,screen,ref_id,label,meta) VALUES ?';
 try{await db.query(sql,[rows])}
 catch(e){if(e.code==='ER_NO_SUCH_TABLE'){await(healing||(healing=db.query(db.ACTIVITY_T).finally(()=>{healing=null})));await db.query(sql,[rows])}else throw e}}
const seen=new Map(); // user_id -> শেষ কখন users.last_seen_at বদলেছি (৫ মিনিটে একবার)
async function touch(uid,col){
 const now=Date.now(),k=col+uid;if(col==='last_seen_at'&&(seen.get(k)||0)>now-3e5)return;seen.set(k,now);if(seen.size>3000)seen.clear();
 try{await db.query('UPDATE users SET '+col+'=NOW() WHERE id=?',[uid])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')console.error('activity touch',e.message)}}
// ব্রাউজার থেকে আসা batch
exports.ingest=async(user,body)=>{
 const b=body||{},sid=sidOf(b.sid),list=(Array.isArray(b.events)?b.events:[]).slice(0,25),uid=user&&user.id>0?user.id:null;
 if(sid.length<8)return 0;
 const rows=list.map(e=>row(uid,sid,e)).filter(Boolean);
 await insert(rows);
 if(uid)touch(uid,'last_seen_at');
 if(Math.random()<.01)db.query('DELETE FROM user_activity WHERE created_at<NOW()-INTERVAL 90 DAY LIMIT 2000').catch(()=>{}); // ৯০ দিনের পুরোনো মুছে ফেলি — FreeDB এর জায়গা বাঁচে
 return rows.length};
// server থেকে সরাসরি (await না করলেও চলে — error হলে শুধু log হয়, মূল কাজ আটকায় না)
exports.log=(uid,event,o={})=>{
 const r=row(uid,sidOf(o.sid)||'server',{e:event,s:o.screen,r:o.ref,l:o.label,m:o.meta});if(!r)return Promise.resolve();
 return insert([r]).catch(e=>console.error('activity log',e.message))};
exports.touch=touch;
