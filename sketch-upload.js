// Модел Д — генерирање од слика или скица.
// Користење во index.html:
//   <script>
//     window.MODELD_API = 'https://modeld-production.up.railway.app';
//     window.modeldOnResult = function (data) { /* истата функција што ги прикажува одговорите од /api/generate */ };
//   </script>
//   <script src="sketch-upload.js"></script>
// Одговорот од /api/generate-image има ист облик како /api/generate (status, stl_url, stats, supports, gcode_url...).
(function () {
  var API = (window.MODELD_API || '').replace(/\/$/, '');
  var css = '\
#md-fab{position:fixed;left:18px;bottom:18px;z-index:9998;background:#38bdf8;color:#04121f;border:0;border-radius:99px;padding:11px 16px;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.4)}\
#md-ov{position:fixed;inset:0;background:rgba(2,8,20,.78);z-index:9999;display:none;align-items:center;justify-content:center;padding:14px}\
#md-box{background:#0b1426;color:#e6edf7;border:1px solid #1e3050;border-radius:16px;width:min(560px,100%);max-height:96vh;overflow:auto;padding:18px;font:14px system-ui,sans-serif}\
#md-box h3{margin:0 0 12px;font-size:17px}\
.md-tabs{display:flex;gap:8px;margin-bottom:12px}\
.md-tab{flex:1;background:#12203a;color:#9fb3d1;border:1px solid #1e3050;border-radius:10px;padding:9px;cursor:pointer;font:600 13px system-ui}\
.md-tab.on{background:#38bdf8;color:#04121f;border-color:#38bdf8}\
#md-cv{width:100%;aspect-ratio:1/1;background:#fff;border-radius:10px;touch-action:none;cursor:crosshair;display:block}\
#md-prev{width:100%;max-height:300px;object-fit:contain;background:#12203a;border-radius:10px;display:none;margin-top:10px}\
.md-row{display:flex;gap:10px;align-items:center;margin:10px 0;flex-wrap:wrap}\
.md-row label{color:#9fb3d1;font-size:13px}\
.md-row input[type=number],.md-row select{background:#12203a;color:#e6edf7;border:1px solid #1e3050;border-radius:8px;padding:7px 9px;width:90px}\
.md-btn{background:#12203a;color:#e6edf7;border:1px solid #1e3050;border-radius:10px;padding:9px 14px;cursor:pointer;font:600 13px system-ui}\
.md-btn.pri{background:#38bdf8;color:#04121f;border-color:#38bdf8}\
.md-btn:disabled{opacity:.5;cursor:not-allowed}\
#md-msg{margin-top:10px;color:#9fb3d1;font-size:13px;min-height:18px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var fab = document.createElement('button'); fab.id = 'md-fab'; fab.textContent = '📷 Слика / ✏️ Скица';
  var ov = document.createElement('div'); ov.id = 'md-ov';
  ov.innerHTML = '<div id="md-box">\
<h3>3D модел од слика или скица</h3>\
<div class="md-tabs"><button class="md-tab on" data-t="up">📷 Качи слика</button><button class="md-tab" data-t="sk">✏️ Нацртај скица</button></div>\
<div id="md-up"><input type="file" id="md-file" accept="image/png,image/jpeg,image/webp"><img id="md-prev" alt=""></div>\
<div id="md-sk" style="display:none"><canvas id="md-cv" width="640" height="640"></canvas>\
<div class="md-row"><label>Дебелина</label><input type="range" id="md-bw" min="2" max="24" value="6"><button class="md-btn" id="md-er">Гумичка</button><button class="md-btn" id="md-cl">Исчисти</button></div></div>\
<div class="md-row"><label>Висина (мм)</label><input type="number" id="md-h" min="15" max="220" value="80"><label>Пластика</label><select id="md-mat"><option>PLA</option><option>PETG</option><option>ABS</option><option>TPU</option></select></div>\
<div class="md-row"><button class="md-btn pri" id="md-go">Генерирај 3D</button><button class="md-btn" id="md-x">Затвори</button></div>\
<div id="md-msg"></div></div>';
  document.body.appendChild(fab); document.body.appendChild(ov);

  var $ = function (id) { return document.getElementById(id); };
  var mode = 'up', imgData = null, drawing = false, erase = false, last = null;
  var cv = $('md-cv'), ctx = cv.getContext('2d');
  function resetCanvas() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
  resetCanvas();

  function setMode(m) {
    mode = m; $('md-up').style.display = m === 'up' ? '' : 'none'; $('md-sk').style.display = m === 'sk' ? '' : 'none';
    Array.prototype.forEach.call(ov.querySelectorAll('.md-tab'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === m); });
  }
  Array.prototype.forEach.call(ov.querySelectorAll('.md-tab'), function (b) { b.onclick = function () { setMode(b.getAttribute('data-t')); }; });
  fab.onclick = function () { ov.style.display = 'flex'; };
  $('md-x').onclick = function () { ov.style.display = 'none'; };

  function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
  cv.addEventListener('pointerdown', function (e) { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); dot(last); });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing) return; var p = pos(e);
    ctx.strokeStyle = erase ? '#fff' : '#000'; ctx.lineWidth = +$('md-bw').value * (erase ? 2.5 : 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
  });
  function dot(p) { ctx.fillStyle = erase ? '#fff' : '#000'; ctx.beginPath(); ctx.arc(p.x, p.y, +$('md-bw').value / 2 * (erase ? 2.5 : 1), 0, 7); ctx.fill(); }
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { cv.addEventListener(ev, function () { drawing = false; }); });
  $('md-er').onclick = function () { erase = !erase; this.textContent = erase ? 'Пенкало' : 'Гумичка'; };
  $('md-cl').onclick = resetCanvas;

  // слика: намали на макс. 1024px, JPEG 0.9
  $('md-file').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { $('md-msg').textContent = 'Дозволени се PNG, JPG или WEBP.'; return; }
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      var s = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      imgData = c.toDataURL('image/jpeg', 0.9); $('md-prev').src = imgData; $('md-prev').style.display = 'block'; $('md-msg').textContent = '';
      URL.revokeObjectURL(url);
    };
    im.src = url;
  };

  $('md-go').onclick = async function () {
    var data = mode === 'sk' ? cv.toDataURL('image/png') : imgData;
    if (!data) { $('md-msg').textContent = 'Прво качи слика или нацртај скица.'; return; }
    if (!API) { $('md-msg').textContent = 'Нема поставено window.MODELD_API.'; return; }
    var btn = this; btn.disabled = true; $('md-msg').textContent = 'Генерирам… (1–3 минути, не го затворај прозорецот)';
    try {
      var r = await fetch(API + '/api/generate-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: data, target_height_mm: +$('md-h').value || 80, material: $('md-mat').value })
      });
      var j = await r.json();
      if (j.status === 'ready') {
        ov.style.display = 'none'; $('md-msg').textContent = '';
        if (typeof window.modeldOnResult === 'function') window.modeldOnResult(j);
        else document.dispatchEvent(new CustomEvent('modeld-result', { detail: j }));
      } else { $('md-msg').textContent = j.message || 'Грешка при генерирање.'; }
    } catch (e) { $('md-msg').textContent = 'Грешка при поврзување со серверот.'; }
    btn.disabled = false;
  };
})();
