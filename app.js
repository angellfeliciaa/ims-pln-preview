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

const demo = {
  findings: [
    { id: "017", iso: "ISO 9001 · 8.5.1", title: "Distribusi revisi prosedur belum konsisten", pic: "Tim Operasi", due: "29 Des 2026", dueDate: "2026-12-29", category: "NC Minor" },
    { id: "018", iso: "ISO 9001 · 7.1.5", title: "Rekaman kalibrasi alat belum lengkap", pic: "Tim Pemeliharaan", due: "30 Des 2026", dueDate: "2026-12-30", category: "NC Major" },
    { id: "019", iso: "ISO 14001 · 8.1", title: "Pelabelan area kerja perlu ditingkatkan", pic: "Tim Lingkungan", due: "31 Des 2026", dueDate: "2026-12-31", category: "Observasi" }
  ],
  finalized: false,
  audit: createAuditScenario(),
  samples: sampleSettings(),
  documentSystem: createDocumentScenario(),
  external: { status: "assigned", result: "", category: "", action: "", evidence: "", feedback: "", files: {} }
};

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return structuredClone(demo);
    const prior = JSON.parse(saved);
    const loaded = { ...structuredClone(demo), ...prior };
    loaded.audit = { ...createAuditScenario(), ...prior.audit };
    loaded.samples = { ...sampleSettings(), ...prior.samples };
    if (!prior.audit) {
      if (prior.finalized) loaded.audit.phase = loaded.findings.some(item => item.category !== "Dibatalkan") ? "followup" : "corporate";
      else if (prior.findings?.some((item, index) => !demo.findings[index] || item.title !== demo.findings[index].title || item.category !== demo.findings[index].category || item.pic !== demo.findings[index].pic)) loaded.audit.phase = "closing";
    }
    return loaded;
  } catch {
    return structuredClone(demo);
  }
}

let state = load();
let screen;
let role;
let loginType = "internal";
let selectedAccount = "planner";
let toastTimer;
let pendingForm;
let savingForm = false;
const expandedModules = { audit: true, documents: true };

const roles = {
  planner: "MBP HO / Perencana",
  internal: "Lead Auditor",
  auditor: "Auditor internal",
  external: "Auditor eksternal",
  auditee: "Auditee",
  reviewerUnit: "MR Unit",
  corporate: "MR Korporat",
  smt: "SMT Unit",
  admin: "Admin IMS",
  examiner: "Pemeriksa eksternal",
  documents: "Petugas dokumen audit",
  writer: "Penyusun dokumen",
  reviewer: "Reviewer dokumen",
  approver: "Approver dokumen",
  controller: "Document Controller"
};
const accounts = {
  planner: { name: "Nadia Wirawan", email: "nadia@pln.example", group: "internal", initials: "NW" },
  internal: { name: "Aditya Pratama", email: "aditya@pln.example", group: "internal", initials: "AP" },
  auditor: { name: "Faris Pradana", email: "faris@pln.example", group: "internal", initials: "FP" },
  auditee: { name: "Dewi Larasati", email: "dewi@pln.example", group: "internal", initials: "DL" },
  reviewerUnit: { name: "Maya Hapsari", email: "maya@pln.example", group: "internal", initials: "MH" },
  corporate: { name: "Yoga Santoso", email: "yoga@pln.example", group: "internal", initials: "YS" },
  smt: { name: "Tari Sasmita", email: "tari@pln.example", group: "internal", initials: "TS" },
  admin: { name: "Bagus Saputra", email: "bagus@pln.example", group: "internal", initials: "BS" },
  examiner: { name: "Rina Pratiwi", email: "rina@pln.example", group: "internal", initials: "RP" },
  documents: { name: "Fajar Nugroho", email: "fajar@pln.example", group: "internal", initials: "FN" },
  writer: { name: "Siti Rahma", email: "siti@pln.example", group: "internal", initials: "SR" },
  reviewer: { name: "Galih Wibowo", email: "galih@pln.example", group: "internal", initials: "GW" },
  approver: { name: "Intan Ayu", email: "intan@pln.example", group: "internal", initials: "IA" },
  controller: { name: "Dimas Wicaksono", email: "dimas@pln.example", group: "internal", initials: "DW" },
  external: { name: "Satria Mahendra", email: "satria@sertifikasi.example", group: "external", initials: "SM" }
};
try { role = sessionStorage.getItem(sessionKey); } catch { role = null; }
if (!Object.hasOwn(accounts, role)) role = null;
screen = role ? "dashboard" : "login";
const states = {
  assigned: { text: "Siap dicatat", tone: "neutral", next: "Auditor eksternal", desc: "Catat hasil dan temuan pada audit yang ditugaskan.", step: 0, role: "external", action: "record", button: "Catat hasil audit" },
  recorded: { text: "Menunggu tindak lanjut", tone: "warning", next: "Auditee", desc: "Isi tindakan perbaikan dan lampirkan bukti pelaksanaannya.", step: 1, role: "auditee", action: "followup", button: "Isi tindak lanjut" },
  revision: { text: "Perlu kelengkapan", tone: "warning", next: "Auditee", desc: "Baca catatan pemeriksa dan lengkapi pengajuan.", step: 1, role: "auditee", action: "followup", button: "Lengkapi tindak lanjut" },
  submitted: { text: "Menunggu pemeriksaan", tone: "warning", next: "Pemeriksa", desc: "Periksa apakah bukti dan tindakan memenuhi kebutuhan temuan.", step: 2, role: "examiner", action: "sufficient", button: "Tandai bukti cukup" },
  checked: { text: "Menunggu persetujuan", tone: "warning", next: "Auditor eksternal", desc: "Tinjau hasil pemeriksaan dan setujui tindak lanjut.", step: 3, role: "external", action: "approve", button: "Setujui tindak lanjut" },
  validation: { text: "Menunggu validasi contoh", tone: "warning", next: "Pemeriksa eksternal", desc: "Cocokkan temuan dan persetujuan auditor. Skenario opsional FR EK07 tanpa checklist.", step: 4, role: "examiner", action: "validate-external", button: "Validasi akhir" },
  validated: { text: "Tervalidasi", tone: "success", next: "Selesai", desc: "Tindak lanjut dan bukti telah disetujui oleh auditor eksternal.", step: 4 }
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
  role = account;
  try { sessionStorage.setItem(sessionKey, role); } catch {}
  go(target, findingId);
}

function canOpen(target) {
  if (!role) return target === "login";
  if (target === "dashboard" || target === "sample-guide") return true;
  if (target === "docs") return role === "documents" || role === "external" && state.samples.externalAccess;
  if (["external-list", "external-detail"].includes(target)) return role === "external" ? state.samples.externalAccess : ["auditee", "examiner", "documents"].includes(role);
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

const externalMeta = "EXT-2026-012 · Unit Pembangkit A · ISO 9001";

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
  const reviewing = screen === "lkpk";
  const activeFindings = state.findings.filter(item => item.category !== "Dibatalkan");
  const metrics = ["NC Major", "NC Minor", "Observasi", "Dibatalkan"]
    .map(category => [category, state.findings.filter(item => item.category === category).length])
    .filter(([category, count]) => category !== "Dibatalkan" || count)
    .map(([category, count]) => `${count} ${category.replace("NC ", "")}`).join(" · ");
  const entries = reviewing || state.finalized ? activeFindings : state.findings;
  const groupByScheme = new Map();
  for (const item of entries) {
    const schemeName = item.iso.split(" · ")[0];
    if (!groupByScheme.has(schemeName)) groupByScheme.set(schemeName, []);
    groupByScheme.get(schemeName).push(item);
  }
  const plainTable = `<section class="panel closing-table" aria-label="Rekap temuan tim">${table(entries, !reviewing && !state.finalized)}</section>`;
  const findingsTable = reviewing || state.finalized ? `<div class="stack">${[...groupByScheme].map(([name, items]) => panel(escapeHTML(name), table(items, false))).join("") || note("Tidak ada temuan aktif", "Tidak ada temuan yang dimasukkan ke LKPK.")}</div>` : plainTable;
  const signoff = panel("Penerimaan dan tanda tangan LKPK", `<div class="panel-body">${facts([["Penerimaan hasil · MR Unit", escapeHTML(state.audit.lkpkAcceptance || "Menunggu konfirmasi")], ["Tanda tangan contoh · Lead Auditor", escapeHTML(state.audit.lkpkSignature || "Belum ditandatangani")]], "inline")}</div>`, simulation);
  if (state.finalized) {
    return `${header("LKPK terbit", currentAuditMeta(), auditStatus())}
      <div class="stack">${note("Hasil akhir tersimpan", `${activeFindings.length} temuan aktif masuk dalam LKPK.`, "success")}${findingsTable}${signoff}</div>
        ${actions(state.audit.phase === "closed" ? "Audit sudah disahkan." : "LKPK tersedia untuk tahap tindak lanjut.", button("Unduh PDF contoh", "lkpk-pdf") + (canOpen("internal-follow") ? button("Buka tindak lanjut internal", "internal-follow", "primary") : ""))}`;
  }
  const title = reviewing ? "Tinjau LKPK" : "Closing audit — rekap tim";
  const status = reviewing ? "Menunggu finalisasi" : "Sedang closing";
  const signed = state.audit.lkpkAcceptance && state.audit.lkpkSignature;
  const closingActions = role === "reviewerUnit" ? (state.audit.lkpkAcceptance ? "" : button("Terima hasil closing", "lkpk-accept", "primary")) :
    button("Kembali ke rekap", "closing") + (signed ? button("Terbitkan LKPK", "finalize", "primary") : state.audit.lkpkAcceptance ? button("Tandatangani LKPK contoh", "lkpk-sign", "primary") : "");
  const next = reviewing
    ? actions(signed ? "Hasil closing dikunci setelah LKPK diterbitkan." : "MR Unit menerima hasil sebelum Lead Auditor menandatangani LKPK.", button("Unduh draf PDF", "lkpk-pdf") + closingActions)
    : actions("Perubahan yang disimpan akan muncul di pratinjau LKPK.", button("Kembali ke dasbor", "dashboard") + button("Tinjau LKPK", "lkpk", "primary"));
  return `${header(title, currentAuditMeta(), badge(status, "warning"))}
    <div class="metrics" aria-label="Jumlah temuan per kategori">${metrics}</div>
    <p class="closing-help">${reviewing ? `${activeFindings.length} temuan aktif akan masuk ke LKPK. Periksa redaksi akhir, PIC, dan tenggat sebelum finalisasi.` : "Bahas temuan bersama auditee. Simpan perubahan redaksi, kategori, atau PIC pada baris terkait."}</p>
    ${findingsTable}${reviewing ? `<div class="section-gap">${signoff}</div>` : ""}${next}`;
}

function externalList() {
  const flow = states[state.external.status];
  return `${header("Audit eksternal", "Buka audit yang ditugaskan untuk melihat status dan tindakan Anda.")}
    <div class="layout">
      ${panel("Daftar penugasan", `<div class="audit-card"><div><h3>Audit sertifikasi IMS</h3><p class="meta">${externalMeta}</p>${badge(flow.text, flow.tone)}</div>${button("Buka audit", "external-detail")}</div>`)}
      <aside class="stack context">${note("Penugasan Anda", "Buka detail untuk melihat hasil audit, tindak lanjut, dan tindakan yang tersedia.")}</aside>
    </div>`;
}

function externalDetail() {
  const ext = state.external;
  const flow = states[ext.status];
  const canAct = flow.role === role;
  const stageTitles = {
    recorded: "Tindak lanjut audit",
    revision: "Lengkapi tindak lanjut",
    submitted: "Periksa kecukupan",
    checked: "Review tindak lanjut", validation: "Validasi akhir eksternal"
  };
  const task = canAct ? `${ext.status === "submitted" ? button("Minta kelengkapan", "request-changes") : ""}${button(flow.button, flow.action, "primary")}` : "";
  const result = ext.result
    ? panel("Temuan audit", `<div class="panel-body">${categoryBadge(ext.category)}<p>${escapeHTML(ext.result)}</p>${facts([["Area", escapeHTML(ext.area || "—")], ["Rujukan / bukti awal", escapeHTML(ext.reference || "—")]], "inline")}</div>`, "EK-012-001")
    : panel("Hasil audit", '<div class="panel-body"><p>Hasil audit belum tersedia.</p></div>');
  const evidence = ext.action ? panel("Tindak lanjut auditee", `<div class="panel-body"><p>${escapeHTML(ext.action)}</p>
    ${facts([["Bukti pendukung", escapeHTML(ext.evidence)], ["FD FD · isian contoh", escapeHTML(ext.fd || "—")]], "inline")}</div>`) : "";
  const feedback = ext.status === "revision" ? note("Perlu dilengkapi", escapeHTML(ext.feedback), "warning") : "";
  const title = ext.status === "validated" ? "Tindak lanjut tervalidasi" : (canAct && stageTitles[ext.status]) || "Detail audit eksternal";
  return `${header(title, externalMeta, badge(flow.text, flow.tone))}
    ${steps(["Catat hasil", "Tindak lanjut", "Pemeriksaan", "Persetujuan", ...(ext.validationRequired ? ["Validasi"] : [])], ext.status === "validated" ? flow.step + Number(Boolean(ext.validationRequired)) : flow.step)}
    <div class="layout">
      <div class="stack">${feedback}${ext.status === "validated" ? note("Temuan tervalidasi", flow.desc, "success") : ""}${result}${evidence}</div>
      <aside class="stack context"><section class="panel"><div class="panel-accent"></div><div class="panel-body">
        <h2>${ext.status === "validated" ? "Hasil audit" : "Tindakan berikutnya"}</h2>
        ${facts([["Giliran", flow.next], ["Peran Anda", roles[role]]])}<p>${flow.desc}</p>
      </div></section></aside>
    </div>${actions(canAct ? flow.desc : ext.status === "validated" ? "Tindak lanjut eksternal telah selesai." : `Menunggu tindakan dari ${flow.next}.`,
      button("Kembali ke daftar", "external-list") + (canOpen("docs") ? button("Lihat dokumen audit", "docs") : "") + task)}`;
}

function documentView() {
  const items = [["report", "Laporan Audit Eksternal"], ["lkpk", "LKPK"]];
  const docs = items.map(([key, title]) => {
    const versions = repositoryVersions(key);
    const file = versions.at(-1);
    return `<article class="document-row"><div><h3>${title}</h3><p class="meta">${file ? `${escapeHTML(file.name)} · Versi ${versions.length}` : "Belum diunggah"}</p></div>
      <div class="actions">${file ? actionLink("Lihat versi", "repository-history", key, "small") : ""}${role === "documents" ? button(file ? "Ganti berkas" : "Unggah berkas", "upload", file ? "small" : "", `data-id="${key}" aria-label="${file ? "Ganti" : "Unggah"} ${title}"`) : ""}</div></article>`;
  }).join("");
  return `${header("Dokumen audit", externalMeta)}
    <div class="layout"><div class="stack document-grid">${docs}</div>
    <aside class="stack context">${note("Repository contoh", "Petugas dokumen menyimpan versi report dan LKPK di browser ini. Auditor eksternal yang ditugaskan dapat mengunduh versi yang tersimpan.")}</aside></div>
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
  openDialog(`Riwayat ${title}`, externalMeta, rows, "Tutup", () => {});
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
  downloadSamplePDF(version.name, title, [externalMeta, `Versi ${Number(index) + 1}`, version.result || "Ringkasan temuan audit contoh.", version.status]);
}

function externalTask() {
  if (role === "documents") {
    const count = Object.values(state.external.files).filter(Boolean).length;
    return { title: "Dokumen audit sertifikasi IMS", meta: externalMeta, route: "docs", phase: count === 2 ? "Dokumen lengkap" : `${count} dari 2 berkas tersedia`,
      tone: count === 2 ? "success" : "warning", status: count === 2 ? "complete" : "action", label: "Buka dokumen audit",
      instruction: "Simpan Laporan Audit Eksternal dan LKPK pada audit terkait." };
  }
  if (!["external", "auditee", "examiner"].includes(role) || role === "external" && !state.samples.externalAccess) return null;
  const flow = states[state.external.status];
  const status = state.external.status === "validated" ? "complete" : flow.role === role ? "action" : "waiting";
  return { title: "Audit sertifikasi IMS", meta: externalMeta, route: "external-detail", phase: flow.text, tone: flow.tone, status,
    label: "Buka audit eksternal", instruction: status === "waiting" ? `Audit menunggu tindakan dari ${flow.next}.` : flow.desc };
}

function workItems() {
  const order = { action: 0, waiting: 1, complete: 2 };
  const internal = ownFollowUpTasks();
  return [...(internal.length ? internal : [internalTask()]), externalTask(), documentTask()].filter(Boolean).sort((a, b) => order[a.status] - order[b.status]);
}

const guides = {
  planner: { scope: "Program, Audit Plan, penugasan, dan referensi skema.", steps: [
    ["Susun Audit Plan", "Isi unit, tanggal, skema, durasi, tim, dan area audit. Simpan draf untuk melihat agenda."],
    ["Ajukan rencana", "Kirim draf dari halaman Audit Plan. Di contoh ini, Lead Auditor meninjaunya."],
    ["Pantau hasil", "Jika ada revisi, baca catatannya dan ajukan ulang. Rencana yang disetujui tampil sebagai Terjadwal."]
  ] },
  internal: { scope: "Rencana, penugasan, pelaksanaan, closing, dan LKPK audit internal.", steps: [
    ["Tinjau rencana", "Periksa agenda, skema, dan tim sebelum meneruskan rencana ke MR Korporat."],
    ["Mulai pelaksanaan", "Uji respons AMS dan tuntaskan persiapan untuk memulai audit. Siapkan checklist contoh dan catat temuan."],
    ["Terbitkan LKPK", "Setelah MR Unit menerima hasil closing, catat tanda tangan contoh lalu terbitkan LKPK untuk Auditee."]
  ] },
  auditor: { scope: "Penugasan audit, pencatatan temuan, dan verifikasi tindak lanjut.", steps: [
    ["Lihat penugasan", "Periksa area, jadwal, dan skema audit pada detail penugasan."],
    ["Catat temuan", "Saat pelaksanaan dimulai, catat temuan sesuai area dan skema yang diaudit."],
    ["Verifikasi perbaikan", "Buka pengajuan yang sudah disetujui MR Unit. Verifikasi atau minta perbaikan. Setelah semua temuan terverifikasi, audit masuk ke MR Korporat."]
  ] },
  auditee: { scope: "Tindak lanjut internal dan eksternal untuk audit yang menjadi penugasan unit.", steps: [
    ["Pilih audit di dasbor", "Pilih audit internal setelah LKPK terbit atau audit eksternal setelah hasil dicatat."],
    ["Isi tindakan dan bukti", "Buka temuan yang perlu ditangani, lampirkan bukti, lalu kirim. Internal masuk ke MR Unit, eksternal masuk ke Pemeriksa."],
    ["Lengkapi bila diminta", "Baca catatan perbaikan pada temuan dan kirim ulang versi yang telah diperbarui."]
  ] },
  reviewerUnit: { scope: "Pengajuan tindak lanjut audit internal untuk unit terkait.", steps: [
    ["Buka pekerjaan MR Unit", "Tinjau hasil closing sebelum LKPK terbit, atau buka tindak lanjut internal setelah Auditee mengirim bukti."],
    ["Tinjau tindakan dan bukti", "Periksa analisis penyebab, koreksi, tindakan korektif, serta versi bukti yang diajukan."],
    ["Setujui atau minta perbaikan", "Persetujuan meneruskan versi tersebut ke Auditor internal. Permintaan perbaikan mengembalikan tugas ke Auditee."]
  ] },
  corporate: { scope: "Rekap pengesahan dan LKPK audit internal.", steps: [
    ["Buka pekerjaan MR Korporat", "Gunakan dasbor untuk meninjau paket perencanaan atau mengesahkan audit setelah temuan terverifikasi."],
    ["Baca hasil", "Periksa jumlah temuan dan buka LKPK bila perlu sebelum memberi keputusan."],
    ["Sahkan audit", "Konfirmasi untuk mencatat pengesahan. Status berubah menjadi Audit disahkan."]
  ] },
  smt: { scope: "Penugasan unit, LKPK terbit, pustaka resmi, dan formulir digital.", steps: [
    ["Pantau jadwal", "Buka penugasan dan tandai penerimaan jadwal setelah menginformasikan rencana kepada Auditee."],
    ["Lihat hasil audit", "Buka LKPK setelah diterbitkan Lead Auditor."],
    ["Gunakan dokumen resmi", "Buka Pustaka atau Formulir Digital sesuai kebutuhan unit."]
  ] },
  admin: { scope: "Master skema dan perubahan tenggat dalam contoh akses khusus.", steps: [
    ["Cek master audit", "Lihat skema yang tersedia dan sumber bank pertanyaan contoh."],
    ["Buka Tenggat Temuan", "Pilih temuan aktif yang perlu diperbarui."],
    ["Isi alasan perubahan", "Simpan tanggal baru dengan alasan. Tanggal diperbarui pada rekap, LKPK, dan tindak lanjut."]
  ] },
  external: { scope: "Audit eksternal yang ditugaskan.", steps: [
    ["Buka penugasan", "Pilih audit dari dasbor dan catat uraian serta kategori temuan."],
    ["Pantau tindak lanjut", "Auditee mengirim tindakan dan bukti. Pemeriksa menilai kecukupan."],
    ["Setujui hasil", "Setelah pemeriksaan selesai, buka review tindak lanjut dan konfirmasi persetujuan."]
  ] },
  examiner: { scope: "Pemeriksaan kecukupan tindak lanjut eksternal dalam contoh peran.", steps: [
    ["Buka pengajuan", "Pilih audit dengan status Menunggu pemeriksaan."],
    ["Periksa bukti", "Tandai bukti cukup atau tulis permintaan kelengkapan."],
    ["Pantau tahap berikutnya", "Bukti cukup diteruskan ke Auditor eksternal. Pengajuan yang dikembalikan menunggu Auditee."]
  ] },
  documents: { scope: "Repository Laporan Audit Eksternal dan LKPK per audit.", steps: [
    ["Buka Dokumen Audit", "Periksa nomor audit dan status kedua berkas."],
    ["Pilih slot yang sesuai", "Unggah laporan audit dan LKPK pada slot masing-masing."],
    ["Periksa hasil", "Status Tersimpan muncul per berkas. Ganti berkas dari slot yang sama jika diperlukan."]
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
    <div class="task-end">${badge(task.phase, task.tone)}${task.findingId ? actionLink(task.label, task.route, task.findingId) : button(task.label, task.route, task.status === "action" ? "primary small" : "small")}</div></article>`;
  const taskGroups = summary.filter(group => group.items.length || group.status === "action").map(group =>
    panel(group.label, group.items.length ? group.items.map(card).join("") : '<div class="panel-body"><p>Belum ada tugas yang perlu Anda tangani.</p></div>')).join("");
  return `<div class="dashboard">
    ${header("Ringkasan pekerjaan", `Selamat datang, ${accounts[role].name}.`, button("Panduan skenario uji", "sample-guide", "small"))}
    <section class="dash-summary" aria-label="Ringkasan pekerjaan">
      ${summary.map(group => `<article class="panel"><div class="panel-body"><h2>${group.label}</h2><strong class="dash-number">${group.items.length}</strong></div></article>`).join("")}
    </section>
    <div class="layout">
      <div class="stack">${taskGroups}</div>
      <aside class="stack context" aria-label="Akses akun">
        <section class="panel"><div class="panel-accent"></div><div class="panel-body"><h2>Akses Anda</h2>${facts([["Peran", roles[role]], ["Lingkup", guides[role].scope]])}
          <div class="section-gap">${button("Mulai tur", "start-tour", "small")}</div></div></section>
      </aside>
    </div></div>`;
}

function renderLogin() {
  const sampleAccounts = Object.entries(accounts).filter(([, value]) => value.group === loginType);
  const roleOptions = (list) => list.map(([key]) => `<option value="${key}" ${key === selectedAccount ? "selected" : ""}>${roles[key]}</option>`).join("");
  const options = loginType === "external" ? roleOptions(sampleAccounts) :
    `<optgroup label="Audit dan unit">${roleOptions(sampleAccounts.filter(([key]) => !documentRoles.includes(key) && key !== "documents"))}</optgroup>
     <optgroup label="Dokumen">${roleOptions(sampleAccounts.filter(([key]) => documentRoles.includes(key) || key === "documents"))}</optgroup>`;
  login.innerHTML = `<div class="signin">
    <aside class="signin-art" aria-label="Integrated Management System"><div class="signin-art-copy">
      <strong>Integrated Management System</strong>
      <p>Kelola audit, tindak lanjut, dan dokumen dalam satu workspace.</p>
    </div></aside>
    <section class="signin-main" aria-labelledby="login-title"><div class="signin-card">
      <img class="signin-logo" src="${logoSource}" alt="PLN Indonesia Power" width="208" height="45">
      <h1 id="login-title">Masuk ke IMS Workspace</h1>
      <p class="signin-intro">Gunakan akun sesuai peran dan penugasan Anda.</p>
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

  const current = screen === "external-detail" ? "external-list" : screen === "document-record" ? "library" : screen;
  const externalLabel = { external: "Audit yang ditugaskan", auditee: "Tindak Lanjut Eksternal", examiner: "Pemeriksaan Eksternal", documents: "Audit Eksternal" }[role];
  const auditLinks = [
      ["program", "Program & Rencana Audit"], ["audit-plan", "Audit Plan"], ["assignment", "Penugasan Audit"], ["fieldwork", "Pelaksanaan Audit"],
    ["closing", "Closing Audit"], ["lkpk", "LKPK"], ["internal-follow", "Tindak Lanjut Internal"],
    ["corporate-review", "Pengesahan Audit"], ["audit-deadlines", "Tenggat Temuan"], ["audit-master", "Bank Pertanyaan"],
    ["sample-admin", "Akses Eksternal"], ["sample-notices", "Notifikasi Tugas"],
    ["external-list", externalLabel]
  ];
  const docLinks = [["docs", "Dokumen Audit Eksternal"], ["library", "Pustaka Dokumen"], ["digital-form", "Formulir Digital"]];
  document.getElementById("navigation").innerHTML = navButton(`${icon("dashboard")} Dasbor`, "dashboard", current === "dashboard") +
    menuGroup("audit", "Audit Management", auditLinks, current) + menuGroup("documents", "Document Management", docLinks, current) +
    navButton(`${icon("info")} Tur interaktif`, "start-tour", false) + navButton("Panduan skenario uji", "sample-guide", current === "sample-guide");
  const account = accounts[role];
  document.getElementById("identity").innerHTML = `<strong>${account.name}</strong><span>Menu sesuai hak akses</span>`;
  const identity = `<span class="avatar" aria-hidden="true">${account.initials}</span><div class="account-summary"><strong>${account.name}</strong><span>${roles[role]}</span></div>`;
  const label = Object.hasOwn(documentPages, screen) || screen === "docs" ? "Document Management" : ["external-list", "external-detail"].includes(screen) ? "Audit Eksternal" : "IMS Workspace";
  const title = label === "IMS Workspace" ? `${icon("workspace")} ${label}` : label;
  const search = ["internal", "auditor"].includes(role) && label === "IMS Workspace" ? `<form class="audit-search" role="search" aria-label="Cari audit atau temuan">
    <label class="sr-only" for="search-audit">Cari nomor audit atau temuan</label>${icon("search")}<input id="search-audit" name="query" type="search" placeholder="Cari nomor audit atau temuan" required>
  </form>` : "";
  document.getElementById("topbar").innerHTML = `<div class="topbar-main"><div class="topbar-title${label === "IMS Workspace" ? "" : " module"}">${title}</div>${search}</div>
    <div class="account">${identity}${button("Keluar", "logout", "quiet small")}</div>`;
  const breadcrumbs = { dashboard: "IMS Workspace / Ringkasan", "external-list": "Audit Management / Audit Eksternal",
    "external-detail": "Audit Management / Audit Eksternal / EXT-2026-012", docs: "Document Management / EXT-2026-012 / Dokumen audit", "sample-guide": "IMS Workspace / Panduan skenario uji" };
  const crumb = breadcrumbs[screen] ?? (Object.hasOwn(documentTitles, screen) ? `Document Management / ${documentTitles[screen]}` : `Audit Management / ${auditTitles[screen]}`);
  const templates = { dashboard, ...auditPages, ...documentPages, closing: internal, lkpk: internal, "external-list": externalList, "external-detail": externalDetail, docs: documentView, "sample-guide": sampleGuide };
  page.innerHTML = `<div class="workspace-content"><p class="crumb">${crumb}</p>${templates[screen]()}</div>`;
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

function editFinding(id) {
  const f = state.findings.find(item => item.id === id);
  if (!f || role !== "internal" || state.audit.phase !== "closing") return;
  const body = `${textarea("title", "Redaksi akhir", f.title)}${chooseCategory(f.category, true)}
    <div class="form-row">${field("pic", "PIC auditee", `<input id="pic" name="pic" required maxlength="60" value="${escapeHTML(f.pic)}">`)}
    ${field("due", "Tenggat", `<input id="due" value="${escapeHTML(f.due)}" readonly>`, "Hanya petugas berwenang yang dapat mengubah tenggat.")}</div>`;
  openDialog(`Ubah temuan ${id}`, `${escapeHTML(f.iso)} · Closing audit`, body, "Simpan temuan", data => {
    f.title = data.get("title").trim();
    f.pic = data.get("pic").trim();
    f.category = data.get("category");
    state.audit.lkpkAcceptance = "";
    state.audit.lkpkSignature = "";
    commit("Temuan diperbarui di rekap.");
  });
}

function transition(status, message) {
  state.external.status = status;
  commit(message);
}

function externalAction(action) {
  if (!canOpen("external-detail")) return;
  const ext = state.external;
  const flow = states[ext.status];
  if (role !== flow.role || (action !== flow.action && !(action === "request-changes" && ext.status === "submitted"))) return;
  if (action === "record") {
    openDialog("Catat hasil audit", externalMeta, textarea("result", "Uraian temuan", "Daftar penerima revisi prosedur belum lengkap.") + chooseCategory("NC Minor", false) +
      textField("area", "Area audit", "Pengendalian dokumen") + textField("reference", "Rujukan atau bukti awal", "ISO 9001 · 7.5"), "Simpan hasil audit", data => {
      ext.result = data.get("result").trim();
      ext.category = data.get("category");
      ext.area = data.get("area").trim();
      ext.reference = data.get("reference").trim();
      transition("recorded", "Hasil tersimpan. Auditee dapat mengisi tindak lanjut.");
    });
  }
  if (action === "followup") {
    const example = "Bukti-distribusi-revisi.pdf";
    const evidence = localEvidence("evidence", "Bukti pendukung (PDF)", example, ext.evidence);
    openDialog(ext.status === "revision" ? "Lengkapi tindak lanjut" : "Isi tindak lanjut", "EK-012-001 · " + externalMeta,
      textarea("action", "Tindakan perbaikan", ext.action || "Perbarui daftar penerima dan verifikasi distribusi dokumen.") +
      textarea("fd", "FD FD · isian contoh", ext.fd || "Catatan tindak lanjut contoh. Format menunggu konfirmasi PLN.") + evidence,
      ext.status === "revision" ? "Kirim ulang" : "Kirim tindak lanjut", data => {
        const name = evidenceName(data, "evidence", example, ext.evidence);
        if (!name) return dialogError("Pilih berkas PDF maksimal 10 MB atau gunakan bukti contoh.");
        ext.action = data.get("action").trim();
        ext.evidence = name;
        ext.fd = data.get("fd").trim();
        transition("submitted", "Tindak lanjut dikirim untuk diperiksa.");
      });
  }
  if (action === "request-changes") {
    openDialog("Minta kelengkapan", "Catatan ini akan muncul di halaman tindak lanjut auditee.",
      textarea("feedback", "Kelengkapan yang dibutuhkan", "Tambahkan bukti penerimaan revisi oleh setiap bagian."), "Kirim permintaan", data => {
        ext.feedback = data.get("feedback").trim();
        transition("revision", "Permintaan kelengkapan dikirim.");
      });
  }
  if (action === "sufficient") transition("checked", "Bukti ditandai cukup. Pengajuan siap ditinjau auditor.");
  if (action === "approve") {
    openDialog("Setujui tindak lanjut?", "Keputusan ini berlaku untuk temuan EK-012-001.", "", "Konfirmasi persetujuan", () => {
      ext.validationRequired = state.samples.externalValidation;
      transition(ext.validationRequired ? "validation" : "validated", ext.validationRequired ? "Persetujuan tercatat. Validasi contoh diteruskan ke pemeriksa." : "Tindak lanjut tervalidasi.");
    });
  }
  if (action === "validate-external") return openDialog("Catat validasi FR EK07?", "Skenario opsional · periksa temuan dan persetujuan auditor.", "", "Konfirmasi validasi", () => transition("validated", "Validasi akhir tercatat."));
}

function upload(id) {
  if (role !== "documents" || !["report", "lkpk"].includes(id)) return;
  const title = id === "report" ? "Laporan Audit Eksternal" : "LKPK";
  const versions = repositoryVersions(id);
  const example = `${id === "report" ? "Report" : "LKPK"}-EXT-2026-012-v${versions.length + 1}.pdf`;
  const input = localEvidence("file", "Berkas PDF", example);
  openDialog(`Unggah ${title}`, externalMeta, input, "Simpan berkas", async data => {
    const name = evidenceName(data, "file", example);
    if (!name) return dialogError("Pilih PDF maksimal 10 MB atau gunakan berkas contoh.");
    const file = data.get("file");
    const record = { name, sample: !file?.name, result: state.external.result, status: states[state.external.status].text };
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
  const account = accounts[select.value];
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

function logOut(nextAccount = role) {
  setMobileNavigation(false);
  loginType = accounts[nextAccount].group;
  selectedAccount = nextAccount;
  role = null;
  try { sessionStorage.removeItem(sessionKey); } catch {}
  clearTimeout(toastTimer);
  toast.classList.remove("visible");
  screen = "login";
  render();
  window.scrollTo({ top: 0 });
  login.focus({ preventScroll: true });
}

function resetSample() {
  openDialog("Mulai ulang data contoh?", "Progres simulasi audit dan dokumen pada browser ini akan kembali ke awal.", "", "Atur ulang data", async () => {
    if (Object.values(state.external.files).some(versions => Array.isArray(versions) && versions.some(version => version.fileId))) {
      try { await previewFileRequest("readwrite", store => store.clear()); }
      catch { return dialogError("Penyimpanan PDF lokal belum dapat diatur ulang. Coba lagi."); }
    }
    state = structuredClone(demo);
    try { localStorage.removeItem(storageKey); } catch {}
    clearOnboarding();
    loginType = "internal";
    selectedAccount = "planner";
    render();
    notify("Data contoh siap digunakan kembali.");
  });
}

const navigation = new Set(["dashboard", "sample-guide", "closing", "lkpk", "external-list", "external-detail", "docs", ...Object.keys(auditPages), ...Object.keys(documentPages)]);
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
  edit: id => editFinding(id),
  "repository-history": repositoryHistory,
  "repository-pdf": repositoryPDF,
  "lkpk-accept": () => {
    if (role !== "reviewerUnit" || state.audit.phase !== "closing" || state.audit.lkpkAcceptance) return;
    openDialog("Terima hasil closing?", "Skenario contoh · MR Unit menerima hasil untuk ditindaklanjuti setelah LKPK terbit.", "", "Konfirmasi penerimaan", () => {
      state.audit.lkpkAcceptance = accounts[role].name;
      commit("Penerimaan MR Unit tercatat.");
    });
  },
  "lkpk-sign": () => {
    if (role !== "internal" || state.audit.phase !== "closing" || !state.audit.lkpkAcceptance) return;
    openDialog("Tandatangani LKPK contoh?", "Tanda tangan dalam skenario ini berupa catatan pengesahan pada dokumen PDF.", "", "Catat tanda tangan contoh", () => {
      state.audit.lkpkSignature = accounts[role].name;
      commit("Tanda tangan contoh dicatat. LKPK siap diterbitkan.");
    });
  },
  "lkpk-pdf": () => {
    if (!canOpen("lkpk")) return;
    const a = state.audit;
    const findings = activeInternalFindings();
    const groups = ["NC Major", "NC Minor", "Observasi"];
    const entries = [`AUD-2026-042 | ${a.draft.unit} | ${displayDate(a.draft.date)}`, `Kriteria: ${a.draft.scheme.join(", ")}`, `Tim: ${a.draft.team}`,
      state.finalized ? "Status: LKPK terbit" : "Status: Draf LKPK", "",
      ...groups.flatMap(category => {
        const matches = findings.filter(item => item.category === category);
        return [`${category} (${matches.length})`, ...matches.flatMap(item => {
          const follow = treatmentFor(item.id);
          const details = follow.version ? (category === "Observasi" ? [`Rencana perbaikan: ${follow.action}`, `Bukti pendukung: ${follow.evidence}`] : [
            `Analisis penyebab: ${follow.cause}`, `Koreksi: ${follow.correction}`, `Bukti koreksi: ${follow.correctionEvidence || "Belum tersedia"}`,
            `Tindakan korektif: ${follow.action}`, `Bukti tindakan korektif: ${follow.evidence}`
          ]) : [];
          return [`${item.id} / ${item.iso} / Auditor ${accounts[assignedAuditor(item)].name}`, item.title, `PIC ${item.pic} | Tenggat ${item.due}`, ...details, ""];
        }), ""];
      }),
      `MR Unit: ${a.lkpkAcceptance || "Menunggu konfirmasi"}`, `Lead Auditor: ${a.lkpkSignature || "Belum ditandatangani"}`, `Pengesahan akhir audit: ${a.approval || "Belum selesai"}`];
    downloadSamplePDF(`LKPK-AUD-2026-042${state.finalized ? "" : "-Draf"}.pdf`, "LKPK Audit Internal IMS", entries);
  },
  finalize: () => {
    if (role !== "internal" || state.audit.phase !== "closing" || !state.audit.lkpkAcceptance || !state.audit.lkpkSignature) return;
    openDialog("Terbitkan LKPK?", "Temuan aktif akan tersedia sebagai tugas tindak lanjut bagi Auditee.", "", "Terbitkan & teruskan ke PIC", () => {
      state.finalized = true;
      const hasFindings = activeInternalFindings().length > 0;
      advanceAudit(hasFindings ? "followup" : "corporate", hasFindings ? "LKPK terbit. Tugas diteruskan ke Auditee." : "LKPK terbit. Tidak ada temuan aktif untuk ditindaklanjuti.", "lkpk");
    });
  },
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
  else if (handlers[action]) handlers[action](id);
  else if (action.startsWith("sample-")) sampleAction(action, id);
  else if (action.startsWith("doc-") || action === "submit-digital") documentWorkflowAction(action, id);
  else if (/^(plan-|audit-|internal-|corporate-|deadline-|checklist-)|^(new-finding|start-closing|ams-sample)$/.test(action)) internalWorkflowAction(action, id);
  else externalAction(action);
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
  const account = Object.entries(accounts).find(([, item]) => item.email === email && item.group === loginType);
  if (!account || values.get("password") !== samplePassword) {
    const error = document.getElementById("login-error");
    error.textContent = "Email atau kata sandi belum cocok. Gunakan akun contoh yang tersedia.";
    error.hidden = false;
    document.getElementById("password").focus();
    return;
  }
  enterAccount(account[0]);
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
