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
