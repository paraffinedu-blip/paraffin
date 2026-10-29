const jwt=require('./jwt'),crypto=require('crypto'),db=require('./db');
// token এ পাসওয়ার্ডের "ছাপ" (pv) থাকে: পাসওয়ার্ড বদলালে/রিসেট হলে পুরোনো token আর চলে না। user মুছে গেলেও না।
const pv=h=>crypto.createHash('sha256').update(String(h||'')).digest('hex').slice(0,12);
const cache=new Map(); // id -> {t,h,role}  (৬০ সেকেন্ড cache — FreeDB এর connection কম, তাই প্রতি request এ query করি না)
const TTL=60000;
async function check(q){
 const u=jwt.verify((q.headers.authorization||'').replace(/^Bearer\s+/i,''),process.env.JWT_SECRET);
 if(u.id){ // id=0 হলো .env এর admin (DB তে নেই)
  let c=cache.get(u.id);
  if(!c||c.t<Date.now()-TTL){let r;try{[[r]]=await db.query('SELECT password_hash,role,banned FROM users WHERE id=?',[u.id])}catch(e){if(e.code==='ER_BAD_FIELD_ERROR'){try{[[r]]=await db.query('SELECT password_hash,role FROM users WHERE id=?',[u.id])}catch(e2){e2.dbDown=true;throw e2}}else{e.dbDown=true;throw e}}
   c={t:Date.now(),h:r?pv(r.password_hash):null,role:r&&r.role,banned:!!(r&&r.banned)};cache.set(u.id,c);if(cache.size>2000)cache.clear()}
  if(!c.h)throw new Error('no such user');if(c.banned&&c.role!=='admin')throw new Error('banned');
  if(u.pv&&u.pv!==c.h)throw new Error('password changed');
  u.role=c.role} // role সবসময় DB থেকে (admin থেকে student করলে সাথে সাথে access যায়)
 return u}
exports.pv=pv;
exports.dropUser=id=>cache.delete(Number(id));
exports.auth=async(q,s,n)=>{try{q.user=await check(q)}catch(e){return s.status(e.dbDown?503:401).json({error:e.dbDown?'সার্ভার ব্যস্ত — আবার চেষ্টা করো':'Login দরকার'})}n()};
// login ছাড়াও চলে; token ঠিক থাকলে q.user সেট হয়
exports.optional=async(q,s,n)=>{try{q.user=await check(q)}catch(e){q.user=null}n()};
exports.staff=(q,s,n)=>q.user&&(q.user.role==='admin'||q.user.role==='teacher')?n():s.status(403).json({error:'শুধু Admin/Teacher'});
exports.admin=(q,s,n)=>q.user&&q.user.role==='admin'?n():s.status(403).json({error:'Admin only'});
