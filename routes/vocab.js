// Vocab Baaz — বই → গ্রুপ → শব্দ।
// Public:  GET /api/vocab            → সব বই + সব শব্দ (Vocab Baaz অ্যাপ এটা দিয়েই চলে; কুইজ / Table মিলাও / Exam অ্যাপেই শব্দ থেকে তৈরি হয়)
// Admin:   /api/admin/vocab/...      → routes/admin.js থেকে mount হয় (শুধু admin)
const r=require('express').Router(),db=require('../db'),cache=require('../cache'),{fail}=require('../util');

// ---------- Public ----------
r.get('/',async(q,s)=>{try{
 s.json(await cache.get('vocab',30,async()=>{
  const[books]=await db.query('SELECT id,name,group_count FROM vocab_books ORDER BY sort_order,id');
  const[ws]=await db.query('SELECT id,book_id,group_no,word,pos_tag,pron,bn,en,syn,ant,ex_en,ex_bn,image_url,image_credit FROM vocab_words ORDER BY book_id,group_no,pos,id');
  return{books:books.map(b=>({id:b.id,name:b.name,groups:b.group_count})),
   words:ws.map(x=>({i:x.id,b:x.book_id,g:x.group_no,w:x.word,p:x.pos_tag,pr:x.pron,bn:x.bn,en:x.en,sy:x.syn,an:x.ant,xe:x.ex_en,xb:x.ex_bn,im:x.image_url,cr:x.image_credit}))}}))
}catch(e){console.error(e);s.status(500).json({error:fail(e)})}});

// ---------- Admin ----------
const A=require('express').Router();
const h=f=>async(q,s)=>{try{s.json(await f(q))}catch(e){console.error(e);s.status(500).json({error:fail(e)})}};
const rows=async(sql,p)=>(await db.query(sql,p))[0];
const T=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const okImg=u=>!u||/^(https?:\/\/|\/uploads\/|img\/)/i.test(u);
const toInt=(v,d,lo,hi)=>{const n=parseInt(v,10);return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):d};

// বই
A.get('/books',h(async()=>{
 const bs=await rows('SELECT id,name,group_count,sort_order FROM vocab_books ORDER BY sort_order,id');
 const cs=await rows('SELECT book_id,group_no,COUNT(*) c FROM vocab_words GROUP BY book_id,group_no');
 return bs.map(b=>{const g={};let n=0,mx=0;cs.filter(c=>c.book_id===b.id).forEach(c=>{g[c.group_no]=+c.c;n+=+c.c;mx=Math.max(mx,c.group_no)});
  return{id:b.id,name:b.name,groups:Math.max(b.group_count,mx),group_count:b.group_count,sort_order:b.sort_order,words:n,per_group:g}})}));
A.post('/books',h(async q=>{const b=q.body||{},name=T(b.name,100);if(!name)return{error:'বইয়ের নাম দাও'};
 const[[m]]=await db.query('SELECT COALESCE(MAX(sort_order),0)+1 n FROM vocab_books');
 const[x]=await db.query('INSERT INTO vocab_books(name,group_count,sort_order) VALUES(?,?,?)',[name,toInt(b.groups,0,0,999),b.sort_order===undefined||b.sort_order===''?m.n:toInt(b.sort_order,0,-9999,9999)]);return{ok:true,id:x.insertId}}));
A.put('/books/:id',h(async q=>{const b=q.body||{},name=T(b.name,100);if(!name)return{error:'বইয়ের নাম দাও'};
 await db.query('UPDATE vocab_books SET name=?,group_count=?,sort_order=? WHERE id=?',[name,toInt(b.groups,0,0,999),toInt(b.sort_order,0,-9999,9999),+q.params.id]);return{ok:true}}));
A.delete('/books/:id',h(async q=>{await db.query('DELETE FROM vocab_books WHERE id=?',[+q.params.id]);return{ok:true}}));

// শব্দ
A.get('/words',h(async q=>{const id=+q.query.book||0;if(!id)return[];
 return rows('SELECT id,book_id,group_no,pos,word,pos_tag,pron,bn,en,syn,ant,ex_en,ex_bn,image_url,image_credit FROM vocab_words WHERE book_id=? ORDER BY group_no,pos,id',[id])}));
const clean=b=>{const w=T(b.word,120);if(!w)return{error:'শব্দ (Word) লেখো'};
 if(!okImg(String(b.image_url||'').trim()))return{error:'ছবির লিংক ঠিক নয় (https://... বা আপলোড করা ছবি)'};
 return{v:{group_no:toInt(b.group_no,1,1,999),word:w,pos_tag:T(b.pos_tag,30),pron:T(b.pron,160),bn:T(b.bn,300),en:T(b.en,500),syn:T(b.syn,400),ant:T(b.ant,400),ex_en:T(b.ex_en,500),ex_bn:T(b.ex_bn,500),image_url:String(b.image_url||'').trim().slice(0,255),image_credit:T(b.image_credit,80)}}};
const nextPos=async(book,g)=>{const[[m]]=await db.query('SELECT COALESCE(MAX(pos),0)+1 n FROM vocab_words WHERE book_id=? AND group_no=?',[book,g]);return m.n};
A.post('/words',h(async q=>{const b=q.body||{},book=+b.book_id;const[[bk]]=await db.query('SELECT id FROM vocab_books WHERE id=?',[book]);if(!bk)return{error:'বই পাওয়া যায়নি'};
 const c=clean(b);if(c.error)return c;const v=c.v;
 const[x]=await db.query('INSERT INTO vocab_words(book_id,group_no,pos,word,pos_tag,pron,bn,en,syn,ant,ex_en,ex_bn,image_url,image_credit) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[book,v.group_no,await nextPos(book,v.group_no),v.word,v.pos_tag,v.pron,v.bn,v.en,v.syn,v.ant,v.ex_en,v.ex_bn,v.image_url,v.image_credit]);
 return{ok:true,id:x.insertId}}));
A.put('/words/:id',h(async q=>{const id=+q.params.id,b=q.body||{},c=clean(b);if(c.error)return c;const v=c.v;
 const[[o]]=await db.query('SELECT book_id,group_no,pos FROM vocab_words WHERE id=?',[id]);if(!o)return{error:'শব্দ পাওয়া যায়নি'};
 const pos=o.group_no===v.group_no?o.pos:await nextPos(o.book_id,v.group_no); // গ্রুপ বদলালে সেই গ্রুপের শেষে যায়
 await db.query('UPDATE vocab_words SET group_no=?,pos=?,word=?,pos_tag=?,pron=?,bn=?,en=?,syn=?,ant=?,ex_en=?,ex_bn=?,image_url=?,image_credit=? WHERE id=?',[v.group_no,pos,v.word,v.pos_tag,v.pron,v.bn,v.en,v.syn,v.ant,v.ex_en,v.ex_bn,v.image_url,v.image_credit,id]);return{ok:true}}));
A.delete('/words/:id',h(async q=>{await db.query('DELETE FROM vocab_words WHERE id=?',[+q.params.id]);return{ok:true}}));
// এক গ্রুপের সব শব্দ মুছে ফেলা
A.delete('/groups/:book/:group',h(async q=>{await db.query('DELETE FROM vocab_words WHERE book_id=? AND group_no=?',[+q.params.book,+q.params.group]);return{ok:true}}));
// বাল্ক ইমপোর্ট (Excel/CSV পেস্ট): rows = [{group_no,word,...}] — প্রতি গ্রুপের শেষে জোড়া লাগে
A.post('/words/bulk',h(async q=>{const b=q.body||{},book=+b.book_id,L=Array.isArray(b.rows)?b.rows:[];
 const[[bk]]=await db.query('SELECT id FROM vocab_books WHERE id=?',[book]);if(!bk)return{error:'বই পাওয়া যায়নি'};
 if(!L.length)return{error:'কোনো সারি নেই'};if(L.length>400)return{error:'একবারে সর্বোচ্চ ৪০০টি শব্দ'};
 const pos={};for(const x of await rows('SELECT group_no,MAX(pos) m FROM vocab_words WHERE book_id=? GROUP BY group_no',[book]))pos[x.group_no]=+x.m;
 const ok=[],bad=[];
 L.forEach((it,i)=>{const c=clean(it||{});if(c.error)return bad.push({i,error:c.error});const v=c.v;pos[v.group_no]=(pos[v.group_no]||0)+1;
  ok.push([book,v.group_no,pos[v.group_no],v.word,v.pos_tag,v.pron,v.bn,v.en,v.syn,v.ant,v.ex_en,v.ex_bn,v.image_url,v.image_credit])});
 if(ok.length)await db.query('INSERT INTO vocab_words(book_id,group_no,pos,word,pos_tag,pron,bn,en,syn,ant,ex_en,ex_bn,image_url,image_credit) VALUES ?',[ok]);
 return{ok:true,added:ok.length,bad}}));

r.admin=A;
module.exports=r;
