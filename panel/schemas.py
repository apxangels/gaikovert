import datetime
import uuid
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict


# ---- Библиотека сервисов (устарело, оставлено для совместимости) ----------

class ServiceTemplateIn(BaseModel):
    name: str
    type: str
    base_config: dict[str, Any] = {}


class ServiceTemplateOut(ServiceTemplateIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


# ---- Библиотека machine-конфигураций (устарело, оставлено для совместимости)

class MachineTemplateIn(BaseModel):
    name: str
    role: Literal["arm", "target"]
    provision_script: str


class MachineTemplateOut(MachineTemplateIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


# ---- Хосты (зарегистрированные машины) -----------------------------------

class HostIn(BaseModel):
    name: str
    role: Literal["arm", "target"]
    host_ip: str
    ssh_user: str
    ssh_key: Optional[str] = None
    ssh_password: Optional[str] = None
    vnc_port: int = 5900


class HostOut(HostIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


# ---- Библиотека скриптов --------------------------------------------------

class ScriptIn(BaseModel):
    name: str
    role: Literal["arm", "target", "both"]
    script: str


class ScriptOut(ScriptIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


class ScenarioScriptIn(BaseModel):
    script_id: uuid.UUID
    target_role: Literal["arm", "target"]


class ScenarioScriptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    script_id: uuid.UUID
    script_name: str
    target_role: str


# ---- Сценарии (target-машины + сервисы устарели, оставлены для совместимости)

class ScenarioServiceIn(BaseModel):
    service_template_id: uuid.UUID
    override: Optional[dict[str, Any]] = None


class ScenarioServiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    service_template_id: uuid.UUID
    service_template_name: str
    override: Optional[dict[str, Any]] = None


class ScenarioTargetMachineIn(BaseModel):
    name: str
    machine_template_id: uuid.UUID
    host_id: Optional[uuid.UUID] = None
    machine_override: Optional[dict[str, Any]] = None
    fault: Optional[dict[str, Any]] = None
    services: list[ScenarioServiceIn] = []


class ScenarioTargetMachineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    machine_template_id: uuid.UUID
    machine_template_name: str
    host_id: Optional[uuid.UUID] = None
    host_name: Optional[str] = None
    host_ip: Optional[str] = None
    ssh_user: Optional[str] = None
    machine_override: Optional[dict[str, Any]] = None
    fault: Optional[dict[str, Any]] = None
    services: list[ScenarioServiceOut] = []


class ScenarioIn(BaseModel):
    slug: str
    title: str
    arm_machine_template_id: uuid.UUID
    arm_host_id: Optional[uuid.UUID] = None
    arm_override: Optional[dict[str, Any]] = None
    briefing_root_cause: Optional[str] = None
    briefing_expected_steps: list[str] = []
    target_machines: list[ScenarioTargetMachineIn] = []
    scenario_scripts: list[ScenarioScriptIn] = []


class ScenarioCardOut(BaseModel):
    """Короткая карточка сценария для списка."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    created_at: datetime.datetime


class ScenarioDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    arm_machine_template_id: uuid.UUID
    arm_machine_template_name: str
    arm_host_id: Optional[uuid.UUID] = None
    arm_host_name: Optional[str] = None
    arm_host_ip: Optional[str] = None
    arm_ssh_user: Optional[str] = None
    arm_vnc_port: int = 5900
    arm_override: Optional[dict[str, Any]] = None
    briefing_root_cause: Optional[str] = None
    briefing_expected_steps: list[str] = []
    target_machines: list[ScenarioTargetMachineOut] = []
    scenario_scripts: list[ScenarioScriptOut] = []
    created_at: datetime.datetime


# ---- Сессии ---------------------------------------------------------------

class ScenarioSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    scenario_id: uuid.UUID
    status: str
    guacamole_base_url: Optional[str] = None

    candidate_pin: Optional[str] = None
    candidate_username: Optional[str] = None
    candidate_password: Optional[str] = None
    candidate_connection_identifier: Optional[str] = None

    interviewer_username: Optional[str] = None
    interviewer_password: Optional[str] = None
    interviewer_connection_identifier: Optional[str] = None

    error_message: Optional[str] = None
    created_at: datetime.datetime


class PinRedeemIn(BaseModel):
    pin: str


class PinRedeemOut(BaseModel):
    guacamole_base_url: str
    username: str
    password: str
    connection_identifier: str
