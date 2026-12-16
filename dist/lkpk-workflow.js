"use strict";

const lkpkActions = { internal: "Membuat", external: "Membuat", reviewerUnit: "Mengesahkan" };

function createLkpk() {
  return { stage: "draft", version: 1, approvals: {}, revision: null, revisions: [], downloads: [], finalEntries: null };
}

function auditNotice(recipients, title, detail, finding = "") {
  const lkpk = /LKPK|sanggahan|komentar baru pada temuan/i.test(title);
  const email = Boolean(state.samples.emailEnabled && /LKPK siap ditinjau|Persetujuan LKPK menunggu|LKPK terbit/.test(title));
  const explicitId = detail.match(/\b(?:AUD|EXT)-\d{4}-\d+\b/)?.[0];
  const audit = finding ? auditIdentifier(false) : explicitId || (title.includes("Sertifikat") ? "" : auditIdentifier(screen === "external-detail"));
  state.samples.notices.unshift({ recipients, title, detail, audit, finding, at: new Date().toISOString(), email, lkpk });
}

function localeAuditTime(value) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value)) + " WIB";
}

function lkpkRoute(external) {
  if (external) return [externalLead(), "reviewerUnit"];
  return auditAreaIsHo() ? ["internal", "corporate"] : ["internal", "reviewerUnit", "corporate"];
}

function auditAreaIsHo() {
  const { areaType, template } = state.audit.draft;
  return areaType ? areaType === "ho" : template === "office";
}

function lkpkActionLabel(actor) {
  if (isExternalActor(actor)) return "Membuat";
  return lkpkActions[actor] || (auditAreaIsHo() ? "Menyetujui" : "Mengetahui");
}

function auditLkpk(external) {
  return external ? state.external.lkpk : state.audit.lkpk;
}

function caseFindings(external) {
  return external ? state.external.findings : state.findings;
}

function findingAuditorName(item, external) {
  return item.auditorName || accounts[external ? item.auditor || "external" : assignedAuditor(item)]?.name || "Auditor";
}

function findingAttachments(finding) {
  return finding.evidenceFiles || (finding.evidenceFile ? [finding.evidenceFile] : []);
}

function lateFindingDiscussion(finding) {
  const comments = finding.comments || [];
  let firstUnanswered = "";
  for (const comment of comments) {
    if (["auditee", "smt"].includes(comment.actor)) firstUnanswered ||= comment.at;
    else if (comment.actor) firstUnanswered = "";
  }
  if (!firstUnanswered) return false;
  const sent = new Date(firstUnanswered);
  const days = state.samples.discussionDays ?? 3;
  for (let count = 0; count < days;) {
    sent.setUTCDate(sent.getUTCDate() + 1);
    if (![0, 6].includes(sent.getUTCDay())) count++;
  }
  const check = state.samples.deadlineAsOf || auditToday();
  return check > sent.toISOString().slice(0, 10);
}

function lkpkOpenForFinding(lkpk, id) {
  return ["draft", "shared"].includes(lkpk.stage) || lkpk.stage === "revision" && lkpk.revision.id === id;
}

function lkpkMissing(external) {
  const fields = [];
  for (const finding of caseFindings(external).filter(item => item.category !== "Dibatalkan")) {
    if (finding.category !== "Observasi" && !finding.dueDate) fields.push({ id: finding.id, label: "(8) Batas waktu penyelesaian", owner: "auditor" });
    const required = finding.category === "Observasi"
      ? [["action", "(8) Rencana tindakan perbaikan"]]
      : [["cause", "(9) Penyebab"], ["correction", "(10) Koreksi"], ["action", "(11) Tindakan korektif"], ["auditorNote", "(12) Catatan tindakan perbaikan"]];
    for (const [key, label] of required) if (!finding.lkpk?.[key]) {
      fields.push({ id: finding.id, label, owner: key === "auditorNote" ? "auditor" : "auditee" });
    }
  }
  return fields;
}

function lkpkSharedStatus(missing) {
  if (!missing.length) return "Menunggu persetujuan SMT Unit";
  const owners = [missing.some(field => field.owner === "auditee") ? "Auditee" : "",
    missing.some(field => field.owner === "auditor") ? "Auditor" : ""].filter(Boolean);
  return "Menunggu kelengkapan " + owners.join(" dan ");
}

function lkpkInputTask(external, missing) {
  const lkpk = auditLkpk(external);
  if (!["shared", "revision"].includes(lkpk.stage)) return "";
  const row = external ? state.external : undefined;
  const findings = caseFindings(external).filter(finding => lkpkOpenForFinding(lkpk, finding.id));
  if (role === "auditee" && previewActionAllowed("lkpk-inputs", row) &&
      findings.some(finding => canActAsPic(finding) && missing.some(field => field.id === finding.id && field.owner === "auditee"))) {
    return "Lengkapi kolom LKPK";
  }
  if ((external ? isExternalActor() : ["internal", "auditor"].includes(role)) && previewActionAllowed("lkpk-edit", row) &&
      findings.some(finding => missing.some(field => field.id === finding.id && field.owner === "auditor"))) return "Lengkapi bagian Auditor";
  return "";
}

function lkpkApprovalEffect(external, actor) {
  const route = lkpkRoute(external);
  const lkpk = auditLkpk(external);
  const next = route.slice(route.indexOf(actor) + 1).find(step => !lkpk.approvals[step]);
  if (next) return "Setelah dikonfirmasi, LKPK diteruskan ke " + roles[next] + ".";
  return external ? "Setelah dikonfirmasi, LKPK eksternal terbit dan MR Korporat menerima pemberitahuan." :
    "Setelah dikonfirmasi, LKPK terbit dan hasilnya tersedia untuk tindak lanjut.";
}

function lkpkApprovedVersion(lkpk, actor) {
  const record = lkpk.approvals[actor];
  if (!record) return;
  if (record.version) return record.version;
  const snapshot = lkpk.revisions.find(revision => revision.approvals?.[actor]?.at === record.at &&
    revision.approvals?.[actor]?.name === record.name);
  return snapshot?.approvals[actor].version || snapshot?.version || (lkpk.version === 1 ? 1 : undefined);
}

function lkpkRevisionSummary(external, lkpk, findings) {
  const revision = lkpk.revisions.at(-1);
  if (!revision) return "";
  const subject = revision.id === "header" ? "Header LKPK" : "Temuan " + revision.id;
  let changes = [];
  if (revision.id === "header" && revision.header) {
    const previous = lkpkHeader(external, { header: revision.header });
    const current = lkpkHeader(external, lkpk);
    changes = [["Tanggal audit", previous.auditDate, current.auditDate], ["Lingkup", previous.scope, current.scope]];
  } else if (Array.isArray(revision.snapshot)) {
    const previous = revision.snapshot.find(finding => finding.id === revision.id);
    const current = findings.find(finding => finding.id === revision.id);
    if (previous && current) changes = [
      ["Kategori", previous.category, current.category], ["Uraian", previous.title, current.title],
      ["Klausul", previous.iso, current.iso], ["PIC", previous.pic, current.pic], ["Tenggat", previous.dueDate, current.dueDate],
      ...[["cause", "Penyebab"], ["correction", "Koreksi"], ["action", "Tindakan perbaikan"], ["auditorNote", "Catatan Auditor"],
        ["correctionEvidence", "Bukti koreksi"], ["evidence", "Bukti tindakan korektif"]]
        .map(([key, label]) => [label, previous.lkpk?.[key], current.lkpk?.[key]]),
      ["Bukti temuan", previous.evidence, current.evidence]
    ];
  }
  const updated = changes.filter(([, before, after]) => (before || "") !== (after || ""));
  return `<div class="lkpk-revision-summary"><strong>${escapeHTML(subject)} · Revisi dari versi ${escapeHTML(revision.version)}</strong>
    <p>${escapeHTML(revision.reason)}</p>
    <p>${updated.length ? "Bagian yang berubah: " + escapeHTML(updated.map(([label]) => label).join(", ")) : "Belum ada perubahan isi yang tercatat untuk bagian ini."}</p></div>`;
}

function groupedLkpkFindings(findings, plannedStandards = []) {
  const groups = new Map(plannedStandards.map(standard => [standard, []]));
  for (const finding of findings) {
    const scheme = finding.iso.split(" · ")[0];
    if (!groups.has(scheme)) groups.set(scheme, []);
    groups.get(scheme).push(finding);
  }
  return [...groups];
}

function lkpkView(external) {
  const lkpk = auditLkpk(external);
  const findings = caseFindings(external);
  const route = lkpkRoute(external);
  const prefix = external ? "ek-" : "in-";
  const action = (label, key, id = "", kind = "small") => actionLink(label, "lkpk-" + key, prefix + id, kind);
  const author = external ? isExternalActor() : ["internal", "auditor"].includes(role);
  const pending = lkpk.stage === "approval" ? route.find(actor => !lkpk.approvals[actor]) : "";
  const missing = lkpkMissing(external);
  const missingByFinding = new Map();
  for (const field of missing) {
    if (!missingByFinding.has(field.id)) missingByFinding.set(field.id, { auditee: [], auditor: [] });
    missingByFinding.get(field.id)[field.owner].push(field.label);
  }
  const showMissing = ["shared", "revision"].includes(lkpk.stage) && missing.length > 0;
  const visible = findings.filter(f => f.category !== "Dibatalkan" || author && lkpkOpenForFinding(lkpk, f.id));
  const standards = external ? state.external.standards : state.audit.draft.scheme;
  const groups = groupedLkpkFindings(visible, standards);
  const headerValues = lkpkHeader(external, lkpk);
  const status = { draft: "Draf", shared: lkpkSharedStatus(missing), approval: "Menunggu " + (roles[pending] || "persetujuan"), revision: "Perlu revisi", final: "LKPK terbit" }[lkpk.stage];
  const blocks = groups.map(([scheme, items]) => {
    const renderFinding = finding => {
      const isObs = finding.category === "Observasi";
      const data = finding.lkpk || {};
      const number = auditIdentifier(external) + "-" + finding.id;
      const editable = lkpkOpenForFinding(lkpk, finding.id);
      const metadata = [["Klausul", finding.iso.split(" · ")[1] || "—"], ["Auditor", findingAuditorName(finding, external)],
        ["PIC", finding.pic], ["Tenggat", finding.due || "—"], ["Bukti temuan", finding.evidence || "—"]];
      const columns = isObs ? [["(8) Rencana tindakan perbaikan", data.action]] :
        [["(9) Penyebab", data.cause], ["(10) Koreksi dan bukti", [data.correction, data.correctionEvidence].filter(Boolean).join(" · ")],
          ["(11) Tindakan korektif dan bukti", [data.action, data.evidence].filter(Boolean).join(" · ")], ["(12) Catatan tindakan perbaikan", data.auditorNote]];
      const showThread = (external ? [...externalTeam(), "auditee", "smt", "reviewerUnit", "planner"] : ["internal", "auditor", "auditee", "smt", "reviewerUnit", "planner"]).includes(role);
      const comments = (finding.comments || []).map(c => `<li><strong>${escapeHTML(c.by)} · ${localeAuditTime(c.at)}</strong><span>${escapeHTML(c.text)}</span></li>`).join("");
      const canComment = showThread && (author || ["auditee", "smt"].includes(role)) && editable && lkpk.stage !== "draft" && finding.category !== "Dibatalkan";
      const changes = (finding.changes || []).map(change => `<li><strong>${escapeHTML(change.by)} · ${localeAuditTime(change.at)}</strong><span>${escapeHTML(change.before)} → ${escapeHTML(change.after)} · ${escapeHTML(change.reason)}</span></li>`).join("");
      return `<article class="panel-body lkpk-finding" data-finding="${escapeHTML(finding.id)}" tabindex="-1"><div class="task-caption">${categoryBadge(finding.category)}<strong>${escapeHTML(number)}</strong></div>
        <h3>${escapeHTML(finding.title)}</h3>${facts([...metadata, ...columns].map(([key, value]) => [key, escapeHTML(value || "—")]), "inline")}
        <div class="actions section-gap">${findingAttachments(finding).map((file, index) => action("Unduh " + escapeHTML(file.name), "evidence", finding.id + ":" + index)).join("")}
        ${data.correctionFile ? action("Unduh bukti koreksi", "correction-file", finding.id) : ""}
        ${data.actionFile ? action("Unduh bukti tindakan korektif", "action-file", finding.id) : ""}</div>
        ${showThread && (comments || canComment) ? `<details class="section-gap"><summary>Diskusi temuan (${finding.comments?.length || 0})</summary>
          ${editable && lateFindingDiscussion(finding) ? badge("Sanggahan melewati batas respons", "warning") : ""}
          <ul class="plain-list">${comments}</ul>${canComment ? action("Tambah komentar", "comment", finding.id) : ""}</details>` : ""}
        ${changes ? `<details class="section-gap"><summary>Riwayat perubahan</summary><ul class="plain-list">${changes}</ul></details>` : ""}
        <div class="actions section-gap">${editable && author ? action("Ubah temuan", "edit", finding.id) : ""}
        ${editable && author && lkpk.stage !== "revision" && standards.length > 1 && finding.category !== "Dibatalkan" ? action("Salin ke standar lain", "copy", finding.id) : ""}
        ${finding.sourceId ? '<span class="meta">Isu terkait ' + escapeHTML(auditIdentifier(external) + "-" + finding.sourceId) + '</span>' : ""}${editable && canActAsPic(finding) && lkpk.stage !== "draft" && finding.category !== "Dibatalkan" ? action("Isi kolom Auditee", "inputs", finding.id) : ""}</div></article>`;
    };
    const categories = ["NC Major", "NC Minor", "Observasi"].map(category => `${category} ${items.filter(f => f.category === category).length}`).join(" · ");
    const nc = items.filter(f => f.category !== "Observasi");
    const obs = items.filter(f => f.category === "Observasi");
    return panel(escapeHTML(scheme), `${nc.length ? '<div class="panel-head"><h3>Tabel A · Ketidaksesuaian</h3></div>' + nc.map(renderFinding).join("") : ""}${obs.length ? '<div class="panel-head"><h3>Tabel B · Observasi</h3></div>' + obs.map(renderFinding).join("") : ""}${!items.length ? '<p class="panel-body">Belum ada temuan pada standar ini.</p>' : ""}`, categories);
  }).join("");
  const publishAction = role === (external ? externalLead() : "internal") && lkpk.stage === "draft" ? action("Sampaikan hasil ke unit", "share", "", "primary") : "";
  const canResend = lkpk.stage === "revision" && role === (external ? externalLead() : "internal");
  const agreement = lkpk.stage === "shared" && role === "smt" && previewActionAllowed("lkpk-agree") ? (missing.length
    ? '<button class="button primary" type="button" aria-describedby="lkpk-approval-hint" disabled>Setuju</button>' : action("Setuju", "agree", "", "primary")) : "";
  const canReopen = lkpk.stage === "approval" && role === route[0];
  const approval = (pending === role || canReopen ? action("Kembalikan untuk revisi", "reject", "") : "") +
    (pending === role ? action(lkpkActionLabel(role), "approve", "", "primary") : "");
  const active = findings.filter(finding => finding.category !== "Dibatalkan");
  const categories = ["NC Major", "NC Minor", "Observasi"];
  const effect = pending === role && previewActionAllowed("lkpk-approve") ? lkpkApprovalEffect(external, role) : "";
  const approvalSteps = ["smt", ...route].map(actor => {
    const record = lkpk.approvals[actor];
    const version = lkpkApprovedVersion(lkpk, actor);
    const recordedStatus = !version ? badge("Versi tidak tercatat", "neutral") :
      version < lkpk.version ? badge("Versi " + version + " · Sebelumnya", "neutral") : badge("Versi " + version + " · Tercatat", "success");
    const status = record ? recordedStatus : actor === pending ? badge("Menunggu tindakan", "warning") :
      actor === "smt" && lkpk.stage === "shared" ? badge(missing.length ? "Menunggu kelengkapan" : "Menunggu tindakan", "warning") : badge("Belum giliran", "neutral");
    return `<li><div><strong>${escapeHTML(roles[actor])}</strong><p>${actor === "smt" ? "Setuju dan berkomitmen" : lkpkActionLabel(actor)}</p>
      ${record ? `<p>${escapeHTML(record.name)} · ${localeAuditTime(record.at)}</p>` : ""}</div>${status}</li>`;
  }).join("");
  const summary = panel("Ringkasan LKPK", `<div class="panel-body lkpk-overview">
    ${facts(categories.map(category => [category, String(active.filter(item => item.category === category).length)]), "inline lkpk-counts")}
    <p>${active.length} temuan aktif · ${new Set(active.map(item => item.sourceId || item.id)).size} isu unik</p>
    ${lkpkRevisionSummary(external, lkpk, findings)}
    <h3>Alur persetujuan</h3><ol class="lkpk-approvals">${approvalSteps}</ol>
    ${effect ? `<p class="lkpk-effect">${escapeHTML(effect)}</p>` : ""}
    </div>`, `${escapeHTML(headerValues.unit)} · Versi ${escapeHTML(lkpk.version)} · ${escapeHTML(status)}`);
  const revisions = lkpk.revisions.length ? panel("Riwayat revisi LKPK", `<div class="panel-body"><ul class="plain-list">${lkpk.revisions.map(item => `<li><strong>Versi ${item.version} · ${escapeHTML(item.by)}</strong><span>${escapeHTML(`Temuan ${item.id} · ${item.reason}`)}</span></li>`).join("")}</ul></div>`) : "";
  return `<div class="stack">${summary}
    ${showMissing ? `<section class="note warning lkpk-validation" id="lkpk-approval-hint">${icon("info")}<div>
      <strong>${missing.length} kolom wajib belum lengkap pada ${missingByFinding.size} temuan</strong>
      <ul>${[...missingByFinding].map(([id, fields]) => {
        const finding = findings.find(item => item.id === id);
        return `<li>${action("Lihat temuan " + escapeHTML(id), "jump", id, "validation-link")}<div class="lkpk-validation-owners">
          ${fields.auditee.length ? `<span><b>PIC Auditee · ${escapeHTML(finding.pic || "Belum ditetapkan")}</b> — ${escapeHTML(fields.auditee.join(" · "))}</span>` : ""}
          ${fields.auditor.length ? `<span><b>Auditor · ${escapeHTML(findingAuditorName(finding, external))}</b> — ${escapeHTML(fields.auditor.join(" · "))}</span>` : ""}
          </div></li>`;
      }).join("")}</ul>
      ${lkpk.stage === "shared" && role === "smt" ? "<p>Persetujuan tersedia setelah kolom wajib dilengkapi.</p>" : ""}
      </div></section>` : ""}
    ${panel("Header LKPK", '<div class="panel-body">' + facts(Object.entries({
      "Audit Unit": headerValues.unit, "Tanggal audit": headerValues.auditDate, "Lingkup": headerValues.scope, "Kriteria standar": headerValues.standards.join(", "),
      "Lead Auditor": headerValues.lead, "Tim auditor": headerValues.team, "Lokasi pengesahan": headerValues.location
    }).map(([label, value]) => [label, escapeHTML(value)]), "inline") +
    (canResend && lkpk.revision.id === "header" ? action("Ubah header", "header") : "") + '</div>', "PB.13.3.4.2.FRM.1 Rev. 03")}
    ${blocks || note("Tidak ada temuan", "LKPK dapat diproses tanpa temuan.")}
    ${revisions}</div>
    ${actions("", publishAction + agreement + approval + (canResend ? action("Kirim ulang LKPK", "resend", "", "primary") : "") +
      (lkpk.stage === "final" ? action("Unduh LKPK final", "download", "", "primary") + (!external && canOpen("internal-follow") ? button("Buka tindak lanjut", "internal-follow") : "") : ""))}`;
}

function lkpkPdfEntries(external, lkpk) {
  const a = state.audit.draft;
  const metadata = external ? [auditIdentifier(true) + " | " + state.external.unit, "Lembaga: " + state.external.body, "Auditor: " + accounts[externalLead()].name] :
    [`${auditIdentifier()} | ${a.unit} | ${auditDateLabel(a)}`, `Standar: ${a.scheme.join(", ")}`, `Tim: ${a.team}`];
  return ["PB.13.3.4.2.FRM.1 Rev. 03 | Versi " + lkpk.version, ...metadata, "",
    ...groupedLkpkFindings(caseFindings(external).filter(f => f.category !== "Dibatalkan")).flatMap(([scheme, findings]) =>
      [scheme, ...[false, true].flatMap(obs => {
        const rows = findings.filter(f => (f.category === "Observasi") === obs);
        return [`${obs ? "Tabel B - Observasi" : "Tabel A - Ketidaksesuaian"} (${rows.length})`, ...rows.flatMap(f => {
          const data = f.lkpk;
          return [`${f.id} | ${f.iso} | ${f.category} | ${f.title}`, `Auditor: ${findingAuditorName(f, external)} | PIC: ${f.pic} | Tenggat: ${f.due || "-"}`,
            ...(obs ? [`(8) Rencana tindakan perbaikan: ${data.action}`] : [`(9) Penyebab: ${data.cause}`, `(10) Koreksi: ${data.correction} | Bukti: ${data.correctionEvidence || "-"}`,
              `(11) Tindakan korektif: ${data.action} | Bukti: ${data.evidence || "-"}`, `(12) Catatan tindakan perbaikan: ${data.auditorNote}`]), `Bukti temuan: ${f.evidence || "-"}`, ""];
        })];
      })]),
    "Blok pengesahan", ...["smt", ...lkpkRoute(external)].map(actor => {
      const record = lkpk.approvals[actor];
      return `${actor === "smt" ? "Setuju dan berkomitmen" : lkpkActionLabel(actor)} | Disetujui | ${record.name} | ${roles[actor]} | ${localeAuditTime(record.at)} | Versi ${lkpkApprovedVersion(lkpk, actor) ?? "tidak tercatat"}`;
    })];
}

function lkpkApproval(external, lkpk) {
  lkpk.approvals[role] = { name: actingName(), role: currentPreviewRoleName(), at: new Date().toISOString(), version: lkpk.version };
  const next = lkpkRoute(external).find(actor => !lkpk.approvals[actor]);
  const reference = auditIdentifier(external);
  if (next) {
    lkpk.stage = "approval";
    auditNotice([next], "Persetujuan LKPK menunggu", reference);
    return commit("Persetujuan tercatat. LKPK diteruskan ke " + roles[next] + ".");
  }
  lkpk.stage = "final";
  lkpk.finalEntries = lkpkPdfEntries(external, lkpk);
  lkpk.finalSheet = lkpkPrintData(external, lkpk);
  auditNotice(["auditee", "smt", "reviewerUnit", "corporate", "planner", ...(external ? externalTeam() : ["internal", "auditor"])], "LKPK terbit", reference);
  if (external) {
    state.external.status = "final";
    return commit("LKPK eksternal terbit. MR Korporat menerima informasi.");
  }
  state.finalized = true;
  state.audit.phase = "followup";
  return closeAuditWhenVerified("LKPK terbit. Bukti tindak lanjut dapat diajukan.");
}

function lkpkWorkflowAction(action, id) {
  if (!/^(in|ek)-/.test(id || "")) return;
  const external = id.startsWith("ek-");
  if (!canOpen(external ? "external-detail" : "lkpk")) return;
  if (external && !["closing", "final"].includes(state.external.status)) return;
  const lkpk = auditLkpk(external);
  const active = caseFindings(external);
  const [findingId, attachment] = id.slice(3).split(":");
  const finding = active.find(item => item.id === findingId);
  if (action === "lkpk-jump" && finding) return focusAuditFinding(finding.id);
  const author = external ? isExternalActor() : ["internal", "auditor"].includes(role);
  const lead = role === (external ? externalLead() : "internal");
  const title = external ? "LKPK audit eksternal" : "LKPK audit internal";
  const recipients = external ? [...externalTeam(), "auditee", "smt", "reviewerUnit"] : ["internal", "auditor", "auditee", "smt", "reviewerUnit"];
  if (action === "lkpk-download" && lkpk.stage === "final") {
    lkpk.downloads.push({ name: actingName(), at: new Date().toISOString() });
    const name = "LKPK-" + auditIdentifier(external) + "-v" + lkpk.version + ".pdf";
    if (lkpk.finalSheet) downloadPreviewBlob(name, makeLkpkPdf(lkpk.finalSheet));
    else downloadSamplePDF(name, title, lkpk.finalEntries);
    return commit("Unduhan LKPK tercatat.");
  }
  if (action === "lkpk-share" && lead && lkpk.stage === "draft") {
    lkpk.stage = "shared";
    const missing = lkpkMissing(external);
    const reference = auditIdentifier(external);
    if (!missing.length) {
      auditNotice(["smt"], "LKPK siap ditinjau", reference);
      return commit("LKPK diteruskan ke SMT Unit untuk persetujuan.");
    }
    const actors = new Set();
    for (const { id: findingId, owner } of missing) {
      const item = active.find(finding => finding.id === findingId);
      if (owner === "auditee") actors.add(item.picUserId || "auditee");
      else actors.add(item.auditorUserId || (external ? item.auditor || externalLead() : assignedAuditor(item)));
    }
    auditNotice([...actors], "LKPK perlu dilengkapi", reference);
    return commit("LKPK disampaikan. " + lkpkSharedStatus(missing) + ".");
  }
  if (action === "lkpk-agree" && role === "smt" && lkpk.stage === "shared" && !lkpkMissing(external).length) {
    return openDialog("Setujui hasil LKPK", "LKPK akan dikunci dan diteruskan ke Lead Auditor.", '<label class="check-option"><input type="checkbox" required> Unit berkomitmen menindaklanjuti hasil audit.</label>', "Setuju", () => lkpkApproval(external, lkpk));
  }
  const route = lkpkRoute(external);
  const isPending = route.find(actor => !lkpk.approvals[actor]) === role;
  if (lkpk.stage === "approval" && (isPending || lead)) {
    if (action === "lkpk-approve" && isPending) {
      const label = lkpkActionLabel(role);
      return openDialog(label + " LKPK", escapeHTML(auditIdentifier(external)), "<p>" + escapeHTML(lkpkApprovalEffect(external, role)) +
        "</p>", label, () => lkpkApproval(external, lkpk));
    }
    if (action === "lkpk-reject") {
      const options = '<option value="">Pilih bagian atau temuan</option><option value="header">Header LKPK</option>' + active.filter(item => item.category !== "Dibatalkan").map(item => `<option value="${item.id}">${escapeHTML(item.id + " · " + item.title)}</option>`).join("");
      return openDialog("Kembalikan LKPK untuk revisi", "Hanya bagian yang dipilih akan dibuka.", field("finding", "Bagian atau temuan", `<select id="finding" name="finding" required>${options}</select>`) + textarea("reason", "Alasan"), "Kirim revisi", data => {
        const reason = data.get("reason").trim();
        if (!reason || !data.get("finding")) return dialogError("Pilih temuan dan isi alasan.");
        const revision = { id: data.get("finding"), reason, by: actingName(), actor: role, version: lkpk.version };
        lkpk.revisions.push({ ...revision, snapshot: structuredClone(active), header: structuredClone(lkpk.header || {}), approvals: structuredClone(lkpk.approvals) });
        for (const actor of route.slice(route.indexOf(role))) delete lkpk.approvals[actor];
        lkpk.revision = revision;
        lkpk.stage = "revision";
        if (!external) state.audit.phase = "revision";
        auditNotice(recipients, "LKPK perlu revisi", reason);
        commit("Bagian terpilih dibuka untuk revisi.");
      });
    }
  }
  if (action === "lkpk-resend" && lead && lkpk.stage === "revision") {
    if (lkpkMissing(external).length) return notify("Lengkapi kolom wajib sebelum mengirim ulang.");
    lkpk.version++;
    auditNotice([lkpk.revision.actor], "Revisi LKPK siap ditinjau", title);
    lkpk.revision = null;
    lkpk.stage = "approval";
    if (!external) state.audit.phase = "closing";
    return commit("Versi baru LKPK dikirim kembali ke penyetuju yang meminta revisi.");
  }
  if (action === "lkpk-header" && lead && lkpk.stage === "revision" && lkpk.revision.id === "header") {
    const values = lkpkHeader(external, lkpk);
    return openDialog("Revisi header LKPK", title, textField("auditDate", "Tanggal audit pada LKPK", values.auditDate) +
      textField("scope", "Lingkup audit", values.scope), "Simpan header", data => {
        const auditDate = data.get("auditDate").trim();
        const scope = data.get("scope").trim();
        if (!auditDate || !scope) return dialogError("Lengkapi tanggal dan lingkup audit.");
        lkpk.header = { auditDate, scope };
        commit("Header LKPK diperbarui.");
      });
  }
  if (!finding) return;
  if (action === "lkpk-evidence") return downloadAuditEvidence(findingAttachments(finding)[Number(attachment ?? 0)]);
  if (action === "lkpk-correction-file") return downloadAuditEvidence(finding.lkpk?.correctionFile);
  if (action === "lkpk-action-file") return downloadAuditEvidence(finding.lkpk?.actionFile);
  if (!lkpkOpenForFinding(lkpk, finding.id)) return;
  if (action === "lkpk-edit" && author) return findingEditor(external, finding);
  if (action === "lkpk-copy" && author && lkpk.stage !== "revision" && finding.category !== "Dibatalkan") {
    const original = finding.iso.split(" · ")[0];
    const alternatives = (external ? state.external.standards : state.audit.draft.scheme).filter(scheme => scheme !== original);
    if (!alternatives.length) return;
    return openDialog("Salin ke standar lain", escapeHTML(finding.title), selectValues("standard", "Standar tujuan", alternatives, alternatives[0]) +
      textField("clause", "Klausul standar tujuan"), "Buat salinan", data => {
        const clause = data.get("clause").trim();
        if (!clause) return dialogError("Isi klausul standar tujuan.");
        const root = finding.sourceId || finding.id;
        const standard = data.get("standard");
        const exists = active.some(item => (item.sourceId || item.id) === root && item.iso.split(" · ")[0] === standard && item.category !== "Dibatalkan");
        if (exists) return dialogError("Isu ini sudah dicatat pada standar tujuan.");
        const next = String(Math.max(0, ...active.map(item => Number(item.id))) + 1).padStart(3, "0");
        active.push({ id: next, sourceId: root, iso: standard + " · " + clause, title: finding.title, category: finding.category,
          auditor: role, auditorUserId: activeIdentity || role, auditorName: actingName(), pic: finding.pic, picUserId: finding.picUserId, due: finding.due, dueDate: finding.dueDate, evidence: finding.evidence, evidenceFiles: [...findingAttachments(finding)],
          lkpk: { auditorNote: finding.lkpk?.auditorNote || "" } });
        commit("Salinan temuan ditautkan ke isu asal.");
      });
  }
  if (lkpk.stage === "draft" || finding.category === "Dibatalkan") return;
  if (action === "lkpk-inputs" && canActAsPic(finding)) {
    const values = finding.lkpk || {};
    const obs = finding.category === "Observasi";
    const optional = (key, label, previous) => field(key, label, `<input type="file" id="${key}" name="${key}" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">`,
      previous ? "Tersimpan · " + escapeHTML(previous) : "Opsional · maksimum 8 MB");
    const fields = obs ? textarea("action", "(8) Rencana tindakan perbaikan", values.action || "") :
      textarea("cause", "(9) Penyebab ketidaksesuaian", values.cause || "") + textarea("correction", "(10) Koreksi", values.correction || "") +
      optional("correctionFile", "Bukti koreksi", values.correctionEvidence) + textarea("action", "(11) Tindakan korektif", values.action || "") +
      optional("actionFile", "Bukti tindakan korektif", values.evidence);
    return openDialog("Isi kolom LKPK", finding.id + " · " + escapeHTML(finding.title), fields, "Simpan isian", async data => {
      const update = { action: data.get("action").trim() };
      if (!obs) {
        update.cause = data.get("cause").trim();
        update.correction = data.get("correction").trim();
      }
      if (!update.action || !obs && (!update.cause || !update.correction)) return dialogError("Isi seluruh kolom wajib.");
      for (const [key, output] of [["correctionFile", "correctionEvidence"], ["actionFile", "evidence"]]) {
        const record = await storeAuditEvidence(data.get(key));
        if (record === false) return;
        if (record) {
          update[key] = record;
          update[output] = record.name;
        }
      }
      const wasIncomplete = lkpk.stage === "shared" && lkpkMissing(external).length > 0;
      finding.lkpk = { ...values, ...update };
      if (wasIncomplete && !lkpkMissing(external).length) auditNotice(["smt"], "LKPK siap ditinjau", auditIdentifier(external));
      commit("Isian LKPK disimpan.");
    });
  }
  if (action === "lkpk-comment" && (author || ["auditee", "smt"].includes(role))) {
    return openDialog("Tambah komentar temuan", "Komentar tersimpan pada riwayat temuan.", textarea("comment", "Komentar atau sanggahan"), "Kirim komentar", data => {
      const message = data.get("comment").trim();
      if (!message) return dialogError("Isi komentar sebelum mengirim.");
      (finding.comments ??= []).push({ text: message, by: actingName(), actor: role, at: new Date().toISOString() });
      auditNotice(recipients.filter(actor => actor !== role), "Komentar baru pada temuan " + finding.id, title);
      commit("Komentar ditambahkan.");
    });
  }
}

function canActAsPic(finding) {
  return role === "auditee" && (finding.picUserId || "auditee") === (activeIdentity || role);
}

function findingEditor(external, finding, source = {}) {
  const schemesForAudit = external ? state.external.standards : state.audit.draft.scheme;
  const [scheme, clause] = finding?.iso.split(" · ") || [source.scheme || schemesForAudit[0], source.clause || ""];
  const select = field("scheme", "Standar", `<select id="scheme" name="scheme">${[...new Set([...schemesForAudit, scheme])].map(option => `<option${option === scheme ? " selected" : ""}>${escapeHTML(option)}</option>`).join("")}</select>`);
  const text = (key, label, value) => field(key, label, `<input id="${key}" name="${key}" value="${escapeHTML(value || "")}" maxlength="120">`);
  const unit = external ? state.external : activeUnitRecord();
  const unitCodes = external ? unit.unitCodes : unit.audit.draft.unitCodes;
  const seededPics = accounts.auditee.unitCodes.some(code => unitCodes?.includes(code)) ? [["auditee", accounts.auditee.name]] : [];
  const availablePics = [...seededPics, ...Object.entries(previewDirectory().people).filter(([, person]) => person.active &&
    person.grants.some(grant => {
      const profile = resolvePreviewGrant(grant);
      return profile?.actor === "auditee" && previewGrantMatches(grant, unit) && (!profile.permissions || profile.permissions.lkpk?.includes("RW"));
    }))
    .map(([id, person]) => [id, person.name])];
  const priorPic = finding?.picUserId || (finding ? "auditee" : availablePics[0]?.[0]);
  if (finding && !availablePics.some(([id]) => id === priorPic)) availablePics.push([priorPic, finding.pic || accounts.auditee.name]);
  const pickPic = selectValues("pic", "PIC Auditee", availablePics.length ? availablePics : [["", "Belum ada PIC terdaftar untuk cakupan ini"]], priorPic);
  const files = field("findingEvidence", "Bukti temuan", '<input id="findingEvidence" name="findingEvidence" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">', "Opsional · maksimum 8 MB per berkas");
  const noteField = field("auditorNote", "(12) Catatan tindakan perbaikan", `<textarea id="auditorNote" name="auditorNote" maxlength="1500">${escapeHTML(finding?.lkpk?.auditorNote || "")}</textarea>`, "Wajib untuk NC sebelum LKPK disetujui.");
  const category = finding?.category || source.category || "NC Minor";
  const start = (external ? state.external.date : state.audit.draft.date) || auditToday();
  const defaultDue = kind => exampleFindingDeadline(start, kind);
  const due = field("due", "Batas waktu penyelesaian NC", '<input id="due" name="due" type="date" value="' +
    (finding?.dueDate || defaultDue(category)) + '">', "Wajib untuk NC. Observasi tanpa tenggat.");
  const storeFinding = async data => {
    const title = data.get("title").trim();
    const category = data.get("category");
    const date = ["Observasi", "Dibatalkan"].includes(category) ? "" : data.get("due") || defaultDue(category);
    const reason = data.get("reason")?.trim() || "";
    if (!title || !data.get("clause").trim()) return dialogError("Lengkapi klausul dan uraian temuan.");
    if (date && date < start) return dialogError("Tenggat NC harus pada atau setelah tanggal mulai audit.");
    if (finding && !reason) return dialogError("Isi alasan perubahan.");
    const attachments = [];
    for (const candidate of data.getAll("findingEvidence")) {
      const file = await storeAuditEvidence(candidate);
      if (file === false) return;
      if (file) attachments.push(file);
    }
    const rows = caseFindings(external);
    const row = finding || { id: String(Math.max(0, ...rows.map(item => Number(item.id))) + 1).padStart(3, "0"),
      auditor: role, auditorUserId: activeIdentity || role, auditorName: actingName() };
    if (finding) (row.changes ??= []).push({ before: row.category + " · " + row.title, after: category + " · " + title,
      reason, at: new Date().toISOString(), by: actingName() });
    const pic = availablePics.find(([id]) => id === data.get("pic"));
    if (!pic) return dialogError("Pilih PIC dari daftar. Minta Admin menambahkan penugasan PIC jika daftar kosong.");
    const wasIncomplete = auditLkpk(external).stage === "shared" && lkpkMissing(external).length > 0;
    Object.assign(row, { title, iso: data.get("scheme") + " · " + data.get("clause").trim(), category, pic: pic[1], picUserId: pic[0],
      dueDate: date, due: date ? displayDate(date) : "—",
      lkpk: { ...row.lkpk, auditorNote: data.get("auditorNote").trim() } });
    if (attachments.length) {
      row.evidenceFiles = [...findingAttachments(row), ...attachments];
      row.evidence = row.evidenceFiles.map(file => file.name).join(" · ");
    }
    if (!finding) rows.push(row);
    if (source.item) source.item.findingId = row.id;
    if (wasIncomplete && !lkpkMissing(external).length) auditNotice(["smt"], "LKPK siap ditinjau", auditIdentifier(external));
    commit(finding ? "Perubahan temuan tercatat." : "Temuan baru tercatat.");
  };
  openDialog(finding ? "Ubah temuan" : "Catat temuan", external ? externalMeta() : currentAuditMeta(),
    select + textField("clause", "Klausul", clause) + chooseCategory(category, Boolean(finding)) +
    textarea("title", "Uraian temuan", finding?.title || source.title || "") + pickPic + due + files + noteField +
    (finding ? text("reason", "Alasan perubahan") : ""), "Simpan temuan", storeFinding);
  const categoryInput = dialog.querySelector("#category");
  if (source.item?.ids.length > 1) {
    const standardInput = dialog.querySelector("#scheme");
    standardInput.addEventListener("change", () => {
      const clauseInput = dialog.querySelector("#clause");
      clauseInput.value = source.item.ids.find(([standard]) => standard === standardInput.value)?.[1] || "";
    });
  }
  const dueInput = dialog.querySelector("#due");
  let adjusted = Boolean(finding?.dueDate);
  const apply = () => {
    const requiresDue = ["NC Major", "NC Minor"].includes(categoryInput.value);
    dueInput.disabled = !requiresDue;
    dueInput.required = requiresDue;
    dueInput.min = start;
    if (requiresDue && (!adjusted || !dueInput.value)) dueInput.value = defaultDue(categoryInput.value);
    if (!requiresDue) { dueInput.value = ""; adjusted = false; }
  };
  dueInput.addEventListener("input", () => { adjusted = Boolean(dueInput.value); });
  categoryInput.addEventListener("change", apply);
  apply();
}

async function storeAuditEvidence(file) {
  if (!file?.name) return null;
  if (!/\.(pdf|jpe?g|png|docx|xlsx)$/i.test(file.name) || file.size > 8 * 1024 * 1024) {
    dialogError("Gunakan PDF, JPG, PNG, DOCX, atau XLSX maksimal 8 MB per berkas.");
    return false;
  }
  try {
    const fileId = crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join("-");
    await previewFileRequest("readwrite", store => store.put(file, fileId));
    return { name: file.name, fileId };
  } catch {
    dialogError("Berkas tidak dapat disimpan di browser ini.");
    return false;
  }
}

async function downloadAuditEvidence(record) {
  if (record?.sample) return downloadSamplePDF(record.name, "Audit Plan Lembaga Sertifikasi", [externalMeta(), "Jadwal: " + auditDateLabel(state.external)]);
  if (!record?.fileId) return;
  try {
    const file = await previewFileRequest("readonly", store => store.get(record.fileId));
    if (file) downloadPreviewBlob(record.name, file);
    else notify("Berkas tidak tersedia pada browser ini.");
  } catch {
    notify("Berkas tidak dapat dibuka.");
  }
}

