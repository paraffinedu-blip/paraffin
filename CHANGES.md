# Paraffin — Live exam fix (2026-11-15)

Changed files:
- routes/results.js  : finalizeExpired() — time-shesh hoye jaoa unsubmitted live attempt gulo nije theke results e jay
- routes/admin.js    : GET /results e finalize; notun GET /results/sig (live update er jonno)
- routes/content.js  : /exams?id=ID — share link e category bypass
- public/admin/admin.js    : exam list e "🔗 লিংক" button, modal e link box, save korle link auto copy
- public/admin/results.js  : 10 sec e auto refresh + "এখন N জন পরীক্ষা দিচ্ছে"
- public/admin/index.html  : cache version bump
- public/js/app.js   : /?live=ID link handler (login -> Exam -> Live Exam -> oi exam highlight)
- public/css/style.css : highlight animation

Deploy: kono DB migration lagbe na. Deploy er por admin page hard refresh dao.

## Update 2 — admin/teacher account diye exam dile result ashto na
- routes/results.js : admin/teacher (DB user, id>0) er result o save hoy (age shudhu student er hoto)
- routes/admin.js   : ফলাফল list o sig e admin/teacher er result dekhay
Note: .env er ADMIN_PHONE/ADMIN_PASSWORD wala "env admin" (id=0) er result save hoy na — DB te thaka account diye dite hobe.

## Update 3 — Upcoming live exam e 3D countdown
- public/js/app.js  : cdCard()/cdTick() — Exam -> Live Exam -> Upcoming card e countdown (দিন/ঘণ্টা/মিনিট/সেকেন্ড); shesh 1 minute e orange "hot", shesh 10 sec e kanpe; 0 hole nije server theke list ene Join Now dekhay
- public/css/style.css : .cdc / .cd-* (3D key-tile, flip animation, Do or Die er moto hard-shadow)

## Update 4 — Answer Sheet download + 3D Mentor page + CTO WhatsApp / Hire me
- db.js : mentors e whatsapp, website column (auto migration; SCHEMA_VER bump kora hoyeche); CTO te 01933141533 auto set
- routes/admin.js : GET /admin/exams/:id/sheet (prosno + uttor + byakkha); mentor create/update e whatsapp/website
- routes/content.js : /mentors e whatsapp, website
- public/admin/admin.js : exam list e "📄 Answer Sheet" button (PDF/print + HTML download, uttor/byakkha toggle); mentor form e WhatsApp + Website field
- public/js/app.js : mentor() — 3D Founder/CTO card, 3D teacher card, WhatsApp + Hire me button
- public/css/style.css : .mt-* styles
Hire me link: Admin -> মেন্টর -> Ruhul Amin -> "ওয়েবসাইট লিংক" e tomar site er link dile oi link e jabe; na dile WhatsApp e message jabe.
- Update 5: Teacher card gulo-o Founder/CTO er moto 3D (violet theme) — app.js feat(), style.css .mt-f.te
- Update 6: CTO card theke number soriye 'Portfolio ↗' link (website field theke) — app.js acts(), style.css .mt-pf
- Update 7: Exam page shob 3D — tabs, Live card, Join Now, empty state, Upcoming, Previous list, mode modal (app.js exam()/liveBtn, style.css .ex3/.lvx/.lv3/.lvempty/.ex3r)
- Update 8: Preparation e প্রথম/দ্বিতীয় পত্র alada card er bodole ekta subject card (রসায়ন) er bhitore '১ম পত্র / ২য় পত্র' (accordion). subjPaper/subjBase e normalize('NFC') — DB er 'য়' (U+09DF) regex e match korto na (app.js qbankView, sgT; style.css .sjg*)

## Update 9 — Live shesh na howa porjonto uttor lukano + admin e "সময় লেগেছে"
- routes/content.js : live cholar somoy /exams/:id/questions e answer/answers/exp pathay na (hid:1); admin/teacher dekhe; live_end er por full
- public/js/app.js : submitHid()/liveHidHTML() — jomar por score + somoy + "উত্তর লুকানো" card; msExam/openExam(read) e live cholar somoy guard; saveResult(want)/sendResJ
- public/admin/results.js : "সময় লেগেছে" column (table + Excel + CSV)
- public/css/style.css : .lvr*

## Update 10 — Password vule gele Gmail e OTP
- mailer.js (notun) : Gmail SMTP (nodemailer) diye OTP mail
- package.json / package-lock.json : nodemailer add -> server e `npm install` dite hobe
- routes/auth.js : /forgot — account e email thakle 6 digit code mail e jay (10 min valid, 60 sec resend cooldown); email na thakle / mail setup na thakle ager moto admin request. /reset unchanged
- public/js/app.js + style.css : forgot screen — "কোড পাঠানো হয়েছে" card, resend countdown
- .env.example : SMTP_USER / SMTP_PASS (Gmail App Password) setup steps

## Update 11 — Admin প্রশ্নব্যাংক hang fix (দ্রুত ও smooth)
- public/admin/admin.js : প্রশ্ন একবার load হয়ে ৩ মিনিট cache থাকে (ফিল্টার/সার্চ/ট্যাব বদলালে আর নতুন করে ডাউনলোড হয় না; কোনো প্রশ্ন যোগ/এডিট/ডিলিট করলে cache নিজেই মুছে যায়); ৪টা পেজ একসাথে আসে; টেবিলে প্রথমে ১০০টি, "আরও দেখান" চাপলে আরও ১০০টি; সার্চ করলে শুধু টেবিল বদলায় (পুরো পেজ নয়, টাইপ করার সময় ফোকাস থাকে)
- server.js : /api GET response gzip (নতুন package লাগে না)
- public/admin/index.html : admin.js?v=42
Deploy: শুধু ফাইল আপলোড + server restart. DB migration লাগবে না। এরপর admin পেজ hard refresh (Ctrl+Shift+R)।

## Update 12 — Quiz পাতা ৩D + প্রশ্ন সংখ্যা বাছাই
- public/js/app.js : quiz() — ৩D বিষয়-কার্ড; উপরে "কয়টি প্রশ্নের কুইজ দেবে?" (10/20/30/50/100 চিপ + "অন্য" ঘরে নিজে লিখে, সর্বোচ্চ 200); বাছাই মনে থাকে (LS pf_qzn); কার্ডে "N টি প্রশ্ন" নিজে বদলায়; quizSub(s,b,n) এ n যোগ
- public/css/style.css : .qz3h/.qzc/.qz3i/.opt.qz3 (Exam পাতার মতো হার্ড-শ্যাডো ৩D)
- public/index.html : style.css?v=40, app.js?v=67
Deploy: শুধু ফাইল আপলোড; DB/server restart লাগবে না। Browser hard refresh দাও।
