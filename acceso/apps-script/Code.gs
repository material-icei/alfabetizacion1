/* ==========================================================================
   APRENDO EL ALFABETO — Backend del acceso con código (Google Apps Script)
   --------------------------------------------------------------------------
   Hojas que usa (las crea la función setup):
     · Alumnos  → codigo | nombre | avatar | grupo | activo | creado | actualizado
     · Registro → fecha | codigo | nombre | evento | detalle
     · Config   → clave | valor        (ej.: urlPlataforma | index.html)

   INSTALACIÓN (resumen; ver INSTRUCTIVO-ACCESO.md):
     1. Crear una Google Sheet → Extensiones → Apps Script → pegar este archivo.
     2. Ejecutar una vez la función  setup  (autorizar permisos).
     3. Configuración del proyecto → Propiedades de la secuencia de comandos:
        cambiar ADMIN_KEY por la contraseña del panel docente.
     4. Implementar → Nueva implementación → Aplicación web
        Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
     5. Copiar la URL /exec en acceso/js/config.js (APPS_SCRIPT_URL).

   Nota: doPost no se puede probar con "Ejecutar" desde el editor
   (e llega vacío). Probar desde la plataforma o con el botón
   "Probar conexión" del panel docente.
   ========================================================================== */

const HOJA_ALUMNOS = 'Alumnos';
const HOJA_REGISTRO = 'Registro';
const HOJA_CONFIG = 'Config';
const ENC_ALUMNOS = ['codigo', 'nombre', 'avatar', 'grupo', 'activo', 'creado', 'actualizado'];
const ENC_REGISTRO = ['fecha', 'codigo', 'nombre', 'evento', 'detalle'];
const CODIGO_VALIDO = /^[A-ZÑ0-9]{3,6}$/;

/* ---------- Instalación: crear hojas y contraseña inicial ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  crearHoja_(ss, HOJA_ALUMNOS, ENC_ALUMNOS);
  crearHoja_(ss, HOJA_REGISTRO, ENC_REGISTRO);
  const conf = crearHoja_(ss, HOJA_CONFIG, ['clave', 'valor']);
  if (conf.getLastRow() < 2) conf.appendRow(['urlPlataforma', 'index.html']);

  // Códigos como TEXTO (para que "0123" no se convierta en número)
  ss.getSheetByName(HOJA_ALUMNOS).getRange('A:A').setNumberFormat('@');
  ss.getSheetByName(HOJA_REGISTRO).getRange('B:B').setNumberFormat('@');
  ss.getSheetByName(HOJA_REGISTRO).getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm:ss');

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_KEY')) props.setProperty('ADMIN_KEY', 'icei2026');
  Logger.log('Listo. Contraseña del panel (ADMIN_KEY): ' + props.getProperty('ADMIN_KEY') +
    ' → cambiala en Configuración del proyecto > Propiedades de la secuencia de comandos.');
}

function crearHoja_(ss, nombre, encabezados) {
  let h = ss.getSheetByName(nombre);
  if (!h) h = ss.insertSheet(nombre);
  if (h.getLastRow() === 0) {
    h.appendRow(encabezados);
    h.getRange(1, 1, 1, encabezados.length).setFontWeight('bold').setBackground('#ede9fe');
    h.setFrozenRows(1);
  }
  return h;
}

/* ---------- Respuesta JSON ---------- */
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- GET: prueba de conexión (no devuelve datos de alumnos) ---------- */
function doGet(e) {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_ALUMNOS);
  return json_({ ok: true, servicio: 'acceso-alfabeto', alumnos: h ? Math.max(0, h.getLastRow() - 1) : 0 });
}

/* ---------- POST: todas las acciones ---------- */
function doPost(e) {
  let p;
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'JSON' });
  }

  try {
    switch (p.action) {
      case 'login':          return json_(login_(p));
      case 'log':            return json_(log_(p));
      case 'config_get':     return json_({ ok: true, config: leerConfig_() });
      case 'admin_check':    return json_(conAdmin_(p, () => ({ ok: true })));
      case 'admin_list':     return json_(conAdmin_(p, () => ({ ok: true, alumnos: listarAlumnos_() })));
      case 'admin_save':     return json_(conAdmin_(p, () => guardarAlumno_(p.alumno || {}, p.codigoOriginal || '')));
      case 'admin_delete':   return json_(conAdmin_(p, () => eliminarAlumno_(p.codigo)));
      case 'admin_registro': return json_(conAdmin_(p, () => ({ ok: true, registro: leerRegistro_(p.limite) })));
      case 'admin_config':   return json_(conAdmin_(p, () => guardarConfig_(p.config || {})));
      default:               return json_({ ok: false, error: 'ACCION' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- Control de la contraseña del administrador ---------- */
function conAdmin_(p, fn) {
  const clave = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!clave || p.clave !== clave) {
    Utilities.sleep(800); // frena intentos repetidos
    return { ok: false, error: 'CLAVE' };
  }
  return fn();
}

/* ---------- Utilidades de la hoja Alumnos ---------- */
function hoja_(nombre) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre); }

function norm_(c) { return String(c || '').toUpperCase().replace(/\s+/g, ''); }

function filasAlumnos_() {
  const h = hoja_(HOJA_ALUMNOS);
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, 1, n, ENC_ALUMNOS.length).getValues().map((f, i) => ({
    fila: i + 2,
    codigo: norm_(f[0]),
    nombre: String(f[1]),
    avatar: String(f[2] || '⭐'),
    grupo: String(f[3] || ''),
    activo: !(f[4] === false || String(f[4]).toUpperCase() === 'FALSE' || String(f[4]).toUpperCase() === 'NO')
  }));
}

function listarAlumnos_() {
  return filasAlumnos_().map(a => ({ codigo: a.codigo, nombre: a.nombre, avatar: a.avatar, grupo: a.grupo, activo: a.activo }));
}

/* ---------- Login del alumno: devuelve SOLO sus propios datos ---------- */
function login_(p) {
  const codigo = norm_(p.codigo);
  const a = CODIGO_VALIDO.test(codigo) ? filasAlumnos_().find(x => x.codigo === codigo) : null;
  if (!a) {
    Utilities.sleep(400);
    return { ok: false, motivo: 'codigo' };
  }
  if (!a.activo) return { ok: false, motivo: 'inactivo' };
  return {
    ok: true,
    alumno: { codigo: a.codigo, nombre: a.nombre, avatar: a.avatar },
    config: leerConfig_()
  };
}

/* ---------- Registro de eventos (ingreso, salida, actividad) ---------- */
function log_(p) {
  const eventos = Array.isArray(p.eventos) ? p.eventos.slice(0, 50) : [];
  if (!eventos.length) return { ok: true, guardados: 0 };

  // Solo se aceptan eventos de códigos que existen
  const validos = {};
  filasAlumnos_().forEach(a => { validos[a.codigo] = a.nombre; });

  const permitidos = ['ingreso', 'salida', 'actividad'];
  const filas = [];
  eventos.forEach(ev => {
    const codigo = norm_(ev.codigo);
    if (!validos[codigo] || permitidos.indexOf(ev.evento) < 0) return;
    let f = new Date(ev.fecha);
    if (isNaN(f.getTime())) f = new Date();
    filas.push([f, codigo, validos[codigo], ev.evento, String(ev.detalle || '').slice(0, 200)]);
  });
  if (!filas.length) return { ok: true, guardados: 0 };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const h = hoja_(HOJA_REGISTRO);
    h.getRange(h.getLastRow() + 1, 1, filas.length, ENC_REGISTRO.length).setValues(filas);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, guardados: filas.length };
}

function leerRegistro_(limite) {
  const h = hoja_(HOJA_REGISTRO);
  const total = h.getLastRow() - 1;
  if (total < 1) return [];
  const n = Math.min(total, Math.max(1, Number(limite) || 200), 1000);
  const datos = h.getRange(h.getLastRow() - n + 1, 1, n, ENC_REGISTRO.length).getValues();
  return datos.reverse().map(f => ({
    fecha: f[0] instanceof Date ? f[0].toISOString() : String(f[0]),
    codigo: String(f[1]), nombre: String(f[2]), evento: String(f[3]), detalle: String(f[4])
  }));
}

/* ---------- Alta / edición / baja de alumnos ---------- */
function guardarAlumno_(alumno, codigoOriginal) {
  const codigo = norm_(alumno.codigo);
  const original = norm_(codigoOriginal);
  const nombre = String(alumno.nombre || '').trim().slice(0, 60);
  if (!CODIGO_VALIDO.test(codigo)) return { ok: false, error: 'CODIGO_INVALIDO' };
  if (!nombre) return { ok: false, error: 'NOMBRE_VACIO' };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const h = hoja_(HOJA_ALUMNOS);
    const filas = filasAlumnos_();
    if (filas.some(a => a.codigo === codigo && a.codigo !== original)) return { ok: false, error: 'CODIGO_REPETIDO' };

    const ahora = new Date();
    const valores = [codigo, nombre, String(alumno.avatar || '⭐').slice(0, 8),
      String(alumno.grupo || '').slice(0, 20), alumno.activo !== false];

    if (original) {
      const a = filas.find(x => x.codigo === original);
      if (!a) return { ok: false, error: 'NO_EXISTE' };
      h.getRange(a.fila, 1, 1, 5).setValues([valores]);
      h.getRange(a.fila, 7).setValue(ahora);
    } else {
      const fila = h.getLastRow() + 1;
      h.getRange(fila, 1).setNumberFormat('@');
      h.getRange(fila, 1, 1, ENC_ALUMNOS.length).setValues([valores.concat([ahora, ahora])]);
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function eliminarAlumno_(codigo) {
  codigo = norm_(codigo);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const a = filasAlumnos_().find(x => x.codigo === codigo);
    if (!a) return { ok: false, error: 'NO_EXISTE' };
    hoja_(HOJA_ALUMNOS).deleteRow(a.fila);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Configuración compartida ---------- */
function leerConfig_() {
  const h = hoja_(HOJA_CONFIG);
  const conf = {};
  if (h && h.getLastRow() > 1) {
    h.getRange(2, 1, h.getLastRow() - 1, 2).getValues().forEach(f => { if (f[0]) conf[String(f[0])] = String(f[1]); });
  }
  return { urlPlataforma: conf.urlPlataforma || 'index.html' };
}

function guardarConfig_(config) {
  const url = String(config.urlPlataforma || '').trim().slice(0, 300);
  if (!url) return { ok: false, error: 'URL_VACIA' };
  const h = hoja_(HOJA_CONFIG);
  const n = Math.max(0, h.getLastRow() - 1);
  const datos = n ? h.getRange(2, 1, n, 1).getValues() : [];
  const i = datos.findIndex(f => String(f[0]) === 'urlPlataforma');
  if (i >= 0) h.getRange(i + 2, 2).setValue(url);
  else h.appendRow(['urlPlataforma', url]);
  return { ok: true };
}
