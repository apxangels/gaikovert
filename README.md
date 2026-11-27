# gaikovert

Площадка для live-debugging собеседований: кандидату выдаётся браузерный доступ к
АРМ (виртуальная машина), на которой заранее воспроизведена рабочая, но неисправная
инфраструктура. Кандидат сам находит и устраняет причину проблемы.

## Компоненты

- **Panel** — backend API: библиотека скриптов, хосты, сценарии, сессии.
- **PanelUI** — SPA для интервьюера/админа, ходит в Panel API.
- **DB** — Postgres, схему создают init-скрипты в `db/init/`.
- **Front** — удалённый рабочий стол кандидата (Apache Guacamole + PIN-код).
- **Constructor** — выполнение provision-скриптов по SSH на зарегистрированных хостах.

Подробности и архитектура — в [CLAUDE.md](CLAUDE.md).

## Запуск

```bash
docker compose up --build db panel panel-ui constructor guacamole guacd guacamole-db front
```

- Panel API: http://localhost:8001/docs
- PanelUI: http://localhost:8002
- Front (PIN-вход): http://localhost:8005

## Статус

MVP: SSH-провижининг на зарегистрированных хостах, Guacamole-доступ через PIN,
библиотека скриптов, управление хостами и сценариями через PanelUI.
