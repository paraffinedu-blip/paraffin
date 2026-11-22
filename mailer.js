// Gmail (SMTP) দিয়ে ইমেইল পাঠানো — পাসওয়ার্ড রিসেটের OTP।
// .env তে দাও:  SMTP_USER=yourname@gmail.com   SMTP_PASS=<Gmail App Password (১৬ অক্ষর)>
// (ঐচ্ছিক) SMTP_FROM="Paraffin <yourname@gmail.com>"  SMTP_HOST=smtp.gmail.com  SMTP_PORT=465  SMTP_SECURE=true
// SMTP_USER/SMTP_PASS না থাকলে ইমেইল বন্ধ থাকে — তখন আগের মতো অ্যাডমিন কোড দেয় (কিছু ভাঙে না)।
let tr;
function transport(){
 if(tr!==undefined)return tr;
 const user=String(process.env.SMTP_USER||'').trim(),pass=String(process.env.SMTP_PASS||'').replace(/\s+/g,'');
 if(!user||!pass){tr=null;console.warn('[mail] SMTP_USER/SMTP_PASS সেট নেই — ইমেইল OTP বন্ধ (অ্যাডমিন-কোড পদ্ধতি চলবে)');return tr}
 try{
  const nm=require('nodemailer'),port=+process.env.SMTP_PORT||465;
  tr=nm.createTransport({host:process.env.SMTP_HOST||'smtp.gmail.com',port,secure:String(process.env.SMTP_SECURE||(port===465?'true':'false'))!=='false',auth:{user,pass},connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000});
  console.log('[mail] ইমেইল চালু:',user)
 }catch(e){tr=null;console.error('[mail] nodemailer লোড হয়নি — npm install চালাও:',e.message)}
 return tr}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
exports.enabled=()=>!!transport();
exports.sendOtp=async(to,code,name,minutes)=>{
 const t=transport();if(!t)throw new Error('mail disabled');
 const m=minutes||10,from=process.env.SMTP_FROM||('Paraffin <'+String(process.env.SMTP_USER).trim()+'>');
 const html=`<div style="background:#f1f5f2;padding:24px 12px;font-family:'Segoe UI',Tahoma,Arial,sans-serif"><div style="max-width:440px;margin:0 auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #dbe9e1">
<div style="background:#052e1b;padding:20px 24px;color:#ecfdf5"><div style="font-size:22px;font-weight:800;letter-spacing:.5px">Paraffin</div><div style="font-size:12px;color:#86efac;margin-top:2px">প্যারাফিন</div></div>
<div style="padding:24px"><p style="margin:0 0 6px;font-size:15px;color:#0f1a14">হাই ${esc(name||'শিক্ষার্থী')},</p><p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6">তোমার পাসওয়ার্ড রিসেট করতে নিচের ৬ সংখ্যার কোডটি অ্যাপে দাও।</p>
<div style="text-align:center;margin:0 0 18px"><div style="display:inline-block;font-size:34px;font-weight:800;letter-spacing:10px;padding:14px 22px 14px 32px;border-radius:14px;background:#dcfce7;color:#14532d;border:1px solid #86efac">${esc(code)}</div></div>
<p style="margin:0 0 6px;font-size:13px;color:#475569;line-height:1.6">⏱ কোডটি <b>${m} মিনিট</b> পর্যন্ত কাজ করবে।</p>
<p style="margin:0;font-size:12.5px;color:#94a3b8;line-height:1.6">তুমি যদি পাসওয়ার্ড রিসেট করতে না চেয়ে থাকো, এই ইমেইলটি উপেক্ষা করো — তোমার পাসওয়ার্ড আগের মতোই থাকবে। কাউকে এই কোড দিও না।</p></div>
<div style="padding:12px 24px;background:#f8faf9;font-size:11px;color:#94a3b8;text-align:center">paraffin.tech</div></div></div>`;
 await t.sendMail({from,to,subject:`Paraffin পাসওয়ার্ড রিসেট কোড: ${code}`,text:`Paraffin পাসওয়ার্ড রিসেট কোড: ${code}\nকোডটি ${m} মিনিট পর্যন্ত কাজ করবে। তুমি না চাইলে এই ইমেইল উপেক্ষা করো।`,html})};
