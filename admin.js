const api = window.KnowledgeEchoAPI;
const $ = selector => document.querySelector(selector);
let cases = [];
let selectedId = null;

function message(text, type = "") {
  const element = $("#message");
  element.textContent = text;
  element.className = `notice ${type}`.trim();
  element.hidden = !text;
}

function setEditorEnabled(enabled) {
  $("#entryEditor").disabled = !enabled;
  $("#dataEditor").disabled = !enabled;
  $("#saveDraft").disabled = !enabled;
  $("#savePublish").disabled = !enabled;
  $("#unpublish").disabled = !enabled;
}

function renderCaseList() {
  const list = $("#caseList");
  list.replaceChildren();
  for (const item of cases) {
    const button = document.createElement("button");
    button.type = "button";
    button.classList.toggle("on", item.entry.id === selectedId);
    button.textContent = item.entry.title || item.entry.id;
    const detail = document.createElement("small");
    detail.textContent = `${item.public ? "已公开" : "未公开"} · ${item.data.dataStatus || "未知状态"} · ${item.entry.id}`;
    button.append(detail);
    button.onclick = () => selectCase(item.entry.id);
    list.append(button);
  }
}

function selectCase(id) {
  const item = cases.find(entry => entry.entry.id === id);
  if (!item) return;
  selectedId = id;
  $("#entryEditor").value = JSON.stringify(item.entry, null, 2);
  $("#dataEditor").value = JSON.stringify(item.data, null, 2);
  $("#editorStatus").textContent = `${id} · ${item.public ? "公开" : "草稿"} · 更新于 ${new Date(item.updatedAt).toLocaleString("zh-CN")}`;
  setEditorEnabled(true);
  renderCaseList();
}

function newCase() {
  const id = `draft-case-${Date.now()}`;
  const now = new Date().toISOString().slice(0, 10);
  const entry = {
    id,
    title: "未命名案例",
    domain: "未分类",
    status: "internal",
    sourceStatus: "demo",
    templateIds: ["article"],
    payload: `${id}.json`,
    preview: "product_canvas",
    display: {}
  };
  const data = {
    schemaVersion: "1.0.0",
    id,
    dataStatus: "demo",
    title: "未命名案例",
    cover: {kind: "preset", id: "cervical_cover", alt: "案例封面"},
    tags: [],
    answer: {
      platform: "zhihu",
      title: "待填写问题",
      author: {name: "待填写作者"},
      summary: {text: "待填写摘要。", origin: {kind: "demo"}}
    },
    nodes: [{
      id: "overview",
      title: "主题简介",
      description: "待填写知识节点。",
      presentation: {type: "article"},
      blocks: [{
        id: "overview-copy",
        type: "paragraph",
        text: "待填写正文。",
        origin: {kind: "demo"}
      }]
    }],
    entryNodeId: "overview",
    relations: [],
    sourceFragments: [],
    comments: [],
    recommendedQuestions: []
  };
  cases.unshift({entry, data, public: false, updatedAt: now});
  selectedId = id;
  $("#entryEditor").value = JSON.stringify(entry, null, 2);
  $("#dataEditor").value = JSON.stringify(data, null, 2);
  $("#editorStatus").textContent = `${id} · 新草稿`;
  setEditorEnabled(true);
  renderCaseList();
}

async function refresh() {
  const [metrics, casePayload, runs] = await Promise.all([
    api.request("/api/admin/metrics"),
    api.request("/api/admin/cases"),
    api.request("/api/admin/ai-runs")
  ]);
  cases = casePayload.cases;
  $("#metricUsers").textContent = metrics.users;
  $("#metricCases").textContent = metrics.cases;
  $("#metricAi").textContent = metrics.aiRuns24h;
  renderCaseList();
  const tbody = $("#aiRuns");
  tbody.replaceChildren();
  for (const run of runs.runs) {
    const row = document.createElement("tr");
    for (const value of [
      new Date(run.createdAt).toLocaleString("zh-CN"),
      run.caseId,
      run.status,
      run.model || "—",
      run.latencyMs == null ? "—" : `${run.latencyMs} ms`,
      run.question
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    tbody.append(row);
  }
  if (!runs.runs.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "暂无 AI 运行记录。";
    row.append(cell);
    tbody.append(row);
  }
  if (cases.length && !cases.some(item => item.entry.id === selectedId)) selectCase(cases[0].entry.id);
}

async function save(publish) {
  let entry;
  let data;
  try {
    entry = JSON.parse($("#entryEditor").value);
    data = JSON.parse($("#dataEditor").value);
  } catch (error) {
    return message(`JSON 解析失败：${error.message}`, "error");
  }
  try {
    message("正在校验并保存…");
    await api.request(`/api/admin/cases/${encodeURIComponent(entry.id)}`, {
      method: "PUT",
      body: {entry, data, publish}
    });
    selectedId = entry.id;
    await refresh();
    selectCase(entry.id);
    message(publish ? "案例已通过校验并公开。" : "草稿已保存。", "success");
  } catch (error) {
    const details = Array.isArray(error.details) ? `\n${error.details.slice(0, 12).join("\n")}` : "";
    message(`${error.message}${details}`, "error");
  }
}

async function togglePublic(publish) {
  if (!selectedId) return;
  try {
    await api.request(`/api/admin/cases/${encodeURIComponent(selectedId)}/publish`, {
      method: "PATCH",
      body: {publish}
    });
    await refresh();
    selectCase(selectedId);
    message(publish ? "案例已公开。" : "案例已撤回。", "success");
  } catch (error) {
    message(error.message, "error");
  }
}

$("#newButton").onclick = newCase;
$("#saveDraft").onclick = () => save(false);
$("#savePublish").onclick = () => save(true);
$("#unpublish").onclick = () => togglePublic(false);
$("#importInput").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const bundle = JSON.parse(await file.text());
    if (!bundle.entry || !bundle.data) throw new Error("文件需要包含 entry 和 data");
    cases.unshift({entry: bundle.entry, data: bundle.data, public: false, updatedAt: new Date().toISOString()});
    selectedId = bundle.entry.id;
    $("#entryEditor").value = JSON.stringify(bundle.entry, null, 2);
    $("#dataEditor").value = JSON.stringify(bundle.data, null, 2);
    $("#editorStatus").textContent = `${bundle.entry.id} · 已导入，尚未保存`;
    setEditorEnabled(true);
    renderCaseList();
    message("JSON 已载入编辑器，请检查后保存。", "success");
  } catch (error) {
    message(`导入失败：${error.message}`, "error");
  } finally {
    event.target.value = "";
  }
};

api.ready.finally(async () => {
  $("#loading").hidden = true;
  try {
    const user = await api.refreshSession();
    if (!user || user.role !== "admin") {
      $("#denied").hidden = false;
      return;
    }
    $("#console").hidden = false;
    await refresh();
  } catch (error) {
    $("#denied").hidden = false;
    message(error.message, "error");
  }
});
