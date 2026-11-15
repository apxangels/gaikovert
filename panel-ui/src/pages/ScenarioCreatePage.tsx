import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import type { MachineTemplate, ScenarioInput, ServiceTemplate } from "../types";

interface EditableService {
  service_template_id: string;
  overrideText: string;
}

interface EditableTargetMachine {
  name: string;
  machine_template_id: string;
  machineOverrideText: string;
  faultText: string;
  services: EditableService[];
  hostIp: string;
  sshUser: string;
  sshKey: string;
  sshPassword: string;
}

function emptyService(): EditableService {
  return { service_template_id: "", overrideText: "" };
}

function emptyTargetMachine(): EditableTargetMachine {
  return {
    name: "",
    machine_template_id: "",
    machineOverrideText: "",
    faultText: "",
    services: [],
    hostIp: "",
    sshUser: "root",
    sshKey: "",
    sshPassword: "",
  };
}

function parseJsonOrNull(text: string, label: string): Record<string, unknown> | null {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label}: невалидный JSON`);
  }
}

export default function ScenarioCreatePage() {
  const navigate = useNavigate();

  const [armTemplates, setArmTemplates] = useState<MachineTemplate[]>([]);
  const [targetTemplates, setTargetTemplates] = useState<MachineTemplate[]>([]);
  const [serviceTemplates, setServiceTemplates] = useState<ServiceTemplate[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [armTemplateId, setArmTemplateId] = useState("");
  const [armHostIp, setArmHostIp] = useState("");
  const [armSshUser, setArmSshUser] = useState("");
  const [armSshKey, setArmSshKey] = useState("");
  const [armSshPassword, setArmSshPassword] = useState("");
  const [armVncPort, setArmVncPort] = useState(5900);
  const [rootCause, setRootCause] = useState("");
  const [expectedSteps, setExpectedSteps] = useState("");
  const [targetMachines, setTargetMachines] = useState<EditableTargetMachine[]>([emptyTargetMachine()]);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([api.listMachineTemplates("arm"), api.listMachineTemplates("target"), api.listServiceTemplates()])
      .then(([arm, target, services]) => {
        setArmTemplates(arm);
        setTargetTemplates(target);
        setServiceTemplates(services);
        if (arm.length > 0) setArmTemplateId(arm[0].id);
      })
      .catch((e) => setLoadError(String(e)));
  }, []);

  function updateTargetMachine(index: number, patch: Partial<EditableTargetMachine>) {
    setTargetMachines((prev) => prev.map((tm, i) => (i === index ? { ...tm, ...patch } : tm)));
  }

  function addTargetMachine() {
    setTargetMachines((prev) => [...prev, emptyTargetMachine()]);
  }

  function removeTargetMachine(index: number) {
    setTargetMachines((prev) => prev.filter((_, i) => i !== index));
  }

  function addService(tmIndex: number) {
    setTargetMachines((prev) =>
      prev.map((tm, i) => (i === tmIndex ? { ...tm, services: [...tm.services, emptyService()] } : tm))
    );
  }

  function updateService(tmIndex: number, svcIndex: number, patch: Partial<EditableService>) {
    setTargetMachines((prev) =>
      prev.map((tm, i) =>
        i === tmIndex
          ? { ...tm, services: tm.services.map((s, j) => (j === svcIndex ? { ...s, ...patch } : s)) }
          : tm
      )
    );
  }

  function removeService(tmIndex: number, svcIndex: number) {
    setTargetMachines((prev) =>
      prev.map((tm, i) => (i === tmIndex ? { ...tm, services: tm.services.filter((_, j) => j !== svcIndex) } : tm))
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    try {
      const payload: ScenarioInput = {
        slug,
        title,
        arm_machine_template_id: armTemplateId,
        arm_override: null,
        arm_host_ip: armHostIp || null,
        arm_ssh_user: armSshUser || null,
        arm_ssh_key: armSshKey || null,
        arm_ssh_password: armSshPassword || null,
        arm_vnc_port: armVncPort,
        briefing_root_cause: rootCause || null,
        briefing_expected_steps: expectedSteps
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        target_machines: targetMachines.map((tm) => ({
          name: tm.name,
          machine_template_id: tm.machine_template_id,
          machine_override: parseJsonOrNull(tm.machineOverrideText, `Machine override (${tm.name || "?"})`),
          fault: parseJsonOrNull(tm.faultText, `Fault (${tm.name || "?"})`),
          services: tm.services.map((s) => ({
            service_template_id: s.service_template_id,
            override: parseJsonOrNull(s.overrideText, "Service override"),
          })),
          host_ip: tm.hostIp || null,
          ssh_user: tm.sshUser || null,
          ssh_key: tm.sshKey || null,
          ssh_password: tm.sshPassword || null,
        })),
      };

      setSubmitting(true);
      const created = await api.createScenario(payload);
      navigate(`/scenarios/${created.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) return <p className="error">{loadError}</p>;

  return (
    <form onSubmit={handleSubmit} className="scenario-form">
      <h1>Новый сценарий</h1>

      <label>
        Slug
        <input value={slug} onChange={(e) => setSlug(e.target.value)} required />
      </label>
      <label>
        Название
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>

      <h2>АРМ</h2>
      <label>
        АРМ-шаблон
        <select value={armTemplateId} onChange={(e) => setArmTemplateId(e.target.value)} required>
          <option value="" disabled>
            — выбрать —
          </option>
          {armTemplates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        IP-адрес АРМ
        <input value={armHostIp} onChange={(e) => setArmHostIp(e.target.value)} placeholder="10.0.0.10" required />
      </label>
      <label>
        SSH-пользователь
        <input value={armSshUser} onChange={(e) => setArmSshUser(e.target.value)} placeholder="admin" required />
      </label>
      <label>
        SSH-ключ (приватный)
        <textarea
          value={armSshKey}
          onChange={(e) => setArmSshKey(e.target.value)}
          placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
          rows={6}
        />
      </label>
      <label>
        SSH-пароль (если ключ не используется)
        <input value={armSshPassword} onChange={(e) => setArmSshPassword(e.target.value)} type="password" />
      </label>
      <label>
        VNC-порт
        <input
          type="number"
          value={armVncPort}
          onChange={(e) => setArmVncPort(Number(e.target.value))}
          placeholder="5900"
          required
        />
      </label>

      <h2>Target-машины</h2>
      {targetMachines.map((tm, tmIndex) => (
        <fieldset key={tmIndex} className="target-machine-form">
          <legend>
            Машина {tmIndex + 1}{" "}
            {targetMachines.length > 1 && (
              <button type="button" onClick={() => removeTargetMachine(tmIndex)}>
                убрать
              </button>
            )}
          </legend>

          <label>
            Имя
            <input
              value={tm.name}
              onChange={(e) => updateTargetMachine(tmIndex, { name: e.target.value })}
              required
            />
          </label>
          <label>
            Machine-шаблон (target)
            <select
              value={tm.machine_template_id}
              onChange={(e) => updateTargetMachine(tmIndex, { machine_template_id: e.target.value })}
              required
            >
              <option value="" disabled>
                — выбрать —
              </option>
              {targetTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            IP-адрес
            <input
              value={tm.hostIp}
              onChange={(e) => updateTargetMachine(tmIndex, { hostIp: e.target.value })}
              placeholder="10.0.0.11"
              required
            />
          </label>
          <label>
            SSH-пользователь
            <input
              value={tm.sshUser}
              onChange={(e) => updateTargetMachine(tmIndex, { sshUser: e.target.value })}
              placeholder="root"
              required
            />
          </label>
          <label>
            SSH-ключ (приватный)
            <textarea
              value={tm.sshKey}
              onChange={(e) => updateTargetMachine(tmIndex, { sshKey: e.target.value })}
              placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
              rows={4}
            />
          </label>
          <label>
            SSH-пароль
            <input
              value={tm.sshPassword}
              onChange={(e) => updateTargetMachine(tmIndex, { sshPassword: e.target.value })}
              type="password"
            />
          </label>
          <label>
            Machine override (JSON, опционально)
            <textarea
              value={tm.machineOverrideText}
              onChange={(e) => updateTargetMachine(tmIndex, { machineOverrideText: e.target.value })}
              placeholder="{}"
            />
          </label>
          <label>
            Fault (JSON)
            <textarea
              value={tm.faultText}
              onChange={(e) => updateTargetMachine(tmIndex, { faultText: e.target.value })}
              placeholder='{"type": "firewalld-block-port", "params": {"port": 8080}}'
            />
          </label>

          <h3>Сервисы</h3>
          {tm.services.map((svc, svcIndex) => (
            <div key={svcIndex} className="service-form">
              <select
                value={svc.service_template_id}
                onChange={(e) => updateService(tmIndex, svcIndex, { service_template_id: e.target.value })}
                required
              >
                <option value="" disabled>
                  — выбрать сервис —
                </option>
                {serviceTemplates.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <textarea
                value={svc.overrideText}
                onChange={(e) => updateService(tmIndex, svcIndex, { overrideText: e.target.value })}
                placeholder="override JSON, опционально"
              />
              <button type="button" onClick={() => removeService(tmIndex, svcIndex)}>
                убрать сервис
              </button>
            </div>
          ))}
          <button type="button" onClick={() => addService(tmIndex)}>
            + сервис
          </button>
        </fieldset>
      ))}
      <button type="button" onClick={addTargetMachine}>
        + target-машина
      </button>

      <h2>Бриф для интервьюера</h2>
      <label>
        Root cause
        <input value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
      </label>
      <label>
        Ожидаемые шаги (по одному на строку)
        <textarea value={expectedSteps} onChange={(e) => setExpectedSteps(e.target.value)} />
      </label>

      {submitError && <p className="error">{submitError}</p>}
      <button className="btn" type="submit" disabled={submitting}>
        {submitting ? "Сохраняю…" : "Сохранить сценарий"}
      </button>
    </form>
  );
}
