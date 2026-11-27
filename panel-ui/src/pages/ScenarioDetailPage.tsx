import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import type { ScenarioDetail, ScenarioSession } from "../types";

export default function ScenarioDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [scenario, setScenario] = useState<ScenarioDetail | null>(null);
  const [sessions, setSessions] = useState<ScenarioSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);
  const [spectatorUrl, setSpectatorUrl] = useState<string | null>(null);
  const [spectatorLoading, setSpectatorLoading] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [sc, ss] = await Promise.all([api.getScenario(id), api.listScenarioSessions(id)]);
      setScenario(sc);
      setSessions(ss);
    } catch (e) {
      setError(String(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleLaunch() {
    if (!id) return;
    setLaunching(true);
    try {
      await api.launchScenario(id);
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setLaunching(false);
    }
  }

  async function openSpectator(session: ScenarioSession) {
    if (!session.interviewer_username || !session.interviewer_password || !session.guacamole_base_url || !session.interviewer_connection_identifier) {
      setError("Нет interviewer-кредов для наблюдения");
      return;
    }
    setSpectatorLoading(true);
    try {
      const token = await api.getGuacamoleToken({
        guacamole_base_url: session.guacamole_base_url,
        username: session.interviewer_username,
        password: session.interviewer_password,
      });
      const url = `${session.guacamole_base_url}/#/client/${session.interviewer_connection_identifier}?token=${token.authToken}`;
      setSpectatorUrl(url);
    } catch (e) {
      setError(String(e));
    } finally {
      setSpectatorLoading(false);
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!scenario) return <p>Загрузка…</p>;

  return (
    <div>
      <h1>{scenario.title}</h1>
      <p>
        <code>{scenario.slug}</code>
      </p>

      <section>
        <h2>АРМ</h2>
        <p>Шаблон: {scenario.arm_machine_template_name}</p>
        <p>Хост: {scenario.arm_host_name ?? <span className="muted">не выбран</span>} · IP: <code>{scenario.arm_host_ip}</code> · SSH: <code>{scenario.arm_ssh_user}</code> · VNC-порт: <code>{scenario.arm_vnc_port}</code></p>
        {scenario.arm_override && <pre>{JSON.stringify(scenario.arm_override, null, 2)}</pre>}
      </section>

      <section>
        <h2>Скрипты сценария</h2>
        {scenario.scenario_scripts.length > 0 ? (
          <ul>
            {scenario.scenario_scripts.map((ss) => (
              <li key={ss.id}>
                {ss.script_name} <span className="muted">({ss.target_role})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Нет выбранных скриптов.</p>
        )}
      </section>

      <section>
        <h2>Target-машины</h2>
        {scenario.target_machines.map((tm) => (
          <div key={tm.id} className="library-list" style={{ marginBottom: "1rem" }}>
            <h3>
              {tm.name} <span className="muted">({tm.machine_template_name})</span>
            </h3>
            <p>Хост: {tm.host_name ?? <span className="muted">не выбран</span>} · IP: <code>{tm.host_ip}</code> · SSH: <code>{tm.ssh_user}</code></p>
            {tm.fault && (
              <p>
                Fault: <code>{JSON.stringify(tm.fault)}</code>
              </p>
            )}
            {tm.machine_override && (
              <p>
                Machine override: <code>{JSON.stringify(tm.machine_override)}</code>
              </p>
            )}
            <ul>
              {tm.services.map((svc) => (
                <li key={svc.id}>
                  {svc.service_template_name}
                  {svc.override && <code> {JSON.stringify(svc.override)}</code>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section>
        <h2>Бриф для интервьюера</h2>
        <p>{scenario.briefing_root_cause ?? <span className="muted">не указан</span>}</p>
        {scenario.briefing_expected_steps.length > 0 && (
          <ol>
            {scenario.briefing_expected_steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2>Запуск</h2>
        <button className="btn" onClick={handleLaunch} disabled={launching}>
          {launching ? "Запускаю…" : "Запустить сценарий"}
        </button>
        <ul className="sessions">
          {sessions.map((s) => (
            <li key={s.id} style={{ marginBottom: "0.75rem" }}>
              <div>
                {new Date(s.created_at).toLocaleString()} — <b>{s.status}</b>
              </div>
              {s.status === "ready" && s.candidate_pin && (
                <div>
                  PIN кандидата: <code style={{ fontSize: "1.2em", fontWeight: "bold" }}>{s.candidate_pin}</code>
                </div>
              )}
              {s.status === "ready" && s.interviewer_connection_identifier && (
                <div style={{ marginTop: "0.25rem" }}>
                  <button className="btn" onClick={() => openSpectator(s)} disabled={spectatorLoading}>
                    {spectatorLoading ? "Открываю…" : "Наблюдать"}
                  </button>
                </div>
              )}
              {s.status !== "ready" && (
                <span className="muted"> — сессия не готова</span>
              )}
            </li>
          ))}
          {sessions.length === 0 && <li className="muted">Запусков пока не было.</li>}
        </ul>
      </section>

      {spectatorUrl && (
        <section style={{ marginTop: "1.5rem" }}>
          <h2>Live-наблюдение</h2>
          <iframe
            src={spectatorUrl}
            title="spectator"
            style={{ width: "100%", height: "600px", border: "1px solid #ccc", borderRadius: "4px" }}
          />
        </section>
      )}
    </div>
  );
}
