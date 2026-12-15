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
| Probar algo en un navegador | MCP `playwright` (Chrome sin ventana). Para enseñar el resultado, haz una captura (`browser_take_screenshot`) |
| Instalar paquetes del sistema | `sudo apt-get install …`: todo el sistema (/etc, /usr, /var, /opt, /home…) es persistente |
| Herramientas de desarrollo | `mise use -g <herramienta>@<versión>` |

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
