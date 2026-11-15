import datetime
import uuid
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict


# ---- Библиотека сервисов --------------------------------------------------

class ServiceTemplateIn(BaseModel):
    name: str
    type: str
    base_config: dict[str, Any] = {}


class ServiceTemplateOut(ServiceTemplateIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


# ---- Библиотека machine-конфигураций (cloud-init) -------------------------

class MachineTemplateIn(BaseModel):
    name: str
    role: Literal["arm", "target"]
    provision_script: str


class MachineTemplateOut(MachineTemplateIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime.datetime


# ---- Сценарии ---------------------------------------------------------------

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
    machine_override: Optional[dict[str, Any]] = None
    fault: Optional[dict[str, Any]] = None
    services: list[ScenarioServiceIn] = []
    host_ip: Optional[str] = None
    ssh_user: Optional[str] = None
    ssh_key: Optional[str] = None
    ssh_password: Optional[str] = None


class ScenarioTargetMachineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    machine_template_id: uuid.UUID
    machine_template_name: str
    machine_override: Optional[dict[str, Any]] = None
    fault: Optional[dict[str, Any]] = None
    services: list[ScenarioServiceOut] = []
    host_ip: Optional[str] = None
    ssh_user: Optional[str] = None
    ssh_key: Optional[str] = None
    ssh_password: Optional[str] = None


class ScenarioIn(BaseModel):
    slug: str
    title: str
    arm_machine_template_id: uuid.UUID
    arm_override: Optional[dict[str, Any]] = None
    arm_host_ip: Optional[str] = None
    arm_ssh_user: Optional[str] = None
    arm_ssh_key: Optional[str] = None
    arm_ssh_password: Optional[str] = None
    arm_vnc_port: int = 5900
    briefing_root_cause: Optional[str] = None
    briefing_expected_steps: list[str] = []
    target_machines: list[ScenarioTargetMachineIn] = []


class ScenarioCardOut(BaseModel):
    """Короткая карточка сценария для списка (CLAUDE.md, Panel п.1)."""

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
    arm_override: Optional[dict[str, Any]] = None
    arm_host_ip: Optional[str] = None
    arm_ssh_user: Optional[str] = None
    arm_ssh_key: Optional[str] = None
    arm_ssh_password: Optional[str] = None
    arm_vnc_port: int = 5900
    briefing_root_cause: Optional[str] = None
    briefing_expected_steps: list[str] = []
    target_machines: list[ScenarioTargetMachineOut] = []
    created_at: datetime.datetime


# ---- Сессии (Panel → Constructor → Guacamole, см. CLAUDE.md) ---------------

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
