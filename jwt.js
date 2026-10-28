// jsonwebtoken package chhara token toiri/jachai (Node er built-in crypto diye)
const c=require('crypto'),b=x=>Buffer.from(x).toString('base64url'),sig=(d,k)=>c.createHmac('sha256',k).update(d).digest('base64url');
exports.sign=(p,k,days=30)=>{if(!k)throw new Error('JWT_SECRET Vercel e set kora nai');const d=b(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+b(JSON.stringify({...p,exp:Math.floor(Date.now()/1000)+days*86400}));return d+'.'+sig(d,k)};
exports.verify=(t,k)=>{const[h,p,s]=String(t||'').split('.');if(!h||!p||!s||!k)throw new Error('bad token');
 const e=sig(h+'.'+p,k);if(e.length!==s.length||!c.timingSafeEqual(Buffer.from(e),Buffer.from(s)))throw new Error('bad signature');
 if(JSON.parse(Buffer.from(h,'base64url').toString()).alg!=='HS256')throw new Error('bad alg');
 const o=JSON.parse(Buffer.from(p,'base64url').toString());
 if(typeof o.exp!=='number'||o.exp<Date.now()/1000)throw new Error('expired');return o};
