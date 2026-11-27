import { useEffect, useState } from "react";
import { api } from "../api";
import type { Script, ScriptInput } from "../types";

const emptyForm: ScriptInput = {
  name: "",
  role: "both",
  script: "",
};

export default function ScriptsPage() {
  const [scripts, setScripts] = useState<Script[]>([]);
  const [form, setForm] = useState<ScriptInput>(emptyForm);
  const [filterRole, setFilterRole] = useState<string>("");
  const [error, setError] = useState<string>("");

  async function load() {
    try {
      const data = await api.listScripts((filterRole || undefined) as any);
      setScripts(data);
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [filterRole]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createScript(form);
      setForm(emptyForm);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Удалить скрипт?")) return;
    try {
      await api.deleteScript(id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="page">
      <h1>Библиотека скриптов</h1>
      {error && <div className="alert error">{error}</div>}

      <div className="card">
        <h2>Новый скрипт</h2>
        <form onSubmit={handleSubmit} className="form-row">
          <div className="form-group">
            <label>Название</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label>Роль</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as any })}
            >
              <option value="arm">ARM</option>
              <option value="target">Target</option>
              <option value="both">Оба</option>
            </select>
          </div>
          <div className="form-group full-width">
            <label>Скрипт (bash)</label>
            <textarea
              rows={10}
              value={form.script}
              onChange={(e) => setForm({ ...form, script: e.target.value })}
              required
            />
          </div>
          <button type="submit">Добавить</button>
        </form>
      </div>

      <div className="card">
        <h2>Скрипты</h2>
        <div className="form-group">
          <label>Фильтр по роли</label>
          <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)}>
            <option value="">Все</option>
            <option value="arm">ARM</option>
            <option value="target">Target</option>
            <option value="both">Оба</option>
          </select>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Название</th>
              <th>Роль</th>
              <th>Скрипт (первые 100 символов)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {scripts.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{s.role}</td>
                <td>
                  <code>{s.script.slice(0, 100)}...</code>
                </td>
                <td>
                  <button onClick={() => handleDelete(s.id)}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
