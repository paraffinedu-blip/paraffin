const r=require('express').Router(),B=require('./backup'),db=require('../db');
// Vercel Cron প্রতিদিন এটি GET করে। CRON_SECRET (Bearer) থাকলে সরাসরি; না থাকলে vercel-cron UA হলেও শুধু ২০ ঘণ্টা পার হলে ব্যাকআপ নেয় (বাইরের কেউ বারবার চালাতে পারবে না)।
r.get('/backup',async(q,s)=>{try{const sec=String(process.env.CRON_SECRET||''),tok=String(q.headers.authorization||'');
 // শুধু CRON_SECRET (Bearer) দিয়ে চলে — User-Agent মিথ্যা করে বাইরের কেউ চালাতে পারবে না
 if(sec.length<16||tok.length!==('Bearer '+sec).length||!require('crypto').timingSafeEqual(Buffer.from(tok),Buffer.from('Bearer '+sec)))return s.status(401).json({error:'unauthorized'});
 s.json({ok:true,...await B.createBackup('auto')})}catch(e){console.error('cron backup',e.message);s.status(500).json({error:'backup failed'})}});
module.exports=r;
