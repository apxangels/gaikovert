(function () {
  const $ = (sel) => document.querySelector(sel);
  const PANEL = window.PANEL_API_URL || "http://localhost:8001";

  async function postJson(path, body) {
    const res = await fetch(`${PANEL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`${res.status}${text ? ": " + text : ""}`);
    }
    return res.json();
  }

  async function connect() {
    const pin = $("#pin-input").value.trim();
    const errEl = $("#error");
    const btn = $("#connect-btn");
    const iframe = $("#desktop");

    errEl.textContent = "";
    if (!/^\d{6}$/.test(pin)) {
      errEl.textContent = "Введите 6-значный PIN";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Подключение…";

    try {
      const creds = await postJson("/pin-redeem", { pin });
      const token = await postJson("/guacamole-token", {
        guacamole_base_url: creds.guacamole_base_url,
        username: creds.username,
        password: creds.password,
      });

      const url = `${creds.guacamole_base_url}/#/client/${creds.connection_identifier}?token=${token.authToken}`;
      iframe.src = url;
      iframe.classList.add("active");
      $("#pin-box").style.display = "none";
    } catch (e) {
      errEl.textContent = "Ошибка: " + e.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Подключиться";
    }
  }

  $("#connect-btn").addEventListener("click", connect);
  $("#pin-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") connect();
  });
})();
