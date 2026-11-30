"use strict";
/* =====================================================================
   Estudio Tonverk · TALLER (loop), ESTRUCTURA, PROYECTOS y extras de ARMONÍA
   Se carga después del script principal y usa sus globales:
   state, Q, voiceAll, chordPcs, chordSpell, scaleFit, TV_SCALES, pcName,
   KEYNAMES, audio, actx, master, verb, synthNote, liveVoices, stopAll,
   midiOut, midiNote, ch, playTimers, store, esc, bpm, $, $$
   ===================================================================== */

/* ---------- utilidades ---------- */
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const clamp = (x,a,b) => Math.max(a, Math.min(b, x));
const deep = o => JSON.parse(JSON.stringify(o));

/* ---------- cifrado romano genérico ---------- */
const UPPER_Q = ['M','7','maj7','aug','add9','7b9','9','maj9','sus4'];
const RN_SUF = {M:'',m:'',dim:'°',aug:'+','7':'7',maj7:'maj7',m7:'7',mMaj7:'(maj7)',m6:'6',hdim7:'ø7',dim7:'°7','7b9':'7♭9',madd9:'(add9)',add9:'add9',m9:'9',maj9:'maj9',sus4:'sus4','9':'9'};
function rnFor(d, q, b){
  if(Q[q] && Q[q].aug6) return q==='It6'?'It+6':q==='Fr6'?'Fr+6':'Ger+6';
  const NUM = ['I','II','III','IV','V','VI','VII'];
  const sc = state.mode==='M' ? [0,2,4,5,7,9,11] : [0,2,3,5,7,8,10];
  let deg = sc.indexOf(d), acc = '';
  if(deg < 0){
    const flatDeg = sc.findIndex(x => (x+11)%12===d), sharpDeg = sc.findIndex(x => (x+1)%12===d);
    const preferSharp = (state.mode==='m' && (d===9 || d===11)) || d===6 || (d===1 && q==='dim7');
    if(preferSharp && sharpDeg>=0){ deg = sharpDeg; acc='♯'; }
    else if(flatDeg>=0){ deg = flatDeg; acc='♭'; }
    else { deg = sharpDeg; acc='♯'; }
  }
  let n = NUM[deg];
  if(!UPPER_Q.includes(q)) n = n.toLowerCase();
  let s = acc + n + (RN_SUF[q] ?? '');
  if(b!=null && b!==d){
    const iv = ((b-d)%12+12)%12;
    if(iv===3||iv===4) s += '⁶'; else if(iv===7) s += '⁶₄'; else if(iv===10||iv===11) s += '⁴₂';
  }
  return s;
}

/* ---------- Camelot ---------- */
function camelot(pc, mode){
  const base = mode==='m' ? 9 : 0;
  const n = ((((7*(pc-base))%12)+12)%12 + 7) % 12 + 1;
  return n + (mode==='m' ? 'A' : 'B');
}
function camelotHtml(){
  const c = camelot(state.key, state.mode), num = parseInt(c), L = c.slice(-1);
  const prev = ((num+10)%12)+1, next = (num%12)+1;
  return `<p class="small">Camelot (para DJs): <span class="kbd">${c}</span> · mezcla armónica con <span class="kbd">${prev}${L}</span> <span class="kbd">${next}${L}</span> <span class="kbd">${num}${L==='A'?'B':'A'}</span></p>`;
}

/* =====================================================================
   ARMONÍA · SUSTITUCIONES
   ===================================================================== */
function subOptions(i){
  const c = state.chords[i]; if(!c) return [];
  const opts = [], isMaj = ['M','7','maj7','add9','9','maj9','7b9','aug','sus4'].includes(c.q);
  const mk = (d,q,b,rn) => ({rn: rn || rnFor(((d%12)+12)%12, q, b!=null?((b%12)+12)%12:undefined), d:((d%12)+12)%12, q, b: b!=null?((b%12)+12)%12:undefined});
  const R = (label, desc, chords) => opts.push({type:'rep', label, desc, chords});
  const B = (label, desc, chords) => opts.push({type:'ins', label, desc, chords});
  if(!Q[c.q].aug6){
    if(isMaj) R('Cambio de modo', 'El mismo acorde en menor: el giro melancólico de los románticos.', [mk(c.d,'m')]);
    else if(['m','m7','madd9','m9','m6','mMaj7'].includes(c.q)) R('Cambio de modo', 'El mismo acorde en mayor: luz repentina (efecto picardo).', [mk(c.d,'M')]);
    if(isMaj) R('Relativo menor', 'Comparte dos notas: cambia el color sin cambiar la función.', [mk(c.d+9,'m')]);
    else if(c.q==='m'||c.q==='m7') R('Relativo mayor', 'Comparte dos notas: más abierto y luminoso.', [mk(c.d+3,'M')]);
    if(c.q==='M'){ R('Séptima mayor', 'Más suave y soñador.', [mk(c.d,'maj7')]); R('Add9', 'Brillo sin tensión: muy de pad.', [mk(c.d,'add9')]); }
    if(c.q==='m'){ R('Menor 7', 'Más cálido, menos trágico.', [mk(c.d,'m7')]); R('Menor add9', 'La novena da el aire Rachmaninoff.', [mk(c.d,'madd9')]); R('Menor 9', 'Color lujoso de nocturno o deep house.', [mk(c.d,'m9')]); }
    if(c.q==='7'){ R('Dominante con ♭9', 'Más dramático: la tensión romántica por excelencia.', [mk(c.d,'7b9')]); R('Sustituto tritonal', 'Dominante a distancia de tritono: el bajo baja por semitono.', [mk(c.d+6,'7')]); }
    if(isMaj && c.q!=='aug'){ R('Mediante cromática (♭VI)', 'Salto de tercera con nota común: efecto «banda sonora».', [mk(c.d+8,'M')]); R('Mediante cromática (III)', 'Salto de tercera mayor hacia arriba: épico.', [mk(c.d+4,'M')]); }
    const third = (c.d + Q[c.q].i[1]) % 12, fifth = (c.d + Q[c.q].i[2]) % 12;
    if(c.b==null || c.b===c.d){ R('Primera inversión', 'La tercera en el bajo: línea de bajo más cantabile.', [{...c, b: third, rn: rnFor(c.d,c.q,third)}]); R('Segunda inversión', 'La quinta en el bajo: inestable, pide moverse.', [{...c, b: fifth, rn: rnFor(c.d,c.q,fifth)}]); }
    else R('Estado fundamental', 'Raíz en el bajo: más firme.', [{...c, b: undefined, rn: rnFor(c.d,c.q)}]);
  }
  const tgt = c.rn.replace(/\s.*$/,'');
  B('Dominante secundaria', `V7 de ${tgt}: crea expectativa antes del acorde.`, [mk(c.d+7,'7',undefined,'V7/'+tgt)]);
  B('Séptima disminuida', `vii°7 de ${tgt}: entrada cromática y tensa.`, [mk(c.d+11,'dim7',undefined,'vii°7/'+tgt)]);
  B('ii – V hacia el acorde', 'Dos acordes de preparación: suena a jazz romántico.', isMaj ? [mk(c.d+2,'m7',undefined,'ii7/'+tgt), mk(c.d+7,'7',undefined,'V7/'+tgt)] : [mk(c.d+2,'hdim7',undefined,'iiø7/'+tgt), mk(c.d+7,'7b9',undefined,'V7♭9/'+tgt)]);
  if(c.d===7 && ['M','7','7b9'].includes(c.q)){
    B('Napolitana', 'N6 antes de la dominante: el giro de Chopin.', [mk(1,'M',5,'N6')]);
    B('Sexta aumentada alemana', 'El ♭6 y el ♯4 se abren hacia la dominante.', [mk(8,'Ger6',undefined,'Ger+6')]);
  }
  return opts;
}
let subIdx = -1;
function renderSubs(){
  const box = $('#subsPanel'); if(!box) return;
  if(subIdx<0 || !state.chords[subIdx]){ box.style.display='none'; return; }
  const c = state.chords[subIdx], opts = subOptions(subIdx);
  box.style.display='';
  box.innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">Sustituciones para ${esc(c.rn)} (${esc(chordName(c))})</h3><button class="b sm" id="subsClose">Cerrar</button></div>
   <div class="subs">${opts.map((o,k) => `<div class="sub">
     <div><b>${o.type==='rep'?'⇄':'↳'} ${esc(o.label)}</b> <span class="nm">${o.chords.map(x=>esc(x.rn)+' <em>'+esc(chordName(x))+'</em>').join(' → ')}</span></div>
     <div class="small muted">${esc(o.desc)}</div>
     <div class="row" style="margin-top:4px"><button class="b sm" data-sa="${k}">Escuchar</button><button class="b sm pri" data-sk="${k}">${o.type==='rep'?'Reemplazar':'Insertar antes'}</button></div></div>`).join('')}</div>`;
}
document.addEventListener('click', e => {
  const s = e.target.closest('[data-sub]');
  if(s){ e.stopPropagation(); subIdx = +s.dataset.sub; renderSubs(); $('#subsPanel').scrollIntoView({behavior:'smooth', block:'nearest'}); return; }
  if(e.target.id==='subsClose'){ subIdx=-1; renderSubs(); return; }
  const a = e.target.closest('[data-sa],[data-sk]'); if(!a || !a.closest('#subsPanel')) return;
  const o = subOptions(subIdx)[+(a.dataset.sa ?? a.dataset.sk)]; if(!o) return;
  if(a.dataset.sa!=null){
    // escucha: acorde anterior → opción → acorde actual (si es inserción)
    const seq = o.type==='rep' ? [state.chords[subIdx-1], ...o.chords, state.chords[subIdx+1]] : [state.chords[subIdx-1], ...o.chords, state.chords[subIdx]];
    auditionList(seq.filter(Boolean));
  } else {
    if(o.type==='rep') state.chords.splice(subIdx, 1, ...deep(o.chords));
    else { state.chords.splice(subIdx, 0, ...deep(o.chords)); subIdx += o.chords.length; }
    if(!state.title.endsWith('(editada)')) state.title += ' (editada)';
    renderChords(); renderSubs();
  }
}, true);
function auditionList(list){
  stopAll();
  const style = $('#voicing').value; let prev=null; const ac = audio(), spb = 60/bpm(), t0 = ac.currentTime+0.05;
  list.forEach((c,k) => { prev = voiceChord(c, prev, style); prev.notes.forEach((n,j) => synthNote(n, t0 + k*2*spb, 1.9*spb, j===0?0.9:0.7)); });
}

/* =====================================================================
   ARMONÍA · IDENTIFICADOR DE ACORDES (teclado)
   ===================================================================== */
const idKeys = new Set();
function renderIdKeyboard(){
  const box = $('#idKb'); if(!box) return;
  const lo = 48, hi = 83, whites = [];
  for(let n=lo;n<=hi;n++) if([0,2,4,5,7,9,11].includes(n%12)) whites.push(n);
  const W = 100/whites.length;
  let h = '';
  whites.forEach((n,i) => h += `<div class="wk ${idKeys.has(n)?'on':''}" data-k="${n}" style="left:${i*W}%;width:${W}%"><span>${n%12===0?'C'+(n/12-1):''}</span></div>`);
  for(let n=lo;n<=hi;n++) if([1,3,6,8,10].includes(n%12)){
    const i = whites.indexOf(n-1);
    h += `<div class="bk ${idKeys.has(n)?'on':''}" data-k="${n}" style="left:${(i+1)*W - W*0.32}%;width:${W*0.64}%"></div>`;
  }
  box.innerHTML = h;
  renderIdResult();
}
function identify(){
  const notes = [...idKeys].sort((a,b)=>a-b); if(notes.length<2) return {notes, exact:[], partial:[]};
  const pcs = new Set(notes.map(n=>n%12)), bass = notes[0]%12, exact=[], partial=[];
  for(let r=0;r<12;r++) for(const q in Q){
    if(Q[q].aug6) continue;
    const set = new Set(Q[q].i.map(i => (r+i)%12));
    const same = set.size===pcs.size && [...set].every(p=>pcs.has(p));
    if(same) exact.push({r,q, score:(r===bass?0:1) + Q[q].i.length*0.01});
    else if([...set].every(p=>pcs.has(p)) && set.size>=3) partial.push({r,q,extra:[...pcs].filter(p=>!set.has(p)), score:(r===bass?0:1)});
  }
  exact.sort((a,b)=>a.score-b.score); partial.sort((a,b)=> b.extra.length - a.extra.length || a.score-b.score);
  return {notes, exact, partial: partial.slice(0,3), bass};
}
function idToChord(m, bass){
  const d = ((m.r - state.key)%12+12)%12, b = bass!==m.r ? ((bass - state.key)%12+12)%12 : undefined;
  return {d, q:m.q, b, rn: rnFor(d, m.q, b)};
}
function renderIdResult(){
  const out = $('#idOut'); if(!out) return;
  const r = identify();
  if(r.notes.length<2){ out.innerHTML = '<span class="muted small">Toca 3 o más teclas (la más grave se toma como bajo).</span>'; return; }
  const list = (r.exact.length ? r.exact : r.partial).slice(0,4);
  if(!list.length){ out.innerHTML = '<span class="muted small">No reconozco ese acorde. Prueba a quitar alguna nota.</span>'; return; }
  out.innerHTML = list.map((m,k) => { const c = idToChord(m, r.bass);
    return `<div class="row" style="margin:4px 0"><b>${esc(chordName(c))}</b> <span class="muted small">${esc(c.rn)} en ${KEYNAMES[state.key]}${m.extra&&m.extra.length?' · notas extra: '+m.extra.map(pcName).join(', '):''}</span>
      <button class="b sm" data-idadd="${k}">Añadir a la progresión</button></div>`; }).join('');
  out._list = list; out._bass = r.bass;
}
document.addEventListener('click', e => {
  const k = e.target.closest('#idKb [data-k]');
  if(k){ const n=+k.dataset.k; idKeys.has(n)?idKeys.delete(n):idKeys.add(n); renderIdKeyboard(); if(idKeys.has(n)) { const ac=audio(); synthNote(n, ac.currentTime+0.01, 0.6, 0.8, 'key'); } return; }
  if(e.target.id==='idPlay'){ const ac=audio(); cutAuditions(); [...idKeys].forEach(n=>synthNote(n, ac.currentTime+0.03, 1.4, 0.7, 'aud')); midiChord([...idKeys], 1400); return; }
  if(e.target.id==='idClear'){ idKeys.clear(); renderIdKeyboard(); return; }
  const a = e.target.closest('[data-idadd]');
  if(a){ const out=$('#idOut'); const m = out._list[+a.dataset.idadd]; state.chords.push(idToChord(m, out._bass));
    if(!state.title.endsWith('(editada)')) state.title += ' (editada)'; renderChords(); }
});

/* =====================================================================
   TALLER
   ===================================================================== */
const DRUMS = ['k','c','ch','oh','p'];
const DRUM_NAMES = {k:'Bombo', c:'Clap', ch:'Hat cerrado', oh:'Hat abierto', p:'Perc'};
const DRUM_MAP = { sub:{k:60,c:62,ch:64,oh:65,p:67}, gm:{k:36,c:39,ch:42,oh:46,p:37} };
const g16 = (...s) => { const a = Array(16).fill(0); s.forEach(x => { if(Array.isArray(x)) a[x[0]]=x[1]; else a[x]=1; }); return a; };
const ALL16 = [...Array(16).keys()], OFF8 = [2,6,10,14], ON4 = [0,4,8,12];
const DRUM_STYLES = {
  progressive: {n:'Progressive house', bpm:'120–126', k:g16(...ON4), c:g16(4,12), ch:g16(...ALL16.filter(s=>s%2===1)), oh:g16(...OFF8), p:g16(7,15)},
  melodic:     {n:'Melodic techno',   bpm:'120–125', k:g16(...ON4), c:g16(12), ch:g16(...OFF8), oh:g16(), p:g16(3,6,11,14)},
  house:       {n:'House',            bpm:'120–126', k:g16(...ON4), c:g16(4,12), ch:g16(), oh:g16(...OFF8), p:g16(...ALL16.filter(s=>s%2===1))},
  trance:      {n:'Trance',           bpm:'134–140', k:g16(...ON4), c:g16(4,12), ch:g16(...ALL16), oh:g16(...OFF8), p:g16()},
  deep:        {n:'Deep house',       bpm:'118–122', k:g16(...ON4), c:g16(4,12), ch:g16(...[1,3,5,7,9,11,13,15]), oh:g16(6,14), p:g16(3,10)},
  breaks:      {n:'Breakbeat',        bpm:'125–135', k:g16(0,6,10), c:g16(4,12), ch:g16(...[0,2,4,6,8,10,12,14]), oh:g16(14), p:g16(7)},
  garage:      {n:'UK garage / 2‑step', bpm:'130–134', k:g16(0,10), c:g16(4,12), ch:g16(2,6,10,13,14), oh:g16(), p:g16(7,15)},
  dnb:         {n:'Drum & bass',      bpm:'170–176', k:g16(0,10), c:g16(4,12), ch:g16(...[0,2,4,6,8,10,12,14]), oh:g16(), p:g16(15)},
  downtempo:   {n:'Downtempo',        bpm:'85–100',  k:g16(0,7,10), c:g16(8), ch:g16(...[0,2,4,6,8,10,12,14]), oh:g16(), p:g16(13)},
  ambient:     {n:'Ambient (sin batería)', bpm:'—', k:g16(), c:g16(), ch:g16(), oh:g16(), p:g16()}
};
const BASS_PATS = {
  sus:{n:'Sostenido (una nota por acorde)'},
  roots:{n:'Negras en la raíz', p:[[0,3],[4,3],[8,3],[12,3]]},
  offbeat:{n:'Contratiempo (house / trance)', p:[[2,2],[6,2],[10,2],[14,2]]},
  rolling:{n:'Rodante 16 (kick‑bass‑bass‑bass)', p:ALL16.filter(s=>s%4).map(s=>[s,1])},
  octaves:{n:'Octavas en corcheas', p:[0,2,4,6,8,10,12,14].map((s,i)=>[s,2,i%2?12:0])},
  sync:{n:'Sincopado (deep house)', p:[[0,3],[3,3],[7,2],[10,2],[14,2,12]]},
  rootfifth:{n:'Raíz – quinta – octava', p:[[0,4],[6,2,7],[8,4],[14,2,12]]},
  dnb:{n:'Reese largo (D&B)', p:[[0,6],[10,6]]}
};
const CHORD_PATS = {
  sus:{n:'Sostenido'},
  stabs:{n:'Stabs a contratiempo', p:OFF8.map(s=>[s,1])},
  pulse:{n:'Pulsos en corcheas', p:[0,2,4,6,8,10,12,14].map(s=>[s,1.5])},
  house:{n:'Síncopa house', p:[[0,2],[3,2],[6,2],[10,2],[13,2]]},
  gate:{n:'Trance gate 16', p:[0,2,3,5,6,8,10,11,13,14].map(s=>[s,0.8])},
  arp:{n:'Arpegio (semicorcheas)'},
  arp8:{n:'Arpegio (corcheas, amplio)'}
};
const MEL_RANGES = {low:[57,76,'Grave (A3–E5)'], mid:[64,84,'Medio (E4–C6)'], high:[69,91,'Agudo (A4–G6)']};

let T = Object.assign({
  swing: 50,
  chords: {on:true, vol:0.7, pat:'sus'},
  bass:   {on:true, vol:0.9, pat:'offbeat', oct:0},
  mel:    {on:true, vol:0.8, seed:7, dens:0.5, sync:0.3, range:'mid', dev:'seq', appog:true},
  drums:  {on:true, vol:0.9, style:'progressive', map:'sub', grid:null}
}, store.get('taller', {}));
if(!T.drums.grid) T.drums.grid = deep(pickGrid(T.drums.style));
function pickGrid(st){ const s = DRUM_STYLES[st]||DRUM_STYLES.progressive; const g={}; DRUMS.forEach(d=>g[d]=s[d].slice()); return g; }
const saveT = () => store.set('taller', T);

/* ---------- contexto musical ---------- */
const bpc = () => +$('#dur').value;                 // tiempos por acorde
const loopBeats = () => state.chords.length * bpc();
const chordIdxAt = beat => clamp(Math.floor(beat / bpc()), 0, state.chords.length-1);
function keyScalePcs(){
  // escala base: la del modo (menor natural / mayor); los acordes cromáticos la corrigen localmente
  const iv = state.mode==='m' ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11];
  return iv.map(i => (state.key+i)%12);
}
function localScale(c, base){
  const s = new Set(base);
  chordPcs(c).forEach(p => { if(!s.has(p)){ s.delete((p+1)%12); s.delete((p+11)%12); s.add(p); } });
  return s;
}
const notesIn = (set, lo, hi) => { const a=[]; for(let n=lo;n<=hi;n++) if(set.has(n%12)) a.push(n); return a; };
const nearest = (arr, x) => arr.reduce((b,n) => Math.abs(n-x) < Math.abs(b-x) ? n : b, arr[0]);

/* ---------- generadores ---------- */
function genChords(voices){
  const P = T.chords, ev = [], L = loopBeats(), B = bpc();
  if(P.pat==='sus'){
    voices.forEach((v,i) => v.upper.forEach(n => ev.push({part:'chords', n, start:i*B, len:B*0.98, vel:80})));
    return ev;
  }
  if(P.pat==='arp' || P.pat==='arp8'){
    const step = P.pat==='arp' ? 0.25 : 0.5;
    voices.forEach((v,i) => {
      let up = v.upper.slice(); if(P.pat==='arp8') up = up.concat(up.map(n=>n+12)).filter(n=>n<=96);
      const pat = up.length>2 ? up.concat(up.slice(1,-1).reverse()) : up;
      for(let s=0; s*step < B - 1e-6; s++) ev.push({part:'chords', n:pat[s%pat.length], start:i*B+s*step, len:step*0.9, vel: s%4===0?92:74});
    });
    return ev;
  }
  const pat = CHORD_PATS[P.pat].p;
  for(let bar=0; bar*4 < L; bar++) pat.forEach(([s,len]) => {
    const beat = bar*4 + s/4; if(beat >= L) return;
    const i = chordIdxAt(beat), end = Math.min((i+1)*B, beat+len/4);
    voices[i].upper.forEach(n => ev.push({part:'chords', n, start:beat, len:(end-beat)*0.95, vel: s%4===0?92:80}));
  });
  return ev;
}
function bassNoteFor(c){
  const pc = c.b!=null ? (state.key+c.b)%12 : (state.key+c.d)%12;
  let n = 24 + pc; if(n < 28) n += 12;
  return n + 12*(T.bass.oct||0);
}
function genBass(){
  const P = T.bass, ev = [], L = loopBeats(), B = bpc();
  if(P.pat==='sus'){ state.chords.forEach((c,i) => ev.push({part:'bass', n:bassNoteFor(c), start:i*B, len:B*0.97, vel:100})); return ev; }
  const pat = BASS_PATS[P.pat].p;
  for(let bar=0; bar*4 < L; bar++) pat.forEach(([s,len,iv=0]) => {
    const beat = bar*4 + s/4; if(beat >= L) return;
    const i = chordIdxAt(beat), c = state.chords[i], end = Math.min((i+1)*B, beat+len/4);
    let n = bassNoteFor(c) + iv;
    if(iv===7 && !chordPcs(c).includes((n)%12)) n = bassNoteFor(c) + 12;   // si no hay quinta justa, octava
    ev.push({part:'bass', n, start:beat, len:(end-beat)*0.9, vel: s%4===0?104:92});
  });
  return ev;
}
function genMelody(){
  const P = T.mel, L = loopBeats(); if(!state.chords.length) return [];
  const rng = mulberry32(P.seed*9973 + state.key*31 + state.chords.length*7 + (P.dev==='libre'?1:0));
  const [lo, hi] = MEL_RANGES[P.range] || MEL_RANGES.mid;
  const base = keyScalePcs(), bars = Math.ceil(L/4);
  const makeRhythm = () => {
    const on = [];
    for(let s=0;s<16;s++){
      let w = s%4===0 ? 1 : s%2===0 ? 0.55 : 0.22;
      if(s%2===1) w += P.sync*0.55; if(s===4||s===12) w -= P.sync*0.35; if(s===0) w -= P.sync*0.3;
      if(rng() < clamp(w*P.dens*1.35, 0.02, 0.98)) on.push(s);
    }
    if(on.length < 2){ on.push(0, 8); }
    return [...new Set(on)].sort((a,b)=>a-b);
  };
  const rA = makeRhythm(), rB = makeRhythm(), rC = makeRhythm();
  const ev = []; let prev = null, dir = 1, motif = null;
  for(let bar=0; bar<bars; bar++){
    const form = bar%4===3 ? 'B' : 'A';
    const rhythm = P.dev==='libre' ? (bar%2 ? rC : rA) : (form==='A' ? rA : rB);
    const phrasePos = (bar%4)/4; dir = phrasePos < 0.5 ? 1 : -1; if(rng()<0.25) dir = -dir;
    const barNotes = [];
    rhythm.forEach((st, k) => {
      const beat = bar*4 + st/4; if(beat >= L - 1e-6) return;
      const c = state.chords[chordIdxAt(beat)], S = notesIn(localScale(c, base), lo, hi);
      const cpcs = new Set(chordPcs(c)), CT = S.filter(n => cpcs.has(n%12));
      const nextSt = k+1 < rhythm.length ? rhythm[k+1] : 16;
      let lenSt = Math.min(nextSt - st, 8); if(k===rhythm.length-1 && rng()<0.5) lenSt = Math.min(16-st, 8);
      const strong = st%4===0;
      if(prev==null) prev = nearest(CT.length?CT:S, (lo+hi)/2);
      let n;
      const mIdx = motif && P.dev!=='libre' && form==='A' ? motif.findIndex(m => m.st===st) : -1;
      if(mIdx>=0 && P.dev==='rep'){
        n = nearest(S, motif[mIdx].n);
      } else if(mIdx>=0 && P.dev==='seq'){
        // secuencia: misma forma (en grados) desde un nuevo punto de partida
        if(mIdx===0){ n = nearest(CT.length?CT:S, prev + dir*2); }
        else { const prevIdx = S.indexOf(nearest(S, barNotes.length?barNotes[barNotes.length-1].n:prev)); n = S[clamp(prevIdx + motif[mIdx].deg, 0, S.length-1)]; }
      } else if(strong){
        const target = prev + dir*Math.floor(rng()*4);
        n = (CT.length?CT:S).reduce((b,x) => (Math.abs(x-target) + (x===prev?1.5:0)) < (Math.abs(b-target) + (b===prev?1.5:0)) ? x : b);
      } else {
        const idx = S.indexOf(nearest(S, prev));
        const r = rng(); const mv = r < 0.12 ? 0 : r < 0.27 ? dir*(2+Math.floor(rng()*2)) : dir;
        n = S[clamp(idx+mv, 0, S.length-1)];
      }
      if(strong && CT.length && !cpcs.has(n%12)) n = nearest(CT, n);
      if(n >= hi-2) dir = -1; if(n <= lo+2) dir = 1;
      // apoyatura: nota de paso en tiempo fuerte que resuelve por grado
      if(P.appog && strong && lenSt>=4 && rng()<0.3 && cpcs.has(n%12)){
        const idx = S.indexOf(n), up = S[idx+1];
        if(up!=null && !cpcs.has(up%12)){
          const h = lenSt/2;
          barNotes.push({st, n:up, len:h, vel:100, app:true});
          barNotes.push({st:st+h, n, len:lenSt-h, vel:82});
          prev = n; return;
        }
      }
      barNotes.push({st, n, len:lenSt, vel: strong?100:80+Math.floor(rng()*12)});
      prev = n;
    });
    if(!motif && form==='A' && barNotes.length){
      motif = barNotes.filter(x=>!x.app).map((x,j,arr) => ({st:x.st, n:x.n, deg: j? (()=>{ const c=state.chords[chordIdxAt(bar*4+x.st/4)], S=notesIn(localScale(c,base),lo,hi); return S.indexOf(nearest(S,x.n)) - S.indexOf(nearest(S,arr[j-1].n)); })() : 0}));
    }
    barNotes.forEach(x => ev.push({part:'mel', n:x.n, start:bar*4 + x.st/4, len:Math.max(0.1, x.len/4*0.92), vel:x.vel}));
  }
  // la última nota descansa en la fundamental del último acorde
  if(ev.length){
    const last = ev[ev.length-1], c = state.chords[state.chords.length-1], root = (state.key+c.d)%12;
    const R = notesIn(new Set([root]), lo, hi); if(R.length) last.n = nearest(R, last.n);
    last.len = Math.max(last.len, Math.min(2, L - last.start - 0.05));
  }
  return ev.filter(e => e.start < L);
}
/* trig conditions (manual 10.10.2): A:B cuenta ciclos de la pista; aquí la pista de batería es de 16 pasos = 1 compás */
const CONDS = ['1:2','2:2','1:4','2:4','3:4','4:4','1:8','8:8','!1:2','!4:4','1ST','!1ST','FILL','!FILL'];
const condLabel = c => c ? c.replace(/^!/, '¬') : '';
function condMet(c, barIdx){
  if(!c) return true;
  const neg = c[0]==='!', k = neg ? c.slice(1) : c; let ok;
  if(k==='FILL') ok = !!TL.fill; else if(k==='1ST') ok = barIdx===0;
  else { const [a,b] = k.split(':').map(Number); ok = (barIdx % b) === a-1; }
  return neg ? !ok : ok;
}
function genDrums(barOffset=0){
  const L = loopBeats(), ev = [], g = T.drums.grid, cond = T.drums.cond || {};
  for(let bar=0; bar*4 < L; bar++) DRUMS.forEach(d => g[d].forEach((v,s) => {
    if(!v) return; const beat = bar*4 + s/4; if(beat >= L) return;
    if(!condMet(cond[d] && cond[d][s], barOffset + bar)) return;
    ev.push({part:'drums', d, start:beat, len:0.2, vel: v===2 ? 127 : (d==='ch'||d==='p') ? 78 : 100});
  }));
  return ev;
}
function applySwing(ev){
  const sw = T.swing; if(sw===50) return ev;
  return ev.map(e => { const st = e.start*4; const r = Math.round(st);
    if(Math.abs(st-r) < 1e-6 && r%2===1) return {...e, start: e.start + (sw-50)/100*0.5}; return e; });
}
function buildAll(barOffset=0){
  if(!state.chords.length) return [];
  const voices = voiceAll();
  let ev = [];
  if(T.chords.on) ev = ev.concat(genChords(voices));
  if(T.bass.on)   ev = ev.concat(genBass());
  if(T.mel.on)    ev = ev.concat(genMelody());
  if(T.drums.on)  ev = ev.concat(genDrums(barOffset));
  return applySwing(ev).sort((a,b)=>a.start-b.start);
}

/* ---------- sonidos ---------- */
let noiseBuf = null;
function noise(){ const ac=audio(); if(noiseBuf) return noiseBuf; const len=ac.sampleRate; noiseBuf=ac.createBuffer(1,len,ac.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<len;i++) d[i]=Math.random()*2-1; return noiseBuf; }
function drumHit(d, t, vel, vol){
  const ac = audio(), out = ac.createGain(); out.gain.value = vol * vel/127; out.connect(master);
  if(d==='k'){
    const o=ac.createOscillator(), g=ac.createGain(); o.frequency.setValueAtTime(160,t); o.frequency.exponentialRampToValueAtTime(42,t+0.12);
    g.gain.setValueAtTime(1.0,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.45); o.connect(g); g.connect(out); o.start(t); o.stop(t+0.5); liveVoices.push(o); return;
  }
  const src=ac.createBufferSource(); src.buffer=noise(); const f=ac.createBiquadFilter(), g=ac.createGain();
  src.connect(f); f.connect(g); g.connect(out);
  if(d==='c'){ f.type='bandpass'; f.frequency.value=1400; f.Q.value=0.9; g.gain.setValueAtTime(0,t);
    [0,0.011,0.022].forEach(o => { g.gain.setValueAtTime(0.9,t+o); g.gain.exponentialRampToValueAtTime(0.2,t+o+0.009); });
    g.gain.setValueAtTime(0.7,t+0.03); g.gain.exponentialRampToValueAtTime(0.001,t+0.22); out.connect(verb); src.start(t); src.stop(t+0.3); }
  else if(d==='ch'){ f.type='highpass'; f.frequency.value=7500; g.gain.setValueAtTime(0.5,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.05); src.start(t); src.stop(t+0.08); }
  else if(d==='oh'){ f.type='highpass'; f.frequency.value=6500; g.gain.setValueAtTime(0.4,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.32); src.start(t); src.stop(t+0.35); }
  else { const o=ac.createOscillator(); o.type='triangle'; o.frequency.setValueAtTime(820,t); o.frequency.exponentialRampToValueAtTime(420,t+0.05);
    const g2=ac.createGain(); g2.gain.setValueAtTime(0.5,t); g2.gain.exponentialRampToValueAtTime(0.001,t+0.12); o.connect(g2); g2.connect(out); o.start(t); o.stop(t+0.15); liveVoices.push(o);
    f.type='bandpass'; f.frequency.value=3000; g.gain.setValueAtTime(0.15,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.03); src.start(t); src.stop(t+0.05); }
  liveVoices.push(src);
}
function bassVoice(n, t, dur, vel, vol){
  const ac=audio(), o=ac.createOscillator(), s=ac.createOscillator(), f=ac.createBiquadFilter(), g=ac.createGain(), out=ac.createGain();
  o.type='sawtooth'; o.frequency.value=mtof(n); s.type='sine'; s.frequency.value=mtof(n);
  f.type='lowpass'; f.Q.value=4; f.frequency.setValueAtTime(900,t); f.frequency.exponentialRampToValueAtTime(220,t+Math.min(0.25,dur));
  const sg=ac.createGain(); sg.gain.value=0.9;
  o.connect(f); s.connect(sg); f.connect(g); sg.connect(g);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(1,t+0.005); g.gain.setValueAtTime(1,t+dur); g.gain.linearRampToValueAtTime(0,t+dur+0.04);
  out.gain.value = 0.16*vol*vel/127; g.connect(out); out.connect(master);
  [o,s].forEach(x => { x.start(t); x.stop(t+dur+0.06); liveVoices.push(x); });
}
function leadVoice(n, t, dur, vel, vol){
  const ac=audio(), f=ac.createBiquadFilter(), g=ac.createGain(), out=ac.createGain();
  f.type='lowpass'; f.Q.value=2; f.frequency.setValueAtTime(4200,t); f.frequency.exponentialRampToValueAtTime(1500,t+0.3);
  const os = [[ 'sawtooth',-5],['square',5]].map(([ty,dt]) => { const o=ac.createOscillator(); o.type=ty; o.frequency.value=mtof(n); o.detune.value=dt; o.connect(f); return o; });
  f.connect(g); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(1,t+0.01); g.gain.setTargetAtTime(0.6,t+0.02,0.15);
  g.gain.setValueAtTime(0.6,t+dur); g.gain.linearRampToValueAtTime(0,t+dur+0.12);
  out.gain.value = 0.07*vol*vel/127; g.connect(out); out.connect(master); out.connect(verb);
  os.forEach(o => { o.start(t); o.stop(t+dur+0.15); liveVoices.push(o); });
}
function playEvent(e, t, spb){
  const P = T[e.part==='mel'?'mel':e.part];
  if(e.part==='drums') drumHit(e.d, t, e.vel, T.drums.vol);
  else if(e.part==='bass') bassVoice(e.n, t, e.len*spb, e.vel, T.bass.vol);
  else if(e.part==='mel') leadVoice(e.n, t, e.len*spb, e.vel, T.mel.vol);
  else synthNote(e.n, t, e.len*spb, (e.vel/127)*T.chords.vol);
}

/* ---------- transporte del taller ---------- */
const TL = {timer:null, next:0, loops:[], bar:0, fill:false};
const _stopAll = stopAll;
stopAll = function(){ if(TL.timer){ clearInterval(TL.timer); TL.timer=null; } TL.loops=[]; _stopAll(); setPlayBtn(); };
function setPlayBtn(){ const b=$('#tlPlay'); if(b) b.textContent = TL.timer ? '■ Parar' : '▶ Loop'; }
function scheduleLoop(t0){
  const ev = buildAll(TL.bar), spb = 60/bpm(), len = loopBeats()*spb;
  TL.bar += Math.ceil(loopBeats()/4);
  ev.forEach(e => playEvent(e, t0 + e.start*spb, spb));
  TL.loops.push([t0, len]); if(TL.loops.length>4) TL.loops.shift();
  return len;
}
function tlTick(){
  const ac = audio(); let guard = 0;
  while(TL.next < ac.currentTime + 0.4 && guard++ < 4){ const len = scheduleLoop(TL.next); if(!(len>0)) { stopAll(); return; } TL.next += len; }
  // limpieza de voces ya terminadas para no acumular referencias
  if(liveVoices.length > 3000) liveVoices.splice(0, liveVoices.length-1500);
}
function tlPlay(){
  if(TL.timer){ stopAll(); return; }
  if(!state.chords.length){ alert('Primero elige o crea una progresión en Armonía.'); return; }
  stopAll(); const ac = audio(); TL.next = ac.currentTime + 0.12; TL.bar = 0;
  TL.timer = setInterval(tlTick, 60); tlTick(); setPlayBtn(); requestAnimationFrame(drawRoll);
}

/* ---------- MIDI: enviar una parte ---------- */
function sendPart(part){
  if(!midiOut){ alert('Conecta primero el MIDI en la pestaña Armonía (sección «Conexión MIDI con el Tonverk»).'); return; }
  stopAll();
  const ev = buildAll().filter(e => e.part===part), spb = 60/bpm(), now = performance.now()+100;
  const map = DRUM_MAP[T.drums.map];
  ev.forEach(e => {
    const n = e.part==='drums' ? map[e.d] : e.n;
    const tOn = now + e.start*spb*1000, tOff = now + (e.start+e.len)*spb*1000;
    playTimers.push(setTimeout(() => midiNote(n, e.vel, tOn, tOff), Math.max(0, tOn - performance.now() - 60)));
  });
}

/* ---------- exportar MIDI multipista ---------- */
function hasConds(){ const c = T.drums.cond||{}; return T.drums.on && DRUMS.some(d => (c[d]||[]).some(Boolean)); }
function exportMultiMidi(){
  if(!state.chords.length) return;
  const L = loopBeats(), barsPerLoop = Math.ceil(L/4);
  const reps = hasConds() ? Math.max(1, Math.ceil(8 / barsPerLoop)) : 1;
  let ev = [];
  for(let r=0; r<reps; r++) ev = ev.concat(buildAll(r*barsPerLoop).map(e => ({...e, start: e.start + r*L})));
  if(!ev.length) return;
  const PPQ = 480, tempo = Math.round(60000000/bpm());
  const txt = s => [...new TextEncoder().encode(s)].slice(0,60);
  const trk = body => { const L=body.length; return [0x4d,0x54,0x72,0x6b,(L>>>24)&255,(L>>16)&255,(L>>8)&255,L&255,...body]; };
  const name = (state.title||'Loop') + ' · ' + KEYNAMES[state.key] + (state.mode==='m'?' menor':' mayor');
  const t0 = [0,0xFF,0x03,txt(name).length,...txt(name), 0,0xFF,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255, 0,0xFF,0x58,4,4,2,24,8, 0,0xFF,0x2F,0];
  const parts = [['chords','Acordes',0],['bass','Bajo',1],['mel','Melodía',2],['drums','Batería',9]];
  const tracks = [trk(t0)]; const map = DRUM_MAP[T.drums.map];
  parts.forEach(([p, nm, chn]) => {
    const list = ev.filter(e=>e.part===p); if(!list.length) return;
    const msgs = [];
    list.forEach(e => { const n = p==='drums' ? map[e.d] : e.n; const on=Math.round(e.start*PPQ), off=Math.round((e.start+e.len)*PPQ);
      msgs.push([on,1,[0x90|chn,n,e.vel]]); msgs.push([off,0,[0x80|chn,n,0]]); });
    msgs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const body = [0,0xFF,0x03,txt(nm).length,...txt(nm)]; let last=0;
    msgs.forEach(([t,,m]) => { body.push(...vlq(t-last), ...m); last=t; });
    body.push(0,0xFF,0x2F,0); tracks.push(trk(body));
  });
  const hdr = [0x4d,0x54,0x68,0x64,0,0,0,6,0,1,0,tracks.length,(PPQ>>8)&255,PPQ&255];
  const blob = new Blob([new Uint8Array([...hdr, ...tracks.flat()])], {type:'audio/midi'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (state.title||'loop').replace(/[^\wáéíóúñ -]/gi,'').trim().replace(/\s+/g,'_') + '_loop_' + bpm() + 'bpm.mid';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- piano roll ---------- */
const PART_COL = {chords:'rgba(97,175,239,.45)', bass:'#5fb3b3', mel:'#e8b04b', drums:'#c678dd'};
function drawRoll(){
  const cv = $('#roll'); if(!cv) return;
  const dpr = window.devicePixelRatio||1, W = cv.clientWidth, H = cv.clientHeight;
  if(cv.width !== Math.round(W*dpr) || cv.height !== Math.round(H*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
  const L = loopBeats();
  if(!L){ g.fillStyle='#9aa1ad'; g.fillText('Sin progresión', 10, 20); return; }
  const ev = rollCache || (rollCache = buildAll());
  const notes = ev.filter(e=>e.part!=='drums');
  const lo = Math.min(...notes.map(e=>e.n), 40) - 1, hi = Math.max(...notes.map(e=>e.n), 80) + 1;
  const top = 18, drumH = T.drums.on ? 34 : 0, ph = H - top - drumH - 4;
  const x = b => b/L*W, y = n => top + (hi-n)/(hi-lo)*ph;
  // compases y acordes
  for(let b=0;b<=L;b++){ g.strokeStyle = b%4===0 ? '#3a404b' : '#262a31'; g.beginPath(); g.moveTo(x(b)+.5, top); g.lineTo(x(b)+.5, H); g.stroke(); }
  g.font = '11px system-ui'; g.fillStyle = '#5fb3b3';
  state.chords.forEach((c,i) => { g.fillText(chordName(c), x(i*bpc())+3, 12); });
  // notas C
  g.fillStyle='rgba(255,255,255,.03)'; for(let n=lo;n<=hi;n++) if(n%12===0) g.fillRect(0, y(n)-0.5, W, 1);
  const rowH = Math.max(2, ph/(hi-lo) - 0.5);
  ['chords','bass','mel'].forEach(p => { g.fillStyle = PART_COL[p];
    notes.filter(e=>e.part===p).forEach(e => g.fillRect(x(e.start), y(e.n)-rowH/2, Math.max(2, x(e.len)-1), rowH)); });
  if(drumH){
    const dy = H - drumH; g.fillStyle = '#1b1e24'; g.fillRect(0, dy, W, drumH);
    ev.filter(e=>e.part==='drums').forEach(e => { const r = DRUMS.indexOf(e.d); g.fillStyle = r===0 ? '#e8b04b' : r===1 ? '#e06c75' : '#c678dd';
      g.fillRect(x(e.start), dy + 3 + r*6, Math.max(2, W/L/5), 4); });
  }
  // cabezal
  if(TL.timer && actx){
    const now = actx.currentTime; const cur = [...TL.loops].reverse().find(([s]) => s <= now);
    if(cur){ const pos = (now-cur[0])/cur[1]; g.fillStyle='#fff'; g.fillRect(clamp(pos,0,1)*W, 0, 2, H); }
    requestAnimationFrame(drawRoll);
  }
}
let rollCache = null;
function tallerRefresh(){ rollCache = null; renderTallerInfo(); drawRoll(); }

/* ---------- UI del taller ---------- */
function opt(obj, sel){ return Object.entries(obj).map(([k,v]) => `<option value="${k}" ${k===sel?'selected':''}>${esc(v.n||v[2]||v)}</option>`).join(''); }
function renderTallerUI(){
  const box = $('#tlParts'); if(!box) return;
  box.innerHTML = `
  <div class="card part"><div class="row" style="justify-content:space-between"><h3 style="margin:0;color:#61afef">Acordes</h3>
     <label class="sw"><input type="checkbox" data-on="chords" ${T.chords.on?'checked':''}> activo</label></div>
     <div class="row"><label class="f">Ritmo <select data-k="chords.pat">${opt(CHORD_PATS, T.chords.pat)}</select></label>
     <label class="f">Volumen <input type="range" min="0" max="1" step="0.05" data-k="chords.vol" value="${T.chords.vol}"></label></div>
     <p class="small muted">Usa el voicing elegido en Armonía (voces superiores; el bajo va en su propia parte).</p>
     <button class="b sm" data-send="chords">→ Tonverk</button></div>
  <div class="card part"><div class="row" style="justify-content:space-between"><h3 style="margin:0;color:#5fb3b3">Bajo</h3>
     <label class="sw"><input type="checkbox" data-on="bass" ${T.bass.on?'checked':''}> activo</label></div>
     <div class="row"><label class="f">Patrón <select data-k="bass.pat">${opt(BASS_PATS, T.bass.pat)}</select></label>
     <label class="f">Octava <select data-k="bass.oct">${[-1,0,1].map(o=>`<option value="${o}" ${o==T.bass.oct?'selected':''}>${o>0?'+':''}${o}</option>`).join('')}</select></label>
     <label class="f">Volumen <input type="range" min="0" max="1" step="0.05" data-k="bass.vol" value="${T.bass.vol}"></label></div>
     <p class="small muted">Sigue el bajo de cada acorde (respeta las inversiones del lamento, la N6…).</p>
     <button class="b sm" data-send="bass">→ Tonverk</button></div>
  <div class="card part"><div class="row" style="justify-content:space-between"><h3 style="margin:0;color:#e8b04b">Melodía / topline</h3>
     <label class="sw"><input type="checkbox" data-on="mel" ${T.mel.on?'checked':''}> activo</label></div>
     <div class="row">
       <label class="f">Densidad <input type="range" min="0.15" max="1" step="0.05" data-k="mel.dens" value="${T.mel.dens}"></label>
       <label class="f">Síncopa <input type="range" min="0" max="1" step="0.05" data-k="mel.sync" value="${T.mel.sync}"></label>
       <label class="f">Registro <select data-k="mel.range">${opt(MEL_RANGES, T.mel.range)}</select></label>
       <label class="f">Desarrollo <select data-k="mel.dev">
         <option value="seq" ${T.mel.dev==='seq'?'selected':''}>Motivo en secuencia (romántico)</option>
         <option value="rep" ${T.mel.dev==='rep'?'selected':''}>Motivo repetido (gancho)</option>
         <option value="libre" ${T.mel.dev==='libre'?'selected':''}>Libre</option></select></label>
       <label class="sw"><input type="checkbox" data-k="mel.appog" ${T.mel.appog?'checked':''}> apoyaturas</label>
       <label class="f">Volumen <input type="range" min="0" max="1" step="0.05" data-k="mel.vol" value="${T.mel.vol}"></label>
     </div>
     <div class="row" style="margin-top:6px"><button class="b sm pri" id="melNew">🎲 Otra melodía</button><span class="small muted">semilla <span id="melSeed">${T.mel.seed}</span></span>
     <button class="b sm" data-send="mel">→ Tonverk</button></div>
     <p class="small muted">Notas del acorde en los tiempos fuertes, grados conjuntos en los débiles, arco ascendente‑descendente por frase de 4 compases (A A A B). Las apoyaturas, disonancias en tiempo fuerte que resuelven bajando, son la firma de Chopin.</p></div>
  <div class="card part" style="grid-column:1/-1"><div class="row" style="justify-content:space-between"><h3 style="margin:0;color:#c678dd">Batería</h3>
     <label class="sw"><input type="checkbox" data-on="drums" ${T.drums.on?'checked':''}> activo</label></div>
     <div class="row">
       <label class="f">Estilo <select id="drStyle">${Object.entries(DRUM_STYLES).map(([k,v])=>`<option value="${k}" ${k===T.drums.style?'selected':''}>${esc(v.n)} · ${v.bpm} BPM</option>`).join('')}</select></label>
       <label class="f">Mapa MIDI <select data-k="drums.map"><option value="sub" ${T.drums.map==='sub'?'selected':''}>Tonverk Subtracks (60·62·64·65·67)</option><option value="gm" ${T.drums.map==='gm'?'selected':''}>General MIDI (36·39·42·46·37)</option></select></label>
       <label class="f">Volumen <input type="range" min="0" max="1" step="0.05" data-k="drums.vol" value="${T.drums.vol}"></label>
       <button class="b sm" data-send="drums">→ Tonverk</button>
     </div>
     <div class="row" style="margin-top:8px"><button class="b sm" id="autoVar">✨ Variaciones automáticas</button><button class="b sm" id="condMode">Editar condiciones</button><button class="b sm" id="fillBtn">FILL</button><button class="b sm" id="clearCond">Quitar condiciones</button></div>
     <div class="dgrid" id="dGrid"></div>
     <p class="small muted">Las <b>trig conditions</b> hacen que el patrón cambie solo: <span class="kbd">1:2</span> suena en los compases impares, <span class="kbd">4:4</span> uno de cada cuatro, <span class="kbd">8:8</span> el último de cada ocho, <span class="kbd">¬</span> invierte la condición, <span class="kbd">FILL</span> solo con el botón FILL. En «Editar condiciones», toca un paso activo para recorrerlas. En el Tonverk: en GRID RECORDING mantén pulsado el trig y elige <b>COND</b> con el knob H (TRIG PAGE 1, manual 10.10.2). Para que A:B cuente compases como aquí, pon la pista de batería a 16 pasos (PAGE SETUP en PER TRACK, 10.9.2). El MIDI multipista exporta 8 compases para que se oigan las variaciones.</p>
     <p class="small muted">Toca una celda: apagada → normal → acento. En el Tonverk, una pista con la máquina <b>Subtracks</b> recibe los 8 sonidos por las notas 60, 62, 64, 65, 67, 69, 71 y 72 (manual 8.4). Así puedes enviar todo el patrón de una vez en LIVE RECORDING.</p></div>`;
  renderDrumGrid();
}
let condMode = false;
function renderDrumGrid(){
  const g = $('#dGrid'); if(!g) return;
  const cond = T.drums.cond || {};
  g.innerHTML = DRUMS.map(d => `<div class="drow"><span class="dl">${DRUM_NAMES[d]}</span>${T.drums.grid[d].map((v,s) => { const c = cond[d] && cond[d][s];
    return `<button class="dc ${v===2?'acc':v?'on':''} ${s%4===0?'beat':''} ${c?'cond':''}" data-d="${d}" data-s="${s}" title="${c?'Condición '+condLabel(c):''}">${c?`<i>${condLabel(c)}</i>`:''}</button>`; }).join('')}</div>`).join('');
  const b = $('#condMode'); if(b){ b.classList.toggle('pri', condMode); b.textContent = condMode ? 'Editando condiciones' : 'Editar condiciones'; }
  const f = $('#fillBtn'); if(f) f.classList.toggle('pri', TL.fill);
}
/* variaciones automáticas: añade trigs condicionados sin tocar el patrón base */
function autoVariations(){
  const g = T.drums.grid, c = T.drums.cond = {k:Array(16).fill(null), c:Array(16).fill(null), ch:Array(16).fill(null), oh:Array(16).fill(null), p:Array(16).fill(null)};
  const add = (d, s, cond, v=1) => { if(!g[d][s]){ g[d][s] = v; c[d][s] = cond; } };
  const sparse = g.k.filter(Boolean).length <= 3;
  add('k', 14, '4:4');                       // bombo fantasma cada 4 compases
  if(!sparse) add('k', 10, '8:8');
  add('oh', 15, '2:2');                      // hat abierto que respira cada 2
  add('p', 3, '1:2'); add('p', 11, '2:2');   // pregunta‑respuesta de percusión
  [12,13,14,15].forEach((s,i) => add('c', s, '8:8', i===3?2:1));   // redoble cada 8 compases
  if(g.ch.filter(Boolean).length > 8) { const s = g.ch.findIndex((v,i)=>v && i%4===2 && !c.ch[i]); if(s>=0) c.ch[s] = '!4:4'; }   // hueco cada 4
  [13,14,15].forEach(s => add('ch', s, 'FILL', 2));                 // relleno manual con FILL
  saveT(); renderDrumGrid(); tallerRefresh();
}
function renderTallerInfo(){
  const el = $('#tlInfo'); if(!el) return;
  const L = loopBeats(), bars = L/4;
  el.innerHTML = state.chords.length ? `${esc(state.title||'Progresión')} · ${KEYNAMES[state.key]} ${state.mode==='m'?'menor':'mayor'} · ${fmt(bars,2)} compases · ${bpm()} BPM` : 'Sin progresión';
  const sw = $('#tlSwingVal'); if(sw) sw.textContent = T.swing + ' %';
  const tip = $('#tlTvTip'); if(tip){
    const steps = Math.round(L*4);
    tip.innerHTML = `En el Tonverk: <span class="kbd">[FUNC]+[PAGE]</span> LENGTH = <b>${steps}</b> pasos${steps>256?' (supera el máximo de 256: divide la progresión en dos patrones)':''} · SWING en <span class="kbd">[TEMPO]</span> = <b>${T.swing} %</b> · graba cada parte con <span class="kbd">[RECORD]+[PLAY]</span> seleccionando antes su pista.`;
  }
}
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.k; if(!k || !e.target.closest('#t-taller')) return;
  const [p, f] = k.split('.'); let v = e.target.type==='checkbox' ? e.target.checked : e.target.value;
  if(e.target.type==='range' || f==='oct') v = +v;
  T[p][f] = v; saveT(); tallerRefresh();
});
document.addEventListener('change', e => {
  if(e.target.dataset && e.target.dataset.on){ T[e.target.dataset.on].on = e.target.checked; saveT(); tallerRefresh(); }
  if(e.target.id==='drStyle'){ T.drums.style = e.target.value; T.drums.grid = deep(pickGrid(e.target.value)); T.drums.cond = {}; saveT(); renderDrumGrid(); tallerRefresh(); }
  if(e.target.id==='tlSwing'){ T.swing = +e.target.value; saveT(); tallerRefresh(); }
});
document.addEventListener('click', e => {
  const c = e.target.closest('.dc');
  if(c && condMode){ const d=c.dataset.d, s=+c.dataset.s; if(!T.drums.grid[d][s]) return;
    T.drums.cond = T.drums.cond || {}; T.drums.cond[d] = T.drums.cond[d] || Array(16).fill(null);
    const cur = T.drums.cond[d][s], i = CONDS.indexOf(cur); T.drums.cond[d][s] = i+1 < CONDS.length ? CONDS[i+1] : null;
    saveT(); renderDrumGrid(); tallerRefresh(); return; }
  if(c){ const d=c.dataset.d, s=+c.dataset.s; T.drums.grid[d][s] = (T.drums.grid[d][s]+1)%3;
    if(!T.drums.grid[d][s] && T.drums.cond && T.drums.cond[d]) T.drums.cond[d][s] = null;
    saveT(); renderDrumGrid(); tallerRefresh();
    if(T.drums.grid[d][s]) drumHit(d, audio().currentTime+0.01, T.drums.grid[d][s]===2?127:100, T.drums.vol); return; }
  if(e.target.id==='condMode'){ condMode = !condMode; renderDrumGrid(); return; }
  if(e.target.id==='autoVar'){ autoVariations(); return; }
  if(e.target.id==='clearCond'){ T.drums.cond = {}; saveT(); renderDrumGrid(); tallerRefresh(); return; }
  if(e.target.id==='fillBtn'){ TL.fill = !TL.fill; renderDrumGrid(); return; }
  if(e.target.id==='melNew'){ T.mel.seed = Math.floor(Math.random()*99999); saveT(); $('#melSeed').textContent = T.mel.seed; tallerRefresh(); return; }
  if(e.target.id==='tlPlay'){ tlPlay(); return; }
  if(e.target.id==='tlMidi'){ exportMultiMidi(); return; }
  const s = e.target.closest('[data-send]'); if(s) sendPart(s.dataset.send);
});
$('#tlSwing') && ($('#tlSwing').value = T.swing);
window.addEventListener('resize', () => drawRoll());

/* =====================================================================
   ESTRUCTURA (arreglo) → SONG MODE
   ===================================================================== */
const EL = [['k','Bombo'],['d','Percusión'],['b','Bajo'],['c','Acordes'],['m','Melodía'],['x','FX / texturas']];
const EL_TRACKS = {k:['T1'], d:['T2','T3'], b:['T4'], c:['T5','T6'], m:['T7'], x:['T8']};
const SEC = (name, bars, e, els) => ({name, bars, e, els});
const ARR_TEMPLATES = {
  club: {n:'Club / extended mix', s:[SEC('Intro',32,2,'kd'),SEC('Groove',16,3,'kdb'),SEC('Breakdown',32,2,'cmx'),SEC('Build‑up',16,4,'dbcmx'),SEC('Drop',32,5,'kdbcmx'),SEC('Break',16,3,'dcx'),SEC('Drop 2',32,5,'kdbcmx'),SEC('Outro',32,2,'kd')]},
  radio: {n:'Radio edit (~3:30)', s:[SEC('Intro',8,2,'dcx'),SEC('Verso',16,3,'kdbc'),SEC('Build‑up',8,4,'dbcm'),SEC('Drop',16,5,'kdbcm'),SEC('Breakdown',16,2,'cm'),SEC('Build‑up',8,4,'dbcm'),SEC('Drop',16,5,'kdbcmx'),SEC('Outro',8,2,'kc')]},
  progressive: {n:'Progressive (largo, evolutivo)', s:[SEC('Intro',32,2,'kd'),SEC('Entra bajo',32,3,'kdb'),SEC('Entra armonía',32,3,'kdbc'),SEC('Breakdown',48,2,'cmx'),SEC('Build‑up',16,4,'dbcm'),SEC('Clímax',32,5,'kdbcmx'),SEC('Descompresión',32,3,'kdbc'),SEC('Outro',32,2,'kd')]},
  melodic: {n:'Melodic techno', s:[SEC('Intro',32,2,'kdx'),SEC('Groove',32,3,'kdb'),SEC('Tensión',16,3,'kdbx'),SEC('Breakdown',32,2,'cmx'),SEC('Build‑up',16,4,'dbcmx'),SEC('Drop',32,5,'kdbcm'),SEC('Variación',32,4,'kdbmx'),SEC('Outro',32,2,'kd')]},
  nocturne: {n:'Pieza de escucha (nocturno electrónico)', s:[SEC('Exposición',16,2,'cm'),SEC('Entra el ritmo',16,3,'dbcm'),SEC('Desarrollo',16,4,'kdbcm'),SEC('Clímax',16,5,'kdbcmx'),SEC('Reexposición',16,3,'cm'),SEC('Coda',8,1,'c')]}
};
const SEC_TIPS = [
  [/intro|outro/i, 'Solo percusión y bombo durante 16–32 compases para que el DJ pueda mezclar. Graba la entrada progresiva de los hats con trig conditions (10.10.2).'],
  [/break(down)?$|breakdown|exposición|reexposición|coda/i, 'Quita el bombo (ROW MUTE) y deja respirar la armonía: aquí luce la progresión romántica con reverb larga en el send.'],
  [/build|tensión|entra/i, 'Sube el cutoff con un LFO en rampa o con parameter locks, usa FILL mode (10.10.3) y retrigs de clap (10.7) en los últimos compases. Una N6 o una Ger+6 aquí multiplica la tensión.'],
  [/drop|clímax|groove|verso|variación|desarrollo/i, 'Todo dentro: el sidechain del bus de música desde TRK1 da el bombeo. Varía cada 8 compases con trig conditions para que no se repita.'],
  [/break$|descompresión/i, 'Retira el bajo o la melodía para preparar el siguiente drop sin perder energía.']
];
let ARR = store.get('arr', null) || {tpl:'club', patBars:4, s: deep(ARR_TEMPLATES.club.s)};
const saveArr = () => store.set('arr', ARR);
const mmss = sec => Math.floor(sec/60) + ':' + String(Math.round(sec%60)).padStart(2,'0');
function renderArr(){
  const box = $('#arrBox'); if(!box) return;
  const spBar = 240/bpm(); let cum = 0;
  const total = ARR.s.reduce((a,s)=>a+s.bars,0);
  const colors = ['#2a3d4a','#2f5d62','#5fb3b3','#e8b04b','#e06c75'];
  $('#arrTimeline').innerHTML = ARR.s.map(s => `<div class="tb" style="flex:${s.bars};height:${20+s.e*16}px;background:${colors[s.e-1]}" title="${esc(s.name)}"><span>${esc(s.name)}</span></div>`).join('');
  $('#arrTotal').innerHTML = `<b>${total}</b> compases · <b>${mmss(total*spBar)}</b> a ${bpm()} BPM`;
  box.innerHTML = ARR.s.map((s,i) => { const t = cum*spBar; cum += s.bars;
    const tip = (SEC_TIPS.find(([re]) => re.test(s.name))||[,''])[1];
    return `<div class="sec">
      <div class="row">
        <span class="kbd">${mmss(t)}</span>
        <input data-a="name" data-i="${i}" value="${esc(s.name)}" style="flex:1;min-width:120px">
        <button class="b sm" data-a="bars-" data-i="${i}">−</button><span style="min-width:62px;text-align:center"><b>${s.bars}</b> comp.</span><button class="b sm" data-a="bars+" data-i="${i}">+</button>
        <label class="f">Energía <select data-a="e" data-i="${i}">${[1,2,3,4,5].map(v=>`<option ${v===s.e?'selected':''}>${v}</option>`).join('')}</select></label>
        <label class="f">Transp. <select data-a="t" data-i="${i}">${[-2,-1,0,1,2,3,5,7].map(v=>`<option value="${v}" ${v===(s.t||0)?'selected':''}>${v>0?'+':''}${v}</option>`).join('')}</select></label>
        <button class="b sm" data-a="up" data-i="${i}" title="Subir">↑</button><button class="b sm" data-a="del" data-i="${i}" title="Quitar">×</button>
      </div>
      <div class="chips" style="margin-top:6px">${EL.map(([k,l]) => `<label><input type="checkbox" data-a="el" data-el="${k}" data-i="${i}" ${s.els.includes(k)?'checked':''}>${l}</label>`).join('')}</div>
      ${s.bars%8 ? `<p class="small" style="color:var(--bad);margin:4px 0 0">${s.bars} compases no es múltiplo de 8: puede descuadrar las frases para los DJs.</p>`:''}
      ${tip ? `<p class="small muted" style="margin:4px 0 0">${tip}</p>`:''}
    </div>`; }).join('');
  // Song mode
  const pb = ARR.patBars, steps = pb*16, rows = [], ptn = {}; let next = 0;
  ARR.s.forEach(s => {
    const key = s.name.replace(/\s*\d+$/,'').trim().toLowerCase() + '|' + s.els.split('').sort().join('') + '|' + (s.t||0);
    if(!(key in ptn)) ptn[key] = next++;
    const id = ptn[key], bank = 'ABCDEFGH'[Math.floor(id/16)] || 'H', num = String(id%16+1).padStart(2,'0');
    const muted = EL.filter(([k]) => !s.els.includes(k)).flatMap(([k]) => EL_TRACKS[k]);
    const full = Math.floor(s.bars/pb), rest = s.bars - full*pb;
    rows.push({label:s.name, p:bank+num, count:full, len:steps, muted, t:s.t||0});
    if(rest) rows.push({label:s.name+' (resto)', p:bank+num, count:1, len:rest*16, muted, t:s.t||0});
  });
  $('#songRows').innerHTML = `<thead><tr><th>Fila</th><th>LABEL</th><th>PTN</th><th>Repeticiones</th><th>ROW LENGTH</th><th>ROW MUTE</th><th>Transp.</th></tr></thead><tbody>` +
    rows.filter(r=>r.count>0).map((r,i) => `<tr><td>${String(i+1).padStart(2,'0')}</td><td>${esc(r.label)}</td><td class="kbd">${r.p}</td><td class="num">${r.count}</td><td class="num">${r.len}</td><td>${r.muted.join(' ')||'—'}</td><td>${r.t ? `<span class="kbd">[PTN]+[${r.t>0?'+':'−'}]</span> ×${Math.abs(r.t)}` : '—'}</td></tr>`).join('') +
    `<tr><td>END</td><td colspan="6" class="muted">STOP o LOOP</td></tr></tbody>`;
  $('#arrPtnCount').textContent = next + ' patrones distintos';
}
document.addEventListener('input', e => {
  const a = e.target.dataset && e.target.dataset.a; if(!a || !e.target.closest('#t-estructura')) return;
  const i = +e.target.dataset.i;
  if(a==='name'){ ARR.s[i].name = e.target.value; saveArr(); renderArrLight(); }
});
function renderArrLight(){ // sin reconstruir los inputs (para no perder el foco)
  const keep = document.activeElement && document.activeElement.dataset ? [document.activeElement.dataset.i, document.activeElement.selectionStart] : null;
  renderArr();
  if(keep){ const el = $(`#arrBox input[data-a="name"][data-i="${keep[0]}"]`); if(el){ el.focus(); try{ el.setSelectionRange(keep[1],keep[1]); }catch(_){} } }
}
document.addEventListener('change', e => {
  const a = e.target.dataset && e.target.dataset.a; if(!e.target.closest || !e.target.closest('#t-estructura')) return;
  if(e.target.id==='arrTpl'){ ARR.tpl = e.target.value; ARR.s = deep(ARR_TEMPLATES[ARR.tpl].s); saveArr(); renderArr(); return; }
  if(e.target.id==='arrPatBars'){ ARR.patBars = +e.target.value; saveArr(); renderArr(); return; }
  const i = +e.target.dataset.i;
  if(a==='e'){ ARR.s[i].e = +e.target.value; saveArr(); renderArr(); }
  if(a==='t'){ ARR.s[i].t = +e.target.value; saveArr(); renderArr(); }
  if(a==='el'){ const k = e.target.dataset.el; ARR.s[i].els = e.target.checked ? ARR.s[i].els + k : ARR.s[i].els.replace(k,''); saveArr(); renderArr(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('#t-estructura [data-a]'); if(!b || b.tagName!=='BUTTON') { if(e.target.id==='arrAdd'){ ARR.s.push(SEC('Nueva sección',16,3,'kdbc')); saveArr(); renderArr(); } return; }
  const i = +b.dataset.i, a = b.dataset.a;
  if(a==='bars+') ARR.s[i].bars = Math.min(256, ARR.s[i].bars + (ARR.s[i].bars>=8?8:4));
  if(a==='bars-') ARR.s[i].bars = Math.max(4, ARR.s[i].bars - (ARR.s[i].bars>8?8:4));
  if(a==='up' && i>0) [ARR.s[i-1], ARR.s[i]] = [ARR.s[i], ARR.s[i-1]];
  if(a==='del') ARR.s.splice(i,1);
  saveArr(); renderArr();
});

/* =====================================================================
   PROYECTOS
   ===================================================================== */
let projects = store.get('projects', []);
function renderProjects(){
  const box = $('#projList'); if(!box) return;
  box.innerHTML = projects.length ? projects.slice().sort((a,b)=>b.t-a.t).map(p => `<div class="row" style="border-top:1px solid var(--line);padding:6px 0">
     <span style="flex:1"><b>${esc(p.name)}</b> <span class="small muted">${KEYNAMES[p.key]} ${p.mode==='m'?'menor':'mayor'} · ${p.bpm} BPM · ${new Date(p.t).toLocaleDateString('es-ES')}</span></span>
     <button class="b sm" data-pl="${p.id}">Abrir</button><button class="b sm" data-pd="${p.id}">×</button></div>`).join('')
    : '<p class="small muted">Aún no hay proyectos guardados.</p>';
}
function snapshot(name){
  return {id:'p'+Date.now(), name, t:Date.now(), key:state.key, mode:state.mode, title:state.title, desc:state.desc, chords:deep(state.chords),
    voicing:$('#voicing').value, dur:$('#dur').value, style:$('#style').value, timbre:$('#timbre').value, bpm:bpm(), taller:deep(T), arr:deep(ARR)};
}
function loadProject(p){
  stopAll();
  state.key = p.key; state.mode = p.mode; state.title = p.title; state.desc = p.desc||''; state.chords = deep(p.chords);
  keyEl.value = p.key; modeEl.value = p.mode;
  ['voicing','dur','style','timbre'].forEach(k => { if(p[k]){ $('#'+k).value = p[k]; store.set(k, p[k]); } });
  bpmEl.value = p.bpm; store.set('bpm', p.bpm); renderTimes();
  T = Object.assign(T, deep(p.taller)); saveT(); ARR = deep(p.arr); saveArr();
  store.set('key', state.key);
  renderPalette(); renderChords(); renderKickTune(); renderTallerUI(); renderArr();
}
document.addEventListener('click', e => {
  if(e.target.id==='projSave'){
    const name = ($('#projName').value||'').trim() || (state.title||'Proyecto').replace(' (editada)','');
    projects.push(snapshot(name)); store.set('projects', projects); $('#projName').value=''; renderProjects(); return;
  }
  const l = e.target.dataset && e.target.dataset.pl, d = e.target.dataset && e.target.dataset.pd;
  if(l){ const p = projects.find(x=>x.id===l); if(p) loadProject(p); }
  if(d && confirm('¿Borrar este proyecto?')){ projects = projects.filter(x=>x.id!==d); store.set('projects', projects); renderProjects(); }
});

/* =====================================================================
   ARMONÍA · MODULACIÓN
   ===================================================================== */
const MOD_TARGETS = [[1,'Medio tono arriba (clásico del último drop)'],[2,'Un tono arriba'],[3,'Tercera menor arriba'],[4,'Tercera mayor arriba (mediante)'],[5,'Cuarta arriba'],[7,'Quinta arriba (dominante)'],[-1,'Medio tono abajo'],[-2,'Un tono abajo']];
const MOD_TECH = {dom:'Dominante de la nueva tonalidad', iiv:'ii – V de la nueva tonalidad', pivot:'Acorde pivote común + V7', dim:'Séptima disminuida (vii°7 de la nueva)', direct:'Directa, sin preparación'};
let MOD = Object.assign({shift:1, tech:'dom'}, store.get('mod', {}));
const md = x => ((x%12)+12)%12;
function modPivots(){
  const N = md(MOD.shift), V = {d:md(N+7), q:'7', rn:'V7 → nueva', k:N};
  if(MOD.tech==='direct') return {chords:[], note:'Cambio directo: funciona sobre todo en el drop, con un golpe o un silencio justo antes.'};
  if(MOD.tech==='dom') return {chords:[V], note:'La dominante de la nueva tonalidad «la anuncia»: la forma más clara.'};
  if(MOD.tech==='dim') return {chords:[{d:md(N+11), q:'dim7', rn:'vii°7 → nueva', k:N}], note:'El acorde disminuido es ambiguo y puede resolver a casi cualquier sitio: ideal para modulaciones lejanas.'};
  if(MOD.tech==='iiv') return {chords:[state.mode==='m' ? {d:md(N+2), q:'hdim7', rn:'iiø7 (nueva)', k:N} : {d:md(N+2), q:'m7', rn:'ii7 (nueva)', k:N}, V], note:'Dos acordes de preparación: suave y elegante.'};
  // pivote común
  const sc = state.mode==='m' ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11];
  const newSet = new Set(sc.map(x => md(x+N))), cands = [];
  for(let deg=0; deg<7; deg++){
    const r = sc[deg], t = sc[(deg+2)%7], f = sc[(deg+4)%7];
    const i3 = md(t-r), i5 = md(f-r), q = i3===4 && i5===7 ? 'M' : i3===3 && i5===7 ? 'm' : i3===3 && i5===6 ? 'dim' : null;
    if(!q || q==='dim') continue;
    if([r,t,f].every(x => newSet.has(x))) cands.push({d:r, q, fn: md(r-N)});
  }
  const pref = [5,2,9,3,8,0,10,4];
  const rk = x => { const i = pref.indexOf(x.fn); return i<0 ? 99 : i; };
  cands.sort((a,b) => rk(a) - rk(b));
  if(!cands.length) return {chords:[V], note:'No hay ningún acorde común entre las dos tonalidades: uso la dominante.'};
  const c = cands[0];
  return {chords:[{d:c.d, q:c.q, rn:`${rnFor(c.d,c.q)} = ${rnFor(c.fn,c.q)} nueva`}, V], note:`El acorde pivote pertenece a las dos tonalidades: en la antigua es ${rnFor(c.d,c.q)} y en la nueva ${rnFor(c.fn,c.q)}. La modulación pasa casi sin notarse.`};
}
const shiftChord = (c, N, tag=true) => ({...c, k: md((c.k||0)+N), d:md(c.d+N), b: c.b!=null ? md(c.b+N) : undefined, rn: tag ? c.rn.replace(/ \(\+?-?\d+\)$/,'') + ` (${MOD.shift>0?'+':''}${MOD.shift})` : c.rn});
function renderMod(){
  const box = $('#modCard'); if(!box) return;
  const N = md(MOD.shift), nk = md(state.key+N), piv = modPivots();
  box.innerHTML = `<h3 style="margin-top:0">Modulación (cambio de tonalidad)</h3>
    <div class="row">
      <label class="f">Destino <select id="modShift">${MOD_TARGETS.map(([v,l]) => `<option value="${v}" ${v===MOD.shift?'selected':''}>${l}</option>`).join('')}</select></label>
      <label class="f">Técnica <select id="modTech">${Object.entries(MOD_TECH).map(([k,l]) => `<option value="${k}" ${k===MOD.tech?'selected':''}>${l}</option>`).join('')}</select></label>
    </div>
    <p>De <b>${KEYNAMES[state.key]} ${state.mode==='m'?'menor':'mayor'}</b> a <b>${KEYNAMES[nk]} ${state.mode==='m'?'menor':'mayor'}</b> · Camelot ${camelot(state.key,state.mode)} → ${camelot(nk,state.mode)}
      ${piv.chords.length ? ' · puente: ' + piv.chords.map(c => `<span class="kbd">${esc(chordName(c))}</span>`).join(' → ') : ''}</p>
    <p class="small muted">${esc(piv.note)}</p>
    <div class="row">
      <button class="b sm" id="modListen">▶ Escuchar la transición</button>
      <button class="b sm pri" id="modApply">Añadir puente + segunda vuelta modulada</button>
      <button class="b sm" id="modBridge">Solo añadir el puente</button>
      <button class="b sm" id="modGo">Pasar a ${KEYNAMES[nk]}</button>
    </div>
    <p class="small"><span class="pill">Tonverk</span> Copia el patrón del drop y aplícale <b>PATTERN TRANSPOSE</b>: mantén <span class="kbd">[PTN]</span> y pulsa <span class="kbd">[+]</span>/<span class="kbd">[−]</span> ${Math.abs(MOD.shift)} ${Math.abs(MOD.shift)===1?'vez':'veces'} (no destructivo, manual 10.10.8). Si algún sonido de batería es afinado, transporta solo las pistas melódicas con <span class="kbd">[TRK]</span> + <span class="kbd">[+]</span>/<span class="kbd">[−]</span> (10.10.7). Los acordes puente van en un patrón corto (1–2 compases) justo antes, en el Song mode. En <b>Estructura</b> puedes marcar la sección transportada.</p>`;
}
document.addEventListener('change', e => {
  if(e.target.id==='modShift'){ MOD.shift = +e.target.value; store.set('mod', MOD); renderMod(); }
  if(e.target.id==='modTech'){ MOD.tech = e.target.value; store.set('mod', MOD); renderMod(); }
});
document.addEventListener('click', e => {
  const id = e.target.id; if(!/^mod(Listen|Apply|Bridge|Go)$/.test(id)) return;
  const N = md(MOD.shift), piv = modPivots().chords;
  if(id==='modListen'){ auditionList([...state.chords.slice(-2), ...piv, ...state.chords.slice(0,2).map(c => shiftChord(c,N))]); return; }
  if(id==='modApply'){ const base = state.chords.slice(); state.chords = [...base, ...deep(piv), ...base.map(c => shiftChord(c,N))]; }
  if(id==='modBridge'){ state.chords = [...state.chords, ...deep(piv)]; }
  if(id==='modGo'){ state.key = md(state.key+N); keyEl.value = state.key; store.set('key', state.key); renderPalette(); renderKickTune(); }
  if(id!=='modGo' && !state.title.endsWith('(editada)')) state.title += ' (editada)';
  renderChords();
});

/* =====================================================================
   TALLER · BUILD‑UP Y FILLS
   ===================================================================== */
let BU = Object.assign({bars:8, roll:true, rollInst:'c', riser:true, sweep:true, kickCut:true, gap:true, impact:true}, store.get('build', {}));
const saveBU = () => store.set('build', BU);
function buEvents(){
  const bars = BU.bars, end = bars*4, ev = [];
  const gapStart = BU.gap ? end-1 : end;
  // bombo en negras; se corta al final
  const cutFrom = BU.kickCut ? (bars>=8 ? end-8 : end-4) : end;
  for(let b=0; b<Math.min(cutFrom, gapStart); b++) ev.push({part:'drums', d:'k', start:b, len:0.2, vel:110});
  // redoble acelerado
  if(BU.roll){
    let t = 0;
    while(t < gapStart - 1e-6){
      const f = t/end, lastBar = t >= end-4;
      let step = f < 0.5 ? 1 : f < 0.75 ? 0.5 : f < 0.875 ? 0.25 : 0.125;
      if(bars<=4 && lastBar && t >= end-2) step = 0.125;
      ev.push({part:'drums', d:BU.rollInst, start:t, len:0.1, vel: Math.round(60 + 67*(t/end))});
      t += step;
    }
  }
  return {ev, end, gapStart};
}
function buildSegments(){
  const bars = BU.bars, end = bars*4, segs = [];
  let prev = null;
  for(let b=0; b<bars; b++){
    const t = b*4, f = t/end;
    let r = f < 0.5 ? '1/4' : f < 0.75 ? '1/8' : f < 0.875 ? '1/16' : '1/32';
    if(prev && prev.r===r) prev.to = b+1; else { prev = {from:b+1, to:b+1, r}; segs.push(prev); }
  }
  return segs;
}
function playBuild(){
  stopAll();
  if(!state.chords.length){ alert('Primero elige una progresión en Armonía.'); return; }
  const ac = audio(), spb = 60/bpm(), t0 = ac.currentTime + 0.1, {ev, end, gapStart} = buEvents();
  ev.forEach(e => drumHit(e.d, t0 + e.start*spb, e.vel, T.drums.vol));
  const tEnd = t0 + gapStart*spb, tDrop = t0 + end*spb;
  // riser de ruido + tono ascendente
  if(BU.riser){
    const src = ac.createBufferSource(); src.buffer = noise(); src.loop = true;
    const f = ac.createBiquadFilter(); f.type='bandpass'; f.Q.value=2.5; f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(9000, tEnd);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, tEnd); g.gain.setValueAtTime(0, tEnd+0.01);
    src.connect(f); f.connect(g); g.connect(master); g.connect(verb); src.start(t0); src.stop(tEnd+0.05); liveVoices.push(src);
    const o = ac.createOscillator(), og = ac.createGain(); o.type='sawtooth'; o.frequency.setValueAtTime(110, t0); o.frequency.exponentialRampToValueAtTime(880, tEnd);
    og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.05, tEnd); og.gain.setValueAtTime(0, tEnd+0.01);
    const of = ac.createBiquadFilter(); of.type='lowpass'; of.frequency.value=3000; o.connect(of); of.connect(og); og.connect(master); o.start(t0); o.stop(tEnd+0.05); liveVoices.push(o);
  }
  // acordes a través de un filtro que se abre
  if(BU.sweep){
    const lp = ac.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=6; lp.frequency.setValueAtTime(180, t0); lp.frequency.exponentialRampToValueAtTime(7000, tEnd);
    const bus = ac.createGain(); bus.gain.value = 0.9; lp.connect(bus); bus.connect(master); bus.connect(verb);
    const voices = voiceAll(), B = bpc();
    for(let beat=0; beat < gapStart; beat += B){
      const i = Math.floor(beat/B) % state.chords.length, dur = Math.min(B, gapStart-beat)*spb;
      voices[i].upper.forEach(n => [-8,8].forEach(dt => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type='sawtooth'; o.frequency.value = mtof(n); o.detune.value = dt;
        const t = t0 + beat*spb; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.035,t+0.05); g.gain.setValueAtTime(0.035,t+dur-0.03); g.gain.linearRampToValueAtTime(0,t+dur);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t+dur+0.02); liveVoices.push(o);
      }));
    }
  }
  // impacto en el drop
  if(BU.impact){
    drumHit('k', tDrop, 127, T.drums.vol);
    const src = ac.createBufferSource(); src.buffer = noise(); const hp = ac.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=3000;
    const g = ac.createGain(); g.gain.setValueAtTime(0.5, tDrop); g.gain.exponentialRampToValueAtTime(0.001, tDrop+2.2);
    src.connect(hp); hp.connect(g); g.connect(master); g.connect(verb); src.start(tDrop); src.stop(tDrop+2.3); liveVoices.push(src);
    const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(90, tDrop); o.frequency.exponentialRampToValueAtTime(30, tDrop+1.2);
    og.gain.setValueAtTime(0.6, tDrop); og.gain.exponentialRampToValueAtTime(0.001, tDrop+1.4); o.connect(og); og.connect(master); o.start(tDrop); o.stop(tDrop+1.5); liveVoices.push(o);
  }
  // dos compases del drop con el loop completo
  buildAll(0).filter(e => e.start < 8).forEach(e => playEvent(e, tDrop + e.start*spb, spb));
}
function exportBuildMidi(){
  const {ev} = buEvents(), PPQ = 480, tempo = Math.round(60000000/bpm()), map = DRUM_MAP[T.drums.map];
  const txt = s => [...new TextEncoder().encode(s)];
  const trk = body => { const L=body.length; return [0x4d,0x54,0x72,0x6b,(L>>>24)&255,(L>>16)&255,(L>>8)&255,L&255,...body]; };
  const msgs = []; ev.forEach(e => { const on=Math.round(e.start*PPQ), off=Math.round((e.start+e.len)*PPQ); msgs.push([on,1,[0x99,map[e.d],e.vel]]); msgs.push([off,0,[0x89,map[e.d],0]]); });
  msgs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const nm = txt('Build-up ' + BU.bars + ' compases');
  const body = [0,0xFF,0x03,nm.length,...nm, 0,0xFF,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255]; let last = 0;
  msgs.forEach(([t,,m]) => { body.push(...vlq(t-last), ...m); last=t; }); body.push(0,0xFF,0x2F,0);
  const blob = new Blob([new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,(PPQ>>8)&255,PPQ&255, ...trk(body)])], {type:'audio/midi'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `buildup_${BU.bars}compases_${bpm()}bpm.mid`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function renderBuild(){
  const box = $('#buildCard'); if(!box) return;
  const steps = BU.bars*16, secs = BU.bars*240/bpm(), segs = buildSegments();
  const last = state.chords[state.chords.length-1];
  const harmTip = last && (last.q==='7'||last.q==='7b9'||Q[last.q].aug6||last.q==='dim7') ? `Tu progresión termina en <b>${esc(last.rn)}</b>: la tensión armónica se suma a la rítmica. Perfecto.` :
    `Consejo armónico: termina el build‑up en una dominante (V7, V7♭9) o en una Ger+6 para que la tensión resuelva en el drop. Usa ⇄ en el último acorde de Armonía.`;
  box.innerHTML = `<h3 style="margin-top:0">Build‑up y fills</h3>
   <div class="row">
     <label class="f">Duración <select id="buBars">${[4,8,16].map(b=>`<option value="${b}" ${b===BU.bars?'selected':''}>${b} compases</option>`).join('')}</select></label>
     <label class="f">Redoble con <select id="buInst"><option value="c" ${BU.rollInst==='c'?'selected':''}>Clap</option><option value="p" ${BU.rollInst==='p'?'selected':''}>Perc / caja</option><option value="ch" ${BU.rollInst==='ch'?'selected':''}>Hat</option></select></label>
   </div>
   <div class="chips" style="margin-top:8px">
     ${[['roll','Redoble acelerado'],['riser','Riser de ruido'],['sweep','Filtro que se abre en los acordes'],['kickCut','Quitar bombo al final'],['gap','Silencio en el último tiempo'],['impact','Impacto en el drop']].map(([k,l]) => `<label><input type="checkbox" data-bu="${k}" ${BU[k]?'checked':''}>${l}</label>`).join('')}
   </div>
   <div class="row" style="margin-top:8px"><button class="b pri sm" id="buPlay">▶ Escuchar build‑up + drop</button><button class="b sm" id="buMidi">⬇ MIDI del redoble</button></div>
   <p class="small">${harmTip}</p>
   <h3>Receta para el Tonverk <span class="muted small">(${BU.bars} compases · ${fmt(secs,1)} s)</span></h3>
   <ol class="small">
     <li>Patrón de build‑up con LENGTH <b>${steps}</b> pasos (<span class="kbd">[FUNC]+[PAGE]</span>)${steps>256?' — supera 256: haz dos patrones de '+steps/2:''}.</li>
     ${BU.roll ? `<li><b>Redoble</b> en la pista del ${BU.rollInst==='c'?'clap':BU.rollInst==='p'?'perc':'hat'}: un trig al principio de cada tramo con <b>RTRG ON</b>, <b>LEN</b> hasta el siguiente trig y <b>RVEL</b> positivo (p. ej. +63) para que crezca (TRIG PAGE 1, 12.2). Bloquea <b>RTIM</b> por tramos: ${segs.map(g => `compás ${g.from}${g.to>g.from?'–'+g.to:''}: <span class="kbd">${g.r}</span>`).join(' · ')}.</li>`:''}
     ${BU.riser ? `<li><b>Riser</b>: en una pista con ruido o un pad, un VOICE LFO con <b>WAVE</b> en rampa (unipolar), <b>MODE ONE</b> y <b>DEST</b> el cutoff del filtro; ajusta SPD/MULT para que el ciclo dure los ${BU.bars} compases (${fmt(secs,1)} s) (12.12).</li>`:''}
     ${BU.sweep ? `<li><b>Filtro en los acordes</b>: mismo truco con el LFO, o parameter locks crecientes de cutoff en el primer paso de cada compás (10.10.1). Una alternativa es el Multimode Filter como insert del bus de música.</li>`:''}
     ${BU.kickCut ? `<li><b>Bombo fuera</b> en los últimos ${BU.bars>=8?2:1} compases: borra esos trigs o usa una fila con ROW MUTE en el Song mode.</li>`:''}
     ${BU.gap ? `<li><b>Silencio</b>: deja vacío el último tiempo (pasos ${steps-3}–${steps}). El hueco hace que el drop pegue más.</li>`:''}
     ${BU.impact ? `<li><b>Impacto</b>: en el paso 1 del drop, un trig con sample de crash o impacto y mucho envío a la reverb larga.</li>`:''}
     <li>Para rellenos sin crear otro patrón, marca esos trigs con la condición <b>FILL</b> y actívalos con <span class="kbd">[FILL]</span> (10.10.3).</li>
   </ol>`;
}
document.addEventListener('change', e => {
  if(e.target.id==='buBars'){ BU.bars = +e.target.value; saveBU(); renderBuild(); }
  if(e.target.id==='buInst'){ BU.rollInst = e.target.value; saveBU(); renderBuild(); }
  if(e.target.dataset && e.target.dataset.bu){ BU[e.target.dataset.bu] = e.target.checked; saveBU(); renderBuild(); }
});
document.addEventListener('click', e => {
  if(e.target.id==='buPlay') playBuild();
  if(e.target.id==='buMidi') exportBuildMidi();
});

/* ---------- enganches con el script principal ---------- */
const _renderChords = renderChords;
renderChords = function(){ _renderChords(); if(subIdx >= state.chords.length) subIdx = -1; renderSubs(); renderMod(); renderBuild(); tallerRefresh(); };
bpmEl.addEventListener('input', () => { tallerRefresh(); renderArr(); renderBuild(); });
$('#dur').addEventListener('change', tallerRefresh);
$('#voicing').addEventListener('change', tallerRefresh);
keyEl.addEventListener('change', () => { tallerRefresh(); renderMod(); });
$('#nav').addEventListener('click', () => setTimeout(drawRoll, 30));

// copia de seguridad: añade proyectos y arreglo al exportar del cuaderno
const _exp = $('#nExport').onclick;
$('#nExport').onclick = () => {
  const data = {notes, userProgs, bookRead:readMap, projects, arr:ARR, taller:T, version:3, exported:new Date().toISOString()};
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download='estudio-tonverk-copia.json'; a.click();
};
$('#nImport').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; if(!f) return;
  try{ const d = JSON.parse(await f.text()); const ids = new Set(projects.map(p=>p.id));
    (d.projects||[]).forEach(p => { if(p && p.id && !ids.has(p.id) && Array.isArray(p.chords)) projects.push(p); });
    store.set('projects', projects); renderProjects(); }catch(_){}
});

{ const t=$('#arrTpl'); Object.entries(ARR_TEMPLATES).forEach(([k,v]) => t.add(new Option(v.n,k))); t.value = ARR.tpl; $('#arrPatBars').value = ARR.patBars; }
renderTallerUI(); renderIdKeyboard(); renderArr(); renderProjects(); renderMod(); renderBuild();
renderChords();
