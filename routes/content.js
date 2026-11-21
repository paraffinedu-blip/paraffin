const r=require('express').Router(),db=require('../db'),{auth,admin,optional}=require('../middleware'),{fail}=require('../util'),cache=require('../cache'),{limit}=require('../ratelimit'),{catStr,catWhere,visible,withCats,csv}=require('../catalog');
const okUrl=u=>/^(https?:\/\/|\/)/i.test(String(u||'').trim()); // javascript: ইত্যাদি লিংক আটকাতে
const E=(s,e)=>s.status(500).json({error:fail(e)});
const g=(p,sql)=>r.get(p,async(q,s)=>{try{s.json(await cache.get('g|'+p,30,async()=>(await db.query(sql))[0]))}catch(e){E(s,e)}});
// কোর্স/বই: ?category=hsc_science দিলে শুধু সেই ক্যাটাগরির + "সবার জন্য" (category ফাঁকা) গুলো
const gc=(p,table,order)=>r.get(p,async(q,s)=>{try{const w=catWhere(q),key='g|'+p+'|'+(w?w.args[0]:'');s.json(await cache.get(key,30,async()=>(await db.query('SELECT * FROM '+table+(w?' WHERE '+w.sql:'')+' '+order,w?w.args:[]))[0].map(withCats)))}catch(e){E(s,e)}});
gc('/courses','courses','ORDER BY sort_order,id');gc('/books','books','ORDER BY id DESC');
r.post('/books',auth,admin,async(q,s)=>{try{if(!String(q.body.title||'').trim()||!okUrl(q.body.file_url))return s.status(400).json({error:'শিরোনাম ও সঠিক লিংক (https://...) দাও'});try{await db.query('INSERT INTO books(title,file_url,folder,category) VALUES(?,?,?,?)',[q.body.title,q.body.file_url,(q.body.folder||'').trim(),catStr(q.body)])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;await db.query('INSERT INTO books(title,file_url) VALUES(?,?)',[q.body.title,q.body.file_url])}s.json({ok:true})}catch(e){E(s,e)}});
r.delete('/books/:id',auth,admin,async(q,s)=>{try{await db.query('DELETE FROM books WHERE id=?',[q.params.id]);s.json({ok:true})}catch(e){E(s,e)}});
g('/mentors',"SELECT id,name,kind,role,email,photo_url,whatsapp,website FROM mentors ORDER BY FIELD(kind,'founder','cto','teacher'),id");
// course lessons: title sobai dekhe, link (url) shudhu jara kinechhe (approved payment) / free course / admin
r.get('/courses/:id/lessons',optional,async(q,s)=>{try{const u=q.user||null;
 const[[c]]=await db.query('SELECT id,is_free FROM courses WHERE id=?',[q.params.id]);if(!c)return s.status(404).json({error:'কোর্স পাওয়া যায়নি'});
 let access=false;if(u){if(u.role==='admin')access=true;else if(c.is_free)access=true;else access=(await db.query("SELECT id FROM payments WHERE user_id=? AND course_id=? AND status='approved' LIMIT 1",[u.id,c.id]))[0].length>0}
 const[l]=await db.query('SELECT id,title,url FROM course_lessons WHERE course_id=? ORDER BY sort_order,id',[c.id]);
 s.json({access,loggedIn:!!u,lessons:l.map(x=>({id:x.id,title:x.title,url:access?x.url:null}))})}catch(e){E(s,e)}});
// ---- exams (live_state server er ghori diye hisab hoy: live / upcoming / ended / '') ----
const liveState=(e,now)=>{if(!e.is_live)return '';const a=Number(e.live_start)||0,b=Number(e.live_end)||0;return a&&now<a?'upcoming':(b&&now>b?'ended':'live')};
r.get('/exams',async(q,s)=>{try{const l=await cache.get('exams',15,async()=>(await db.query('SELECT e.*,(SELECT COUNT(*) FROM exam_questions x WHERE x.exam_id=e.id) AS q_count FROM exams e ORDER BY e.id'))[0]),now=Date.now();
 const fid=+q.query.id||0; // শেয়ার করা লাইভ লিংক (?live=ID): ক্যাটাগরি যা-ই হোক, ওই পরীক্ষাটা সবাই দেখতে পারবে
 s.json(l.filter(e=>visible(e,q.query.category)||(fid&&e.id===fid&&e.is_live)).map(e=>({...e,categories:csv(e.category),live_start:Number(e.live_start)||null,live_end:Number(e.live_end)||null,live_state:liveState(e,now)})))}catch(e){E(s,e)}});
// ---- ekta exam er question (admin je gulo bachhe diyechhe), serial onujayi ----
r.get('/exams/:id/questions',optional,async(q,s)=>{try{if(!q.user)return s.status(401).json({error:'পরীক্ষা দিতে সাইন ইন / সাইন আপ করুন'});const[[ex]]=await db.query('SELECT is_live,live_start,live_end FROM exams WHERE id=?',[q.params.id]);if(!ex)return s.status(404).json({error:'পরীক্ষা পাওয়া যায়নি'});
 if(liveState(ex,Date.now())==='upcoming')return s.status(403).json({error:'এই লাইভ পরীক্ষা এখনো শুরু হয়নি'});
 const[l]=await db.query('SELECT qs.* FROM exam_questions x JOIN questions qs ON qs.id=x.question_id WHERE x.exam_id=? ORDER BY x.sort_order,qs.id',[q.params.id]);
 // লাইভ পরীক্ষা চলা পর্যন্ত (live_end এর আগে) সঠিক উত্তর ও ব্যাখ্যা ক্লায়েন্টে পাঠানোই হয় না — নেটওয়ার্ক ঘেঁটেও দেখা যাবে না। শুধু অ্যাডমিন/টিচার দেখতে পায়।
 // (একাধিক-উত্তরের প্রশ্ন চেনার জন্য শুধু উত্তরের সংখ্যা যায়, কোনগুলো তা না)
 const hide=!!ex.is_live&&liveState(ex,Date.now())==='live'&&!['admin','teacher'].includes(q.user.role);
 if(hide)return s.json(l.map(x=>{const k=Math.max(1,String(x.answers||'').split(',').filter(t=>t!=='').map(Number).filter(n=>n>=0&&n<=4).length);return{id:x.id,subject:x.subject,chapter:x.chapter,tag:x.tag,institution:x.institution||'',year:x.year||'',category:x.category||'',q:x.question,options:[x.option_a,x.option_b,x.option_c,x.option_d].concat(x.option_e?[x.option_e]:[]),answer:-1,answers:Array(k).fill(-1),exp:'',image:x.image_url,hid:1}}));
 s.json(l.map(x=>({id:x.id,subject:x.subject,chapter:x.chapter,tag:x.tag,institution:x.institution||'',year:x.year||'',category:x.category||'',q:x.question,options:[x.option_a,x.option_b,x.option_c,x.option_d].concat(x.option_e?[x.option_e]:[]),answer:x.answer,answers:(()=>{const l=String(x.answers||'').split(',').filter(s=>s!=='').map(Number).filter(n=>n>=0&&n<=4);return l.length>1?l:[x.answer]})(),exp:x.explanation,image:x.image_url})))}catch(e){E(s,e)}});
r.get('/support',async(q,s)=>{try{const[x]=await db.query("SELECT k,v FROM settings WHERE k IN('support_phone','support_fb','support_links')"),o={};x.forEach(i=>o[i.k]=i.v);s.json({phone:o.support_phone||'',fb:o.support_fb||'',links:require('../supportlinks').parse(o.support_links)})}catch(e){E(s,e)}});
// ---- Payment: method (bKash/Nagad/Rocket) + course price theke amount, server-ei hisab hoy ----
const bd=x=>String(x||'').replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)),METHODS={bkash:'bKash',nagad:'Nagad',rocket:'Rocket'},DEF_NUM='01623-961877';
const payNums=async()=>{const o={};(await db.query("SELECT k,v FROM settings WHERE k IN('pay_bkash','pay_nagad','pay_rocket')"))[0].forEach(i=>o[i.k.slice(4)]=i.v);return Object.keys(METHODS).map(k=>({key:k,name:METHODS[k],number:o[k]||DEF_NUM}))};
r.get('/payment-info',async(q,s)=>{try{s.json({methods:await payNums()})}catch(e){E(s,e)}});
r.get('/payments/mine',auth,async(q,s)=>{try{s.json(q.user.id?(await db.query('SELECT course_id,status,method,trx_id FROM payments WHERE user_id=? ORDER BY id DESC',[q.user.id]))[0]:[])}catch(e){E(s,e)}});
r.post('/payments',limit('pay',15,3600000),auth,async(q,s)=>{try{
 const uid=q.user.id;if(!uid)return s.status(400).json({error:'শিক্ষার্থী একাউন্ট দিয়ে লগইন করো'});
 const b=q.body,method=String(b.method||'').toLowerCase(),trx=String(b.trx_id||'').trim().toUpperCase().replace(/\s+/g,'');
 if(!METHODS[method])return s.status(400).json({error:'পেমেন্ট মাধ্যম (বিকাশ / নগদ / রকেট) বাছো'});
 if(!/^[A-Z0-9]{6,20}$/.test(trx))return s.status(400).json({error:'Transaction ID ঠিক নয় (৬–২০ অক্ষর, শুধু ইংরেজি অক্ষর/সংখ্যা)'});
 const[[c]]=await db.query('SELECT id,price,is_free FROM courses WHERE id=?',[b.course_id]);
 if(!c)return s.status(404).json({error:'কোর্স পাওয়া যায়নি'});if(c.is_free)return s.status(400).json({error:'এই কোর্স ফ্রি — পেমেন্ট লাগবে না'});
 const amount=String(parseInt(bd(c.price).replace(/[^\d]/g,''),10)||'');
 const[open]=await db.query("SELECT status FROM payments WHERE user_id=? AND course_id=? AND status IN('pending','approved') LIMIT 1",[uid,c.id]);
 if(open.length)return s.status(400).json({error:open[0].status==='approved'?'তুমি আগেই এই কোর্সে যুক্ত আছো':'তোমার পেমেন্ট যাচাই চলছে — একটু অপেক্ষা করো'});
 const[dup]=await db.query('SELECT id FROM payments WHERE trx_id=? LIMIT 1',[trx]);if(dup.length)return s.status(400).json({error:'এই Transaction ID আগেই জমা দেওয়া হয়েছে'});
 await db.query('INSERT INTO payments(user_id,course_id,method,trx_id,amount) VALUES(?,?,?,?,?)',[uid,c.id,method,trx,amount||null]);require('../activity').log(uid,'pay_submit',{screen:'coursedetail',ref:c.id,label:method,meta:{amount}});s.json({ok:true})}catch(e){E(s,e)}});
// ---- Bookmarks (প্রশ্ন + বই) — account-এ সেভ থাকে, নতুন ফোনে লগইন করলেও ফিরে আসে ----
r.get('/bookmarks',auth,async(q,s)=>{try{if(!q.user.id)return s.json({q:[],b:[]});const u=q.user.id,[a]=await db.query('SELECT question_id id FROM bookmarks WHERE user_id=?',[u]),[b]=await db.query('SELECT book_id id FROM book_bookmarks WHERE user_id=?',[u]);s.json({q:a.map(x=>x.id),b:b.map(x=>x.id)})}catch(e){E(s,e)}});
r.post('/bookmarks',auth,async(q,s)=>{try{if(!q.user.id)return s.json({ok:true});const t=q.body.type==='b'?'b':'q',id=+q.body.id,tb=t==='b'?['book_bookmarks','book_id']:['bookmarks','question_id'];if(!id)return s.status(400).json({error:'id দরকার'});
 if(q.body.on)await db.query('INSERT IGNORE INTO '+tb[0]+'(user_id,'+tb[1]+') VALUES(?,?)',[q.user.id,id]);else await db.query('DELETE FROM '+tb[0]+' WHERE user_id=? AND '+tb[1]+'=?',[q.user.id,id]);s.json({ok:true})}catch(e){if(e.code==='ER_NO_REFERENCED_ROW_2')return s.json({ok:true});E(s,e)}});
// ---- পড়া প্রশ্ন (Question Bank এ "পড়েছি" গোনা) — account-এ সেভ, তাই অন্য ব্রাউজার/ফোনেও একই থাকে ----
const rdIds=a=>[...new Set((Array.isArray(a)?a:[]).map(Number).filter(n=>Number.isInteger(n)&&n>0&&n<2147483647))].slice(0,500);
const rdRun=async(sql,a)=>{try{return await db.query(sql,a)}catch(e){if(e.code==='ER_NO_SUCH_TABLE'){await db.query(db.READS_T);return db.query(sql,a)}throw e}};
r.get('/reads',auth,async(q,s)=>{try{if(!q.user.id)return s.json({ids:[]});s.json({ids:(await rdRun('SELECT question_id id FROM question_reads WHERE user_id=?',[q.user.id]))[0].map(x=>x.id)})}catch(e){E(s,e)}});
r.post('/reads',limit('reads',120,60000),auth,async(q,s)=>{try{if(!q.user.id)return s.json({ok:true});const add=rdIds(q.body&&q.body.add),del=rdIds(q.body&&q.body.del);
 if(add.length)await rdRun('INSERT IGNORE INTO question_reads(user_id,question_id) VALUES ?',[add.map(id=>[q.user.id,id])]);
 if(del.length)await rdRun('DELETE FROM question_reads WHERE user_id=? AND question_id IN (?)',[q.user.id,del]);
 s.json({ok:true})}catch(e){E(s,e)}});
r.post('/reports',limit('report',10,600000),optional,async(q,s)=>{try{const uid=q.user&&q.user.id||null,b=q.body||{},text=String(b.text||'').trim();
 if(!text||text.length>2000)return s.status(400).json({error:'মন্তব্য লিখো (সর্বোচ্চ ২০০০ অক্ষর)'});
 // ছবি থাকলে অবশ্যই data:image/... হতে হবে (অন্য কিছু ঢোকানো যাবে না)
 let img=null;if(b.image){img=String(b.image);if(!/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(img))return s.status(400).json({error:'শুধু ছবি (png/jpg/webp/gif) দেওয়া যাবে'});if(img.length>2e6)return s.status(400).json({error:'ছবি অনেক বড়'})}
 const qid=Number.isInteger(+b.question_id)&&+b.question_id>0?+b.question_id:null;
 await db.query('INSERT INTO reports(question_id,user_id,text,image) VALUES(?,?,?,?)',[qid,uid,text,img]);s.json({ok:true})}catch(e){E(s,e)}});
r.put('/books/:id',auth,admin,async(q,s)=>{try{if(!String(q.body.title||'').trim()||!okUrl(q.body.file_url))return s.status(400).json({error:'শিরোনাম ও সঠিক লিংক (https://...) দাও'});try{await db.query('UPDATE books SET title=?,file_url=?,folder=?,category=? WHERE id=?',[q.body.title,q.body.file_url,(q.body.folder||'').trim(),catStr(q.body),q.params.id])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;await db.query('UPDATE books SET title=?,file_url=? WHERE id=?',[q.body.title,q.body.file_url,q.params.id])}s.json({ok:true})}catch(e){E(s,e)}});
module.exports=r;
