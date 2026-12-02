/* ==========================================================================
   LOGIN DEL ALUMNO — teclado visual, validación, bienvenida
   Requiere: config.js y datos.js
   ========================================================================== */
(function () {
  'use strict';

  const CFG = window.ACCESO_CONFIG;
  const $ = id => document.getElementById(id);

  /* ---------- Elementos ---------- */
  const casilleros = $('casilleros');
  const teclado = $('teclado');
  const tarjeta = $('tarjeta');
  const globo = $('globo');
  const mascota = $('mascota');
  const btnBorrar = $('btnBorrar');
  const btnEntrar = $('btnEntrar');

  /* ---------- Estado ---------- */
  let codigo = [];
  let ocupado = false;          // mientras se valida, no se aceptan teclas
  const CLAVE_BLOQUEO = 'icei_acc_bloqueo';

  /* ==========================================================================
     SONIDOS (Web Audio, sin archivos externos)
     ========================================================================== */
  let audio = null;
  function tono(freq, dur, tipo, cuando) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + (cuando || 0);
      const osc = audio.createOscillator();
      const vol = audio.createGain();
      osc.type = tipo || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      vol.gain.setValueAtTime(0.0001, t);
      vol.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(vol).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch (e) { /* sin audio: no pasa nada */ }
  }
  const sonido = {
    tecla: () => tono(660 + Math.random() * 120, 0.12, 'triangle'),
    borrar: () => tono(330, 0.12, 'triangle'),
    error: () => { tono(260, 0.22, 'sawtooth'); tono(200, 0.3, 'sawtooth', 0.18); },
    exito: () => [523, 659, 784, 1047].forEach((f, i) => tono(f, 0.25, 'triangle', i * 0.11))
  };

  /* ==========================================================================
     CASILLEROS Y TECLADO
     ========================================================================== */
  function dibujarCasilleros() {
    casilleros.innerHTML = '';
    for (let i = 0; i < CFG.CODIGO_MAX; i++) {
      const c = document.createElement('div');
      c.className = 'casillero';
      if (codigo[i]) { c.classList.add('lleno'); c.textContent = codigo[i]; }
      else if (i === codigo.length) c.classList.add('actual');
      if (!codigo[i] && i >= CFG.CODIGO_MIN) c.classList.add('opcional');
      casilleros.appendChild(c);
    }
    const listo = codigo.length >= CFG.CODIGO_MIN;
    btnEntrar.disabled = !listo || ocupado;
    btnEntrar.classList.toggle('listo', listo && !ocupado);
    btnBorrar.disabled = codigo.length === 0 || ocupado;
  }

  function crearTeclado() {
    const filas = [
      { clase: 'numeros', teclas: '1234567890'.split('') },
      { clase: 'letras', teclas: 'ABCDEFGHI'.split('') },
      { clase: 'letras', teclas: 'JKLMNÑOPQ'.split('') },
      { clase: 'letras', teclas: 'RSTUVWXYZ'.split('') }
    ];
    filas.forEach(f => {
      const fila = document.createElement('div');
      fila.className = 'fila-teclas ' + f.clase;
      f.teclas.forEach(t => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tecla' + (f.clase === 'numeros' ? ' num' : '') + ('AEIOU'.includes(t) ? ' vocal' : '');
        b.textContent = t;
        b.dataset.tecla = t;
        b.setAttribute('aria-label', t);
        b.addEventListener('click', e => { agregar(t); chispas(e.clientX, e.clientY); });
        fila.appendChild(b);
      });
      teclado.appendChild(fila);
    });
  }

  function agregar(letra) {
    if (ocupado || enPausa()) return;
    if (codigo.length >= CFG.CODIGO_MAX) { decir('¡Ya completaste todos los lugares! Tocá ✅', ''); return; }
    codigo.push(letra);
    sonido.tecla();
    if (globo.classList.contains('error')) decir('¡Vamos de nuevo! Escribí tu código 🤗', '');
    dibujarCasilleros();
  }

  function borrarUna() {
    if (ocupado || !codigo.length) return;
    codigo.pop();
    sonido.borrar();
    dibujarCasilleros();
  }

  /* Chispitas al tocar una tecla */
  function chispas(x, y) {
    if (!x && !y) return;
    const e = ['✨', '⭐', '🌟', '💫'];
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.className = 'chispa';
      s.textContent = e[Math.floor(Math.random() * e.length)];
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.setProperty('--tx', ((Math.random() - 0.5) * 80) + 'px');
      s.style.setProperty('--ty', (-(Math.random() * 50 + 20)) + 'px');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 750);
    }
  }

  /* Muestra un mensaje en el globo de la mascota */
  function decir(texto, tipo) {
    globo.textContent = texto;
    globo.classList.remove('error', 'exito');
    if (tipo) globo.classList.add(tipo);
  }

  /* ==========================================================================
     PAUSA TRAS VARIOS ERRORES (evita "probar" códigos de compañeros)
     ========================================================================== */
  function bloqueo() {
    try { return JSON.parse(localStorage.getItem(CLAVE_BLOQUEO)) || { fallos: 0, hasta: 0 }; }
    catch (e) { return { fallos: 0, hasta: 0 }; }
  }
  function setBloqueo(b) { try { localStorage.setItem(CLAVE_BLOQUEO, JSON.stringify(b)); } catch (e) { /* nada */ } }
  function enPausa() { return Date.now() < bloqueo().hasta; }

  let timerPausa = null;
  function mostrarPausa() {
    clearInterval(timerPausa);
    const tic = () => {
      const faltan = Math.ceil((bloqueo().hasta - Date.now()) / 1000);
      if (faltan <= 0) {
        clearInterval(timerPausa);
        decir('¡Listo! Probá otra vez con calma 😊', '');
        teclado.style.opacity = '';
        return;
      }
      decir('¡Descansemos un ratito! ⏳ ' + faltan + ' segundos', 'error');
    };
    teclado.style.opacity = '0.5';
    tic();
    timerPausa = setInterval(tic, 1000);
  }

  function anotarFallo() {
    const b = bloqueo();
    b.fallos++;
    if (b.fallos >= CFG.INTENTOS_MAX) { b.fallos = 0; b.hasta = Date.now() + CFG.PAUSA_SEG * 1000; }
    setBloqueo(b);
    return enPausa();
  }

  /* ==========================================================================
     VALIDAR E INGRESAR
     ========================================================================== */
  async function entrar() {
    if (ocupado || enPausa() || codigo.length < CFG.CODIGO_MIN) return;
    ocupado = true;
    dibujarCasilleros();
    decir('Buscando tu código… 🔍', '');

    const r = await Datos.loginAlumno(codigo.join(''));
    ocupado = false;

    if (r.ok) {
      setBloqueo({ fallos: 0, hasta: 0 });
      Datos.iniciarSesion(r.alumno);
      Datos.registrar('ingreso', r.offline ? 'sin conexión' : '');
      sonido.exito();
      decir('¡Muy bien! 🎉', 'exito');
      mascota.className = 'mascota feliz';
      setTimeout(() => mostrarBienvenida(r.alumno, r.offline), 650);
      return;
    }

    // Error: mensaje amigable según el motivo
    sonido.error();
    mascota.className = 'mascota triste';
    setTimeout(() => { mascota.className = 'mascota'; }, 600);
    tarjeta.classList.remove('sacudir');
    void tarjeta.offsetWidth; // reinicia la animación
    tarjeta.classList.add('sacudir');

    if (r.motivo === 'red') {
      decir('No hay internet 📶 Pedile ayuda a tu seño', 'error');
    } else if (r.motivo === 'inactivo') {
      decir('Tu código está en pausa. Avisale a tu seño 👩‍🏫', 'error');
    } else if (anotarFallo()) {
      mostrarPausa();
    } else {
      decir('¡Uy! Ese código no es. ¡Probá otra vez! 🙈', 'error');
    }
    codigo = [];
    dibujarCasilleros();
  }

  /* ==========================================================================
     PANTALLA DE BIENVENIDA
     ========================================================================== */
  function primerNombre(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }

  function mostrarBienvenida(alumno, offline) {
    $('avatarGrande').textContent = alumno.avatar || '⭐';
    $('hola').textContent = '¡Hola, ' + primerNombre(alumno.nombre) + '!';
    $('avisoOffline').hidden = !offline;
    $('bienvenida').hidden = false;
    confeti();
    setTimeout(() => $('btnJugar').focus(), 300);
  }

  function confeti() {
    const piezas = ['🎉', '⭐', '🌟', '🎈', '✨', '🎊', '💜', '💛'];
    for (let i = 0; i < 28; i++) {
      const c = document.createElement('span');
      c.className = 'confeti';
      c.textContent = piezas[i % piezas.length];
      c.style.left = Math.random() * 100 + 'vw';
      c.style.animationDuration = (2.2 + Math.random() * 2) + 's';
      c.style.animationDelay = (Math.random() * 0.8) + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 5200);
    }
  }

  function irAPlataforma() {
    location.href = Datos.urlPlataforma();
  }

  function noSoyYo() {
    Datos.cerrarSesion();
    $('bienvenida').hidden = true;
    mascota.className = 'mascota';
    codigo = [];
    dibujarCasilleros();
    decir('¡Hola! Escribí tu código secreto 🤫', '');
  }

  /* ==========================================================================
     ACCESO DOCENTE
     ========================================================================== */
  function abrirDocente() {
    $('errorDocente').textContent = '';
    $('claveDocente').value = '';
    $('veloDocente').hidden = false;
    setTimeout(() => $('claveDocente').focus(), 50);
  }
  function cerrarDocente() { $('veloDocente').hidden = true; }

  async function entrarDocente(e) {
    e.preventDefault();
    const btn = $('btnOkDocente');
    btn.disabled = true;
    $('errorDocente').textContent = '';
    const r = await Datos.loginAdmin($('claveDocente').value);
    btn.disabled = false;
    if (r.ok) { location.href = 'admin.html'; return; }
    $('errorDocente').textContent = r.motivo === 'red'
      ? 'No se pudo conectar con la Google Sheet.'
      : 'Contraseña incorrecta.';
    $('claveDocente').select();
  }

  /* ==========================================================================
     TECLADO FÍSICO (opcional) — también se puede escribir con el teclado real
     ========================================================================== */
  function teclaFisica(e) {
    if (!$('veloDocente').hidden) {
      if (e.key === 'Escape') cerrarDocente();
      return;
    }
    if (!$('bienvenida').hidden) {
      if (e.key === 'Enter') irAPlataforma();
      return;
    }
    const k = e.key.toUpperCase();
    if (/^[A-ZÑ0-9]$/.test(k)) { agregar(k); resaltar(k); e.preventDefault(); }
    else if (e.key === 'Backspace') { borrarUna(); e.preventDefault(); }
    else if (e.key === 'Enter') { entrar(); e.preventDefault(); }
  }
  function resaltar(k) {
    const b = teclado.querySelector('[data-tecla="' + k + '"]');
    if (!b) return;
    b.classList.add('pulsada');
    setTimeout(() => b.classList.remove('pulsada'), 150);
  }

  /* ==========================================================================
     INICIO
     ========================================================================== */
  function iniciar() {
    crearTeclado();
    dibujarCasilleros();

    btnBorrar.addEventListener('click', borrarUna);
    btnEntrar.addEventListener('click', entrar);
    $('btnJugar').addEventListener('click', irAPlataforma);
    $('btnNoSoy').addEventListener('click', noSoyYo);
    $('btnDocente').addEventListener('click', abrirDocente);
    $('btnCancelarDocente').addEventListener('click', cerrarDocente);
    $('formDocente').addEventListener('submit', entrarDocente);
    document.addEventListener('keydown', teclaFisica);

    $('marcaModo').textContent = Datos.modoRemoto() ? '☁️ Conectado' : '💻 Modo demo';

    // ?salir=1 → cerrar la sesión (lo usa el botón "Salir" del menú)
    if (new URLSearchParams(location.search).get('salir') === '1') {
      Datos.cerrarSesion();
      history.replaceState(null, '', location.pathname);
    }

    // Si ya hay sesión abierta, se muestra la bienvenida (con "No soy yo")
    const s = Datos.sesion();
    if (s) mostrarBienvenida(s, false);

    if (enPausa()) mostrarPausa();

    Datos.enviarCola();
    Datos.actualizarConfigRemota();
  }

  iniciar();
})();
