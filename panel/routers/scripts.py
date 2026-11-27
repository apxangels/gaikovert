import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from db import models
from db.database import get_db
from schemas import ScriptIn, ScriptOut

router = APIRouter(prefix="/scripts", tags=["scripts"])


@router.get("", response_model=list[ScriptOut])
def list_scripts(role: str | None = None, db: Session = Depends(get_db)):
    query = db.query(models.Script)
    if role:
        query = query.filter((models.Script.role == role) | (models.Script.role == "both"))
    return query.order_by(models.Script.name).all()


@router.post("", response_model=ScriptOut, status_code=201)
def create_script(payload: ScriptIn, db: Session = Depends(get_db)):
    obj = models.Script(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/{script_id}", response_model=ScriptOut)
def get_script(script_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.Script, script_id)
    if not obj:
        raise HTTPException(404, "script not found")
    return obj


@router.put("/{script_id}", response_model=ScriptOut)
def update_script(script_id: uuid.UUID, payload: ScriptIn, db: Session = Depends(get_db)):
    obj = db.get(models.Script, script_id)
    if not obj:
        raise HTTPException(404, "script not found")
    for key, value in payload.model_dump().items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/{script_id}", status_code=204)
def delete_script(script_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.Script, script_id)
    if not obj:
        raise HTTPException(404, "script not found")
    db.delete(obj)
    db.commit()
