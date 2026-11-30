"use strict";
/* =====================================================================
   Estudio Tonverk · MIDI
   Monitor y tests · motor de reloj (interno / externo) · partes del taller
   por MIDI · arpegiador romántico · macros y pad XY · automatizaciones
   (curvas) con grabación desde el Tonverk · arreglo dirigido (Program
   Change + mutes).
   Usa globales de index.html y taller.js.
   ===================================================================== */

/* ---------- catálogo de CC (manual, apéndice D.1, columna de pistas de audio) ---------- */
const CC_LIST = [
  [10,'Pan (AMP)'],[89,'Volumen (AMP)'],[95,'Nivel de pista'],[88,'Overdrive (AMP)'],
  [44,'Envío FX 1'],[45,'Envío FX 2'],[46,'Envío FX 3'],
  [78,'Filtro base'],[79,'Filtro width'],[80,'Filtro stereo spread'],
  [70,'FLTR knob A'],[71,'FLTR knob B'],[72,'FLTR knob C'],[73,'FLTR knob D'],[74,'FLTR knob E'],[75,'FLTR knob F'],[76,'FLTR knob G'],[77,'FLTR knob H'],
  [83,'AMP attack'],[84,'AMP hold'],[85,'AMP decay'],[86,'AMP sustain'],[87,'AMP release'],
  [16,'SRC knob A'],[17,'SRC knob B'],[18,'SRC knob C'],[19,'SRC knob D'],[20,'SRC knob E'],[21,'SRC knob F'],[22,'SRC knob G'],[23,'SRC knob H'],
  [48,'FX1 knob A'],[49,'FX1 knob B'],[50,'FX1 knob C'],[51,'FX1 knob D'],[52,'FX1 knob E'],[53,'FX1 knob F'],[54,'FX1 knob G'],[55,'FX1 knob H'],
  [56,'FX2 knob A'],[57,'FX2 knob B'],[58,'FX2 knob C'],[59,'FX2 knob D'],[60,'FX2 knob E'],[61,'FX2 knob F'],[62,'FX2 knob G'],[63,'FX2 knob H'],
  [102,'Voice LFO1 speed'],[103,'Voice LFO1 mult'],[104,'Voice LFO1 depth'],[105,'Voice LFO2 speed'],[106,'Voice LFO2 mult'],[107,'Voice LFO2 depth'],
  [110,'MOD ENV depth'],[111,'FX LFO1 speed'],[112,'FX LFO1 mult'],[113,'FX LFO1 depth'],[114,'FX LFO2 speed'],[115,'FX LFO2 mult'],[116,'FX LFO2 depth'],
  [9,'Portamento time'],[65,'Portamento on/off'],[94,'Global mute'],[3,'TRIG note'],[4,'TRIG velocity'],[5,'TRIG length']
];
const CC_NAME = Object.fromEntries(CC_LIST);
const ccOptions = sel => CC_LIST.filter(([n]) => ![3,4,5,94,65].includes(n)).map(([n,l]) => `<option value="${n}" ${n===sel?'selected':''}>CC ${n} · ${l}</option>`).join('');
const TRACK_LABELS = ['T1','T2','T3','T4','T5','T6','T7','T8','Bus 1 (T9)','Bus 2 (T10)','Bus 3 (T11)','Bus 4 (T12)','Send 1 (T13)','Send 2 (T14)','Send 3 (T15)','Mix (T16)'];
const PART_NAMES = {chords:'Acordes', bass:'Bajo', mel:'Melodía', drums:'Batería', arp:'Arpegio romántico'};

/* ---------- configuración persistente ---------- */
let MX = Object.assign({
  inName:'', clock:'int', sendClock:true, sendTransport:true,
  trackCh:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16], pcCh:'auto',
  parts:{chords:{on:false,ch:'auto'}, bass:{on:false,ch:'auto'}, mel:{on:true,ch:'auto'}, drums:{on:false,ch:'auto'}, arp:{on:false,ch:'auto'}},
  arp:{pat:'nocturno', oct:2, human:0.4},
  tests:{},
  macros:null, xy:{x:{t:6,cc:44}, y:{t:6,cc:104}},
  lanes:null, arr:false, showClock:false
}, store.get('midiX', {}));
if(!MX.macros) MX.macros = [
  {name:'Tensión (build‑up)', val:0, tg:[{t:6,cc:44,a:10,b:100},{t:6,cc:104,a:64,b:110},{t:7,cc:45,a:0,b:90}]},
  {name:'Envío delay del lead', val:0, tg:[{t:7,cc:45,a:0,b:110}]},
  {name:'Bajar la música (bus 3)', val:0, tg:[{t:11,cc:95,a:110,b:50}]},
  {name:'Drive del bajo', val:0, tg:[{t:4,cc:88,a:0,b:60}]}
];
if(!MX.lanes) MX.lanes = [
  {on:false, t:6, cc:44, bars:8, shape:'exp', a:0, b:110, mode:'once', pts:null, rec:false},
  {on:false, t:7, cc:104, bars:4, shape:'sine', a:40, b:100, mode:'loop', pts:null, rec:false}
];
const saveMX = () => store.set('midiX', MX);
const autoCh = () => ch() + 1;                                // canal del panel de Armonía (AUTO CHANNEL)
const tCh = t => t==='auto' ? autoCh() : (MX.trackCh[t-1] || t);   // pista → canal MIDI (1–16)
const chOf = v => v==='auto' ? autoCh() : +v;

/* ---------- monitor ---------- */
let midiIn = null; const LOG = []; let clockSeen = 0, extBpm = 0, lastClockT = 0, clockIntervals = [];
function logMsg(dir, data){
  const st = data[0], type = st & 0xF0, c = (st & 0x0F) + 1;
  let txt;
  if(st===0xF8){ return; }
  else if(st===0xFA) txt = 'START'; else if(st===0xFB) txt = 'CONTINUE'; else if(st===0xFC) txt = 'STOP';
  else if(type===0x90 && data[2]>0) txt = `Nota ON  ${noteName(data[1])} (${data[1]}) vel ${data[2]}`;
  else if(type===0x80 || type===0x90) txt = `Nota OFF ${noteName(data[1])} (${data[1]})`;
  else if(type===0xB0) txt = `CC ${data[1]}${CC_NAME[data[1]]?' · '+CC_NAME[data[1]]:''} = ${data[2]}`;
  else if(type===0xC0) txt = `Program Change ${data[1]} → patrón ${'ABCDEFGH'[data[1]>>4]}${String((data[1]&15)+1).padStart(2,'0')}`;
  else if(type===0xE0) txt = `Pitch bend ${(data[2]<<7|data[1])-8192}`;
  else txt = [...data].map(x=>x.toString(16).padStart(2,'0')).join(' ');
  const ti = MX.trackCh.indexOf(c);
  const who = st < 0xF0 ? `canal ${c}${ti>=0?' ('+TRACK_LABELS[ti]+')':''}${c===autoCh()?' · AUTO':''}` : '';
  LOG.unshift({dir, txt, who, t: new Date().toLocaleTimeString('es-ES')});
  if(LOG.length > 150) LOG.length = 150;
  renderLogSoon();
}
let logTimer = null;
function renderLogSoon(){ if(logTimer) return; logTimer = setTimeout(() => { logTimer = null; renderLog(); }, 120); }
function renderLog(){
  const box = $('#mxLog'); if(!box) return;
  box.innerHTML = LOG.map(l => `<div class="ln ${l.dir}"><span>${l.t}</span><b>${l.dir==='in'?'⇠':'⇢'}</b> ${esc(l.txt)} <em>${esc(l.who)}</em></div>`).join('') || '<p class="small muted">Sin mensajes todavía. Gira un knob o toca una tecla en el Tonverk.</p>';
  $('#mxClock').textContent = clockSeen ? `Reloj entrante: ${extBpm ? fmt(extBpm,1)+' BPM' : 'detectado'}` : 'Sin reloj entrante';
}
/* envoltorio para registrar también lo que sale */
function out(data, ts){
  if(!midiOut) return false;
  try{ ts!=null ? midiOut.send(data, ts) : midiOut.send(data); }catch(e){ return false; }
  if(MX.logOut && data[0]!==0xF8) logMsg('out', data);
  return true;
}

/* ---------- conexión ---------- */
async function mxConnect(){
  if(!navigator.requestMIDIAccess){ $('#mxStatus').textContent = 'Este navegador no tiene Web MIDI. Usa Chrome y abre la app por HTTPS.'; return; }
  try{
    if(!midiAccess){ midiAccess = await navigator.requestMIDIAccess({sysex:false}); midiAccess.onstatechange = () => { fillOuts(); fillIns(); }; }
    fillOuts(); fillIns(); renderMx();
  }catch(e){ $('#mxStatus').textContent = 'Permiso MIDI denegado o no disponible: ' + e.message; }
}
function fillIns(){
  const sel = $('#mxIn'); if(!sel || !midiAccess) return;
  sel.innerHTML = '<option value="">— ninguna —</option>';
  let pick = null;
  midiAccess.inputs.forEach(i => { sel.add(new Option(i.name, i.id)); if(i.name===MX.inName || (!pick && /tonverk|elektron/i.test(i.name))) pick = i.id; });
  if(pick) sel.value = pick;
  selectIn();
  const so = $('#mxOut'); if(so){ so.innerHTML = $('#midiOut').innerHTML; so.value = $('#midiOut').value; }
}
function selectIn(){
  if(midiIn) midiIn.onmidimessage = null;
  const id = $('#mxIn').value; midiIn = id && midiAccess ? midiAccess.inputs.get(id) : null;
  if(midiIn){ MX.inName = midiIn.name; saveMX(); midiIn.onmidimessage = onIn; }
  renderMxStatus();
}
function renderMxStatus(){
  const s = $('#mxStatus'); if(!s) return;
  s.innerHTML = `Salida: <b>${midiOut ? esc(midiOut.name) : '—'}</b> · Entrada: <b>${midiIn ? esc(midiIn.name) : '—'}</b> · AUTO = canal ${autoCh()}`;
  s.className = 'status ' + (midiOut ? 'ok' : '');
}

/* ---------- entrada ---------- */
const inNotes = new Set();
function onIn(e){
  const d = e.data, st = d[0];
  if(st===0xF8){
    clockSeen = performance.now();
    if(lastClockT){ clockIntervals.push(e.timeStamp - lastClockT); if(clockIntervals.length>48) clockIntervals.shift();
      const avg = clockIntervals.reduce((a,b)=>a+b,0)/clockIntervals.length; if(avg>0) extBpm = 60000/(avg*24); }
    lastClockT = e.timeStamp;
    if(MX.clock==='ext' && ENG.running) engineTick(undefined);
    if(MX.showClock) renderLogSoon();
    return;
  }
  logMsg('in', d);
  if(st===0xFA && MX.clock==='ext'){ engineStart(true); }
  if(st===0xFB && MX.clock==='ext'){ ENG.running = true; renderEngine(); }
  if(st===0xFC && MX.clock==='ext'){ engineStop(true); }
  const type = st & 0xF0;
  if(type===0x90 && d[2]>0){ inNotes.add(d[1]); renderInChord(); }
  else if(type===0x80 || type===0x90){ inNotes.delete(d[1]); }
  if(type===0xB0) recordCC((st&15)+1, d[1], d[2]);
}
/* acorde entrante: reconoce lo que tocas en el Tonverk */
function identifyNotes(list){
  const notes = [...list].sort((a,b)=>a-b); if(notes.length<3) return null;
  const pcs = new Set(notes.map(n=>n%12)), bass = notes[0]%12; let best = null;
  for(let r=0;r<12;r++) for(const q in Q){
    if(Q[q].aug6) continue;
    const set = new Set(Q[q].i.map(i => (r+i)%12));
    if(set.size===pcs.size && [...set].every(p=>pcs.has(p))){ const sc = r===bass?0:1; if(!best || sc < best.sc) best = {r,q,sc}; }
  }
  if(!best) return null;
  const d = md(best.r - state.key), b = bass!==best.r ? md(bass - state.key) : undefined;
  return {d, q:best.q, b, rn: rnFor(d, best.q, b)};
}
let lastInChord = null;
function renderInChord(){
  const c = identifyNotes(inNotes); if(!c) return;
  lastInChord = c;
  const box = $('#mxInChord'); if(!box) return;
  box.innerHTML = `Acorde entrante: <b>${esc(chordName(c))}</b> <span class="muted small">${esc(c.rn)} en ${KEYNAMES[state.key]}</span> <button class="b sm" id="mxAddIn">Añadir a la progresión</button>`;
}

/* =====================================================================
   MOTOR: reloj interno o externo, 24 ticks por negra
   ===================================================================== */
const ENG = {running:false, tick:0, timer:null, nextT:0, loopEv:null, loopTicks:0, loopIdx:0, held:new Map(), chans:new Set(), arrStartBar:0, laneVals:{}};
const tickMs = () => 60000/(bpm()*24);
function rebuildLoop(){
  const L = loopBeats(); ENG.loopTicks = Math.round(L*24);
  const barsPerLoop = Math.ceil(L/4);
  let ev = [];
  if(state.chords.length){
    const parts = MX.parts, any = ['chords','bass','mel','drums'].some(p => parts[p].on);
    if(any){
      // generamos todas las partes del taller y filtramos las activas en MIDI
      const saved = {c:T.chords.on, b:T.bass.on, m:T.mel.on, d:T.drums.on};
      T.chords.on = parts.chords.on; T.bass.on = parts.bass.on; T.mel.on = parts.mel.on; T.drums.on = parts.drums.on;
      ev = buildAll(ENG.loopIdx*barsPerLoop);
      T.chords.on = saved.c; T.bass.on = saved.b; T.mel.on = saved.m; T.drums.on = saved.d;
    }
    if(parts.arp.on) ev = ev.concat(genRomArp());
  }
  const map = DRUM_MAP[T.drums.map], byTick = new Map();
  const put = (k, m) => { if(!byTick.has(k)) byTick.set(k, []); byTick.get(k).push(m); };
  ev.forEach(e => {
    const c = chOf(MX.parts[e.part].ch) - 1, n = e.part==='drums' ? map[e.d] : e.n;
    let on = Math.round(e.start*24), off = Math.max(on+1, Math.round((e.start+e.len)*24));
    if(on >= ENG.loopTicks) return; off = Math.min(off, ENG.loopTicks - 1);
    const jit = e.jit || 0;
    put(on, {d:[0x90|c, n, clamp(Math.round(e.vel),1,127)], jit}); put(off, {d:[0x80|c, n, 0], jit});
  });
  ENG.loopEv = byTick;
}
/* tick: ts = marca de tiempo (reloj interno) o undefined (externo = ahora) */
function engineTick(ts){
  const t = ENG.tick;
  if(MX.clock==='int' && MX.sendClock) out([0xF8], ts);
  if(ENG.loopTicks){
    const lt = t % ENG.loopTicks;
    if(lt===0 && t>0){ ENG.loopIdx++; rebuildLoop(); }
    const list = ENG.loopEv && ENG.loopEv.get(lt);
    if(list) list.forEach(m => {
      const key = (m.d[0]&15)+':'+m.d[1];
      if((m.d[0]&0xF0)===0x90){ if(ENG.held.has(key)) out([0x80|(m.d[0]&15), m.d[1], 0], ts); ENG.held.set(key, 1); ENG.chans.add(m.d[0]&15); }
      else ENG.held.delete(key);
      out(m.d, ts!=null ? ts + (m.jit||0) : (m.jit ? performance.now() + m.jit : undefined));
    });
  }
  lanesTick(t, ts);
  arrTick(t, ts);
  ENG.tick++;
  if(t % 24 === 0) requestAnimationFrame(renderEngine);
}
function engineStart(fromExt){
  if(!midiOut){ alert('Elige la salida MIDI (Tonverk) arriba.'); return; }
  engineStop(true, true);
  ENG.tick = 0; ENG.loopIdx = 0; ENG.running = true; ENG.laneVals = {};
  MX.lanes.forEach(l => { l.start = 0; });
  rebuildLoop();
  if(MX.arr) arrPrepare();
  if(MX.clock==='int'){
    const t0 = performance.now() + 60;
    if(MX.sendTransport) out([0xFA], t0);
    ENG.nextT = t0;
    ENG.timer = setInterval(() => { const lim = performance.now() + 120; while(ENG.nextT < lim){ engineTick(ENG.nextT); ENG.nextT += tickMs(); } }, 20);
  }
  renderEngine();
}
function engineStop(fromExt, quiet){
  if(ENG.timer){ clearInterval(ENG.timer); ENG.timer = null; }
  const was = ENG.running; ENG.running = false;
  if(midiOut){
    try{ if(midiOut.clear) midiOut.clear(); }catch(_){}
    if(was && MX.clock==='int' && MX.sendTransport && !fromExt) out([0xFC]);
    ENG.held.forEach((_, k) => { const [c,n] = k.split(':').map(Number); out([0x80|c, n, 0]); });
    ENG.chans.forEach(c => out([0xB0|c, 123, 0]));
  }
  ENG.held.clear(); ENG.chans.clear();
  if(!quiet) renderEngine();
}
function renderEngine(){
  const b = $('#mxPlay'); if(b) b.textContent = ENG.running ? '■ Parar' : (MX.clock==='ext' ? '● Esperando al Tonverk' : '▶ Play');
  const pos = $('#mxPos');
  if(pos){ const bar = Math.floor(ENG.tick/96)+1, beat = Math.floor((ENG.tick%96)/24)+1;
    pos.textContent = ENG.running ? `Compás ${bar} · tiempo ${beat}${MX.clock==='ext' && extBpm ? ' · '+fmt(extBpm,1)+' BPM (Tonverk)' : ' · '+bpm()+' BPM'}` : 'Parado'; }
  renderArrNow();
  drawLanes();
}

/* =====================================================================
   ARPEGIADOR ROMÁNTICO (sigue la progresión)
   ===================================================================== */
const ARP_PATS = {
  nocturno:{n:'Nocturno (bajo + abanico, corcheas)'},
  vaiven:{n:'Vaivén de vals (bajo – acorde – acorde)'},
  abanico:{n:'Abanico ascendente‑descendente (semicorcheas)'},
  arpa:{n:'Arpa rápida (seisillos)'},
  alberti:{n:'Bajo Alberti (grave‑agudo‑medio‑agudo)'}
};
function genRomArp(){
  const P = MX.arp, B = bpc(), ev = [], voices = voiceAll(), rng = mulberry32(ENG.loopIdx*131 + 17);
  const hum = P.human || 0;
  const push = (n, start, len, vel) => ev.push({part:'arp', n, start, len, vel: vel + (rng()*2-1)*18*hum, jit: rng()*14*hum});
  voices.forEach((v, i) => {
    const t0 = i*B, bass = v.bass, up = v.upper.slice().sort((a,b)=>a-b);
    const root = bass, pcs = [...new Set(up.map(n=>n%12))];
    const span = [];   // notas del acorde en abanico, desde el bajo hacia arriba
    for(let n = root; n <= root + 12*(P.oct+1); n++) if(pcs.includes(n%12) || n%12===root%12) span.push(n);
    const fan = span.filter((n,k) => k===0 || n - span[0] >= 7);   // abre el abanico (evita clusters graves)
    if(P.pat==='nocturno'){
      const seq = fan.slice(0, 6); const pat = seq.concat(seq.slice(1,-1).reverse());
      for(let s=0; s*0.5 < B; s++) push(pat[s%pat.length], t0+s*0.5, 0.55, s%pat.length===0 ? 96 : 72);
    } else if(P.pat==='vaiven'){
      const chord = up.slice(-3);
      for(let b=0; b<B; b++){ if(b%3===0) push(root, t0+b, 0.9, 100); else chord.forEach(n => push(n, t0+b, 0.45, 70)); }
    } else if(P.pat==='abanico'){
      const seq = fan.slice(0, 8), pat = seq.concat(seq.slice(1,-1).reverse());
      for(let s=0; s*0.25 < B; s++) push(pat[s%pat.length], t0+s*0.25, 0.3, s%4===0 ? 92 : 70);
    } else if(P.pat==='arpa'){
      const seq = fan.slice(0, 12);
      for(let s=0; s*(1/6) < B - 1e-6; s++) push(seq[s%seq.length], t0+s/6, 0.25, 64 + (s%seq.length)*4);
    } else {  // alberti
      const lo = up[0], mid = up[Math.floor(up.length/2)], hi = up[up.length-1], pat = [lo, hi, mid, hi];
      push(root, t0, B*0.95, 90);
      for(let s=0; s*0.25 < B; s++) push(pat[s%4], t0+s*0.25, 0.22, s%4===0 ? 84 : 66);
    }
  });
  return ev;
}
function previewArp(){
  stopAll(); const ac = audio(), spb = 60/bpm(), t0 = ac.currentTime+0.05;
  const save = ENG.loopIdx; genRomArp().forEach(e => synthNote(e.n, t0 + e.start*spb + (e.jit||0)/1000, e.len*spb, clamp(e.vel,1,127)/127)); ENG.loopIdx = save;
}

/* =====================================================================
   MACROS y PAD XY
   ===================================================================== */
const lastCC = {};
function sendCC(t, cc, v, ts){
  const c = tCh(t) - 1; v = clamp(Math.round(v), 0, 127);
  const k = c+':'+cc; if(lastCC[k]===v && ts==null) return; lastCC[k] = v;
  out([0xB0|c, cc, v], ts);
}
function applyMacro(i){
  const m = MX.macros[i];
  m.tg.forEach(g => sendCC(g.t, g.cc, g.a + (g.b - g.a)*m.val));
}
function xySend(x, y){
  sendCC(MX.xy.x.t, MX.xy.x.cc, x*127); sendCC(MX.xy.y.t, MX.xy.y.cc, (1-y)*127);
}

/* =====================================================================
   AUTOMATIZACIONES (curvas) sincronizadas con el reloj
   ===================================================================== */
const SHAPES = {up:'Rampa ↗', exp:'Exponencial ↗ (riser)', down:'Rampa ↘', sine:'Seno', tri:'Triángulo', saw2:'Dos rampas', draw:'Dibujada'};
function laneVal(l, x){
  if(l.shape==='draw' && l.pts){ const i = Math.min(l.pts.length-1, Math.floor(x*l.pts.length)); return l.pts[i]; }
  switch(l.shape){
    case 'up': return x; case 'down': return 1-x; case 'exp': return Math.pow(x, 2.6);
    case 'sine': return 0.5 - 0.5*Math.cos(2*Math.PI*x); case 'tri': return x<0.5 ? x*2 : 2-2*x;
    case 'saw2': return (x*2)%1; default: return x;
  }
}
function lanesTick(t, ts){
  if(t % 2) return;                     // 12 valores por negra: suficiente y ligero
  MX.lanes.forEach((l, i) => {
    if(!l.on || l.rec) return;
    const len = l.bars*96, rel = t - (l.start||0);
    if(rel < 0) return;
    if(l.mode==='once' && rel >= len){ if(!l.done){ l.done = true; sendCC(l.t, l.cc, l.a + (l.b-l.a)*laneVal(l, 0.9999), ts); } return; }
    const x = (rel % len)/len, v = l.a + (l.b - l.a)*laneVal(l, x);
    sendCC(l.t, l.cc, v, ts);
  });
}
/* grabar un CC que mueves en el Tonverk dentro de una curva */
function recordCC(c, cc, v){
  MX.lanes.forEach(l => {
    if(!l.rec || cc!==l.cc || c!==tCh(l.t)) return;
    if(!ENG.running){ return; }
    if(!l.pts || l.shape!=='draw'){ l.pts = Array.from({length:64}, (_,k) => laneVal(l, k/64)); l.shape = 'draw'; }
    const len = l.bars*96, x = ((ENG.tick - (l.start||0)) % len + len) % len / len, i = Math.min(63, Math.floor(x*64));
    const span = (l.b - l.a) || 1; l.pts[i] = clamp((v - l.a)/span, 0, 1);
    l.dirty = true;
  });
}
function drawLanes(){
  MX.lanes.forEach((l, i) => {
    const cv = document.getElementById('lane'+i); if(!cv) return;
    const dpr = window.devicePixelRatio||1, W = cv.clientWidth, H = cv.clientHeight; if(!W) return;
    if(cv.width !== Math.round(W*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
    g.strokeStyle = '#2f343e'; for(let b=0;b<=l.bars;b++){ const x = b/l.bars*W; g.beginPath(); g.moveTo(x+.5,0); g.lineTo(x+.5,H); g.stroke(); }
    g.strokeStyle = l.rec ? '#e06c75' : '#e8b04b'; g.lineWidth = 2; g.beginPath();
    for(let k=0;k<=120;k++){ const x = k/120, y = H - 4 - laneVal(l, Math.min(x,0.9999))*(H-8); k ? g.lineTo(x*W, y) : g.moveTo(x*W, y); }
    g.stroke();
    if(ENG.running && l.on){ const len = l.bars*96, rel = ENG.tick - (l.start||0);
      if(rel >= 0 && (l.mode==='loop' || rel < len)){ g.fillStyle = '#fff'; g.fillRect(((rel%len)/len)*W, 0, 2, H); } }
  });
}

/* =====================================================================
   ARREGLO DIRIGIDO: Program Change + mutes por sección
   ===================================================================== */
let PLAN = [];
function arrPlan(){
  const pb = ARR.patBars, ptn = {}; let next = 0, bar = 0; const plan = [];
  ARR.s.forEach(s => {
    const key = s.name.replace(/\s*\d+$/,'').trim().toLowerCase() + '|' + s.els.split('').sort().join('') + '|' + (s.t||0);
    if(!(key in ptn)) ptn[key] = next++;
    const muted = new Set(EL.filter(([k]) => !s.els.includes(k)).flatMap(([k]) => EL_TRACKS[k]).map(x => +x.slice(1)));
    plan.push({name:s.name, pc: ptn[key] % 128, start: bar, bars: s.bars, muted, t:s.t||0});
    bar += s.bars;
  });
  return plan;
}
const ptnName = pc => 'ABCDEFGH'[pc>>4] + String((pc&15)+1).padStart(2,'0');
function sendPC(pc, ts){ const c = (MX.pcCh==='auto' ? autoCh() : +MX.pcCh) - 1; out([0xC0|c, pc], ts); }
function sendMutes(sec, ts){ for(let t=1;t<=8;t++) out([0xB0|(tCh(t)-1), 94, sec.muted.has(t) ? 127 : 0], ts); }
function arrPrepare(){
  PLAN = arrPlan(); if(!PLAN.length) return;
  sendPC(PLAN[0].pc); sendMutes(PLAN[0]);
  PLAN.forEach(s => { s.pcSent = false; s.muteSent = false; }); PLAN[0].pcSent = PLAN[0].muteSent = true;
}
function arrTick(t, ts){
  if(!MX.arr || !PLAN.length || t % 24) return;
  const bar = Math.floor(t/96), pb = ARR.patBars;
  PLAN.forEach((s, i) => {
    // el Tonverk cambia de patrón al terminar el actual: el PC se envía durante el último ciclo de la sección anterior
    if(!s.pcSent && bar >= s.start - pb && bar < s.start){ sendPC(s.pc, ts); s.pcSent = true; }
    if(!s.muteSent && bar >= s.start && t % 96 === 0){ sendMutes(s, ts); s.muteSent = true; }
  });
  const last = PLAN[PLAN.length-1];
  if(bar >= last.start + last.bars && t % 96 === 0){ if(MX.clock==='int') setTimeout(() => engineStop(), 0); }
}
function renderArrNow(){
  const box = $('#mxArrNow'); if(!box) return;
  if(!MX.arr){ box.textContent = ''; return; }
  const plan = PLAN.length ? PLAN : arrPlan(), bar = Math.floor(ENG.tick/96);
  const cur = plan.find(s => bar >= s.start && bar < s.start + s.bars);
  box.innerHTML = plan.map(s => `<span class="pill ${cur===s && ENG.running ? 'ok':''}">${esc(s.name)} · ${ptnName(s.pc)}${s.t?` (${s.t>0?'+':''}${s.t})`:''}</span>`).join(' ');
}

/* =====================================================================
   TESTS
   ===================================================================== */
const TESTS = [
  {id:'notesAuto', q:'¿Suena la pista activa al enviar una nota en el canal AUTO?', run:() => testNote(autoCh())},
  {id:'notesTrack', q:'¿Suena la pista 5 (no activa) al enviar una nota en el canal de T5?', run:() => testNote(tCh(5))},
  {id:'ccPan', q:'¿Se mueve el pan de T5 (izquierda → derecha → centro)?', run:() => { const c = tCh(5)-1; [[0,0],[127,500],[64,1000]].forEach(([v,d]) => setTimeout(() => out([0xB0|c,10,v]), d)); }},
  {id:'ccRec', q:'En LIVE RECORDING ([RECORD]+[PLAY]), ¿se graban como parameter locks los CC recibidos? (envía un barrido del envío FX 1 de T5)', run:() => { const c = tCh(5)-1; for(let k=0;k<=32;k++) setTimeout(() => out([0xB0|c,44,Math.round(127*Math.sin(Math.PI*k/32))]), k*60); }},
  {id:'mute', q:'¿El CC 94 silencia y reactiva T5? (127 = silencio, 0 = activa, durante 2 s)', run:() => { const c = tCh(5)-1; out([0xB0|c,94,127]); setTimeout(() => out([0xB0|c,94,0]), 2000); }},
  {id:'pc', q:'¿Cambia de patrón con Program Change? (envía PC 1 = A02 y vuelve a A01 a los 4 s)', run:() => { sendPC(1); setTimeout(() => sendPC(0), 4000); }},
  {id:'clockIn', q:'¿Llega el reloj del Tonverk? (dale a PLAY en el Tonverk con CLOCK SEND activo)', run:() => { renderLog(); }},
];
function testNote(chn){ const c = chn-1; [60,64,67].forEach((n,k) => { out([0x90|c,n,100]); setTimeout(() => out([0x80|c,n,0]), 900); }); }

/* =====================================================================
   UI
   ===================================================================== */
function partRow(p){
  const P = MX.parts[p];
  return `<div class="row prow"><label class="sw" style="min-width:150px"><input type="checkbox" data-mp="${p}" ${P.on?'checked':''}> ${PART_NAMES[p]}</label>
    <label class="f">Canal <select data-mpc="${p}"><option value="auto" ${P.ch==='auto'?'selected':''}>AUTO (${autoCh()})</option>${TRACK_LABELS.map((l,i)=>`<option value="${MX.trackCh[i]}" ${+P.ch===MX.trackCh[i]?'selected':''}>${l} · canal ${MX.trackCh[i]}</option>`).join('')}</select></label></div>`;
}
function trackSel(attr, val){
  return `<select ${attr}><option value="auto" ${val==='auto'?'selected':''}>AUTO</option>${TRACK_LABELS.map((l,i)=>`<option value="${i+1}" ${+val===i+1?'selected':''}>${l}</option>`).join('')}</select>`;
}
function renderMx(){
  const box = $('#mxBody'); if(!box) return;
  const tr = MX.tests;
  box.innerHTML = `
  <div class="card">
    <h3 style="margin-top:0">1 · Conexión</h3>
    <div class="row">
      <button class="b pri" id="mxConnect">Conectar MIDI</button>
      <label class="f">Salida <select id="mxOut">${$('#midiOut').innerHTML}</select></label>
      <label class="f">Entrada <select id="mxIn"><option value="">—</option></select></label>
    </div>
    <p class="status" id="mxStatus"></p>
    <details class="small"><summary>Ajustes del Tonverk necesarios</summary>
      <ul>
        <li><span class="kbd">MIDI CONFIG › PORT CONFIG</span>: RECEIVE NOTES y RECEIVE CC/NRPN activos; USB en INPUT FROM y OUTPUT TO (17.2.2).</li>
        <li><span class="kbd">MIDI CONFIG › SYNC</span>: para que la app mande el tempo, CLOCK RECEIVE y TRANSPORT RECEIVE; para que lo mande el Tonverk, CLOCK SEND y TRANSPORT SEND. Para el arreglo, PROG CH RECEIVE (17.2.1).</li>
        <li><span class="kbd">MIDI CONFIG › CHANNELS</span>: anota el AUTO CHANNEL (el del panel de Armonía) y los canales de cada pista; escríbelos abajo (17.2.3).</li>
      </ul></details>
    <details class="small"><summary>Canales de pista del Tonverk</summary>
      <div class="chgrid">${TRACK_LABELS.map((l,i)=>`<label class="f">${l}<select data-tch="${i}">${Array.from({length:16},(_,k)=>`<option ${MX.trackCh[i]===k+1?'selected':''}>${k+1}</option>`).join('')}</select></label>`).join('')}
      <label class="f">Program Change<select id="mxPcCh"><option value="auto" ${MX.pcCh==='auto'?'selected':''}>AUTO</option>${Array.from({length:16},(_,k)=>`<option ${+MX.pcCh===k+1?'selected':''}>${k+1}</option>`).join('')}</select></label></div>
    </details>
  </div>

  <div class="card">
    <h3 style="margin-top:0">2 · Monitor y tests</h3>
    <div class="row"><span id="mxClock" class="small muted"></span><label class="sw"><input type="checkbox" id="mxLogOut" ${MX.logOut?'checked':''}> mostrar también lo que sale</label><button class="b sm" id="mxClear">Limpiar</button></div>
    <div id="mxInChord" class="small" style="margin:6px 0"></div>
    <div class="log" id="mxLog"></div>
    <h3>Tests con tu Tonverk</h3>
    <p class="small muted" style="margin-top:0">Pulsa «Probar», mira y escucha el Tonverk y marca el resultado. Las respuestas ajustan los consejos de esta pestaña.</p>
    ${TESTS.map(t => `<div class="test"><div class="small">${t.q}</div><div class="row"><button class="b sm" data-test="${t.id}">Probar</button>
      <label class="sw"><input type="radio" name="t_${t.id}" value="si" ${tr[t.id]==='si'?'checked':''}> Sí</label>
      <label class="sw"><input type="radio" name="t_${t.id}" value="no" ${tr[t.id]==='no'?'checked':''}> No</label></div></div>`).join('')}
    ${tr.notesTrack==='no' ? `<p class="small" style="color:var(--accent)">Tu Tonverk solo toca notas por el canal AUTO: envía las partes de una en una, cambiando la pista activa.</p>` : tr.notesTrack==='si' ? `<p class="small" style="color:var(--good)">Las notas funcionan por canal de pista: puedes enviar acordes, bajo y melodía a la vez, cada parte a su pista.</p>`:''}
    ${tr.ccRec==='si' ? `<p class="small" style="color:var(--good)">Los CC se graban como parameter locks: graba las automatizaciones de abajo en LIVE RECORDING y quedarán dentro del patrón.</p>` : ''}
  </div>

  <div class="card">
    <h3 style="margin-top:0">3 · Reloj y reproducción</h3>
    <div class="row">
      <label class="f">Reloj <select id="mxClockMode">
        <option value="int" ${MX.clock==='int'?'selected':''}>La app manda el tempo (${bpm()} BPM)</option>
        <option value="ext" ${MX.clock==='ext'?'selected':''}>Sigue al Tonverk (reloj externo)</option></select></label>
      ${MX.clock==='int' ? `<label class="sw"><input type="checkbox" id="mxSendClock" ${MX.sendClock?'checked':''}> enviar reloj</label><label class="sw"><input type="checkbox" id="mxSendTr" ${MX.sendTransport?'checked':''}> enviar START/STOP</label>`:''}
      <button class="b pri" id="mxPlay">▶ Play</button><span id="mxPos" class="small muted"></span>
    </div>
    <p class="small muted">${MX.clock==='ext' ? 'Pulsa PLAY en el Tonverk: la app arranca con su START y toca a su tempo (necesita CLOCK SEND y TRANSPORT SEND en el Tonverk).' : 'Con el reloj de la app, el Tonverk arranca y sigue el tempo (necesita CLOCK RECEIVE y TRANSPORT RECEIVE).'}</p>
    <h3>Partes que se envían</h3>
    <p class="small muted" style="margin-top:0">Salen del Taller (misma progresión, patrones y semilla). Varias partes en el mismo canal suenan en la misma pista.</p>
    ${['mel','chords','bass','drums','arp'].map(partRow).join('')}
  </div>

  <div class="card">
    <h3 style="margin-top:0">4 · Arpegiador romántico</h3>
    <div class="row">
      <label class="f">Figura <select id="arpPat">${Object.entries(ARP_PATS).map(([k,v])=>`<option value="${k}" ${k===MX.arp.pat?'selected':''}>${v.n}</option>`).join('')}</select></label>
      <label class="f">Apertura <select id="arpOct">${[1,2,3].map(o=>`<option value="${o}" ${o===MX.arp.oct?'selected':''}>${o+1} octavas</option>`).join('')}</select></label>
      <label class="f">Humanizar <input type="range" id="arpHum" min="0" max="1" step="0.05" value="${MX.arp.human}"></label>
      <button class="b sm" id="arpPrev">▶ Escuchar aquí</button>
    </div>
    <p class="small muted">Sigue tu progresión acorde por acorde y abre las voces desde el bajo, como la mano izquierda de un nocturno. Humanizar varía la velocidad y adelanta o retrasa cada nota unos milisegundos. Actívalo en «Partes que se envían» para tocarlo en el Tonverk.</p>
  </div>

  <div class="card">
    <h3 style="margin-top:0">5 · Macros y pad XY</h3>
    <div class="grid g2">
      <div>${MX.macros.map((m,i) => `<div class="macro"><div class="row" style="justify-content:space-between"><b>${esc(m.name)}</b><span class="small muted">${m.tg.map(g => `${g.t==='auto'?'AUTO':TRACK_LABELS[g.t-1]} CC${g.cc}`).join(' · ')}</span></div>
        <input type="range" min="0" max="1" step="0.005" value="${m.val}" data-macro="${i}" style="width:100%">
        <details class="small"><summary>Editar destinos</summary>
          ${m.tg.map((g,j) => `<div class="row" style="margin:4px 0">${trackSel(`data-mt="${i}:${j}:t"`, g.t)}<select data-mt="${i}:${j}:cc">${ccOptions(g.cc)}</select>
            <label class="f">de <input type="number" min="0" max="127" value="${g.a}" data-mt="${i}:${j}:a" style="width:62px"></label><label class="f">a <input type="number" min="0" max="127" value="${g.b}" data-mt="${i}:${j}:b" style="width:62px"></label>
            <button class="b sm" data-mdel="${i}:${j}">×</button></div>`).join('')}
          <div class="row"><input value="${esc(m.name)}" data-mname="${i}" style="flex:1"><button class="b sm" data-madd="${i}">+ destino</button></div>
        </details></div>`).join('')}</div>
      <div>
        <div class="xy" id="xyPad"><div class="dot" id="xyDot"></div></div>
        <div class="row" style="margin-top:6px"><span class="small">X</span>${trackSel('data-xy="x:t"', MX.xy.x.t)}<select data-xy="x:cc">${ccOptions(MX.xy.x.cc)}</select></div>
        <div class="row"><span class="small">Y</span>${trackSel('data-xy="y:t"', MX.xy.y.t)}<select data-xy="y:cc">${ccOptions(MX.xy.y.cc)}</select></div>
      </div>
    </div>
    <p class="small muted">Los CC «knob A–H» dependen de la máquina cargada en esa ranura (apéndice D.1). Comprueba en el monitor qué CC manda el Tonverk al girar el knob que quieres controlar y úsalo aquí.</p>
  </div>

  <div class="card">
    <h3 style="margin-top:0">6 · Automatizaciones</h3>
    <p class="small muted" style="margin-top:0">Curvas de 1 a 16 compases sincronizadas con el reloj: un riser que abre el filtro durante el build‑up, un LFO lento que no cabe en el Tonverk… «Una vez» empieza en el siguiente compás tras pulsar «Disparar». Con «Grabar» mueves el knob en el Tonverk mientras suena y queda dibujado aquí.</p>
    ${MX.lanes.map((l,i) => `<div class="lane">
      <div class="row">
        <label class="sw"><input type="checkbox" data-ln="${i}:on" ${l.on?'checked':''}> activa</label>
        ${trackSel(`data-ln="${i}:t"`, l.t)}<select data-ln="${i}:cc">${ccOptions(l.cc)}</select>
        <select data-ln="${i}:shape">${Object.entries(SHAPES).map(([k,v])=>`<option value="${k}" ${k===l.shape?'selected':''}>${v}</option>`).join('')}</select>
        <select data-ln="${i}:bars">${[1,2,4,8,16].map(b=>`<option value="${b}" ${b===l.bars?'selected':''}>${b} comp.</option>`).join('')}</select>
        <select data-ln="${i}:mode"><option value="loop" ${l.mode==='loop'?'selected':''}>En bucle</option><option value="once" ${l.mode==='once'?'selected':''}>Una vez</option></select>
        <label class="f">de <input type="number" min="0" max="127" value="${l.a}" data-ln="${i}:a" style="width:62px"></label>
        <label class="f">a <input type="number" min="0" max="127" value="${l.b}" data-ln="${i}:b" style="width:62px"></label>
        <button class="b sm" data-lfire="${i}">Disparar</button>
        <button class="b sm ${l.rec?'pri':''}" data-lrec="${i}">${l.rec?'● Grabando':'Grabar'}</button>
      </div>
      <canvas id="lane${i}" class="lanecv" data-lcv="${i}"></canvas></div>`).join('')}
    <p class="small muted">Toca o arrastra sobre la curva para dibujarla a mano.</p>
  </div>

  <div class="card">
    <h3 style="margin-top:0">7 · Dirigir el arreglo</h3>
    <label class="sw"><input type="checkbox" id="mxArr" ${MX.arr?'checked':''}> Al darle a Play, recorrer la estructura de la pestaña Estructura</label>
    <p class="small muted">En cada sección la app envía el <b>Program Change</b> del patrón (durante el último ciclo de la sección anterior, porque el Tonverk cambia de patrón al terminar el actual) y el <b>CC 94</b> para silenciar o activar T1–T8 según sus elementos. Usa los patrones A01, A02… que indica la tabla de Estructura (${ARR.patBars} compases por patrón). Necesita PROG CH RECEIVE activo. La transposición de cada sección (PTN +/−) hay que aplicarla en el propio patrón.</p>
    <div id="mxArrNow"></div>
  </div>`;
  fillIns(); renderMxStatus(); renderLog(); renderEngine();
  if(lastInChord) renderInChord();
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  if(!e.target.closest || !e.target.closest('#t-midi')) return;
  const id = e.target.id;
  if(id==='mxConnect') mxConnect();
  if(id==='mxClear'){ LOG.length = 0; renderLog(); }
  if(id==='mxPlay'){ if(ENG.running) engineStop(); else if(MX.clock==='int') engineStart(); else { ENG.running = false; renderEngine(); alert('Modo «Sigue al Tonverk»: pulsa PLAY en el Tonverk.'); } }
  if(id==='arpPrev') previewArp();
  if(id==='mxAddIn' && lastInChord){ state.chords.push({...lastInChord}); if(!state.title.endsWith('(editada)')) state.title += ' (editada)'; renderChords(); }
  const t = e.target.dataset.test; if(t){ if(!midiOut && t!=='clockIn'){ alert('Conecta primero la salida MIDI.'); return; } TESTS.find(x=>x.id===t).run(); }
  const md2 = e.target.dataset.mdel; if(md2){ const [i,j] = md2.split(':').map(Number); MX.macros[i].tg.splice(j,1); saveMX(); renderMx(); }
  const ma = e.target.dataset.madd; if(ma!=null){ MX.macros[+ma].tg.push({t:6, cc:44, a:0, b:127}); saveMX(); renderMx(); }
  const lf = e.target.dataset.lfire; if(lf!=null){ const l = MX.lanes[+lf]; l.on = true; l.done = false; l.start = ENG.running ? (Math.floor(ENG.tick/96)+1)*96 : 0; saveMX(); renderMx(); }
  const lr = e.target.dataset.lrec; if(lr!=null){ const l = MX.lanes[+lr]; l.rec = !l.rec; if(l.rec && !midiIn) alert('Elige la entrada MIDI (Tonverk) para grabar.'); if(!l.rec && l.dirty){ l.dirty = false; } saveMX(); renderMx(); }
});
document.addEventListener('change', e => {
  if(!e.target.closest || !e.target.closest('#t-midi')) return;
  const d = e.target.dataset, v = e.target.value;
  if(e.target.id==='mxOut'){ $('#midiOut').value = v; selectOut(); renderMxStatus(); }
  if(e.target.id==='mxIn') selectIn();
  if(e.target.id==='mxPcCh'){ MX.pcCh = v==='auto' ? 'auto' : +v; saveMX(); }
  if(e.target.id==='mxLogOut'){ MX.logOut = e.target.checked; saveMX(); }
  if(e.target.id==='mxClockMode'){ engineStop(); MX.clock = v; saveMX(); renderMx(); }
  if(e.target.id==='mxSendClock'){ MX.sendClock = e.target.checked; saveMX(); }
  if(e.target.id==='mxSendTr'){ MX.sendTransport = e.target.checked; saveMX(); }
  if(e.target.id==='mxArr'){ MX.arr = e.target.checked; saveMX(); renderArrNow(); }
  if(e.target.id==='arpPat'){ MX.arp.pat = v; saveMX(); if(ENG.running) rebuildLoop(); }
  if(e.target.id==='arpOct'){ MX.arp.oct = +v; saveMX(); if(ENG.running) rebuildLoop(); }
  if(d.tch!=null){ MX.trackCh[+d.tch] = +v; saveMX(); }
  if(d.mp){ MX.parts[d.mp].on = e.target.checked; saveMX(); if(ENG.running) rebuildLoop(); }
  if(d.mpc){ MX.parts[d.mpc].ch = v==='auto' ? 'auto' : +v; saveMX(); if(ENG.running) rebuildLoop(); }
  if(e.target.type==='radio' && e.target.name.startsWith('t_')){ MX.tests[e.target.name.slice(2)] = v; saveMX(); renderMx(); }
  if(d.mt){ const [i,j,f] = d.mt.split(':'); const g = MX.macros[+i].tg[+j]; g[f] = f==='t' ? (v==='auto'?'auto':+v) : +v; saveMX(); renderMx(); }
  if(d.mname!=null){ MX.macros[+d.mname].name = v; saveMX(); renderMx(); }
  if(d.xy){ const [a,f] = d.xy.split(':'); MX.xy[a][f] = f==='t' ? (v==='auto'?'auto':+v) : +v; saveMX(); }
  if(d.ln){ const [i,f] = d.ln.split(':'); const l = MX.lanes[+i];
    if(f==='on') l.on = e.target.checked; else if(['bars','a','b','cc'].includes(f)) l[f] = +v; else if(f==='t') l.t = v==='auto'?'auto':+v; else l[f] = v;
    if(f==='shape' && v!=='draw') l.pts = null; if(f==='on' || f==='mode'){ l.done = false; }
    saveMX(); renderMx(); }
});
document.addEventListener('input', e => {
  if(!e.target.closest || !e.target.closest('#t-midi')) return;
  const d = e.target.dataset;
  if(d.macro!=null){ const m = MX.macros[+d.macro]; m.val = +e.target.value; applyMacro(+d.macro); clearTimeout(MX._st); MX._st = setTimeout(saveMX, 400); }
  if(e.target.id==='arpHum'){ MX.arp.human = +e.target.value; saveMX(); }
});
/* pad XY y dibujo de curvas (pointer events) */
function bindPointer(sel, fn){
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest(sel); if(!el) return;
    e.preventDefault(); el.setPointerCapture && el.setPointerCapture(e.pointerId);
    const move = ev => { const r = el.getBoundingClientRect(); fn(el, clamp((ev.clientX-r.left)/r.width,0,1), clamp((ev.clientY-r.top)/r.height,0,1), ev); };
    move(e);
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); saveMX(); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
bindPointer('#xyPad', (el, x, y) => { const dot = $('#xyDot'); dot.style.left = (x*100)+'%'; dot.style.top = (y*100)+'%'; xySend(x, y); });
bindPointer('.lanecv', (el, x, y) => {
  const l = MX.lanes[+el.dataset.lcv];
  if(l.shape!=='draw' || !l.pts){ l.pts = Array.from({length:64}, (_,k) => laneVal(l, k/64)); l.shape = 'draw'; const s = document.querySelector(`[data-ln="${el.dataset.lcv}:shape"]`); if(s) s.value = 'draw'; }
  const i = Math.min(63, Math.floor(x*64)); l.pts[i] = 1 - y; if(i>0 && l.pts[i-1]==null) l.pts[i-1] = 1-y;
  drawLanes();
});

/* ---------- enganches ---------- */
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if(b && b.dataset.t==='midi'){ renderMx(); setTimeout(drawLanes, 30); } });
setInterval(() => { if(MX.lanes.some(l=>l.rec) && ENG.running) drawLanes(); if(clockSeen && performance.now()-clockSeen > 2000){ clockSeen = 0; extBpm = 0; clockIntervals = []; lastClockT = 0; renderLog(); } }, 250);
// si cambian la progresión o el taller mientras suena, el siguiente ciclo lo incorpora
const _tr = tallerRefresh;
tallerRefresh = function(){ _tr(); };
renderMx();
