"""
Сборка финального cloud-init для одной машины сессии: шаблон
(MachineTemplate.cloud_init) + override + сервисы (ServiceTemplate.base_config
+ override из ScenarioTargetService) + fault — всё сворачивается в один
YAML-текст, который Panel передаёт Constructor-у, а тот — как есть, VMDriver-у
(см. CLAUDE.md, Constructor: "Constructor не ходит отдельно разворачивать
сервисы или применять fault — это часть cloud-init").

Рендереры сервисов/fault — маленький реестр по типу (service_template.type /
fault["type"]), который дополняет cloud-init нужными write_files/runcmd.
Покрыты только типы из текущей демо-библиотеки (seed.py) — новый тип сервиса
или fault требует добавить свой рендерер сюда.
"""

from typing import Any, Optional

import yaml

CLOUD_CONFIG_HEADER = "#cloud-config\n"

# Эти ключи cloud-init — списки, которые естественно накапливать (несколько
# пакетов/файлов/команд из разных источников), а не затирать целиком.
_ADDITIVE_KEYS = ("packages", "write_files", "runcmd")


def _parse(cloud_init_text: str) -> dict[str, Any]:
    body = cloud_init_text
    if body.lstrip().startswith("#cloud-config"):
        _, _, body = body.partition("\n")
    data = yaml.safe_load(body) or {}
    if not isinstance(data, dict):
        raise ValueError("cloud-init должен парситься в mapping (словарь) на верхнем уровне")
    return data


def _render(data: dict[str, Any]) -> str:
    return CLOUD_CONFIG_HEADER + yaml.safe_dump(data, sort_keys=False, allow_unicode=True)


def _merge(base: dict[str, Any], patch: Optional[dict[str, Any]]) -> dict[str, Any]:
    if not patch:
        return base
    merged = dict(base)
    for key, value in patch.items():
        if key in _ADDITIVE_KEYS and isinstance(value, list) and isinstance(merged.get(key), list):
            merged[key] = merged[key] + value
        else:
            merged[key] = value
    return merged


# ---- Рендереры сервисов -----------------------------------------------------

def _render_docker_service(config: dict[str, Any]) -> dict[str, Any]:
    image = config["image"]
    name = config.get("name", "app")
    ports = config.get("ports", [])
    port_args = " ".join(f"-p {p}:{p}" for p in ports)
    cmd = f"docker run -d --restart unless-stopped --name {name} {port_args} {image}".strip()
    return {"runcmd": [cmd]}


def _render_nginx_service(config: dict[str, Any]) -> dict[str, Any]:
    listen_port = config.get("listen_port", 80)
    conf = f"server {{\n    listen {listen_port};\n    location / {{ return 200 'ok'; }}\n}}\n"
    return {
        "write_files": [{"path": "/etc/nginx/conf.d/app.conf", "content": conf}],
        "runcmd": ["systemctl enable --now nginx"],
    }


SERVICE_RENDERERS = {
    "docker": _render_docker_service,
    "nginx": _render_nginx_service,
}


# ---- Рендереры fault ---------------------------------------------------------

def _render_firewalld_block_port_fault(params: dict[str, Any]) -> dict[str, Any]:
    # Намеренно НЕ открываем params["port"] в firewalld — сервис слушает, но
    # порт закрыт дефолтной зоной. Это и есть баг, который должен найти и
    # исправить кандидат (см. CLAUDE.md, пример сценария).
    return {"runcmd": ["systemctl enable --now firewalld"]}


FAULT_RENDERERS = {
    "firewalld-block-port": _render_firewalld_block_port_fault,
}


# ---- Публичная функция -------------------------------------------------------

ServiceSpec = tuple[str, dict[str, Any], Optional[dict[str, Any]]]  # (type, base_config, override)


def build_machine_cloud_init(
    base_cloud_init: str,
    override: Optional[dict[str, Any]],
    services: list[ServiceSpec],
    fault: Optional[dict[str, Any]],
) -> str:
    data = _parse(base_cloud_init)
    data = _merge(data, override)

    for service_type, base_config, service_override in services:
        config = {**base_config, **(service_override or {})}
        renderer = SERVICE_RENDERERS.get(service_type)
        if renderer:
            data = _merge(data, renderer(config))
        # неизвестный тип сервиса — пропускаем молча; расширять реестр по мере
        # роста "Библиотеки шаблонов" (см. CLAUDE.md).

    if fault:
        renderer = FAULT_RENDERERS.get(fault.get("type"))
        if renderer:
            data = _merge(data, renderer(fault.get("params", {})))

    return _render(data)
