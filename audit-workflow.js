"use strict";

const schemes = ["ISO 9001", "ISO 14001", "ISO 28000", "ISO 45001", "ISO 50001", "ISO 55001", "ISO 37001", "ISO 37301", "ISO 27001", "ISO 22301", "SMK3"];
const sampleQuestions = {
  "ISO 9001": [["9.2", "Apakah program dan bukti pelaksanaan audit tersedia?"], ["7.5", "Apakah informasi terdokumentasi yang digunakan masih berlaku?"]],
  "ISO 14001": [["6.1.2", "Apakah aspek lingkungan kegiatan sudah didata?"], ["8.1", "Apakah pengendalian operasi dapat ditunjukkan?"]],
  "ISO 45001": [["6.1.2", "Apakah identifikasi bahaya dan penilaian risiko tersedia?"], ["8.1", "Apakah pengendalian risiko diterapkan di area kerja?"]]
};
const samplePlanTemplates = {
  unit: { label: "Unit pembangkit", tasks: ["Pembukaan dan tinjauan dokumen", "Pemeriksaan area operasi dan bukti", "Konsolidasi temuan dan closing", "Verifikasi bukti dan penerimaan hasil"] },
  office: { label: "Head Office", tasks: ["Pembukaan dan tinjauan kebijakan IMS", "Tinjauan pemilik proses dan pengendalian", "Penelusuran bukti lintas fungsi", "Konsolidasi temuan dan closing"] },
  support: { label: "Unit pendukung", tasks: ["Pembukaan dan tinjauan layanan pendukung", "Pemeriksaan proses layanan dan bukti", "Konsolidasi temuan dan closing", "Verifikasi bukti dan penerimaan hasil"] }
};
const sampleEquivalence = {
  reference: "EQ-01",
  sources: [["ISO 14001", "8.1"], ["ISO 45001", "8.1"]],
  prompt: "Periksa satu rangkaian bukti pengendalian operasi. Catat penerapan untuk lingkungan dan K3 pada rujukan masing-masing."
};

function createAuditScenario() {
  return {
    phase: "planning",
    draft: { title: "Audit IMS Semester II", unit: "Unit Pembangkit A", date: "2026-12-07", scheme: ["ISO 9001", "ISO 14001"], duration: 3, team: "Aditya Pratama, Faris Pradana", focus: "Operasi, Pemeliharaan, dan Lingkungan" },
    saved: false, letter: "", noticeLetter: "", checklist: null, followups: {}, preparation: {}, lkpk: createLkpk()
  };
}

const auditPhase = {
  planning: ["Draf program", "SMT HO"], scheduled: ["Terjadwal", "SMT Unit dan tim audit"],
  fieldwork: ["Berlangsung", "Tim audit"], closing: ["Finalisasi LKPK", "Auditor dan pihak unit"],
  revision: ["Perlu Revisi", "Tim audit"], followup: ["Tindak Lanjut", "PIC Auditee dan tim audit"],
  closed: ["Closed", "Selesai"], postponed: ["Ditunda", "SMT HO"], cancelled: ["Dibatalkan", "SMT HO"]
};

const auditAccess = {
  program: ["planner", "internal", "auditor", "smt", "reviewerUnit", "corporate"],
  "audit-plan": ["planner", "internal", "auditor", "smt", "reviewerUnit", "corporate"],
  assignment: ["planner", "internal", "auditor", "smt", "reviewerUnit", "corporate"],
  fieldwork: ["internal", "auditor", "smt"],
  "audit-checklist": ["planner", "internal", "auditor", "smt"],
  closing: ["internal"],
  lkpk: ["planner", "internal", "auditor", "auditee", "reviewerUnit", "corporate", "smt"],
  "internal-follow": ["planner", "auditee", "reviewerUnit", "auditor", "internal", "corporate", "smt"],
  "corporate-review": ["corporate"],
  "audit-deadlines": ["admin"],
  "audit-master": ["admin", "planner"], "sample-admin": ["admin"], "sample-notices": ["planner", "auditee", "smt", "reviewerUnit", "corporate", "internal", "auditor", "external"]
};
const auditTitles = {
  program: "Program & Rencana Audit", "audit-plan": "Audit Plan", assignment: "Detail & Penugasan",
  fieldwork: "Pelaksanaan Audit", "audit-checklist": "Checklist Audit", closing: "Closing Audit",
  lkpk: "Finalisasi LKPK", "internal-follow": "Tindak Lanjut Internal", "corporate-review": "Pengesahan Audit",
  "audit-deadlines": "Tenggat Temuan", "audit-master": "Master Audit", "sample-admin": "Akses Eksternal", "sample-notices": "Notifikasi Tugas"
};
const treatmentLabels = {
  todo: ["Belum diajukan", "warning"],
  verification: ["Menunggu Auditor", "warning"],
  leadVerification: ["Menunggu Lead Auditor", "warning"],
  auditorRevision: ["Perlu perbaikan", "warning"],
  verified: ["Closed", "success"]
};

let focusedFollowUp = "";

function canOpenInternal(target) {
  if (target === "sample-notices" && isExternalActor()) return true;
  if (!(auditAccess[target] ?? []).includes(role)) return false;
  if (["audit-plan", "assignment", "fieldwork", "audit-checklist", "lkpk", "closing", "internal-follow"].includes(target) &&
      !canReadAuditUnit(activeUnitRecord())) return false;
  if (["closing", "lkpk"].includes(target)) {
    if (!["closing", "revision", "followup", "closed"].includes(state.audit.phase)) return false;
    return state.audit.lkpk.stage !== "draft" || ["internal", "auditor", "planner"].includes(role);
  }
  if (target === "fieldwork") return ["fieldwork", "closing", "revision", "followup", "closed"].includes(state.audit.phase);
  if (target === "audit-checklist") return Boolean(state.audit.checklist);
  return true;
}

function auditStatus() {
  const phase = state.audit.phase;
  return badge(auditPhase[phase][0], phase === "closed" ? "success" : "warning");
}

function currentAuditMeta() {
  return `${auditIdentifier()} · ${escapeHTML(state.audit.draft.unit)} · Audit internal IMS`;
}

function displayDate(value) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function actionLink(label, action, id, kind = "primary small") {
  return button(label, action, kind, `data-id="${id}"`);
}

function textField(name, label, value = "", type = "text") {
  return field(name, label, `<input id="${name}" name="${name}" type="${type}" value="${escapeHTML(value)}" maxlength="120" required>`);
}

function localEvidence(name, label, example, previous = "") {
  return `<div class="field evidence-picker">
    <label for="${name}">${label}</label><input id="${name}" name="${name}" type="file" accept=".pdf,application/pdf">
    ${previous ? `<span class="meta">Berkas sebelumnya · ${escapeHTML(previous)}</span>` : ""}
    <label class="check-option"><input type="checkbox" name="${name}-example" value="yes" ${previous ? "" : "checked"}> Gunakan ${escapeHTML(example)}</label></div>`;
}

function evidenceName(data, key, example, previous = "") {
  const picked = data.get(key);
  if (picked?.name) {
    if (!/\.pdf$/i.test(picked.name) || picked.size > 10 * 1024 * 1024) return null;
    return picked.name;
  }
  return data.get(`${key}-example`) ? example : previous;
}

function activeInternalFindings() {
  return state.findings.filter(item => item.category !== "Dibatalkan");
}

function assignedAuditor(finding) {
  return finding.auditor || "auditor";
}

function exampleFindingDeadline(start, category) {
  const rules = state.samples.deadlineRule;
  if (category === "Observasi") return "";
  const date = new Date(`${start}T00:00:00Z`);
  const days = category === "NC Major" ? rules.major : rules.minor;
  for (let count = 0; count < days;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (rules.calendar === "calendar" || (date.getUTCDay() > 0 && date.getUTCDay() < 6)) count++;
  }
  return date.toISOString().slice(0, 10);
}

function bankQuestions(scheme) {
  const example = sampleQuestions[scheme] || [[scheme === "SMK3" ? "1.1" : "4.1", "Bukti penerapan persyaratan tersedia pada fungsi terkait?"]];
  return [...example, ...state.samples.questionAdditions.filter(q => q.scheme === scheme).map(q => [q.clause, q.question, q.area])];
}

function treatmentFor(id) {
  return state.audit.followups[id] ?? { status: "todo", cause: "", correction: "", action: "", evidence: "", version: 0, note: "", history: [] };
}

function followUpOwner(finding, status) {
  if (["todo", "auditorRevision"].includes(status)) return "auditee";
  if (status === "verification") return assignedAuditor(finding);
  if (status === "leadVerification") return "internal";
  return "";
}

function ownFollowUpTasks() {
  if (!state.finalized || !canOpen("internal-follow")) return [];
  return activeInternalFindings().flatMap(finding => {
    const follow = treatmentFor(finding.id);
    if (followUpOwner(finding, follow.status) !== role) return [];
    const [phase, tone] = treatmentLabels[follow.status];
    return [{ title: escapeHTML(finding.title), meta: `Temuan ${finding.id} · ${currentAuditMeta()}`, route: "internal-follow",
      findingId: finding.id, label: "Buka tindak lanjut", phase, tone, status: "action", instruction: "Buka temuan untuk melihat status bukti dan tindakan yang tersedia." }];
  });
}

function advanceAudit(phase, message, target) {
  state.audit.phase = phase;
  if (target) screen = target;
  commit(message);
}

function internalTask() {
  if (!Object.values(auditAccess).some(list => list.includes(role)) || role === "external") return null;
  const { phase, lkpk } = state.audit;
  let route;
  let mine = false;
  if (phase === "planning") {
    if (role !== "planner") return null;
    route = "audit-plan";
    mine = true;
  } else if (["postponed", "cancelled"].includes(phase)) {
    route = "audit-plan";
  } else if (phase === "scheduled") {
    route = "assignment";
    mine = ["internal", "auditor"].includes(role) || role === "smt" && !state.audit.preparation.notice;
  } else if (phase === "fieldwork") {
    route = ["internal", "auditor"].includes(role) ? "fieldwork" : "assignment";
    mine = route === "fieldwork";
  } else if (phase === "closing" || phase === "revision") {
    route = canOpen("lkpk") ? "lkpk" : "assignment";
    if (route === "lkpk") {
      const eligible = { draft: ["internal", "auditor"], shared: ["auditee", "smt", "internal", "auditor"], revision: ["internal", "auditor", "auditee"],
        approval: [lkpkRoute(false).find(actor => !lkpk.approvals[actor])] };
      mine = (eligible[lkpk.stage] || []).includes(role);
    }
  } else {
    route = phase === "closed" ? "lkpk" : "internal-follow";
  }
  if (!canOpen(route)) return null;
  const [label] = auditPhase[phase];
  return { title: escapeHTML(state.audit.draft.title), meta: currentAuditMeta(), route, label: "Buka audit", phase: label, tone: phase === "closed" ? "success" : "warning",
    status: phase === "closed" ? "complete" : mine ? "action" : "waiting", instruction: mine ? "Buka audit untuk melihat tindakan yang tersedia." : "Buka audit untuk melihat progresnya." };
}

function auditProgram() {
  return programAndUnitsView();
}

function annualAgenda() {
  return annualAgendaView();
}

function agendaSessions(plan) {
  const schedule = [["09:00", "10:30"], ["10:00", "12:00"], ["10:00", "13:30"], ["09:00", "11:00"]];
  if (plan.sessions) return plan.sessions.map((session, i) => ({ ...session, day: session.day ?? i + 1 }));
  const template = samplePlanTemplates[plan.template] ?? samplePlanTemplates.unit;
  return schedule.slice(0, plan.duration).map(([start, end], index) => ({
    day: index + 1, start, end, task: index + 1 === plan.duration ? `${index === 1 ? template.tasks[index] + ", " : ""}Konsolidasi temuan dan closing` : index === 2 ? "Penelusuran bukti tambahan" : template.tasks[index],
    area: plan.focus, clause: "8.1", auditor: plan.team.split(",")[0].trim()
  }));
}

function agendaMarkup(plan) {
  const editable = screen === "audit-plan" && role === "planner" && state.audit.phase === "planning" && state.audit.saved;
  return `<div class="table-wrap" tabindex="0" aria-label="Gulir agenda"><table aria-label="Agenda rancangan audit"><thead><tr><th scope="col">Hari</th><th scope="col">Waktu</th><th scope="col">Kegiatan / Area</th><th scope="col">Klausul</th><th scope="col">Auditor</th>${editable ? '<th scope="col">Aksi</th>' : ""}</tr></thead><tbody>
    ${agendaSessions(plan).map((session, i) => `<tr><td>Hari ${session.day}</td><td>${escapeHTML(session.start)}–${escapeHTML(session.end)}</td><td>${escapeHTML(session.task)}<br><span class="meta">${escapeHTML(session.area)}</span></td><td>${escapeHTML(session.clause)}</td><td>${escapeHTML(session.auditor)}</td>${editable ? `<td>${actionLink(`Ubah sesi ${i + 1}`, "plan-session", i, "small")}</td>` : ""}</tr>`).join("")}
    </tbody></table></div>${editable ? `<div class="panel-body">${button("Tambah sesi", "plan-session-add", "small")}</div>` : ""}`;
}

function auditPlan() {
  const { phase, draft, saved } = state.audit;
  const program = programFor();
  const edit = role === "planner" && phase === "planning";
  const warnings = auditTeamWarning(draft, activeUnitRecord());
  const editButtons = edit ? button(saved ? "Ubah Audit Unit" : "Susun Audit Unit", "plan-edit", "primary") +
    (saved ? button("Isi nomor surat AMS", "plan-letters") + button("Tetapkan dan Kirim", "plan-send", "primary") : "") : "";
  const scheduleButtons = role === "planner" && ["scheduled", "postponed", "cancelled"].includes(phase)
    ? button("Jadwalkan ulang", "ops-reschedule", "primary") + (phase === "scheduled" ? button("Tunda", "ops-postpone") + button("Batalkan", "ops-cancel") : "") : "";
  const standardsButton = role === "planner" && ["scheduled", "fieldwork"].includes(phase) ? button("Ubah standar", "ops-standards") : "";
  const areaButton = role === "internal" && ["scheduled", "fieldwork"].includes(phase) ? button("Tugaskan auditor per area", "ops-assign-areas") : "";
  const letters = panel("Surat program", `<div class="panel-body">${facts([["Surat pemberitahuan", escapeHTML(program.noticeLetter || "Belum diisi")], ["Surat tugas", escapeHTML(program.letter || "Belum diisi")]], "inline")}
    <div class="actions">${program.noticeLetter ? actionLink("Unduh surat pemberitahuan", "audit-letter", "notice", "small") : ""}${program.letter ? actionLink("Unduh surat tugas", "audit-letter", "assignment", "small") : ""}</div></div>`);
  const programInfo = panel("Program Audit", `<div class="panel-body">${facts([["Program", escapeHTML(program.id + " · " + program.title)], ["Periode", displayDate(program.start) + " – " + displayDate(program.end)],
    ["Sasaran", escapeHTML(program.objectives)], ["Lingkup", escapeHTML(program.scope)]], "inline")}</div>`, program.status);
  const details = panel("Cakupan dan penugasan", `<div class="panel-body">${facts([["Unit", escapeHTML(draft.unit)], ["Jadwal", escapeHTML(auditDateLabel(draft))], ["Standar", escapeHTML(draft.scheme.join(", "))],
    ["Lead Auditor", escapeHTML(draft.lead || "Belum dipilih")], ["Tim auditor", escapeHTML(draft.team)], ["Area/Fungsi", escapeHTML((draft.areas || []).map(area => area + (draft.areaAssignments?.[area] ? " · " + accounts[draft.areaAssignments[area]].name : "")).join(", "))]], "inline")}</div>`);
  const history = state.audit.scheduleHistory || [];
  const historyPanel = history.length ? panel("Riwayat jadwal", '<div class="panel-body"><ul class="plain-list">' + history.map(item =>
    '<li><strong>Versi ' + item.version + ' · ' + escapeHTML((item.beforeLabel || formatScheduleDate(item.before)) + " → " + (item.afterLabel || formatScheduleDate(item.after))) +
    '</strong><span>' + escapeHTML(item.reason) + '</span></li>').join("") + '</ul></div>') : "";
  return header("Audit Plan", currentAuditMeta(), auditStatus()) + '<div class="stack">' + programInfo + details +
    (warnings.length ? note("Peringatan penugasan", '<ul>' + warnings.map(text => '<li>' + escapeHTML(text) + '</li>').join("") + '</ul>', "warning") : "") +
    panel("Agenda harian", agendaMarkup(draft), (samplePlanTemplates[draft.template] ?? samplePlanTemplates.unit).label) + letters + historyPanel + '</div>' +
    actions("", button("Kembali ke program", "program") + editButtons + scheduleButtons + standardsButton + areaButton);
}

function assignmentView() {
  const { phase, draft, preparation } = state.audit;
  const editable = ["internal", "auditor"].includes(role) && phase === "scheduled";
  const requests = preparation.requests || [];
  const requestRows = requests.map(item => {
    const fileLinks = item.files.map((file, i) => actionLink("Unduh " + escapeHTML(file.name), "audit-support-download", item.id + ":" + i, "small")).join("");
    return `<article class="dash-item"><div><h3>${escapeHTML(item.title)}</h3><p class="meta">${escapeHTML(item.area)} · ${item.status}</p>
      ${fileLinks ? '<div class="actions">' + fileLinks + '</div>' : ""}</div><div class="actions">
      ${role === "smt" ? actionLink("Unggah data", "audit-support-upload", item.id, "small") : ""}
      ${editable && item.status === "Diunggah" ? actionLink("Minta kelengkapan", "audit-support-more", item.id, "small") : ""}</div></article>`;
  }).join("");
  const details = panel("Persiapan audit", `<div class="panel-body">${facts([["Jadwal diterima / auditee diberi tahu", preparation.notice ? "Terkonfirmasi" : "Menunggu konfirmasi SMT Unit"],
    ["Informasi pembekalan", escapeHTML(preparation.briefing || "Belum dijadwalkan")], ["Evaluasi Audit Plan", escapeHTML(preparation.evaluation || "Belum dicatat")]], "inline")}
    <div class="actions">${phase === "scheduled" && role === "smt" && !preparation.notice ? button("Konfirmasi penerimaan jadwal", "audit-receive") : ""}
    ${phase === "scheduled" && role === "planner" ? button("Jadwalkan pembekalan", "audit-briefing") : ""}
    ${editable ? button("Catat evaluasi Audit Plan", "audit-eval") : ""}</div></div>`);
  return `${header("Detail & penugasan audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${panel("Informasi penugasan", `<div class="panel-body">${facts([["Jadwal", escapeHTML(auditDateLabel(draft))], ["Tim auditor", escapeHTML(draft.team)],
      ["Standar", escapeHTML(draft.scheme.join(", "))], ["Area audit", escapeHTML(draft.focus)]], "inline")}</div>`)}${details}
      ${panel("Permintaan data pendukung", requestRows || '<div class="panel-body">Belum ada permintaan.</div>')}
      ${panel("Agenda penugasan", agendaMarkup(draft))}</div>
    ${actions("", button("Lihat Audit Plan", "audit-plan") + (editable ? button("Minta data pendukung", "audit-request") + (draft.tentative ? "" : button("Audit dimulai", "audit-start", "primary")) :
      phase === "fieldwork" && canOpen("fieldwork") ? button("Buka pelaksanaan audit", "fieldwork", "primary") : ""))}`;
}

function fieldworkView() {
  const audit = state.audit;
  const active = audit.phase === "fieldwork" && ["internal", "auditor"].includes(role);
  const notes = audit.preparation;
  const comments = (notes.fieldComments || []).map(comment =>
    `<li><strong>${escapeHTML(comment.by)} · ${localeAuditTime(comment.at)}</strong><span>${escapeHTML(comment.text)}</span></li>`).join("");
  const attachments = ["opening", "closing"].filter(kind => notes[kind + "File"]).map(kind =>
    actionLink("Unduh daftar hadir " + kind, "audit-meeting-file", kind, "small")).join("");
  return `${header("Pelaksanaan audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${panel("Catatan pelaksanaan", `<div class="panel-body">${facts([["Opening meeting", escapeHTML(notes.opening || "Belum dicatat")], ["Closing meeting", escapeHTML(notes.closing || "Belum dicatat")],
      ["Review dokumen", escapeHTML(notes.documentReview || "Belum dicatat")], ["Identifikasi awal dan diskusi", escapeHTML(notes.fieldNotes || "Belum dicatat")]], "inline")}
      <div class="actions">${attachments}${active ? button("Catat pelaksanaan", "audit-field-notes") : ""}
      ${audit.phase === "fieldwork" && role === "smt" ? button("Tambah komentar", "audit-field-comment") : ""}</div>
      ${comments ? `<details class="section-gap"><summary>Komentar SMT Unit</summary><ul class="plain-list">${comments}</ul></details>` : ""}</div>`)}
      ${panel("Temuan tercatat", table(state.findings, false))}</div>
    ${actions("", button("Buka checklist", "audit-checklist") + (active ? (!state.findings.length ? button("Muat temuan contoh", "audit-load-examples") : "") +
      button("Catat temuan", "new-finding") + button("Pelaksanaan selesai", "start-closing", "primary") : ""))}`;
}

function buildAuditChecklist(draft = state.audit.draft) {
  const selected = draft.scheme;
  const areas = draft.areas?.length ? draft.areas : ["Sistem Manajemen"];
  const items = selected.flatMap(scheme => bankQuestions(scheme).map(([clause, question, area], i) =>
    ({ ids: [[scheme, clause]], area: area || areas[i % areas.length], question, result: "", note: "" })));
  for (const group of [sampleEquivalence, ...(state.samples.equivalence || [])]) {
    if (!group.sources.every(([scheme]) => selected.includes(scheme))) continue;
    const equivalents = group.sources.map(([scheme, clause]) => items.find(item => item.ids.length === 1 && item.ids[0][0] === scheme && item.ids[0][1] === clause));
    if (equivalents.every(Boolean)) {
      for (const equivalent of equivalents) items.splice(items.indexOf(equivalent), 1);
      items.push({ ids: group.sources, area: group.area || "Operasi", question: group.prompt, result: "", note: "" });
    }
  }
  return { items };
}

function checklistMarkup(items, external = false) {
  const mode = external ? state.external.checklistGroup : state.audit.checklistGroup;
  const editable = external ? isExternalActor() && state.external.status === "running" :
    ["internal", "auditor"].includes(role) && state.audit.phase === "fieldwork";
  const groups = new Map();
  items.forEach(item => {
    const i = external ? state.external.checklist.indexOf(item) : state.audit.checklist.items.indexOf(item);
    const key = mode === "clause" ? item.ids[0][1] : item.area;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ item, i });
  });
  return `<div class="actions">${actionLink("Per Area/Fungsi", external ? "external-group-area" : "checklist-group", "area", mode !== "clause" ? "primary small" : "small")}
    ${actionLink("Per klausul", external ? "external-group-clause" : "checklist-group", "clause", mode === "clause" ? "primary small" : "small")}</div>
    ${[...groups].map(([name, entries]) => panel(escapeHTML((mode === "clause" ? "Klausul " : "") + name), entries.map(({ item, i }) =>
      `<article class="dash-item"><div><h3>${escapeHTML(item.question)}</h3><p class="meta">${escapeHTML(item.ids.map(pair => pair.join(" · ")).join(" / "))}</p>
      <p>${escapeHTML(item.result || "Belum diisi")}${item.note ? " · " + escapeHTML(item.note) : ""}</p></div>
      ${editable ? `<div class="actions">${actionLink("Isi pemeriksaan", external ? "external-check-item" : "checklist-item", i, "small")}
      ${!external && ["Tidak Sesuai", "Observasi"].includes(item.result) && !item.findingId ? actionLink("Buat temuan", "checklist-finding", i, "small") : ""}</div>` : ""}</article>`).join(""))).join("")}`;
}

function editChecklistItem(item) {
  const choices = ["Sesuai", "Tidak Sesuai", "Observasi", "Tidak Berlaku"];
  const select = field("result", "Hasil pemeriksaan", `<select name="result" id="result">${choices.map(value => `<option${item.result === value ? " selected" : ""}>${value}</option>`).join("")}</select>`);
  const notes = field("note", "Catatan pemeriksaan", `<textarea id="note" name="note">${escapeHTML(item.note)}</textarea>`);
  return openDialog("Isi checklist", escapeHTML(item.question), select + notes, "Simpan pemeriksaan", data => {
    item.result = data.get("result");
    item.note = data.get("note").trim();
    commit("Hasil pemeriksaan tersimpan.");
  });
}

function checklistView() {
  const { items } = state.audit.checklist;
  const assignments = state.audit.draft.areaAssignments || {};
  const ordered = [...items].sort((a, b) => Number(assignments[b.area] === role) - Number(assignments[a.area] === role));
  return `${header("Checklist audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${checklistMarkup(ordered)}</div>${actions("", button("Kembali ke pelaksanaan", canOpen("fieldwork") ? "fieldwork" : "assignment"))}`;
}

function internalFollowView() {
  if (!state.finalized) return `${header("Tindak lanjut internal", currentAuditMeta(), auditStatus())}${note("Menunggu LKPK terbit", "Pengajuan bukti tersedia setelah persetujuan LKPK selesai.")}`;
  const findings = activeInternalFindings();
  const selected = findings.find(item => item.id === focusedFollowUp);
  const cards = (selected ? [selected] : findings).map(finding => {
    const follow = treatmentFor(finding.id);
    const [status, tone] = treatmentLabels[follow.status];
    const owner = followUpOwner(finding, follow.status);
    const evidence = (follow.files || []).map((f, i) => actionLink(escapeHTML(f.name), "internal-evidence", finding.id + ":" + i, "small")).join("");
    const controls = role !== owner ? "" : role === "auditee" ? actionLink(follow.version ? "Kirim ulang bukti" : "Ajukan bukti", "internal-submit", finding.id) :
      actionLink("Verifikasi bukti", "internal-confirm", finding.id) + actionLink("Kembalikan", "internal-return", finding.id, "small");
    const overdue = finding.dueDate && finding.dueDate < (state.samples.deadlineAsOf || auditToday()) && follow.status !== "verified";
    return panel(escapeHTML(finding.title), `<div class="panel-body" data-follow-heading="${finding.id}" tabindex="-1"><div class="task-caption">${categoryBadge(finding.category)}${badge(status, tone)}
      ${overdue ? badge("Lewat tenggat", "warning") : ""}</div>
      <p class="meta">${escapeHTML(finding.iso)} · PIC ${escapeHTML(finding.pic)} · Tenggat ${escapeHTML(finding.due || "—")}</p>
      ${follow.note ? note("Alasan pengembalian", escapeHTML(follow.note), "warning") : ""}
      ${follow.version ? facts([["Pelaksanaan tindak lanjut", escapeHTML(follow.action)], ["Bukti", escapeHTML(follow.evidence)]], "inline") : ""}
      <div class="actions section-gap">${evidence}${controls}${follow.history.length ? actionLink("Riwayat verifikasi", "internal-history", finding.id, "small") : ""}</div></div>`, auditIdentifier() + "-" + finding.id);
  });
  return `${header("Tindak lanjut internal", currentAuditMeta(), auditStatus())}<div class="stack">${cards.join("") || note("Tidak ada temuan", "Audit tidak memiliki temuan aktif.")}</div>
    ${actions("", (selected ? button("Lihat semua temuan", "internal-follow") : "") + button("Lihat LKPK final", "lkpk") + button("Unduh status tindak lanjut", "internal-status-pdf"))}`;
}

function closeAuditWhenVerified(message) {
  const pending = activeInternalFindings().some(item => item.category !== "Observasi" && treatmentFor(item.id).status !== "verified");
  if (!pending && state.audit.phase !== "closed") {
    state.audit.phase = "closed";
    auditNotice(["corporate"], "Audit otomatis Closed", auditIdentifier() + " · " + state.audit.draft.unit);
    return commit(message + " Audit otomatis Closed.");
  }
  return commit(message);
}

function corporateView() {
  return header("Ringkasan audit", "Jadwal, progres LKPK, dan tindak lanjut lintas unit") +
    '<div class="stack">' + panel("Agenda 52 Weeks", annualAgenda()) + summaryPanel() + '</div>' +
    actions("", button("Buka daftar Audit Unit", "program") + (canOpen("external-list") ? button("Buka audit eksternal", "external-list") : ""));
}

function auditToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function deadlinesView() {
  const rule = state.samples.deadlineRule;
  const rows = activeInternalFindings().filter(finding => finding.category !== "Observasi").map(f => {
    const overdue = f.dueDate && f.dueDate < (state.samples.deadlineAsOf || auditToday()) && treatmentFor(f.id).status !== "verified";
    return `<article class="dash-item"><div><h3>${escapeHTML(f.title)}</h3><p class="meta">${escapeHTML(f.due)} · ${escapeHTML(f.pic)}</p></div>${overdue ? badge("Lewat tenggat", "warning") : ""}</article>`;
  });
  return `${header("Tenggat temuan", currentAuditMeta(), button("Pilih tanggal simulasi", "sample-as-of"))}<div class="stack">
    ${panel("Default tenggat NC", `<div class="panel-body">${facts([["Jenis hari", rule.calendar === "workday" ? "Senin–Jumat" : "Kalender"], ["Major", rule.major + " hari"], ["Minor", rule.minor + " hari"]], "inline")}
      ${button("Atur tenggat contoh", "sample-deadline-rule", "small")}</div>`)}
    ${panel("Tenggat NC", rows.join("") || '<div class="panel-body">Belum ada temuan NC aktif.</div>')}</div>`;
}

function masterAuditView() {
  const admin = role === "admin";
  const catalog = extraStandards().map(standard => {
    const items = bankQuestions(standard);
    return '<details class="panel-body"><summary>' + escapeHTML(standard) + ' · ' + items.length + ' pertanyaan</summary><ul class="plain-list">' +
      items.map(([clause, question, area]) => '<li><strong>' + escapeHTML(clause + (area ? " · " + area : "")) + '</strong><span>' + escapeHTML(question) + '</span></li>').join("") + '</ul></details>';
  }).join("");
  const units = unitMaster.map(unit => '<article class="dash-item"><div><h3>' + escapeHTML(unit.name) + '</h3><p class="meta">' +
    escapeHTML(unit.code + " · " + unit.type + " · " + unit.city) + '</p></div></article>').join("");
  return header("Master Audit", "Referensi standar, Area/Fungsi, pertanyaan, dan sertifikat", badge(simulation)) + '<div class="stack">' +
    panel("Unit", units) + panel("Area/Fungsi", '<div class="panel-body">' + escapeHTML(auditAreas().join(" · ")) +
    (admin ? '<div class="actions">' + button("Tambah Area/Fungsi", "ops-add-area", "small") + '</div>' : "") + '</div>') +
    panel("Standar dan Bank Pertanyaan", catalog + (admin ? '<div class="panel-body actions">' + button("Tambah standar", "ops-add-standard", "small") + button("Tambah pertanyaan", "checklist-bank-add", "small") + '</div>' : "")) +
    panel("Pemetaan klausul setara contoh", '<div class="panel-body"><ul class="plain-list">' +
    [sampleEquivalence, ...(state.samples.equivalence || [])].map(group => '<li><strong>' +
      escapeHTML(group.sources.map(source => source.join(" · ")).join(" / ")) + '</strong><span>' + escapeHTML(group.prompt) + '</span></li>').join("") + '</ul>' +
    (role === "planner" ? button("Tambah pemetaan", "ops-equivalence", "small") : "") + '</div>') +
    (admin ? adminControls() : "") + '</div>';
}

const auditPages = {
  program: auditProgram, "audit-plan": auditPlan, assignment: assignmentView, fieldwork: fieldworkView,
  "audit-checklist": checklistView, "internal-follow": internalFollowView, "corporate-review": corporateView,
  "audit-deadlines": deadlinesView, "audit-master": masterAuditView, "sample-admin": sampleAdmin, "sample-notices": sampleNoticeView
};

function editPlan() {
  const draft = state.audit.draft;
  const available = extraStandards();
  const standards = masterCheckboxes("scheme", "Standar audit", available, draft.scheme);
  const units = masterCheckboxes("unit", "Unit atau unit gabungan", unitMaster.map(unit => [unit.code, unit.name]), draft.unitCodes || []);
  const areas = masterCheckboxes("areas", "Area/Fungsi", auditAreas(), draft.areas || []);
  const duration = selectValues("duration", "Durasi pola agenda", ["2", "3", "4"], String(draft.duration));
  const template = selectValues("template", "Pola agenda contoh", Object.entries(samplePlanTemplates).map(([key, value]) => [key, value.label]), draft.template || "unit");
  const areaType = selectValues("areaType", "Cakupan persetujuan LKPK", [["unit", "Area Unit"], ["ho", "Area Head Office"]], auditAreaIsHo() ? "ho" : "unit");
  const lead = selectValues("lead", "Lead Auditor", [["", "Pilih Lead Auditor"], accounts.internal.name], draft.lead || "");
  const member = '<label class="check-option"><input type="checkbox" name="member" value="yes"' + (draft.team.includes(accounts.auditor.name) ? " checked" : "") + '> ' + accounts.auditor.name + ' · Auditor</label>';
  openDialog("Susun Audit Unit", escapeHTML(programFor().title), units + scheduleFields(draft) + areaType + template + duration + standards + areas + lead + member, "Simpan draf", data => {
    const scheme = data.getAll("scheme");
    const schedule = readSchedule(data);
    const chosen = unitMaster.filter(unit => data.getAll("unit").includes(unit.code));
    const selectedAreas = data.getAll("areas");
    if (!schedule) return;
    if (!scheme.length || !chosen.length || !selectedAreas.length) return dialogError("Pilih unit, standar, dan Area/Fungsi.");
    const team = [data.get("lead"), data.has("member") ? accounts.auditor.name : ""].filter(Boolean).join(", ");
    const duration = Number(data.get("duration"));
    const template = data.get("template");
    state.audit.draft = { ...draft, ...schedule, unit: chosen.map(unit => unit.name).join(" & "), unitCodes: chosen.map(unit => unit.code),
      city: [...new Set(chosen.map(unit => unit.city))].join(" / "), scheme, duration, team, template, areaType: data.get("areaType"),
      lead: data.get("lead"), areas: selectedAreas, focus: selectedAreas.join(", "),
      sessions: draft.team === team && draft.duration === duration && (draft.template || "unit") === template ? draft.sessions : undefined };
    state.audit.saved = true;
    commit("Draf Audit Unit disimpan.");
  });
}

function editAgendaSession(id) {
  const { draft } = state.audit;
  const sessions = agendaSessions(draft);
  const adding = id === undefined;
  const session = adding ? { day: 1, start: "13:00", end: "14:00", task: "", area: draft.focus, clause: "8.1" } : sessions[id];
  if (!session) return;
  const team = draft.team.split(",").map(name => name.trim()).filter(Boolean);
  const days = field("day", "Hari audit", `<select id="day" name="day">${Array.from({ length: draft.duration }, (_, i) => i + 1).map(day => `<option value="${day}"${day === session.day ? " selected" : ""}>Hari ${day}</option>`).join("")}</select>`);
  openDialog(adding ? "Tambah sesi audit" : "Ubah sesi audit", currentAuditMeta(), days +
    `<div class="form-row">${textField("start", "Jam mulai", session.start, "time")}${textField("end", "Jam selesai", session.end, "time")}</div>` +
    textField("task", "Kegiatan", session.task) + textField("area", "Area", session.area) + textField("clause", "Klausul", session.clause) +
    field("auditor", "Auditor", `<select id="auditor" name="auditor">${team.map(name => `<option${name === session.auditor ? " selected" : ""}>${escapeHTML(name)}</option>`).join("")}</select>`), "Simpan sesi", data => {
      const start = data.get("start");
      const end = data.get("end");
      if (start >= end) return dialogError("Jam selesai harus setelah jam mulai.");
      const day = Number(data.get("day"));
      const auditor = data.get("auditor");
      const clash = sessions.find((item, i) => i !== Number(id) && item.day === day && item.auditor === auditor && start < item.end && end > item.start);
      if (clash) return dialogError(`Jadwal bertabrakan dengan sesi ${clash.task} pada hari ${day} (${clash.start}–${clash.end}).`);
      sessions[adding ? sessions.length : id] = { day, start, end, task: data.get("task").trim(), area: data.get("area").trim(), clause: data.get("clause").trim(), auditor };
      draft.sessions = sessions.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
      commit("Sesi diperbarui pada agenda Audit Plan.");
    });
}

function submitTreatment(finding) {
  const follow = treatmentFor(finding.id);
  const label = finding.category === "Observasi" ? "Pelaksanaan rencana perbaikan" : "Pelaksanaan koreksi dan tindakan korektif";
  const files = field("files", "Bukti pelaksanaan", '<input id="files" name="files" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">', "Maksimum 8 MB per berkas");
  const sample = '<label class="check-option"><input name="sample" value="yes" type="checkbox"> Gunakan bukti contoh</label>';
  return openDialog("Ajukan bukti tindak lanjut", escapeHTML(finding.title), textarea("action", label, follow.action) + files + sample, "Kirim ke Auditor", async data => {
    const description = data.get("action").trim();
    if (!description) return dialogError("Jelaskan pelaksanaan tindak lanjut.");
    const records = [];
    for (const file of data.getAll("files")) {
      const record = await storeAuditEvidence(file);
      if (record === false) return;
      if (record) records.push(record);
    }
    const evidence = records.length ? records.map(file => file.name).join(", ") : data.get("sample") ? "Bukti-tindak-lanjut-contoh.pdf" : follow.evidence;
    if (!evidence) return dialogError("Lampirkan bukti atau pilih bukti contoh.");
    const version = follow.version + 1;
    const update = { action: description, evidence, files: records.length ? records : data.get("sample") ? [] : follow.files || [] };
    state.audit.followups[finding.id] = { ...follow, ...update, version, status: "verification", note: "",
      history: [...follow.history, { role, version, event: "Bukti diajukan", at: new Date().toISOString(), ...update }] };
    focusedFollowUp = finding.id;
    auditNotice([assignedAuditor(finding)], "Bukti tindak lanjut diajukan", auditIdentifier() + "-" + finding.id);
    commit("Bukti dikirim ke Auditor yang bertugas.");
  });
}

function internalWorkflowAction(action, id) {
  const audit = state.audit;
  const { phase, draft, preparation } = audit;
  const auditor = ["internal", "auditor"].includes(role) && canReadAuditUnit(activeUnitRecord());
  if (action === "audit-agenda-filter" && (canOpen("program") || role === "corporate")) {
    const current = state.samples.agendaFilter || {};
    const units = [...new Set(agendaRows().map(row => row[1]))];
    const options = (key, label, labels) => field(key, label, `<select id="${key}" name="${key}"><option value="">Semua</option>${labels.map(value => `<option${current[key] === value ? " selected" : ""}>${escapeHTML(value)}</option>`).join("")}</select>`);
    return openDialog("Filter agenda mingguan", simulation, options("unit", "Unit", units) + options("type", "Jenis audit", ["Internal", "Eksternal"]) + options("scheme", "Standar", extraStandards()), "Terapkan filter", data => {
      state.samples.agendaFilter = Object.fromEntries(data);
      commit();
    });
  }
  if (role === "planner" && phase === "planning") {
    if (action === "plan-edit") return editPlan();
    if (audit.saved && action === "plan-session") return editAgendaSession(id);
    if (audit.saved && action === "plan-session-add") return editAgendaSession();
    if (audit.saved && action === "plan-letters") {
      return openDialog("Isi nomor surat dari AMS", "Salin nomor surat yang sudah diterbitkan di AMS.",
        textField("notice", "Nomor surat pemberitahuan", programFor().noticeLetter || "SP-042/IMS/2026") +
        textField("assignment", "Nomor surat tugas", programFor().letter || "ST-042/IMS/2026"), "Simpan nomor surat", data => {
          const notice = data.get("notice").trim();
          const letter = data.get("assignment").trim();
          if (!notice || !letter) return dialogError("Isi kedua nomor surat dari AMS.");
          programFor().noticeLetter = notice;
          programFor().letter = letter;
          commit("Nomor surat disimpan.");
        });
    }
if (audit.saved && action === "plan-send") return setProgramAndSend();
  }

  if (action === "audit-letter" && (canOpen("assignment") || canOpen("audit-plan")) && ["notice", "assignment"].includes(id)) {
    const title = id === "assignment" ? "Surat Tugas Auditor" : "Surat Pemberitahuan Audit";
    const program = programFor();
    const letter = id === "assignment" ? program.letter : program.noticeLetter;
    if (letter) downloadSamplePDF(title.replaceAll(" ", "-") + ".pdf", title, ["Nomor: " + letter, "Program: " + program.id + " " + program.title, "Lampiran Audit Unit dan tim:",
      ...state.auditUnits.filter(row => row.programId === program.id).map(row => row.id + " | " + row.audit.draft.unit + " | " + auditDateLabel(row.audit.draft) + " | " + row.audit.draft.team)]);
    return;
  }
  if (phase === "scheduled" && action === "audit-receive" && role === "smt") {
    return openDialog("Konfirmasi penerimaan", "Catat bahwa jadwal diterima dan Auditee sudah diberi tahu.", "", "Konfirmasi penerimaan", () => {
      preparation.notice = true;
      commit("Penerimaan jadwal tercatat.");
    });
  }
  if (phase === "scheduled" && action === "audit-briefing" && role === "planner") {
    return openDialog("Jadwalkan pembekalan", "Pembekalan dilaksanakan di luar aplikasi.", textField("brief", "Jadwal dan informasi pembekalan", preparation.briefing || ""), "Simpan jadwal", data => {
      preparation.briefing = data.get("brief").trim();
      commit("Informasi pembekalan tersedia.");
    });
  }
  if (phase === "scheduled" && action === "audit-eval" && auditor) {
    return openDialog("Evaluasi Audit Plan", currentAuditMeta(), textarea("evaluation", "Catatan evaluasi", preparation.evaluation || ""), "Simpan evaluasi", data => {
      preparation.evaluation = data.get("evaluation").trim();
      auditNotice(["planner"], "Catatan evaluasi Audit Plan tersedia", draft.unit);
      commit("Evaluasi tersimpan.");
    });
  }
  if (phase === "scheduled" && action === "audit-request" && auditor) {
    return openDialog("Minta data pendukung", currentAuditMeta(), textField("title", "Data yang diminta") + textField("area", "Klausul atau Area/Fungsi", draft.focus), "Kirim permintaan", data => {
      const requests = preparation.requests ??= [];
      requests.push({ id: String(requests.length + 1), title: data.get("title").trim(), area: data.get("area").trim(), files: [], status: "Diminta" });
      auditNotice(["smt"], "Data pendukung diminta", draft.unit);
      commit("Permintaan terkirim ke SMT Unit.");
    });
  }
  const [request, fileIndex] = (id || "").split(":");
  const item = (preparation.requests || []).find(row => row.id === request);
  if (item && canOpen("assignment") && ["planner", "smt", "internal", "auditor"].includes(role)) {
    if (action === "audit-support-download") return downloadAuditEvidence(item.files[Number(fileIndex)]);
    if (action === "audit-support-more" && auditor && item.status === "Diunggah") {
      item.status = "Perlu Dilengkapi";
      auditNotice(["smt"], "Data pendukung perlu dilengkapi", item.title);
      return commit("Permintaan kelengkapan dikirim.");
    }
    if (action === "audit-support-upload" && role === "smt") {
      return openDialog("Unggah data pendukung", escapeHTML(item.title), field("files", "Berkas", '<input id="files" name="files" type="file" multiple required accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">', "Maksimum 8 MB per berkas"), "Simpan unggahan", async data => {
        const files = [];
        for (const file of data.getAll("files")) {
          const record = await storeAuditEvidence(file);
          if (record === false) return;
          if (record) files.push(record);
        }
        item.files.push(...files);
        item.status = "Diunggah";
        auditNotice(["internal", "auditor"], "Data pendukung diunggah", item.title);
        commit("Unggahan ditambahkan ke riwayat permintaan.");
      });
    }
  }
  if (action === "audit-start" && auditor && phase === "scheduled" && !draft.tentative) return advanceAudit("fieldwork", "Status audit Berlangsung.", "fieldwork");
  if (action === "audit-meeting-file" && canOpen("fieldwork") && ["opening", "closing"].includes(id)) {
    return downloadAuditEvidence(preparation[id + "File"]);
  }
  if (action === "audit-field-comment" && role === "smt" && phase === "fieldwork") {
    return openDialog("Komentari pelaksanaan", currentAuditMeta(), textarea("comment", "Komentar SMT Unit"), "Kirim komentar", data => {
      const message = data.get("comment").trim();
      if (!message) return dialogError("Isi komentar terlebih dahulu.");
      (preparation.fieldComments ??= []).push({ by: accounts.smt.name, text: message, at: new Date().toISOString() });
      auditNotice(["internal", "auditor"], "Komentar pelaksanaan dari SMT Unit", draft.unit);
      commit("Komentar disimpan.");
    });
  }
  if (action === "audit-field-notes" && auditor && phase === "fieldwork") {
    const fields = [["opening", "Opening meeting · waktu dan peserta"], ["closing", "Closing meeting · waktu dan peserta"],
      ["documentReview", "Review dokumen Auditee"], ["fieldNotes", "Diskusi dan identifikasi awal"]];
    const attachments = ["opening", "closing"].map(kind => field(kind + "File", "Daftar hadir " + kind,
      `<input id="${kind}File" name="${kind}File" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">`, "Opsional · maksimum 8 MB")).join("");
    return openDialog("Catat pelaksanaan audit", currentAuditMeta(), fields.map(([name, label]) =>
      field(name, label, `<textarea id="${name}" name="${name}">${escapeHTML(preparation[name] || "")}</textarea>`)).join("") + attachments, "Simpan catatan", async data => {
      const update = Object.fromEntries(fields.map(([key]) => [key, data.get(key).trim()]));
      for (const kind of ["opening", "closing"]) {
        const record = await storeAuditEvidence(data.get(kind + "File"));
        if (record === false) return;
        if (record) update[kind + "File"] = record;
      }
      Object.assign(preparation, update);
      commit("Catatan pelaksanaan disimpan.");
    });
  }
  if (action === "checklist-group" && canOpen("audit-checklist")) {
    audit.checklistGroup = id === "clause" ? "clause" : "area";
    return commit();
  }
  if (auditor && phase === "fieldwork") {
    if (action === "audit-load-examples" && !state.findings.length) {
      const examples = sampleFindings.filter(row => draft.scheme.includes(row.iso.split(" · ")[0]));
      if (!examples.length) return notify("Belum ada temuan contoh untuk standar ini. Gunakan Catat temuan.");
      state.findings = examples.map(row => {
        const dueDate = exampleFindingDeadline(draft.date, row.category);
        return { ...row, dueDate, due: dueDate ? displayDate(dueDate) : "—", auditor: draft.team.includes(accounts.auditor.name) ? "auditor" : "internal",
          lkpk: row.category === "Observasi" ? {} : { auditorNote: "Tinjau bukti pelaksanaan pada tahap tindak lanjut." } };
      });
      return commit("Temuan contoh ditambahkan.");
    }
    const check = audit.checklist?.items[Number(id)];
    if (action === "checklist-item" && check) return editChecklistItem(check);
    if (action === "checklist-finding" && check && !check.findingId && ["Tidak Sesuai", "Observasi"].includes(check.result)) {
      return findingEditor(false, null, { scheme: check.ids[0][0], clause: check.ids[0][1], title: check.note || check.question, item: check, category: check.result === "Observasi" ? "Observasi" : "NC Minor" });
    }
    if (action === "new-finding") return findingEditor(false);
    if (action === "start-closing") {
      const missing = audit.checklist.items.filter(item => !item.result).length;
      if (missing) return openDialog("Checklist belum lengkap", `${missing} item belum diisi.`, "", "Buka checklist", () => go("audit-checklist"));
      return advanceAudit("closing", "Audit masuk tahap Finalisasi LKPK.", "lkpk");
    }
  }
  if (action === "checklist-bank-add" && role === "admin") {
    return openDialog("Tambah pertanyaan contoh", simulation, selectValues("scheme", "Standar", extraStandards(), "ISO 9001") + selectValues("area", "Area/Fungsi", auditAreas(), "Sistem Manajemen") +
      textField("clause", "Klausul") + textarea("question", "Pertanyaan"), "Simpan pertanyaan", data => {
        state.samples.questionAdditions.push({ scheme: data.get("scheme"), area: data.get("area"), clause: data.get("clause").trim(), question: data.get("question").trim() });
        commit("Pertanyaan contoh ditambahkan.");
      });
  }
  if (!state.finalized || !canOpen("internal-follow")) return;
  if (action === "internal-status-pdf") {
    const sheet = state.audit.lkpk.finalSheet;
    const statuses = activeInternalFindings().map(item => [auditIdentifier() + "-" + item.id, treatmentLabels[treatmentFor(item.id).status][0]]);
    const filename = "Tindak-Lanjut-" + auditIdentifier() + ".pdf";
    if (sheet) return downloadPreviewBlob(filename, makeLkpkPdf({ ...sheet, followUp: statuses }));
    return downloadSamplePDF(filename, "Status tindak lanjut IMS", [currentAuditMeta(), ...statuses.map(row => row.join(" | "))]);
  }
  const [findingId, evidenceIndex] = (id || "").split(":");
  const finding = activeInternalFindings().find(item => item.id === findingId);
  if (!finding) return;
  const follow = treatmentFor(finding.id);
  if (action === "internal-evidence") return downloadAuditEvidence(follow.files?.[Number(evidenceIndex)]);
  if (action === "internal-history") {
    const history = follow.history.map(item => `<li><strong>Versi ${item.version} · ${escapeHTML(item.event)}</strong><span>${escapeHTML(roles[item.role] || item.role)}${item.at ? " · " + localeAuditTime(item.at) : ""}${item.note ? " · " + escapeHTML(item.note) : ""}${item.evidence ? " · " + escapeHTML(item.evidence) : ""}</span></li>`).join("");
    return openDialog("Riwayat verifikasi", escapeHTML(finding.title), `<ul class="plain-list">${history}</ul>`, "", () => {});
  }
  if (followUpOwner(finding, follow.status) !== role) return;
  if (action === "internal-submit" && role === "auditee") return submitTreatment(finding);
  if (role === "auditee") return;
  if (action === "internal-return") {
    return openDialog("Kembalikan bukti", escapeHTML(finding.title), textarea("note", "Alasan pengembalian"), "Kembalikan ke Auditee", data => {
      const reason = data.get("note").trim();
      if (!reason) return dialogError("Isi alasan pengembalian.");
      follow.status = "auditorRevision";
      follow.note = reason;
      follow.history.push({ role, version: follow.version, event: "Bukti dikembalikan", note: reason, at: new Date().toISOString() });
      auditNotice(["auditee"], "Bukti dikembalikan", finding.title);
      commit("Bukti dikembalikan ke PIC Auditee.");
    });
  }
  if (action === "internal-confirm") {
    return openDialog("Verifikasi bukti", escapeHTML(finding.title), "", "Konfirmasi verifikasi", () => {
      const first = follow.status === "verification";
      follow.status = first ? "leadVerification" : "verified";
      follow.history.push({ role, version: follow.version, event: first ? "Diverifikasi Auditor" : "Diverifikasi Lead Auditor", at: new Date().toISOString() });
      if (first) {
        auditNotice(["internal"], "Verifikasi Lead Auditor menunggu", finding.title);
        return commit("Bukti diteruskan ke Lead Auditor.");
      }
      return closeAuditWhenVerified("Temuan " + finding.id + " terverifikasi.");
    });
  }
}

