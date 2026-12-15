# claude-server: Claude Code always on, driven from the Claude apps through Remote Control.
#
# This image only seeds the system. /etc, /usr, /var, /opt, /root, /home and /srv are
# persistent volumes filled from it on first start, so whatever is installed or configured
# afterwards (apt, sudo, /etc, ...) survives rebuilds. Only /claude-server (these scripts
# and a static tini) comes from the image on every start.
FROM ubuntu:26.04

ARG USERNAME=mydherin
ARG UID=1000
ARG GID=1000

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8

RUN apt-get update && apt-get install -y --no-install-recommends \
      tini sudo tmux procps ca-certificates curl wget gnupg tar xz-utils unzip zstd \
      git git-lfs gh jq ripgrep fd-find less vim-tiny nano openssh-client tzdata locales \
      build-essential pkg-config python3 python3-venv python3-pip \
      fonts-liberation fonts-noto-color-emoji fonts-noto-cjk \
 && curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
 && apt-get install -y --no-install-recommends /tmp/chrome.deb \
 && rm -rf /tmp/chrome.deb /var/lib/apt/lists/* \
 && ln -s "$(command -v fdfind)" /usr/local/bin/fd

# The ubuntu image ships user `ubuntu` with UID 1000: replace it with ours, with sudo.
RUN userdel -r ubuntu 2>/dev/null || true \
 && groupadd -g "${GID}" "${USERNAME}" \
 && useradd -m -u "${UID}" -g "${GID}" -s /bin/bash "${USERNAME}" \
 && passwd -l "${USERNAME}" \
 && echo "${USERNAME} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/claude-server \
 && chmod 440 /etc/sudoers.d/claude-server \
 && echo 'case ":$PATH:" in *:/claude-server/bin:*) ;; *) PATH="/claude-server/bin:$PATH" ;; esac' \
      > /etc/profile.d/claude-server.sh

COPY CLAUDE.md /claude-server/CLAUDE.md
COPY bin/ /claude-server/bin/
RUN cp "$(command -v tini-static || command -v tini)" /claude-server/bin/tini && chmod 755 /claude-server/bin/* \
 && /claude-server/bin/install-docker-cli

ENV CS_USER=${USERNAME}
ENTRYPOINT ["/claude-server/bin/tini", "--", "/claude-server/bin/entrypoint"]
