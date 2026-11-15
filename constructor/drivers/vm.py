"""
VMDriver — абстракция создания/удаления машины сессии.

В этой версии: SSH-провижининг уже существующих машин (вместо libvirt/KVM).
Админ заранее готовит АРМ и target, указывает IP/SSH-креды в сценарии.
Constructor подключается по SSH, загружает provision script и выполняет его.
"""

import io
import uuid

import paramiko
from pydantic import BaseModel


class MachineHandle(BaseModel):
    id: str
    ip: str
    hostname: str | None = None
    vnc_port: int = 5900


class SSHDriver:
    """Подключается к уже существующей машине по SSH и выполняет provision script."""

    def provision(
        self,
        role: str,
        name: str,
        host_ip: str,
        ssh_user: str,
        ssh_key: str | None,
        ssh_password: str | None,
        provision_script: str,
        vnc_port: int = 5900,
    ) -> MachineHandle:
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

        pkey = None
        if ssh_key and ssh_key.strip():
            key_str = ssh_key.strip()
            for key_cls in (paramiko.RSAKey, paramiko.Ed25519Key, paramiko.ECDSAKey, paramiko.DSSKey):
                try:
                    pkey = key_cls.from_private_key(io.StringIO(key_str))
                    break
                except paramiko.SSHException:
                    continue
            if pkey is None:
                raise RuntimeError("Не удалось распарсить SSH-ключ (проверьте формат)")

        client.connect(
            hostname=host_ip,
            username=ssh_user,
            pkey=pkey,
            password=ssh_password,
            timeout=30,
            banner_timeout=30,
            auth_timeout=30,
        )

        # Upload script
        sftp = client.open_sftp()
        remote_path = f"/tmp/gaikovert-provision-{uuid.uuid4().hex[:8]}.sh"
        with sftp.file(remote_path, "w") as f:
            f.write(provision_script)
        sftp.close()

        # Execute
        stdin, stdout, stderr = client.exec_command(f"sudo bash {remote_path}")
        exit_code = stdout.channel.recv_exit_status()
        err = stderr.read().decode()
        out = stdout.read().decode()
        client.close()

        if exit_code != 0:
            raise RuntimeError(
                f"Provision failed on {host_ip} ({name}): exit={exit_code}\n"
                f"stdout: {out}\nstderr: {err}"
            )

        return MachineHandle(
            id=f"{name}-{uuid.uuid4().hex[:8]}",
            ip=host_ip,
            hostname=name,
            vnc_port=vnc_port if role == "arm" else 0,
        )

    def destroy_machine(self, handle: MachineHandle) -> None:
        pass  # SSH-only: nothing to destroy on the hypervisor side


def get_driver():
    # Единственный драйвер в этой версии — SSH
    return SSHDriver()
