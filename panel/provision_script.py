"""
Генерация shell-скрипта провижининга для машины сессии.
base_script (MachineTemplate.provision_script) + override + сервисы + fault.
Всё сворачивается в один shell-скрипт, который Constructor выполняет по SSH.
"""

from typing import Any, Optional


def _render_docker_service(config: dict[str, Any]) -> str:
    image = config["image"]
    name = config.get("name", "app")
    ports = config.get("ports", [])
    port_args = " ".join(f"-p {p}:{p}" for p in ports)
    return f"docker run -d --restart unless-stopped --name {name} {port_args} {image}".strip()


def _render_nginx_service(config: dict[str, Any]) -> str:
    listen_port = config.get("listen_port", 80)
    return f"""cat > /etc/nginx/conf.d/app.conf <<'EOF'
server {{
    listen {listen_port};
    location / {{ return 200 'ok'; }}
}}
EOF
systemctl enable --now nginx"""


SERVICE_RENDERERS = {
    "docker": _render_docker_service,
    "nginx": _render_nginx_service,
}


def _render_firewalld_block_port_fault(params: dict[str, Any]) -> str:
    # Намеренно НЕ открываем порт — сервис слушает, но порт закрыт.
    return "systemctl enable --now firewalld"


FAULT_RENDERERS = {
    "firewalld-block-port": _render_firewalld_block_port_fault,
}


ServiceSpec = tuple[str, dict[str, Any], Optional[dict[str, Any]]]  # (type, base_config, override)


def build_provision_script(
    base_script: str,
    override: Optional[dict[str, Any]],
    services: list[ServiceSpec],
    fault: Optional[dict[str, Any]],
    extra_scripts: list[str] | None = None,
) -> str:
    lines = ["#!/bin/bash", "set -euo pipefail", ""]

    # Base script from machine template
    if base_script:
        lines.append("# ---- base script ----")
        lines.append(base_script.strip())
        lines.append("")

    # Extra scripts from scenario_scripts library
    for script in extra_scripts or []:
        if script:
            lines.append("# ---- scenario script ----")
            lines.append(script.strip())
            lines.append("")

    # Override as inline commands
    if override:
        runcmd = override.get("runcmd")
        if runcmd:
            lines.append("# ---- override ----")
            for cmd in runcmd:
                if isinstance(cmd, list):
                    lines.append(" ".join(str(c) for c in cmd))
                else:
                    lines.append(str(cmd))
            lines.append("")

    # Services
    for service_type, base_config, service_override in services:
        config = {**base_config, **(service_override or {})}
        renderer = SERVICE_RENDERERS.get(service_type)
        if renderer:
            lines.append(f"# ---- service: {service_type} ----")
            lines.append(renderer(config))
            lines.append("")

    # Fault
    if fault:
        renderer = FAULT_RENDERERS.get(fault.get("type"))
        if renderer:
            lines.append(f"# ---- fault: {fault['type']} ----")
            lines.append(renderer(fault.get("params", {})))
            lines.append("")

    return "\n".join(lines)
