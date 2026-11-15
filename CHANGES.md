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
