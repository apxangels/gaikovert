import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from db import models
from db.database import get_db
from schemas import HostIn, HostOut

router = APIRouter(prefix="/hosts", tags=["hosts"])


@router.get("", response_model=list[HostOut])
def list_hosts(role: str | None = None, db: Session = Depends(get_db)):
    query = db.query(models.Host)
    if role:
        query = query.filter(models.Host.role == role)
    return query.order_by(models.Host.name).all()


@router.post("", response_model=HostOut, status_code=201)
def create_host(payload: HostIn, db: Session = Depends(get_db)):
    obj = models.Host(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/{host_id}", response_model=HostOut)
def get_host(host_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.Host, host_id)
    if not obj:
        raise HTTPException(404, "host not found")
    return obj


@router.put("/{host_id}", response_model=HostOut)
def update_host(host_id: uuid.UUID, payload: HostIn, db: Session = Depends(get_db)):
    obj = db.get(models.Host, host_id)
    if not obj:
        raise HTTPException(404, "host not found")
    for key, value in payload.model_dump().items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/{host_id}", status_code=204)
def delete_host(host_id: uuid.UUID, db: Session = Depends(get_db)):
    obj = db.get(models.Host, host_id)
    if not obj:
        raise HTTPException(404, "host not found")
    db.delete(obj)
    db.commit()
