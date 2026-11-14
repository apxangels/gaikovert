# Golden image: ручная сборка (без build-base-image.sh)

Альтернатива скрипту — то же самое (XFCE + TigerVNC на arm, без desktop на
target), но руками через SSH, если не хочется автоматизации через
virt-install/cloud-init. guacd/webapp остаются **снаружи** VM — как уже
подняты в `docker-compose.yml`; внутрь VM ставится только сервер удалённого
рабочего стола, к которому guacd будет подключаться по сети.

Debian genericcloud-образ без cloud-init-датасорса не даёт залогиниться (у
root нет пароля) — поэтому даже для "ручного" пути нужен минимальный
seed-ISO только для первого доступа по SSH, дальше всё руками.

## 1. Минимальный доступ для первого логина

```bash
cat > user-data <<'EOF'
#cloud-config
users:
  - name: debian
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - ssh-ed25519 AAAA...   # ваш публичный ключ
EOF
cat > meta-data <<'EOF'
instance-id: debian-arm-build
local-hostname: debian-arm-build
EOF
cloud-localds seed.iso user-data meta-data
```

## 2. Загрузить образ как временную VM

```bash
virt-install \
  --name debian-arm-build \
  --memory 2048 --vcpus 2 \
  --disk path=/path/debian-13-genericcloud-amd64-20261001-2618.qcow2,format=qcow2,bus=virtio \
  --disk path=seed.iso,device=cdrom,bus=sata \
  --network network=default,model=virtio \
  --os-variant debian13 \
  --import \
  --graphics none --noautoconsole

virsh domifaddr debian-arm-build   # узнать IP
ssh debian@<ip>
```

## 3. Внутри VM — поставить XFCE + TigerVNC

```bash
sudo apt update
sudo apt install -y xfce4 xfce4-terminal firefox-esr tigervnc-standalone-server \
    git curl openssh-client docker.io postgresql-client tcpdump telnet
```

## 4. Пользователь, под которым будет жить VNC-сессия

```bash
sudo useradd -m -s /bin/bash -G docker candidate
sudo mkdir -p /home/candidate/.vnc

sudo tee /home/candidate/.vnc/config > /dev/null <<'EOF'
geometry=1280x800
securitytypes=None
EOF

sudo tee /home/candidate/.vnc/xstartup > /dev/null <<'EOF'
#!/bin/sh
startxfce4 &
EOF
sudo chmod +x /home/candidate/.vnc/xstartup
sudo chown -R candidate:candidate /home/candidate/.vnc
```

`securitytypes=None` — без VNC-пароля. Приемлемо для MVP: доступ уже закрыт
логином в Guacamole (scoped-пользователь, см. `constructor/README.md`), но
порт 5900 не должен быть достижим снаружи сети сессии (см. CLAUDE.md, "Вне
рамок MVP" — изоляция сети сессии).

## 5. Автозапуск VNC как системный сервис

```bash
echo ":0=candidate" | sudo tee /etc/tigervnc/vncserver.users
sudo systemctl enable tigervncserver@:0.service
sudo systemctl start tigervncserver@:0.service
sudo ss -tlnp | grep 5900   # должен слушать
```

## 6. Проверить вживую

С хоста (или любой машины с доступом к сети VM) — любым VNC-клиентом
(`vncviewer`/Remmina) на `<ip VM>:5900`. Если показывает XFCE-десктоп —
всё настроено верно, можно выключать.

## 7. Выключить и зафиксировать образ

```bash
sudo poweroff
```

Файл `debian-13-genericcloud-amd64-20261001-2618.qcow2` — уже тот самый
golden image, правили его in-place. Осталось сгенерализовать:

```bash
virt-sysprep -a /path/debian-13-genericcloud-amd64-20261001-2618.qcow2 \
  --operations machine-id,ssh-hostkeys,cloud-init,bash-history,logfiles
```

(пользователя `debian`, созданного для первого логина, можно оставить —
не критично для MVP, но при желании почистить — операция `user-account`
у `virt-sysprep` удаляет все учётки кроме указанных в `--keep-user-accounts`).

Готовый файл — укажите путь в `LIBVIRT_BASE_IMAGE_ARM`.

## Oracle Linux (target) — без desktop

Туда кандидат подключается по SSH с arm-машины, Guacamole к target не ходит
напрямую — десктоп/VNC не нужны. Нужны только пакеты сервисов (docker,
nginx, postgresql, firewalld) и работающий SSH — см. блок `target` в
`build-base-image.sh`, то же самое можно повторить руками через `dnf install`.
