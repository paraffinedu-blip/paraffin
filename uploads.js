// ছবি সেভ করার মডিউল — Hostinger এর ডিস্কে। কোনো বাইরের সার্ভিস (Cloudinary) লাগে না।
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const EXT={'image/jpeg':'jpg','image/jpg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
const MAX=8*1024*1024;
// UPLOAD_DIR না দিলে: ইউজারের home এ paraffin-uploads (অ্যাপ ফোল্ডারের বাইরে — নতুন ডিপ্লয়ে মুছে যায় না)
function pick(){const c=[process.env.UPLOAD_DIR,path.join(os.homedir(),'paraffin-uploads'),path.join(__dirname,'uploads')].filter(Boolean);
 for(const d of c){try{fs.mkdirSync(d,{recursive:true});fs.accessSync(d,fs.constants.W_OK);return d}catch(e){console.warn('upload dir হবে না:',d,e.code)}}
 return c[c.length-1]}
const DIR=pick();
async function saveImage(dataUrl){
 const m=/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl||''));
 const bad=msg=>Object.assign(new Error(msg),{code:'BAD'});
 if(!m)throw bad('ছবি ফাইল দাও');
 const ext=EXT[m[1].toLowerCase()];if(!ext)throw bad('শুধু JPG, PNG, WEBP বা GIF ছবি দেওয়া যাবে');
 const buf=Buffer.from(m[2],'base64');if(!buf.length)throw bad('ছবি ফাঁকা');if(buf.length>MAX)throw bad('ছবি ৮MB এর বেশি বড়');
 // ফাইলের আসল শুরু (magic bytes) মিলিয়ে দেখি — ছদ্মবেশী ফাইল আটকাতে
 const h=buf.subarray(0,12),ok=ext==='jpg'?h[0]===0xFF&&h[1]===0xD8:ext==='png'?h.toString('latin1',1,4)==='PNG':ext==='gif'?h.toString('latin1',0,3)==='GIF':h.toString('latin1',0,4)==='RIFF'&&h.toString('latin1',8,12)==='WEBP';
 if(!ok)throw bad('ছবির ফাইলটি ঠিক নেই');
 const name=Date.now().toString(36)+'-'+crypto.randomBytes(6).toString('hex')+'.'+ext;
 await fs.promises.writeFile(path.join(DIR,name),buf,{flag:'wx'});
 return '/uploads/'+name}
module.exports={saveImage,DIR};
