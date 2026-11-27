import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { Host, Role } from "../types";

const ROLES: Role[] = ["arm", "target"];

export default function HostsPage() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("arm");
  const [hostIp, setHostIp] = useState("");
  const [sshUser, setSshUser] = useState("");
  const [sshKey, setSshKey] = useState("");
  const [sshPassword, setSshPassword] = useState("");
  const [vncPort, setVncPort] = useState(5900);

  async function load() {
    try {
      setHosts(await api.listHosts());
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.createHost({
        name,
        role,
        host_ip: hostIp,
        ssh_user: sshUser,
        ssh_key: sshKey || null,
        ssh_password: sshPassword || null,
        vnc_port: vncPort,
      });
      setName("");
      setHostIp("");
      setSshUser("");
      setSshKey("");
      setSshPassword("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteHost(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div>
      <h1>Машины (хосты)</h1>
      {error && <p className="error">{error}</p>}

      {ROLES.map((r) => (
        <div key={r}>
          <h2>{r === "arm" ? "АРМ" : "Target"}</h2>
          <ul className="library-list">
            {hosts
              .filter((h) => h.role === r)
              .map((h) => (
                <li key={h.id}>
                  <b>{h.name}</b> — <code>{h.host_ip}</code> (SSH: {h.ssh_user})
                  {h.vnc_port !== 5900 && r === "arm" && <span> · VNC:{h.vnc_port}</span>}
                  <button onClick={() => handleDelete(h.id)}>удалить</button>
                </li>
              ))}
            {hosts.filter((h) => h.role === r).length === 0 && (
              <li className="muted">Хостов роли {r} пока нет.</li>
            )}
          </ul>
        </div>
      ))}

      <h2>Новый хост</h2>
      <form onSubmit={handleCreate}>
        <label>
          Название
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Роль
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r === "arm" ? "АРМ" : "Target"}
              </option>
            ))}
          </select>
        </label>
        <label>
          IP-адрес
          <input value={hostIp} onChange={(e) => setHostIp(e.target.value)} required />
        </label>
        <label>
          SSH-пользователь
          <input value={sshUser} onChange={(e) => setSshUser(e.target.value)} required />
        </label>
        <label>
          SSH-ключ (приватный)
          <textarea value={sshKey} onChange={(e) => setSshKey(e.target.value)} rows={4} />
        </label>
        <label>
          SSH-пароль
          <input value={sshPassword} onChange={(e) => setSshPassword(e.target.value)} type="password" />
        </label>
        {role === "arm" && (
          <label>
            VNC-порт
            <input type="number" value={vncPort} onChange={(e) => setVncPort(Number(e.target.value))} />
          </label>
        )}
        <button className="btn" type="submit">
          Добавить хост
        </button>
      </form>
    </div>
  );
}
