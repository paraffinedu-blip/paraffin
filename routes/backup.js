// ডেটাবেস ব্যাকআপ (mysqldump ছাড়াই, সরাসরি Node থেকে .sql তৈরি) — admin panel থেকে ডাউনলোড + অটো ব্যাকআপ
const db=require('../db'),{escape,escapeId}=require('mysql2'),zlib=require('zlib'),{promisify}=require('util'),gzip=promisify(zlib.gzip);
const KEEP={auto:7,manual:5},MAXSTORE=12e6;
let ensured=false;
async function ensure(){if(ensured)return;
 await db.query('CREATE TABLE IF NOT EXISTS backups(id INT AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(10) NOT NULL DEFAULT \'auto\', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, tables_n INT, rows_n INT, raw_size INT, gz_size INT, data LONGBLOB, drive_id VARCHAR(90) NULL, drive_err VARCHAR(250) NULL) CHARACTER SET utf8mb4');
 for(const c of['drive_id VARCHAR(90) NULL','drive_err VARCHAR(250) NULL']){try{await db.query('ALTER TABLE backups ADD COLUMN '+c)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')console.error('backups alter',e.message)}}
 ensured=true}
// তারিখ/সময় কলাম স্ট্রিং হিসেবে (টাইমজোন গোলমাল এড়াতে), JSON ও স্ট্রিং
const tc=(f,next)=>{const t=f.type;if(t==='DATE'||t==='DATETIME'||t==='TIMESTAMP'||t==='NEWDATE'||t==='TIME'||t==='JSON')return f.string();return next()};
const lit=v=>v==null?'NULL':Buffer.isBuffer(v)?(v.length?"X'"+v.toString('hex')+"'":"''"):typeof v==='number'||typeof v==='bigint'?String(v):typeof v==='boolean'?(v?'1':'0'):escape(typeof v==='object'?JSON.stringify(v):String(v));
async function dump(){await ensure();
 const[tabs]=await db.query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'"),names=tabs.map(r=>Object.values(r)[0]).filter(n=>n!=='backups');
 const out=['-- Paraffin database backup','-- Created (UTC): '+new Date().toISOString(),'-- Tables: '+names.length,'','/*!40101 SET NAMES utf8mb4 */;','SET FOREIGN_KEY_CHECKS=0;',"SET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';",''];let rowsN=0;
 for(const n of names){const id=escapeId(n),[[c]]=await db.query('SHOW CREATE TABLE '+id);
  out.push('-- ----------------------------','-- Table: '+n,'-- ----------------------------','DROP TABLE IF EXISTS '+id+';',c['Create Table']+';','');
  for(let off=0;;){const[rows,fields]=await db.query({sql:'SELECT * FROM '+id+' LIMIT 500 OFFSET '+off,typeCast:tc});if(!rows.length)break;
   const cols=fields.map(f=>escapeId(f.name)).join(',');
   for(let i=0;i<rows.length;i+=100)out.push('INSERT INTO '+id+' ('+cols+') VALUES\n'+rows.slice(i,i+100).map(r=>'('+fields.map(f=>lit(r[f.name])).join(',')+')').join(',\n')+';');
   rowsN+=rows.length;off+=rows.length;if(rows.length<500)break}
  out.push('')}
 out.push('SET FOREIGN_KEY_CHECKS=1;','');return{sql:out.join('\n'),tables:names.length,rows:rowsN}}
// ---- Google Drive (আলাদা নিরাপদ কপি — ডেটাবেস মুছে গেলেও Drive-এ থাকবে) ----
const FOLDER='Paraffin Backups',DRIVE_KEEP=30;
const driveReady=()=>!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET&&process.env.GOOGLE_REFRESH_TOKEN);
let gTok=null,gExp=0,folderId=null;
async function gH(extra){if(!gTok||Date.now()>gExp){const x=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.GOOGLE_CLIENT_ID||'',client_secret:process.env.GOOGLE_CLIENT_SECRET||'',refresh_token:process.env.GOOGLE_REFRESH_TOKEN||'',grant_type:'refresh_token'})}).then(r=>r.json());if(!x.access_token)throw new Error('Google token: '+(x.error_description||x.error||'failed'));gTok=x.access_token;gExp=Date.now()+(x.expires_in||3600)*1000-60000}return{Authorization:'Bearer '+gTok,...(extra||{})}}
async function gj(url,opt){const r=await fetch(url,opt);const t=await r.text();let j={};try{j=JSON.parse(t)}catch(e){}if(!r.ok)throw new Error('Drive: '+((j.error&&(j.error.message||j.error))||r.status));return j}
async function folder(){if(folderId)return folderId;
 const q="name='"+FOLDER+"' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents",f=await gj('https://www.googleapis.com/drive/v3/files?fields=files(id)&q='+encodeURIComponent(q),{headers:await gH()});
 if(f.files&&f.files[0])return folderId=f.files[0].id;
 const c=await gj('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:await gH({'Content-Type':'application/json'}),body:JSON.stringify({name:FOLDER,mimeType:'application/vnd.google-apps.folder'})});return folderId=c.id}
async function driveUpload(name,buf){const fid=await folder();
 const s=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name',{method:'POST',headers:await gH({'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'application/gzip','X-Upload-Content-Length':String(buf.length)}),body:JSON.stringify({name,parents:[fid]})});
 if(!s.ok)throw new Error('Drive: '+(await s.text()).slice(0,160));const loc=s.headers.get('location');if(!loc)throw new Error('Drive: upload session পাওয়া যায়নি');
 const u=await fetch(loc,{method:'PUT',headers:{'Content-Type':'application/gzip','Content-Length':String(buf.length)},body:buf});if(!u.ok)throw new Error('Drive: '+(await u.text()).slice(0,160));const j=await u.json();
 try{const l=await driveList();for(const f of l.slice(DRIVE_KEEP))await fetch('https://www.googleapis.com/drive/v3/files/'+f.id,{method:'DELETE',headers:await gH()})}catch(e){console.error('drive cleanup',e.message)}
 return j.id}
async function driveList(){const fid=await folder(),j=await gj('https://www.googleapis.com/drive/v3/files?pageSize=100&orderBy=createdTime%20desc&fields=files(id,name,size,createdTime)&q='+encodeURIComponent("'"+fid+"' in parents and trashed=false"),{headers:await gH()});return j.files||[]}
async function driveGet(id){const r=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+'?alt=media',{headers:await gH()});if(!r.ok)throw new Error('Drive: ফাইল পাওয়া যায়নি ('+r.status+')');return Buffer.from(await r.arrayBuffer())}
const stampOf=d=>new Date(new Date(d).getTime()+6*36e5).toISOString().slice(0,16).replace('T','_').replace(':','-');
// ডাম্প তৈরি → gzip → Drive এ আপলোড + ডেটাবেসের backups টেবিলে সেভ (পুরনো গুলো মুছে ফেলা)
async function createBackup(kind='auto'){await ensure();const d=await dump(),raw=Buffer.from(d.sql,'utf8'),z=await gzip(raw,{level:9});
 let driveId=null,driveErr=null,id=null,dbErr=null;
 if(driveReady()){try{driveId=await driveUpload('paraffin-backup-'+stampOf(new Date())+(kind==='manual'?'-manual':'')+'.sql.gz',z)}catch(e){driveErr=String(e.message).slice(0,240);console.error('drive backup',e.message)}}else driveErr='Google Drive সংযুক্ত নেই';
 try{if(z.length>MAXSTORE)throw new Error('ডেটা বড় ('+Math.round(z.length/1e6)+'MB) — ডেটাবেসে জমা হয়নি');
  const[r]=await db.query('INSERT INTO backups(kind,tables_n,rows_n,raw_size,gz_size,data,drive_id,drive_err) VALUES(?,?,?,?,?,?,?,?)',[kind,d.tables,d.rows,raw.length,z.length,z,driveId,driveErr]);id=r.insertId;
  const k=KEEP[kind]||5;await db.query('DELETE FROM backups WHERE kind=? AND id NOT IN (SELECT id FROM (SELECT id FROM backups WHERE kind=? ORDER BY id DESC LIMIT ?) t)',[kind,kind,k])}
 catch(e){dbErr=e.code==='ER_NET_PACKET_TOO_LARGE'||/max_allowed_packet/i.test(e.message)?'ডেটাবেস সার্ভার এত বড় ব্যাকআপ জমা নিচ্ছে না':e.message}
 if(!driveId&&!id)throw new Error('ব্যাকআপ সেভ হয়নি — Drive: '+driveErr+' | DB: '+dbErr);
 return{id,tables:d.tables,rows:d.rows,raw:raw.length,gz:z.length,drive:!!driveId,drive_err:driveErr,db:!!id,db_err:dbErr}}
// ২৪ ঘণ্টায় কোনো ব্যাকআপ না থাকলে একটি অটো ব্যাকআপ
async function autoIfDue(){await ensure();const[[x]]=await db.query('SELECT COUNT(*) n, TIMESTAMPDIFF(HOUR,MAX(created_at),NOW()) h FROM backups');if(!x.n||x.h==null||x.h>=24){try{return await createBackup('auto')}catch(e){console.error('auto backup',e.message)}}return null}
const list=async()=>{await ensure();return(await db.query('SELECT id,kind,created_at,tables_n,rows_n,raw_size,gz_size,drive_id,drive_err FROM backups ORDER BY id DESC'))[0]};
module.exports={dump,createBackup,autoIfDue,list,ensure,driveReady,driveList,driveGet,stampOf};
