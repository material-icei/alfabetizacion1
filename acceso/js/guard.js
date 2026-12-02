/* ==========================================================================
   GUARDIÁN DEL MENÚ
   --------------------------------------------------------------------------
   Se incluye en el <head> de index.html (después de config.js y datos.js):
     · Si no hay alumno con sesión → manda al login.
     · Muestra arriba a la derecha el avatar, el nombre y el botón "Salir".
     · Marca con ✔ las actividades que ESTE alumno ya abrió.
     · Registra cada actividad que se abre (local + Google Sheet).
   También puede incluirse en una actividad (ajustando la ruta: ../acceso/js/…)
   para que no se pueda entrar sin código; ahí solo hace el control de sesión.
   ========================================================================== */
(function () {
  'use strict';

  // Carpeta raíz de la plataforma, calculada desde la ubicación de este archivo
  const src = (document.currentScript && document.currentScript.src) || '';
  const raiz = src.replace(/acceso\/js\/guard\.js(\?.*)?$/, '');
  const urlLogin = raiz + 'login.html';

  const sesion = window.Datos && Datos.sesion();
  if (!sesion) {
    document.documentElement.style.visibility = 'hidden';
    location.replace(urlLogin);
    return;
  }

  /* ---------- Estilos del cartelito del alumno ---------- */
  const css = `
    .acc-alumno {
      position: fixed; top: 10px; right: 14px; z-index: 100;
      display: flex; align-items: center; gap: 8px;
      background: white; border-radius: 40px; padding: 4px 6px 4px 6px;
      box-shadow: 0 8px 24px rgba(0,0,0,.18); border: 3px solid #FFE66D;
      font-family: 'Fredoka One', cursive; color: #3d0066;
      animation: acc-entra .6s cubic-bezier(.34,1.56,.64,1);
    }
    @keyframes acc-entra { from { transform: translateY(-30px); opacity: 0; } to { transform: none; opacity: 1; } }
    .acc-avatar { font-size: 1.5rem; width: 38px; height: 38px; border-radius: 50%; background: #faf5ff;
      display: flex; align-items: center; justify-content: center; }
    .acc-nombre { font-size: .95rem; max-width: 160px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acc-salir { font-family: 'Fredoka One', cursive; font-size: .85rem; color: white; border: none; cursor: pointer;
      background: linear-gradient(135deg,#f43f5e,#be123c); border-radius: 30px; padding: 7px 14px;
      box-shadow: 0 3px 0 rgba(0,0,0,.15); transition: transform .2s cubic-bezier(.34,1.56,.64,1); }
    .acc-salir:hover { transform: scale(1.06); }
    .acc-hecho { position: absolute; top: 4px; right: 4px; z-index: 5;
      background: #10b981; color: white; border-radius: 50%; width: 22px; height: 22px;
      font-size: .8rem; font-weight: 900; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,.2); border: 2px solid white; }
  `;

  function primerNombre(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }

  function montar() {
    // En una actividad (sin tarjetas de menú) solo se controla la sesión
    if (!document.querySelector('a.activity-card')) return;

    const estilo = document.createElement('style');
    estilo.textContent = css;
    document.head.appendChild(estilo);

    // Cartelito con avatar, nombre y botón Salir
    const chip = document.createElement('div');
    chip.className = 'acc-alumno';
    chip.innerHTML = '<span class="acc-avatar"></span><span class="acc-nombre"></span>' +
      '<button class="acc-salir" type="button">🚪 Salir</button>';
    chip.querySelector('.acc-avatar').textContent = sesion.avatar || '⭐';
    chip.querySelector('.acc-nombre').textContent = primerNombre(sesion.nombre);
    chip.querySelector('.acc-salir').addEventListener('click', () => {
      Datos.cerrarSesion();
      location.href = urlLogin;
    });
    document.body.appendChild(chip);

    // Tarjetas de actividades del menú (si las hay)
    const avance = Datos.avance();
    document.querySelectorAll('a.activity-card, a.story-card').forEach(card => {
      const href = card.getAttribute('href');
      const tituloEl = card.querySelector('.card-title, .story-name');
      const titulo = tituloEl ? tituloEl.textContent.trim() : href;

      if (avance[href]) {
        const m = document.createElement('span');
        m.className = 'acc-hecho';
        m.textContent = '✔';
        m.title = 'Ya la visitaste ' + avance[href].veces + ' ' + (avance[href].veces === 1 ? 'vez' : 'veces');
        card.appendChild(m);
      }

      card.addEventListener('click', () => {
        Datos.marcarActividad(href, titulo);
        Datos.registrar('actividad', titulo + ' (' + href + ')', true);
      });
    });

    Datos.enviarCola();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
