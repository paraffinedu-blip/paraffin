const r=require('express').Router(),{optional}=require('../middleware'),{limit}=require('../ratelimit'),A=require('../activity');// একই স্কুল/কোচিং এর WiFi তে অনেক শিক্ষার্থী এক IP থেকে আসে, তাই limit বেশি রাখা
// login না থাকলেও চলে (sid দিয়ে ট্র্যাক হয়); token থাকলে user_id সহ জমা হয়
r.post('/',limit('act',300,60000),optional,async(q,s)=>{try{s.json({ok:true,n:await A.ingest(q.user,q.body)})}catch(e){console.error('activity',e.message);s.json({ok:false})}});
module.exports=r;
