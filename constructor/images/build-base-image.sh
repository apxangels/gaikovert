#!/usr/bin/env bash
# Готовит golden qcow2-образ под роль arm/target (см. CLAUDE.md, Constructor →
# "Базовые образы (golden image)"). One-time ручной прогон НА САМОМ libvirt-хосте.
#
# Роли сейчас на разных дистрибутивах:
#   arm    — Debian 13 genericcloud (apt).    Нужен десктоп + VNC-сервер —
#            Guacamole подключается именно сюда, а generic cloud-образ headless.
#   target — Oracle Linux 10U1 KVM image (dnf). Десктоп/VNC не нужны — сюда
#            кандидат идёт с arm-машины по сети сессии, не через Guacamole.
#
# Без root: если нет /dev/kvm (вложенная виртуализация не проброшена
# гипервизором — см. CLAUDE.md) или вас не добавили в группу libvirt, скрипт
# сам переключается на --connect qemu:///session (пользовательский libvirt,
# NAT-сеть из коробки) и --virt-type qemu (программная эмуляция — на порядок
# медленнее, но для одноразовой сборки образа приемлемо). ISO со seed'ом
# собирается через xorriso (режим, совместимый с cloud-localds), если
# cloud-image-utils не установлен. Генерализация (machine-id/SSH host
# keys/cloud-init cache) — тоже без virt-sysprep: гостевая система чистит
# это сама в последнем runcmd перед выключением.
#
# Использование:
#   ./build-base-image.sh --role arm    --source /path/to/debian-13-genericcloud-amd64-*.qcow2 --output /path/base-arm.qcow2
#   ./build-base-image.sh --role target --source /path/to/OL10U1_x86_64-kvm-*.qcow2             --output /path/base-target.qcow2
#
# --source принимает локальный путь или http(s)-URL (скачается).
# --connect / --virt-type / --network можно переопределить явно, если нужно.

set -euo pipefail

ROLE=""
SOURCE=""
OUTPUT=""
DISK_SIZE="${DISK_SIZE:-20G}"
WAIT_ITERATIONS="${WAIT_ITERATIONS:-720}"  # 720*10с = 2ч — под software qemu (без KVM) мало не бывает
CONNECT_URI="${CONNECT_URI:-}"
VIRT_TYPE="${VIRT_TYPE:-}"
NETWORK_ARG="${NETWORK_ARG:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --role) ROLE="$2"; shift 2 ;;
    --source) SOURCE="$2"; shift 2 ;;
    --output) OUTPUT="$2"; shift 2 ;;
    --connect) CONNECT_URI="$2"; shift 2 ;;
    --virt-type) VIRT_TYPE="$2"; shift 2 ;;
    --network) NETWORK_ARG="$2"; shift 2 ;;
    *) echo "неизвестный аргумент: $1" >&2; exit 1 ;;
  esac
done

if [[ "$ROLE" != "arm" && "$ROLE" != "target" ]]; then
  echo "usage: $0 --role <arm|target> --source <path-or-url> --output <qcow2-path>" >&2
  exit 1
fi
: "${SOURCE:?--source обязателен}"
: "${OUTPUT:?--output обязателен}"

# ---- Автоопределение: есть ли реальный KVM, или едем на software qemu -----
if [[ -z "$CONNECT_URI" ]]; then
  if [[ -r /dev/kvm && -w /dev/kvm ]]; then
    CONNECT_URI="qemu:///system"
  else
    echo "==> /dev/kvm недоступен — использую qemu:///session (без root) + software qemu" >&2
    CONNECT_URI="qemu:///session"
  fi
fi
if [[ -z "$VIRT_TYPE" ]]; then
  [[ "$CONNECT_URI" == "qemu:///session" ]] && VIRT_TYPE="qemu" || VIRT_TYPE="kvm"
fi
if [[ -z "$NETWORK_ARG" ]]; then
  if [[ "$CONNECT_URI" == "qemu:///session" ]]; then
    NETWORK_ARG="user"   # user-mode NAT, работает без системного libvirt-network
  else
    NETWORK_ARG="network=${LIBVIRT_NETWORK:-default}"
  fi
fi
echo "==> connect=$CONNECT_URI virt-type=$VIRT_TYPE network=$NETWORK_ARG"
if [[ "$VIRT_TYPE" == "qemu" ]]; then
  echo "    ВНИМАНИЕ: без аппаратного ускорения установка пакетов может занять" >&2
  echo "    заметно дольше обычного (программная эмуляция CPU)." >&2
fi

WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT
WORK_IMAGE="$WORK_DIR/work.qcow2"
DOMAIN_NAME="gaikovert-build-$ROLE-$$"

echo "==> Источник образа: $SOURCE"
if [[ "$SOURCE" =~ ^https?:// ]]; then
  curl -L -o "$WORK_IMAGE" "$SOURCE"
else
  [[ -f "$SOURCE" ]] || { echo "файл не найден: $SOURCE" >&2; exit 1; }
  cp "$SOURCE" "$WORK_IMAGE"
fi

echo "==> Увеличиваю диск под пакеты/десктоп (до $DISK_SIZE)"
qemu-img resize "$WORK_IMAGE" "$DISK_SIZE"

# Самогенерализация — последний шаг runcmd перед power_state poweroff.
# Делает то же, что обычно virt-sysprep --operations machine-id,ssh-hostkeys,
# cloud-init, но без зависимости от libguestfs-tools (которого может не быть).
GENERALIZE_STEPS='
  - [ sh, -c, "truncate -s0 /etc/machine-id" ]
  - [ sh, -c, "rm -f /var/lib/dbus/machine-id" ]
  - [ sh, -c, "rm -f /etc/ssh/ssh_host_*" ]
  - [ cloud-init, clean, --logs ]'

# ВАЖНО: qemu-img resize выше увеличивает только виртуальный РАЗМЕР диска —
# партицию и файловую систему внутри гостя это не трогает. Без явного
# growpart+resize2fs root остаётся на исходных ~2.8G (как в самом образе) —
# проверено вживую: установка xfce4 (566 пакетов, ~1.9G) валится с
# "No space left on device" на этом самом месте. bootcmd выполняется до
# packages-модуля, поэтому делаем рост здесь, а не в runcmd.
# resize2fs (ext4, Debian) или xfs_growfs (XFS — обычный дефолт на
# Oracle Linux/RHEL-семье) — пробуем оба, безопасно падают друг на друга.
GROW_ROOTFS_BOOTCMD='
bootcmd:
  - [ sh, -c, "growpart /dev/vda 1 || true" ]
  - [ sh, -c, "resize2fs /dev/vda1 || xfs_growfs / || true" ]'

# ---------------------------------------------------------------------------
# cloud-init только для сборки образа (не для сессий — тот генерирует Panel).
# ---------------------------------------------------------------------------
if [[ "$ROLE" == "arm" ]]; then
  # "generic" — локальная osinfo-db здесь от 2022 года, не знает ни про
  # debian13, ни про Oracle Linux 10; generic всегда валиден и достаточен
  # для --import (мы не используем OS-specific дефолты инсталлятора).
  OS_VARIANT="generic"
  # XFCE — лёгкий, надёжно работает под VNC без GPU/композитора.
  # tigervnc-standalone-server + systemd-шаблон tigervncserver@.service —
  # штатный способ поднять VNC как системный сервис на Debian.
  # securitytypes=None — без VNC-пароля (см. CLAUDE.md: доступ уже закрыт
  # логином в Guacamole; порт 5900 не должен быть достижим снаружи сети сессии).
  cat > "$WORK_DIR/user-data" <<EOF
#cloud-config
$GROW_ROOTFS_BOOTCMD
package_update: true
packages:
  - xfce4
  - xfce4-terminal
  - firefox-esr
  - tigervnc-standalone-server
  - git
  - curl
  - openssh-client
  - docker.io
  - postgresql-client
  - tcpdump
  - telnet

users:
  - name: candidate
    groups: [docker]
    shell: /bin/bash
    lock_passwd: true

write_files:
  - path: /home/candidate/.vnc/config
    owner: candidate:candidate
    permissions: '0600'
    content: |
      geometry=1280x800
      securitytypes=None
  - path: /home/candidate/.vnc/xstartup
    owner: candidate:candidate
    permissions: '0755'
    content: |
      #!/bin/sh
      startxfce4 &
  - path: /etc/tigervnc/vncserver.users
    content: |
      :0=candidate

runcmd:
  - [ systemctl, enable, "tigervncserver@:0.service" ]
  - [ systemctl, disable, docker ]$GENERALIZE_STEPS
power_state:
  mode: poweroff
  timeout: 30
  condition: true
EOF
else
  OS_VARIANT="generic"  # локальная osinfo-db не знает Oracle Linux вообще
  # (проверено: `virt-install --osinfo list` не находит ни одной записи
  # "oracle"); generic достаточен для --import.
  cat > "$WORK_DIR/user-data" <<EOF
#cloud-config
$GROW_ROOTFS_BOOTCMD
package_update: true
packages:
  - docker-ce
  - nginx
  - postgresql-server
  - firewalld
runcmd:
  # Пакеты ставим, но НЕ включаем — вкл./конфигурация/fault — задача
  # сессионного cloud-init из Panel (конкретный сценарий решает, что нужно).
  - [ systemctl, disable, docker ]
  - [ systemctl, disable, nginx ]
  - [ systemctl, disable, firewalld ]$GENERALIZE_STEPS
power_state:
  mode: poweroff
  timeout: 30
  condition: true
EOF
fi

cat > "$WORK_DIR/meta-data" <<EOF
instance-id: $DOMAIN_NAME
local-hostname: $DOMAIN_NAME
EOF

echo "==> Генерирую seed ISO"
if command -v cloud-localds >/dev/null; then
  cloud-localds "$WORK_DIR/seed.iso" "$WORK_DIR/user-data" "$WORK_DIR/meta-data"
elif command -v xorriso >/dev/null; then
  xorriso -as genisoimage -output "$WORK_DIR/seed.iso" -volid cidata -joliet -rock \
    "$WORK_DIR/user-data" "$WORK_DIR/meta-data"
else
  echo "нужен cloud-localds (cloud-image-utils) или xorriso — ни то, ни другое не найдено" >&2
  exit 1
fi

echo "==> Поднимаю временную VM для установки пакетов (роль: $ROLE, os-variant: $OS_VARIANT)"
virt-install \
  --connect "$CONNECT_URI" \
  --virt-type "$VIRT_TYPE" \
  --name "$DOMAIN_NAME" \
  --memory 2048 --vcpus 2 \
  --disk path="$WORK_IMAGE",format=qcow2,bus=virtio \
  --disk path="$WORK_DIR/seed.iso",device=cdrom,bus=sata \
  --network "$NETWORK_ARG",model=virtio \
  --os-variant "$OS_VARIANT" \
  --import \
  --graphics none \
  --noautoconsole

echo "==> Жду завершения cloud-init и выключения VM (package_update/install по сети — минуты,"
echo "    на software qemu (без KVM) установка полного XFCE+Xorg — проверено вживую —"
echo "    занимает существенно больше часа; таймаут ниже — $((WAIT_ITERATIONS * 10 / 60)) мин)"
echo "    Проверьте вручную при необходимости: virsh --connect $CONNECT_URI console $DOMAIN_NAME"
echo "    или смотрите /var/log/cloud-init-output.log внутри гостя."
for _ in $(seq 1 "$WAIT_ITERATIONS"); do
  if ! virsh --connect "$CONNECT_URI" domstate "$DOMAIN_NAME" 2>/dev/null | grep -q running; then
    break
  fi
  sleep 10
done
virsh --connect "$CONNECT_URI" destroy "$DOMAIN_NAME" 2>/dev/null || true
virsh --connect "$CONNECT_URI" undefine "$DOMAIN_NAME" 2>/dev/null || true

echo "==> Сохраняю итоговый base-образ в $OUTPUT"
mv "$WORK_IMAGE" "$OUTPUT"

VAR_NAME="LIBVIRT_BASE_IMAGE_$(echo "$ROLE" | tr '[:lower:]' '[:upper:]')"
echo "Готово: $OUTPUT — укажите этот путь в $VAR_NAME"
if [[ "$ROLE" == "arm" ]]; then
  echo "Проверьте вручную перед использованием: подключение по VNC на порт 5900"
  echo "(например, через virsh vncdisplay на тестовом клоне) — XFCE+TigerVNC"
  echo "здесь не было проверено живьём (нет /dev/kvm в окружении, где это писалось)."
fi
