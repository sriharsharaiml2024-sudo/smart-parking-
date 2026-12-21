const RATE = 50; // rupees per hour
const VEHICLES = ['car', 'truck', 'bus', 'motorcycle'];
const $ = id => document.getElementById(id);
const video = $('video'), canvas = $('overlay'), ctx = canvas.getContext('2d');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let slots = load('slots', []);      // boxes stored as fractions (0-1) of the video
let bookings = load('bookings', []);
let history = load('history', {});  // { hour: {sum, n} }
let model, live = false, drawing = false, anchor = null, draft = null, lastSample = 0;

const activeBooking = i => bookings.find(b => b.slot === i && b.end > Date.now());
const state = i => activeBooking(i) ? 'booked'
  : !live || slots[i].occupied === undefined ? 'unknown'
  : slots[i].occupied ? 'occupied' : 'free';

let stream = null, demo = false, loopId = 0;

function stopSource() {
  live = false; loopId++;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; video.pause(); video.removeAttribute('src'); video.srcObject = null;
  $('stage').classList.remove('live', 'demo');
}
async function begin(label) {
  $('status').textContent = 'Loading AI model…';
  model = model || await cocoSsd.load();
  live = true; $('draw').disabled = false;
  $('stage').classList.add('live');
  $('stage').classList.toggle('demo', demo);
  $('status').textContent = label + ' Tap "Mark a slot", then drag a box over a parking space.';
  detect();
}

$('start').onclick = async () => {
  stopSource(); demo = false;
  try {
    $('status').textContent = 'Opening camera…';
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false });
    video.srcObject = stream;
    await video.play();
    stream.getVideoTracks()[0].onended = () => { stopSource(); render(); };
    await begin('Camera is live.');
  } catch (e) {
    $('status').textContent = 'Could not start: ' + e.message + '. Allow camera access and use https or localhost.';
  }
};

async function playDemo(src) {
  stopSource(); demo = true;
  try {
    $('status').textContent = 'Loading demo video…';
    video.loop = true; video.src = src;
    await video.play();
    await begin('Demo video is playing (it does not feed the forecast).');
  } catch (e) {
    demo = false; stopSource();
    $('status').textContent = 'Could not play the video. Add a file named demo.mp4 next to index.html, or use Upload video.';
  }
}
$('demo').onclick = () => playDemo('demo.mp4');
$('upload').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; if (f) playDemo(URL.createObjectURL(f)); e.target.value = ''; };

async function detect(id = ++loopId) {
  if (!live || id !== loopId) return;
  const w = video.videoWidth, h = video.videoHeight;
  const found = (await model.detect(video, 30, 0.4)).filter(p => VEHICLES.includes(p.class));
  if (!live || id !== loopId) return;
  slots.forEach(s => {
    // occupied when the centre of a detected vehicle lies inside the slot
    const hit = found.some(({ bbox: [x, y, bw, bh] }) => {
      const cx = (x + bw / 2) / w, cy = (y + bh / 2) / h;
      return cx > s.x && cx < s.x + s.w && cy > s.y && cy < s.y + s.h;
    });
    // require 3 matching frames so the status does not flicker
    s.streak = hit === s.last ? (s.streak || 0) + 1 : 1;
    s.last = hit;
    if (s.streak >= 3) s.occupied = hit;
  });
  record();
  paint(found);
  render();
  setTimeout(() => detect(id), 700);
}

function record() {
  if (demo) return;
  const known = slots.map((_, i) => state(i)).filter(s => s !== 'unknown');
  if (!known.length || Date.now() - lastSample < 60000) return;
  lastSample = Date.now();
  const hour = new Date().getHours();
  const rec = history[hour] || { sum: 0, n: 0 };
  rec.sum += known.filter(s => s !== 'free').length / known.length;
  rec.n++;
  history[hour] = rec;
  save('history', history);
}

function paint(found = []) {
  canvas.width = video.videoWidth || canvas.clientWidth;
  canvas.height = video.videoHeight || canvas.clientHeight;
  const W = canvas.width, H = canvas.height;
  ctx.lineWidth = 4;
  ctx.font = '600 22px Barlow, sans-serif';
  slots.forEach((s, i) => {
    const color = { free: '#2fd07a', unknown: '#aaa' }[state(i)] || '#ff5a50';
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.strokeRect(s.x * W, s.y * H, s.w * W, s.h * H);
    ctx.fillText('S' + (i + 1), s.x * W + 6, s.y * H + 24);
  });
  ctx.strokeStyle = '#f2c230';
  found.forEach(p => ctx.strokeRect(...p.bbox));
  if (draft) ctx.strokeRect(draft.x * W, draft.y * H, draft.w * W, draft.h * H);
}

const point = e => {
  const r = canvas.getBoundingClientRect();
  const clamp = v => Math.min(1, Math.max(0, v));
  return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
};
$('draw').onclick = () => { drawing = true; canvas.classList.add('drawing'); $('status').textContent = 'Drag across one parking space.'; };
canvas.onpointerdown = e => { if (drawing) { anchor = point(e); canvas.setPointerCapture(e.pointerId); } };
canvas.onpointermove = e => {
  if (!anchor) return;
  const p = point(e);
  draft = { x: Math.min(p.x, anchor.x), y: Math.min(p.y, anchor.y),
            w: Math.abs(p.x - anchor.x), h: Math.abs(p.y - anchor.y) };
  paint();
};
canvas.onpointerup = canvas.onpointercancel = () => {
  if (draft && draft.w > 0.03 && draft.h > 0.03) {
    slots.push(draft);
    save('slots', slots);
    $('status').textContent = 'Slot S' + slots.length + ' added.';
  }
  anchor = draft = null; drawing = false;
  canvas.classList.remove('drawing');
  paint(); render();
};
$('clear').onclick = () => {
  if (slots.some((_, i) => activeBooking(i))) {
    $('status').textContent = 'Cancel active bookings before removing slots.';
    return;
  }
  slots = []; save('slots', slots); paint(); render();
};

function render() {
  $('slots').replaceChildren(...slots.map((_, i) => {
    const d = document.createElement('div');
    d.className = 'slot ' + state(i);
    d.innerHTML = `<b>S${i + 1}</b><span>${state(i)}</span>`;
    return d;
  }));
  if (!slots.length) $('slots').textContent = 'No slots yet. Start the camera and mark your parking spaces.';

  const st = slots.map((_, i) => state(i));
  $('cFree').textContent = st.filter(x => x === 'free').length;
  $('cBusy').textContent = st.filter(x => x === 'occupied').length;
  $('cBooked').textContent = st.filter(x => x === 'booked').length;
  const chosen = $('slot').value;
  const free = slots.map((_, i) => i).filter(i => state(i) === 'free');
  const options = free.map(i => new Option('S' + (i + 1), i));
  // only rebuild when the free list changes, so an open dropdown stays open
  if ($('slot').dataset.free !== free.join()) {
    $('slot').replaceChildren(...options);
    $('slot').dataset.free = free.join();
    if (free.includes(+chosen) && chosen !== '') $('slot').value = chosen;
  }

  $('bookings').replaceChildren(...bookings.filter(b => b.end > Date.now()).map(b => {
    const li = document.createElement('li'), btn = document.createElement('button');
    li.textContent = `S${b.slot + 1}, ${b.vehicle} (${b.name}), ₹${b.charge}, until ${new Date(b.end).toLocaleString()} `;
    btn.textContent = 'Cancel booking';
    btn.onclick = () => { bookings = bookings.filter(x => x !== b); save('bookings', bookings); render(); };
    li.append(btn);
    return li;
  }));
}

$('hours').oninput = () => $('charge').textContent = '₹' + RATE * (Math.ceil(+$('hours').value) || 0);
$('form').onsubmit = e => {
  e.preventDefault();
  const slot = $('slot').value, hours = +$('hours').value;
  if (slot === '' || state(+slot) !== 'free') {
    $('message').textContent = 'No free slot selected. The camera must be running and show a free slot.';
    return;
  }
  bookings.push({ slot: +slot, name: $('name').value, vehicle: $('vehicle').value.toUpperCase(),
                  charge: hours * RATE, end: Date.now() + hours * 3600000 });
  save('bookings', bookings);
  $('message').textContent = `Slot S${+slot + 1} booked. Pay ₹${hours * RATE} at the counter.`;
  e.target.reset();
  $('charge').textContent = '₹' + RATE;
  render();
};

function forecast() {
  $('forecast').replaceChildren(...[1, 2, 3, 4, 5, 6].map(n => {
    const hour = (new Date().getHours() + n) % 24;
    const rec = history[hour];
    // fallback curve until real data exists: busy by day, quiet at night
    const busy = rec ? rec.sum / rec.n : hour >= 9 && hour < 20 ? 0.7 : 0.25;
    const pct = Math.round((1 - busy) * 100);
    const row = document.createElement('div');
    row.className = 'bar';
    row.innerHTML = `<span>${hour}:00</span><div><i class="${pct < 30 ? 'low' : ''}" style="width:${pct}%"></i></div><span>${pct}% ${rec ? 'free' : 'estimate'}</span>`;
    return row;
  }));
}

render();
forecast();
setInterval(() => { render(); forecast(); }, 30000);
