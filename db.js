require('dotenv').config();
const mysql=require('mysql2/promise'),fs=require('fs'),path=require('path'),bcrypt=require('bcryptjs');
const SCHEMA=`
CREATE TABLE IF NOT EXISTS users(
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, phone VARCHAR(20) UNIQUE NULL,
 password_hash VARCHAR(100) NOT NULL, exam_type VARCHAR(20), class_name VARCHAR(20), department VARCHAR(20),
 role ENUM('student','admin','teacher') DEFAULT 'student', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS questions(
 id INT AUTO_INCREMENT PRIMARY KEY, subject VARCHAR(80) NOT NULL, chapter VARCHAR(120), tag VARCHAR(40),
 question TEXT NOT NULL, option_a VARCHAR(255), option_b VARCHAR(255), option_c VARCHAR(255), option_d VARCHAR(255),
 answer TINYINT NOT NULL, explanation TEXT, image_url VARCHAR(255), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookmarks(
 user_id INT, question_id INT, PRIMARY KEY(user_id,question_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(question_id) REFERENCES questions(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS notices(id INT AUTO_INCREMENT PRIMARY KEY, text VARCHAR(255) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS books(id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150), file_url VARCHAR(255), cover_url VARCHAR(255), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses(
 id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, tag VARCHAR(40), lessons INT DEFAULT 0, duration VARCHAR(40),
 price VARCHAR(20), is_free TINYINT(1) DEFAULT 0, description TEXT, syllabus TEXT
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mentors(
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, kind ENUM('founder','cto','teacher') NOT NULL,
 role VARCHAR(120), email VARCHAR(120), photo_url VARCHAR(255)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exams(id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(120) NOT NULL, sub VARCHAR(160), year VARCHAR(10), duration_min INT DEFAULT 30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS exam_questions(exam_id INT, question_id INT, PRIMARY KEY(exam_id,question_id),
 FOREIGN KEY(exam_id) REFERENCES exams(id) ON DELETE CASCADE, FOREIGN KEY(question_id) REFERENCES questions(id) ON DELETE CASCADE) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS results(id INT AUTO_INCREMENT PRIMARY KEY, user_id INT, exam_id INT, score INT, total INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(exam_id) REFERENCES exams(id) ON DELETE SET NULL) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS payments(id INT AUTO_INCREMENT PRIMARY KEY, user_id INT, course_id INT, method VARCHAR(20), trx_id VARCHAR(60), amount VARCHAR(20),
 status ENUM('pending','approved','rejected') DEFAULT 'pending', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE SET NULL) CHARACTER SET utf8mb4;
CREATE TABLE IF NOT EXISTS reports(id INT AUTO_INCREMENT PRIMARY KEY, question_id INT, user_id INT, text TEXT, image MEDIUMTEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
`;
const ACTIVITY_T='CREATE TABLE IF NOT EXISTS user_activity(id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id INT NULL, sid VARCHAR(40) NOT NULL DEFAULT \'\', event VARCHAR(30) NOT NULL, screen VARCHAR(30) NOT NULL DEFAULT \'\', ref_id INT NULL, label VARCHAR(160) NULL, meta VARCHAR(500) NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_act_user(user_id,id), INDEX idx_act_event(event,created_at), INDEX idx_act_time(created_at), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci';
const READS_T='CREATE TABLE IF NOT EXISTS question_reads(user_id INT NOT NULL, question_id INT NOT NULL, PRIMARY KEY(user_id,question_id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) CHARACTER SET utf8mb4';
const LIVEAT_T='CREATE TABLE IF NOT EXISTS live_attempts(user_id INT NOT NULL, exam_id INT NOT NULL, started_ms BIGINT NOT NULL, ends_ms BIGINT NOT NULL, answers MEDIUMTEXT NULL, submitted TINYINT NOT NULL DEFAULT 0, PRIMARY KEY(user_id,exam_id)) CHARACTER SET utf8mb4';
const UANS_T='CREATE TABLE IF NOT EXISTS user_answers(user_id INT NOT NULL, question_id INT NOT NULL, correct TINYINT NOT NULL DEFAULT 0, sel VARCHAR(20) NOT NULL DEFAULT \'\', t TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY(user_id,question_id), INDEX idx_ua_user(user_id,t)) CHARACTER SET utf8mb4';
let pool,ready;
const SEED=[
['পদার্থবিজ্ঞান','ভেক্টর','DU 22-23','দুইটি সমান মানের ভেক্টর একটি বিন্দুতে কত কোণে ক্রিয়া করলে তাদের লব্ধির মান যেকোনো একটি ভেক্টরের মানের সমান হবে?',['60°','90°','120°','180°'],2,'লব্ধি = 2A cos(θ/2), এটি A এর সমান হতে হলে cos(θ/2) = 1/2, অর্থাৎ θ = 120°।'],
['রসায়ন','মৌলের পর্যায়বৃত্ত ধর্ম','GST 22-23','প্রধান কোয়ান্টাম সংখ্যা n = 3 হলে উপশক্তিস্তরের (l) মোট সংখ্যা কতটি?',['1','2','3','4'],2,'l এর মান 0 থেকে (n-1) পর্যন্ত হয়, তাই n=3 এ l = 0,1,2 — মোট ৩টি।'],
['উচ্চতর গণিত','ম্যাট্রিক্স ও নির্ণায়ক','CKRUET 20-21','একটি ২×২ ক্রমের অ-অদ্বিতীয় (Non-singular) ম্যাট্রিক্সের নির্ণায়কের মান কত হতে পারবে না?',['-1','0','1','2'],1,'Non-singular ম্যাট্রিক্সের নির্ণায়ক কখনো শূন্য হতে পারে না।'],
['রসায়ন','রাসায়নিক পরিবর্তন','DU 21-22','কোনটি প্রশমন বিক্রিয়ার উদাহরণ?',['NaOH + HCl → NaCl + H2O','Zn + HCl → ZnCl2 + H2','CaCO3 → CaO + CO2','2H2 + O2 → 2H2O'],0,'অ্যাসিড ও ক্ষারের বিক্রিয়ায় লবণ ও পানি উৎপন্ন হওয়াই প্রশমন বিক্রিয়া।']];
async function nextPf(isAdmin){const[[o]]=await pool.query('SELECT COUNT(*) c FROM users WHERE pf_no=1');if(isAdmin&&!o.c)return 1;const[[m]]=await pool.query('SELECT MAX(pf_no) m FROM users');return Math.max(1,m.m||0)+1}
async function fixQuestions(){
 // ekta prosner onek category / onek (prothisthan+sal) rakhte hole column gulo boro lagbe
 try{const want={tag:255,institution:255,year:120,category:255},[w]=await pool.query("SELECT COLUMN_NAME n,CHARACTER_MAXIMUM_LENGTH l FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='questions' AND COLUMN_NAME IN('tag','institution','year','category')");
  for(const c of w){const k=c.n||c.COLUMN_NAME,l=Number(c.l!==undefined?c.l:c.CHARACTER_MAXIMUM_LENGTH);if(want[k]&&l<want[k])try{await pool.query('ALTER TABLE questions MODIFY `'+k+'` VARCHAR('+want[k]+')'+(k==='tag'?' NULL':" NOT NULL DEFAULT ''"));console.log('migrate: questions.'+k+' widened')}catch(er){console.error('widen questions.'+k,er.message)}}}catch(e){console.error('migrate questions widen',e.message)}
}
async function fixUsers(){
 // email/phone NOT NULL (default thakuk ba na thakuk) hole NULL-able kore dei; onno unknown NOT NULL+no-default column-o NULL-able hobe
 try{const[cols]=await pool.query("SELECT COLUMN_NAME n,COLUMN_TYPE t,IS_NULLABLE nl,COLUMN_DEFAULT d,EXTRA e FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'"),
  own=['id','name','password_hash','role','created_at','exam_type','class_name','department','pf_no','category','institution'],must=['email','phone'];
  for(const c of cols){const k=c.n||c.N||c.COLUMN_NAME;const nl=c.nl||c.NL,d=c.d!==undefined?c.d:c.D,e=c.e||c.E||'',t=c.t||c.T;
   if(nl==='NO'&&!/auto_increment|GENERATED/i.test(e)&&(must.includes(k)||(d===null&&!own.includes(k)))){
    try{await pool.query('ALTER TABLE users MODIFY `'+k+'` '+t+' NULL DEFAULT NULL');console.log('migrate: users.'+k+' now NULL-able')}catch(er){console.error('migrate users.'+k,er.message)}}}
  await pool.query("UPDATE users SET email=NULL WHERE email=''");await pool.query("UPDATE users SET phone=NULL WHERE phone=''")}catch(e){console.error('migrate users null',e.message)}
 // class_name/department/exam_type boro value pay (jemon "Admission 2026 • মেডিকেল") -- chhoto column hole "Data too long" hoy, tai boro kore dei
 try{const[w]=await pool.query("SELECT COLUMN_NAME n,CHARACTER_MAXIMUM_LENGTH l FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME IN('class_name','department','exam_type')");
  for(const c of w){const k=c.n||c.COLUMN_NAME,l=Number(c.l!==undefined?c.l:c.CHARACTER_MAXIMUM_LENGTH);if(l<100)try{await pool.query('ALTER TABLE users MODIFY `'+k+'` VARCHAR(100) NULL');console.log('migrate: users.'+k+' widened')}catch(er){console.error('widen users.'+k,er.message)}}}catch(e){console.error('migrate users widen',e.message)}
}
async function init(){
 const{DB_HOST:host,DB_USER:a,DB_NAME:b,DB_PASSWORD:password}=process.env;let err;
 for(const[user,database]of[[a,b],[b,a]]){ // USER/NAME ulta hole auto thik kore
  let p;try{p=mysql.createPool({host,port:+process.env.DB_PORT||3306,user,password,database,charset:'utf8mb4',connectionLimit:+process.env.DB_POOL||10,maxIdle:+process.env.DB_POOL||10,idleTimeout:60000,waitForConnections:true,queueLimit:0,multipleStatements:true});p.on('connection',c=>{c.query('SET SESSION wait_timeout=300')});await p.query('SELECT 1');pool=p;break}catch(e){err=e;try{p&&await p.end()}catch(_){}}}
 if(!pool)throw err;
 // দ্রুত cold start: schema/migration আগেই হয়ে গেলে (settings.schema_ver মিললে) ৪০+ query বাদ — শুধু ১টি query।
 // schema/migration কোড বদলালে SCHEMA_VER পাল্টে দাও, তাহলে একবার পুরো init চলবে।
 const SCHEMA_VER='2026-12-23-vocab-baaz';let fast=false;
 try{const[[sv]]=await pool.query("SELECT v FROM settings WHERE k='schema_ver'");fast=!!sv&&sv.v===SCHEMA_VER}catch(e){}
 if(!fast){
 await pool.query(SCHEMA);
 // auto-migrate: নতুন টেবিল/কলাম নিজে থেকেই যোগ হয়, আলাদা SQL চালাতে হয় না
 await pool.query('CREATE TABLE IF NOT EXISTS book_folders(path VARCHAR(255) NOT NULL PRIMARY KEY) CHARACTER SET utf8mb4');
 for(const[t,c,d]of[['books','folder',"VARCHAR(255) NOT NULL DEFAULT ''"],['questions','institution',"VARCHAR(60) NOT NULL DEFAULT ''"],['questions','added_by','INT NULL'],['questions','year',"VARCHAR(9) NOT NULL DEFAULT ''"],['users','pf_no','INT NULL'],['users','banned','TINYINT(1) NOT NULL DEFAULT 0'],['results','exam_title','VARCHAR(160) NULL'],['results','correct','INT NULL'],['results','wrong','INT NULL'],['results','skipped','INT NULL'],['results','marks','DECIMAL(8,2) NULL'],['results','time_sec','INT NULL'],['users','category',"VARCHAR(30) NOT NULL DEFAULT ''"],['users','email','VARCHAR(120) NULL'],['users','institution','VARCHAR(150) NULL'],['questions','category',"VARCHAR(30) NOT NULL DEFAULT ''"],['exam_questions','sort_order','INT NOT NULL DEFAULT 0'],['questions','sources','TEXT NULL'],['questions','option_e','VARCHAR(255) NULL'],['questions','answers',"VARCHAR(20) NOT NULL DEFAULT ''"],['exams','is_live','TINYINT(1) NOT NULL DEFAULT 0'],['exams','live_start','BIGINT NULL'],['exams','live_end','BIGINT NULL'],['exams','category',"VARCHAR(255) NOT NULL DEFAULT ''"],['courses','category',"VARCHAR(255) NOT NULL DEFAULT ''"],['books','category',"VARCHAR(255) NOT NULL DEFAULT ''"],['notices','category',"VARCHAR(255) NOT NULL DEFAULT ''"],['courses','old_price',"VARCHAR(20) NOT NULL DEFAULT ''"],['courses','badge',"VARCHAR(30) NOT NULL DEFAULT ''"],['courses','sort_order','INT NOT NULL DEFAULT 0'],['courses','routine_img','TEXT NULL'],['courses','is_premium','TINYINT(1) NOT NULL DEFAULT 0'],['exams','neg_mark','DECIMAL(3,2) NOT NULL DEFAULT 0'],['users','last_seen_at','DATETIME NULL'],['users','last_login_at','DATETIME NULL'],['users','avatar','TEXT NULL'],['results','answers','MEDIUMTEXT NULL']]){try{await pool.query('ALTER TABLE `'+t+'` ADD COLUMN `'+c+'` '+d)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')console.error('migrate',t,c,e.message)}}
 // bank কলাম: 'prep' = Preparation, 'qbank' = Question Bank. কলামটা প্রথমবার যোগ হলে আগের সব প্রশ্ন Preparation এ যায় (Question Bank খালি); এরপর আপলোড হওয়া নতুন প্রশ্নের ডিফল্ট 'qbank' (প্রতিষ্ঠান/ট্যাগ অনুযায়ী Question Bank এ দেখায়)
{let added=false;try{await pool.query("ALTER TABLE questions ADD COLUMN `bank` VARCHAR(10) NOT NULL DEFAULT 'qbank'");added=true}catch(e){if(e.code!=='ER_DUP_FIELDNAME')console.error('migrate questions.bank',e.message)}
 if(added)try{await pool.query("UPDATE questions SET bank='prep'");console.log('migrate: questions.bank added, existing questions linked to Preparation')}catch(e){console.error('migrate questions.bank prep',e.message)}
 try{await pool.query("ALTER TABLE questions MODIFY `bank` VARCHAR(10) NOT NULL DEFAULT 'qbank'")}catch(e){console.error('migrate questions.bank default',e.message)}}
// পুরোনো শিক্ষার্থী (category ফাঁকা) এর ক্যাটাগরি class/বিভাগ থেকে বসানো — যাতে তারাও নিজেদের কনটেন্ট দেখে
 try{const[us]=await pool.query("SELECT id,exam_type,class_name,department FROM users WHERE category='' AND role='student'");for(const u of us){const c=require('./catalog').deriveCat(u);if(c)await pool.query('UPDATE users SET category=? WHERE id=?',[c,u.id])}}catch(e){console.error('migrate users.category',e.message)}
 // ভর্তি (Admission) এর মানবিক/কমার্স শিক্ষার্থী আগে adm_varsity পেত — এখন তাদের নিজস্ব Varsity ক্যাটাগরি (idempotent)
 try{await pool.query("UPDATE users SET category='adm_varsity_arts' WHERE role='student' AND category='adm_varsity' AND department='arts'");await pool.query("UPDATE users SET category='adm_varsity_commerce' WHERE role='student' AND category='adm_varsity' AND department='commerce'")}catch(e){console.error('migrate varsity cats',e.message)}
 // users table: phone/email ekhon optional. Purono schema te email/phone NOT NULL thakle (jemon "Column 'email' cannot be null") NULL-able kore dei
 await fixUsers();
 await fixQuestions();
 // mentors এ WhatsApp নম্বর ও ওয়েবসাইট (Hire me) এর কলাম + CTO র নম্বর একবার বসানো
  try{for(const[c,d]of[['whatsapp','VARCHAR(30)'],['website','VARCHAR(255)']]){const[[x]]=await pool.query("SELECT COUNT(*) c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors' AND COLUMN_NAME=?",[c]);if(!x.c)await pool.query('ALTER TABLE mentors ADD COLUMN '+c+' '+d+' NULL')}
   const[[w]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='seed_cto_wa'");if(!w.c){await pool.query("UPDATE mentors SET whatsapp='01933141533' WHERE kind='cto' AND (whatsapp IS NULL OR whatsapp='')");await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('seed_cto_wa','1')")}}catch(e){console.error('migrate mentors contact',e.message)}
  // mentors.kind e 'cto' যোগ (পুরনো DB তে ENUM এ cto না থাকলে একবার বদলে দেয়)
 try{const[[mk]]=await pool.query("SELECT COLUMN_TYPE t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors' AND COLUMN_NAME='kind'");if(mk&&!/cto/i.test(mk.t||''))await pool.query("ALTER TABLE mentors MODIFY kind ENUM('founder','cto','teacher') NOT NULL")}catch(e){console.error('migrate mentors.kind',e.message)}
 try{const[[rc]]=await pool.query("SELECT COLUMN_TYPE t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'");if(rc&&!/teacher/i.test(rc.t||''))await pool.query("ALTER TABLE users MODIFY role ENUM('student','admin','teacher') DEFAULT 'student'")}catch(e){console.error('migrate users.role',e.message)} // শিক্ষক রোল
 try{await pool.query('ALTER TABLE users ADD UNIQUE INDEX uq_users_email(email)')}catch(e){if(e.code!=='ER_DUP_KEYNAME')console.error('migrate email idx',e.message)}
 await pool.query('CREATE TABLE IF NOT EXISTS book_bookmarks(user_id INT NOT NULL, book_id INT NOT NULL, PRIMARY KEY(user_id,book_id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(book_id) REFERENCES books(id) ON DELETE CASCADE) CHARACTER SET utf8mb4');
 await pool.query('CREATE TABLE IF NOT EXISTS course_lessons(id INT AUTO_INCREMENT PRIMARY KEY, course_id INT NOT NULL, title VARCHAR(200) NOT NULL, url VARCHAR(500) NOT NULL, sort_order INT NOT NULL DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 await pool.query('CREATE TABLE IF NOT EXISTS user_stats(user_id INT NOT NULL PRIMARY KEY, q INT NOT NULL DEFAULT 0, r INT NOT NULL DEFAULT 0, w INT NOT NULL DEFAULT 0, e INT NOT NULL DEFAULT 0, last_k VARCHAR(24) NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4');
 await pool.query('CREATE TABLE IF NOT EXISTS settings(k VARCHAR(50) NOT NULL PRIMARY KEY, v TEXT) CHARACTER SET utf8mb4');
 await pool.query(ACTIVITY_T);
 await pool.query(READS_T);
 await pool.query(LIVEAT_T);
 await pool.query(UANS_T);
 // Vocab Baaz: বই (Barron's 333 ইত্যাদি) → গ্রুপ (১০টি করে শব্দ) → শব্দ। কুইজ / Table মিলাও / Exam এই শব্দগুলো থেকেই নিজে থেকে তৈরি হয়।
 await pool.query('CREATE TABLE IF NOT EXISTS vocab_books(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, group_count INT NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 await pool.query('CREATE TABLE IF NOT EXISTS vocab_words(id INT AUTO_INCREMENT PRIMARY KEY, book_id INT NOT NULL, group_no INT NOT NULL DEFAULT 1, pos INT NOT NULL DEFAULT 0, word VARCHAR(120) NOT NULL, pos_tag VARCHAR(30) NOT NULL DEFAULT \'\', pron VARCHAR(160) NOT NULL DEFAULT \'\', bn VARCHAR(300) NOT NULL DEFAULT \'\', en VARCHAR(500) NOT NULL DEFAULT \'\', syn VARCHAR(400) NOT NULL DEFAULT \'\', ant VARCHAR(400) NOT NULL DEFAULT \'\', ex_en VARCHAR(500) NOT NULL DEFAULT \'\', ex_bn VARCHAR(500) NOT NULL DEFAULT \'\', image_url VARCHAR(255) NOT NULL DEFAULT \'\', image_credit VARCHAR(80) NOT NULL DEFAULT \'\', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_vw_group(book_id,group_no,pos), FOREIGN KEY(book_id) REFERENCES vocab_books(id) ON DELETE CASCADE) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 try{await pool.query('ALTER TABLE live_attempts DROP FOREIGN KEY live_attempts_ibfk_1')}catch(e){} // আগের সংস্করণে FK ছিল; admin(id=0) এর জন্য সরানো
 await pool.query('CREATE TABLE IF NOT EXISTS live_presence(sid VARCHAR(40) NOT NULL, kind ENUM(\'study\',\'exam\') NOT NULL, exam_id INT NOT NULL DEFAULT 0, last_seen BIGINT NOT NULL, PRIMARY KEY(sid,kind), INDEX idx_live_seen(kind,last_seen)) CHARACTER SET utf8mb4');
 // PF ID backfill: admin = PF00001, baki sobai PF00002 theke join-er sequence onujayi
 {const[miss]=await pool.query("SELECT id,role FROM users WHERE pf_no IS NULL ORDER BY (role='admin') DESC,id ASC");
  if(miss.length){const[[m]]=await pool.query('SELECT MAX(pf_no) m FROM users'),[[o]]=await pool.query('SELECT COUNT(*) c FROM users WHERE pf_no=1');let n=Math.max(1,m.m||0),one=!!o.c;
   for(const u of miss){const v=u.role==='admin'&&!one?(one=true,1):++n;await pool.query('UPDATE users SET pf_no=? WHERE id=?',[v,u.id])}}}
 // sample data sudhu EKBAR (prothom bar) dhoke -- admin sob muchle server restart e abar fire ashe na
 const cnt=async t=>(await pool.query('SELECT COUNT(*) c FROM '+t))[0][0].c;
 const once=async(k,t,fn)=>{const[[f]]=await pool.query('SELECT COUNT(*) c FROM settings WHERE k=?',['seed_'+k]);if(!f.c){if(!await cnt(t))await fn();await pool.query("INSERT IGNORE INTO settings(k,v) VALUES(?,'1')",['seed_'+k])}};
 await once('notices','notices',()=>pool.query('INSERT INTO notices(text) VALUES(?),(?)',['আজ রাত ৯টায় ফ্রি লাইভ মডেল টেস্ট — এসএসসি পদার্থবিজ্ঞান।','নতুন ২০০০+ প্রশ্ন যোগ হয়েছে প্রশ্নব্যাংকে।']));
 await once('questions','questions',async()=>{for(const s of SEED)await pool.query('INSERT INTO questions(subject,chapter,tag,question,option_a,option_b,option_c,option_d,answer,explanation) VALUES(?,?,?,?,?,?,?,?,?,?)',[s[0],s[1],s[2],s[3],...s[4],s[5],s[6]]);});

 // Vocab Baaz এর শুরুর ৬টি বই (একবারই; পরে admin → Vocab Baaz থেকে নাম/গ্রুপ সংখ্যা বদলানো বা নতুন বই যোগ করা যায়)
 await once('vocab_books','vocab_books',()=>pool.query('INSERT INTO vocab_books(name,group_count,sort_order) VALUES ?',[[["Barron's 333",34,1],["Barron's 800",80,2],['GMAT 28 Group',28,3],['Word Smart',50,4],['Magoosh 1000',100,5],['Previous Question',0,6]]]));
 await once('courses','courses',()=>pool.query('INSERT INTO courses(title,tag,lessons,duration,price,is_free,description,syllabus) VALUES ?',[[
 ['BCS প্রিলি ক্র্যাশ কোর্স','BCS / Jobs',24,'৩ মাস','৳১৫০০',0,'বাংলা, ইংরেজি, গণিত ও সাধারণ জ্ঞান — বিসিএস প্রিলিমিনারির জন্য সম্পূর্ণ প্রস্তুতি এক কোর্সে।','বাংলা ব্যাকরণ ইন্টেনসিভ|ইংরেজি Grammar ও Vocabulary|গাণিতিক যুক্তি ও মানসিক দক্ষতা|সাধারণ জ্ঞান — বাংলাদেশ ও আন্তর্জাতিক'],
 ['SSC পদার্থবিজ্ঞান ফাউন্ডেশন','SSC',18,'৬ সপ্তাহ','ফ্রি',1,'SSC পরীক্ষার্থীদের জন্য পদার্থবিজ্ঞানের মূল ধারণাগুলো সহজ ভাষায়, উদাহরণসহ।','ভেক্টর|গতি ও বল|কাজ, ক্ষমতা ও শক্তি|তরঙ্গ ও শব্দ'],
 ['HSC রসায়ন মাস্টারক্লাস','HSC',30,'৪ মাস','৳১২০০',0,'HSC ও ভর্তি পরীক্ষা উপযোগী রসায়নের অধ্যায়ভিত্তিক বিস্তারিত আলোচনা ও প্রশ্ন অনুশীলন।','মৌলের পর্যায়বৃত্ত ধর্ম|রাসায়নিক বন্ধন|জৈব রসায়ন|তড়িৎ রসায়ন']]]));
// একবারই: "The Last Dance for Medi" ফ্রি কোর্স + পরীক্ষার রুটিন ইমেজ (admin পরে কোর্স থেকে সম্পাদনা/মুছতে পারবে)
 {const[[f]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='seed_lastdance2'");
  if(!f.c){const[[h]]=await pool.query("SELECT COUNT(*) c FROM courses WHERE title='The Last Dance for Medi'");
   if(!h.c)await pool.query('INSERT INTO courses(title,tag,lessons,duration,price,is_free,description,syllabus,category,old_price,badge,sort_order,routine_img,is_premium) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1)',['The Last Dance for Medi','Medi Exam Batch',24,'১৫ নভেম্বর – ৯ ডিসেম্বর ২০২৬','ফ্রি',1,'বিনামূল্যে Medi Exam Batch — প্রতিদিন রুটিন অনুযায়ী টাস্ক ও রাত ১০টায় লাইভ পরীক্ষা, সেন্ট্রাল মেরিট এবং ব্যাখ্যাসহ সলভ।',['প্রতিদিন রুটিন অনুযায়ী টাস্ক দেওয়া এবং নেওয়া হবে।','প্রতিদিন রাত দশটায় লাইভ পরীক্ষার লিংক দেওয়া হবে।','টাস্ক শেষ করলে পরীক্ষায় ৮০% নাম্বার তোলা সম্ভব। কোনো পরীক্ষায় ৭০% এর কম মার্কস পেলে ব্যাচ থেকে রিমুভ করে দেওয়া হবে।','সেন্ট্রাল মেরিট দেওয়া হবে মার্কস অনুযায়ী।','পরীক্ষার নির্দিষ্ট সময় পর রেজাল্টের সাথে ব্যাখ্যাসহ সলভ দেওয়া হবে।','আমাদের app এ আনলিমিটেড চর্চা করতে পারবে বিনামূল্যে।','টাস্কসহ সব আপডেট পেতে Telegram চ্যানেলে যুক্ত থাকতে হবে। চ্যানেলের লিংক Contact এ আছে।'].join('|'),'','1499','ফ্রি',-1,'img/lastdance-schedule.png|img/lastdance-modeltest.png']);
   else await pool.query("UPDATE courses SET old_price='1499' WHERE title='The Last Dance for Medi' AND old_price=''");
   await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('seed_lastdance2','1')")}}
  // একবারই: আগের পেইড / কাটা-দামওয়ালা কোর্সগুলোকে প্রিমিয়াম চিহ্নিত করা (এরপর admin কোর্স ফর্ম থেকেই বাছবে)
 {const[[f]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='seed_premflag'");
  if(!f.c){await pool.query("UPDATE courses SET is_premium=1 WHERE is_free=0 OR old_price<>''");await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('seed_premflag','1')")}}
  await once('exams','exams',()=>pool.query('INSERT INTO exams(title,sub,year,duration_min) VALUES ?',[[['৪৩তম BCS প্রিলি','বাংলা + ইংরেজি + GK · ১০০টি MCQ','২০২৪',40],['৪২তম BCS প্রিলি','সকল বিষয় · ১০০টি MCQ','২০২৩',40],['SSC 2023','বাংলা + গণিত · ৫০টি MCQ','২০২৩',25],['HSC 2023','বাংলা + পদার্থ · ৫০টি MCQ','২০২৩',25]]]));
 {const[[f]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='seed_mentors'"); // admin sob mentor muchle abar sample seed hobe na
  if(!f.c){if(!await cnt('mentors'))await pool.query('INSERT INTO mentors(name,kind,role,email,photo_url) VALUES ?',[[['Md. Anwar Hossain','founder','Founder','anwar183795@gmail.com','img/founder.jpg'],['Fatema Tuz Zohora','teacher',"Cox's Bazar Medical College",null,'img/mascot-study.jpg']]]);await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('seed_mentors','1')")}}
 // CTO (ওয়েবসাইট যিনি বানিয়েছেন) — একবারই যোগ হয়; নাম/ছবি Admin → মেন্টর থেকে বদলানো যায়
 {const[[f]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='seed_cto'");
  if(!f.c){const[[h]]=await pool.query("SELECT COUNT(*) c FROM mentors WHERE kind='cto'");if(!h.c)await pool.query('INSERT INTO mentors(name,kind,role,email,photo_url) VALUES(?,?,?,?,?)',['Paraffin CTO','cto','CTO & Web Developer',null,'img/cto.jpg']);await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('seed_cto','1')")}}
 // একবারই: আগের ক্যাটাগরিহীন কোর্স/পরীক্ষা/বই/নোটিশ কে তার লেখা দেখে ক্যাটাগরি দেওয়া (BCS→bcs, SSC→ssc_*, HSC→hsc_*, ভর্তি→adm_*). মেলে না এমনগুলো "সবার জন্য" থাকে; admin পরে বদলাতে পারবে।
 try{const[[f]]=await pool.query("SELECT COUNT(*) c FROM settings WHERE k='cat_backfill'");if(!f.c){
  const guess=s=>{s=String(s||'');const o=new Set();if(/BCS|বিসিএস/i.test(s))o.add('bcs');if(/SSC|এসএসসি/i.test(s))['ssc_science','ssc_arts','ssc_commerce'].forEach(x=>o.add(x));if(/HSC|এইচএসসি/i.test(s))['hsc_science','hsc_arts','hsc_commerce'].forEach(x=>o.add(x));if(/ভর্তি|admission/i.test(s))['adm_medical','adm_varsity','adm_varsity_arts','adm_varsity_commerce','adm_engineering','adm_nursing'].forEach(x=>o.add(x));return[...o].join(',')};
  for(const[tb,cols]of[['courses',['title','tag','description']],['exams',['title','sub']],['books',['title']],['notices',['text']]]){const[rs]=await pool.query('SELECT id,'+cols.join(',')+' FROM '+tb+" WHERE category=''");for(const r of rs){const c=guess(cols.map(k=>r[k]).join(' '));if(c)await pool.query('UPDATE '+tb+' SET category=? WHERE id=?',[c,r.id])}}
  await pool.query("INSERT IGNORE INTO settings(k,v) VALUES('cat_backfill','1')")}}catch(e){console.error('migrate cat_backfill',e.message)}
 await pool.query("INSERT INTO settings(k,v) VALUES('schema_ver',?) ON DUPLICATE KEY UPDATE v=VALUES(v)",[SCHEMA_VER]);
 }
 if(process.env.ADMIN_PHONE&&process.env.ADMIN_PASSWORD){const[[u]]=await pool.query('SELECT id FROM users WHERE phone=?',[process.env.ADMIN_PHONE]);
  if(!u)await pool.query("INSERT INTO users(name,phone,password_hash,role,pf_no) VALUES('Admin',?,?,'admin',?)",[process.env.ADMIN_PHONE,await bcrypt.hash(process.env.ADMIN_PASSWORD,10),await nextPf(true)]);}
}
// freedb e max_user_connections khub kom (Vercel e protita instance alada connection khole) -- limit hit korle kichukkhon opekkha kore abar try kori
const busy=e=>e&&(e.errno===1203||e.code==='PROTOCOL_CONNECTION_LOST'||e.code==='ECONNRESET'||/closed state|Can't add new command/i.test(e.message||'')||e.code==='ER_USER_LIMIT_REACHED'||/max_user_connections|Too many connections/i.test(e.message||''));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const query=async(...x)=>{for(let i=0;;i++){try{await(ready||(ready=init()))}catch(e){ready=null;if(busy(e)&&i<5){await sleep(400*(i+1));continue}throw e}
  try{return await pool.query(...x)}catch(e){if(busy(e)&&i<5){try{await pool.end()}catch(_){}pool=null;ready=null;await sleep(400*(i+1));continue}throw e}}};
module.exports={ACTIVITY_T,READS_T,LIVEAT_T,UANS_T,fixUsers:async()=>{await query('SELECT 1');return fixUsers()},query,nextPf:async a=>{await query('SELECT 1');return nextPf(a)}};
