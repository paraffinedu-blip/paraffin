const r=require('express').Router(),db=require('../db'),{auth,admin,staff,optional}=require('../middleware'),{fail}=require('../util'),cache=require('../cache'),{limit}=require('../ratelimit');
const ENG=/^[A-Za-z0-9\u0980-\u09FF][A-Za-z0-9\u0980-\u09FF\u200c\u200d .&'()\/-]{0,59}$/, BNDIG=s=>String(s==null?'':s).replace(/[০-৯]/g,c=>'০১২৩৪৫৬৭৮৯'.indexOf(c)),YR=/^(19|20)\d{2}(-\d{2})?$/;
const {cleanSrc,deriveCat}=require('../catalog');
const CATS=['class6','class7','class8','ssc_science','ssc_arts','ssc_commerce','hsc_science','hsc_arts','hsc_commerce','adm_medical','adm_varsity','adm_varsity_arts','adm_varsity_commerce','adm_engineering','adm_nursing','bcs'];
const GUEST_MAX=50; // login chara mot koyta prosno dekha jabe (baki locked)
const nk=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim(),ik=s=>String(s||'').toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g,'');
// duplicate check er jonno prosner lekha normalize kori (extra space / ? / । / case ignore)
const qk=s=>String(s||'').toLowerCase().replace(/[\s\u200b\u200c\u200d]+/g,' ').replace(/[?？।.,;:!"'“”‘’()\[\]]/g,'').trim();
const csv=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean);
// একাধিক সঠিক উত্তর: answer = প্রথম সঠিক অপশন (আগের মতো), answers = সব সঠিক অপশনের তালিকা (একটির বেশি হলে column এ "0,2" আকারে)
const ansList=x=>{const l=String(x.answers||'').split(',').map(s=>s.trim()).filter(s=>s!=='').map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=4);return l.length>1?[...new Set(l)].sort((a,b)=>a-b):[+x.answer]};
const ansOf=b=>{const raw=Array.isArray(b.answers)&&b.answers.length?b.answers:((b.answer==null||b.answer==='')?[]:[b.answer]);return[...new Set(raw.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=4))].sort((a,b)=>a-b)};
// ekta prosner onek (prothisthan, sal) jora -- sources column e JSON; purono row hole institution/year theke
const parseSrc=x=>{try{const j=JSON.parse(x.sources);if(Array.isArray(j))return j.filter(p=>p&&(p.i||p.y)).map(p=>({i:String(p.i||''),y:String(p.y||'')}))}catch(e){}return(x.institution||x.year)?[{i:x.institution||'',y:x.year||''}]:[]};
const JOB_RE='bcs|বিসিএস|job|চাকরি|ntrca|এনটিআরসিএ|bank|ব্যাংক|psc|পিএসসি|প্রাথমিক|primary|police|পুলিশ|railway|রেলওয়ে|office|অফিস|assistant|সহকারী|officer|অফিসার|কর্মকর্তা|operator|অপারেটর|helper|peon|constable|কনস্টেবল|inspector|ইন্সপেক্টর|cadre|ক্যাডার|controller|ministry|মন্ত্রণালয়|directorate|অধিদপ্তর|authority|কর্তৃপক্ষ|commission|কমিশন|corporation|কর্পোরেশন|defence|defense|army|আর্মি|navy|নেভি|ansar|আনসার|secretary|সচিব|clerk|কেরানি|driver|ড্রাইভার|nurse|সিনিয়র স্টাফ|stenographer|ডাটা এন্ট্রি|computer operator';
const parseSrcC=x=>cleanSrc(parseSrc(x));
const tagOf=src=>src.map(p=>[p.i,p.y].filter(Boolean).join(' ')).join(', ');
const map=x=>{const src=parseSrcC(x),cats=csv(x.category);return{id:x.id,subject:x.subject,chapter:x.chapter,tag:tagOf(src)||x.tag||'',sources:src,institution:[...new Set(src.map(p=>p.i).filter(Boolean))].join(','),year:[...new Set(src.map(p=>p.y).filter(Boolean))].join(','),category:cats.join(','),categories:cats,q:x.question,options:[x.option_a,x.option_b,x.option_c,x.option_d].concat(x.option_e?[x.option_e]:[]),answer:x.answer,answers:ansList(x),exp:x.explanation,image:x.image_url,bank:x.bank==='qbank'?'qbank':'prep'}};
// shared validation for add + edit (id = the question being edited, so it never clashes with itself)
async function prep(b,id,ctx){const rows=ctx?ctx.rows:(await db.query('SELECT subject,chapter,institution,sources FROM questions'))[0];
 const canon=(k,v,f)=>{v=String(v||'').trim().replace(/\s+/g,' ');if(!v)return '';return rows.map(x=>x[k]).find(x=>x&&f(x)===f(v))||v};
 const subject=canon('subject',b.subject,nk),chapter=canon('chapter',b.chapter,nk);
 // prothisthan name gulo canonical (DU / du / D.U. ek-i) korar jonno ager sob prothisthan
 const known=ctx?ctx.insts:new Set(rows.flatMap(x=>parseSrc(x).map(p=>p.i)).filter(Boolean));
 const canonI=v=>{v=String(v||'').trim().replace(/\s+/g,' ');for(const k of known)if(ik(k)===ik(v))return k;return v};
 // sources: [{i,y}] -- purono body (institution + year) o cholbe
 let raw=Array.isArray(b.sources)?b.sources:((b.institution||b.year)?[{i:b.institution,y:b.year}]:[]);const src=[],seen=new Set();
 for(const p of raw.slice(0,12)){let i=String(p&&p.i||'').trim().replace(/\s+/g,' '),y=BNDIG(p&&p.y||'').trim();if(!i&&!y)continue;
  if(!i)return{error:'সাল দিলে কোন প্রতিষ্ঠানে এসেছিল সেটাও দাও (যেমন: DU 2021-22)'};
  i=i.slice(0,60);
  if(y&&!YR.test(y))return{error:'সাল ঠিক নয় (যেমন: 2017 বা 2022-23)'};
  i=canonI(i);const key=ik(i)+'|'+y;if(seen.has(key))continue;seen.add(key);src.push({i,y})}
 // category: categories[] ba purono category (single ba 'a,b')
 const cl=Array.isArray(b.categories)?b.categories:csv(b.category),cats=[...new Set(cl.map(x=>String(x).trim()).filter(x=>CATS.includes(x)))];
 const text=String(b.q||'').trim(),key=qk(text);let dup=null;
 // একই প্রশ্ন আবার যোগ করা যাবে (আগের মতো)। শুধু b.checkDup=true পাঠালে ডুপ্লিকেট ধরা হবে
 if(!b.checkDup){}
 else if(ctx){if(ctx.dups.has(subject+'\u0001'+key))dup={id:0}}
 else{const[c]=await db.query('SELECT id,question,tag,category,institution,year,sources FROM questions WHERE subject=?',[subject]);const f=c.find(x=>x.id!==id&&qk(x.question)===key);if(f)dup={id:f.id,tag:f.tag||tagOf(parseSrc(f)),category:f.category||'',row:f}}
 const out={subject,chapter,src,sources:JSON.stringify(src),inst:[...new Set(src.map(p=>p.i))].join(','),year:[...new Set(src.map(p=>p.y).filter(Boolean))].join(','),cat:cats.join(','),text,key,tag:tagOf(src)||b.tag||''};
 if(dup)return{...out,error:'এই প্রশ্নটি আগে থেকেই আছে'+(dup.id?' (প্রশ্ন #'+dup.id+(dup.tag?' · '+dup.tag:'')+')':''),dup};
 return out}
const INS='INSERT INTO questions(subject,chapter,tag,question,option_a,option_b,option_c,option_d,answer,explanation,image_url,institution,year,category,sources) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',INS_OLD='INSERT INTO questions(subject,chapter,tag,question,option_a,option_b,option_c,option_d,answer,explanation,image_url) VALUES(?,?,?,?,?,?,?,?,?,?,?)';
const okImg=u=>/^https:\/\/[^\s"'<>]{4,500}$/.test(String(u||''))?String(u):null; // শুধু https ছবির লিংক
const four=a=>{const o=(a||[]).slice(0,4).map(x=>String(x==null?'':x));while(o.length<4)o.push('');return o};
// 5 নম্বর অপশন (ঙ) ঐচ্ছিক — আলাদা column এ; column না থাকলেও বাকি সব আগের মতো চলে
const saveA=async(id,l)=>{if(!id)return;const v=l.length>1?l.join(','):'';try{await db.query('UPDATE questions SET answers=? WHERE id=?',[v,id])}catch(e){if(e.code==='ER_BAD_FIELD_ERROR'){try{await db.query("ALTER TABLE questions ADD COLUMN answers VARCHAR(20) NOT NULL DEFAULT '' AFTER answer");await db.query('UPDATE questions SET answers=? WHERE id=?',[v,id]);return}catch(e2){console.error('answers column',e2.message);if(l.length>1)throw e2}}else{console.error('answers',e.message);if(l.length>1)throw e}}};
const saveE=async(id,v)=>{v=String(v==null?'':v).trim();if(!id)return;try{await db.query('UPDATE questions SET option_e=? WHERE id=?',[v||null,id])}catch(e){if(v)console.error('option_e',e.message)}};
// কে প্রশ্ন যোগ করেছে (added_by: users.id; .env admin = 0). কলাম না থাকলেও প্রশ্ন যোগ আটকায় না
const setAuthor=async(ids,u)=>{if(!ids.length)return;try{await db.query('UPDATE questions SET added_by=? WHERE id IN(?)',[u&&u.id?+u.id:0,ids])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')console.error('added_by',e.message)}};
const insQ=async(args,p)=>{let r;try{[r]=await db.query(INS,[...args,p.inst,p.year,p.cat,p.sources])}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;[r]=await db.query(INS_OLD,args)}return r&&r.insertId};
// same prosno ager thekei thakle: notun (prothisthan+sal) o category gulo oi prosner sathe jure dei
async function mergeInto(row,p){const have=parseSrc(row),seen=new Set(have.map(x=>ik(x.i)+'|'+x.y)),all=[...have];for(const x of p.src)if(!seen.has(ik(x.i)+'|'+x.y)){seen.add(ik(x.i)+'|'+x.y);all.push(x)}
 const oc=csv(row.category),nc=p.cat?p.cat.split(','):[],cat=(!oc.length||!nc.length)?'':[...new Set([...oc,...nc])].join(',');
 await db.query('UPDATE questions SET sources=?,tag=?,institution=?,year=?,category=? WHERE id=?',[JSON.stringify(all),tagOf(all),[...new Set(all.map(x=>x.i).filter(Boolean))].join(','),[...new Set(all.map(x=>x.y).filter(Boolean))].join(','),cat,row.id]);return{id:row.id,tag:tagOf(all),category:cat,added:all.length-have.length}}
r.get('/',optional,async(q,s)=>{try{const w=[],a=[];
  // Protita user shudhu nijer category-r prosno dekhbe (admission e job / class 7-8 er prosno ashbe na).
  // login kora student: server nijei category ber kore (client er ?category= er upor bhorosha kore na). Admin/teacher: ja chay.
  // guest: category bachhai kore ashte hobe, na hole kono prosno nai.
  let cat=q.query.category;
  if(q.user&&q.user.id&&q.user.role!=='admin'&&q.user.role!=='teacher'){try{const u=await cache.get('ucat|'+q.user.id,60,async()=>(await db.query('SELECT category,exam_type,class_name,department FROM users WHERE id=?',[q.user.id]))[0][0]),d=deriveCat(u);if(d&&CATS.includes(d))cat=d}catch(e){}}
  if(!q.user&&!(cat&&CATS.includes(cat))){s.set({'X-Total':'0','X-Need-Cat':'1','Cache-Control':'private, no-store'});return s.json([])}if(q.query.subject){w.push('subject=?');a.push(String(q.query.subject).slice(0,120))}
 // student: শুধু নিজের category এর প্রশ্ন. category ফাঁকা (সবার জন্য) প্রশ্ন: BCS/চাকরি সংক্রান্ত উৎস হলে শুধু bcs শিক্ষার্থী পায়, নইলে bcs ছাড়া সবাই পায়
 if(cat&&CATS.includes(cat)){const c=cat;w.push("(FIND_IN_SET(?,category) OR (category='' AND CONCAT_WS(' ',institution,sources,tag) "+(c==='bcs'?'':'NOT ')+"REGEXP ?))");a.push(c,JOB_RE)}
 const PS=2000,pg=q.query.page===undefined?-1:Math.max(0,parseInt(q.query.page)||0);
 // ?page=0,1,2… দিলে ২০০০টি করে (Vercel এর ৪.৫MB response সীমার জন্য); না দিলে সর্বোচ্চ ৪০০০টি (পুরোনো ক্লায়েন্ট). X-Total = আসল মোট সংখ্যা
 const out=await cache.get('q|'+JSON.stringify([w.length?a:'',pg]),30,async()=>{const wh=w.length?' WHERE '+w.join(' AND '):'',[[c]]=await db.query('SELECT COUNT(*) n FROM questions'+wh,a),[rows]=await db.query('SELECT * FROM questions'+wh+' ORDER BY id DESC'+(pg<0?' LIMIT 4000':' LIMIT '+PS+' OFFSET '+(pg*PS)),a);return{n:c.n,list:rows.map(map)}});s.set('X-Total',String(out.n));
  // login chara user: shob prosner structure/count (subject, chapter, source) dekhte pabe, kintu prosno-text/option/uttor shudhu mot GUEST_MAX ta; baki locked. Shob prosno ekshathe pete sign up lagbe.
  s.set('Cache-Control','private, no-store');s.vary('Authorization');
  if(q.user){return s.json(out.list)}
  s.set('X-Guest','1');
  // guest: mot GUEST_MAX ta prosno khola -- bishoy-e soman bhag kore, protita chapter theke ghure ghure (round-robin); baki shob locked
  const open=new Set(),by={};out.list.forEach(x=>{const a=by[x.subject||'']=by[x.subject||'']||{};(a[x.chapter||'']=a[x.chapter||'']||[]).push(x)});
  {const subs=Object.keys(by).slice(0,GUEST_MAX),per=Math.max(1,Math.floor(GUEST_MAX/Math.max(1,subs.length)));let extra=GUEST_MAX-per*subs.length;
   subs.forEach(sj=>{let quota=per+(extra>0?(extra--,1):0);const ls=Object.values(by[sj]).map(l=>l.slice().sort((a,b)=>a.id-b.id));
    for(let r=0;quota>0;r++){let any=false;for(const l of ls){if(quota<=0)break;if(r<l.length){open.add(l[r].id);quota--;any=true}}if(!any)break}})}
  s.json(out.list.map(x=>open.has(x.id)?x:{id:x.id,subject:x.subject,chapter:x.chapter,tag:x.tag,sources:x.sources,institution:x.institution,year:x.year,category:x.category,categories:x.categories,bank:x.bank,q:'',options:[],answer:-1,answers:[-1],exp:'',image:null,locked:true}))}catch(e){s.status(500).json({error:fail(e)})}});
r.get('/meta',async(q,s)=>{try{const rows=await cache.get('qmeta',30,async()=>(await db.query('SELECT subject,chapter,institution,year,sources FROM questions'))[0]),u=k=>[...new Set(rows.flatMap(x=>k==='institution'||k==='year'?parseSrcC(x).map(p=>k==='institution'?p.i:p.y):[x[k]]).filter(Boolean))].sort(),ch={};rows.forEach(x=>{if(x.chapter)(ch[x.subject]=ch[x.subject]||new Set()).add(x.chapter)});
const{sortSubjects,sortChapters}=require('../catalog'),co=await cache.get('chord',30,async()=>{try{const[[o]]=await db.query("SELECT v FROM settings WHERE k='chapter_order'");return JSON.parse((o&&o.v)||'{}')||{}}catch(e){return{}}});s.json({subjects:sortSubjects(u('subject')),institutions:(()=>{const c={};rows.forEach(x=>parseSrc(x).forEach(p=>{if(p.i)c[p.i]=(c[p.i]||0)+1}));return Object.keys(c).sort((x,y)=>c[y]-c[x]||x.localeCompare(y))})(),years:u('year').reverse(),chapters:Object.fromEntries(sortSubjects(Object.keys(ch)).map(k=>[k,sortChapters([...ch[k]],co[k])]))});}catch(e){s.status(500).json({error:fail(e)})}});
// PDF/ছবি থেকে প্রশ্ন বের করা (AI) — নতুন, শুধু admin
// প্রশ্নব্যাংকের "যোগ করেছেন" ফিল্টারের জন্য: কোন শিক্ষক/অ্যাডমিন কোন প্রশ্নগুলো যোগ করেছে
r.get('/authors',auth,staff,async(q,s)=>{try{let rows=[];try{[rows]=await db.query('SELECT id,added_by FROM questions WHERE added_by IS NOT NULL')}catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e}
 const by={};rows.forEach(x=>(by[x.added_by]=by[x.added_by]||[]).push(x.id));
 const ids=Object.keys(by).map(Number).filter(Boolean),us=ids.length?(await db.query('SELECT id,name,role FROM users WHERE id IN(?)',[ids]))[0]:[],ts=(await db.query("SELECT id,name,role FROM users WHERE role='teacher'"))[0],U=new Map([...us,...ts].map(u=>[u.id,u]));
 const groups=[...new Set([...Object.keys(by).map(Number),...ts.map(t=>t.id)])].map(id=>{const u=U.get(id);return{id,name:id===0?'অ্যাডমিন':u?u.name:'(মুছে ফেলা ব্যবহারকারী)',role:id===0?'admin':u?u.role:'deleted',me:id===(q.user.id||0),ids:by[id]||[]}});
 s.json({groups})}catch(e){s.status(500).json({error:fail(e)})}});
r.post('/extract',limit('extract',45,600000),auth,staff,require('./extract'));
r.post('/',auth,staff,async(q,s)=>{try{const b=q.body,p=await prep(b,0);
 if(p.error){if(p.dup&&p.dup.row&&b.merge){const m=await mergeInto(p.dup.row,p);return s.json({ok:true,merged:m})}
  return s.status(p.dup?409:400).json({error:p.error,dup:p.dup?{id:p.dup.id,tag:p.dup.tag,category:p.dup.category}:undefined})}
 const e5=String((b.options||[])[4]||'').trim();const al=ansOf(b);if(!al.length)return s.status(400).json({error:'সঠিক উত্তর বেছে নাও'});if(al.some(j=>j===4?!e5:!String((b.options||[])[j]||'').trim()))return s.status(400).json({error:'সঠিক উত্তর হিসেবে বাছা অপশনটি ফাঁকা (ঙ হলে ৫ নম্বর অপশনও লিখতে হবে)'});
  const nid=await insQ([p.subject,p.chapter,p.tag,p.text,...four(b.options),al[0],b.exp,b.image||null],p);if(e5)await saveE(nid,e5);await saveA(nid,al);await setAuthor([nid],q.user);
 s.json({ok:true,subject:p.subject,chapter:p.chapter,institution:p.inst,year:p.year});}catch(e){s.status(500).json({error:fail(e)})}});
// bulk import (max 60 rows per request; the admin page sends them in chunks of 30)
r.post('/bulk',auth,staff,async(q,s)=>{try{const list=(q.body.rows||[]).slice(0,60),[ex]=await db.query('SELECT subject,chapter,institution,year,sources,question FROM questions'),
 ctx={rows:ex.map(x=>({subject:x.subject,chapter:x.chapter,institution:x.institution,sources:x.sources})),insts:new Set(ex.flatMap(x=>parseSrc(x).map(p=>p.i)).filter(Boolean)),dups:new Set(ex.map(x=>x.subject+'\u0001'+qk(x.question)))},results=[],ord=[],nids=[];
 for(const[i,b]of list.entries()){const o=(b.options||[]).slice(0,5).map(x=>String(x||'').trim());while(o.length<4)o.push('');
  if(!String(b.subject||'').trim()||!String(b.q||'').trim()||o.filter(Boolean).length<2||!ansOf(b).length||ansOf(b).some(j=>!o[j])){results.push({i,error:'বিষয়, প্রশ্ন, কমপক্ষে ২টি অপশন ও সঠিক উত্তর লাগবে'});continue}
  const p=await prep({...b,options:o.slice(0,4)},0,ctx);if(p.error){results.push({i,error:p.error});continue}
  const nid=await insQ([p.subject,p.chapter,p.tag,p.text,...o.slice(0,4),ansOf(b)[0],b.exp||'',okImg(b.image)],p);if(o[4])await saveE(nid,o[4]);await saveA(nid,ansOf(b));nids.push(nid);
  ctx.rows.push({subject:p.subject,chapter:p.chapter,institution:p.inst,sources:p.sources});p.src.forEach(x=>ctx.insts.add(x.i));ctx.dups.add(p.subject+'\u0001'+p.key);results.push({i,ok:true});const cn=Math.round(+b.chapter_no);if(p.chapter&&cn>=1&&cn<=99)ord.push([p.subject,p.chapter,cn]);}
 // বইয়ের অধ্যায়-নম্বর জমা (ছাত্রদের অ্যাপে অধ্যায় সঠিক ক্রমে সাজাতে)
 if(ord&&ord.length){try{const[[o]]=await db.query("SELECT v FROM settings WHERE k='chapter_order'");let m={};try{m=JSON.parse((o&&o.v)||'{}')||{}}catch(e){}ord.forEach(([sj,ch,n])=>{(m[sj]=m[sj]||{})[ch]=n});await db.query("INSERT INTO settings(k,v) VALUES('chapter_order',?) ON DUPLICATE KEY UPDATE v=VALUES(v)",[JSON.stringify(m)])}catch(e){console.error('chapter_order',e.message)}}
 await setAuthor(nids,q.user);s.json({results});}catch(e){s.status(500).json({error:fail(e)})}});
// edit: image omitted = keep old one, null = remove, string = replace
r.put('/:id',auth,staff,async(q,s)=>{try{const b=q.body,id=+q.params.id,p=await prep(b,id);if(p.error)return s.status(p.dup?409:400).json({error:p.error});const al=ansOf(b);if(!al.length)return s.status(400).json({error:'সঠিক উত্তর বেছে নাও'});
 const sets=['subject=?','chapter=?','tag=?','question=?','option_a=?','option_b=?','option_c=?','option_d=?','answer=?','explanation=?'],args=[p.subject,p.chapter,p.tag,p.text,...four(b.options),al[0],b.exp];
 if(b.image!==undefined){sets.push('image_url=?');args.push(b.image||null)}
 try{await db.query('UPDATE questions SET '+sets.join(',')+',institution=?,year=?,category=?,sources=? WHERE id=?',[...args,p.inst,p.year,p.cat,p.sources,id]);}
 catch(e){if(e.code!=='ER_BAD_FIELD_ERROR')throw e;await db.query('UPDATE questions SET '+sets.join(',')+' WHERE id=?',[...args,id]);}
 await saveE(id,(b.options||[])[4]);await saveA(id,al);
 s.json({ok:true});}catch(e){s.status(500).json({error:fail(e)})}});
r.delete('/:id',auth,admin,async(q,s)=>{try{const id=+q.params.id;if(!id)return s.status(400).json({error:'id দরকার'});
 // prosner sathe jora SOB table er row age muchi: jani (exam_questions/bookmarks/reports) + DB te FK diye questions ke point kora onno jekono table
 const dep=new Map([['exam_questions','question_id'],['bookmarks','question_id'],['reports','question_id']]);
 try{const[fk]=await db.query("SELECT TABLE_NAME t,COLUMN_NAME c FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='questions' AND REFERENCED_COLUMN_NAME='id'");fk.forEach(x=>dep.set(x.t,x.c))}catch(e){console.error('fk lookup',e.message)}
 for(const[t,c]of dep)try{await db.query('DELETE FROM `'+t+'` WHERE `'+c+'`=?',[id])}catch(e){console.error('delete dep',t,e.message)}
 const[r2]=await db.query('DELETE FROM questions WHERE id=?',[id]);
 if(!r2.affectedRows)return s.status(404).json({error:'প্রশ্নটি পাওয়া যায়নি (আগেই মুছে গেছে হতে পারে) — পেজ রিফ্রেশ করো'});
 s.json({ok:true,deleted:r2.affectedRows})}catch(e){console.error('delete question',e);s.status(500).json({error:'মোছা যায়নি: '+fail(e)})}});
// ছবি আপলোড: Hostinger এর নিজের ডিস্কে সেভ হয় (UPLOAD_DIR, ডিফল্ট ~/paraffin-uploads) — Cloudinary লাগে না। URL: /uploads/<নাম>
r.post('/upload',auth,staff,async(q,s)=>{try{const{saveImage}=require('../uploads');s.json({url:await saveImage(q.body&&q.body.dataUrl)})}catch(e){console.error('upload',e.message);s.status(e.code==='BAD'?400:500).json({error:e.code==='BAD'?e.message:'ছবি আপলোড হয়নি: '+e.message})}});
module.exports=r;
