"use strict";

const page = document.getElementById("content");
const login = document.getElementById("login");
const workspace = document.getElementById("workspace");
const logoSource = document.querySelector(".logo").getAttribute("src");
const dialog = document.getElementById("dialog");
const toast = document.getElementById("toast");
const storageKey = "pln-ims-preview-v1";
const sessionKey = "pln-ims-account-v2";
const samplePassword = "ims-demo";

const sampleFindings = [
    { id: "017", iso: "ISO 9001 · 8.5.1", title: "Distribusi revisi prosedur belum konsisten", pic: "Dewi Larasati", due: "29 Des 2026", dueDate: "2026-12-29", category: "NC Minor" },
    { id: "018", iso: "ISO 9001 · 7.1.5", title: "Rekaman kalibrasi alat belum lengkap", pic: "Dewi Larasati", due: "30 Des 2026", dueDate: "2026-12-30", category: "NC Major" },
    { id: "019", iso: "ISO 14001 · 8.1", title: "Pelabelan area kerja perlu ditingkatkan", pic: "Dewi Larasati", due: "—", dueDate: "", category: "Observasi" }
];
const demo = {
  findings: [],
  finalized: false,
  audit: createAuditScenario(),
  samples: sampleSettings(),
  documentSystem: createDocumentScenario(),
  external: createExternalScenario(), workflowVersion: 4
};

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return structuredClone(demo);
    const prior = JSON.parse(saved);
    if (prior.workflowVersion === demo.workflowVersion) return prior;
    if (prior.workflowVersion === 3) return { ...prior, workflowVersion: 4 };
    const migrated = structuredClone(demo);
    migrated.documentSystem = prior.documentSystem || migrated.documentSystem;
    migrated.samples.questionAdditions = prior.samples?.questionAdditions || [];
    migrated.samples.externalAccess = prior.samples?.externalAccess ?? true;
    if (prior.audit?.draft) {
      migrated.audit.draft = { ...prior.audit.draft, lead: "" };
      migrated.audit.saved = Boolean(prior.audit.saved);
      migrated.audit.letter = prior.audit.letter || "";
    }
    if (Array.isArray(prior.findings)) migrated.findings = prior.findings;
    for (const finding of migrated.findings) {
      if (finding.category === "Observasi") { finding.due = "—"; finding.dueDate = ""; }
      const priorFollow = prior.audit?.followups?.[finding.id];
      if (priorFollow?.version) finding.lkpk = { cause: priorFollow.cause, correction: priorFollow.correction, correctionEvidence: priorFollow.correctionEvidence,
        action: priorFollow.action, evidence: priorFollow.evidence };
    }
    migrated.external.files = prior.external?.files || {};
    if (prior.external?.result) {
      migrated.external.status = "assigned";
      migrated.external.findings.push({ id: "001", title: prior.external.result, category: prior.external.category || "NC Minor",
        iso: prior.external.reference?.startsWith("ISO 9001 · ") ? prior.external.reference : "ISO 9001 · 7.5",
        pic: "Dewi Larasati", dueDate: "", due: "—", lkpk: { action: prior.external.action || "" } });
    }
    return migrated;
  } catch {
    return structuredClone(demo);
  }
}

let state = prepareWorkspace(load());
let storedAuditSnapshot = structuredClone(auditLogBefore());
let screen;
let role;
let loginType = "internal";
let selectedAccount = "planner";
let toastTimer;
let pendingForm;
let savingForm = false;
const expandedModules = { audit: true, documents: true };

const roles = {
  planner: "SMT HO",
  internal: "Lead Auditor",
  auditor: "Auditor internal",
  external: "Lead Auditor eksternal",
  externalMember: "Auditor eksternal · Sucofindo",
  externalBsi: "Lead Auditor eksternal · BSI",
  externalBsiMember: "Auditor eksternal · BSI",
  externalChesna: "Lead Auditor eksternal · Chesna",
  externalChesnaMember: "Auditor eksternal · Chesna",
  auditee: "Auditee",
  reviewerUnit: "MR Unit",
  corporate: "MR Korporat",
  smt: "SMT Unit",
  admin: "Admin Sistem",
  itd: "Admin ITD",
  writer: "Penyusun dokumen",
  reviewer: "Reviewer dokumen",
  approver: "Approver dokumen",
  controller: "Document Controller"
};
const accounts = {
  planner: { name: "Nadia Wirawan", email: "nadia@pln.example", group: "internal", initials: "NW" },
  internal: { name: "Aditya Pratama", email: "aditya@pln.example", group: "internal", initials: "AP" },
  auditor: { name: "Faris Pradana", email: "faris@pln.example", group: "internal", initials: "FP" },
  auditee: { name: "Dewi Larasati", email: "dewi@pln.example", group: "internal", initials: "DL", unitCodes: ["PLT-A", "HO"] },
  reviewerUnit: { name: "Maya Hapsari", email: "maya@pln.example", group: "internal", initials: "MH", unitCodes: ["PLT-A"] },
  corporate: { name: "Yoga Santoso", email: "yoga@pln.example", group: "internal", initials: "YS" },
  smt: { name: "Tari Sasmita", email: "tari@pln.example", group: "internal", initials: "TS", unitCodes: ["PLT-A", "HO"] },
  admin: { name: "Bagus Saputra", email: "bagus@pln.example", group: "internal", initials: "BS" },
  itd: { name: "Tegar Dwi", email: "tegar@pln.example", group: "internal", initials: "TD" },
  writer: { name: "Siti Rahma", email: "siti@pln.example", group: "internal", initials: "SR" },
  reviewer: { name: "Galih Wibowo", email: "galih@pln.example", group: "internal", initials: "GW" },
  approver: { name: "Intan Ayu", email: "intan@pln.example", group: "internal", initials: "IA" },
  controller: { name: "Dimas Wicaksono", email: "dimas@pln.example", group: "internal", initials: "DW" },
  external: { name: "Satria Mahendra", email: "satria@sertifikasi.example", group: "external", initials: "SM" },
  externalMember: { name: "Arum Sari", email: "arum@sucofindo.example", group: "external", initials: "AS" },
  externalBsi: { name: "Rama Irawan", email: "rama@bsi.example", group: "external", initials: "RI" },
  externalBsiMember: { name: "Hana Utami", email: "hana@bsi.example", group: "external", initials: "HU" },
  externalChesna: { name: "Ardi Saputra", email: "ardi@chesna.example", group: "external", initials: "AS" },
  externalChesnaMember: { name: "Dita Putri", email: "dita@chesna.example", group: "external", initials: "DP" }
};
for (const organization of state.samples.organizations || []) registerPreviewOrganization(organization);
restorePreviewSession();
screen = role ? "dashboard" : "login";
const states = {
  draft: { text: "Belum ditetapkan", tone: "warning" },
  assigned: { text: "Terjadwal", tone: "neutral" },
  running: { text: "Berlangsung", tone: "warning" },
  closing: { text: "Finalisasi LKPK", tone: "warning" },
  final: { text: "LKPK terbit", tone: "success" }
};

const iconPaths = {
  eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="m4 4 16 16M10 6.3c.65-.18 1.32-.3 2-.3 5.5 0 9 6 9 6a21 21 0 0 1-3 3.4M6.2 7.9A20 20 0 0 0 3 12s3.5 6 9 6c1.14 0 2.2-.25 3.18-.65"/>',
  checklist: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10H15m-6.5 4H15m-6.5 4H12"/>',
  external: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M9 6V4h6v2M4 12h16m-10 0v2h4v-2"/>',
  files: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6"/>',
  arrow: '<path d="m10 6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.01"/>'
};
const figmaIcons = { dashboard: "pln-dashboard.svg", workspace: "pln-workspace.svg", search: "pln-search.svg" };

function icon(name) {
  if (figmaIcons[name]) return '<img class="figma-icon" src="' + figmaIcons[name] + '" width="16" height="16" alt="">';
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]}</svg>`;
}

function escapeHTML(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function button(label, action, kind = "", extra = "") {
  return `<button type="button" class="button ${kind}" data-action="${action}" ${extra}>${label}</button>`;
}

function badge(label, tone = "") {
  return `<span class="badge ${tone}">${label}</span>`;
}

function categoryBadge(category, label = category) {
  const tone = { "NC Major": "danger", "NC Minor": "warning", "Observasi": "", "Dibatalkan": "neutral" };
  return badge(escapeHTML(label), tone[category]);
}

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("visible");
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3300);
}

function commit(message) {
  certificateNotices();
  recordAuditChanges(message);
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  render();
  if (message) notify(message);
}

function focusOpenContent() {
  const heading = screen === "internal-follow" && focusedFollowUp ? page.querySelector("[data-follow-heading]") : null;
  (heading || page).focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "nearest" });
}

function go(target, findingId) {
  if (!canOpen(target)) return;
  focusedFollowUp = target === "internal-follow" && activeInternalFindings().some(finding => finding.id === findingId) ? findingId : "";
  setMobileNavigation(false);
  screen = target;
  render(false);
  window.scrollTo({ top: 0 });
  focusOpenContent();
}

function enterAccount(account, target = "dashboard", findingId) {
  const builtIn = Object.hasOwn(accounts, account);
  const user = builtIn ? null : directoryPerson(account);
  const first = user?.active && user.grants.find(grant => resolvePreviewGrant(grant) &&
    (grant.unit || [...state.auditUnits, ...state.externalAudits].some(row => previewGrantMatches(grant, row))));
  if (!builtIn && !first) return false;
  activeIdentity = account;
  activeGrant = "";
  if (builtIn) role = account;
  else selectPreviewRole(first.id);
  savePreviewSession();
  go(target, findingId);
  return true;
}

function canOpen(target) {
  if (!role) return target === "login";
  if (target === "dashboard" || target === "sample-guide") return true;
  if (!previewRouteAllowed(target)) return false;
  if (target === "access-management") return accessIsAdmin();
  if (target === "audit-log") return accessIsAdmin();
  if (target === "audit-report") return ["planner", "corporate", "smt", "reviewerUnit", "auditor", "internal"].includes(role);
  if (target === "docs") return canOpen("external-detail") && state.external.status !== "draft";
  if (target === "external-list") return !directoryPerson() && role === "planner" || visibleExternalAudits().length > 0;
  if (target === "external-detail") return visibleExternalAudits().some(row => row.id === state.activeExternal);

  return canOpenInternal(target) || canOpenDocuments(target);
}

function header(title, detail, status = "") {
  return `<div class="heading"><div><h1>${title}</h1><p>${detail}</p></div>${status}</div>`;
}

function steps(labels, active) {
  return `<ol class="stepper" aria-label="Tahapan audit">
    ${labels.map((label, index) => {
      const progress = index < active ? "done" : index === active ? "active" : "";
      return `<li class="step ${progress}" ${index === active ? 'aria-current="step"' : ""}>
        <span class="step-number" aria-hidden="true">${progress === "done" ? icon("check") : index + 1}</span>
        ${label}${progress === "done" ? '<span class="sr-only">, selesai</span>' : ""}
      </li>`;
    }).join("")}
  </ol>`;
}

function facts(items, modifier = "") {
  return `<dl class="facts ${modifier}">${items.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
}

function note(title, content, tone = "") {
  return `<div class="note ${tone}">${icon(tone === "success" ? "check" : "info")}<div><strong>${title}</strong><span>${content}</span></div></div>`;
}

function actions(message, buttons = "") {
  return `<div class="actionbar toolbar">${message ? `<p>${message}</p>` : ""}${buttons ? `<div class="actions">${buttons}</div>` : ""}</div>`;
}

function panel(title, body, description = "") {
  return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${description ? `<p>${description}</p>` : ""}</div></div>${body}</section>`;
}


function table(items, editable) {
  return `<div class="table-wrap" tabindex="0" aria-label="${editable ? "Gulir rekap temuan" : "Gulir temuan aktif"}"><table aria-label="${editable ? "Rekap temuan" : "Temuan aktif LKPK"}">
    <thead><tr><th scope="col">Temuan / ISO</th><th scope="col">Uraian akhir</th><th scope="col">Kategori</th><th scope="col">PIC auditee</th><th scope="col">Tenggat</th>${editable ? '<th scope="col" class="row-action">Aksi</th>' : ""}</tr></thead>
    <tbody>${items.length ? items.map(item => `<tr data-finding="${item.id}" tabindex="-1">
        <td class="row-identity"><strong>${item.id}</strong><span class="meta">${escapeHTML(item.iso)}</span></td>
      <td class="row-name">${escapeHTML(item.title)}</td>
      <td>${categoryBadge(item.category)}</td><td>${escapeHTML(item.pic)}</td><td class="date">${item.due}</td>
      ${editable ? `<td class="row-action">${button("Ubah temuan", "edit", "small", `data-id="${item.id}" aria-label="Ubah temuan ${item.id}"`)}</td>` : ""}
    </tr>`).join("") : '<tr><td colspan="5">Tidak ada temuan aktif pada rekap ini.</td></tr>'}</tbody>
  </table></div>`;
}

function internal() {
  return header("LKPK Audit Internal", currentAuditMeta(), auditStatus()) + lkpkView(false);
}

function createExternalScenario() {
  return { status: "draft", findings: [], files: {}, checklist: null, lkpk: createLkpk(), date: "2026-09-21" };
}

function externalList() {
  const groups = new Map();
  for (const ext of visibleExternalAudits()) {
    const key = ext.group ? ext.body : "Audit eksternal mandiri";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ext);
  }
  const groupsMarkup = [...groups].map(([label, entries]) => panel(escapeHTML(label), entries.map(ext =>
    '<article class="dash-item"><div><h3>' + escapeHTML(ext.unit) + '</h3><p class="meta">' +
    escapeHTML(ext.id + " · " + ext.body + " · " + ext.standards.join(", ") + " · " + auditDateLabel(ext)) + '</p>' +
    badge(states[ext.status].text, states[ext.status].tone) + '</div>' +
    actionLink("Buka audit", "ops-open-external", ext.id, "small") + '</article>').join(""))).join("");
  return header(role === "planner" ? "Monitoring audit eksternal" : "Audit eksternal", "Hasil audit dan penugasan lembaga sertifikasi",
    role === "planner" ? button("Buat Audit Eksternal", "ops-add-external", "primary") : "") +
    '<div class="stack">' + (groupsMarkup || note("Belum ada penugasan", "Audit yang ditetapkan akan muncul di sini.")) +
    (["planner", "corporate"].includes(role) ? summaryPanel(true) : "") + '</div>';
}

function externalDetail() {
  const ext = state.external;
  const status = states[ext.status];
  const editable = isExternalActor() && ext.status === "running";
  const draft = role === "planner" && ext.status === "draft";
  const canReschedule = role === "planner" && ext.status === "assigned";
  const activeFindings = ext.findings.filter(item => item.category !== "Dibatalkan");
  const summary = panel("Penugasan lembaga sertifikasi", `<div class="panel-body">${facts([["Lembaga", escapeHTML(ext.body)], ["Lead Auditor", accounts[externalLead(ext)].name],
    ["Anggota", externalTeam(ext).slice(1).map(actor => accounts[actor].name).join(", ") || "—"],
    ["Jadwal", escapeHTML(auditDateLabel(ext))], ["Audit Plan lembaga", escapeHTML(ext.plan?.name || "Belum diunggah")]], "inline")}
    ${ext.plan ? button("Unduh Audit Plan lembaga", "external-plan-download", "small") : ""}</div>`);
  const checklist = ext.checklist ? checklistMarkup(ext.checklist, true) : "";
  const intro = header("Audit Eksternal", externalMeta(), badge(status.text, status.tone));
  if (["closing", "final"].includes(ext.status)) return intro + `<div class="section-gap">${button("Dokumen audit", "docs", "small")}</div>` + lkpkView(true);
  return `${intro}<div class="stack">${summary}${["assigned", "running"].includes(ext.status) ? panel("Temuan eksternal", `${table(activeFindings, false)}${editable && activeFindings.length ? `<div class="panel-body actions">${activeFindings.map(item => actionLink("Ubah " + item.id, "external-edit", item.id, "small")).join("")}</div>` : ""}`) : ""}${checklist}</div>
    ${actions("", button("Kembali ke daftar", "external-list") + (draft ? button("Tetapkan jadwal", "external-schedule", "primary") : "") +
      (canReschedule ? button("Revisi jadwal eksternal", "external-reschedule", "primary") : "") +
      (isExternalActor() && ext.status === "assigned" && !ext.tentative ? button("Audit dimulai", "external-start", "primary") : "") +
      (editable ? button("Catat temuan", "external-record") + (!ext.checklist ? button("Gunakan checklist opsional", "external-checklist") : "") +
        (role === externalLead(ext) ? button("Finalisasi LKPK", "external-finish", "primary") : "") : "") +
      (canOpen("docs") ? button("Dokumen audit", "docs") : ""))}`;
}

function documentView() {
  const items = [["report", "Laporan Audit Eksternal"], ["lkpk", "LKPK"]];
  const docs = items.map(([key, title]) => {
    const versions = repositoryVersions(key);
    const file = versions.at(-1);
    return `<article class="document-row"><div><h3>${title}</h3><p class="meta">${file ? `${escapeHTML(file.name)} · Versi ${versions.length}` : "Belum diunggah"}</p></div>
      <div class="actions">${file ? actionLink("Lihat versi", "repository-history", key, "small") : ""}${role === "planner" || isExternalActor() ? button(file ? "Ganti berkas" : "Unggah berkas", "upload", file ? "small" : "", `data-id="${key}" aria-label="${file ? "Ganti" : "Unggah"} ${title}"`) : ""}</div></article>`;
  }).join("");
  return `${header("Dokumen audit", externalMeta())}
    <div class="layout"><div class="stack document-grid">${docs}</div>
    <aside class="stack context">${note("Repository contoh", "SMT HO dan auditor eksternal dapat mengunggah laporan dan LKPK. Versi sebelumnya tetap tersedia di browser ini.")}</aside></div>
    ${actions("Pastikan berkas sesuai dengan jenis dokumen dan nomor audit.", button("Kembali ke audit", "external-detail"))}`;
}

function repositoryVersions(id) {
  const current = state.external.files[id];
  return Array.isArray(current) ? current : current ? [{ name: current, sample: false }] : [];
}

function repositoryHistory(id) {
  if (!canOpen("docs") || !["report", "lkpk"].includes(id)) return;
  const title = id === "report" ? "Laporan Audit Eksternal" : "LKPK";
  const versions = repositoryVersions(id);
  if (!versions.length) return;
  const rows = versions.map((version, i) => `<article class="dash-item"><div><h3>Versi ${i + 1}</h3><p class="meta">${escapeHTML(version.name)}</p></div>${version.sample || version.fileId ? actionLink("Unduh PDF", "repository-pdf", `${id}:${i}`, "small") : badge("Nama berkas tersimpan pada versi lama")}</article>`).reverse().join("");
  openDialog(`Riwayat ${title}`, externalMeta(), rows, "Tutup", () => {});
}

async function repositoryPDF(key) {
  if (!canOpen("docs")) return;
  const [id, index] = key.split(":");
  if (!["report", "lkpk"].includes(id)) return;
  const version = repositoryVersions(id)[index];
  if (!version) return;
  if (version.fileId) {
    try {
      const file = await previewFileRequest("readonly", store => store.get(version.fileId));
      if (file && canOpen("docs")) return downloadPreviewBlob(version.name, file);
      return notify("Isi berkas tidak tersedia di penyimpanan browser ini.");
    } catch { return notify("Penyimpanan lokal tidak dapat dibuka."); }
  }
  if (!version.sample) return;
  const title = id === "report" ? "Laporan Audit Eksternal" : "LKPK Audit Eksternal";
  downloadSamplePDF(version.name, title, [externalMeta(), `Versi ${Number(index) + 1}`, version.result || "Ringkasan temuan audit contoh.", version.status]);
}

function externalTask() {
  if (!canOpen("external-detail")) return null;
  const ext = state.external;
  const lkpk = ext.lkpk;
  const assignee = { draft: "planner", assigned: externalLead(ext), running: externalLead(ext), closing: lkpk.stage === "shared" ? "smt" :
    lkpk.stage === "approval" ? lkpkRoute(true).find(actor => !lkpk.approvals[actor]) : externalLead(ext) }[ext.status];
  const mine = role === assignee || isExternalActor() && ["assigned", "running"].includes(ext.status) || role === "auditee" && ext.status === "closing" && ["shared", "revision"].includes(lkpk.stage);
  return { title: escapeHTML(ext.unit), meta: externalMeta(), route: "external-detail", phase: states[ext.status].text, tone: states[ext.status].tone,
    status: ext.status === "final" ? "complete" : mine ? "action" : "waiting", label: "Buka audit eksternal",
    instruction: mine ? "Buka audit untuk melihat tindakan yang tersedia." : "Pantau status audit eksternal." };
}

function workItems() {
  const order = { action: 0, waiting: 1, complete: 2 };
  const activeUnit = state.activeUnit;
  const activeExternal = state.activeExternal;
  const items = [];
  try {
    for (const row of visibleAuditUnits()) {
      state.activeUnit = row.id;
      const own = ownFollowUpTasks();
      items.push(...(own.length ? own : [internalTask()]).filter(Boolean).map(task => ({ ...task, unitId: row.id })));
    }
    for (const row of visibleExternalAudits()) {
      state.activeExternal = row.id;
      const task = externalTask();
      if (task) items.push({ ...task, externalId: row.id });
    }
  } finally {
    state.activeUnit = activeUnit;
    state.activeExternal = activeExternal;
  }
  const doc = documentTask();
  if (doc) items.push(doc);
  return items.sort((a, b) => order[a.status] - order[b.status]);
}
function taskLink(task) {
  const kind = task.status === "action" ? "primary small" : "small";
  if (task.externalId) return actionLink(task.label, "ops-open-external", task.externalId, kind);
  if (task.unitId) return actionLink(task.label, "ops-task", [task.unitId, task.route, task.findingId || ""].join(":"), kind);
  return button(task.label, task.route, kind);
}

const guides = {
  planner: { scope: "Program audit, Agenda 52 Weeks, dan monitoring audit eksternal.", steps: [
    ["Susun Audit Plan", "Pilih Lead Auditor, isi unit dan standar, lalu tinjau agenda harian."],
    ["Tetapkan program", "Masukkan nomor surat dari AMS secara manual. Pilih Tetapkan dan Kirim."],
    ["Pantau penugasan", "Jadwalkan pembekalan dan lihat hasil audit eksternal dari menu Audit Eksternal."]
  ] },
  internal: { scope: "Penugasan, pelaksanaan, persetujuan LKPK, dan verifikasi akhir tindak lanjut.", steps: [
    ["Tinjau penugasan", "Evaluasi Audit Plan, minta data bila perlu, lalu pilih Audit dimulai."],
    ["Sampaikan LKPK", "Lengkapi checklist dan temuan. Setelah pelaksanaan selesai, sampaikan LKPK kepada unit."],
    ["Buat LKPK dan verifikasi bukti", "Catat aksi Membuat setelah SMT Unit setuju. Pada tindak lanjut, verifikasi setelah Auditor yang bertugas selesai."]
  ] },
  auditor: { scope: "Persiapan, pelaksanaan, temuan, dan verifikasi bukti pada audit yang ditugaskan.", steps: [
    ["Lihat penugasan", "Periksa agenda dan minta data pendukung dari SMT Unit."],
    ["Catat temuan", "Isi checklist dan catatan pelaksanaan, lalu catat temuan serta kolom (12) untuk NC."],
    ["Verifikasi bukti", "Periksa bukti dari PIC Auditee. Bukti yang lolos diteruskan ke Lead Auditor."]
  ] },
  auditee: { scope: "Isian LKPK dan bukti tindak lanjut pada audit unit.", steps: [
    ["Tinjau LKPK", "Buka LKPK saat hasil sudah disampaikan. Baca temuan dan gunakan diskusi pada detail temuan bila diperlukan."],
    ["Lengkapi kolom Auditee", "Isi penyebab, koreksi, tindakan korektif, atau rencana perbaikan sesuai kategori."],
    ["Ajukan bukti internal", "Setelah LKPK terbit, kirim bukti pelaksanaan. Lengkapi dan kirim ulang bila Auditor atau Lead Auditor mengembalikan pengajuan."]
  ] },
  reviewerUnit: { scope: "Pengesahan LKPK area unit dan LKPK eksternal.", steps: [
    ["Pantau hasil audit", "Buka LKPK audit unit atau audit eksternal dari dasbor."],
    ["Tinjau LKPK", "Periksa temuan dan isian yang sudah disetujui SMT Unit."],
    ["Mengesahkan", "Konfirmasi LKPK setelah Lead Auditor mencatat aksi Membuat. Jika ada koreksi, pilih temuan yang perlu direvisi."]
  ] },
  corporate: { scope: "Ringkasan audit, persetujuan LKPK internal, dan notifikasi.", steps: [
    ["Buka ringkasan audit", "Pantau Agenda 52 Weeks dan status LKPK internal serta eksternal."],
    ["Tinjau LKPK internal", "Gunakan Mengetahui pada audit area unit atau Menyetujui pada audit area HO."],
    ["Lihat notifikasi", "Pantau penetapan program, terbitnya LKPK eksternal, dan penutupan otomatis audit internal."]
  ] },
  smt: { scope: "Persiapan unit, persetujuan hasil LKPK, dan pustaka dokumen.", steps: [
    ["Konfirmasi jadwal", "Beri tahu Auditee, catat penerimaan jadwal, dan unggah data pendukung sesuai permintaan auditor."],
    ["Tinjau hasil LKPK", "Periksa seluruh temuan serta kolom wajib sebelum menyetujui."],
    ["Setujui dan berkomitmen", "Centang komitmen tindak lanjut. LKPK dikunci dan diteruskan ke Lead Auditor."]
  ] },
  admin: { scope: "Akun contoh, peran khusus, bank pertanyaan, tenggat NC, dan akses auditor eksternal.", steps: [
    ["Buka Bank Pertanyaan", "Tambah pertanyaan contoh untuk checklist yang dihasilkan saat penetapan."],
    ["Atur tenggat NC", "Tentukan default Major dan Minor. Status lewat tenggat ditampilkan sebagai indikator."],
    ["Kelola akun dan penugasan", "Buka Manajemen Akun dan Hak Akses. Buat akun contoh, pilih peran, lalu tetapkan Audit Unit. Untuk auditor eksternal, gunakan menu Akses Eksternal."]
  ] },
  itd: { scope: "Audit log, peran khusus, dan penugasan akses.", steps: [
    ["Buka Audit Log", "Periksa riwayat perubahan berdasarkan pengguna dan waktu."],
    ["Tinjau perubahan", "Buka detail aktivitas untuk melihat nilai sebelum dan sesudah."],
    ["Atur penugasan", "Di Manajemen Akun dan Hak Akses, buat peran khusus dan tetapkan Audit Unit untuk akun yang tersedia."]
  ] },
  external: { scope: "Audit eksternal PT Sucofindo yang ditugaskan.", steps: [
    ["Buka penugasan", "Setelah SMT HO menetapkan jadwal, catat temuan dari akun contoh auditor eksternal."],
    ["Sampaikan hasil", "Buka Finalisasi LKPK dan teruskan hasil ke unit. Checklist dapat dipakai bila perlu."],
    ["Buat LKPK", "Catat aksi Membuat setelah SMT Unit setuju. MR Unit mengesahkan LKPK sebelum PDF terbit."]
  ] },

  writer: { scope: "Draf dokumen sendiri dan versi resmi yang diterbitkan.", steps: [
    ["Buat atau buka draf", "Pilih jenis dokumen, isi kode, judul, isi, dan lampiran jika diperlukan."],
    ["Ajukan untuk review", "Kirim draf ke Reviewer. Baca catatan dan revisi bila dikembalikan."],
    ["Kelola revisi", "Setelah dokumen terbit, buat revisi baru. Versi aktif tersedia sampai versi baru dipublikasikan."]
  ] },
  reviewer: { scope: "Dokumen yang menunggu review dan versi resmi di pustaka.", steps: [
    ["Buka pengajuan", "Pilih dokumen berstatus Menunggu review."],
    ["Periksa draf", "Periksa isi, metadata, dan lampiran."],
    ["Tentukan kelanjutan", "Teruskan ke Approver atau minta penyusun memperbaiki draf."]
  ] },
  approver: { scope: "Draf yang telah melewati review dan versi resmi.", steps: [
    ["Buka pengajuan", "Pilih dokumen berstatus Menunggu persetujuan."],
    ["Tinjau hasil review", "Periksa isi dan metadata sebelum memberi keputusan."],
    ["Setujui atau kembalikan", "Persetujuan meneruskan dokumen ke Document Controller untuk publikasi."]
  ] },
  controller: { scope: "Publikasi, versi resmi, arsip, dan riwayat formulir.", steps: [
    ["Pilih dokumen siap publikasi", "Buka dokumen yang telah disetujui Approver."],
    ["Publikasikan", "Konfirmasi publikasi. Jika ada versi terdahulu, versi itu masuk arsip."],
    ["Lihat distribusi dan formulir", "Buka versi resmi untuk mengunduh salinan. Riwayat pengisian mencantumkan versi rujukan."]
  ] }
};

function dashboard() {
  const tasks = workItems();
  const summary = [["Perlu tindakan", "action"], ["Menunggu pihak lain", "waiting"], ["Selesai", "complete"]]
    .map(([label, status]) => ({ label, status, items: tasks.filter(task => task.status === status) }));
  const card = task => `<article class="dash-item task-item"><div><h3>${task.title}</h3><span class="meta">${task.meta}</span><p>${task.instruction}</p></div>
    <div class="task-end">${badge(task.phase, task.tone)}${taskLink(task)}</div></article>`;
  const taskGroups = summary.filter(group => group.items.length || group.status === "action").map(group =>
    panel(group.label, group.items.length ? group.items.map(card).join("") : '<div class="panel-body"><p>Belum ada tugas yang perlu Anda tangani.</p></div>')).join("");
  const exports = canOpen("audit-report") ? panel("Rekap audit", '<div class="panel-body actions">' +
    button("Lihat rekap audit", "audit-report", "small") + actionLink("Ekspor Excel", "ops-summary-xlsx", "dashboard", "small") +
    actionLink("Ekspor PDF", "ops-summary-pdf", "dashboard", "small") + '</div>') : "";
  return `<div class="dashboard">
    ${header("Ringkasan pekerjaan", `Selamat datang, ${escapeHTML(actingName())}.`, button("Panduan skenario uji", "sample-guide", "small"))}
    <section class="dash-summary" aria-label="Ringkasan pekerjaan">
      ${summary.map(group => `<article class="panel"><div class="panel-body"><h2>${group.label}</h2><strong class="dash-number">${group.items.length}</strong></div></article>`).join("")}
    </section>
    <div class="layout">
      <div class="stack">${taskGroups}</div>
      <aside class="stack context" aria-label="Akses akun">
        <section class="panel"><div class="panel-accent"></div><div class="panel-body"><h2>Akses Anda</h2>${facts([["Peran", escapeHTML(currentPreviewRoleName())], ["Lingkup", currentPreviewContext() ? escapeHTML(currentAuditMeta()) : (guides[role] || guides.external).scope]])}
          <div class="section-gap">${button("Mulai tur", "start-tour", "small")}</div></div></section>${exports}
      </aside>
    </div></div>`;
}

function renderLogin() {
  const sampleAccounts = previewLoginAccounts().filter(([, value]) => value.group === loginType);
  const roleOptions = (list) => list.map(([key]) => `<option value="${key}" ${key === selectedAccount ? "selected" : ""}>${escapeHTML(previewIdentityLabel(key))}</option>`).join("");
  const options = loginType === "external" ? roleOptions(sampleAccounts) :
    `<optgroup label="Audit dan unit">${roleOptions(sampleAccounts.filter(([key]) => !documentRoles.includes(key)))}</optgroup>
     <optgroup label="Dokumen">${roleOptions(sampleAccounts.filter(([key]) => documentRoles.includes(key)))}</optgroup>`;
  login.innerHTML = `<div class="signin">
    <aside class="signin-art" aria-label="Integrated Management System"><div class="signin-art-copy">
      <strong>Integrated Management System</strong>
      <p>Kelola audit, tindak lanjut, dan dokumen dalam satu workspace.</p>
    </div></aside>
    <section class="signin-main" aria-labelledby="login-title"><div class="signin-card">
      <img class="signin-logo" src="${logoSource}" alt="PLN Indonesia Power" width="208" height="45">
      <h1 id="login-title">Masuk ke IMS Workspace</h1>
      <p class="signin-intro">${loginType === "external" ? "Akses produksi menggunakan akun Active Directory yang dibuat ITD dan VPN PLN IP." : "Akses produksi menggunakan akun Active Directory PLN IP."}</p>
      <div class="signin-tabs" role="group" aria-label="Jenis akun">
        ${button("Akun PLN", "login-type", "", `data-id="internal" aria-pressed="${loginType === "internal"}"`)}
        ${button("Akun eksternal", "login-type", "", `data-id="external" aria-pressed="${loginType === "external"}"`)}
      </div>
      <form class="signin-form">
        ${field("email", "Email akun", `<input type="email" id="email" name="email" autocomplete="username" placeholder="${loginType === "internal" ? "nama@pln.example" : "nama@sertifikasi.example"}" required>`, "")}
        ${field("password", "Kata sandi", `<div class="password-wrap"><input type="password" id="password" name="password" autocomplete="current-password" placeholder="Masukkan kata sandi" required>
          <button type="button" class="password-toggle" data-action="show-password" aria-label="Tampilkan kata sandi">${icon("eye")}</button></div>`, "")}
        <p id="login-error" class="signin-error" role="alert" hidden></p>
        <button type="submit" class="button primary login-submit">Masuk</button>
      </form>
      <section class="sample-access" aria-label="Akun contoh">
        <div><strong>Akun contoh</strong><p>Gunakan akun contoh untuk mengecek alur tiap peran.</p></div>
        <div class="sample-picker">
          <label class="sr-only" for="sample-role">Pilih peran akun contoh</label>
          <select id="sample-role">${options}</select>
          ${button("Isi akun contoh", "fill-account", "small")}
        </div>
        <div class="sample-reset">${button("Atur ulang data contoh", "reset-sample", "quiet small")}</div>
      </section>
      <p class="signin-support">Perlu bantuan akses? Hubungi pengelola IMS di unit Anda.</p>
    </div></section>
  </div>`;
}

function navButton(label, target, isCurrent, isSubmenu = false) {
  return `<button type="button" class="nav-button${isSubmenu ? " nav-sub" : ""}" data-action="${target}"${isCurrent ? ' aria-current="page"' : ""}>${label}</button>`;
}

function menuGroup(key, label, links, active) {
  const accessible = links.filter(([target]) => canOpen(target));
  if (!accessible.length) return "";
  return `<details class="nav-group" data-group="${key}" ${expandedModules[key] ? "open" : ""}>
    <summary>${label}</summary><div class="nav-children">
      ${accessible.map(([target, text]) => navButton(text, target, active === target, true)).join("")}
    </div></details>`;
}

function render(restoreScroll = true) {
  const scrollTop = restoreScroll ? page.querySelector(".workspace-content")?.scrollTop ?? 0 : 0;
  login.hidden = Boolean(role);
  workspace.hidden = !role;
  document.getElementById("skip").hidden = !role;
  if (!role) { renderLogin(); return; }
  if (!canOpen(screen)) screen = "dashboard";

  const current = screen === "external-detail" ? "external-list" : screen === "document-record" ? "library" : screen;
  const externalLabel = isExternalActor() ? "Audit yang ditugaskan" : "Audit Eksternal";
  const auditLinks = [
      ["program", "Program & Rencana Audit"], ["audit-plan", "Audit Plan"], ["assignment", "Penugasan Audit"], ["fieldwork", "Pelaksanaan Audit"],
    ["audit-checklist", "Checklist Audit"], ["lkpk", "LKPK"], ["internal-follow", "Tindak Lanjut Internal"],
    ["corporate-review", "Ringkasan Audit"], ["audit-report", "Laporan Konsolidasi"], ["audit-log", "Audit Log"], ["audit-deadlines", "Tenggat Temuan"], ["audit-master", "Master Audit"],
    ["sample-admin", "Akses Eksternal"], ["access-management", "Manajemen Akun dan Hak Akses"], ["sample-notices", "Notifikasi Tugas"],
    ["external-list", externalLabel]
  ];
  const docLinks = [["docs", "Dokumen Audit Eksternal"], ["library", "Pustaka Dokumen"], ["digital-form", "Formulir Digital"]];
  document.getElementById("navigation").innerHTML = navButton(`${icon("dashboard")} Dasbor`, "dashboard", current === "dashboard") +
    menuGroup("audit", "Audit Management", auditLinks, current) + menuGroup("documents", "Document Management", docLinks, current) +
    navButton(`${icon("info")} Tur interaktif`, "start-tour", false) + navButton("Panduan skenario uji", "sample-guide", current === "sample-guide");
  const account = previewIdentityRecord();
  document.getElementById("identity").innerHTML = `<strong>${escapeHTML(account.name)}</strong><span>Menu sesuai hak akses</span>`;
  const identity = `<span class="avatar" aria-hidden="true">${escapeHTML(account.initials)}</span><div class="account-summary"><strong>${escapeHTML(account.name)}</strong><span>${escapeHTML(currentPreviewRoleName())}</span></div>`;
  const label = Object.hasOwn(documentPages, screen) || screen === "docs" ? "Document Management" : ["external-list", "external-detail"].includes(screen) ? "Audit Eksternal" : "IMS Workspace";
  const title = label === "IMS Workspace" ? `${icon("workspace")} ${label}` : label;
  const search = ["internal", "auditor"].includes(role) && label === "IMS Workspace" ? `<form class="audit-search" role="search" aria-label="Cari audit atau temuan">
    <label class="sr-only" for="search-audit">Cari nomor audit atau temuan</label>${icon("search")}<input id="search-audit" name="query" type="search" placeholder="Cari nomor audit atau temuan" required>
  </form>` : "";
  document.getElementById("topbar").innerHTML = `<div class="topbar-main"><div class="topbar-title${label === "IMS Workspace" ? "" : " module"}">${title}</div>${search}</div>
    <div class="account">${identity}${directoryPerson() ? button("Pilih peran", "preview-role", "small") : ""}${button("Keluar", "logout", "quiet small")}</div>`;
  const breadcrumbs = { dashboard: "IMS Workspace / Ringkasan", "external-list": "Audit Management / Audit Eksternal",
    "audit-log": "Audit Management / Audit Log", "audit-report": "Audit Management / Laporan Konsolidasi", "access-management": "Audit Management / Hak Akses",
    "external-detail": "Audit Management / Audit Eksternal / " + auditIdentifier(true), docs: "Document Management / " + auditIdentifier(true) + " / Dokumen audit", "sample-guide": "IMS Workspace / Panduan skenario uji" };
  const crumb = breadcrumbs[screen] ?? (Object.hasOwn(documentTitles, screen) ? `Document Management / ${documentTitles[screen]}` : `Audit Management / ${auditTitles[screen]}`);
  const templates = { dashboard, ...auditPages, ...documentPages, closing: internal, lkpk: internal, "audit-log": auditLogPage, "audit-report": reportView,
    "access-management": accessManagement, "external-list": externalList, "external-detail": externalDetail, docs: documentView, "sample-guide": sampleGuide };
  page.innerHTML = `<div class="workspace-content"><p class="crumb">${crumb}</p>${templates[screen]()}</div>`;
  if (directoryPerson()) {
    for (const control of page.querySelectorAll("button[data-action]")) {
      const target = control.dataset.action;
      if (navigation.has(target) ? !canOpen(target) : !previewActionAllowed(target)) control.hidden = true;
    }
  }
  const footer = page.querySelector(".actionbar");
  if (footer) page.append(footer);
  page.firstElementChild.scrollTop = scrollTop;
}

function searchAudit(event) {
  if (!event.target.matches(".audit-search")) return;
  event.preventDefault();
  if (!["internal", "auditor"].includes(role)) return;
  const query = String(new FormData(event.target).get("query")).trim().toLowerCase();
  if (!query) return;
  const finding = state.findings.find(item => (!state.finalized || item.category !== "Dibatalkan")
    && (item.id === query || item.title.toLowerCase().includes(query)));
  if (!finding && !currentAuditMeta().toLowerCase().includes(query)) {
    notify("Audit atau temuan tidak ditemukan dalam akses Anda.");
    return;
  }
  go((state.finalized ? ["lkpk", "fieldwork", "assignment"] : ["closing", "fieldwork", "assignment"]).find(canOpen));
  if (finding) {
    const row = page.querySelector(`[data-finding="${finding.id}"]`);
    if (row) {
      row.classList.add("row-focus");
      row.scrollIntoView({ block: "nearest" });
      row.focus({ preventScroll: true });
    }
  }
}

function field(name, label, input, help = "") {
  return `<div class="field"><label for="${name}">${label}</label>${input}${help ? `<span class="meta">${help}</span>` : ""}</div>`;
}

function textarea(name, label, value = "") {
  return field(name, label, `<textarea id="${name}" name="${name}" required maxlength="300">${escapeHTML(value)}</textarea>`);
}

function chooseCategory(selected, internalOnly) {
  const options = ["NC Major", "NC Minor", "Observasi", ...(internalOnly ? ["Dibatalkan"] : [])];
  return field("category", "Kategori", `<select id="category" name="category">${options.map(category => `<option ${category === selected ? "selected" : ""}>${category}</option>`).join("")}</select>`);
}

function openDialog(title, subtitle, body, primary, handler) {
  pendingForm = handler;
  dialog.innerHTML = `<form><div class="modal-head"><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div>
    ${body ? `<div class="form-fields">${body}</div>` : ""}
    <p class="signin-error dialog-error" data-dialog-error role="alert" hidden></p>
    <div class="form-actions">${button(primary ? "Batal" : "Tutup", "cancel-dialog")}${primary ? `<button class="button primary" type="submit">${primary}</button>` : ""}</div></form>`;
  dialog.showModal();
}

function dialogError(message) {
  const error = dialog.querySelector("[data-dialog-error]");
  error.textContent = message;
  error.hidden = false;
  error.scrollIntoView({ block: "nearest" });
  return false;
}

function externalAction(action, id) {
  if (!canOpen("external-detail")) return;
  const ext = state.external;
  if (action === "external-plan-download") return downloadAuditEvidence(ext.plan);
  if (action === "external-reschedule" && role === "planner" && ext.status === "assigned") {
    return openDialog("Revisi jadwal audit eksternal", externalMeta(), scheduleFields(ext) + textarea("reason", "Alasan revisi"), "Simpan revisi", data => {
      const schedule = readSchedule(data);
      const reason = data.get("reason").trim();
      if (!schedule || !reason) return schedule ? dialogError("Isi alasan revisi.") : false;
      const previous = auditDateLabel(ext);
      Object.assign(ext, schedule);
      const history = ext.scheduleHistory ??= [];
      history.push({ version: history.length + 2, before: previous, after: auditDateLabel(ext), reason, by: actingName(), at: new Date().toISOString() });
      auditNotice([...externalTeam(ext), "smt", "reviewerUnit", "corporate"], "Jadwal audit eksternal direvisi", ext.id + " · " + ext.unit);
      commit("Revisi jadwal tersimpan.");
    });
  }
  if (action === "external-schedule" && role === "planner" && ext.status === "draft") {
    return openDialog("Tetapkan audit eksternal", externalMeta(), scheduleFields(ext) + externalTeamFields(ext) +
      field("plan", "Audit Plan dari lembaga", '<input type="file" id="plan" name="plan" accept=".pdf,.docx,.xlsx">', "Opsional · maksimum 8 MB") +
      '<label class="check-option"><input type="checkbox" name="sample-plan"> Gunakan Audit Plan contoh</label>', "Tetapkan jadwal", async data => {
        const schedule = readSchedule(data);
        const team = readExternalTeam(ext, data);
        if (!schedule) return false;
        if (!team) return dialogError("Pilih Lead Auditor dari lembaga yang sesuai.");
        const plan = await storeAuditEvidence(data.get("plan"));
        if (plan === false) return;
        ext.plan = plan || (data.has("sample-plan") ? { name: "Audit-Plan-" + ext.id + "-contoh.pdf", sample: true } : null);
        Object.assign(ext, schedule, team);
        ext.status = "assigned";
        auditNotice([...externalTeam(ext), "smt", "reviewerUnit", "corporate"], "Audit eksternal ditetapkan", ext.id + " · " + ext.unit);
        commit("Jadwal audit eksternal ditetapkan.");
      });
  }
  if (["external-group-area", "external-group-clause"].includes(action)) {
    ext.checklistGroup = id === "clause" ? "clause" : "area";
    return commit();
  }
  if (!isExternalActor()) return;
  if (action === "external-start" && ext.status === "assigned" && !ext.tentative) {
    ext.status = "running";
    return commit("Status audit eksternal Berlangsung.");
  }
  if (ext.status !== "running") return;
  if (action === "external-record") return findingEditor(true);
  if (action === "external-edit") {
    const finding = ext.findings.find(item => item.id === id);
    if (finding) return findingEditor(true, finding);
  }
  if (action === "external-checklist" && !ext.checklist) {
    ext.checklist = buildAuditChecklist({ scheme: ext.standards, areas: ["Sistem Manajemen"] }).items;
    return commit("Checklist eksternal opsional tersedia.");
  }
  if (action === "external-check-item" && ext.checklist?.[Number(id)]) return editChecklistItem(ext.checklist[Number(id)]);
  if (action === "external-finish" && role === externalLead(ext)) {
    const incomplete = ext.findings.some(item => ["NC Major", "NC Minor"].includes(item.category) && !item.dueDate);
    if (incomplete) return notify("Isi tenggat semua temuan NC sebelum finalisasi.");
    ext.status = "closing";
    return commit("LKPK eksternal siap disampaikan.");
  }
}

function upload(id) {
  if (!canOpen("docs") || !(role === "planner" || isExternalActor()) || !["report", "lkpk"].includes(id)) return;
  const title = id === "report" ? "Laporan Audit Eksternal" : "LKPK";
  const versions = repositoryVersions(id);
  const example = `${id === "report" ? "Report" : "LKPK"}-${auditIdentifier(true)}-v${versions.length + 1}.pdf`;
  const input = localEvidence("file", "Berkas PDF", example);
  openDialog(`Unggah ${title}`, externalMeta(), input, "Simpan berkas", async data => {
    const name = evidenceName(data, "file", example);
    if (!name) return dialogError("Pilih PDF maksimal 10 MB atau gunakan berkas contoh.");
    const file = data.get("file");
    const record = { name, sample: !file?.name, result: state.external.findings.map(item => item.title).join(" / "), status: states[state.external.status].text };
    if (file?.name) {
      try {
        if (!(await file.slice(0, 1024).text()).includes("%PDF-")) return dialogError("Isi berkas tidak dikenali sebagai PDF. Pilih PDF yang valid.");
        record.fileId = crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join("-");
        await previewFileRequest("readwrite", store => store.put(file, record.fileId));
      } catch { return dialogError("Isi PDF tidak dapat disimpan di browser ini. Coba lagi atau gunakan PDF contoh."); }
    }
    state.external.files[id] = [...versions, record];
    commit(`${title} tersimpan pada audit ini.`);
  });
  const fileInput = dialog.querySelector("input");
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    fileInput.setCustomValidity(file && !/\.pdf$/i.test(file.name) ? "Pilih berkas dengan format PDF." : "");
  });
}

function setLoginType(type) {
  if (type === loginType) return;
  loginType = type;
  selectedAccount = type === "internal" ? "planner" : "external";
  renderLogin();
  login.querySelector(`[data-id="${type}"]`).focus();
}

function fillSample() {
  const select = document.getElementById("sample-role");
  const account = previewLoginAccounts().find(([id]) => id === select.value)?.[1];
  if (!account || account.group !== loginType) return;
  document.getElementById("email").value = account.email;
  document.getElementById("password").value = samplePassword;
  document.getElementById("login-error").hidden = true;
  login.querySelector("[type=submit]").focus();
}

function togglePassword() {
  const input = document.getElementById("password");
  const control = login.querySelector(".password-toggle");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  control.setAttribute("aria-label", show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
  control.innerHTML = icon(show ? "eyeOff" : "eye");
}

function logOut(nextAccount = activeIdentity || role) {
  setMobileNavigation(false);
  loginType = accounts[nextAccount]?.group || "internal";
  selectedAccount = nextAccount;
  role = null;
  activeIdentity = "";
  activeGrant = "";
  try { sessionStorage.removeItem(sessionKey); sessionStorage.removeItem(sessionKey + ":grant"); } catch {}
  clearTimeout(toastTimer);
  toast.classList.remove("visible");
  screen = "login";
  render();
  window.scrollTo({ top: 0 });
  login.focus({ preventScroll: true });
}

function resetSample() {
  openDialog("Mulai ulang data contoh?", "Progres simulasi audit dan dokumen pada browser ini akan kembali ke awal.", "", "Atur ulang data", async () => {
    if (window.indexedDB) {
      try { await previewFileRequest("readwrite", store => store.clear()); }
      catch { return dialogError("Penyimpanan PDF lokal belum dapat diatur ulang. Coba lagi."); }
    }
    state = prepareWorkspace(structuredClone(demo));
    for (const id of Object.keys(accounts).filter(id => id.startsWith("lembaga-"))) {
      delete accounts[id];
      delete roles[id];
    }
    storedAuditSnapshot = structuredClone(auditLogBefore());
    try { localStorage.removeItem(storageKey); } catch {}
    clearOnboarding();
    loginType = "internal";
    selectedAccount = "planner";
    render();
    notify("Data contoh siap digunakan kembali.");
  });
}

const navigation = new Set(["dashboard", "sample-guide", "closing", "lkpk", "external-list", "external-detail", "docs", "audit-log", "audit-report", "access-management", ...Object.keys(auditPages), ...Object.keys(documentPages)]);
const loginActions = { "login-type": setLoginType, "fill-account": fillSample, "show-password": togglePassword, "reset-sample": resetSample };
function setMobileNavigation(open) {
  const nav = document.getElementById("navigation");
  const toggle = workspace.querySelector(".mobile-navigation");
  nav.dataset.expanded = String(open);
  toggle.setAttribute("aria-expanded", String(open));
}

const handlers = {
  "sample-switch": switchSampleAccount,
  "start-tour": () => startOnboarding(),
  "toggle-nav": () => setMobileNavigation(document.getElementById("navigation").dataset.expanded !== "true"),
  "repository-history": repositoryHistory,
  "repository-pdf": repositoryPDF,
  "preview-role": choosePreviewRole,

  logout: logOut,
  upload
};

document.addEventListener("click", event => {
  const item = event.target.closest("button[data-action]");
  if (!item) return;
  const { action, id } = item.dataset;
  if (action === "cancel-dialog") { if (!savingForm) dialog.close(); }
  else if (!role) loginActions[action]?.(id);
  else if (navigation.has(action)) go(action, id);
  else if (!previewActionAllowed(action)) return;
  else if (handlers[action]) handlers[action](id);
  else if (action.startsWith("access-")) accessAction(action, id);
  else if (action.startsWith("catalog-")) catalogAction(action, id);
  else if (action.startsWith("sample-")) sampleAction(action, id);
  else if (action.startsWith("ops-")) opsAction(action, id);
  else if (action.startsWith("lkpk-")) lkpkWorkflowAction(action, id);
  else if (action.startsWith("doc-") || action === "submit-digital") documentWorkflowAction(action, id);
  else if (/^(plan-|audit-|internal-|corporate-|deadline-|checklist-)|^(new-finding|start-closing|ams-sample)$/.test(action)) internalWorkflowAction(action, id);
  else externalAction(action, id);
});

document.getElementById("navigation").addEventListener("toggle", event => {
  const group = event.target.dataset.group;
  if (group) expandedModules[group] = event.target.open;
}, true);
document.getElementById("topbar").addEventListener("submit", searchAudit);

login.addEventListener("submit", event => {
  event.preventDefault();
  const values = new FormData(event.target);
  const email = String(values.get("email")).trim().toLowerCase();
  const account = previewLoginAccounts().find(([, item]) => item.email === email && item.group === loginType);
  if (!account || values.get("password") !== samplePassword || !enterAccount(account[0])) {
    const error = document.getElementById("login-error");
    error.textContent = "Email atau kata sandi belum cocok. Gunakan akun contoh yang tersedia.";
    error.hidden = false;
    document.getElementById("password").focus();
    return;
  }
  startOnboarding(true);
});

dialog.addEventListener("cancel", event => { if (savingForm) event.preventDefault(); });

dialog.addEventListener("submit", async event => {
  event.preventDefault();
  if (savingForm) return;
  const form = event.target;
  for (const control of form.querySelectorAll("textarea[required], input[required]:not([type=file])")) {
    if (control.value.trim()) continue;
    control.setCustomValidity("Isi bagian ini untuk melanjutkan.");
    control.reportValidity();
    control.addEventListener("input", () => control.setCustomValidity(""), { once: true });
    return;
  }
  const data = new FormData(form);
  const save = pendingForm;
  savingForm = true;
  const primary = form.querySelector('[type="submit"]');
  if (primary) primary.disabled = true;
  try {
    if (await save?.(data) === false) return;
    dialog.close();
    if (role && screen === "internal-follow" && focusedFollowUp) focusOpenContent();
    else {
      const currentMain = role ? page : login;
      if (!currentMain.contains(document.activeElement)) currentMain.focus({ preventScroll: true });
    }
  } catch { dialogError("Perubahan belum selesai. Coba kembali."); }
  finally { savingForm = false; if (primary) primary.disabled = false; }
});

render();
if (role) startOnboarding(true);
