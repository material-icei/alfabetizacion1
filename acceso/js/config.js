/* ==========================================================================
   CONFIGURACIÓN GENERAL DEL ACCESO
   --------------------------------------------------------------------------
   Este es el ÚNICO archivo que hay que editar al instalar el sistema.
   Lo que se pone acá vale para TODAS las Chromebooks.
   ========================================================================== */

window.ACCESO_CONFIG = {

  /* URL de la "Aplicación web" de Google Apps Script (termina en /exec).
     - Si queda vacía (''), el sistema funciona en MODO DEMO: perfiles y
       registros se guardan solo en esta computadora (localStorage).
     - Si se completa, los perfiles se guardan en la Google Sheet y se
       comparten entre todas las Chromebooks. */
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxRW-qDqINfaxPrPPnisFB9P7OS1PGKGiQB-yZAWDcgz_Nj6yhC0Uku3bz7X6obxFpiMA/exec',

  /* Página a la que se entra después del login (puede cambiarse luego
     desde el panel administrador; en modo Sheet, el valor del panel
     se guarda en la hoja "Config" y vale para todas las compus). */
  URL_PLATAFORMA: 'index.html',

  /* Contraseña inicial del administrador en MODO DEMO.
     (En modo Sheet la contraseña es la propiedad ADMIN_KEY del Apps Script.)
     Cambiarla desde el panel apenas se instala. */
  ADMIN_PASSWORD_INICIAL: 'icei2026',

  /* Largo permitido de los códigos de alumno (letras y números). */
  CODIGO_MIN: 3,
  CODIGO_MAX: 6,

  /* Duración de la sesión del alumno, en minutos. Pasado ese tiempo,
     el menú vuelve a pedir el código (útil en Chromebooks compartidas). */
  DURACION_SESION_MIN: 120,

  /* Intentos fallidos seguidos antes de una pausa corta (en segundos). */
  INTENTOS_MAX: 5,
  PAUSA_SEG: 15
};
