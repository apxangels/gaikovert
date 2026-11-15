# Чтение README и оценка дальнейших шагов

**Session ID:** ses_e2589542effeLEw6GJV2UXnM21
**Created:** 11/14/2026, 2:29:32 PM
**Updated:** 11/14/2026, 4:31:00 PM

---

## User

Прочитай CLAUDE.md и остальные README.md в проекте. Оцени что делать дальше

---

## Assistant

**Tool: glob**

**Tool: glob**

---

## Assistant

**Tool: read**

**Tool: read**

**Tool: read**

**Tool: read**

**Tool: read**

**Tool: read**

---

## Assistant

**Tool: bash**

**Tool: bash**

**Tool: bash**

---

## Assistant

**Tool: bash**

**Tool: read**

**Tool: read**

**Tool: read**

**Tool: read**

---

## Assistant

**Tool: read**

**Tool: read**

**Tool: read**

---

## User

Вот CLAUDE.md # gaikovert

Проект для создания рабочих столов с имитацией дебага для собеседований.
Кандидату выдаётся страница в браузере с удалённым рабочим столом (АРМ), на котором
заранее воспроизведена рабочая, но неисправная инфраструктура (контейнеры, сервисы,
сеть). Кандидат должен самостоятельно продебажить и найти причину проблемы — как
live coding, только live debugging.

Сервис состоит из нескольких микросервисов в Docker и управляется docker-compose:
1. Front - сервер, который предоставляет фронтенд для соискателя, которого собеседуют
2. Panel - backend API для администратора/интервьюера (сценарии, библиотека шаблонов, сессии)
3. PanelUI - SPA-фронтенд, который ходит в Panel API и даёт интервьюеру интерфейс
4. Constructor - сервер API, который принимает запросы с Panel и формирует машину
5. DB - сервер SQL, в котором хранится информация о сценариях, и проч настройки

## Целевая платформа

Сессия состоит из **двух ролей VM**, разворачиваемых Constructor-ом рядом друг с
другом на одном libvirt/KVM хосте и соединённых общей приватной сетью сессии —
это не вложенная виртуализация, а sibling VM:

1. **Машина-АРМ (workstation VM)** — то, к чему подключается кандидат через Front
   (Guacamole, VNC). Поэтому, в отличие от target, тут нужен настоящий
   десктоп-окружение + VNC-сервер (см. "Базовые образы" ниже — generic cloud-образ
   сам по себе headless, этого нет из коробки), плюс браузер, терминал, текстовый
   редактор и базовые CLI-утилиты (git, curl, ssh, docker CLI, psql/mysql client,
   tcpdump, telnet и т.п.). Сама по себе не содержит баг сценария — одна и та же
   (или небольшой набор) конфигурация переиспользуется между разными сценариями.
   Базовый образ: **Debian 13 (genericcloud)**.
2. **Сломанная машина(ы) (target VM)** — отдельная VM (или несколько, для
   микросервисных сценариев), куда разворачивается сервисная часть сценария
   (docker/nginx/db/мониторинг) и применяется "fault". Кандидат добирается до неё
   с машины-АРМ по сети сессии (SSH и т.п.) — так же, как добирался бы до реального
   сервера в инфраструктуре; Guacamole/VNC сюда не подключается напрямую, десктоп
   не нужен. Базовый образ: **Oracle Linux 10U1 (KVM cloud image)**.

Сеть сессии изолирует пару АРМ+target(ы) от хоста и от других параллельных сессий,
но даёт АРМ-машине доступ ко всем target-машинам этой сессии.

ОС — **Linux**, но дистрибутив ролей разный (см. выше: Debian для АРМ, Oracle Linux
для target) — это осознанный выбор, не ошибка. Windows не рассматривается для MVP.

## Сценарии (домены дебага)

MVP ориентирован на **DevOps / микросервисный дебаг**, а не на дебаг прикладного кода.
Типичный стек, который разворачивается на target-машине(ах): Docker, nginx, БД,
мониторинг (Prometheus/Grafana или аналог), firewalld/iptables, systemd-сервисы.

Пример сценария: на target-машине поднят Docker-контейнер с приложением, но до него
нет сетевого доступа с машины-АРМ — потому что в firewalld на target-машине закрыт
нужный порт. Кандидат должен это обнаружить и исправить.

Сценарии такого типа описываются в YAML и должны включать (черновик полей,
дорабатывать по мере появления первых сценариев). Сервисы и machine_config
ссылаются на шаблоны из библиотеки (см. раздел ниже) с точечными правками
конкретно под сценарий:
```yaml
id: docker-firewalld-block
title: "Недоступен сервис в контейнере"
arm_machine_config: arm-default     # шаблон конфигурации рабочего стола кандидата, как правило общий для всех сценариев
target_machines:
  - name: app-server
    machine_config: oraclelinux9-base   # шаблон machine config из библиотеки
    services:                           # сервисы из библиотеки + правки конкретно под этот сценарий
      - template: nginx-basic
        override: {...}                 # напр. изменённый конфиг nginx
      - template: docker-generic
        override: {image: myapp:latest, ports: [8080]}
    fault:                          # то, что намеренно ломается перед стартом сессии
      type: firewalld-block-port
      params: {port: 8080}
  # можно добавить ещё target_machines для сценариев с несколькими взаимодействующими сервисами
briefing_for_interviewer:           # что интервьюер видит в Panel для оценки хода решения
  root_cause: "Порт 8080 закрыт в firewalld на app-server"
  expected_steps: ["проверить доступность порта с АРМ", "systemctl status firewalld", "firewall-cmd --list-ports", ...]
```

## Библиотека шаблонов

Авторинг в Panel построен на переиспользуемых шаблонах, которые редактируются
точечно под конкретный сценарий, а не создаются с нуля каждый раз:

- **Библиотека сервисов.** Есть набор уже существующих сервисов (nginx, docker,
  postgres, prometheus и т.п.), который можно расширять новыми. У каждого сервиса
  есть базовый шаблон конфигурации, сохранённый в библиотеке. При создании
  сценария автор выбирает нужные сервисы из библиотеки и редактирует их под
  конкретную задачу (например, берёт базовый шаблон nginx и правит конфиг перед
  запуском сценария) — правка остаётся частью сценария и не меняет сам шаблон
  в библиотеке.
- **Библиотека машинных конфигураций.** Та же модель для cloud-init: есть базовые
  шаблоны машин — отдельно для роли АРМ, отдельно для роли target — которые
  редактируются перед сохранением/запуском конкретного сценария.

## Front

Веб-приложение, которое предоставляет сервис удалённого рабочего стола в браузере
(HTML5-клиент до машины-АРМ). Транспорт — **Apache Guacamole** (клиентless
HTML5-гейтвей до RDP/VNC/SSH без плагинов в браузере) — решено.

## Panel

Ядро проекта — backend API (реализован как FastAPI-сервис, см. `panel/`). Хранит и
отдаёт библиотеку шаблонов и сценарии, составляет запрос на создание машины для
реализации сценария и посылает в Constructor. UI у Panel нет — его предоставляет
отдельный сервис PanelUI, обращаясь к Panel как к REST API. Panel закрывает:
1. Список доступных сценариев (карточки) и CRUD над ними.
2. Создание/редактирование сценария: ссылки на сервисы и машины из библиотеки
   шаблонов (см. "Библиотека шаблонов" выше) + точечные переопределения под
   конкретную задачу.
3. CRUD библиотеки machine-конфигураций (cloud-init), отдельно для ролей АРМ/target.
4. CRUD библиотеки сервисов.
5. Запуск сценария (`POST /scenarios/{id}/sessions`): Panel собирает финальный
   cloud-init каждой машины (шаблон + override + сервисы + fault — см.
   `panel/cloud_init.py`) и вызывает Constructor `POST /sessions`. Результат
   (candidate/interviewer креды, PIN) сохраняется в `scenario_sessions`.
   Список предыдущих запусков — `GET /scenarios/{id}/sessions`.
6. `POST /pin-redeem` (без авторизации) — обменивает PIN кандидата на его
   Guacamole-креды, см. "Guacamole и PIN-код для кандидата". Live-наблюдение
   интервьюера — те же креды, но interviewer-роли, отдаются через
   `GET /sessions/{id}` (только интервьюеру, в PanelUI).

## PanelUI

SPA (React + TypeScript + Vite, см. `panel-ui/`), фронтенд для интервьюера/админа —
именно он закрывает UI-требования, раньше описанные прямо в Panel:
1. Список сценариев карточками, создание нового сценария (выбор сервисов/машин
   из библиотеки + редактирование override перед сохранением — см. "Библиотека
   шаблонов").
2. Библиотека шаблонов: список и CRUD сервисов и machine-конфигураций карточками.
3. Запуск сценария и просмотр истории запусков.
4. Live-наблюдение за сессией кандидата: когда у сессии появится `spectator_url` —
   показывает его (read-only экран кандидата) вместе с брифом по сценарию (root
   cause, ожидаемые шаги); пока Constructor не подключён — явно показывает, что
   сессия ожидает Constructor, вместо того чтобы притворяться рабочей.

Ходит в Panel API напрямую из браузера (Panel отдаёт CORS для dev). В docker-compose
собирается как статика (nginx), адрес Panel API задаётся на этапе сборки.

## Constructor

Backend-сервис (FastAPI, см. `constructor/`). Принимает от Panel готовую
конфигурацию сессии (cloud-init каждой машины уже содержит провиженинг
сервисов и fault — отдельного шага "развернуть сервисы" в Constructor нет,
это часть cloud-init), создаёт машины и регистрирует доступ к ним в Guacamole:

1. **Создание машин** — через абстракцию `VMDriver`:
   - `LibvirtDriver` — на базе **libvirt/KVM**, написан по документации
     libvirt-python (клонирует базовый qcow2-образ под роль, генерирует
     NoCloud seed ISO из cloud-init, определяет и стартует domain, ждёт IP по
     DHCP-lease). **Не исполнялся и не тестировался** ни разу — в рабочем
     окружении этого проекта нет `/dev/kvm`. Нужен реальный libvirt-хост для
     первой проверки.
   - `MockDriver` — реально работает (используется по умолчанию в этом
     окружении): не создаёт VM, возвращает фиктивный handle на
     `MOCK_VM_HOST`. Этим проверен весь остальной путь Constructor →
     Guacamole без реальной VM за VNC.
2. **Сеть сессии, снапшоты, параллельность** — см. "Вне рамок MVP": в этой
   итерации Constructor создаёт/удаляет машины по требованию, без снапшотов
   и без изоляции сети между сессиями (обе задачи явно отложены).
3. **Регистрация в Guacamole** — через `GuacamoleClient` (REST API Guacamole).
   Механика **проверена вручную** на реальном Guacamole 1.5.5 (docker-compose
   `guacamole`+`guacd`+`guacamole-db`) перед тем, как написан код:
   - Sharing profiles (готовые share-ссылки) **не подходят** — Guacamole
     выдаёт share-ссылку только для уже активного (кем-то открытого)
     подключения, а кандидат подключается первым — активного подключения
     ещё нет.
   - Вместо этого на каждую роль просмотра — **отдельный connection** (у VNC
     есть нативный параметр `read-only`, поэтому интервьюерская роль — просто
     второй connection с этим параметром на тот же host:port) + **отдельный
     scoped-пользователь** с READ-правом ровно на свой connection. Проверено:
     такой пользователь логинится сразу и видит ровно один свой connection.
   - На каждую сессию создаются 2 connection + 2 пользователя (candidate,
     interviewer), оба смотрят на машину-АРМ (туда подключается Front).
     `DELETE /sessions/{id}` подчищает оба connection и обоих пользователей.

### Базовые образы (golden image)

Ставить ОС из ISO-инсталлятора при каждом запуске сессии — неприемлемо долго.
`LibvirtDriver` поэтому рассчитан на готовые base-образы
(`LIBVIRT_BASE_IMAGE_ARM`/`LIBVIRT_BASE_IMAGE_TARGET`), которые клонируются
copy-on-write (`qemu-img create -b base.qcow2`, секунды, не минуты) — но сам
base-образ надо подготовить заранее, один раз, вручную на libvirt-хосте,
отдельно для каждой роли (они на разных дистрибутивах):

- **АРМ**: `debian-13-genericcloud-amd64-*.qcow2` — уже скачан, лежит на
  libvirt-хосте. Нужно доустановить: desktop-окружение (XFCE — лёгкий, надёжно
  работает под VNC) + VNC-сервер (TigerVNC), автозапуск сервером на 5900 (см.
  ниже — generic cloud-образ headless, этого нет из коробки), плюс
  браузер/терминал/редактор/CLI-утилиты из "Целевая платформа".
- **Target**: `OL10U1_x86_64-kvm-*.qcow2` — уже скачан. Нужно доустановить
  весь текущий каталог сервисов из "Библиотеки шаблонов" (docker, nginx,
  postgresql, firewalld, …) + SSH-доступ. Десктоп/VNC не нужны — на target
  Guacamole не подключается, кандидат идёт туда с АРМ по сети сессии.

Общий процесс (оба образа):
1. Прогнать образ через `constructor/images/build-base-image.sh` (поддерживает
   и apt (Debian/arm), и dnf (Oracle Linux/target) — см. флаг `--source`).
   Пакеты ставятся через временный cloud-init, сервисы НЕ включаются —
   включение/конфигурация — задача сессионного cloud-init из Panel.
2. **"Генерализовать" перед сохранением** — `virt-sysprep`: machine-id, SSH
   host keys, `cloud-init clean`, чтобы клоны не рождались с одинаковым
   machine-id.
3. Получившиеся qcow2 — это и есть `base-arm.qcow2`/`base-target.qcow2`,
   указать пути в `LIBVIRT_BASE_IMAGE_ARM`/`LIBVIRT_BASE_IMAGE_TARGET`.

**VNC без пароля на АРМ-образе.** `GuacamoleClient.create_connection` сейчас не
передаёт VNC-пароль (см. Constructor выше) — значит, VNC-сервер на АРМ должен
слушать без аутентификации на уровне VNC-протокола. Это приемлемо для MVP,
поскольку доступ уже закрыт логином в Guacamole (scoped-пользователь),
но сам VNC-порт должен быть недостижим снаружи сети сессии — это зависит от
"изоляции сети сессии", которая пока в "Вне рамок MVP". Если до её реализации
АРМ-машины окажутся сетевидимы друг другу — нужно либо делать это раньше, либо
добавить VNC-пароль (Constructor должен будет передавать его в
`create_connection`, а cloud-init АРМ — настраивать тот же пароль на VNC-сервере).

Это отдельный one-time пайплайн на самом libvirt-хосте, не часть Panel/
Constructor. Не выполнялся в этом окружении (нет `/dev/kvm`) — черновик
автоматизации см. `constructor/images/build-base-image.sh`.

API: `POST /sessions` (создать), `GET /sessions/{id}` (отладочный статус),
`DELETE /sessions/{id}` (снести). Состояние сессий — **in-memory** внутри
Constructor, не переживает его перезапуск (осознанное ограничение MVP).

## Guacamole и PIN-код для кандидата

Front не работает с Guacamole напрямую — он знает только короткий **PIN**.
Весь обмен:

1. Candidate/interviewer креды (`username`/`password`/`connection_identifier`),
   которые вернул Constructor, Panel сохраняет в `ScenarioSession`.
2. Panel генерирует короткий numeric PIN, мапит его на candidate-креды, отдаёт
   публичный (без авторизации) эндпоинт обмена PIN → креды/URL.
3. Front: единственный экран — поле «введите PIN» → запрос в Panel → получает
   данные для подключения → логинится в Guacamole (`POST /api/tokens` с
   выданными username/password) → открывает web-клиент Guacamole на нужный
   connection (iframe).
   **Не проверено живым браузером**: сам трюк с подстановкой полученного
   authToken в URL Guacamole-клиента, чтобы пропустить экран логина
   Guacamole внутри iframe — проверить при реализации Front.
4. Для интервьюера (в PanelUI) — тот же механизм, но с interviewer-кредами
   (read-only connection); это и есть `spectator_url` из раздела Panel, только
   теперь это пара credentials, а не готовый URL.

Guacamole поднимается как есть в docker-compose (`guacamole` + `guacd` +
`guacamole-db`, своя Postgres-схема, отдельная от `gaikovert`), без кастомизации.

## DB

Минимально необходимая БД в docker. Хранит: сценарии (YAML), конфигурации машин
(cloud-init, отдельно для АРМ и для target), историю/состояние сессий.

## Вне рамок MVP (сознательно отложено)

- **Жизненный цикл сессии.** Таймлимит на сессию, что происходит с VM после
  завершения (снапшот удаляется/архивируется), поведение при обрыве связи кандидата —
  не делаем в MVP.
- **Параллельность.** Сколько одновременных сессий (каждая — минимум 2 VM: АРМ +
  target) должен держать один libvirt-хост, пул хостов/шардирование Constructor —
  не делаем в MVP, предполагается один хост и сессии без спец. масштабирования.
- **Запись сессии.** Не нужна в MVP — оценка идёт вживую интервьюером, запись для
  последующего review не требуется.
- **Изоляция сети сессии и снапшоты машин.** Constructor пока не создаёт отдельную
  приватную сеть на сессию и не снимает/переиспользует снапшоты готовых машин —
  создаёт/удаляет машины по требованию напрямую через `VMDriver`.
- **Front.** Единственный нереализованный компонент: PIN → `POST /pin-redeem`
  в Panel → логин в Guacamole → iframe на web-клиент. Panel → Constructor (с
  той стороны) реализован и проверен (мок VM + настоящий Guacamole).
- **PanelUI под новую модель сессии.** Экран сценария всё ещё рассчитан на
  старое поле `spectator_url` — не показывает `candidate_pin`/интервьюерские
  креды, которые теперь реально возвращает `launch_scenario`.

---

## Assistant

**Tool: todowrite**

---

## Assistant

**Tool: glob**

**Tool: glob**

---

## Assistant

**Tool: read**

**Tool: read**

**Tool: read**

---

## Assistant

**Tool: read**

**Tool: glob**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: read**

**Tool: read**

**Tool: read**

---

## Assistant

**Tool: todowrite**

---

## Assistant

Вот оценка ситуации после прочтения всех документов и кода.

### Что уже сделано (незакоммиченные изменения)
В рабочей директории лежит почти готовая интеграция **Panel → Constructor → Guacamole**:
- `panel/routers/sessions.py` — теперь реально вызывает Constructor `POST /sessions`, собирает cloud-init через новый `panel/cloud_init.py`, генерирует PIN и сохраняет креды в БД.
- `panel/schemas.py`, `panel/db/models.py`, `db/init/04_sessions.sql` — обновлены под новые поля сессии (`candidate_pin`, `candidate_username`, `interviewer_*` и т.д.).
- `docker-compose.yml` — включает сервисы `guacamole`, `guacd`, `guacamole-db` и `constructor` с корректными переменными окружения.
- `constructor/server.py` и драйверы — реализован MockDriver + настоящий GuacamoleClient.

### Что не сделано (по CLAUDE.md «Вне рамок MVP»)
Осталось **два блокера** до полноценного MVP:

1. **PanelUI устарел** — тип `ScenarioSession` и `ScenarioDetailPage` всё ещё ориентированы на старое поле `spectator_url`. Нужно:
   - Добавить в `types.ts` поля `candidate_pin`, `candidate_*`, `interviewer_*`.
   - Переделать `ScenarioDetailPage`: показывать PIN кандидата и кнопку «Наблюдать» с interviewer-кредами (auto-login в Guacamole) вместо `spectator_url`.

2. **Front не существует** — нет даже директории `front/`. Нужен минимальный SPA (можно на чистом HTML+JS или React):
   - Поле ввода PIN → `POST /pin-redeem` → получение кредов → `POST /api/tokens` в Guacamole → редирект/iframe на `/#/client/{connection_identifier}?token={authToken}`.

### Рекомендация
**Сначала закоммитить текущие изменения** — они представляют собой работающий промежуточный результат (MockDriver + Guacamole проверены). Потом можно параллельно или последовательно доделать PanelUI и Front.

CLAUDE.md я сохранил в корень, но обратите внимание: он прописан в `.gitignore`, поэтому не попадёт в git, если вы не уберёте эту строку.

Если хотите — могу прямо сейчас:
- закоммитить текущие изменения,
- обновить PanelUI под новые поля сессии,
- создать заготовку Front'а.

---

## User

Я закоммитил, можно продолжать. А в итоге как будет появляться машина?

---

## Assistant

Полный путь от нажатия кнопки до рабочего стола кандидата:

```
PanelUI "Запустить"
  ↓ POST /scenarios/{id}/sessions
Panel (routers/sessions.py)
  ├── cloud_init.py собирает финальный cloud-init для АРМ (шаблон + override)
  └── и для каждой target-машины (шаблон + override + сервисы + fault)
  ↓ POST /sessions {session_id, arm_machine, target_machines[]}
Constructor (server.py)
  ├── VMDriver.create_machine("arm")  → handle с IP
  ├── VMDriver.create_machine("target") → handle с IP  (для каждой target)
  ├── GuacamoleClient.create_connection(candidate, arm_ip:5900, read_only=false)
  ├── GuacamoleClient.create_connection(interviewer, arm_ip:5900, read_only=true)
  ├── GuacamoleClient.create_scoped_user(candidate)  → password
  └── GuacamoleClient.create_scoped_user(interviewer) → password
  ↓ {candidate: {username,password,connection_id}, interviewer: {...}}
Panel сохраняет креды в БД, генерирует 6-значный PIN
  ↓ ScenarioSessionOut
PanelUI показывает PIN интервьюеру
  ↓ (устно / в чат)
Кандидат вводит PIN во Front
  ↓ POST /pin-redeem
Front получает guacamole_base_url + username + password + connection_identifier
  ↓ POST /api/tokens (в Guacamole)
Front получает authToken
  ↓ iframe на /#/client/{connection_id}?token={authToken}
Guacamole (через guacd) → VNC на АРМ-машину
Кандидат видит рабочий стол (XFCE)
```

Target-машины в этом потоке **не видит Guacamole напрямую** — кандидат добирается до них с АРМ по SSH/сети сессии (как до реального сервера).

MockDriver сейчас возвращает фиктивный IP = `guacd`, поэтому Guacamole подключается к самому себе (5900 на guacd-контейнере), а не к реальной VM. Для живой VM понадобится:
- libvirt-хост с `/dev/kvm`
- готовые golden-образы (`build-base-image.sh`)
- переключение `VM_DRIVER=libvirt`

---

Давайте продолжу реализацию. Сейчас сделаю **PanelUI** (новые поля сессии + наблюдение) и **Front** (PIN → Guacamole).

**Tool: todowrite**

---

## Assistant

**Tool: read**

**Tool: read**

**Tool: read**

**Tool: read**

---

## Assistant

**Tool: read**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: write**

---

## Assistant

**Tool: read**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: bash**

**Tool: bash**

---

## Assistant

**Tool: bash**

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

**Tool: bash**

**Tool: bash**

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: edit**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: bash**

---

## Assistant

**Tool: todowrite**

---

## Assistant

Всё готово. Вот что сделано в этой сессии:

### Изменения

**Panel (backend)**
- `panel/routers/sessions.py` — добавлен прокси-эндпоинт `POST /guacamole-token`, который получает `authToken` от Guacamole сервер→сервер (обходит CORS для браузера). Использует `GUACAMOLE_BASE_URL` из env.
- `docker-compose.yml` — добавлена переменная `GUACAMOLE_BASE_URL: http://guacamole:8080/guacamole` для panel.

**PanelUI**
- `panel-ui/src/types.ts` — `ScenarioSession` обновлён под новые поля (`candidate_pin`, `candidate_*`, `interviewer_*`, `guacamole_base_url`).
- `panel-ui/src/api.ts` — добавлен `getGuacamoleToken`.
- `panel-ui/src/pages/ScenarioDetailPage.tsx` — теперь показывает PIN кандидата и кнопку «Наблюдать». При клике получает токен через `/guacamole-token` и открывает Guacamole в inline-iframe.

**Front (новый компонент)**
- `front/index.html` + `front/app.js` — минимальный SPA: поле PIN → `POST /pin-redeem` → `POST /guacamole-token` → iframe с Guacamole-клиентом.
- `front/Dockerfile` + `front/nginx.conf` — сборка как статика на nginx.
- `docker-compose.yml` — добавлен сервис `front` на порту **8005**.

**CLAUDE.md**
- Сохранён в корень проекта (прописан в `.gitignore`, поэтому не попадёт в git).

### End-to-end проверено

```bash
# Запуск сценария
POST /scenarios/{id}/sessions → status: "ready", candidate_pin: "553784"

# Front / PanelUI получают токен через Panel
POST /pin-redeem → креды кандидата
POST /guacamole-token → authToken
GET  /guacamole/#/client/{id}?token={authToken} → 200 OK
```

### Адреса после `docker compose up`

- Panel API: http://localhost:8001/docs
- PanelUI: http://localhost:8002
- Guacamole: http://localhost:8003/guacamole
- Constructor: http://localhost:8004
- **Front: http://localhost:8005**

Единственное, что остаётся «не живым» в этом окружении — реальная VM за VNC (MockDriver указывает на `guacd`). Для реальных машин нужен libvirt-хост с golden-образами (`VM_DRIVER=libvirt`).

---

## User

Что мне подготовить для ВМ

---

## Assistant

**Tool: read**

---

## Assistant

**Tool: read**

---

## Assistant

Вот чек-лист того, что нужно подготовить для реальных VM через `libvirt`/`KVM`.

### 1. Хост (сервер, на котором будут жить VM)

| Требование | Почему |
|---|---|
| **Linux** с `/dev/kvm` | LibvirtDriver использует `type='kvm'` в domain XML. Без аппаратной виртуализации будет software qemu — работает, но в 10-100 раз медленнее. |
| **Пакеты на хосте** | `libvirt-daemon-system`, `qemu-kvm`, `qemu-utils` (для `qemu-img`), `cloud-image-utils` (для `cloud-localds`), `virtinst` (опционально). |
| **Группа `libvirt`** | Пользователь, от которого запускается Constructor, должен быть в группе `libvirt`, чтобы подключаться к `qemu:///system`. |
| **Сеть `default`** | `virsh net-list` должен показывать активную сеть (обычно `default`). Это та сеть, в которой Constructor создаёт интерфейсы VM. |

### 2. Базовые образы (golden images)

Нужно **два** qcow2-файла — один для роли `arm`, другой для `target`. Их надо подготовить **один раз** на самом libvirt-хосте.

**АРМ (`base-arm.qcow2`)**
- Берём `debian-13-genericcloud-amd64-*.qcow2`
- Доустанавливаем внутрь: **XFCE**, **TigerVNC** (с автозапуском на `:0`), Firefox, терминал, git, curl, ssh, docker CLI, psql, tcpdump, telnet
- VNC-сервер должен слушать **без пароля** (`securitytypes=None` в `~candidate/.vnc/config`) — GuacamoleClient сейчас не передаёт VNC-пароль
- «Генерализуем» образ (`virt-sysprep --operations machine-id,ssh-hostkeys,cloud-init`) чтобы клоны не рождались с одинаковым machine-id

**Target (`base-target.qcow2`)**
- Берём `OL10U1_x86_64-kvm-*.qcow2` (Oracle Linux 10U1)
- Доустанавливаем: docker, nginx, postgresql-server, firewalld, openssh-server
- Десктоп/VNC **не нужны** — сюда кандидат ходит по SSH с АРМ-машины

**Автоматизация**
В проекте уже есть скрипт: `constructor/images/build-base-image.sh`
```bash
./build-base-image.sh \
  --role arm \
  --source /path/to/debian-13-genericcloud-amd64-*.qcow2 \
  --output /var/lib/libvirt/images/base-arm.qcow2

./build-base-image.sh \
  --role target \
  --source /path/to/OL10U1_x86_64-kvm-*.qcow2 \
  --output /var/lib/libvirt/images/base-target.qcow2
```

### 3. Зависимости Constructor

В образ Constructor нужно **добавить**:
```dockerfile
RUN apt-get update && apt-get install -y qemu-utils cloud-image-utils libvirt-clients
RUN pip install libvirt-python
```
(версия `libvirt-python` должна быть близка к версии libvirt на хосте)

### 4. Запуск Constructor с доступом к хостовому libvirt

Constructor сейчас запускается в Docker. Для работы с реальным libvirt нужно пробросить **socket** и **директорию с образами**:

```yaml
constructor:
  # ...
  volumes:
    - /var/run/libvirt/libvirt-sock:/var/run/libvirt/libvirt-sock
    - /var/lib/libvirt/images:/var/lib/libvirt/images
  environment:
    VM_DRIVER: libvirt
    LIBVIRT_BASE_IMAGE_ARM: /var/lib/libvirt/images/base-arm.qcow2
    LIBVIRT_BASE_IMAGE_TARGET: /var/lib/libvirt/images/base-target.qcow2
    LIBVIRT_NETWORK: default
    # остальные переменные (GUACAMOLE_*) без изменений
```

### 5. Известная проблема с VNC-портом (⚠️ нужно исправить)

В `constructor/drivers/vm.py` стоит:
```xml
<graphics type='vnc' autoport='yes' listen='0.0.0.0'/>
```

Но `GuacamoleClient.create_connection` **жёстко** передаёт `port=5900`. Если libvirt выдаст VNC-порт 5901 (а он это сделает, если 5900 занят), Guacamole не подключится.

**Фикс**: заменить `autoport='yes'` на `port='5900'` в `vm.py`, либо переделать `LibvirtDriver` чтобы он считывал реальный VNC-порт из domain XML и передавал его обратно в Constructor.

### 6. Сетевая доступность

guacd-контейнер должен видеть IP-адреса VM по сети. Если libvirt сеть `default` — NAT-сеть на хосте, а guacd живёт в Docker bridge `backend` — между ними может не быть маршрута.

**Варианты решения**:
- Запустить guacd в `network_mode: host` (или той же сети, что и libvirt)
- Настроить мост/маршрут между Docker-сетью и libvirt-сетью
- Самый простой для MVP: запустить весь docker compose на том же хосте, где libvirt, и использовать `macvlan`/`ipvlan` для guacd

---

Если хотите, я могу прямо сейчас:
1. Исправить `autoport='yes'` → `port='5900'` в `vm.py`
2. Добавить `qemu-utils` + `cloud-image-utils` + `libvirt-python` в Dockerfile Constructor
3. Обновить `docker-compose.yml` с примером проброса libvirt socket
4. Обновить README с этим чек-листом

---

