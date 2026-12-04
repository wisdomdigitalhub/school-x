import { apiRequest } from "./api.js";
import { getSelectedSchool, schoolUrl } from "./school-context.js";
import { requireVerifiedUser } from "./app-shell.js";

const config = window.SCHOOL_X_MODULE;
const selected = getSelectedSchool();
const title = document.getElementById("moduleTitle");
const label = document.getElementById("schoolLabel");
const form = document.getElementById("recordForm");
const fieldsHost = document.getElementById("recordFields");
const recordsHost = document.getElementById("records");
const message = document.getElementById("message");
const refresh = document.getElementById("refreshRecords");
const back = document.getElementById("backSchool");
const endpoint = config.endpoint || `/api/modules/${encodeURIComponent(config.key)}`;

function humanize(value) {
  return value.replace(/([A-Z])/g, " $1").replace(/[-_]/g, " ").replace(/^./, c => c.toUpperCase());
}
function showMessage(text, kind="info") {
  message.textContent = text;
  message.className = `notice show ${kind}`;
}
function makeField(name) {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const lab = document.createElement("label");
  lab.htmlFor = `field-${name}`;
  lab.textContent = humanize(name);
  const input = document.createElement("input");
  input.id = lab.htmlFor;
  input.name = name;
  input.type = ["amount","maximumScore","score","minimumScore","gradePoint","copies","availableCopies","capacity","quantity","reorderLevel"].includes(name) ? "number" :
    ["recordDate","applicationDate","startDate","endDate","dueDate","paymentDate","expenseDate","completionDate","employmentDate","periodStart","periodEnd","publishDate"].includes(name) ? "date" :
    name === "email" ? "email" : "text";
  if (input.type === "number") { input.min = "0"; input.step = "any"; }
  if (["message","description","notes","remarks","teacherRemark","principalRemark","address","settingValue"].includes(name)) input.placeholder = `Enter ${humanize(name).toLowerCase()}`;
  if (["applicantName","applicationNumber","name","recordDate","studentName","title","fullName","firstName","lastName","description","itemName","settingName"].includes(name) || (config.requiredFields || []).includes(name)) input.required = true;
  wrap.append(lab,input);
  return wrap;
}
function renderRows(records) {
  recordsHost.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    const strong = document.createElement("strong");
    strong.textContent = "No records yet";
    const p = document.createElement("p");
    p.textContent = "Records saved for this school will appear here.";
    empty.append(strong,p);
    recordsHost.append(empty);
    return;
  }
  const table = document.createElement("div");
  table.className = "table-wrap";
  const t = document.createElement("table");
  t.className = "data-table";
  const keys = config.fields.slice(0,5);
  const thead = document.createElement("thead");
  const trh = document.createElement("tr");
  for (const k of keys) { const th=document.createElement("th"); th.textContent=humanize(k); trh.append(th); }
  const actionHead=document.createElement("th"); actionHead.textContent="Created"; trh.append(actionHead);
  thead.append(trh); t.append(thead);
  const tbody = document.createElement("tbody");
  for (const record of records) {
    const tr=document.createElement("tr");
    for (const k of keys) { const td=document.createElement("td"); td.textContent=record[k] == null ? "—" : String(record[k]); tr.append(td); }
    const td=document.createElement("td"); td.textContent=record.createdAt ? new Date(record.createdAt).toLocaleDateString() : "—"; tr.append(td);
    tbody.append(tr);
  }
  t.append(tbody); table.append(t); recordsHost.append(table);
}
async function loadRecords(user) {
  recordsHost.textContent = "Loading records…";
  try {
    const result = await apiRequest(`${endpoint}?schoolId=${encodeURIComponent(selected.schoolId)}`, {user});
    const rows = config.recordsKey ? result[config.recordsKey] : result.records;
    renderRows(Array.isArray(rows) ? rows : []);
  } catch (error) {
    recordsHost.textContent = "";
    showMessage(`Records could not be loaded: ${error.message}`, "error");
  }
}
title.textContent = config.title;
document.title = `${config.title} | SCHOOL X`;
label.textContent = `${selected.schoolName} · ${selected.schoolId}`;
back.href = schoolUrl("school-dashboard.html", selected);
if (!selected.schoolId) location.replace("./dashboard.html");
for (const field of config.fields) fieldsHost.append(makeField(field));
requireVerifiedUser(async user => {
  await loadRecords(user);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const data = {};
      for (const field of config.fields) {
        const el = form.elements.namedItem(field);
        if (el && el.value.trim() !== "") data[field] = field === "studentIds" ? el.value.split(",").map(v => v.trim()).filter(Boolean) : (el.type === "number" ? Number(el.value) : el.value.trim());
      }
      const payload = config.directBody ? {schoolId:selected.schoolId,...data} : {schoolId:selected.schoolId,data};
      await apiRequest(endpoint, {user, method:"POST", body:payload});
      form.reset();
      showMessage("Record saved successfully.", "success");
      await loadRecords(user);
    } catch (error) {
      showMessage(`Record was not saved: ${error.message}`, "error");
    } finally { submit.disabled = false; }
  });
  refresh.addEventListener("click", () => loadRecords(user));
});
