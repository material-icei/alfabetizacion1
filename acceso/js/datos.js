/* ==========================================================================
   CAPA DE DATOS DEL ACCESO
   --------------------------------------------------------------------------
   Une dos "motores" detrás de una misma interfaz (window.Datos):
     · MODO DEMO  → todo en localStorage (esta computadora).
     · MODO SHEET → Google Apps Script + Google Sheet (todas las compus),
                    con localStorage como copia local y cola offline.
   Requiere: config.js cargado antes.
   ========================================================================== */
(function () {
  'use strict';

  const CFG = window.ACCESO_CONFIG || {};

  /* ---------- Claves de almacenamiento ---------- */
  const K = {
    perfiles: 'icei_acc_perfiles',   // perfiles (solo modo demo)
    registro: 'icei_acc_registro',   // registro de accesos local
    cola:     'icei_acc_cola',       // eventos pendientes de enviar a la Sheet
    config:   'icei_acc_config',     // configuración guardada en esta compu
    sesion:   'icei_acc_sesion',     // sesión del alumno
    cache:    'icei_acc_cache',      // copia local de alumnos ya ingresados (modo Sheet)
    avance:   'icei_acc_avance_',    // + hash del código → actividades abiertas
    admin:    'icei_acc_admin'       // (sessionStorage) sesión del administrador
  };

  /* ---------- Utilidades de almacenamiento seguras ---------- */
  function leer(clave, porDefecto, almacen) {
    try {
      const v = (almacen || localStorage).getItem(clave);
      return v ? JSON.parse(v) : porDefecto;
    } catch (e) { return porDefecto; }
  }
  function guardar(clave, valor, almacen) {
    try { (almacen || localStorage).setItem(clave, JSON.stringify(valor)); return true; }
    catch (e) { return false; }
  }
  function borrar(clave, almacen) {
    try { (almacen || localStorage).removeItem(clave); } catch (e) { /* nada */ }
  }

  /* ---------- SHA-256 en JS puro ----------
     (crypto.subtle no existe al abrir el archivo con file://, así que
      usamos una versión propia, síncrona y sin dependencias.) */
  function sha256(texto) {
    const k = [], h = [];
    let n = 2, c = 0;
    const esPrimo = x => { for (let d = 2; d * d <= x; d++) if (x % d === 0) return false; return true; };
    const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
    while (c < 64) {
      if (esPrimo(n)) {
        if (c < 8) h[c] = frac(Math.pow(n, 1 / 2));
        k[c] = frac(Math.pow(n, 1 / 3));
        c++;
      }
      n++;
    }
    const bytes = unescape(encodeURIComponent(texto));
    const palabras = [];
    const largoBits = bytes.length * 8;
    for (let i = 0; i < bytes.length; i++) palabras[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    palabras[largoBits >> 5] |= 0x80 << (24 - (largoBits % 32));
    palabras[(((largoBits + 64) >> 9) << 4) + 15] = largoBits;
    const rot = (x, r) => (x >>> r) | (x << (32 - r));
    const H = h.slice();
    for (let j = 0; j < palabras.length; j += 16) {
      const w = [];
      let [a, b, cc, d, e, f, g, hh] = H;
      for (let i = 0; i < 64; i++) {
        if (i < 16) w[i] = palabras[j + i] | 0;
        else {
          const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
          const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        const S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + k[i] + w[i]) | 0;
        const S0 = rot(a, 2) ^ rot(a, 13) ^ rot(a, 22);
        const maj = (a & b) ^ (a & cc) ^ (b & cc);
        const t2 = (S0 + maj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + hh) | 0;
    }
    return H.map(x => ('00000000' + (x >>> 0).toString(16)).slice(-8)).join('');
  }

  /* ---------- Códigos ---------- */
  const VALIDO = /^[A-ZÑ0-9]+$/;
  function normalizarCodigo(c) {
    return String(c || '').toUpperCase().replace(/\s+/g, '');
  }
  function codigoValido(c) {
    c = normalizarCodigo(c);
    return VALIDO.test(c) && c.length >= CFG.CODIGO_MIN && c.length <= CFG.CODIGO_MAX;
  }
  /* Genera un código fácil para 1º grado: 3 letras + 2 números (ej. SOL24),
     evitando letras que se confunden (I, O, Ñ) y códigos repetidos. */
  function generarCodigo(existentes) {
    const letras = 'ABCDEFGHJKLMNPRSTUVZ';
    const usados = new Set((existentes || []).map(normalizarCodigo));
    for (let intento = 0; intento < 500; intento++) {
      let c = '';
      for (let i = 0; i < 3; i++) c += letras[Math.floor(Math.random() * letras.length)];
      c += String(Math.floor(Math.random() * 90) + 10);
      if (c.length <= CFG.CODIGO_MAX && !usados.has(c)) return c;
    }
    return 'A' + Date.now().toString().slice(-4);
  }

  /* ---------- Configuración de esta compu ---------- */
  function configLocal() { return leer(K.config, {}); }
  function setConfigLocal(cambios) {
    const c = Object.assign(configLocal(), cambios);
    guardar(K.config, c);
    return c;
  }
  function urlApi() {
    return (configLocal().appsScriptUrl || CFG.APPS_SCRIPT_URL || '').trim();
  }
  function modoRemoto() { return !!urlApi(); }
  function urlPlataforma() {
    return configLocal().urlPlataforma || CFG.URL_PLATAFORMA || 'index.html';
  }

  /* ---------- Comunicación con Apps Script ----------
     Se envía como text/plain para evitar el "preflight" CORS. */
  async function llamar(accion, datos, timeoutMs) {
    const url = urlApi();
    if (!url) throw new Error('SIN_API');
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 12000) : null;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: accion }, datos || {})),
        signal: ctrl ? ctrl.signal : undefined
      });
      const json = await resp.json();
      return json;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ---------- Registro de eventos ---------- */
  function ahoraISO() { return new Date().toISOString(); }

  function registrarLocal(ev) {
    const lista = leer(K.registro, []);
    lista.push(ev);
    while (lista.length > 500) lista.shift(); // límite para no llenar el almacenamiento
    guardar(K.registro, lista);
  }

  /* Registra un evento (ingreso, salida, actividad). Nunca bloquea al alumno:
     si no hay internet, queda en cola y se envía en la próxima oportunidad.
     usarBeacon = true cuando la página está por cambiar (clic en actividad). */
  function registrar(evento, detalle, usarBeacon) {
    const s = sesion();
    const ev = {
      fecha: ahoraISO(),
      codigo: s ? s.codigo : '',
      nombre: s ? s.nombre : '',
      evento: evento,
      detalle: detalle || ''
    };
    registrarLocal(ev);
    if (!modoRemoto()) return;

    const cola = leer(K.cola, []);
    cola.push(ev);
    guardar(K.cola, cola.slice(-200));

    if (usarBeacon && navigator.sendBeacon) {
      const ok = navigator.sendBeacon(urlApi(),
        new Blob([JSON.stringify({ action: 'log', eventos: leer(K.cola, []) })], { type: 'text/plain' }));
      if (ok) guardar(K.cola, []);
      return;
    }
    enviarCola();
  }

  let enviando = false;
  async function enviarCola() {
    if (!modoRemoto() || enviando) return;
    const cola = leer(K.cola, []);
    if (!cola.length) return;
    enviando = true;
    try {
      const r = await llamar('log', { eventos: cola }, 8000);
      if (r && r.ok) {
        // Saca de la cola solo lo que se envió (pudo llegar algo nuevo mientras tanto)
        const actual = leer(K.cola, []);
        guardar(K.cola, actual.slice(cola.length));
      }
    } catch (e) { /* sin conexión: se reintenta luego */ }
    enviando = false;
  }

  /* ---------- Sesión del alumno ---------- */
  function sesion() {
    const s = leer(K.sesion, null);
    if (!s) return null;
    if (Date.now() > s.expira) { borrar(K.sesion); return null; }
    return s;
  }
  function iniciarSesion(alumno) {
    const s = {
      codigo: alumno.codigo,
      nombre: alumno.nombre,
      avatar: alumno.avatar || '⭐',
      inicio: Date.now(),
      expira: Date.now() + (CFG.DURACION_SESION_MIN || 120) * 60000
    };
    guardar(K.sesion, s);
    return s;
  }
  function cerrarSesion() {
    if (sesion()) registrar('salida', '', true); // beacon: la página cambia enseguida
    borrar(K.sesion);
  }

  /* ---------- Avance del alumno (actividades abiertas) ---------- */
  function claveAvance(codigo) { return K.avance + sha256('av:' + codigo).slice(0, 16); }
  function avance() {
    const s = sesion();
    return s ? leer(claveAvance(s.codigo), {}) : {};
  }
  function marcarActividad(href, titulo) {
    const s = sesion();
    if (!s) return;
    const a = leer(claveAvance(s.codigo), {});
    const item = a[href] || { veces: 0 };
    item.veces++;
    item.ultima = ahoraISO();
    item.titulo = titulo;
    a[href] = item;
    guardar(claveAvance(s.codigo), a);
  }

  /* ---------- Perfiles: MODO DEMO (localStorage) ---------- */
  function perfilesLocales() { return leer(K.perfiles, []); }
  function guardarPerfilesLocales(lista) { guardar(K.perfiles, lista); }

  /* ---------- Copia local cifrada por hash (MODO SHEET, para offline) ----------
     Se guarda con el hash del código como clave: aunque alguien mire el
     almacenamiento, no ve la lista de códigos de los compañeros. */
  function cachearAlumno(a) {
    const cache = leer(K.cache, {});
    cache[sha256('al:' + a.codigo)] = { nombre: a.nombre, avatar: a.avatar };
    guardar(K.cache, cache);
  }
  function buscarEnCache(codigo) {
    const c = leer(K.cache, {})[sha256('al:' + codigo)];
    return c ? { codigo: codigo, nombre: c.nombre, avatar: c.avatar } : null;
  }

  /* ==========================================================================
     LOGIN DEL ALUMNO
     Devuelve { ok:true, alumno } o { ok:false, motivo:'codigo'|'inactivo'|'red' }
     ========================================================================== */
  async function loginAlumno(codigoIngresado) {
    const codigo = normalizarCodigo(codigoIngresado);
    if (!codigoValido(codigo)) return { ok: false, motivo: 'codigo' };

    if (!modoRemoto()) {
      const p = perfilesLocales().find(x => x.codigo === codigo);
      if (!p) return { ok: false, motivo: 'codigo' };
      if (p.activo === false) return { ok: false, motivo: 'inactivo' };
      return { ok: true, alumno: p };
    }

    try {
      const r = await llamar('login', { codigo: codigo });
      if (r && r.ok) {
        cachearAlumno(r.alumno);
        if (r.config && r.config.urlPlataforma) setConfigLocal({ urlPlataforma: r.config.urlPlataforma });
        return { ok: true, alumno: r.alumno };
      }
      return { ok: false, motivo: (r && r.motivo) || 'codigo' };
    } catch (e) {
      // Sin internet: se permite el ingreso solo si ese alumno ya entró antes en esta compu
      const c = buscarEnCache(codigo);
      if (c) return { ok: true, alumno: c, offline: true };
      return { ok: false, motivo: 'red' };
    }
  }

  /* ==========================================================================
     ADMINISTRADOR
     ========================================================================== */
  function hashLocalAdmin() {
    return configLocal().adminHash || sha256('admin:' + (CFG.ADMIN_PASSWORD_INICIAL || ''));
  }
  function adminSesion() {
    const a = leer(K.admin, null, sessionStorage);
    if (!a || Date.now() > a.expira) return null;
    return a;
  }

  async function loginAdmin(clave) {
    if (!clave) return { ok: false };
    if (modoRemoto()) {
      try {
        const r = await llamar('admin_check', { clave: clave });
        if (!r || !r.ok) return { ok: false };
      } catch (e) {
        return { ok: false, motivo: 'red' };
      }
    } else if (sha256('admin:' + clave) !== hashLocalAdmin()) {
      return { ok: false };
    }
    // En modo Sheet hace falta la clave para cada pedido; vive solo en esta pestaña.
    guardar(K.admin, { clave: modoRemoto() ? clave : '', expira: Date.now() + 60 * 60000 }, sessionStorage);
    return { ok: true };
  }
  function salirAdmin() { borrar(K.admin, sessionStorage); }

  function claveAdmin() {
    const a = adminSesion();
    if (!a) throw new Error('NO_ADMIN');
    return a.clave;
  }

  async function adminListar() {
    if (!modoRemoto()) { claveAdmin(); return perfilesLocales(); }
    const r = await llamar('admin_list', { clave: claveAdmin() });
    if (!r || !r.ok) throw new Error((r && r.error) || 'ERROR');
    return r.alumnos;
  }

  /* alumno = {codigo, nombre, avatar, grado, activo}; codigoOriginal = '' si es nuevo */
  async function adminGuardar(alumno, codigoOriginal) {
    alumno.codigo = normalizarCodigo(alumno.codigo);
    if (!codigoValido(alumno.codigo)) throw new Error('CODIGO_INVALIDO');
    if (!String(alumno.nombre || '').trim()) throw new Error('NOMBRE_VACIO');

    if (!modoRemoto()) {
      claveAdmin();
      const lista = perfilesLocales();
      const repetido = lista.find(p => p.codigo === alumno.codigo && p.codigo !== codigoOriginal);
      if (repetido) throw new Error('CODIGO_REPETIDO');
      const i = lista.findIndex(p => p.codigo === codigoOriginal);
      if (i >= 0) lista[i] = Object.assign({}, lista[i], alumno);
      else lista.push(Object.assign({ creado: ahoraISO() }, alumno));
      guardarPerfilesLocales(lista);
      return;
    }
    const r = await llamar('admin_save', { clave: claveAdmin(), alumno: alumno, codigoOriginal: codigoOriginal || '' });
    if (!r || !r.ok) throw new Error((r && r.error) || 'ERROR');
  }

  async function adminEliminar(codigo) {
    if (!modoRemoto()) {
      claveAdmin();
      guardarPerfilesLocales(perfilesLocales().filter(p => p.codigo !== codigo));
      return;
    }
    const r = await llamar('admin_delete', { clave: claveAdmin(), codigo: codigo });
    if (!r || !r.ok) throw new Error((r && r.error) || 'ERROR');
  }

  async function adminRegistro(limite) {
    if (!modoRemoto()) { claveAdmin(); return leer(K.registro, []).slice(-(limite || 200)).reverse(); }
    const r = await llamar('admin_registro', { clave: claveAdmin(), limite: limite || 200 });
    if (!r || !r.ok) throw new Error((r && r.error) || 'ERROR');
    return r.registro;
  }

  async function adminGuardarConfig(cambios) {
    claveAdmin();
    if (cambios.urlPlataforma !== undefined) setConfigLocal({ urlPlataforma: cambios.urlPlataforma });
    if (modoRemoto() && cambios.urlPlataforma !== undefined) {
      const r = await llamar('admin_config', { clave: claveAdmin(), config: { urlPlataforma: cambios.urlPlataforma } });
      if (!r || !r.ok) throw new Error((r && r.error) || 'ERROR');
    }
  }

  function adminCambiarClaveLocal(actual, nueva) {
    claveAdmin();
    if (sha256('admin:' + actual) !== hashLocalAdmin()) throw new Error('CLAVE_ACTUAL');
    if (String(nueva).length < 6) throw new Error('CLAVE_CORTA');
    setConfigLocal({ adminHash: sha256('admin:' + nueva) });
  }

  /* Lee la URL de la plataforma guardada en la Sheet (sin datos de alumnos) */
  async function actualizarConfigRemota() {
    if (!modoRemoto()) return;
    try {
      const r = await llamar('config_get', {}, 6000);
      if (r && r.ok && r.config && r.config.urlPlataforma) setConfigLocal({ urlPlataforma: r.config.urlPlataforma });
    } catch (e) { /* sin conexión: se usa la guardada */ }
  }

  /* ---------- Interfaz pública ---------- */
  window.Datos = {
    sha256, normalizarCodigo, codigoValido, generarCodigo,
    modoRemoto, urlApi, urlPlataforma, configLocal, setConfigLocal, actualizarConfigRemota,
    sesion, iniciarSesion, cerrarSesion, registrar, enviarCola,
    avance, marcarActividad,
    loginAlumno,
    adminSesion, loginAdmin, salirAdmin, adminListar, adminGuardar, adminEliminar,
    adminRegistro, adminGuardarConfig, adminCambiarClaveLocal
  };
})();
