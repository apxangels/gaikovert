import os
import uuid
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from commonlib.logging import setup_logging, get_logger

setup_logging()
logger = get_logger(__name__)

from drivers.vm import SSHDriver, MachineHandle
from drivers.guacamole import GuacamoleClient

app = FastAPI(title="gaikovert constructor", version="0.2")

_ssh = SSHDriver()
_guac = GuacamoleClient(
    base_url=os.environ.get("GUACAMOLE_BASE_URL", "http://guacamole:8080/guacamole"),
    public_base_url=os.environ.get("GUACAMOLE_PUBLIC_URL"),
    admin_user=os.environ.get("GUACAMOLE_ADMIN_USER", "guacadmin"),
    admin_password=os.environ.get("GUACAMOLE_ADMIN_PASSWORD", "guacadmin"),
    data_source=os.environ.get("GUACAMOLE_DATA_SOURCE", "postgresql"),
)

# session_id -> ресурсы для teardown. In-memory, не переживает перезапуск Constructor.
_sessions: dict[str, dict] = {}


class MachineSpec(BaseModel):
    """
    SSH-доступ к уже существующей машине + provision script, который
    Panel сгенерировал из шаблона + override + сервисы + fault.
    """

    role: Literal["arm", "target"]
    name: str
    host_ip: str
    ssh_user: str
    ssh_key: Optional[str] = None
    ssh_password: Optional[str] = None
    provision_script: str
    vnc_port: int = 5900


class SessionCreateRequest(BaseModel):
    session_id: uuid.UUID
    arm_machine: MachineSpec
    target_machines: list[MachineSpec] = []


class GuacCredentials(BaseModel):
    username: str
    password: str
    connection_identifier: str


class MachineInfo(BaseModel):
    role: str
    name: str
    ip: str


class SessionCreateResponse(BaseModel):
    status: Literal["ready"]
    guacamole_base_url: str
    candidate: GuacCredentials
    interviewer: GuacCredentials
    machines: list[MachineInfo]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/sessions", response_model=SessionCreateResponse, status_code=201)
def create_session(payload: SessionCreateRequest):
    session_id = str(payload.session_id)
    if session_id in _sessions:
        raise HTTPException(409, "session already provisioned")

    logger.info("provisioning session %s", session_id)

    created_machines: list[MachineHandle] = []
    machine_infos: list[MachineInfo] = []

    try:
        # ---- ARM ----
        arm = payload.arm_machine
        arm_handle = _ssh.provision(
            role=arm.role,
            name=arm.name,
            host_ip=arm.host_ip,
            ssh_user=arm.ssh_user,
            ssh_key=arm.ssh_key,
            ssh_password=arm.ssh_password,
            provision_script=arm.provision_script,
            vnc_port=arm.vnc_port,
        )
        created_machines.append(arm_handle)
        machine_infos.append(MachineInfo(role="arm", name=arm.name, ip=arm.host_ip))

        # ---- Targets ----
        for tm in payload.target_machines:
            handle = _ssh.provision(
                role=tm.role,
                name=tm.name,
                host_ip=tm.host_ip,
                ssh_user=tm.ssh_user,
                ssh_key=tm.ssh_key,
                ssh_password=tm.ssh_password,
                provision_script=tm.provision_script,
            )
            created_machines.append(handle)
            machine_infos.append(MachineInfo(role="target", name=tm.name, ip=tm.host_ip))

        # ---- Guacamole connections (ARM only) ----
        candidate_conn_id = _guac.create_connection(
            name=f"{session_id}-candidate",
            hostname=arm_handle.ip,
            port=arm_handle.vnc_port,
            read_only=False,
        )
        interviewer_conn_id = _guac.create_connection(
            name=f"{session_id}-interviewer",
            hostname=arm_handle.ip,
            port=arm_handle.vnc_port,
            read_only=True,
        )

        candidate_user = f"{session_id}-candidate"
        interviewer_user = f"{session_id}-interviewer"
        candidate_password = _guac.create_scoped_user(candidate_user, candidate_conn_id)
        interviewer_password = _guac.create_scoped_user(interviewer_user, interviewer_conn_id)
    except Exception:
        logger.exception("provisioning session %s failed", session_id)
        raise HTTPException(502, "provisioning failed")

    _sessions[session_id] = {
        "machines": created_machines,
        "connections": [candidate_conn_id, interviewer_conn_id],
        "users": [candidate_user, interviewer_user],
    }

    return SessionCreateResponse(
        status="ready",
        guacamole_base_url=_guac.public_base_url,
        candidate=GuacCredentials(
            username=candidate_user, password=candidate_password, connection_identifier=candidate_conn_id
        ),
        interviewer=GuacCredentials(
            username=interviewer_user, password=interviewer_password, connection_identifier=interviewer_conn_id
        ),
        machines=machine_infos,
    )


@app.get("/sessions/{session_id}")
def get_session(session_id: str):
    resources = _sessions.get(session_id)
    if not resources:
        raise HTTPException(404, "session not found")
    return {
        "machines": [h.model_dump() for h in resources["machines"]],
        "connections": resources["connections"],
    }


@app.delete("/sessions/{session_id}", status_code=204)
def destroy_session(session_id: str):
    resources = _sessions.pop(session_id, None)
    if not resources:
        raise HTTPException(404, "session not found")

    for conn_id in resources["connections"]:
        _guac.delete_connection(conn_id)
    for username in resources["users"]:
        _guac.delete_user(username)
    for handle in resources["machines"]:
        _ssh.destroy_machine(handle)
