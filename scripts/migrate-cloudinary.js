// Cloudinary এর পুরোনো ছবি Hostinger এ আনার স্ক্রিপ্ট (একবার চালাও):  node scripts/migrate-cloudinary.js
// - ডাটাবেসের সব লেখার কলামে res.cloudinary.com লিংক খোঁজে, ছবি নামিয়ে UPLOAD_DIR এ রাখে, লিংক /uploads/... এ বদলায়
// - Cloudinary থেকে কিছু মোছে না। ডাউনলোড ব্যর্থ হলে ওই লিংক আগের মতোই থাকে।
require('dotenv').config();
const fs=require('fs'),path=require('path'),crypto=require('crypto'),db=require('../db'),{DIR}=require('../uploads');
const HOST=process.env.MIGRATE_HOST||'res.cloudinary.com';
const EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
const get=async u=>{const r=await fetch(u,{redirect:'follow'});if(!r.ok)throw new Error('HTTP '+r.status);const ct=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();return{buf:Buffer.from(await r.arrayBuffer()),ct}};
const sniff=b=>b[0]===0xFF&&b[1]===0xD8?'jpg':b.toString('latin1',1,4)==='PNG'?'png':b.toString('latin1',0,3)==='GIF'?'gif':b.toString('latin1',8,12)==='WEBP'?'webp':null;
(async()=>{
 const[cols]=await db.query("SELECT TABLE_NAME t,COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND DATA_TYPE IN('varchar','text','mediumtext','longtext') AND TABLE_NAME NOT IN('backups')");
 const cache=new Map();let found=0,done=0,fail=0;
 for(const{t,c}of cols){
  const[rows]=await db.query('SELECT * FROM `'+t+'` WHERE `'+c+'` LIKE ?',['%'+HOST+'%']);
  for(const row of rows){
   const val=String(row[c]),urls=[...new Set(val.match(new RegExp('https?://'+HOST.replace(/\./g,'\\.')+'/[^\\s"\'<>)]+','g'))||[])];
   let nv=val;
   for(const u of urls){found++;
    try{
     if(!cache.has(u)){const{buf,ct}=await get(u);const ext=sniff(buf)||EXT[ct];if(!ext)throw new Error('ছবি নয়');
      const name='mig-'+crypto.createHash('md5').update(u).digest('hex').slice(0,12)+'.'+ext;await fs.promises.writeFile(path.join(DIR,name),buf);cache.set(u,'/uploads/'+name)}
     nv=nv.split(u).join(cache.get(u));done++;console.log('OK  ',t+'.'+c,u,'->',cache.get(u))}
    catch(e){fail++;console.log('FAIL',t+'.'+c,u,e.message)}}
   if(nv!==val){const pk=row.id!==undefined?['id',row.id]:null;
    if(pk)await db.query('UPDATE `'+t+'` SET `'+c+'`=? WHERE id=?',[nv,pk[1]]);else await db.query('UPDATE `'+t+'` SET `'+c+'`=? WHERE `'+c+'`=?',[nv,val])}}}
 console.log(`\nমোট লিংক: ${found}, সফল: ${done}, ব্যর্থ: ${fail}, ছবির ফোল্ডার: ${DIR}`);process.exit(fail?1:0)})().catch(e=>{console.error('ERROR',e.message);process.exit(2)});
