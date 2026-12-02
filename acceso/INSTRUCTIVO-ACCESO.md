# 🔑 Acceso con código — Aprendo el Alfabeto

## Archivos

| Archivo | Qué es |
|---|---|
| `login.html` | Pantalla de ingreso del alumno (teclado visual, bienvenida) + botón 🔒 Docente |
| `admin.html` | Panel docente: alumnos, registro de accesos, configuración |
| `index.html` | El menú de siempre, con 3 líneas nuevas en el `<head>` (control de sesión) |
| `acceso/js/config.js` | **Único archivo a editar** (URL del Apps Script, largo de códigos, etc.) |
| `acceso/js/datos.js` | Capa de datos (localStorage + Google Sheet) |
| `acceso/js/login.js`, `admin.js`, `guard.js` | Lógica del login, del panel y del menú |
| `acceso/css/login.css`, `admin.css` | Estilos |
| `acceso/apps-script/Code.gs` | Código para pegar en Google Apps Script |

## Cómo funciona

1. Al abrir `https://material-icei.github.io/alfabetizacion1/`, si nadie ingresó, el menú manda a `login.html`.
2. El alumno escribe su código (3 a 6 letras/números) con el teclado de la pantalla y toca ✅ **¡Entrar!**
3. Aparece la bienvenida con su avatar y nombre → **¡A jugar!** lleva a la plataforma.
4. En el menú se ve arriba a la derecha su avatar, su nombre y el botón **🚪 Salir**. Las actividades que ya abrió tienen un ✔ verde.
5. La sesión dura 2 horas (configurable). Después vuelve a pedir el código.

Después de 5 códigos incorrectos seguidos hay una pausa de 15 segundos (para que nadie pruebe códigos de compañeros).

## Subir a GitHub

Subir al repositorio: `login.html`, `admin.html`, `index.html` (reemplaza al actual) y la carpeta `acceso/` completa.
Las actividades no se tocan.

> Si en el futuro se modifica `index.html`, conservar estas 3 líneas del `<head>`:
> ```html
> <script src="acceso/js/config.js"></script>
> <script src="acceso/js/datos.js"></script>
> <script src="acceso/js/guard.js"></script>
> ```

## Modo demo (sin Google Sheet)

Funciona apenas se sube. Perfiles y registros quedan **solo en esa computadora**.
Contraseña inicial del panel: `icei2026` → cambiarla en ⚙️ Configuración.
En ⚙️ Configuración → “Cargar alumnos de ejemplo” crea 4 alumnos de prueba (ANA7, SOL24, LUNA5, TOM12 en pausa).

## Conectar la Google Sheet (para compartir perfiles entre Chromebooks)

1. Crear una Google Sheet nueva (por ej. “Accesos Alfabeto 1º”).
2. **Extensiones → Apps Script**. Borrar lo que haya y pegar todo `acceso/apps-script/Code.gs`. Guardar.
3. Elegir la función **`setup`** arriba y tocar **Ejecutar**. Autorizar los permisos.
   Se crean las hojas **Alumnos**, **Registro** y **Config**.
4. ⚙️ **Configuración del proyecto → Propiedades de la secuencia de comandos**: cambiar el valor de
   `ADMIN_KEY` (por defecto `icei2026`) por la contraseña del panel docente.
5. **Implementar → Nueva implementación → Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
6. Copiar la URL que termina en `/exec` y pegarla en `acceso/js/config.js`:
   ```js
   APPS_SCRIPT_URL: 'https://script.google.com/macros/s/XXXXX/exec',
   ```
7. Subir `config.js` a GitHub. En el panel docente, “📡 Probar conexión” confirma que anda.

Con la Sheet conectada:
- Los alumnos se crean/editan/borran desde el panel (o directo en la hoja **Alumnos**; la columna `activo` acepta VERDADERO/FALSO).
- La hoja **Registro** anota cada **ingreso**, **salida** y **actividad** abierta, con fecha y hora.
- La página de destino (“URL de la plataforma”) se guarda en la hoja **Config** y vale para todas las compus.
- Si se cae internet, un alumno que ya entró antes en esa compu puede ingresar igual; sus registros se envían cuando vuelve la conexión.

> ⚠️ Si se modifica `Code.gs`, hay que hacer **Implementar → Gestionar implementaciones → Editar → Nueva versión**; si no, sigue funcionando la versión anterior.
> `doPost` no se puede probar con “Ejecutar” desde el editor: probarlo desde la plataforma.

## Privacidad

- El login nunca muestra la lista de alumnos ni datos de otros.
- En modo Sheet, el servidor devuelve solo nombre y avatar del código ingresado; la copia offline se guarda con el código cifrado (hash).
- Los códigos y el registro solo se ven en el panel docente, con contraseña.

## Límite a tener en cuenta

GitHub Pages sirve archivos públicos: el login ordena el acceso y registra quién entra, pero quien conozca
la dirección exacta de una actividad (ej. `/bingo/index.html`) podría abrirla sin código.
Si se quiere cerrar también eso, agregar en el `<head>` de cada actividad (ajustando `../`):
```html
<script src="../acceso/js/config.js"></script>
<script src="../acceso/js/datos.js"></script>
<script src="../acceso/js/guard.js"></script>
```
