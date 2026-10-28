// ===== PDF / ছবি থেকে প্রশ্ন আপলোড: পেজ → ছবি → AI পড়ে → Admin যাচাই/এডিট → সেভ (admin.js এর modal, api, catBox, srcBox ইত্যাদি ব্যবহার করে) =====
(function(){
const BNd='০১২৩৪৫৬৭৮৯',BL=['ক','খ','গ','ঘ','ঙ'],CDN='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/',sleep=ms=>new Promise(r=>setTimeout(r,ms));
let lib=null,ST={items:[],stop:false,running:false},PAGES=new Map();
async function pdfLib(){if(lib)return lib;await new Promise((ok,no)=>{if(window.pdfjsLib)return ok();const s=document.createElement('script');s.src=CDN+'pdf.min.js';s.onload=ok;s.onerror=()=>no(new Error('PDF লাইব্রেরি লোড হয়নি — ইন্টারনেট দেখো'));document.head.appendChild(s)});
 // cross-origin worker সরাসরি চলে না → blob দিয়ে importScripts
 window.pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob(['importScripts("'+CDN+'pdf.worker.min.js")'],{type:'text/javascript'}));return lib=window.pdfjsLib}
function pickPages(r,total){r=String(r||'').trim();if(!r)return Array.from({length:total},(_,i)=>i+1);const s=new Set();r.split(/[,\s]+/).filter(Boolean).forEach(p=>{const m=p.match(/^(\d+)(?:-(\d+))?$/);if(!m)return;let a=+m[1],b=m[2]?+m[2]:a;if(a>b)[a,b]=[b,a];for(let i=Math.max(1,a);i<=Math.min(total,b);i++)s.add(i)});return[...s].sort((x,y)=>x-y)}
function imgToJpeg(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,2000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.88))};im.onerror=()=>no(new Error('ছবি খোলা যায়নি: '+file.name));im.src=u})}
// ফাইল → {name,pages:[..],get(p)→dataURL}
async function plan(file,range){if(/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name)){const L=await pdfLib(),doc=await L.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  return{name:file.name,total:doc.numPages,pages:pickPages(range,doc.numPages),get:async p=>{const pg=await doc.getPage(p),v1=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(2.5,1700/v1.width)}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;return c.toDataURL('image/jpeg',.85)}}}
 return{name:file.name,total:1,pages:[1],get:()=>imgToJpeg(file)}}
function loadImg(src){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('img'));im.src=src})}
// পেজের ছবি থেকে AI এর দেওয়া box [ymin,xmin,ymax,xmax] (০-১০০০) অনুযায়ী চিত্র কেটে নেয় (চারপাশে একটু ফাঁকা সহ)
async function cropBox(pageUrl,box){const im=await loadImg(pageUrl),W=im.naturalWidth,H=im.naturalHeight,pad=.012,
 y1=Math.max(0,box[0]/1000-pad),x1=Math.max(0,box[1]/1000-pad),y2=Math.min(1,box[2]/1000+pad),x2=Math.min(1,box[3]/1000+pad),
 sx=Math.round(x1*W),sy=Math.round(y1*H),sw=Math.max(8,Math.round((x2-x1)*W)),sh=Math.max(8,Math.round((y2-y1)*H)),k=Math.min(1,1400/sw),c=document.createElement('canvas');
 c.width=Math.round(sw*k);c.height=Math.round(sh*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,sx,sy,sw,sh,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.9)}
function blobUrl(d){try{const b=atob(d.split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return URL.createObjectURL(new Blob([u],{type:'image/jpeg'}))}catch(e){return d}}
const nk=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const srcTxt=l=>(l||[]).map(x=>[x.i,x.y].filter(Boolean).join(' ')).join(', ');
async function call(imgs,solve,hint){for(let t=0;t<6;t++){const d=await api('questions/extract','POST',{images:imgs,solve,subject:hint.subject,chapter:hint.chapter,subjects:hint.subjects,categories:hint.categories,chapters:hint.chapters});if(!d.error)return d;if(d.setup||d.daily||!d.retry&&!/Server error/.test(d.error))throw new Error(d.error);if(t<5){const w=Math.min(60,Math.max(d.wait||0,5*(t+1)))+Math.round(Math.random()*3);status('⏳ AI ব্যস্ত — '+w+' সেকেন্ড পরে আবার…'+(d.error.match(/\[(.+)\]/)?' ('+d.error.match(/\[(.+)\]/)[1].slice(0,220)+')':''));await sleep(w*1000)}else throw new Error(d.error)}}
const status=m=>{const e=$('#bps');if(e)e.textContent=m};
function addItems(list,meta,def){const added=[],canon=s=>{s=String(s||'').trim();const m=((window._qm&&window._qm.subjects)||[]).find(x=>nk(x)===nk(s));return m||s},
  // AI এর দেওয়া অধ্যায়ের নাম আগের নামের সাথে মেলানো (একই বানান রাখতে)
  canonCh=(sub,ch)=>{ch=String(ch||'').trim();if(!ch)return ch;const L=((window._qm&&window._qm.chapters)||{})[sub]||[],n=nk(ch);let m=L.find(x=>nk(x)===n);if(m)return m;if(n.length>=4)m=L.find(x=>{const a=nk(x);return(a.includes(n)||n.includes(a))&&Math.min(a.length,n.length)/Math.max(a.length,n.length)>=.6});return m||ch};const dups=new Set((window._aq||[]).map(q=>q.subject+'|'+nk(q.q))),have=new Set(ST.items.map(x=>x.subject+'|'+nk(x.q)));
 list.forEach(x=>{const subject=def.subject||canon(x.subject),key=subject+'|'+nk(x.q),warn=[...x.warn];let on=true;
  if(dups.has(key)||have.has(key)){warn.push('আগে থেকে আছে');on=false}
  if(!x.sources.length&&def.src)x.srcText=def.src;else x.srcText=srcTxt(x.sources);
  if(x.answer<0||warn.some(w=>/পড়া যায়নি|৪টি অপশন/.test(w)))on=on&&x.answer>=0&&x.options.filter(Boolean).length>=2;
  if(!subject)warn.push('বিষয় বোঝা যায়নি — লেখো');const it={on,subject,chapter:canonCh(subject,x.chapter),chapter_no:x.chapter_no||null,q:x.q,options:x.options,answer:x.answer,exp:x.exp,srcText:x.srcText,warn,file:meta.file,page:meta.page,pk:meta.pk||null,box:x.figure_box||null,aiBox:x.figure_box||null,figure:null,figUrl:null,url:null};ST.items.push(it);added.push(it)});return added}
async function runFiles(files,o){if(ST.running)return;ST.running=true;ST.stop=false;const go=$('#bpgo'),st=$('#bpst');if(go)go.disabled=true;if(st)st.style.display='';
 try{const plans=[];for(const f of files){status('ফাইল খোলা হচ্ছে: '+f.name);plans.push(await(window.__bpPlan||plan)(f,files.length===1?o.range:''))}
  const all=plans.flatMap(p=>p.pages.map(pg=>({p,pg}))).slice(0,100),def={subject:o.subject,src:o.src};let done=0,fails=[];
  // একাধিক পেজ এক রিকোয়েস্টে (free tier এ রিকোয়েস্ট-সংখ্যাই limit, তাই পেজ-সংখ্যা নয়) + চাইলে একসাথে কয়েকটি রিকোয়েস্ট
  const B=Math.max(1,Math.min(4,+(o.batch||2))),conc=Math.max(1,Math.min(4,+(o.conc||1)));
  const groups=[];for(const it of all){const g=groups[groups.length-1];if(g&&g.p===it.p&&g.pgs.length<B)g.pgs.push(it.pg);else groups.push({p:it.p,pgs:[it.pg]})}
  const res=new Array(groups.length);let next=0,flush=0,chain=Promise.resolve(),fatal=false;
  // মোট সাইজ বেশি হলে (Vercel ৪.৫MB সীমা) গ্রুপ ভেঙে পাঠায়
  async function sendGroup(p,pgs,imgs){const tot=imgs.reduce((x,y)=>x+y.length,0);if(imgs.length>1&&tot>3.9e6){const h=imgs.length>>1;return(await sendGroup(p,pgs.slice(0,h),imgs.slice(0,h))).concat(await sendGroup(p,pgs.slice(h),imgs.slice(h)))}
   const d=await call(imgs,o.solve,o);return[{d,imgs,pgs,p}]}
  const flushReady=()=>{chain=chain.then(async()=>{while(flush<groups.length&&res[flush]){const r=res[flush];flush++;
    if(r.err!==undefined){if(r.err)fails.push(r.err);continue}
    for(const part of r.parts){const{d,imgs,pgs,p}=part;
     for(let k=0;k<pgs.length;k++){const qs=d.questions.filter(x=>(x.p||1)===k+1||(pgs.length===1));if(!qs.length)continue;const pk=p.name+'|'+pgs[k];
      const added=addItems(qs,{file:p.name,page:pgs[k],pk},def);
      for(const it of added)if(it.box){try{it.figure=await(window.__bpCrop||cropBox)(imgs[k],it.box);it.figUrl=blobUrl(it.figure)}catch(e){it.warn.push('ছবি কাটা যায়নি — নিজে যোগ করো')}}}
     // p ঠিকমতো না দিলে (১..N এর বাইরে) প্রথম পেজে ধরা হয়
     const stray=d.questions.filter(x=>pgs.length>1&&!((x.p||1)>=1&&(x.p||1)<=pgs.length));if(stray.length){const added=addItems(stray,{file:p.name,page:pgs[0],pk:p.name+'|'+pgs[0]},def);added.forEach(it=>it.warn.push('পেজ নিশ্চিত নয়'))}}
    render()}}).catch(()=>{});return chain};
  const worker=async()=>{while(!ST.stop&&!fatal){const idx=next++;if(idx>=groups.length)return;const{p,pgs}=groups[idx],lbl=p.name+' · পেজ '+pgs.join(',');status('পড়া হচ্ছে ('+(done+1)+'-'+(done+pgs.length)+'/'+all.length+'): '+lbl);
    try{const imgs=[];for(const pg of pgs){const img=await p.get(pg);PAGES.set(p.name+'|'+pg,blobUrl(img));imgs.push(img)}res[idx]={parts:await sendGroup(p,pgs,imgs)}}
    catch(e){if(/key|সেট করা নেই|free limit শেষ/.test(e.message)){fatal=true;res[idx]={err:e.message}}else res[idx]={err:lbl+': '+e.message}}
    done+=pgs.length;const bb=$('#bpb');if(bb)bb.style.width=Math.round(done/all.length*100)+'%';flushReady()}};
  await Promise.all(Array.from({length:Math.min(conc,groups.length)},worker));
  for(let i=0;i<groups.length;i++)if(!res[i])res[i]={err:null};
  await flushReady();await chain;
  status((ST.stop?'⏹ থামানো হয়েছে — ':(!ST.items.length&&fails.length?'❌ কিছুই পড়া যায়নি — ':'✅ শেষ — '))+ST.items.length+'টি প্রশ্ন পাওয়া গেছে'+(fails.length?' · ⚠ '+fails.length+'টি পেজে সমস্যা: '+fails.slice(0,3).join(' | '):'')+'। নিচে যাচাই করে সেভ করো।')}
 catch(e){status('❌ '+e.message)}finally{ST.running=false;if(go)go.disabled=false;if(st)st.style.display='none';render()}}
function render(){const el=$('#bpr');if(!el)return;const n=ST.items.filter(x=>x.on).length,w=ST.items.filter(x=>x.warn.length).length;
 if(!ST.items.length){el.innerHTML='';return}
 el.innerHTML=`<div class="pqt"><b>${ST.items.length}টি প্রশ্ন</b> · সিলেক্ট ${n}টি · ⚠ ${w}টি যাচাই দরকার <span style="flex:1"></span><a href="#" onclick="bpAll(true);return false">সব সিলেক্ট</a> · <a href="#" onclick="bpAll(false);return false">সব বাদ</a> · <a href="#" onclick="bpAll('ok');return false">শুধু ⚠ ছাড়া</a></div>`+ST.items.map((x,i)=>`<div class="pqc${x.warn.length?' w':''}${x.on?'':' off'}"><div class="pqh"><label><input type="checkbox" ${x.on?'checked':''} onchange="bpSet(${i},'on',this.checked)"> <b>প্রশ্ন ${i+1}</b> <small>${esc(x.file)} · পেজ ${x.page}</small></label>${x.warn.map(m=>`<span class="pqw">⚠ ${esc(m)}</span>`).join('')}</div>
 <textarea class="in" rows="2" oninput="bpSet(${i},'q',this.value,1)">${esc(x.q)}</textarea>
 ${x.figure?`<div class="pqf"><img src="${x.figUrl||x.figure}" alt=""><div><button type="button" class="btn g" onclick="bpFig(${i})">✕ ছবি বাদ দাও</button></div></div>`:''}
 ${x.options.map((o,j)=>`<div class="pqo"><input type="radio" name="bpa${i}" ${x.answer===j?'checked':''} onchange="bpSet(${i},'answer',${j})" title="সঠিক উত্তর"><span>${BL[j]}</span><input class="in" value="${esc(o)}" oninput="bpOpt(${i},${j},this.value)"></div>`).join('')}
 <textarea class="in" rows="2" placeholder="ব্যাখ্যা (থাকলে)" oninput="bpSet(${i},'exp',this.value,1)">${esc(x.exp)}</textarea>
 <div class="pqr2"><input class="in" placeholder="কোথায় এসেছিল — DU 2021-22, RU 2019-20" value="${esc(x.srcText)}" oninput="bpSet(${i},'srcText',this.value,1)"><input class="in" placeholder="বিষয়" value="${esc(x.subject)}" oninput="bpSet(${i},'subject',this.value,1)"><input class="in" placeholder="অধ্যায়" value="${esc(x.chapter)}" oninput="bpSet(${i},'chapter',this.value,1)"></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap">${x.pk&&PAGES.get(x.pk)?`<button type="button" class="btn g" style="min-height:0;padding:5px 10px;font-size:12px" onclick="bpCrop(${i})">✂ ${x.figure?'ছবির জায়গা ঠিক করো':'পেজ থেকে ছবি কাটো'}</button>`:''}<label class="btn g" style="min-height:0;padding:5px 10px;font-size:12px;cursor:pointer">🖼 ${x.figure?'নিজের ছবি দাও':'ফাইল থেকে ছবি যোগ করো'}<input type="file" accept="image/*" hidden onchange="bpFigFile(${i},this)"></label></div></div>`).join('')}
window.bpSet=(i,k,val,quiet)=>{const x=ST.items[i];if(!x)return;x[k]=val;if(k==='answer'||k==='on'){if(k==='answer'){x.warn=x.warn.filter(m=>!/উত্তর পাওয়া যায়নি/.test(m));if(!x.warn.some(m=>/আগে থেকে আছে/.test(m)))x.on=true}render()}else if(!quiet)render()};
window.bpFig=i=>{const x=ST.items[i];if(!x)return;x.figure=null;x.figUrl=null;x.url=null;render()};
window.bpFigFile=async(i,inp)=>{const x=ST.items[i],f=inp.files&&inp.files[0];if(!x||!f)return;try{x.figure=await imgToJpeg(f);x.figUrl=blobUrl(x.figure);x.url=null;x.warn=x.warn.filter(m=>!/ছবি/.test(m));render()}catch(e){toast(e.message)}};

// ---- ✂ হাতে ছবি কাটা: পেজের ছবির উপর টেনে অংশ বাছাই (AI এর box আগে থেকে বসানো থাকে) ----
async function applyBox(i,box){const x=ST.items[i],u=x&&PAGES.get(x.pk);if(!u)return false;x.figure=await(window.__bpCrop||cropBox)(u,box);x.figUrl=blobUrl(x.figure);x.box=box;x.url=null;x.warn=x.warn.filter(m=>!/ছবি|চিত্র/.test(m));render();return true}
window.bpCrop=i=>{const x=ST.items[i],u=x&&PAGES.get(x.pk);if(!u)return toast('এই প্রশ্নের পেজ পাওয়া যায়নি');let box=x.box?x.box.slice():null,drag=null;
 const ov=document.createElement('div');ov.id='crov';ov.style.cssText='position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.88);display:flex;flex-direction:column;align-items:center;padding:10px;gap:8px';
 ov.innerHTML='<div style="color:#fff;font-size:14px;text-align:center">ছবির অংশটুকু টেনে বাছাই করো (প্রশ্নের লেখা বাদ দিয়ে শুধু চিত্র/গ্রাফ/টেবিল)</div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button type="button" class="btn" id="crok">✔ কেটে বসাও</button><button type="button" class="btn g" id="crai">↺ AI-র জায়গা</button><button type="button" class="btn g" id="crx">✕ বাতিল</button></div><div style="flex:1;min-height:0;overflow:auto;max-width:100%"><div id="crw" style="position:relative;display:inline-block;touch-action:none;cursor:crosshair"><img id="crimg" src="'+u+'" draggable="false" style="display:block;max-width:100%;user-select:none;-webkit-user-drag:none"><div id="crsel" style="position:absolute;border:2px dashed #22c55e;background:rgba(34,197,94,.18);display:none;pointer-events:none"></div></div></div>';
 document.body.appendChild(ov);const img=ov.querySelector('#crimg'),sel=ov.querySelector('#crsel'),wrap=ov.querySelector('#crw');
 const draw=()=>{if(!box){sel.style.display='none';return}sel.style.display='block';sel.style.top=box[0]/10+'%';sel.style.left=box[1]/10+'%';sel.style.height=(box[2]-box[0])/10+'%';sel.style.width=(box[3]-box[1])/10+'%'};
 const pt=e=>{const r=img.getBoundingClientRect();return[Math.max(0,Math.min(1000,Math.round((e.clientY-r.top)/(r.height||1)*1000))),Math.max(0,Math.min(1000,Math.round((e.clientX-r.left)/(r.width||1)*1000)))]};
 wrap.addEventListener('pointerdown',e=>{e.preventDefault();drag=pt(e);box=[drag[0],drag[1],drag[0],drag[1]];try{wrap.setPointerCapture(e.pointerId)}catch(_){}draw()});
 wrap.addEventListener('pointermove',e=>{if(!drag)return;const p=pt(e);box=[Math.min(drag[0],p[0]),Math.min(drag[1],p[1]),Math.max(drag[0],p[0]),Math.max(drag[1],p[1])];draw()});
 const end=()=>{drag=null};wrap.addEventListener('pointerup',end);wrap.addEventListener('pointercancel',end);
 ov.querySelector('#crx').onclick=()=>ov.remove();
 ov.querySelector('#crai').onclick=()=>{box=x.aiBox?x.aiBox.slice():null;draw()};
 ov.querySelector('#crok').onclick=async()=>{if(!box||box[2]-box[0]<15||box[3]-box[1]<15)return toast('আগে ছবির অংশ টেনে বাছাই করো');try{await applyBox(i,box);ov.remove()}catch(e){toast('ছবি কাটা যায়নি: '+e.message)}};
 draw()};
window.bpOpt=(i,j,val)=>{const x=ST.items[i];if(x)x.options[j]=val};
window.bpAll=m=>{ST.items.forEach(x=>{x.on=m==='ok'?!x.warn.length:!!m});render()};
window.bpStop=()=>{ST.stop=true;status('থামানো হচ্ছে…')};
window.bpStart=()=>{const files=[...($('#bpf').files||[])],subject=v('bp2');if(!files.length)return toast('PDF বা ছবি বাছাই করো');
 let src='';try{const l=srcGet('bp');srcCheck(l);src=srcTxt(l)}catch(e){return toast(e.message)}
 runFiles(files,{subject,chapter:v('bp3'),subjects:(window._qm&&window._qm.subjects)||[],chapters:(window._qm&&window._qm.chapters)||{},categories:catGet('bp'),range:v('bprange'),solve:$('#bpsolve').checked,conc:+$('#bpconc').value,batch:+$('#bpbatch').value,src})};
// সেভ: সিলেক্ট করা প্রশ্নগুলো আগের bulk API তে (৩০টি করে)
async function save(){const items=ST.items.map((x,i)=>({x,i})).filter(y=>y.x.on);if(!items.length)throw new Error('কোনো প্রশ্ন সিলেক্ট করা নেই');const cats=catGet('bp'),rows=[];
 for(const{x,i}of items){if(!(x.answer>=0&&x.options[x.answer]))throw new Error('প্রশ্ন '+(i+1)+': সঠিক উত্তর বাছাই করো');if(x.options.filter(o=>String(o).trim()).length<2)throw new Error('প্রশ্ন '+(i+1)+': কমপক্ষে ২টি অপশন লাগবে');if(!String(x.q).trim())throw new Error('প্রশ্ন '+(i+1)+': প্রশ্ন খালি');if(!(String(x.subject||'').trim()||v('bp2')))throw new Error('প্রশ্ন '+(i+1)+': বিষয় লেখো (AI বুঝতে পারেনি)');
  const src=srcParse(x.srcText);try{srcCheck(src)}catch(e){throw new Error('প্রশ্ন '+(i+1)+': '+e.message)}
  rows.push({n:i+1,subject:String(x.subject||'').trim()||v('bp2'),chapter:x.chapter||v('bp3'),chapter_no:x.chapter&&x.chapter_no?x.chapter_no:undefined,sources:src,q:x.q,options:x.options,answer:x.answer,exp:x.exp,categories:cats,_x:x})}
 // কাটা চিত্রগুলো আগে আপলোড (একটাও ব্যর্থ হলে কিছুই সেভ হয় না)
 const up=rows.filter(r=>r._x.figure&&!r._x.url);for(let k=0;k<up.length;k++){status('🖼 ছবি আপলোড হচ্ছে ('+(k+1)+'/'+up.length+')…');const d=await api('questions/upload','POST',{dataUrl:up[k]._x.figure});if(!d||d.error||!d.url)throw new Error('ছবি আপলোড হয়নি: '+((d&&d.error)||'অজানা সমস্যা')+' — Cloudinary সেট আছে কি দেখো');up[k]._x.url=d.url}
 rows.forEach(r=>{if(r._x.url)r.image=r._x.url;delete r._x})
 window._lastCats=cats;let added=0;const bad=[];
 for(let i=0;i<rows.length;i+=30){const ch=rows.slice(i,i+30),d=must(await api('questions/bulk','POST',{rows:ch}));d.results.forEach(r=>r.ok?added++:bad.push('প্রশ্ন '+ch[r.i].n+': '+r.error))}
 toast(added+'টি প্রশ্ন যোগ হয়েছে'+(bad.length?', '+bad.length+'টি বাদ গেছে':''));if(bad.length)setTimeout(()=>alert('যে প্রশ্নগুলো যোগ হয়নি:\n\n'+bad.slice(0,25).join('\n')+(bad.length>25?'\n…আরও '+(bad.length-25)+'টি':'')),400)}
window.bulkPdf=async function(){const m=await api('questions/meta'),M=m&&m.subjects?m:{subjects:[],institutions:[],years:[],chapters:{}};window._qm=M;PAGES.forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});PAGES.clear();ST={items:[],stop:false,running:false};
 const cy=new Date().getFullYear(),yl=[...new Set([...M.years,...Array.from({length:cy-1998},(_,i)=>String(cy+1-i))])],dl=(id,L)=>`<datalist id="${id}">${L.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
 modal('📄 PDF / ছবি থেকে প্রশ্ন (AI পড়ে)',`<div class="fld"><label>১) ক্যাটাগরি — কোন শিক্ষার্থীদের জন্য? *</label>${catBox('bp',window._lastCats||[])}</div><div class="row2"><div class="fld"><label>২) বিষয় <small style="color:var(--dim)">(ঐচ্ছিক — ফাঁকা রাখলে AI নিজে বুঝে নেবে)</small></label><input class="in" id="bp2" list="bdl1" autocomplete="off" placeholder="ফাঁকা = অটো-ডিটেক্ট"></div><div class="fld"><label>অধ্যায় <small style="color:var(--dim)">(ঐচ্ছিক — ফাঁকা = AI)</small></label><input class="in" id="bp3" list="bdl2" autocomplete="off" placeholder="অধ্যায়ের নাম"></div></div>
 <div class="fld"><label>প্রতিষ্ঠান + সাল (ঐচ্ছিক — শুধু যে প্রশ্নে PDF-এ উৎস লেখা নেই সেগুলোতে বসবে)</label>${srcBox('bp',[],M,yl)}</div>${dl('bdl1',M.subjects)}${dl('bdl2',[])}${dl('bdl3',M.institutions)}${dl('bdl4',yl)}
 <div class="fld"><label>৩) PDF বা ছবি (একাধিক ছবি দেওয়া যাবে)</label><input type="file" id="bpf" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" multiple></div>
 <div class="row2"><div class="fld"><label>পেজ (শুধু ১টি PDF হলে; ফাঁকা = সব)</label><input class="in" id="bprange" placeholder="যেমন: 1-5, 8, 10-12"></div><div class="fld"><label>&nbsp;</label><label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="bpsolve"> উত্তর না থাকলে AI বের করুক (⚠ যাচাই করো)</label></div></div>
 <div style="display:flex;gap:8px;align-items:center;margin:4px 0 10px"><button class="btn" id="bpgo" onclick="bpStart()">🔍 পড়া শুরু করো</button><button class="btn g" id="bpst" style="display:none" onclick="bpStop()">⏹ থামাও</button><select id="bpbatch" class="in" style="width:auto;min-height:0" title="এক রিকোয়েস্টে কয়টি পেজ — বেশি = free quota কম খরচ"><option value="1">১ পেজ/রিকোয়েস্ট</option><option value="2" selected>২ পেজ/রিকোয়েস্ট</option><option value="3">৩ পেজ/রিকোয়েস্ট</option><option value="4">৪ পেজ/রিকোয়েস্ট</option></select><select id="bpconc" class="in" style="width:auto;min-height:0" title="একসাথে কয়টি পেজ AI তে যাবে"><option value="1" selected>১টি একসাথে</option><option value="2">২টি একসাথে</option><option value="3">৩টি একসাথে</option><option value="4">৪টি একসাথে</option></select><span id="bps" style="font-size:13px;opacity:.85"></span></div>
 <div style="height:6px;background:#1c2b23;border-radius:6px;margin-bottom:12px"><div id="bpb" style="height:6px;width:0;background:#22c55e;border-radius:6px;transition:width .3s"></div></div>
 <div id="bpr"></div>
 <div style="font-size:12px;opacity:.75;line-height:1.7">• প্রতিটি পেজ ছবি হয়ে AI-র কাছে যায় (বাংলা PDF থেকে text copy করলে প্রায়ই ভাঙা আসে, তাই ছবি পড়া নিরাপদ)। ২০ পেজে ১–৩ মিনিট লাগতে পারে ।<br>• PDF/ছবিতে <b>দেওয়া উত্তর, ব্যাখ্যা ও উৎস (DU 2021-22)</b> যেমন আছে তেমন নেওয়া হয়; না থাকলে ফাঁকা থাকে — AI বানিয়ে লেখে না।<br>• প্রশ্নে চিত্র/ডায়াগ্রাম/টেবিল থাকলে সেটি পেজ থেকে কেটে প্রশ্নের সাথে বসানো হয় (Cloudinary সেট থাকতে হবে); ভুল হলে ✕ দিয়ে বাদ বা 🖼 দিয়ে নিজের ছবি দাও।<br>• গণিত/বিজ্ঞানের চিহ্ন Unicode-এ আসে: x², H₂SO₄, √(a+b), A⃗, θ, ≤।<br>• সেভের আগে প্রতিটি কার্ড এডিট করা যায়। ⚠ চিহ্নিতগুলো ভালো করে দেখো। যেগুলো আগে থেকে আছে সেগুলো অটো বাদ।</div>`,save);
 const md=$('#mdl .modal');if(md)md.style.maxWidth='880px'};
window.__bp={render,runFiles,plan,pickPages,addItems,cropBox,applyBox,get ST(){return ST},get PAGES(){return PAGES}};
})();
