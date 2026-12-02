const api = window.KnowledgeEchoAPI;
const $ = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const safeNext = () => {
  const value = params.get("next") || "/";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
};

function message(text, type = "") {
  const element = $("#message");
  element.textContent = text;
  element.className = `notice ${type}`.trim();
  element.hidden = !text;
}

function setBusy(form, busy) {
  for (const element of form.querySelectorAll("button,input")) element.disabled = busy;
}

function showAuth(mode = "login") {
  $("#loadingState").hidden = true;
  $("#authState").hidden = false;
  $("#profileState").hidden = true;
  const login = mode === "login";
  $("#loginTab").classList.toggle("on", login);
  $("#registerTab").classList.toggle("on", !login);
  $("#loginTab").setAttribute("aria-selected", String(login));
  $("#registerTab").setAttribute("aria-selected", String(!login));
  $("#loginForm").hidden = !login || Boolean(params.get("reset"));
  $("#registerForm").hidden = login;
  $("#forgotForm").hidden = true;
  $("#resetForm").hidden = !params.get("reset");
  $("#resendButton").hidden = true;
}

function showProfile(user) {
  $("#loadingState").hidden = true;
  $("#authState").hidden = true;
  $("#profileState").hidden = false;
  $("#profileName").textContent = user.displayName;
  $("#profileEmail").textContent = user.email;
  $("#adminLink").hidden = user.role !== "admin";
}

async function renderAuth() {
  try {
    const user = await api.refreshSession();
    if (params.get("verify")) {
      $("#loadingState").textContent = "正在验证邮箱…";
      try {
        const result = await api.verifyEmail(params.get("verify"));
        showProfile(result.user);
        history.replaceState(null, "", "/account.html");
        message("邮箱验证成功，已登录。", "success");
      } catch (error) {
        showAuth();
        message(error.message, "error");
      }
    } else if (params.get("reset")) {
      showAuth("login");
      message("请输入新密码完成重置。");
    } else if (user) {
      showProfile(user);
    } else {
      showAuth();
    }
  } catch {
    showAuth();
    message("无法连接账户服务。", "error");
  }
}

$("#loginTab").onclick = () => showAuth("login");
$("#registerTab").onclick = () => showAuth("register");
$("#forgotButton").onclick = () => {
  $("#loginForm").hidden = true;
  $("#forgotForm").hidden = false;
};
$("#forgotCancel").onclick = () => showAuth("login");
$("#resendButton").onclick = async () => {
  const email = $("#loginEmail").value;
  if (!email) return message("请先填写邮箱。", "error");
  try {
    await api.request("/api/auth/resend-verification", {method: "POST", body: {email}});
    message("如果该邮箱需要验证，新的验证邮件会在几分钟内发送。", "success");
  } catch (error) {
    message(error.message, "error");
  }
};

$("#loginForm").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  message("");
  try {
    const result = await api.login({
      email: form.elements.email.value,
      password: form.elements.password.value
    });
    showProfile(result.user);
    location.assign(safeNext());
  } catch (error) {
    $("#resendButton").hidden = error.code !== "EMAIL_UNVERIFIED";
    message(error.code === "EMAIL_UNVERIFIED" ? "请先打开验证邮件中的链接。" : error.message, "error");
  } finally {
    setBusy(form, false);
  }
};

$("#registerForm").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  message("");
  try {
    const result = await api.register({
      displayName: form.elements.displayName.value,
      email: form.elements.email.value,
      password: form.elements.password.value
    });
    if (result.verificationRequired) {
      showAuth("login");
      message("账户已创建，请查收验证邮件后再登录。", "success");
    } else {
      showProfile(result.user);
      location.assign(safeNext());
    }
  } catch (error) {
    message(error.message, "error");
  } finally {
    setBusy(form, false);
  }
};

$("#forgotForm").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  message("");
  try {
    await api.request("/api/auth/request-password-reset", {
      method: "POST",
      body: {email: form.elements.email.value}
    });
    message("如果该邮箱存在，重置邮件会在几分钟内发送。", "success");
  } catch (error) {
    message(error.message, "error");
  } finally {
    setBusy(form, false);
  }
};

$("#resetForm").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  message("");
  try {
    const result = await api.resetPassword(params.get("reset"), form.elements.password.value);
    showProfile(result.user);
    history.replaceState(null, "", "/account.html");
    message("密码已更新并已登录。", "success");
  } catch (error) {
    message(error.message, "error");
  } finally {
    setBusy(form, false);
  }
};

$("#logoutButton").onclick = async () => {
  await api.logout().catch(error => message(error.message, "error"));
  showAuth();
  message("已退出登录。", "success");
};

$("#exportButton").onclick = async () => {
  try {
    const payload = await api.request("/api/me/export");
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "knowledge-echo-data.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (error) {
    message(error.message, "error");
  }
};

$("#passwordButton").onclick = async () => {
  try {
    await api.request("/api/me/password", {
      method: "PUT",
      body: {
        currentPassword: $("#currentPassword").value,
        newPassword: $("#newPassword").value
      }
    });
    $("#currentPassword").value = "";
    $("#newPassword").value = "";
    message("密码已更新，其他设备的会话已退出。", "success");
  } catch (error) {
    message(error.message, "error");
  }
};

$("#deleteButton").onclick = async () => {
  const password = $("#deletePassword").value;
  if (!password) return message("请输入密码确认。", "error");
  if (!confirm("删除账户后无法恢复，确认继续？")) return;
  try {
    await api.request("/api/account", {method: "DELETE", body: {password}});
    await api.refreshSession();
    showAuth();
    message("账户已删除。", "success");
  } catch (error) {
    message(error.message, "error");
  }
};

api.ready.finally(renderAuth);
