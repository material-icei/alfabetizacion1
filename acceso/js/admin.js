/* ==========================================================================
   PANEL DEL ADMINISTRADOR
   Alumnos (crear / editar / eliminar), registro de accesos y configuración.
   Requiere: config.js y datos.js
   ========================================================================== */
(function () {
  'use strict';

  const CFG = window.ACCESO_CONFIG;
  const $ = id => document.getElementById(id);
  const remoto = Datos.modoRemoto();

  const AVATARES = ['🐶', '🐱', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐸',
                    '🐵', '🐧', '🐤', '🦄', '🐢', '🐙', '🦋', '🐞', '🐬', '🦕',
                    '⭐', '🌈', '🚀', '🪐', '🌻', '🍓', '⚽', '🎈', '🎨', '🎸'];

  let alumnos = [];
  let registro = [];
  let editando = null;          // código original del alumno que se edita ('' = nuevo)
  let avatarElegido = AVATARES[0];

  /* ---------- Utilidades ---------- */
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function aviso(texto, tipo) {
    document.querySelectorAll('.aviso').forEach(x => x.remove());
    const a = document.createElement('div');
    a.className = 'aviso ' + (tipo || '');
    a.textContent = texto;
    document.body.appendChild(a);
    setTimeout(() => a.remove(), 2800);
  }
  const MENSAJES = {
    CODIGO_REPETIDO: 'Ese código ya lo tiene otro alumno.',
    CODIGO_INVALIDO: 'El código debe tener de ' + CFG.CODIGO_MIN + ' a ' + CFG.CODIGO_MAX + ' letras o números.',
    NOMBRE_VACIO: 'Falta el nombre.',
    NO_EXISTE: 'Ese alumno ya no existe (¿lo borraron desde otra compu?).',
    CLAVE: 'La sesión del panel venció. Volvé a entrar.',
    NO_ADMIN: 'La sesión del panel venció. Volvé a entrar.',
    CLAVE_ACTUAL: 'La contraseña actual no es correcta.',
    CLAVE_CORTA: 'La nueva contraseña debe tener al menos 6 caracteres.'
  };
  function mensajeError(e) {
    const cod = e && e.message;
    if (cod === 'CLAVE' || cod === 'NO_ADMIN') {
      setTimeout(() => { Datos.salirAdmin(); location.replace('login.html'); }, 1500);
    }
    if (MENSAJES[cod]) return MENSAJES[cod];
    if (e && (e.name === 'TypeError' || e.name === 'AbortError')) return 'No se pudo conectar con la Google Sheet.';
    return 'Algo salió mal (' + (cod || 'error') + ').';
  }
  function fecha(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString('es-AR') + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  }

  /* ==========================================================================
     PESTAÑAS
     ========================================================================== */
  document.querySelectorAll('.pestana').forEach(p => {
    p.addEventListener('click', () => {
      document.querySelectorAll('.pestana').forEach(x => x.classList.toggle('activa', x === p));
      document.querySelectorAll('.seccion').forEach(s => { s.hidden = s.id !== 'sec-' + p.dataset.seccion; });
      if (p.dataset.seccion === 'registro') cargarRegistro();
    });
  });

  /* ==========================================================================
     ALUMNOS
     ========================================================================== */
  async function cargarAlumnos() {
    const tb = $('tablaAlumnos');
    tb.parentElement.classList.add('cargando');
    try {
      alumnos = await Datos.adminListar();
      alumnos.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    } catch (e) {
      aviso(mensajeError(e), 'mal');
    }
    tb.parentElement.classList.remove('cargando');
    pintarAlumnos();
  }

  function pintarAlumnos() {
    const filtro = $('buscarAlumno').value.trim().toLowerCase();
    const lista = alumnos.filter(a =>
      !filtro || [a.nombre, a.codigo, a.grupo].join(' ').toLowerCase().includes(filtro));
    $('contadorAlumnos').textContent = lista.length + ' de ' + alumnos.length + ' alumnos';

    const tb = $('tablaAlumnos');
    if (!alumnos.length) {
      tb.innerHTML = '<tr><td colspan="6" class="vacio"><span class="grande">🐣</span>' +
        'Todavía no hay alumnos. Tocá “➕ Nuevo alumno” para crear el primero.</td></tr>';
      return;
    }
    tb.innerHTML = lista.map(a => {
      const activo = a.activo !== false;
      return '<tr class="' + (activo ? '' : 'inactivo') + '">' +
        '<td class="col-avatar">' + esc(a.avatar || '⭐') + '</td>' +
        '<td><strong>' + esc(a.nombre) + '</strong></td>' +
        '<td><span class="codigo-chip">' + esc(a.codigo) + '</span></td>' +
        '<td>' + esc(a.grupo || '—') + '</td>' +
        '<td><span class="estado ' + (activo ? 'si' : 'no') + '">' + (activo ? 'Activo' : 'En pausa') + '</span></td>' +
        '<td class="col-acciones">' +
        '<button class="btn-icono" data-editar="' + esc(a.codigo) + '" title="Editar">✏️</button> ' +
        '<button class="btn-icono borrar" data-borrar="' + esc(a.codigo) + '" title="Eliminar">🗑️</button>' +
        '</td></tr>';
    }).join('');
  }

  $('tablaAlumnos').addEventListener('click', e => {
    const ed = e.target.closest('[data-editar]');
    const bo = e.target.closest('[data-borrar]');
    if (ed) abrirForm(alumnos.find(a => a.codigo === ed.dataset.editar));
    if (bo) confirmarBorrado(alumnos.find(a => a.codigo === bo.dataset.borrar));
  });
  $('buscarAlumno').addEventListener('input', pintarAlumnos);
  $('btnRecargarAlumnos').addEventListener('click', cargarAlumnos);
  $('btnNuevo').addEventListener('click', () => abrirForm(null));

  /* ---------- Formulario de alta / edición ---------- */
  function pintarAvatares() {
    $('avatares').innerHTML = AVATARES.map(a =>
      '<button type="button" class="avatar-op' + (a === avatarElegido ? ' elegido' : '') + '" data-av="' + a + '">' + a + '</button>'
    ).join('');
  }
  $('avatares').addEventListener('click', e => {
    const b = e.target.closest('[data-av]');
    if (!b) return;
    avatarElegido = b.dataset.av;
    pintarAvatares();
  });

  function abrirForm(alumno) {
    editando = alumno ? alumno.codigo : '';
    $('tituloForm').textContent = alumno ? '✏️ Editar alumno' : '➕ Nuevo alumno';
    $('fNombre').value = alumno ? alumno.nombre : '';
    $('fCodigo').value = alumno ? alumno.codigo : Datos.generarCodigo(alumnos.map(a => a.codigo));
    $('fGrupo').value = alumno ? (alumno.grupo || '') : '';
    $('fActivo').checked = alumno ? alumno.activo !== false : true;
    avatarElegido = alumno ? (alumno.avatar || AVATARES[0]) : AVATARES[Math.floor(Math.random() * 20)];
    $('fCodigo').maxLength = CFG.CODIGO_MAX;
    $('notaCodigo').textContent = 'De ' + CFG.CODIGO_MIN + ' a ' + CFG.CODIGO_MAX +
      ' caracteres. Sugerencia: 3 letras + 2 números (fácil de recordar).';
    $('errorAlumno').textContent = '';
    pintarAvatares();
    $('veloAlumno').hidden = false;
    setTimeout(() => $('fNombre').focus(), 50);
  }
  function cerrarForm() { $('veloAlumno').hidden = true; }

  $('fCodigo').addEventListener('input', e => {
    e.target.value = Datos.normalizarCodigo(e.target.value).replace(/[^A-ZÑ0-9]/g, '');
  });
  $('btnGenerar').addEventListener('click', () => {
    $('fCodigo').value = Datos.generarCodigo(alumnos.map(a => a.codigo));
  });
  $('btnCancelarAlumno').addEventListener('click', cerrarForm);

  $('formAlumno').addEventListener('submit', async e => {
    e.preventDefault();
    const datos = {
      nombre: $('fNombre').value.trim(),
      codigo: $('fCodigo').value,
      grupo: $('fGrupo').value.trim(),
      avatar: avatarElegido,
      activo: $('fActivo').checked
    };
    // Control rápido de repetidos con la lista que ya tenemos
    if (alumnos.some(a => a.codigo === Datos.normalizarCodigo(datos.codigo) && a.codigo !== editando)) {
      $('errorAlumno').textContent = MENSAJES.CODIGO_REPETIDO;
      return;
    }
    const btn = $('btnGuardarAlumno');
    btn.disabled = true;
    try {
      await Datos.adminGuardar(datos, editando);
      cerrarForm();
      aviso(editando ? 'Cambios guardados ✔' : 'Alumno creado ✔', 'ok');
      await cargarAlumnos();
    } catch (err) {
      $('errorAlumno').textContent = mensajeError(err);
    }
    btn.disabled = false;
  });

  /* ---------- Eliminar ---------- */
  let aBorrar = null;
  function confirmarBorrado(alumno) {
    if (!alumno) return;
    aBorrar = alumno;
    $('confirmarTitulo').textContent = '🗑️ ¿Eliminar a ' + alumno.nombre + '?';
    $('confirmarTexto').textContent = 'Su código (' + alumno.codigo + ') dejará de funcionar. ' +
      'Los registros de accesos anteriores se conservan. Si solo querés pausarlo, editalo y desmarcá “activo”.';
    $('veloConfirmar').hidden = false;
  }
  $('btnConfirmarNo').addEventListener('click', () => { $('veloConfirmar').hidden = true; });
  $('btnConfirmarSi').addEventListener('click', async () => {
    const btn = $('btnConfirmarSi');
    btn.disabled = true;
    try {
      await Datos.adminEliminar(aBorrar.codigo);
      aviso('Alumno eliminado', 'ok');
      await cargarAlumnos();
    } catch (err) {
      aviso(mensajeError(err), 'mal');
    }
    btn.disabled = false;
    $('veloConfirmar').hidden = true;
  });

  /* ---------- Tarjetitas imprimibles con los códigos ----------
     Hoja A4 apaisada, fondo blanco, color solo en bordes y texto. */
  $('btnImprimir').addEventListener('click', () => {
    const lista = alumnos.filter(a => a.activo !== false);
    if (!lista.length) { aviso('No hay alumnos activos para imprimir', 'mal'); return; }
    const colores = ['#FF6B9D', '#4ECDC4', '#6C63FF', '#F59E0B', '#10b981', '#a855f7', '#f97316', '#4A90E2'];
    const tarjetas = lista.map((a, i) =>
      '<div class="t" style="border-color:' + colores[i % colores.length] + '">' +
      '<div class="av">' + esc(a.avatar || '⭐') + '</div>' +
      '<div class="no" style="color:' + colores[i % colores.length] + '">' + esc(a.nombre) + '</div>' +
      '<div class="et">Mi código secreto</div>' +
      '<div class="co">' + esc(a.codigo).split('').map(c => '<span>' + c + '</span>').join('') + '</div>' +
      '</div>').join('');
    const w = window.open('', '_blank');
    if (!w) { aviso('El navegador bloqueó la ventana. Permití ventanas emergentes.', 'mal'); return; }
    w.document.write('<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Códigos de alumnos</title>' +
      '<link href="https://fonts.googleapis.com/css2?family=Fredoka+One&family=Nunito:wght@700;800&display=swap" rel="stylesheet">' +
      '<style>@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box;margin:0}body{font-family:Nunito,sans-serif;background:#fff}' +
      '.g{display:grid;grid-template-columns:repeat(4,1fr);gap:5mm}' +
      '.t{border:3px solid;border-radius:5mm;padding:4mm;text-align:center;break-inside:avoid;background:#fff}' +
      '.av{font-size:30pt;line-height:1.1}.no{font-family:"Fredoka One",cursive;font-size:15pt;margin:1mm 0}' +
      '.et{font-size:9pt;font-weight:800;color:#555}' +
      '.co{display:flex;justify-content:center;gap:1.5mm;margin-top:2mm}' +
      '.co span{font-family:"Fredoka One",cursive;font-size:20pt;color:#3d0066;border:2px solid #3d0066;border-radius:2mm;width:10mm;height:12mm;display:flex;align-items:center;justify-content:center}' +
      '</style></head><body><div class="g">' + tarjetas + '</div>' +
      '<script>window.onload=function(){setTimeout(function(){window.print()},600)}<\/script></body></html>');
    w.document.close();
  });

  /* ==========================================================================
     REGISTRO DE ACCESOS
     ========================================================================== */
  async function cargarRegistro() {
    const tb = $('tablaRegistro');
    tb.parentElement.classList.add('cargando');
    try {
      registro = await Datos.adminRegistro(300);
    } catch (e) {
      aviso(mensajeError(e), 'mal');
    }
    tb.parentElement.classList.remove('cargando');
    pintarRegistro();
  }
  function pintarRegistro() {
    const filtro = $('buscarRegistro').value.trim().toLowerCase();
    const lista = registro.filter(r =>
      !filtro || [r.nombre, r.codigo, r.evento, r.detalle].join(' ').toLowerCase().includes(filtro));
    $('contadorRegistro').textContent = lista.length + ' movimientos';
    const tb = $('tablaRegistro');
    if (!lista.length) {
      tb.innerHTML = '<tr><td colspan="5" class="vacio"><span class="grande">📭</span>Todavía no hay movimientos.</td></tr>';
      return;
    }
    tb.innerHTML = lista.map(r =>
      '<tr><td>' + fecha(r.fecha) + '</td>' +
      '<td>' + esc(r.nombre) + '</td>' +
      '<td><span class="codigo-chip">' + esc(r.codigo) + '</span></td>' +
      '<td><span class="evento ' + esc(r.evento) + '">' + esc(r.evento) + '</span></td>' +
      '<td>' + esc(r.detalle) + '</td></tr>').join('');
  }
  $('buscarRegistro').addEventListener('input', pintarRegistro);
  $('btnRecargarRegistro').addEventListener('click', cargarRegistro);

  /* ==========================================================================
     CONFIGURACIÓN
     ========================================================================== */
  function pintarConfig() {
    $('modo').textContent = remoto ? '☁️ Conectado a Google Sheet' : '💻 Modo demo (esta compu)';
    $('urlPlataforma').value = Datos.urlPlataforma();
    $('notaUrl').textContent = remoto
      ? 'Se guarda en la hoja “Config” y vale para todas las Chromebooks.'
      : 'En modo demo se guarda solo en esta computadora.';
    $('urlApi').value = Datos.configLocal().appsScriptUrl || '';
    $('ayudaConexion').innerHTML = CFG.APPS_SCRIPT_URL
      ? 'URL configurada para todas las compus en <code>config.js</code>:<br><code>' + esc(CFG.APPS_SCRIPT_URL) + '</code>'
      : 'No hay URL en <code>config.js</code>: el sistema funciona en <strong>modo demo</strong> ' +
        '(perfiles y registros solo en esta computadora). Ver el instructivo para conectar la Google Sheet.';
    $('notaRegistro').textContent = remoto
      ? 'Últimos movimientos de la hoja “Registro” (todas las compus).'
      : 'Movimientos guardados en esta computadora (modo demo).';
    if (remoto) {
      $('ayudaClave').innerHTML = 'Con la Google Sheet conectada, la contraseña es la propiedad ' +
        '<code>ADMIN_KEY</code> del Apps Script (Configuración del proyecto → Propiedades de la secuencia de comandos).';
      $('formClave').hidden = true;
      $('cajaDemo').hidden = true;
    } else {
      $('ayudaClave').textContent = 'Contraseña para entrar a este panel en esta computadora. ' +
        'La inicial es la de config.js: cambiala apenas instales el sistema.';
    }
  }

  $('btnGuardarUrl').addEventListener('click', async () => {
    const v = $('urlPlataforma').value.trim() || 'index.html';
    try {
      await Datos.adminGuardarConfig({ urlPlataforma: v });
      aviso('Página guardada ✔', 'ok');
    } catch (e) { aviso(mensajeError(e), 'mal'); }
  });

  $('btnGuardarApi').addEventListener('click', () => {
    const v = $('urlApi').value.trim();
    if (v && !/^https:\/\/script\.google(usercontent)?\.com\//.test(v)) {
      aviso('La URL debe empezar con https://script.google.com/', 'mal');
      return;
    }
    Datos.setConfigLocal({ appsScriptUrl: v });
    Datos.salirAdmin();
    aviso('Guardado. Volvé a entrar al panel.', 'ok');
    setTimeout(() => location.replace('login.html'), 1400);
  });

  $('btnProbar').addEventListener('click', async () => {
    const url = Datos.urlApi();
    if (!url) { aviso('No hay URL de Apps Script configurada', 'mal'); return; }
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'ping=1');
      const j = await r.json();
      aviso(j && j.ok ? 'Conexión correcta ✔ (' + (j.alumnos || 0) + ' alumnos en la hoja)' : 'Respondió con error', j && j.ok ? 'ok' : 'mal');
    } catch (e) { aviso('No se pudo conectar. Revisá la URL y que la implementación sea “Cualquier usuario”.', 'mal'); }
  });

  $('btnCambiarClave').addEventListener('click', () => {
    try {
      Datos.adminCambiarClaveLocal($('claveActual').value, $('claveNueva').value);
      $('claveActual').value = $('claveNueva').value = '';
      aviso('Contraseña cambiada ✔', 'ok');
    } catch (e) { aviso(mensajeError(e), 'mal'); }
  });

  $('btnEjemplo').addEventListener('click', async () => {
    const ejemplo = [
      { nombre: 'Ana Pérez', codigo: 'ANA7', avatar: '🐰', grupo: '1º A', activo: true },
      { nombre: 'Bruno Gómez', codigo: 'SOL24', avatar: '🦁', grupo: '1º A', activo: true },
      { nombre: 'Martina López', codigo: 'LUNA5', avatar: '🦄', grupo: '1º B', activo: true },
      { nombre: 'Tomás Díaz', codigo: 'TOM12', avatar: '🚀', grupo: '1º B', activo: false }
    ];
    let n = 0;
    for (const a of ejemplo) {
      try { await Datos.adminGuardar(Object.assign({}, a), ''); n++; } catch (e) { /* ya existía */ }
    }
    aviso(n + ' alumnos de ejemplo cargados', 'ok');
    cargarAlumnos();
  });

  $('btnBorrarTodo').addEventListener('click', () => {
    if (!window.confirm('¿Borrar perfiles, registros y avances guardados en esta computadora?')) return;
    Object.keys(localStorage).filter(k => k.startsWith('icei_acc_')).forEach(k => localStorage.removeItem(k));
    aviso('Datos locales borrados', 'ok');
    alumnos = []; registro = [];
    pintarAlumnos();
  });

  $('btnSalirAdmin').addEventListener('click', () => {
    Datos.salirAdmin();
    location.href = 'login.html';
  });

  // Esc cierra ventanas
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    $('veloAlumno').hidden = true;
    $('veloConfirmar').hidden = true;
  });

  /* ---------- Inicio ---------- */
  pintarConfig();
  cargarAlumnos();
})();
