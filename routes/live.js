// Live presence: কতজন এখন Study House-এ পড়ছে / কতজন লাইভ পরীক্ষা দিচ্ছে
// Browser প্রতি ~20 সেকেন্ডে /ping পাঠায়; শেষ ৪৫ সেকেন্ডে ping দেওয়া মানুষই "লাইভ" ধরা হয়।
const r=require('express').Router(),db=require('../db'),{fail}=require('../util'),{limit}=require('../ratelimit');
const WIN=45000;let cache=null;
const E=(s,e)=>s.status(500).json({error:fail(e)});
async function counts(){
 if(cache&&Date.now()-cache.t<4000)return cache.d; // freedb এর connection কম, তাই ৪ সেকেন্ড cache
 const[rows]=await db.query('SELECT kind,exam_id,COUNT(*) c FROM live_presence WHERE last_seen>? GROUP BY kind,exam_id',[Date.now()-WIN]);
 const d={study:0,exam:0,exams:{}};
 rows.forEach(x=>{const c=Number(x.c);if(x.kind==='study')d.study+=c;else{d.exam+=c;if(x.exam_id)d.exams[x.exam_id]=(d.exams[x.exam_id]||0)+c}});
 cache={t:Date.now(),d};return d}
const sidOf=b=>String((b&&b.sid)||'').replace(/[^\w-]/g,'').slice(0,40);
r.get('/count',async(q,s)=>{try{s.json(await counts())}catch(e){E(s,e)}});
r.post('/ping',limit('ping',90,60000),async(q,s)=>{try{const b=q.body||{},sid=sidOf(b),kind=b.kind==='exam'?'exam':b.kind==='study'?'study':'';
 if(sid.length<8||!kind)return s.status(400).json({error:'bad ping'});
 const now=Date.now();
 await db.query('INSERT INTO live_presence(sid,kind,exam_id,last_seen) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE exam_id=VALUES(exam_id),last_seen=VALUES(last_seen)',[sid,kind,kind==='exam'?(+b.exam_id||0):0,now]);
 if(Math.random()<.05)await db.query('DELETE FROM live_presence WHERE last_seen<?',[now-600000]);
 cache=null;s.json(await counts())}catch(e){E(s,e)}});
r.post('/leave',limit('leave',90,60000),async(q,s)=>{try{const b=q.body||{},sid=sidOf(b);if(sid.length<8)return s.json({ok:true});
 await db.query('DELETE FROM live_presence WHERE sid=?'+(b.kind?' AND kind=?':''),b.kind?[sid,b.kind==='exam'?'exam':'study']:[sid]);cache=null;s.json({ok:true})}catch(e){E(s,e)}});
module.exports=r;
