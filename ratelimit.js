// ছোট in-memory rate limiter (কোনো নতুন package লাগে না). Vercel এ প্রতিটি instance এর নিজস্ব memory, তাই এটা brute-force / spam অনেক কমায়।
const hits=new Map();
const prune=now=>{if(hits.size<5000)return;for(const[k,v]of hits)if(v.r<now)hits.delete(k);while(hits.size>20000)hits.delete(hits.keys().next().value)};
const bump=(k,win)=>{const now=Date.now();let a=hits.get(k);if(!a||a.r<now)a={c:0,r:now+win};a.c++;hits.set(k,a);prune(now);return a};
const MSG='অনেকবার চেষ্টা করা হয়েছে — কিছুক্ষণ পর আবার চেষ্টা করো';
// middleware: প্রতি IP থেকে win ms এ max টি request
exports.limit=(name,max,win)=>(q,s,n)=>{const a=bump(name+'|'+q.ip,win);if(a.c>max){s.set('Retry-After',String(Math.ceil((a.r-Date.now())/1000)));return s.status(429).json({error:MSG})}n()};
// শুধু ব্যর্থ চেষ্টা গোনার জন্য (login): blocked(key,max) → add(key,win) → clear(key)
exports.fails={blocked:(k,max)=>{const a=hits.get('f|'+k);return !!a&&a.r>Date.now()&&a.c>=max},add:(k,win)=>bump('f|'+k,win),clear:k=>hits.delete('f|'+k),MSG};
