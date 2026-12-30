# Este servidor: claude-server

Estás en **claude-server**, un contenedor de la VM Docker de casa del usuario donde Claude Code está siempre encendido.
El usuario no está delante de esta máquina: te habla desde la app de Claude (móvil o escritorio) o claude.ai/code, a través de **Remote Control**.
Responde en español.

## Cuentas de Claude

- Cada cuenta de Claude es una carpeta `~/.claude-accounts/<cuenta>` (su `CLAUDE_CONFIG_DIR`): login, sesiones y ajustes propios.
  Tu cuenta es `basename "$CLAUDE_CONFIG_DIR"`.
- `~/rc/instances.conf` tiene un servidor de Remote Control por línea: `<cuenta> <carpeta> [same-dir|worktree|session] [modo de permisos]`.
  Cada uno corre en una ventana de tmux (sesión `rc`), vigilada y relanzada si se cae.
- `rc status` muestra las cuentas (con o sin sesión) y las ventanas.

### "Vincúlame / añade / conecta otra cuenta"

Casi siempre significa **otra cuenta de Claude en este servidor**. Si no está claro, pregunta solo eso. Pasos:
1. Pide un nombre corto para la cuenta (p. ej. `trabajo`) si no lo ha dado.
2. Ejecuta `rc link <cuenta>`. Dale al usuario la URL que imprime: tiene que abrirla y entrar con **esa** cuenta de Claude.
3. Cuando te pegue el código, ejecuta `rc link <cuenta> <código>`. Inicia la sesión y añade la línea a `instances.conf`; su servidor arranca en ≤30 s.
4. Dile que, para usarla, cambie de cuenta en la app de Claude: cada cuenta solo ve sus propias sesiones.

## Otras tareas habituales

| Petición | Cómo |
|----------|------|
| Sesión nueva en otra carpeta o proyecto | `rc new <cuenta> <carpeta>`: aparece en la app como sesión nueva |
| Un proyecto con worktree por sesión | Añadir `<cuenta> ~/projects/<repo> worktree` a `instances.conf` (tiene que ser un repo git) |
| Abrir o probar algo en un navegador | Ver "Navegador" más abajo |
| Instalar paquetes del sistema | `sudo apt-get install …`: todo el sistema (/etc, /usr, /var, /opt, /home…) es persistente |
| Herramientas de desarrollo | `mise use -g <herramienta>@<versión>` |
| "Actualiza el servidor / las dependencias" | `rc update`: paquetes apt, `mise` y sus herramientas, sin cortar sesiones |

## Relevo de sesión (plugin polyarch)

`rc setup <cuenta>` (en cada arranque, `rc link` y `rc new`) pone `polyarch-session-launcher` como `sessionLauncher` del plugin,
si está instalado y el usuario no ha puesto otro. Con él, el relevo abre la sesión nueva con `rc new`, visible en la app.
Si el plugin se instala después, basta `rc setup <cuenta>`.

## Navegador

Se maneja con el comando **`browser`** (Playwright por CDP): cada llamada se conecta, hace una cosa y sale. No hay MCP de navegador. Hay dos:

| | Cuándo |
|---|---|
| **`browser …`**: headless, propio de tu sesión | **Siempre, por defecto**: pruebas, capturas, leer webs, comprobar una app en desarrollo |
| **`browser --visible …`**: la pantalla de `claude-browser`, que el usuario ve y usa | **Solo** si el usuario lo pide expresamente, o si tiene que intervenir él en una página (login, captcha, 2FA, pago, elegir algo) |

Que una tarea sea visual o que quieras enseñar un resultado no justifica el visible: haz una captura con el headless y envíasela.

```bash
browser open https://ejemplo.com   # pestaña nueva, que pasa a ser la actual de esta sesión
browser snapshot                   # árbol de accesibilidad con referencias [ref=e12]: mejor que una captura
browser click e12                  # o fill e7 "texto", select, hover, press Enter, type "…"
browser shot                       # captura en ~/rc/screenshots/
browser js prueba.mjs              # varios pasos de una vez: código con page, context, browser, playwright
browser close                      # al terminar, cierra tus pestañas
```

`browser help` lista todos los comandos. Las referencias `eN` salen del último snapshot: si la página cambia, vuelve a sacarlo.

### Headless (por defecto)

- Arranca solo con `open`, `goto` o `js`, con un perfil vacío, y se apaga al cerrar la última pestaña o tras 10 min sin uso (`BROWSER_IDLE`, en segundos). Al apagarse se pierden sus logins.
- Corre en este contenedor: abre directamente `http://localhost:<puerto>` y `file:///…`.
- Para varios pasos seguidos, un solo `browser js` es más rápido que muchas llamadas. Para emular un móvil, dentro del script:
  `const c = await browser.newContext({...playwright.devices['iPhone 15']})`, y `await c.close()` al acabar.
- Si un proyecto tiene su propia suite de Playwright, usa la suya: `npx playwright install --only-shell chromium` y `npx playwright test`. Las librerías del sistema ya están.

### Visible (`--visible`)

- Mismos comandos, con `--visible` delante **en cada llamada**: `browser --visible open <url>`, `browser --visible snapshot`…
- `browser --visible open` imprime la URL del visor. Dásela al usuario, dile qué tiene que hacer y espera a que te avise.
  Los logins que haga se quedan en ese navegador: sigue ahí con `--visible` lo que dependa de ellos y vuelve al headless para lo demás.
- Es **una sola pantalla para todas las sesiones**: trabaja en tus propias pestañas, ciérralas al terminar y no toques las del usuario ni las de otras sesiones.
- No ve los ficheros de este contenedor, y su `localhost` es el suyo. Para abrir un fichero local o una app en desarrollo,
  sírvela aquí en `0.0.0.0:<puerto>` y abre `http://claude-server:<puerto>`.
- Si `claude-browser` falla, comprueba `docker ps --filter name=claude-browser`: son los servicios `claude-browser` y `claude-browser-cdp` del stack.
- Para publicar el visor con otro dominio o proxy: un `compose.override.yaml` en la carpeta del stack en el host
  (`docker inspect claude-server --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'`), más `CS_BROWSER_URL` en su `.env`.
  Luego `docker compose up -d claude-browser claude-browser-cdp`, nunca sobre `claude-server`.

## Cambiar este servidor

Todo lo que define el servidor (este `CLAUDE.md`, `rc`, `browser`, el arranque, la imagen, el compose) está en el repo
`~/projects/claude-server` (GitHub `Mydherin/claude-server`). **Los cambios se hacen siempre ahí, nunca en `/claude-server` ni a mano en la instancia**:
1. Edita el repo y pruébalo (`docker build -t claude-server:test image` y un contenedor desechable si toca el arranque).
2. Commit y push a `main`.
3. Desde `~/projects/claude-server`: `.prod/deploy --dry-run` (solo comprueba) y después `.prod/deploy`. Es local, ignorado
   por git; ver `.prod/deployment.md`. El host actualiza su clon, construye y recrea los contenedores que cambien.
   **Corta todas las sesiones**, también la tuya: avisa antes al usuario, mira con `rc status` si hay otras trabajando
   y no lo lances sin su visto bueno. Después, `docker logs claude-server-deploy`.

- `/etc`, `/usr`, `/var`, `/opt`, `/root`, `/home` y `/srv` son volúmenes: lo instalado sobrevive a la recreación. De la imagen solo llega siempre `/claude-server`.
- Por eso un paquete nuevo en el `Dockerfile` no llega a una instalación existente: lo que el servidor necesite se instala, si falta, en el arranque
  (`entrypoint` como root, `bootstrap` como usuario), como hace `browser install`.

## Docker del host

Tienes el daemon de Docker de la VM (`docker`, `docker compose`, sin `sudo`). Es **root en el host**: ahí corren unos 45 servicios del usuario.
- Las rutas de `-v` y de los compose son **del host**, no de este contenedor. Los ficheros del host se ven con un contenedor auxiliar: `docker run --rm -v /root/pihole:/s alpine cat /s/docker-compose.yml`.
- Convenciones del host: stacks en `/root/<stack>`, datos en `/mnt/primary-0/<stack>`. Traefik (red `proxy`, `certresolver=cloudflare`, middleware `intranet-firewall@docker`) publica `*.skypea.dev`. Los nombres locales se dan de alta en Pi-hole (contenedor `pihole`).
- Antes de parar, recrear o borrar contenedores, volúmenes o imágenes que no hayas creado tú, pregunta al usuario.
- El contenedor `claude-server` es donde corres tú: no lo toques salvo con `.prod/deploy`.

## Dónde está cada cosa

- Proyectos: `~/projects`, común a todas las cuentas y persistente.
- Logs de los servidores: `~/rc/logs/` (al pasar de 50 MB se vacían y sus últimos 10 MB quedan en `<log>.1`). Capturas del navegador: `~/rc/screenshots/`.
- Scripts del servidor: `/claude-server/bin/` (vienen de la imagen: se cambian en el repo, ver "Cambiar este servidor").

## Cuidado

- No reinicies el contenedor (para actualizarlo, `.prod/deploy`) ni hagas `rc restart` de tu propia ventana: cortarías tu propia sesión.
- No muestres tokens ni el contenido de `~/.claude-accounts/*/.credentials.json`.
