import { apiRequest } from "./api.js";
import { getSelectedSchool, schoolUrl } from "./school-context.js";
import { requireVerifiedUser } from "./app-shell.js";

const config = window.SCHOOL_X_MODULE || {};
const selected = getSelectedSchool();
const $ = id => document.getElementById(id);
const title = $("moduleTitle"), label = $("schoolLabel"), form = $("recordForm");
const fieldsHost = $("recordFields"), recordsHost = $("records"), message = $("message");
const refresh = $("refreshRecords"), back = $("backSchool");
const endpoint = config.endpoint || `/api/modules/${encodeURIComponent(config.key || "")}`;
const fieldTypes = config.fieldTypes || {};
const selectOptions = config.selectOptions || {};
const longFields = new Set(config.longFields || ["description","notes","remarks","message","teacherRemark","principalRemark","instructions","objectives","activities","resources"]);
const numericFields = new Set(config.numericFields || ["amount","maximumScore","score","minimumScore","gradePoint","copies","availableCopies","capacity","quantity","reorderLevel","lateFeeAmount","salary","hours","basicSalary","allowances","deductions","netSalary","durationMinutes","questionCount","weekNumber","totalMarks"]);
const dateFields = new Set(config.dateFields || ["recordDate","applicationDate","startDate","endDate","dueDate","paymentDate","expenseDate","completionDate","employmentDate","periodStart","periodEnd","publishDate","dateOfBirth","leaveStart","leaveEnd","examDate","lessonDate","eventDate","lessonDate","eventDate"]);
const required = new Set(config.requiredFields || []);

function humanize(value) {
  return String(value).replace(/([A-Z])/g, " $1").replace(/[-_]/g, " ").replace(/^./, c => c.toUpperCase());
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
  lab.textContent = humanize(name) + (required.has(name) ? " *" : "");
  let input;
  const choices = selectOptions[name];
  if (Array.isArray(choices)) {
    input = document.createElement("select");
    const blank = document.createElement("option");
    blank.value = ""; blank.textContent = `Select ${humanize(name).toLowerCase()}`;
    input.append(blank);
    for (const choice of choices) {
      const opt = document.createElement("option");
      if (typeof choice === "string") { opt.value = choice; opt.textContent = humanize(choice); }
      else { opt.value = choice.value; opt.textContent = choice.label; }
      input.append(opt);
    }
  } else if (longFields.has(name)) {
    input = document.createElement("textarea");
    input.rows = 3;
  } else {
    input = document.createElement("input");
    input.type = fieldTypes[name] || (numericFields.has(name) ? "number" : dateFields.has(name) ? "date" : timeFields.has(name) ? "time" : name === "email" ? "email" : name.toLowerCase().includes("phone") ? "tel" : "text");
    if (input.type === "number") { input.min = "0"; input.step = "any"; }
  }
  input.id = lab.htmlFor;
  input.name = name;
  input.autocomplete = name === "email" ? "email" : "off";
  input.required = required.has(name);
  if (name === "studentIds" || name === "selectedFeeIds") input.placeholder = "Enter comma-separated IDs";
  wrap.append(lab,input);
  return wrap;
}
function renderRows(records) {
  recordsHost.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    const strong = document.createElement("strong"); strong.textContent = "No records yet";
    const p = document.createElement("p"); p.textContent = "Records saved for this school will appear here.";
    empty.append(strong,p); recordsHost.append(empty); return;
  }
  const keys = (config.tableFields && config.tableFields.length ? config.tableFields : config.fields).slice(0,7);
  const table = document.createElement("div"); table.className = "table-wrap";
  const t = document.createElement("table"); t.className = "data-table";
  const thead = document.createElement("thead"), trh = document.createElement("tr");
  for (const k of keys) { const th=document.createElement("th"); th.textContent=humanize(k); trh.append(th); }
  const created=document.createElement("th"); created.textContent="Created"; trh.append(created);
  thead.append(trh); t.append(thead);
  const tbody=document.createElement("tbody");
  for (const record of records) {
    const tr=document.createElement("tr");
    for (const k of keys) {
      const td=document.createElement("td");
      let value=record[k];
      if (Array.isArray(value)) value=value.join(", ");
      if (k.toLowerCase().includes("amount") && value !== undefined && value !== null) value=Number(value).toLocaleString();
      td.textContent=value == null || value === "" ? "—" : String(value);
      tr.append(td);
    }
    const td=document.createElement("td");
    td.textContent=record.createdAt ? new Date(record.createdAt).toLocaleDateString() : "—";
    tr.append(td); tbody.append(tr);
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
title.textContent = config.title || "School records";
document.title = `${config.title || "School records"} | SCHOOL X`;
label.textContent = `${selected.schoolName || "Selected school"} · ${selected.schoolId || ""}`;
back.href = schoolUrl("school-dashboard.html", selected);
if (!selected.schoolId) location.replace("./dashboard.html");
for (const field of config.fields || []) fieldsHost.append(makeField(field));
if (config.description) {
  const description = document.getElementById("moduleDescription");
  if (description) description.textContent = config.description;
}
requireVerifiedUser(async user => {
  await loadRecords(user);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const data = {};
      for (const field of config.fields || []) {
        const el = form.elements.namedItem(field);
        if (!el || el.value.trim() === "") continue;
        if (["studentIds","selectedFeeIds","classIds","subjectIds"].includes(field)) {
          data[field] = el.value.split(",").map(v => v.trim()).filter(Boolean);
        } else if (el.type === "number") data[field] = Number(el.value);
        else data[field] = el.value.trim();
      }
      const payload = config.directBody ? {schoolId:selected.schoolId,...data} : {schoolId:selected.schoolId,data};
      await apiRequest(endpoint, {user, method:"POST", body:payload});
      form.reset();
      showMessage(config.successMessage || "Record saved successfully.", "success");
      await loadRecords(user);
    } catch (error) {
      showMessage(`Record was not saved: ${error.message}`, "error");
    } finally { submit.disabled = false; }
  });
  refresh.addEventListener("click", () => loadRecords(user));
});
