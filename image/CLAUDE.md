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

## Navegador

Hay **un solo navegador**: el Chromium **visible** del servicio `claude-browser`. El usuario lo ve y lo usa en directo desde su visor web.
En este contenedor no hay Chrome ni MCP de navegador. Se maneja con el comando **`browser`** (`playwright-core` por CDP):
cada llamada se conecta, hace una cosa y sale, sin dejar procesos vivos. Úsalo tanto para enseñar algo al usuario como para pruebas automáticas.

```bash
browser open https://ejemplo.com   # pestaña nueva, que pasa a ser la actual de esta sesión
browser snapshot                   # árbol de accesibilidad con referencias [ref=e12]: mejor que una captura
browser click e12                  # o fill e7 "texto", select, hover, press Enter, type "…"
browser shot                       # captura en ~/rc/screenshots/
browser js prueba.mjs              # cualquier otra cosa: código con page, context, browser (Playwright)
browser close                      # al terminar, cierra tus pestañas
```

`browser help` lista todos los comandos. Las referencias `eN` salen del último snapshot: si la página cambia, vuelve a sacarlo.

- Si el usuario quiere verlo, dale la URL del visor:
  `docker inspect claude-browser --format '{{index .Config.Labels "claude-server.browser-url"}}'`.
- Es **una sola pantalla para todas las sesiones**: trabaja siempre en tus propias pestañas (`browser open`) y no cierres las del usuario ni las de otras sesiones.
- El navegador visible no ve los ficheros de este contenedor, y su `localhost` es el suyo. Para abrir un fichero local o una app en desarrollo,
  sírvela aquí en `0.0.0.0:<puerto>` (`python3 -m http.server <puerto>` o el servidor de desarrollo) y abre `http://claude-server:<puerto>`.
- Si `claude-browser` falla, comprueba `docker ps --filter name=claude-browser`: son los servicios `claude-browser` y `claude-browser-cdp` del stack.
- Para publicar el visor con otro dominio o proxy: un `compose.override.yaml` en la carpeta del stack en el host
  (`docker inspect claude-server --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'`), más `CS_BROWSER_URL` en su `.env`.
  Luego `docker compose up -d claude-browser claude-browser-cdp`, nunca sobre `claude-server`.

## Docker del host

Tienes el daemon de Docker de la VM (`docker`, `docker compose`, sin `sudo`). Es **root en el host**: ahí corren unos 45 servicios del usuario.
- Las rutas de `-v` y de los compose son **del host**, no de este contenedor. Los ficheros del host se ven con un contenedor auxiliar: `docker run --rm -v /root/pihole:/s alpine cat /s/docker-compose.yml`.
- Convenciones del host: stacks en `/root/<stack>`, datos en `/mnt/primary-0/<stack>`. Traefik (red `proxy`, `certresolver=cloudflare`, middleware `intranet-firewall@docker`) publica `*.skypea.dev`. Los nombres locales se dan de alta en Pi-hole (contenedor `pihole`).
- Antes de parar, recrear o borrar contenedores, volúmenes o imágenes que no hayas creado tú, pregunta al usuario.
- Nunca toques el contenedor `claude-server`: es donde corres tú.

## Dónde está cada cosa

- Proyectos: `~/projects`, común a todas las cuentas y persistente.
- Logs de los servidores: `~/rc/logs/`. Capturas del navegador: `~/rc/screenshots/`.
- Scripts del servidor: `/claude-server/bin/` (vienen de la imagen, se pisan al reconstruir; el código está en el repo `claude-server`).

## Cuidado

- No reinicies el contenedor ni hagas `rc restart` de tu propia ventana: cortarías tu propia sesión.
- No muestres tokens ni el contenido de `~/.claude-accounts/*/.credentials.json`.
