// ফলাফল: পরীক্ষা বেছে নিলে শুধু  র‍্যাঙ্ক · নাম · ID · স্কোর  (প্রতিজনের সেরা চেষ্টা)  + সুন্দর Excel ডাউনলোড
(()=>{
const FONT='Nirmala UI',EXJS='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
const num=x=>x==null||x===''||isNaN(+x)?0:+x;
const marksOf=r=>r.marks!=null?num(r.marks):(r.correct!=null?num(r.correct):num(r.score));
const pf=r=>'PF'+String(r.pf_no||0).padStart(5,'0');
const exKey=r=>String(r.exam_id||r.exam||'');
const tm=r=>r.time_sec==null?1e9:num(r.time_sec);
const fmtT=s=>{if(s==null||s===''||isNaN(+s))return '—';s=Math.round(+s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),c=s%60;return h?h+' ঘ '+m+' মি':m+' মি '+c+' সে'}; // কে কত সময়ে পরীক্ষা দিল
// পরীক্ষা অনুযায়ী গ্রুপ → প্রতিজনের সেরা চেষ্টা → র‍্যাঙ্ক (নম্বর সমান হলে কম সময় আগে; নম্বর+সময় সমান হলে একই র‍্যাঙ্ক)
function rankAll(rows){const ex=new Map();rows.forEach(r=>{const k=exKey(r);(ex.get(k)||ex.set(k,{key:k,title:r.exam||'পরীক্ষা',rows:[]}).get(k)).rows.push(r)});
 return[...ex.values()].map(g=>{const best=new Map();g.rows.forEach(r=>{const c=best.get(r.uid);if(!c||marksOf(r)>marksOf(c)||(marksOf(r)===marksOf(c)&&tm(r)<tm(c)))best.set(r.uid,r)});
  const list=[...best.values()].sort((a,b)=>marksOf(b)-marksOf(a)||tm(a)-tm(b));let rk=0,prev=null;
  g.list=list.map((r,i)=>{const k=marksOf(r)+'|'+r.time_sec;if(k!==prev){rk=i+1;prev=k}return{rank:rk,name:r.name||'',id:pf(r),score:marksOf(r),total:num(r.total),tt:fmtT(r.time_sec)}});return g})}
const loadScript=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('load failed'));document.head.appendChild(s)});
function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}

function buildWorkbook(groups,ExcelJS){
 const wb=new ExcelJS.Workbook();wb.creator='Paraffin';wb.created=new Date();
 const thin={style:'thin',color:{argb:'FFD1D5DB'}},bd={top:thin,left:thin,bottom:thin,right:thin},fill=a=>({type:'pattern',pattern:'solid',fgColor:{argb:a}}),medal=['FFFDE68A','FFE5E7EB','FFFED7AA'];
 const now=new Date().toLocaleString('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'}),used=new Set();
 groups.forEach((g,gi)=>{let nm=String(g.title).replace(/[\\\/\?\*\[\]:]/g,' ').trim().slice(0,28)||('পরীক্ষা '+(gi+1)),b=nm,n=2;while(used.has(nm.toLowerCase()))nm=b.slice(0,26)+' '+(n++);used.add(nm.toLowerCase());
  const ws=wb.addWorksheet(nm,{views:[{state:'frozen',ySplit:3,showGridLines:false}],pageSetup:{orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0}});
  ws.columns=[{width:10},{width:36},{width:15},{width:16},{width:18}];
  ws.mergeCells(1,1,1,5);const t=ws.getCell(1,1);t.value='🏆 '+g.title;t.font={name:FONT,size:16,bold:true,color:{argb:'FFFFFFFF'}};t.fill=fill('FF0B3D2E');t.alignment={vertical:'middle',horizontal:'left',indent:1};ws.getRow(1).height=32;
  const tot=[...new Set(g.list.map(x=>x.total))];
  ws.mergeCells(2,1,2,5);const s=ws.getCell(2,1);s.value='অংশগ্রহণকারী: '+g.list.length+' জন'+(tot.length===1?'  ·  পূর্ণ নম্বর: '+tot[0]:'')+'  ·  তৈরি: '+now;s.font={name:FONT,size:10,italic:true,color:{argb:'FF6B7280'}};s.alignment={vertical:'middle',indent:1};ws.getRow(2).height=20;
  const h=ws.getRow(3);h.height=28;['র‍্যাঙ্ক','নাম','ID','স্কোর','সময় লেগেছে'].forEach((x,i)=>{const c=h.getCell(i+1);c.value=x;c.font={name:FONT,bold:true,size:12,color:{argb:'FFFFFFFF'}};c.fill=fill('FF16A34A');c.alignment={vertical:'middle',horizontal:i===1?'left':'center',indent:i===1?1:0};c.border=bd});
  g.list.forEach((x,i)=>{const row=ws.addRow([x.rank,x.name,x.id,x.score,x.tt]);row.height=22;
   for(let c=1;c<=5;c++){const cell=row.getCell(c);cell.font={name:FONT,size:12,bold:c===1||c===4&&x.rank<=3};cell.border=bd;cell.alignment={vertical:'middle',horizontal:c===2?'left':'center',indent:c===2?1:0};if(i%2)cell.fill=fill('FFF3F8F5');if(c===4)cell.numFmt='0.##'}
   if(x.rank<=3){row.getCell(1).fill=fill(medal[x.rank-1]);row.getCell(4).fill=fill(medal[x.rank-1])}});
  if(g.list.length)ws.autoFilter={from:{row:3,column:1},to:{row:3+g.list.length,column:5}}});
 return wb}

function csvFallback(g){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';save(new Blob(['\ufeff'+[['র‍্যাঙ্ক','নাম','ID','স্কোর','সময় লেগেছে'].map(q).join(','),...g.list.map(x=>[x.rank,x.name,x.id,x.score,x.tt].map(q).join(','))].join('\r\n')],{type:'text/csv;charset=utf-8'}),'Paraffin_Result_'+new Date().toISOString().slice(0,10)+'.csv')}

async function dl(groups,fname){if(!groups.length||!groups.some(g=>g.list.length))return toast('ডাউনলোড করার মতো ফলাফল নেই');toast('Excel তৈরি হচ্ছে…');
 try{if(!window.ExcelJS)await loadScript(EXJS)}catch(e){toast('Excel লাইব্রেরি লোড হয়নি — CSV নামছে');return csvFallback(groups[0])}
 try{const buf=await buildWorkbook(groups,window.ExcelJS).xlsx.writeBuffer();save(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),fname+'_'+new Date().toISOString().slice(0,10)+'.xlsx');toast('✅ Excel ডাউনলোড হয়েছে')}
 catch(e){console.error(e);toast('Excel তৈরি হয়নি — CSV নামছে');csvFallback(groups[0])}}
window.exportResults=()=>{const g=(window._rg||[]).find(x=>x.key===String(window._rx));if(g)dl([g],'Paraffin_Result_'+(/^\d+$/.test(g.key)?'exam'+g.key:'exam'))};
window.exportResultsAll=()=>dl(window._rg||[],'Paraffin_Result_all_exams');
window.resultExam=v=>{window._rx=String(v);FILTER='';view()};

// ---- লাইভ আপডেট: ফলাফল পাতা খোলা থাকলে প্রতি ১০ সেকেন্ডে নতুন জমা হওয়া ফল নিজে থেকে দেখায় (রিফ্রেশ লাগে না) ----
let SIG=null;
const paintLive=a=>{const el=document.getElementById('lvstat');if(el)el.innerHTML='<span style="color:#dc2626">●</span> লাইভ আপডেট চালু'+(a?' · <b>'+a+'</b> জন এখন পরীক্ষা দিচ্ছে':'')};
async function pollResults(){if(V!=='results'||document.hidden||!T||window._rpBusy)return;window._rpBusy=1;
 try{const d=await api('admin/results/sig');if(!d||d.error)return;paintLive(d.active);const sig=d.n+'-'+d.m;
  if(SIG!==null&&sig!==SIG){const a=document.activeElement;if(a&&a.classList&&a.classList.contains('search')&&a.value)return; // সার্চে টাইপ করছে — বিরক্ত করব না
   await VIEWS.results();toast('🔄 নতুন ফলাফল এসেছে')}}finally{window._rpBusy=0}}
if(!window._rpTimer){window._rpTimer=setInterval(pollResults,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollResults()})}
window.refreshResults=async()=>{toast('রিফ্রেশ হচ্ছে…');await VIEWS.results()};
VIEWS.results=async()=>{const[l,sg]=await Promise.all([api('admin/results'),api('admin/results/sig')]);if(l&&l.error)throw new Error(l.error);SIG=sg&&!sg.error?sg.n+'-'+sg.m:null;
 const G=window._rg=rankAll(Array.isArray(l)?l:[]);
 if(!G.length)return shell('ফলাফল','<div class="panel"><div class="empty">এখনো কোনো শিক্ষার্থী পরীক্ষা দেয়নি। কেউ পরীক্ষা শেষ করলেই এখানে র‍্যাঙ্কসহ দেখাবে।</div></div>');
 let g=G.find(x=>x.key===String(window._rx));if(!g){g=G[0];window._rx=g.key}
 const q=FILTER.toLowerCase(),f=g.list.filter(x=>!q||(x.name+x.id).toLowerCase().includes(q)),medal=['🥇','🥈','🥉'],tot=[...new Set(g.list.map(x=>x.total))];
 const rows=f.map(x=>`<tr><td style="text-align:center;font-weight:700">${x.rank<=3?medal[x.rank-1]+' ':''}${x.rank}</td><td><b>${esc(x.name)}</b></td><td>${esc(x.id)}</td><td style="text-align:center"><b>${x.score}</b> <span style="color:var(--dim)">/ ${x.total}</span></td><td style="text-align:center;white-space:nowrap">${x.tt}</td></tr>`);
 shell('ফলাফল',`<div class="panel"><h3 style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span>${esc(g.title)} <small style="color:var(--dim);font-weight:400">· ${g.list.length} জন${tot.length===1?' · পূর্ণ নম্বর '+tot[0]:''}</small></span><span style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select class="in" style="width:auto;min-height:0" onchange="resultExam(this.value)">${G.map(x=>`<option value="${esc(x.key)}" ${x.key===g.key?'selected':''}>${esc(x.title)} (${x.list.length})</option>`).join('')}</select><input class="in search" placeholder="নাম বা ID..." value="${esc(FILTER)}" oninput="FILTER=this.value;clearTimeout(window._t);window._t=setTimeout(view,300)"><button class="btn" onclick="exportResults()">📥 Excel</button><button class="btn sm" onclick="refreshResults()">🔄</button>${G.length>1?'<button class="btn sm" onclick="exportResultsAll()">📥 সব পরীক্ষা</button>':''}</span></h3>
 ${table(['র‍্যাঙ্ক','নাম','ID','স্কোর','সময় লেগেছে'],rows)}<p class="dim" style="margin-top:8px;font-size:13px">একজন একাধিকবার দিলে তার সেরা স্কোরটি ধরা হয় (নম্বর সমান হলে কম সময় আগে)।</p><p class="dim" id="lvstat" style="margin-top:4px;font-size:13px"><span style="color:#dc2626">●</span> লাইভ আপডেট চালু</p></div>`)};
window.__buildResultsWorkbook=buildWorkbook;window.__rankAll=rankAll;
})();
