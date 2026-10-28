// ছোট in-memory cache: একই read query বারবার FreeDB তে না গিয়ে কয়েক সেকেন্ড memory থেকে যায়।
// কোনো admin লেখা/বদলালে (POST/PUT/DELETE) পুরো cache সাথে সাথে মুছে যায় (server.js)।
const m=new Map();
exports.get=async(key,ttl,fn)=>{const now=Date.now(),h=m.get(key);if(h&&h.e>now)return h.v;
 if(h&&h.p)return h.p; // একই query একসাথে অনেকে চাইলে একবারই DB তে যায়
 const p=(async()=>{try{const v=await fn();m.set(key,{v,e:Date.now()+ttl*1000});if(m.size>300)for(const[k,x]of m)if(x.e<Date.now())m.delete(k);while(m.size>300){const k=m.keys().next().value;if(k===key)break;m.delete(k)}return v}catch(e){m.delete(key);throw e}})();
 m.set(key,{...(h||{}),p,e:0});return p};
exports.clear=()=>m.clear();
