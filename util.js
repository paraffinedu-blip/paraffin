// Client কে SQL / server এর ভেতরের error বার্তা দেখানো হয় না (schema/host leak হয়) — শুধু log হয়, user পায় সাধারণ বার্তা
exports.fail=e=>{console.error(e&&e.stack||e);
 if(e&&(e.sqlMessage||e.errno||(typeof e.code==='string'&&e.code)))return 'সার্ভারে সমস্যা হয়েছে — একটু পরে আবার চেষ্টা করো';
 return(e&&e.message)||'Server error'};
