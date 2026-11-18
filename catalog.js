// ক্যাটাগরি (Class 6-8 / SSC / HSC / Admission / BCS), বিষয়-পত্র (প্রথম/দ্বিতীয়) ও সাজানোর নিয়ম — server এর সব জায়গায় একই
const CATS=['class6','class7','class8','ssc_science','ssc_arts','ssc_commerce','hsc_science','hsc_arts','hsc_commerce','adm_medical','adm_varsity','adm_varsity_arts','adm_varsity_commerce','adm_engineering','adm_nursing','bcs'];
const BN='০১২৩৪৫৬৭৮৯',dig=s=>String(s==null?'':s).replace(/[০-৯]/g,c=>BN.indexOf(c));
const csv=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean);
// body থেকে categories[] (বা পুরোনো category) → "a,b" (শুধু বৈধ ক্যাটাগরি). ফাঁকা = সবার জন্য
const catStr=b=>[...new Set((Array.isArray(b&&b.categories)?b.categories:csv(b&&b.category)).map(x=>String(x).trim()).filter(x=>CATS.includes(x)))].join(',');
// ?category=hsc_science → "(category='' OR FIND_IN_SET(?,category))" (ফাঁকা = সবার জন্য, তাই সবাই দেখে)
const catWhere=(q,col='category')=>{const c=String(q&&q.query&&q.query.category||'');return CATS.includes(c)?{sql:`(${col}='' OR FIND_IN_SET(?,${col}))`,args:[c]}:null};
const visible=(row,cat)=>!cat||!CATS.includes(cat)||!row.category||csv(row.category).includes(cat);
const withCats=x=>({...x,categories:csv(x.category)});
// পুরোনো শিক্ষার্থী (category ফাঁকা) এর ক্যাটাগরি অন্য তথ্য থেকে বের করা
function deriveCat(u){if(!u)return '';if(u.category)return u.category;const e=String(u.exam_type||'').toLowerCase(),cn=String(u.class_name||''),dep=String(u.department||'').toLowerCase();
 if(e==='class68'){const m=dig(cn).match(/[6-8]/);return m?'class'+m[0]:''}
 if(e==='ssc')return['science','arts','commerce'].includes(dep)?'ssc_'+dep:'';
 if(e==='hsc'){if(/admission|ভর্তি/i.test(cn)){if(dep==='arts')return 'adm_varsity_arts';if(dep==='commerce')return 'adm_varsity_commerce';if(/মেডিকেল|medical/i.test(cn))return 'adm_medical';if(/ইঞ্জিনিয়ার|engineer/i.test(cn))return 'adm_engineering';if(/নার্সিং|nursing/i.test(cn))return 'adm_nursing';return 'adm_varsity'}return['science','arts','commerce'].includes(dep)?'hsc_'+dep:''}
 if(e==='bcs')return 'bcs';return ''}
// ---- বিষয় ও পত্র ----
const P1='(?:প্রথম|১ম|1st|first)\\s*(?:পত্র|paper)?|(?:পত্র|paper)\\s*[-:]?\\s*[১1](?![০-৯\\d])',P2='(?:দ্বিতীয়|২য়|2nd|second)\\s*(?:পত্র|paper)?|(?:পত্র|paper)\\s*[-:]?\\s*[২2](?![০-৯\\d])';
const paperOf=s=>{s=String(s||'');return new RegExp(P1,'i').test(s)?1:new RegExp(P2,'i').test(s)?2:0};
const baseOf=s=>String(s||'').replace(new RegExp('[\\(\\[]?\\s*(?:'+P1+'|'+P2+')\\s*[\\)\\]]?','gi'),' ').replace(/\s+/g,' ').trim();
// "জীববিজ্ঞান ১ম পত্র" / "Biology 1st paper" → "জীববিজ্ঞান প্রথম পত্র"
function normSubject(s){s=String(s||'').replace(/\s+/g,' ').trim();if(!s)return '';const p=paperOf(s);if(!p)return s;const b=baseOf(s);return b?b+(p===1?' প্রথম পত্র':' দ্বিতীয় পত্র'):s}
const ORDER=['বাংলা','ইংরেজি','english','গণিত','math','পদার্থ','রসায়ন','জীব','তথ্য','ict','বিজ্ঞান','বাংলাদেশ','ধর্ম','হিসাব','ফিন্যান্স','ব্যবসায়','অর্থনীতি','ভূগোল','ইতিহাস','পৌরনীতি','যুক্তিবিদ্যা','সমাজ','সাধারণ জ্ঞান','সাধারণ বিজ্ঞান','মানসিক দক্ষতা','কম্পিউটার'];
const rankOf=s=>{const b=baseOf(s).toLowerCase();const i=ORDER.findIndex(k=>b.includes(k));return i<0?999:i};
const cmp=(a,b)=>String(a).localeCompare(String(b),'bn');
const sortSubjects=l=>[...l].sort((a,b)=>rankOf(a)-rankOf(b)||cmp(baseOf(a),baseOf(b))||paperOf(a)-paperOf(b)||cmp(a,b));
// অধ্যায়: নম্বর থাকলে (১., অধ্যায় ২) নম্বর অনুযায়ী, নইলে বাংলা বর্ণানুক্রমে; "অন্যান্য" সবার শেষে
const chapNo=c=>{const m=dig(c).match(/^\s*(?:অধ্যায়|chapter|ch\.?|unit|পাঠ)?\s*[:\-–.]?\s*(\d{1,2})(?!\d)/i);return m?+m[1]:null};
// ord = {অধ্যায়ের নাম: বইয়ের অধ্যায় নম্বর} (AI আপলোডের সময় জমা হয়); না থাকলে নামের শুরুর নম্বর
const sortChapters=(l,ord)=>[...l].sort((a,b)=>{const oa=a==='অন্যান্য'?1:0,ob=b==='অন্যান্য'?1:0;if(oa!==ob)return oa-ob;const gn=c=>ord&&Number.isFinite(+ord[c])&&+ord[c]>0?+ord[c]:chapNo(c),na=gn(a),nb=gn(b);if(na!==null&&nb!==null&&na!==nb)return na-nb;if((na===null)!==(nb===null))return na===null?1:-1;return cmp(a,b)});

// ---- প্রশ্নের উৎস পরিষ্কার: "JU (A), Set-B. 2020-21" কমা দিয়ে ভাঙলে "Set-B." আলাদা প্রতিষ্ঠান হয়ে যেত। ----
// এখন Set / Shift (আর RU এর Venus-1 জাতীয় সেট-নাম) আলাদা প্রতিষ্ঠান না — আগের প্রতিষ্ঠানের (JU / CU / RU ...) ভেতরেই ঢুকে যায়, সাল সহ।
// সেট/শিফট আপাতত কোথাও দেখানো হয় না। DB তে raw তথ্য যেমন ছিল তেমনই থাকে (পরে দেখাতে চাইলে হারাবে না) — শুধু API এর আউটপুট পরিষ্কার হয়।
const PLANET='venus|jupit[ae]r|neptune|uranus|saturn|mars|mercury|pluto|earth';
const SET_TOK=new RegExp('^\\s*(?:(?:set|shift)\\b|(?:'+PLANET+')\\s*-?\\s*\\d*\\W*$)','i');
const SET_SUF=new RegExp('[\\s,\\-]*(?:\\b(?:set|shift)[\\s-]*[\\w\\/]+|[\\s-](?:'+PLANET+')[\\s-]*\\d+)\\W*$','i');
// ইউনিট (A / B / C / ক / খ ...) ও Set/Shift আলাদা প্রতিষ্ঠান না: "JUST (A)", "JUST (B)", "JUST C", "DU A Unit", "RU Unit-B", "CU (খ ইউনিট)" সবই এক প্রতিষ্ঠান (JUST / DU / RU / CU) — শুধু প্রতিষ্ঠানের নাম থাকে, সালে ক্লিক করলেই পরীক্ষা
const UL='[A-Ha-hক-ঘ]',UNIT_SUF=[
 new RegExp('\\s*[\\(\\[]\\s*(?:unit|ইউনিট)?[\\s:\\-–—]*'+UL+'(?:\\s*[-:]?\\s*(?:unit|ইউনিট))?\\s*[\\)\\]]\\s*\\.?\\s*$','i'),
 new RegExp('[\\s,\\-–—]+(?:unit|ইউনিট)[\\s:\\-–—]*'+UL+'\\s*\\.?\\s*$','i'),
 new RegExp('[\\s,\\-–—]+'+UL+'[\\s\\-–—]*(?:unit|ইউনিট)\\s*\\.?\\s*$','i'),
 /[\s,\-–—]+[A-H]\s*\.?\s*$/
];
const stripUnit=s=>{let t=s;for(let n=0;n<3;n++){let c=false;for(const re of UNIT_SUF){const u=t.replace(re,'').replace(/[\s,\-–—]+$/,'').trim();if(u.length>=2&&u!==t){t=u;c=true}}if(!c)break}return t};
// শুধু ইউনিট-অক্ষর (\"(A)\", \"B\", \"Unit-C\", \"(খ ইউনিট)\") নিজে কোনো প্রতিষ্ঠান না — আগের প্রতিষ্ঠানের ভেতরেই ঢুকে যায়
const UNIT_TOK=new RegExp('^\\s*[\\(\\[]?\\s*(?:(?:unit|ইউনিট)[\\s:\\-–—]*)?'+UL+'(?:[\\s\\-–—]*(?:unit|ইউনিট))?\\s*[\\)\\]]?\\s*\\.?\\s*$','i');
const UNI=['MAT','DAT','DU','JU','RU','CU','KU','IU','JnU','BU','CoU','SUST','JUST','BSMRSTU','BRUR','JKKNIU','MBSTU','HSTU','GST','NSTU','PSTU','PUST','BAU','BRU','NU','BUET','BUTEX','CUET','DUET','KUET','RUET','AFMC','BSMMU'];
const UNI_RE=new RegExp('^[\\[\\(\\s]*('+UNI.join('|')+')(?![A-Za-z])','i'),UNI_MAP=Object.fromEntries(UNI.map(u=>[u.toLowerCase(),u])),BN_UNI={'রাবি':'RU','ঢাবি':'DU','জাবি':'JU','চবি':'CU','ইবি':'IU','জবি':'JnU','কুবি':'CoU','গুচ্ছ':'GST'};
const uniOf=s=>{s=String(s||'');let m=s.match(UNI_RE);if(m)return UNI_MAP[m[1].toLowerCase()];m=s.replace(/^[\[\(\s]+/,'').match(/^(রাবি|ঢাবি|জাবি|চবি|ইবি|জবি|কুবি|গুচ্ছ)/);return m?BN_UNI[m[1]]:''};
// কমা দিয়ে ভাঙা টুকরো ("(A)", "Even):", "ঢাকা]", "]") নিজে প্রতিষ্ঠান না — আগের প্রতিষ্ঠানের ভেতরে ঢোকে
// শুধু যতিচিহ্ন/চিহ্ন/ফাঁকা হলেই 'টুকরো' — আগে \W ছিল, যা বাংলা অক্ষরকেও 'শব্দ নয়' ধরত, ফলে শুধু-বাংলা প্রতিষ্ঠান (যেমন "অনুশীলনী - কবীর স্যার") মুছে যেত
const FRAG=s=>/^[\s\p{P}\p{S}_]*$/u.test(s)||/^\s*\(/.test(s)||((s.match(/\)/g)||[]).length>(s.match(/\(/g)||[]).length)||((s.match(/\]/g)||[]).length>(s.match(/\[/g)||[]).length);
const balance=s=>{const o=(s.match(/\(/g)||[]).length,c=(s.match(/\)/g)||[]).length;return o>c?s+')'.repeat(o-c):s};
const ikey=s=>String(s||'').toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g,'');
function cleanSrc(list){const out=[];let last=null;
 for(const p of (list||[])){let i=String(p&&p.i||'').trim(),y=String(p&&p.y||'').trim();
  if(i&&SET_TOK.test(i)&&last){if(y&&!last.y)last.y=y;last.i=balance(last.i);continue}
  if(i&&UNIT_TOK.test(i)){if(last){if(y&&!last.y)last.y=y;else if(y&&y!==last.y){last={i:last.i,y};out.push(last)}last.i=balance(last.i);continue}if(!y)continue;i=''}
  // বিশ্ববিদ্যালয়/ভর্তি পরীক্ষা (DU, RU, CU, JU ... MAT, DAT): ইউনিট/বিভাগ/সেট/শিফট যা-ই থাকুক সব একটাই প্রতিষ্ঠান — "CU (A2)", "CU (B2-B8)", "RU History", "RU. Moderna", "[রাবি বি ইউনিট" সবই → RU/CU ইত্যাদি
  if(i){i=i.replace(/^[\[\s]+/,'');const u=uniOf(i);if(u)i=u;
   else if(i&&FRAG(i)){if(last){if(y&&!last.y)last.y=y;else if(y&&y!==last.y){last={i:last.i,y};out.push(last)}continue}if(!y)continue;i=''}}
  if(i&&!uniOf(i)){const j=i.replace(SET_SUF,'').replace(/[\s,\-]+$/,'').trim();if(j)i=stripUnit(j)}
  last={i,y};out.push(last)}
 const seen=new Set();return out.filter(o=>{const k=ikey(o.i)+'|'+o.y;if(seen.has(k))return false;seen.add(k);return true})}
module.exports={cleanSrc,CATS,csv,catStr,catWhere,visible,withCats,deriveCat,paperOf,baseOf,normSubject,sortSubjects,sortChapters,chapNo,dig};
