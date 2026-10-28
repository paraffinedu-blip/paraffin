const r=require('express').Router(),db=require('../db'),{auth,admin}=require('../middleware'),{fail}=require('../util'),{catStr,catWhere,withCats}=require('../catalog');
// ?category=hsc_science → সেই ক্যাটাগরির + "সবার জন্য" নোটিশ
r.get('/',async(q,s)=>{try{const w=catWhere(q);const[x]=await db.query('SELECT text,category FROM notices'+(w?' WHERE '+w.sql:'')+' ORDER BY id DESC LIMIT 5',w?w.args:[]);s.json(x.map(withCats))}catch(e){s.status(500).json({error:fail(e)})}});
r.post('/',auth,admin,async(q,s)=>{try{const text=String(q.body&&q.body.text||'').trim();
 if(!text)return s.status(400).json({error:'নোটিশ লিখো'});if(text.length>255)return s.status(400).json({error:'নোটিশ ২৫৫ অক্ষরের মধ্যে দাও'});
 await db.query('INSERT INTO notices(text,category) VALUES(?,?)',[text,catStr(q.body)]);s.json({ok:true})}catch(e){s.status(500).json({error:fail(e)})}});
module.exports=r;
