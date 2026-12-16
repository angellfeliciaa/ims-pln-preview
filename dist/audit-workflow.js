"use strict";

const schemes = ["ISO 9001", "ISO 14001", "ISO 28000", "ISO 45001", "ISO 50001", "ISO 55001", "ISO 37001", "ISO 37301", "ISO 27001", "ISO 22301", "SMK3"];
const sampleQuestions = {
  "ISO 9001": [["9.2", "Apakah program dan bukti pelaksanaan audit tersedia?"], ["7.5", "Apakah informasi terdokumentasi yang digunakan masih berlaku?"],
    ["8.1", "Apakah bukti perencanaan dan pengendalian operasi tersedia?"]],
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
  sources: [["ISO 9001", "8.1"], ["ISO 14001", "8.1"], ["ISO 45001", "8.1"]],
  prompt: "Periksa bukti pengendalian operasi untuk setiap standar yang tercantum pada item ini."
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
  closed: ["Selesai", "Selesai"], postponed: ["Ditunda", "SMT HO"], cancelled: ["Dibatalkan", "SMT HO"]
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
  verified: ["Selesai", "success"]
};

let focusedFollowUp = "";
let checklistIncompleteAudit = "";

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
  const tone = { closed: "success", scheduled: "neutral", cancelled: "neutral", fieldwork: "", followup: "" };
  const label = auditPhaseLabel(activeUnitRecord());
  return badge(label, phase === "closed" && openObservationCount(activeUnitRecord()) ? "warning" : tone[phase] ?? "warning");
}

function openObservationCount(row) {
  return row.findings.filter(item => item.category === "Observasi" && row.audit.followups?.[item.id]?.status !== "verified").length;
}

function auditPhaseLabel(row) {
  const { phase } = row.audit;
  const open = phase === "closed" ? openObservationCount(row) : 0;
  return open ? `Audit ditutup · ${open} Observasi terbuka` : auditPhase[phase][0];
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

function canWorkOnFollowUp(finding, status) {
  if (followUpOwner(finding, status) !== role) return false;
  if (role === "auditee") return canActAsPic(finding);
  return status !== "verification" || !finding.auditorUserId || finding.auditorUserId === (activeIdentity || role);
}

function ownFollowUpTasks() {
  if (!state.finalized || !canOpen("internal-follow")) return [];
  return activeInternalFindings().flatMap(finding => {
    const follow = treatmentFor(finding.id);
    if (!canWorkOnFollowUp(finding, follow.status)) return [];
    if (!previewActionAllowed(role === "auditee" ? "internal-submit" : "internal-confirm")) return [];
    const [phase, tone] = treatmentLabels[follow.status];
    return [{ title: escapeHTML(finding.title), meta: `${auditIdentifier()}-${finding.id} · ${escapeHTML(state.audit.draft.unit)}`, route: "internal-follow",
      findingId: finding.id, label: role === "auditee" ? (follow.version ? "Kirim ulang bukti" : "Ajukan bukti") : "Verifikasi bukti",
      dueDate: finding.dueDate || "",
      schedule: finding.dueDate ? "Tenggat " + escapeHTML(finding.due || displayDate(finding.dueDate)) : "",
      instruction: [
        state.audit.phase === "closed" && finding.category === "Observasi" ? "Audit sudah ditutup. Observasi masih terbuka." : "",
        follow.note ? "Alasan pengembalian: " + escapeHTML(follow.note) : "",
      ].filter(Boolean).join(" "),
      phase, tone, status: "action" }];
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
  let route, action, owner, taskPhase;
  if (phase === "planning") {
    if (role !== "planner") return null;
    route = !state.audit.saved && canOpen("plan-editor") ? "plan-editor" : "audit-plan";
    const program = programFor();
    if (route === "plan-editor") action = "Susun Audit Unit";
    else if (state.audit.saved && !directoryPerson()) action = program.letter && program.noticeLetter ? "Tinjau sebelum dikirim" : "Lengkapi nomor surat AMS";
  } else if (["postponed", "cancelled"].includes(phase)) {
    route = "audit-plan";
    if (phase === "postponed" && role === "planner") action = "Tinjau jadwal audit";
  } else if (phase === "scheduled") {
    route = "assignment";
    const { preparation, draft } = state.audit;
    if (role === "smt" && !preparation.notice && previewActionAllowed("audit-receive")) action = "Konfirmasi jadwal";
    else if (role === "smt" && preparation.requests?.some(item => ["Diminta", "Perlu Dilengkapi"].includes(item.status)) &&
      previewActionAllowed("audit-support-upload")) action = "Lengkapi data pendukung";
    else if (role === "planner" && !preparation.briefing && previewActionAllowed("audit-briefing")) action = "Jadwalkan pembekalan";
    else if (["internal", "auditor"].includes(role)) {
      if (!preparation.evaluation && previewActionAllowed("audit-eval")) action = "Evaluasi Audit Plan";
      else if (!draft.tentative && previewActionAllowed("audit-start")) action = "Mulai audit";
    }
    owner = !preparation.notice ? "Konfirmasi jadwal oleh SMT Unit" : "Persiapan oleh tim audit";
  } else if (phase === "fieldwork") {
    const auditTeam = ["internal", "auditor"].includes(role);
    const needsChecklist = state.audit.checklist?.items.some(item => !item.result);
    route = auditTeam && needsChecklist && canOpen("audit-checklist") ? "audit-checklist" : canOpen("fieldwork") ? "fieldwork" : "assignment";
    if (route === "audit-checklist" && previewActionAllowed("checklist-item")) action = "Lanjutkan checklist";
    else if (route === "fieldwork" && auditTeam && previewActionAllowed("start-closing")) action = "Tinjau pelaksanaan";
    owner = "Pelaksanaan oleh tim audit";
  } else if (phase === "closing" || phase === "revision") {
    route = canOpen("lkpk") ? "lkpk" : "assignment";
    if (route === "lkpk") {
      const pending = lkpkRoute(false).find(actor => !lkpk.approvals[actor]);
      const missing = lkpkMissing(false);
      if (lkpk.stage === "approval" && pending === role && previewActionAllowed("lkpk-approve")) action = "Tinjau LKPK untuk pengesahan";
      else if (lkpk.stage === "shared" && !missing.length && role === "smt" && previewActionAllowed("lkpk-agree")) action = "Tinjau LKPK";
      else if (lkpk.stage === "draft" && role === "internal" && previewActionAllowed("lkpk-share")) action = "Tinjau dan sampaikan LKPK";
      else action = lkpkInputTask(false, missing) || (lkpk.stage === "revision" && ["internal", "auditor"].includes(role) &&
        previewActionAllowed("lkpk-edit") ? "Perbaiki LKPK" : "");
      if (lkpk.stage === "shared") taskPhase = lkpkSharedStatus(missing);
      owner = { draft: "Penyusunan LKPK oleh tim audit",
        revision: "Perbaikan LKPK", approval: roles[pending] ? "Pengesahan oleh " + roles[pending] : "" }[lkpk.stage];
    }
  } else {
    route = phase === "closed" && (!openObservationCount(activeUnitRecord()) || !canOpen("internal-follow")) ? "lkpk" : "internal-follow";
  }
  if (!canOpen(route)) {
    route = ["audit-plan", "assignment", "lkpk", "internal-follow"].find(canOpen);
    if (!route) return null;
    action = "";
  }
  const row = activeUnitRecord();
  const observationOpen = phase === "closed" && openObservationCount(row);
  const complete = ["closed", "cancelled"].includes(phase);
  return { title: escapeHTML(state.audit.draft.unit), meta: escapeHTML([auditIdentifier(), "Audit internal", state.audit.draft.title].join(" · ")), route,
    label: action || (route === "lkpk" ? "Lihat LKPK" : route === "internal-follow" ? "Lihat tindak lanjut" : "Lihat detail audit"),
    phase: taskPhase || auditPhaseLabel(row), tone: phase === "closed" && !observationOpen ? "success" : phase === "cancelled" ? "neutral" : "warning",
    status: complete ? "complete" : action ? "action" : "waiting", instruction: owner, schedule: "Jadwal " + escapeHTML(auditDateLabel(state.audit.draft)) };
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
  const template = agendaPattern(plan.template || "unit", plan.duration);
  return schedule.slice(0, plan.duration).map(([start, end], index) => ({
    day: index + 1, start, end, task: template.tasks[index],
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
  const needLetters = !program.letter || !program.noticeLetter;
  const editButtons = edit ? button(saved ? "Ubah Audit Unit" : "Susun Audit Unit", "plan-edit", saved ? "" : "primary") +
    (saved ? button("Isi nomor surat AMS", "plan-letters", needLetters ? "primary" : "") +
      button(needLetters ? "Periksa kelengkapan" : "Tetapkan dan Kirim", "plan-send", needLetters ? "" : "primary") : "") :
    (role === "planner" && phase === "scheduled" ? button("Revisi agenda harian", "plan-revise") : "");
  const scheduleButtons = role === "planner" && ["scheduled", "postponed", "cancelled"].includes(phase)
    ? button("Jadwalkan ulang", "ops-reschedule", "primary") + (phase === "scheduled" ? button("Tunda", "ops-postpone") + button("Batalkan", "ops-cancel") : "") : "";
  const standardsButton = role === "planner" && ["scheduled", "fieldwork"].includes(phase) ? button("Ubah standar", "ops-standards") : "";
  const areaButton = role === "internal" && ["scheduled", "fieldwork"].includes(phase) ? button("Tugaskan auditor per area", "ops-assign-areas") : "";
  const letters = panel("Surat program", `<div class="panel-body">${facts([["Surat pemberitahuan", escapeHTML(program.noticeLetter || "Belum diisi")], ["Surat tugas", escapeHTML(program.letter || "Belum diisi")]], "inline")}
    <div class="actions">${program.noticeLetter ? actionLink("Unduh surat pemberitahuan", "audit-letter", "notice", "small") : ""}${program.letter ? actionLink("Unduh surat tugas", "audit-letter", "assignment", "small") : ""}</div></div>`);
  const programInfo = panel("Program Audit", `<div class="panel-body">${facts([["Program", escapeHTML(program.id + " · " + program.title)], ["Periode", displayDate(program.start) + " – " + displayDate(program.end)],
    ["Sasaran", escapeHTML(program.objectives)], ["Lingkup", escapeHTML(program.scope)],
    ...Object.entries(planDetails).map(([key, label]) => [label, escapeHTML(program[key] || "Belum diisi")])], "inline")}</div>`, program.status === "Draft" ? "Draf" : program.status);
  const details = panel("Cakupan dan penugasan", `<div class="panel-body">${facts([["Unit", escapeHTML(draft.unit)], ["Jadwal", escapeHTML(auditDateLabel(draft))], ["Standar", escapeHTML(draft.scheme.join(", "))],
    ["Lead Auditor", escapeHTML(draft.lead || "Belum dipilih")], ["Tim auditor", escapeHTML(draft.team)], ["Area/Fungsi", escapeHTML((draft.areas || []).map(area => {
      const assignee = auditPersonName(draft.areaAssignments?.[area]);
      return assignee ? area + " · " + assignee : area;
    }).join(", "))]], "inline")}</div>`);
  const history = state.audit.scheduleHistory || [];
  const historyPanel = history.length ? panel("Riwayat jadwal", '<div class="panel-body"><ul class="plain-list">' + history.map(item =>
    '<li><strong>Versi ' + item.version + ' · ' + escapeHTML((item.beforeLabel || formatScheduleDate(item.before)) + " → " + (item.afterLabel || formatScheduleDate(item.after))) +
    '</strong><span>' + escapeHTML(item.reason) + '</span></li>').join("") + '</ul></div>') : "";
  const planVersions = (state.audit.planVersions || []).map(item => '<li><strong>' + escapeHTML("Versi " + item.version + " · " + item.by) +
    '</strong><span>' + escapeHTML(item.reason + " · " + localeAuditTime(item.at)) + '</span></li>').join("");
  return header("Audit Plan") + '<div class="stack">' + details + programInfo +
    (warnings.length ? note("Peringatan penugasan", '<ul>' + warnings.map(text => '<li>' + escapeHTML(text) + '</li>').join("") + '</ul>', "warning") : "") +
    panel("Agenda harian", agendaMarkup(draft), agendaPattern(draft.template || "unit", draft.duration).label + " · Versi " + (state.audit.planVersion || 1)) +
    (planVersions ? panel("Riwayat revisi Audit Plan", '<div class="panel-body"><ul class="plain-list">' + planVersions + '</ul></div>') : "") +
    letters + historyPanel + '</div>' +
    actions(edit && saved && needLetters ? "Isi kedua nomor surat dari AMS sebelum menetapkan program." : "",
      button("Unduh Audit Plan", "audit-plan-pdf") + editButtons + scheduleButtons + standardsButton + areaButton);
}

function assignmentView() {
  const { phase, draft, preparation } = state.audit;
  const editable = ["internal", "auditor"].includes(role) && phase === "scheduled";
  const requests = preparation.requests || [];
  const requestRows = requests.map(item => {
    const fileLinks = item.files.map((file, i) => `<li><strong>${escapeHTML(file.name)}</strong><span>${file.version ? escapeHTML("Versi " + file.version + " · " + file.by + " · " + localeAuditTime(file.at)) : "Unggahan sebelumnya"}</span>
      ${actionLink("Unduh " + escapeHTML(file.name), "audit-support-download", item.id + ":" + i, "small")}</li>`).join("");
    return `<article class="dash-item"><div><h3>${escapeHTML(item.title)}</h3><p class="meta">${escapeHTML(item.area)} · ${item.status}</p>
      ${fileLinks ? '<ul class="plain-list">' + fileLinks + '</ul>' : ""}</div><div class="actions">
      ${role === "smt" ? actionLink("Unggah data", "audit-support-upload", item.id, "small") : ""}
      ${editable && item.status === "Diunggah" ? actionLink("Minta kelengkapan", "audit-support-more", item.id, "small") : ""}</div></article>`;
  }).join("");
  const details = panel("Persiapan audit", `<div class="panel-body">${facts([["Jadwal diterima / auditee diberi tahu", preparation.notice ? "Terkonfirmasi" : "Menunggu konfirmasi SMT Unit"],
    ["Informasi pembekalan", escapeHTML(preparation.briefing || "Belum dijadwalkan")], ["Evaluasi Audit Plan", escapeHTML(preparation.evaluation || "Belum dicatat")]], "inline")}
    <div class="actions">${phase === "scheduled" && role === "smt" && !preparation.notice ? button("Konfirmasi penerimaan jadwal", "audit-receive") : ""}
    ${phase === "scheduled" && role === "planner" ? button("Jadwalkan pembekalan", "audit-briefing") : ""}
    ${editable ? button("Catat evaluasi Audit Plan", "audit-eval") : ""}</div></div>`);
  return `${header("Detail & penugasan audit")}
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
  const meetingText = kind => {
    const meeting = notes.meetings?.[kind];
    return escapeHTML((meeting && [meeting.when?.replace("T", " "), meeting.people, meeting.notes].filter(Boolean).join(" · ")) || notes[kind] || "Belum dicatat");
  };
  return `${header("Pelaksanaan audit")}
    <div class="stack">${panel("Catatan pelaksanaan", `<div class="panel-body">${facts([["Opening meeting", meetingText("opening")], ["Closing meeting", meetingText("closing")],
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
    const sources = group.sources.filter(([scheme]) => selected.includes(scheme));
    if (sources.length < 2) continue;
    const equivalents = sources.map(([scheme, clause]) => items.find(item => item.ids.length === 1 && item.ids[0][0] === scheme && item.ids[0][1] === clause));
    if (equivalents.every(Boolean)) {
      for (const equivalent of equivalents) items.splice(items.indexOf(equivalent), 1);
      items.push({ ids: sources, area: group.area || "Operasi", question: group.prompt, result: "", note: "" });
    }
  }
  return { items };
}

function checklistNeedsFinding(item) {
  return ["Tidak Sesuai", "Observasi"].includes(item.result) && !activeInternalFindings().some(finding => finding.id === item.findingId);
}

function linkableChecklistFindings(item) {
  return activeInternalFindings().filter(finding => item.ids.some(([scheme, clause]) => finding.iso === scheme + " · " + clause));
}

function checklistFindingNotice(items, editable, compact = false) {
  const outstanding = items.filter(checklistNeedsFinding);
  if (!outstanding.length) return "";
  const title = `${outstanding.length} hasil belum terhubung ke temuan`;
  if (compact) return note(title, "Buka checklist untuk membuat atau menautkan temuan sebelum finalisasi LKPK.", "warning");
  return panel(title, `<ul class="checklist-outstanding">${outstanding.map(item => {
    const index = state.audit.checklist.items.indexOf(item);
    return `<li><div><strong>${escapeHTML(item.question)}</strong><p class="meta">${escapeHTML(item.result)} · ${escapeHTML(item.ids.map(pair => pair.join(" · ")).join(" / "))}</p></div>
      ${editable ? `<div class="actions">${actionLink("Buat temuan", "checklist-finding", index, "small")}
        ${linkableChecklistFindings(item).length ? actionLink("Tautkan temuan", "checklist-link", index, "small") : ""}</div>` : ""}</li>`;
  }).join("")}</ul>`, "Lengkapi hasil Tidak Sesuai dan Observasi sebelum menyelesaikan pelaksanaan.");
}

function checklistMarkup(items, external = false) {
  const mode = external ? state.external.checklistGroup : state.audit.checklistGroup;
  const editable = external ? isExternalActor() && state.external.status === "running" :
    ["internal", "auditor"].includes(role) && state.audit.phase === "fieldwork" && previewActionAllowed("checklist-item");
  const action = external ? "external-check-item" : "checklist-item";
  const source = external ? state.external.checklist : state.audit.checklist.items;
  const incomplete = items.filter(item => !item.result);
  const filtered = checklistIncompleteAudit === auditIdentifier(external);
  const shown = filtered ? incomplete : items;
  const complete = items.length - incomplete.length;
  const progress = '<div class="checklist-progress"><p id="checklist-progress-label"><strong>' + complete + ' dari ' +
    items.length + ' item terisi</strong></p><progress aria-labelledby="checklist-progress-label" value="' + complete +
    '" max="' + Math.max(items.length, 1) + '"></progress></div>';
  const groups = new Map();
  shown.forEach(item => {
    const i = source.indexOf(item);
    const key = mode === "clause" ? item.ids[0][1] : item.area;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ item, i });
  });
  return `<section class="panel checklist-tools"><div class="panel-body">${progress}
    <div class="actions">${actionLink("Per Area/Fungsi", external ? "external-group-area" : "checklist-group", "area", mode !== "clause" ? "selected small" : "small")}
    ${actionLink("Per klausul", external ? "external-group-clause" : "checklist-group", "clause", mode === "clause" ? "selected small" : "small")}
    ${button("Belum diisi", "checklist-filter", "small" + (filtered ? " selected" : ""), `aria-pressed="${filtered}"`)}
    ${editable && incomplete.length ? actionLink("Lanjut ke item belum diisi", action, source.indexOf(incomplete[0])) : ""}</div>
    </div></section>
    ${external ? "" : checklistFindingNotice(items, editable)}
    ${!shown.length ? note(items.length ? "Semua item sudah terisi" : "Belum ada item pemeriksaan",
      items.length ? "Matikan filter Belum diisi untuk melihat hasil pemeriksaan." : "Item akan muncul setelah checklist tersedia.") : ""}
    ${[...groups].map(([name, entries]) => panel(escapeHTML((mode === "clause" ? "Klausul " : "") + name), entries.map(({ item, i }) =>
      `<article class="dash-item"><div><h3>${escapeHTML(item.question)}</h3><p class="meta">${escapeHTML(item.ids.map(pair => pair.join(" · ")).join(" / "))}</p>
      <p>${escapeHTML(item.result || "Belum diisi")}${item.note ? " · " + escapeHTML(item.note) : ""}</p>
      ${!external && item.findingId && !checklistNeedsFinding(item) ? `<p class="meta">Temuan ${escapeHTML(item.findingId)} tertaut</p>` : ""}</div>
      ${editable ? `<div class="actions">${actionLink(item.result ? "Ubah hasil" : "Isi pemeriksaan", action, i, "small")}</div>` : ""}</article>`).join(""))).join("")}`;
}

function editChecklistItem(item) {
  const choices = ["Sesuai", "Tidak Sesuai", "Observasi", "Tidak Berlaku"];
  const select = field("result", "Hasil pemeriksaan", `<select name="result" id="result" required><option value="">Pilih hasil pemeriksaan</option>${choices.map(value => `<option${item.result === value ? " selected" : ""}>${value}</option>`).join("")}</select>`);
  const notes = field("note", "Catatan pemeriksaan", `<textarea id="note" name="note">${escapeHTML(item.note || "")}</textarea>`);
  return openDialog("Isi checklist", escapeHTML(item.question), select + notes, "Simpan pemeriksaan", data => {
    const result = data.get("result");
    if (!choices.includes(result)) return dialogError("Pilih hasil pemeriksaan terlebih dahulu.");
    item.result = result;
    item.note = data.get("note").trim();
    commit("Hasil pemeriksaan tersimpan.");
  });
}

function checklistView() {
  const { items } = state.audit.checklist;
  const assignments = state.audit.draft.areaAssignments || {};
  const id = activeIdentity || role;
  const ordered = [...items].sort((a, b) => Number(assignments[b.area] === id) - Number(assignments[a.area] === id));
  return `${header("Checklist audit")}
    <div class="stack">${checklistMarkup(ordered)}</div>${actions("", button("Kembali ke pelaksanaan", canOpen("fieldwork") ? "fieldwork" : "assignment"))}`;
}

function internalFollowView() {
  if (!state.finalized) return `${header("Tindak lanjut internal")}${note("Menunggu LKPK terbit", "Pengajuan bukti tersedia setelah persetujuan LKPK selesai.")}`;
  const findings = activeInternalFindings();
  const selected = findings.find(item => item.id === focusedFollowUp);
  const cards = (selected ? [selected] : findings).map(finding => {
    const follow = treatmentFor(finding.id);
    const [status, tone] = treatmentLabels[follow.status];
    const evidence = (follow.files || []).map((f, i) => actionLink(escapeHTML(f.name), "internal-evidence", finding.id + ":" + i, "small")).join("");
    const controls = !canWorkOnFollowUp(finding, follow.status) ? "" : role === "auditee" ? actionLink(follow.version ? "Kirim ulang bukti" : "Ajukan bukti", "internal-submit", finding.id) :
      actionLink("Verifikasi bukti", "internal-confirm", finding.id) + actionLink("Kembalikan", "internal-return", finding.id, "small");
    const overdue = finding.dueDate && finding.dueDate < (state.samples.deadlineAsOf || auditToday()) && follow.status !== "verified";
    return panel(escapeHTML(finding.title), `<div class="panel-body" data-follow-heading="${finding.id}" tabindex="-1"><div class="task-caption">${categoryBadge(finding.category)}${badge(status, tone)}
      ${overdue ? badge("Lewat tenggat", "warning") : ""}</div>
      <p class="meta">${escapeHTML(finding.iso)} · PIC ${escapeHTML(finding.pic)} · Tenggat ${escapeHTML(finding.due || "—")}</p>
      ${follow.note ? note("Alasan pengembalian", escapeHTML(follow.note), "warning") : ""}
      ${follow.version ? facts([["Pelaksanaan tindak lanjut", escapeHTML(follow.action)], ["Bukti", escapeHTML(follow.evidence)]], "inline") : ""}
      <div class="actions section-gap">${evidence}${controls}${follow.history.length ? actionLink("Riwayat verifikasi", "internal-history", finding.id, "small") : ""}</div></div>`, auditIdentifier() + "-" + finding.id);
  });
  const row = activeUnitRecord();
  return `${header("Tindak lanjut internal")}<div class="stack">
    ${row.audit.phase === "closed" && openObservationCount(row) ?
      note(auditPhaseLabel(row), "Seluruh NC sudah terverifikasi. Bukti Observasi masih bisa diajukan dan ditinjau.") : ""}
    ${cards.join("") || note("Tidak ada temuan", "Audit tidak memiliki temuan aktif.")}</div>
    ${actions("", (selected ? button("Lihat semua temuan", "internal-follow") : "") + button("Lihat LKPK final", "lkpk") + button("Unduh status tindak lanjut", "internal-status-pdf"))}`;
}

function closeAuditWhenVerified(message) {
  const pending = activeInternalFindings().some(item => item.category !== "Observasi" && treatmentFor(item.id).status !== "verified");
  if (!pending && state.audit.phase !== "closed") {
    state.audit.phase = "closed";
    const label = auditPhaseLabel(activeUnitRecord());
    auditNotice(["corporate"], "Audit ditutup", auditIdentifier() + " · " + label);
    return commit(message + " " + label + ".");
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
  const clauses = extraStandards().map(standard => '<details class="panel-body"><summary>' + escapeHTML(standard) + '</summary><ul class="plain-list">' +
    auditClauseCatalog(standard).map(([number, description]) => '<li><strong>' + escapeHTML(number) + '</strong><span>' + escapeHTML(description || "Rujukan contoh") + '</span></li>').join("") + '</ul></details>').join("");
  return header("Master Audit", "Referensi standar, Area/Fungsi, pertanyaan, dan sertifikat", badge(simulation)) + '<div class="stack">' +
    catalogPanels(admin) + panel("Area/Fungsi", '<div class="panel-body">' + escapeHTML(auditAreas().join(" · ")) +
    (admin ? '<div class="actions">' + button("Tambah Area/Fungsi", "ops-add-area", "small") + '</div>' : "") + '</div>') +
    panel("Master Klausul", clauses + (admin ? '<div class="panel-body">' + button("Tambah klausul", "catalog-clause", "small") + '</div>' : "")) +
    panel("Standar dan Bank Pertanyaan", catalog + (admin ? '<div class="panel-body actions">' + button("Tambah standar", "ops-add-standard", "small") + button("Tambah pertanyaan", "catalog-question", "small") + '</div>' : "")) +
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
  const units = masterCheckboxes("unit", "Unit atau unit gabungan", auditUnitCatalog().map(unit => [unit.code, unit.name]), draft.unitCodes || []);
  const areas = masterCheckboxes("areas", "Area/Fungsi", auditAreas(), draft.areas || []);
  const duration = selectValues("duration", "Durasi pola agenda", ["2", "3", "4"], String(draft.duration));
  const template = selectValues("template", "Pola agenda contoh", Object.entries(samplePlanTemplates).map(([key, value]) => [key, value.label]), draft.template || "unit");
  const areaType = selectValues("areaType", "Cakupan persetujuan LKPK", [["unit", "Area Unit"], ["ho", "Area Head Office"]], auditAreaIsHo() ? "ho" : "unit");
  const row = activeUnitRecord();
  const leads = auditTeamCandidates("internal", row);
  const members = auditTeamCandidates("auditor", row);
  const leadId = draft.leadId || (draft.lead === accounts.internal.name ? "internal" : "");
  const lead = selectValues("lead", "Lead Auditor", [["", "Pilih Lead Auditor"], ...leads], leadId);
  const member = masterCheckboxes("member", "Anggota tim auditor", members, auditTeamMemberIds(draft).filter(id => id !== leadId));
  return header(state.audit.saved ? "Ubah Audit Unit" : "Susun Audit Unit", escapeHTML(programFor().title)) +
    `<form id="audit-unit-form" class="stack">
      <div class="note danger" id="plan-form-error" role="alert" tabindex="-1" hidden></div>
      ${panel("Cakupan audit", '<div class="panel-body plan-fields">' + units + areaType + standards + areas + '</div>')}
      ${panel("Jadwal dan agenda", '<div class="panel-body plan-fields">' + scheduleFields(draft) +
        '<div class="form-row">' + template + duration + '</div></div>')}
      ${panel("Tim auditor", '<div class="panel-body plan-fields">' + lead + member + '</div>',
        "Lead Auditor wajib dipilih sebelum program ditetapkan.")}
    </form>
    ${actions('<span id="plan-save-status" role="status" hidden>Perubahan belum tersimpan</span>',
      button("Batal", "audit-plan") + '<button type="submit" form="audit-unit-form" class="button primary">Simpan draf</button>')}`;
}

function savePlan(event) {
  if (event.target.id !== "audit-unit-form") return;
  event.preventDefault();
  if (!savePlanDraft(event.target)) return;
  go("audit-plan");
  commit("Draf Audit Unit disimpan.");
}

function savePlanDraft(form) {
  if (!canOpen("plan-editor")) return false;
  const data = new FormData(form);
  const row = activeUnitRecord();
  const draft = row.audit.draft;
  const issues = [];
  const schedule = readSchedule(data, (message, field) => issues.push([field, message]));
  const scheme = data.getAll("scheme");
  const chosen = auditUnitCatalog().filter(unit => data.getAll("unit").includes(unit.code));
  const selectedAreas = data.getAll("areas");
  if (!chosen.length) issues.push(["unit", "Pilih setidaknya satu unit."]);
  if (!scheme.length) issues.push(["scheme", "Pilih setidaknya satu standar audit."]);
  if (!selectedAreas.length) issues.push(["areas", "Pilih setidaknya satu area atau fungsi."]);
  for (const control of form.querySelectorAll("[aria-invalid]")) {
    control.removeAttribute("aria-invalid");
    control.removeAttribute("aria-describedby");
  }
  for (const message of form.querySelectorAll(".plan-inline-error")) message.remove();
  if (issues.length) {
    const error = form.querySelector("#plan-form-error");
    error.innerHTML = `${icon("info")}<div><strong>Periksa isian berikut sebelum menyimpan</strong><ul>${issues.map(([name, message]) => {
      const control = form.querySelector(`[name="${name}"]`);
      if (!control) return `<li>${message}</li>`;
      control.id ||= "plan-field-" + name;
      control.setAttribute("aria-invalid", "true");
      const inline = document.createElement("p");
      inline.id = "plan-error-" + name;
      inline.className = "plan-inline-error";
      inline.textContent = message;
      control.closest("fieldset, .field")?.append(inline);
      control.setAttribute("aria-describedby", inline.id);
      return `<li><a href="#${control.id}">${message}</a></li>`;
    }).join("")}</ul></div>`;
    error.hidden = false;
    error.focus();
    return false;
  }
  const leadId = data.get("lead");
  const leadName = auditTeamCandidates("internal", row).find(([id]) => id === leadId)?.[1] || "";
  const eligible = new Set(auditTeamCandidates("auditor", row).map(([id]) => id));
  const teamIds = [...new Set([leadName ? leadId : "", ...data.getAll("member").filter(id => eligible.has(id))].filter(Boolean))];
  const team = teamIds.map(auditPersonName).join(", ");
  const duration = Number(data.get("duration"));
  const template = data.get("template");
  row.audit.draft = { ...draft, ...schedule, unit: chosen.map(unit => unit.name).join(" & "), unitCodes: chosen.map(unit => unit.code),
    city: [...new Set(chosen.map(unit => unit.city))].join(" / "), scheme, duration, team, template, areaType: data.get("areaType"),
    lead: leadName, leadId, teamIds, areas: selectedAreas, focus: selectedAreas.join(", "),
    areaAssignments: Object.fromEntries(Object.entries(draft.areaAssignments || {}).filter(([area, id]) => selectedAreas.includes(area) && teamIds.includes(id))),
    sessions: draft.team === team && draft.duration === duration && (draft.template || "unit") === template ? draft.sessions : undefined };
  row.audit.saved = true;
  row.audit.draft.sessions ??= agendaSessions(row.audit.draft);
  return true;
}

function editAgendaSession(id, revising = false) {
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
    field("auditor", "Auditor", `<select id="auditor" name="auditor">${team.map(name => `<option${name === session.auditor ? " selected" : ""}>${escapeHTML(name)}</option>`).join("")}</select>`) +
    (revising ? textarea("revision-reason", "Alasan revisi") : ""), "Simpan sesi", data => {
      const start = data.get("start");
      const end = data.get("end");
      if (start >= end) return dialogError("Jam selesai harus setelah jam mulai.");
      const day = Number(data.get("day"));
      const auditor = data.get("auditor");
      const clash = sessions.find((item, i) => i !== Number(id) && item.day === day && item.auditor === auditor && start < item.end && end > item.start);
      if (clash) return dialogError(`Jadwal bertabrakan dengan sesi ${clash.task} pada hari ${day} (${clash.start}–${clash.end}).`);
      const reason = revising ? data.get("revision-reason").trim() : "";
      if (revising && !reason) return dialogError("Isi alasan revisi.");
      if (revising) {
        const audit = state.audit;
        const older = { version: audit.planVersion || 1, sessions: structuredClone(sessions), reason, by: actingName(), at: new Date().toISOString() };
        (audit.planVersions ??= []).push(older);
        audit.planVersion = older.version + 1;
        auditNotice(["smt", "reviewerUnit", "internal", "auditor", "corporate"], "Audit Plan direvisi", auditIdentifier() + " · Versi " + audit.planVersion);
      }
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
    auditNotice([finding.auditorUserId || assignedAuditor(finding)], "Bukti tindak lanjut diajukan", finding.title, finding.id);
    commit("Bukti dikirim ke Auditor yang bertugas.");
  });
}

function internalWorkflowAction(action, id) {
  const audit = state.audit;
  const { phase, draft, preparation } = audit;
  const auditor = ["internal", "auditor"].includes(role) && canReadAuditUnit(activeUnitRecord());
  if (action === "audit-agenda-filter" && (canOpen("program") || role === "corporate")) {
    const current = state.samples.agendaFilter || {};
    const units = [...new Set(agendaRowsForAccount().map(row => row[1]))];
    const options = (key, label, labels) => field(key, label, `<select id="${key}" name="${key}"><option value="">Semua</option>${labels.map(value => `<option${current[key] === value ? " selected" : ""}>${escapeHTML(value)}</option>`).join("")}</select>`);
    return openDialog("Filter agenda mingguan", simulation, options("unit", "Unit", units) + options("type", "Jenis audit", ["Internal", "Eksternal"]) + options("scheme", "Standar", extraStandards()), "Terapkan filter", data => {
      state.samples.agendaFilter = Object.fromEntries(data);
      commit();
    });
  }
  if (role === "planner" && phase === "planning") {
    if (action === "plan-edit") return go("plan-editor");
    if (audit.saved && action === "plan-session") return editAgendaSession(id);
    if (audit.saved && action === "plan-session-add") return editAgendaSession();
    if (audit.saved && action === "plan-letters") {
      if (dialog.open) dialog.close();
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
  if (role === "planner" && phase === "scheduled" && action === "plan-revise") {
    return openDialog("Pilih sesi untuk direvisi", currentAuditMeta(), '<div class="actions">' + agendaSessions(draft).map((session, index) =>
      actionLink("Hari " + session.day + " · " + escapeHTML(session.task), "plan-revise-session", index, "small")).join("") + '</div>', "", () => {});
  }
  if (role === "planner" && phase === "scheduled" && action === "plan-revise-session") return editAgendaSession(id, true);

  if (action === "audit-plan-pdf" && canOpen("audit-plan")) {
    const program = programFor();
    const units = visibleAuditUnits().filter(row => row.programId === program.id);
    const entries = ["Nomor program: " + program.id, "Nama program: " + program.title, "Tipe audit: Internal IMS",
      "Periode: " + displayDate(program.start) + " hingga " + displayDate(program.end), "Sasaran: " + program.objectives, "Lingkup: " + program.scope,
      ...Object.entries(planDetails).map(([key, label]) => label + ": " + (program[key] || "Belum diisi")), "",
      ...units.flatMap(({ id, audit: { draft: unit } }) =>
        [id + " | " + unit.unit, "Jadwal: " + auditDateLabel(unit), "Lead Auditor: " + (unit.lead || "-"), "Tim: " + unit.team,
          "Standar: " + unit.scheme.join(", "), "Area/Fungsi: " + unit.focus, "Agenda harian:",
          ...agendaSessions(unit).map(session => "Hari " + session.day + " | " + session.start + "-" + session.end + " | " + session.task + " | " + session.auditor),
          ""])];
    const template = masterDocumentTemplate("plan");
    return downloadSamplePDF("Audit-Plan-" + program.id + ".pdf", template.title, [template.description, ...entries]);
  }
  if (action === "audit-letter" && (canOpen("assignment") || canOpen("audit-plan")) && ["notice", "assignment"].includes(id)) {
    const template = masterDocumentTemplate(id);
    const title = template.title;
    const program = programFor();
    const letter = id === "assignment" ? program.letter : program.noticeLetter;
    if (letter) downloadSamplePDF((id === "assignment" ? "Surat-Tugas-Auditor" : "Surat-Pemberitahuan-Audit") + ".pdf", title, [template.description, "Nomor: " + letter, "Program: " + program.id + " " + program.title, "Lampiran Audit Unit dan tim:",
      ...visibleAuditUnits().filter(row => row.programId === program.id).map(row => row.id + " | " + row.audit.draft.unit + " | " + auditDateLabel(row.audit.draft) + " | " + row.audit.draft.team)]);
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
      const text = data.get("evaluation").trim();
      if (!text) return dialogError("Isi catatan evaluasi.");
      preparation.evaluation = text;
      (preparation.evaluations ??= []).push({ text, by: actingName(), at: new Date().toISOString() });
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
        if (!files.length) return dialogError("Pilih sedikitnya satu berkas.");
        const version = (item.uploadVersion || (item.files.length ? 1 : 0)) + 1;
        const at = new Date().toISOString();
        item.uploadVersion = version;
        item.files.push(...files.map(file => ({ ...file, version, at, by: actingName() })));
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
    const fields = [["documentReview", "Review dokumen Auditee"], ["fieldNotes", "Diskusi dan identifikasi awal"]];
    const meetings = ["opening", "closing"];
    const meetingFields = meetings.map(kind => {
      const record = preparation.meetings?.[kind] || {};
      return `<fieldset class="field"><legend>${kind === "opening" ? "Opening meeting" : "Closing meeting"}</legend>` +
        optionalInput(kind + "When", "Tanggal dan waktu (WIB)", record.when, "datetime-local") +
        optionalInput(kind + "People", "Peserta", record.people) + optionalInput(kind + "Notes", "Catatan singkat", record.notes || preparation[kind]) +
        field(kind + "File", "Daftar hadir " + kind, `<input id="${kind}File" name="${kind}File" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">`, "Opsional · maksimum 8 MB") + "</fieldset>";
    }).join("");
    return openDialog("Catat pelaksanaan audit", currentAuditMeta(), fields.map(([name, label]) =>
      field(name, label, `<textarea id="${name}" name="${name}">${escapeHTML(preparation[name] || "")}</textarea>`)).join("") + meetingFields, "Simpan catatan", async data => {
      const update = Object.fromEntries(fields.map(([key]) => [key, data.get(key).trim()]));
      update.meetings = Object.fromEntries(meetings.map(kind => [kind, { when: data.get(kind + "When"), people: data.get(kind + "People").trim(), notes: data.get(kind + "Notes").trim() }]));
      for (const kind of meetings) {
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
          auditorUserId: draft.team.includes(accounts.auditor.name) ? "auditor" : draft.leadId || "internal",
          lkpk: row.category === "Observasi" ? {} : { auditorNote: "Tinjau bukti pelaksanaan pada tahap tindak lanjut." } };
      });
      return commit("Temuan contoh ditambahkan.");
    }
    const check = audit.checklist?.items[Number(id)];
    if (action === "checklist-item" && check) return editChecklistItem(check);
    if (action === "checklist-finding" && check && checklistNeedsFinding(check)) {
      return findingEditor(false, null, { scheme: check.ids[0][0], clause: check.ids[0][1], title: check.note || check.question, item: check, category: check.result === "Observasi" ? "Observasi" : "NC Minor" });
    }
    if (action === "checklist-link" && check && checklistNeedsFinding(check)) {
      const candidates = linkableChecklistFindings(check);
      if (!candidates.length) return;
      const options = candidates.map(finding => `<option value="${escapeHTML(finding.id)}">${escapeHTML(finding.id + " · " + finding.title)}</option>`).join("");
      return openDialog("Tautkan temuan", escapeHTML(check.question), field("checklist-existing-finding", "Temuan",
        '<select id="checklist-existing-finding" name="finding" required><option value="">Pilih temuan</option>' + options + '</select>'),
      "Tautkan temuan", data => {
        const finding = linkableChecklistFindings(check).find(item => item.id === data.get("finding"));
        if (!finding) return dialogError("Pilih temuan yang sesuai dengan klausul checklist.");
        check.findingId = finding.id;
        commit("Temuan " + finding.id + " tertaut ke checklist.");
      });
    }
    if (action === "new-finding") return findingEditor(false);
    if (action === "start-closing") {
      const items = audit.checklist.items;
      const missing = items.filter(item => !item.result).length;
      const outstanding = checklistFindingNotice(items, false, true);
      if (missing || outstanding) return openDialog("Pelaksanaan belum bisa diselesaikan",
        missing ? `${missing} item checklist belum diisi.` : "Hasil checklist yang memerlukan temuan harus ditautkan.",
        outstanding, "Buka checklist", () => go("audit-checklist"));
      return advanceAudit("closing", "Audit masuk tahap Finalisasi LKPK.", "lkpk");
    }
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
  if (!canWorkOnFollowUp(finding, follow.status)) return;
  if (action === "internal-submit" && canActAsPic(finding)) return submitTreatment(finding);
  if (role === "auditee") return;
  if (action === "internal-return") {
    return openDialog("Kembalikan bukti", escapeHTML(finding.title), textarea("note", "Alasan pengembalian"), "Kembalikan ke Auditee", data => {
      const reason = data.get("note").trim();
      if (!reason) return dialogError("Isi alasan pengembalian.");
      follow.status = "auditorRevision";
      follow.note = reason;
      follow.history.push({ role, version: follow.version, event: "Bukti dikembalikan", note: reason, at: new Date().toISOString() });
      auditNotice([finding.picUserId || "auditee"], "Bukti dikembalikan", finding.title, finding.id);
      commit("Bukti dikembalikan ke PIC Auditee.");
    });
  }
  if (action === "internal-confirm") {
    return openDialog("Verifikasi bukti", escapeHTML(finding.title), "", "Konfirmasi verifikasi", () => {
      const first = follow.status === "verification";
      follow.status = first ? "leadVerification" : "verified";
      follow.history.push({ role, version: follow.version, event: first ? "Diverifikasi Auditor" : "Diverifikasi Lead Auditor", at: new Date().toISOString() });
      if (first) {
        auditNotice([draft.leadId || "internal"], "Verifikasi Lead Auditor menunggu", finding.title, finding.id);
        return commit("Bukti diteruskan ke Lead Auditor.");
      }
      return closeAuditWhenVerified("Temuan " + finding.id + " terverifikasi.");
    });
  }
}

