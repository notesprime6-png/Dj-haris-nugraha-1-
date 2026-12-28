/* Profil bersama: data di localStorage, avatar, navigasi bawah */
(() => {
const simpanan = () => { try { return JSON.parse(localStorage.getItem('profil')); } catch { return null; } };
const baca = () => { try { if (localStorage.getItem('keluar')) return null; const p = JSON.parse(localStorage.getItem('profil')); return p && p.nama && p.umur >= 10 ? p : null; } catch { return null; } };
const halaman = location.pathname.split('/').pop() || 'index.html';
const p = baca();
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const avatar = (nama, foto, ukuran = 36) => {
  const gaya = `width:${ukuran}px;height:${ukuran}px;border-radius:50%;flex:none;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;`;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto || '')
    ? `<img src="${foto}" alt="" style="${gaya}object-fit:cover">`
    : `<span style="${gaya}background:#FFE600;color:#000;font-weight:800;font-size:${ukuran * .45}px">${esc([...String(nama || '?').trim()][0]?.toUpperCase() || '?')}</span>`;
};
const potong = (img, sisi) => {
  const c = document.createElement('canvas'), m = Math.min(img.width, img.height);
  c.width = c.height = sisi;
  c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, sisi, sisi);
  return c.toDataURL('image/jpeg', .75);
};
const ambil = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
if (!ambil('uid')) set('uid', Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
/* ---- Firestore: koleksi "profil", id dokumen = uid ---- */
const tunggu = j => Promise.race([j, new Promise((_, x) => setTimeout(() => x(new Error('lama')), 8000))]);
const skrip = src => new Promise((ok, x) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); x(new Error('offline')); }; document.head.append(e); });
let janji, antre = Promise.resolve();
const muat = () => janji ||= (async () => {
  if (window.firebase?.firestore) return;
  const u = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-';
  await skrip(u + 'app-compat.js'); await skrip(u + 'firestore-compat.js');
})().catch(e => { janji = null; throw e; });
const dok = async uid => {   // app bernama "profil", tidak mengganggu app milik halaman
  await tunggu(muat());
  const app = firebase.apps.find(a => a.name === 'profil') || firebase.initializeApp({apiKey:"AIzaSyDJ6kO-iu_JbOxiZmDr4hrvEqUFFF5xsGM",authDomain:"dj-haris-nugraha.firebaseapp.com",projectId:"dj-haris-nugraha",appId:"1:1019477403324:web:037c4c4e50e0b3125b92b9"}, 'profil');
  return app.firestore().collection('profil').doc(uid);
};
const bannerKecil = blob => new Promise((ok, x) => {
  const img = new Image(), u = URL.createObjectURL(blob);
  img.onload = () => { let lebar = Math.min(900, img.width), hasil;
    do { const c = document.createElement('canvas'); c.width = lebar; c.height = Math.max(1, Math.round(img.height * lebar / img.width));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); hasil = c.toDataURL('image/jpeg', .7); lebar = Math.round(lebar * .75);
    } while (hasil.length > 400000);
    URL.revokeObjectURL(u); ok(hasil); };
  img.onerror = x; img.src = u;
});
const tandai = () => set('profil_ubah', Date.now());
/* video banner (maks 3 MB) disimpan terpotong di koleksi "profil_video": <uid>_0, <uid>_1, ... */
const lama = j => Promise.race([j, new Promise((_, x) => setTimeout(() => x(new Error('lama')), 60000))]);
const bagian = (ref, uid, i) => ref.firestore.collection('profil_video').doc(uid + '_' + i);
const base64 = blob => new Promise((ok, x) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = x; r.readAsDataURL(blob); });
async function kirimVideo(ref, uid, blob){
  const data = await base64(blob), v = +ambil('banner_v') || Date.now(), n = Math.ceil(data.length / 900000);
  set('banner_v', v);
  const s = await tunggu(ref.get()), ada = s.exists && s.data().video;
  if (ada && ada.v === v) return ada;   // video ini sudah terkirim, tidak diulang
  for (let i = 0; i < n; i++) await lama(bagian(ref, uid, i).set({d:data.slice(i * 900000, (i + 1) * 900000), v}));
  return {n, v};
}
async function hapusVideo(ref, uid, video, dari = 0){
  for (let i = dari; i < (video?.n || 0); i++) await tunggu(bagian(ref, uid, i).delete()).catch(() => {});
}
async function ambilVideo(uid, video){
  const ref = await dok(uid);
  const semua = await lama(Promise.all(Array.from({length:Math.min(video.n, 6)}, (_, i) => bagian(ref, uid, i).get())));
  if (semua.some(s => !s.exists || s.data().v !== video.v)) return null;
  const biner = atob(semua.map(s => s.data().d).join(''));
  return new Blob([Uint8Array.from(biner, c => c.charCodeAt(0))], {type:'video/mp4'});
}
function kirim(){   // kirim kalau ada perubahan yang belum sampai; gagal = dicoba lagi di halaman berikutnya
  const jalan = antre.then(async () => {
    const p = baca(), versi = ambil('profil_ubah') || '1';
    if (!p || ambil('profil_terkirim3') === versi) return;
    const isi = {nama:p.nama, bio:p.bio || '', foto:p.foto || '', gabung:p.gabung};
    const b = await window.Profil.banner(), uid = ambil('uid');
    const ref = await dok(uid);
    // foto & nama di Papan skor ikut diperbarui, tanpa harus main lagi (not-found = belum pernah main)
    await tunggu(ref.firestore.collection('papanSkor').doc(uid).update({nama:p.nama.slice(0, 24), foto:p.mini || ''}))
      .catch(e => { if (e.code !== 'not-found' && e.code !== 'permission-denied') throw e; });
    let gagalVideo = null;
    if (b && b.type === 'video/mp4') {
      if (b.size > 3 * 1024 * 1024) gagalVideo = Object.assign(new Error('besar'), {code:'video lebih dari 3 MB, pilih ulang yang lebih kecil'});
      else try { isi.video = await kirimVideo(ref, uid, b); } catch (e) { gagalVideo = e; }
    } else if (b) isi.banner = await bannerKecil(b);
    let sebelum;
    await tunggu(ref.firestore.runTransaction(async t => {
      const s = await t.get(ref);
      sebelum = s.exists && s.data().video;
      t.set(ref, {...isi, gabung:(s.exists && s.data().gabung) || isi.gabung});   // tanggal bergabung hanya sekali
    }));
    if (gagalVideo) throw gagalVideo;   // profil lain tetap tersimpan, video dicoba lagi nanti
    await hapusVideo(ref, uid, sebelum, isi.video ? isi.video.n : 0);
    set('profil_terkirim3', versi);
  });
  antre = jalan.catch(e => console.warn('profil belum tersimpan online', e.code || e.message));
  return jalan;
}
// kunci enkripsi chat pribadi: yang rahasia tetap di HP, yang publik diunggah sekali
async function siapkanKunci(){
  if (!baca() || !window.crypto?.subtle) return;
  let k = JSON.parse(ambil('dmKunci') || 'null');
  if (!k) { const pasang = await crypto.subtle.generateKey({name:'ECDH', namedCurve:'P-256'}, true, ['deriveKey']);
    k = {pub:await crypto.subtle.exportKey('jwk', pasang.publicKey), priv:await crypto.subtle.exportKey('jwk', pasang.privateKey)};
    set('dmKunci', JSON.stringify(k)); }
  if (ambil('kunciTerkirim') === '1') return;
  const db = (await dok(ambil('uid'))).firestore;
  await tunggu(db.collection('kunci').doc(ambil('uid')).set({k:JSON.stringify(k.pub)}));
  set('kunciTerkirim', '1');
}
addEventListener('load', () => siapkanKunci().catch(() => {}));
const bolehKirim = () => { if (document.readyState === 'complete') kirim().catch(() => {}); };
addEventListener('load', bolehKirim);
window.Profil = {
  muat, kirim, dok, siapkanKunci,
  get: baca, avatar, simpanan,
  async banner(isi){   // tanpa argumen: baca; null: hapus; file: simpan. Gambar di localStorage, video di IndexedDB
    if (isi) set('banner_v', Date.now());
    if (isi && isi.type !== 'video/mp4') {
      const data = await new Promise((ok, x) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = x; r.readAsDataURL(isi); });
      localStorage.setItem('banner', data);
      await this.bannerDB(null).catch(() => {});
      tandai(); bolehKirim(); return;
    }
    if (isi === undefined) {
      const data = ambil('banner');
      if (!data) return this.bannerDB();
      const [kepala, b64] = data.split(',');
      return new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], {type:kepala.slice(5).split(';')[0]});
    }
    await this.bannerDB(isi);
    localStorage.removeItem('banner');
  },
  bannerDB(isi){
    return new Promise((ok, gagal) => {
      const o = indexedDB.open('profil', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('b');
      o.onerror = gagal;
      o.onsuccess = () => { const t = o.result.transaction('b', 'readwrite'), s = t.objectStore('b');
        const r = isi === undefined ? s.get('banner') : isi === null ? s.delete('banner') : s.put(isi, 'banner');
        t.oncomplete = () => { o.result.close(); if (isi) { tandai(); bolehKirim(); } ok(r.result); }; t.onabort = gagal; };
    });
  },
  async hapus(){
    await antre;
    try {
      const uid = ambil('uid'), ref = await dok(uid), s = await tunggu(ref.get());
      if (s.exists) await hapusVideo(ref, uid, s.data().video);
      await tunggu(ref.delete());
    }
    catch (e) { if (e.code !== 'permission-denied') throw e; }
    await this.banner(null).catch(() => {}); ['profil', 'nama', 'keluar', 'profil_ubah', 'profil_terkirim', 'profil_terkirim3', 'banner', 'banner_v'].forEach(k => localStorage.removeItem(k)); location.replace('login.html'); },
  simpan(x){ x.gabung = x.gabung || simpanan()?.gabung || Date.now(); localStorage.setItem('profil', JSON.stringify(x)); localStorage.setItem('nama', x.nama); localStorage.removeItem('keluar'); tandai(); bolehKirim(); },
  keluar(){ localStorage.setItem('keluar', '1'); location.replace('login.html'); },   // data tetap disimpan
  cek(nama, umur){
    if (!nama.trim()) return 'Isi nama dulu ya.';
    if (!(+umur >= 0 && String(umur).trim())) return 'Isi umur dulu ya.';
    return +umur < 10 ? 'Maaf, umur kamu belum cukup. Minimal 10 tahun ya.' : '';
  },
  foto: file => new Promise((ok, gagal) => {      // hasil: {foto: 320px, mini: 96px}
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { ok({foto:potong(img, 320), mini:potong(img, 96)}); URL.revokeObjectURL(url); };
    img.onerror = gagal; img.src = url;
  })
};
if (p && !p.gabung) window.Profil.simpan(p);
/* ---- pop up profil: elemen ber-atribut data-orang="nama" (dan data-uid) ---- */
let urlBanner;
async function popup(el){
  const saya = baca(), img = el.matches('img') ? el : el.querySelector('img');
  let uidKu = ''; try { uidKu = localStorage.getItem('uid'); } catch {}
  const aku = saya && (el.dataset.uid ? el.dataset.uid === uidKu : el.dataset.orang === saya.nama && (!img || img.getAttribute('src') === saya.mini));
  const o = aku ? saya : {nama:el.dataset.orang, mini:img?.getAttribute('src')};
  const latar = document.createElement('div');
  latar.id = 'pp-latar';
  latar.innerHTML = `<style>
  #pp-latar{position:fixed;inset:0;z-index:20000;background:#000a;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center}
  #pp{position:relative;overflow:hidden;width:100%;max-width:480px;min-height:310px;max-height:85%;border-radius:28px 28px 0 0;background:#1a1d21;color:#fff;text-align:center;touch-action:none;transition:transform .25s;animation:pp-naik .25s}
  @keyframes pp-naik{from{transform:translateY(100%)}}
  #pp-banner{position:absolute;inset:0}#pp-banner>*{width:100%;height:100%;object-fit:cover}#pp-banner+i{position:absolute;inset:0;background:linear-gradient(#0003,#1a1d21d9 75%)}
  #pp-isi{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 20px calc(30px + env(safe-area-inset-bottom));overflow-wrap:anywhere}
  #pp-isi u{width:40px;height:4px;border-radius:2px;background:#fff8;margin-bottom:14px}#pp-isi h2{font-size:24px;margin:8px 0 0;max-width:100%}
  #pp-isi p{margin:0;max-width:100%;white-space:pre-line;color:#c3c8cf;font-size:14px;text-align:center}#pp-isi small{color:#9aa0a8}
  </style><div id="pp" role="dialog" aria-label="Profil"><div id="pp-banner"></div><i></i><div id="pp-isi"><u></u>${avatar(o.nama, aku ? o.foto : o.mini, 110)}<h2>${esc(o.nama)}</h2><p>${esc(o.bio || '')}</p>
  ${o.gabung ? `<small>Bergabung ${new Date(o.gabung).toLocaleDateString('id-ID', {month:'long', year:'numeric'})}</small>` : ''}</div></div>`;
  document.getElementById('pp-latar')?.remove();
  document.body.append(latar);
  const kartu = latar.querySelector('#pp');
  const tutup = () => { latar.remove(); URL.revokeObjectURL(urlBanner); };
  latar.onclick = e => { if (e.target === latar) tutup(); };
  let awal = null, turun = 0;
  kartu.onpointerdown = e => { if (e.target.closest('button')) return; awal = e.clientY; turun = 0; kartu.setPointerCapture(e.pointerId); kartu.style.transition = 'none'; };
  kartu.onpointermove = e => { if (awal === null) return; turun = Math.max(0, e.clientY - awal); kartu.style.transform = `translateY(${turun}px)`; };
  kartu.onpointerup = kartu.onpointercancel = () => { awal = null; kartu.style.transition = ''; if (turun > 80) tutup(); else kartu.style.transform = ''; };
  if (!aku && el.dataset.uid) {
    const t = document.createElement('button'); t.textContent = 'Kirim pesan';
    t.style.cssText = 'margin-top:10px;border:0;border-radius:99px;padding:11px 24px;background:#FFE600;color:#000;font-weight:800';
    t.onclick = () => location.href = 'kotak.html?ke=' + encodeURIComponent(el.dataset.uid) + '&nama=' + encodeURIComponent(el.dataset.orang);
    latar.querySelector('#pp-isi').append(t);
  }
  if (!aku) {
    if (!el.dataset.uid) return;   // data lama tanpa id: cukup nama dan foto
    const s = await tunggu(dok(el.dataset.uid).then(r => r.get())).catch(() => null);
    if (!s?.exists || !latar.isConnected) return;
    const d = s.data(), isi = latar.querySelector('#pp-isi'), gambarSah = t => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(t || '');
    isi.querySelector('u').nextElementSibling.outerHTML = avatar(d.nama, d.foto, 110);
    isi.querySelector('h2').textContent = d.nama; isi.querySelector('p').textContent = d.bio || '';
    if (d.gabung) isi.insertAdjacentHTML('beforeend', `<small>Bergabung ${new Date(+d.gabung).toLocaleDateString('id-ID', {month:'long', year:'numeric'})}</small>`);
    if (gambarSah(d.banner)) { const m = document.createElement('img'); m.alt = ''; m.src = d.banner; latar.querySelector('#pp-banner').append(m); }
    else if (d.video?.n) {
      const blob = await ambilVideo(el.dataset.uid, d.video).catch(() => null);
      if (!blob || !latar.isConnected) return;
      const m = document.createElement('video');
      Object.assign(m, {muted:true, loop:true, autoplay:true, playsInline:true});
      m.src = urlBanner = URL.createObjectURL(blob);
      latar.querySelector('#pp-banner').append(m);
      m.play().catch(() => {});
    }
    return;
  }
  const f = await window.Profil.banner().catch(() => null);
  if (!f || !latar.isConnected) return;
  const video = f.type === 'video/mp4', m = document.createElement(video ? 'video' : 'img');
  if (video) Object.assign(m, {muted:true, loop:true, autoplay:true, playsInline:true});
  m.src = urlBanner = URL.createObjectURL(f);
  latar.querySelector('#pp-banner').append(m);
  if (video) m.play().catch(() => {});
}
addEventListener('click', e => {
  const el = e.target.closest?.('[data-orang]');
  if (el) { e.preventDefault(); e.stopPropagation(); popup(el); }
}, true);
if (halaman === 'login.html') return;
if (!p) return location.replace('login.html?next=' + encodeURIComponent(halaman + location.search + location.hash));
try { localStorage.setItem('nama', p.nama); } catch {}
const HAL = ['index.html', 'kotak.html', 'profil.html'];
if (!HAL.includes(halaman)) return;
addEventListener('DOMContentLoaded', () => {
  const aktif = HAL.indexOf(halaman);
  const kiri = n => `calc(5px + (100% - 10px) * ${n} / 3)`, kanan = n => kiri(2 - n);
  const rumah = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/></svg>';
  document.body.insertAdjacentHTML('beforeend', `<style>
  body{padding-bottom:calc(90px + env(safe-area-inset-bottom))}
  #nav{position:fixed;left:16px;right:16px;bottom:calc(12px + env(safe-area-inset-bottom));max-width:420px;margin:auto;z-index:9000;display:flex;padding:5px;border-radius:99px;touch-action:none;user-select:none;-webkit-user-select:none;
    background:linear-gradient(180deg,#ffffff1f,#ffffff08 45%,#00000030),#16181c99;-webkit-backdrop-filter:blur(14px) saturate(180%);backdrop-filter:blur(14px) saturate(180%);
    border:1px solid #ffffff2e;box-shadow:inset 0 1px 1px #ffffff55,inset 0 -1px 2px #ffffff1a,0 10px 30px #000b}
  #nav a{flex:1;position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 0;margin:0;border:0;color:#fff;text-decoration:none;font:700 11px Manrope,sans-serif;-webkit-tap-highlight-color:transparent;-webkit-user-drag:none}
  #sorot{position:absolute;top:5px;bottom:5px;left:5px;right:50%;border-radius:99px;pointer-events:none;
    background:linear-gradient(180deg,#ffffff4d,#ffffff1a 55%,#ffffff33);box-shadow:inset 0 1px 1px #fff9,inset 0 -1px 2px #fff5,inset 0 0 10px #ffffff26,0 2px 8px #0006;
    transition:left .3s cubic-bezier(.3,1.35,.5,1),right .3s cubic-bezier(.3,1.35,.5,1),transform .2s}
  /* tint kuning tipis pada kaca; bentuk, posisi, dan ukuran tetap */
  #nav{background:linear-gradient(rgba(255,230,0,.12),rgba(255,230,0,.12)),linear-gradient(180deg,#ffffff1f,#ffffff08 45%,#00000030),#16181c99;border-color:rgba(255,230,0,.35)}
  #nav a.aktif{color:#FFE600;text-shadow:0 0 8px rgba(255,230,0,.6)}#nav a.aktif>svg,#nav a.aktif>img,#nav a.aktif>span{filter:drop-shadow(0 0 5px rgba(255,230,0,.65))}
  #nav{-webkit-touch-callout:none}#nav a>*{transition:transform .2s cubic-bezier(.3,1.6,.5,1)}#nav a.kena>*{transform:scale(1.25)}
  #sorot.cair{transform:scale(1.14,1.42);z-index:2;background:radial-gradient(ellipse at center,#ffffff05 45%,#ffffff38 100%);box-shadow:inset 0 0 0 1px #fffc,inset 6px 0 10px #ffffff70,inset -6px 0 10px #ffffff70,0 6px 18px #000a}
  </style><nav id="nav"><span id="sorot" style="left:${kiri(aktif)};right:${kanan(aktif)}"></span>
  <a href="index.html">${rumah}Beranda</a><a href="kotak.html"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H10l-6 4z"/></svg>Kotak Masuk<b id="lencana" hidden style="position:absolute;top:2px;left:58%;min-width:17px;border-radius:99px;background:#ff3b30;font-size:10px;line-height:17px"></b></a><a href="profil.html">${avatar(p.nama, p.mini, 24)}Profil</a></nav>`);
  const nav = document.getElementById('nav'), sorot = document.getElementById('sorot'), tab = [...nav.querySelectorAll('a')];
  tab[aktif].classList.add('aktif');
  const taruh = n => { sorot.style.left = kiri(n); sorot.style.right = kanan(n); };
  const pergi = n => {
    if (n === aktif) { taruh(n); return scrollTo({top:0, behavior:'smooth'}); }
    // efek cairan: sisi depan melaju dulu, sisi belakang menyusul, jadi sorotan melar lalu mengerut
    sorot.style.transition = n > aktif ? 'right .28s ease-out,left .5s cubic-bezier(.5,0,.3,1.4),transform .2s' : 'left .28s ease-out,right .5s cubic-bezier(.5,0,.3,1.4),transform .2s';
    sorot.classList.add('cair'); taruh(n);
    setTimeout(() => sorot.classList.remove('cair'), 360);
    setTimeout(() => location.href = tab[n].getAttribute('href'), 520);
  };
  // gaya iOS: sentuh = gelembung mengembang di bawah jari, geser = mengikuti, lepas = menempel ke tombol terdekat
  let pegang = false, lalu = 0;
  const dekat = e => { const r = nav.getBoundingClientRect(); return Math.max(0, Math.min(2, Math.floor((e.clientX - r.left - 5) / ((r.width - 10) / 3)))); };
  const ikuti = e => {
    const r = nav.getBoundingClientRect(), lebar = (r.width - 10) / 3, x = Math.max(5, Math.min(r.width - 5 - lebar, e.clientX - r.left - lebar / 2));
    const laju = Math.min(.18, Math.abs(e.clientX - lalu) / 90); lalu = e.clientX;
    sorot.style.left = x + 'px'; sorot.style.right = (r.width - 2 - x - lebar) + 'px';
    sorot.style.transform = `scale(${1.14 + laju},${1.42 - laju})`;   // makin cepat digeser, makin gepeng memanjang
    tab.forEach((a, n) => a.classList.toggle('kena', n === dekat(e)));
  };
  const lepas = () => { pegang = false; sorot.classList.remove('cair'); sorot.style.transition = sorot.style.transform = ''; tab.forEach(a => a.classList.remove('kena')); };
  nav.onpointerdown = e => {
    pegang = true; lalu = e.clientX; nav.setPointerCapture(e.pointerId); sorot.classList.add('cair');
    sorot.style.transition = 'left .12s ease-out,right .12s ease-out,transform .2s'; ikuti(e);
  };
  nav.onpointermove = e => { if (pegang) { sorot.style.transition = 'transform .15s'; ikuti(e); } };
  nav.onpointerup = e => {
    if (!pegang) return;
    const n = dekat(e);
    lepas(); pergi(n);
  };
  nav.onpointercancel = () => { if (pegang) { lepas(); taruh(aktif); } };
  nav.oncontextmenu = e => e.preventDefault();
  tab.forEach((a, n) => a.onclick = e => { e.preventDefault(); if (!e.detail) pergi(n); });   // !detail: dari keyboard
  // angka pesan belum dibaca
  const aku_ = ambil('uid');
  if (halaman !== 'kotak.html') dok(aku_).then(r => r.firestore.collection('dm').where('orang', 'array-contains', aku_).get()).then(s => {
    let n = 0; s.docs.forEach(x => { const d = x.data(); if (d.akhir?.dari !== aku_ && d.akhir?.waktu > (d.baca?.[aku_] || 0)) n++; });
    const l = document.getElementById('lencana'); l.textContent = n; l.hidden = !n; }).catch(() => {});
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
});
})();
