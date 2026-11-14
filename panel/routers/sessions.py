import os
import random
import uuid

import requests
from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from cloud_init import build_machine_cloud_init
from db import models
from db.database import get_db
from schemas import PinRedeemIn, PinRedeemOut, ScenarioSessionOut

router = APIRouter(tags=["sessions"])

CONSTRUCTOR_BASE_URL = os.environ.get("CONSTRUCTOR_BASE_URL", "http://constructor:8000")
GUACAMOLE_BASE_URL = os.environ.get("GUACAMOLE_BASE_URL", "http://guacamole:8080/guacamole")


class GuacamoleTokenIn(BaseModel):
    guacamole_base_url: str
    username: str
    password: str


def _load_scenario_full(scenario_id: uuid.UUID, db: Session) -> models.Scenario:
    scenario = (
        db.query(models.Scenario)
        .options(
            joinedload(models.Scenario.arm_machine_template),
            joinedload(models.Scenario.target_machines)
            .joinedload(models.ScenarioTargetMachine.machine_template),
            joinedload(models.Scenario.target_machines)
            .joinedload(models.ScenarioTargetMachine.services)
            .joinedload(models.ScenarioTargetService.service_template),
        )
        .filter(models.Scenario.id == scenario_id)
        .first()
    )
    if not scenario:
        raise HTTPException(404, "scenario not found")
    return scenario


def _generate_pin(db: Session) -> str:
    for _ in range(20):
        pin = f"{random.randint(0, 999999):06d}"
        if not db.query(models.ScenarioSession).filter_by(candidate_pin=pin).first():
            return pin
    raise HTTPException(500, "не удалось сгенерировать уникальный PIN")


@router.post(
    "/scenarios/{scenario_id}/sessions",
    response_model=ScenarioSessionOut,
    status_code=201,
)
def launch_scenario(scenario_id: uuid.UUID, db: Session = Depends(get_db)):
    """Собирает cloud-init каждой машины и вызывает Constructor (CLAUDE.md,
    "Panel → Constructor"). При успехе сохраняет candidate/interviewer креды
    и генерирует PIN для кандидата."""
    scenario = _load_scenario_full(scenario_id, db)

    arm_cloud_init = build_machine_cloud_init(
        scenario.arm_machine_template.cloud_init, scenario.arm_override, services=[], fault=None
    )

    target_payloads = []
    for tm in scenario.target_machines:
        services = [
            (svc.service_template.type, svc.service_template.base_config, svc.override)
            for svc in tm.services
        ]
        cloud_init = build_machine_cloud_init(
            tm.machine_template.cloud_init, tm.machine_override, services=services, fault=tm.fault
        )
        target_payloads.append(
            {"role": "target", "name": tm.name, "cloud_init": cloud_init, "fault": tm.fault}
        )

    session_id = uuid.uuid4()
    payload = {
        "session_id": str(session_id),
        "arm_machine": {"role": "arm", "name": "arm", "cloud_init": arm_cloud_init},
        "target_machines": target_payloads,
    }

    try:
        resp = requests.post(f"{CONSTRUCTOR_BASE_URL}/sessions", json=payload, timeout=60)
        resp.raise_for_status()
    except requests.RequestException as exc:
        raise HTTPException(502, f"Constructor недоступен или провижининг упал: {exc}")

    result = resp.json()
    candidate = result["candidate"]
    interviewer = result["interviewer"]

    session_obj = models.ScenarioSession(
        id=session_id,
        scenario_id=scenario_id,
        status="ready",
        guacamole_base_url=result["guacamole_base_url"],
        candidate_pin=_generate_pin(db),
        candidate_username=candidate["username"],
        candidate_password=candidate["password"],
        candidate_connection_identifier=candidate["connection_identifier"],
        interviewer_username=interviewer["username"],
        interviewer_password=interviewer["password"],
        interviewer_connection_identifier=interviewer["connection_identifier"],
    )
    db.add(session_obj)
    db.commit()
    db.refresh(session_obj)
    return session_obj


@router.get("/scenarios/{scenario_id}/sessions", response_model=list[ScenarioSessionOut])
def list_scenario_sessions(scenario_id: uuid.UUID, db: Session = Depends(get_db)):
    if not db.get(models.Scenario, scenario_id):
        raise HTTPException(404, "scenario not found")
    return (
        db.query(models.ScenarioSession)
        .filter(models.ScenarioSession.scenario_id == scenario_id)
        .order_by(models.ScenarioSession.created_at.desc())
        .all()
    )


@router.get("/sessions/{session_id}", response_model=ScenarioSessionOut)
def get_session(session_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.ScenarioSession, session_id)
    if not obj:
        raise HTTPException(404, "session not found")
    return obj


@router.delete("/sessions/{session_id}", status_code=204)
def destroy_session(session_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.ScenarioSession, session_id)
    if not obj:
        raise HTTPException(404, "session not found")
    try:
        requests.delete(f"{CONSTRUCTOR_BASE_URL}/sessions/{session_id}", timeout=30)
    except requests.RequestException:
        pass  # не блокируем удаление записи, если Constructor недоступен
    db.delete(obj)
    db.commit()


@router.post("/guacamole-token", tags=["guacamole"])
def get_guacamole_token(payload: GuacamoleTokenIn):
    """Прокси для получения Guacamole authToken — обходит CORS, т.к. Panel
    ходит в Guacamole сервер→сервер, а Front/PanelUI получают токен от Panel."""
    try:
        resp = requests.post(
            f"{GUACAMOLE_BASE_URL}/api/tokens",
            data={"username": payload.username, "password": payload.password},
            timeout=10,
        )
        resp.raise_for_status()
        return resp.json()
    except requests.RequestException as exc:
        raise HTTPException(502, f"Guacamole недоступен: {exc}")


@router.post("/pin-redeem", response_model=PinRedeemOut, tags=["pin"])
def redeem_pin(payload: PinRedeemIn, db: Session = Depends(get_db)):
    """Публичный эндпоинт (без авторизации) — Front меняет PIN на креды
    кандидата. См. CLAUDE.md, "Guacamole и PIN-код для кандидата"."""
    session_obj = db.query(models.ScenarioSession).filter_by(candidate_pin=payload.pin.strip()).first()
    if not session_obj or not session_obj.candidate_username:
        raise HTTPException(404, "PIN не найден")
    return PinRedeemOut(
        guacamole_base_url=session_obj.guacamole_base_url,
        username=session_obj.candidate_username,
        password=session_obj.candidate_password,
        connection_identifier=session_obj.candidate_connection_identifier,
    )
