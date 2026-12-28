"use strict";

/* ---------- 공통 ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const main = $("#main");
const P = DATA.people;
const METHODS = ["수의계약", "일반경쟁", "제한경쟁"];
const STORE_KEY = "kwt-handover-demo-v1";

const won = (n) => n.toLocaleString("ko-KR");
const eok = (n) => (n / 1e8).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dot = (d) => d.replaceAll("-", ".");
const sum = (list) => list.reduce((s, c) => s + c.amount, 0);
const person = (p) => `${p.name} ${p.title}`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
};

// 체크 상태와 작성 중인 문서는 이 브라우저에만 저장한다.
const state = { checks: {}, forms: {} };
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY));
  if (saved && saved.checks && saved.forms) Object.assign(state, saved);
} catch { /* 저장소를 쓸 수 없으면 기본값으로 시작 */ }
const save = () => {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* 저장 없이 계속 */ }
};

let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), 2600);
}

/* ---------- 계산 ---------- */
const isDone = (h, i) => state.checks[`${h.id}-${i}`] ?? h.checks[i].done;
const doneCount = (h) => h.checks.filter((_, i) => isDone(h, i)).length;
const percent = (h) => Math.round((doneCount(h) / h.checks.length) * 100);
const totalPercent = () => {
  const all = DATA.handovers.reduce((n, h) => n + h.checks.length, 0);
  return Math.round((DATA.handovers.reduce((n, h) => n + doneCount(h), 0) / all) * 100);
};
const handoverStatus = (h) => {
  const p = percent(h);
  return p === 100 ? ["완료", "done"] : p === 0 ? ["시작 전", ""] : ["진행 중", ""];
};
const contractStatus = (c) => {
  const days = (new Date(c.end) - new Date(DATA.baseDate)) / 864e5;
  return days < 0 ? ["종료", "closed"] : days <= 60 ? ["만료 임박", "soon"] : ["이행 중", ""];
};
const soonContracts = () => DATA.contracts
  .filter((c) => contractStatus(c)[1] === "soon")
  .sort((a, b) => a.end.localeCompare(b.end));

/* ---------- 화면 조각 ---------- */
const progress = (p, label) => `<div class="progress"><span class="track" role="progressbar" aria-label="${esc(label)} 진행률" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></span><b>${p}%</b></div>`;
const statusTag = ([text, cls]) => `<span class="status ${cls}">${text}</span>`;
const head = (title, desc, action = "") => `<div class="page-head"><div><h1 tabindex="-1">${title}</h1><p>${desc}</p></div>${action}</div>`;
const stats = (items) => `<dl class="stats">${items.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${v}<small>${u}</small></dd></div>`).join("")}</dl>`;

function handoverTable(withForm) {
  return `<div class="table-wrap"><table class="stack">
    <thead><tr><th>업무</th><th>인계자</th><th>인수자</th><th>완료 예정일</th><th>상태</th><th>진행률</th>${withForm ? "<th>인계인수서</th>" : ""}</tr></thead>
    <tbody>${DATA.handovers.map((h) => `<tr>
      <th scope="row">${esc(h.name)}</th>
      <td data-label="인계자" class="nowrap">${esc(person(P.from))}</td>
      <td data-label="인수자" class="nowrap">${esc(person(P.to))}</td>
      <td data-label="완료 예정일" class="nowrap">${dot(h.due)}</td>
      <td data-label="상태">${statusTag(handoverStatus(h))}</td>
      <td data-label="진행률">${progress(percent(h), h.name)}</td>
      ${withForm ? `<td data-label="인계인수서"><a class="nowrap" href="#/handover/form/${h.id}" aria-label="${esc(h.name)} 인계인수서 열기">${STEPS[formOf(h).step].short}</a></td>` : ""}
    </tr>`).join("")}</tbody></table></div>`;
}

function bars(title, valueOf, format) {
  const rows = METHODS.map((m) => [m, valueOf(DATA.contracts.filter((c) => c.method === m))]);
  const max = Math.max(...rows.map((r) => r[1]));
  const total = rows.reduce((s, r) => s + r[1], 0);
  return `<figure class="bars"><figcaption>${title}</figcaption>${rows.map(([m, v]) => {
    const share = ((v / total) * 100).toFixed(1);
    return `<div class="bar" title="${m} ${format(v)}, 전체의 ${share}%"><span>${m}</span><span class="plot" aria-hidden="true"><i style="width:${(v / max) * 100}%"></i></span><span class="value"><b>${format(v)}</b> <small>${share}%</small></span></div>`;
  }).join("")}</figure>`;
}
const contractBars = () => `<div class="split">${bars("계약 건수", (l) => l.length, (v) => `${v}건`)}${bars("계약 금액", sum, (v) => `${eok(v)}억 원`)}</div>`;

/* ---------- 현황판 ---------- */
function viewHome() {
  const soon = soonContracts();
  main.innerHTML = head("업무 현황판", `${dot(DATA.baseDate)} 기준 인수인계와 계약 현황입니다.`, `<a class="btn primary" href="#/handover/form">인계인수서 작성</a>`)
    + stats([
      ["인수인계 업무", DATA.handovers.length, "건"],
      ["전체 진행률", totalPercent(), "%"],
      ["공개 계약", DATA.contracts.length, "건"],
      ["계약 합계", eok(sum(DATA.contracts)), "억 원"]
    ])
    + `<section class="section"><div class="section-head"><h2>인수인계 현황</h2><a href="#/handover">인수인계로 이동</a></div>${handoverTable(false)}</section>
    <section class="section"><div class="section-head"><h2>계약 현황 요약</h2><a href="#/contracts">계약 전체 보기</a></div>${contractBars()}</section>
    <section class="section"><div class="section-head"><h2>60일 안에 만료되는 계약</h2><span class="muted">${soon.length}건</span></div>
      ${soon.length ? `<div class="table-wrap"><table class="stack"><thead><tr><th>계약명</th><th>계약 방법</th><th>만료일</th></tr></thead><tbody>${soon.map((c) => `<tr><th scope="row">${esc(c.name)}</th><td data-label="계약 방법">${c.method}</td><td data-label="만료일">${dot(c.end)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">해당 계약이 없습니다.</p>`}
    </section>`;
}

/* ---------- 인수인계 ---------- */
const STEPS = [
  { short: "작성 중", note: "내용을 확인하고 수정한 뒤 상신하세요. 수정한 내용은 이 브라우저에 자동 저장됩니다.", action: "결재 상신" },
  { short: "인수자 확인 대기", note: "상신했습니다. 시연에서는 아래 버튼으로 인수자 확인을 대신 처리합니다.", action: "인수자 확인 처리" },
  { short: "입회자 확인 대기", note: "인수자가 확인했습니다. 시연에서는 아래 버튼으로 입회자 확인을 대신 처리합니다.", action: "입회자 확인 처리" },
  { short: "결재 완료", note: "모든 결재가 끝났습니다. 인쇄하거나 PDF로 저장할 수 있습니다." }
];
const formOf = (h) => state.forms[h.id] || { step: 0, stamps: [], fields: {} };

function viewHandover() {
  const forms = DATA.handovers.map((h) => formOf(h).step);
  main.innerHTML = head("인수인계", "업무별 진행률을 확인하고 업무인계인수서를 작성해 결재를 올립니다.",
    `<div class="actions"><a class="btn" href="#/apps/checklist">체크리스트</a><a class="btn primary" href="#/handover/form">인계인수서 작성</a></div>`)
    + stats([
      ["전체 진행률", totalPercent(), "%"],
      ["인수인계 완료", DATA.handovers.filter((h) => percent(h) === 100).length, "건"],
      ["결재 진행", forms.filter((s) => s === 1 || s === 2).length, "건"],
      ["결재 완료", forms.filter((s) => s === 3).length, "건"]
    ])
    + `<section class="section"><div class="section-head"><h2>업무별 현황</h2></div>${handoverTable(true)}</section>`;
}

function viewForm(id) {
  const h = DATA.handovers.find((x) => x.id === Number(id)) || DATA.handovers[0];
  const f = formOf(h);
  const step = STEPS[f.step];
  const left = h.checks.length - doneCount(h);
  const text = (k) => f.fields[k] ?? h.form[k];
  const row = (label, k) => `<tr><th scope="row">${label}</th><td><div class="edit" data-field="${k}" ${f.step === 0 ? `contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}"` : ""}>${esc(text(k))}</div></td></tr>`;
  const signers = [P.from, P.to, P.witness];

  main.innerHTML = `<div class="no-print"><a class="back" href="#/handover">인수인계 목록</a>${head("업무인계인수서", "별지 제12호서식 형식의 시연용 문서입니다.")}
    <div class="form-bar"><label class="field">인계할 업무<select id="formItem">${DATA.handovers.map((x) => `<option value="${x.id}" ${x === h ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <div class="actions"><button class="btn" id="reset" type="button">${f.step ? "회수 후 다시 작성" : "예시 내용으로 되돌리기"}</button><button class="btn" id="print" type="button">인쇄·PDF 저장</button>${step.action ? `<button class="btn primary" id="advance" type="button">${step.action}</button>` : ""}</div></div>
    <p class="approval-note"><strong>${step.short}</strong><br>${step.note}${f.step === 0 && left ? ` 아직 끝나지 않은 확인사항이 ${left}건 있습니다. <a href="#/apps/checklist">체크리스트 확인</a>` : ""}</p></div>

  <article class="sheet" aria-label="업무인계인수서">
    <p class="form-no">[별지 제12호서식] 시연용 예시 문서</p>
    <div class="sheet-top"><h2>업무인계·인수서</h2>
      <table class="stamps" aria-label="결재"><thead><tr>${signers.map((s) => `<th scope="col">${s.role}</th>`).join("")}</tr></thead><tbody><tr>${signers.map((s, i) => `<td>${f.stamps[i] ? `<b>${esc(s.name)}</b>${i ? "확인" : "상신"}<br>${esc(f.stamps[i])}` : `<span class="muted">대기</span>`}</td>`).join("")}</tr></tbody></table></div>
    <table><tbody>
      <tr><th scope="row">부서</th><td>${esc(P.dept)}</td></tr>
      <tr><th scope="row">인계 업무</th><td>${esc(h.name)}</td></tr>
      <tr><th scope="row">완료 예정일</th><td>${dot(h.due)}</td></tr>
    </tbody></table>
    <h3>1. 업무 현황</h3><table><tbody>${row("가. 담당 업무", "duty")}${row("나. 주요 업무 계획 및 진행 사항", "plan")}${row("다. 현안 사항 및 문제점", "issue")}${row("라. 주요 미결 사항", "pending")}</tbody></table>
    <h3>2. 관련 문서 및 인계 물품</h3><table><tbody>${row("관련 문서 현황", "docs")}${row("주요 물품 및 예산", "assets")}</tbody></table>
    <h3>3. 그 밖의 참고 사항</h3><table><tbody>${row("참고 사항", "etc")}</tbody></table>
    <div class="sign"><p>위와 같이 업무를 인계·인수합니다.</p><p>${esc(f.stamps[2] || f.stamps[0] || today())}</p>
      <ul>${signers.map((s) => `<li><span>${s.role}</span> ${esc(person(s))} (서명 또는 인)</li>`).join("")}</ul></div>
  </article>`;

  const store = (next) => { state.forms[h.id] = next; save(); };
  $("#formItem").onchange = (e) => { location.hash = `#/handover/form/${e.target.value}`; };
  $("#print").onclick = () => window.print();
  $("#reset").onclick = () => {
    if (f.step === 0 && !confirm("이 업무에서 수정한 내용을 지우고 예시 내용으로 되돌릴까요?")) return;
    store({ step: 0, stamps: [], fields: f.step ? f.fields : {} });
    viewForm(h.id);
    toast(f.step ? "문서를 회수했습니다." : "예시 내용으로 되돌렸습니다.");
  };
  if (step.action) $("#advance").onclick = () => {
    store({ step: f.step + 1, stamps: [...f.stamps, today()], fields: f.fields });
    viewForm(h.id);
    ($("#advance") || $("#print")).focus();
    toast(["결재를 상신했습니다.", "인수자 확인을 처리했습니다.", "결재가 완료되었습니다."][f.step]);
  };
  $$(".edit[contenteditable]").forEach((el) => {
    el.addEventListener("input", () => {
      f.fields[el.dataset.field] = el.innerText.replace(/\n$/, "");
      store(f);
    });
    // 서식 없는 글자만 붙여넣는다.
    el.addEventListener("paste", (e) => {
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
    });
  });
}

/* ---------- 계약 현황 ---------- */
function viewContracts() {
  const active = DATA.contracts.filter((c) => contractStatus(c)[1] !== "closed").length;
  main.innerHTML = head("계약 현황", `공개 계약 ${DATA.contracts.length}건의 시연용 목록입니다. ${dot(DATA.baseDate)} 기준입니다.`)
    + stats([
      ["공개 계약", DATA.contracts.length, "건"],
      ["계약 합계", eok(sum(DATA.contracts)), "억 원"],
      ["이행 중인 계약", active, "건"],
      ["60일 안에 만료", soonContracts().length, "건"]
    ])
    + `<section class="section"><div class="section-head"><h2>계약 방법별 현황</h2></div>${contractBars()}</section>
    <section class="section"><div class="section-head"><h2>계약 목록</h2></div>
      <div class="filters"><label class="field">계약 방법<select id="method"><option value="">전체</option>${METHODS.map((m) => `<option>${m}</option>`).join("")}</select></label>
      <label class="field grow">계약명·업체 검색<input id="query" type="search" placeholder="예: 임차"></label><button class="btn" id="csv" type="button">CSV 내려받기</button></div>
      <div class="table-wrap"><table class="stack"><thead><tr><th>계약명</th><th>계약 방법</th><th>계약 업체</th><th class="num">금액(원)</th><th>계약 기간</th><th>상태</th></tr></thead><tbody id="rows"></tbody><tfoot id="foot" aria-live="polite"></tfoot></table></div></section>`;

  let list;
  const draw = () => {
    const m = $("#method").value;
    const q = $("#query").value.trim().toLowerCase();
    list = DATA.contracts.filter((c) => (!m || c.method === m) && `${c.name} ${c.vendor}`.toLowerCase().includes(q));
    $("#rows").innerHTML = list.map((c) => `<tr><th scope="row">${esc(c.name)}</th><td data-label="계약 방법" class="nowrap">${c.method}</td><td data-label="계약 업체" class="nowrap">${esc(c.vendor)}</td><td data-label="금액(원)" class="num">${won(c.amount)}</td><td data-label="계약 기간" class="nowrap">${dot(c.start)} ~ ${dot(c.end)}</td><td data-label="상태">${statusTag(contractStatus(c))}</td></tr>`).join("")
      || `<tr><td colspan="6" class="empty">조건에 맞는 계약이 없습니다.</td></tr>`;
    $("#foot").innerHTML = `<tr><th scope="row" colspan="3">합계 ${list.length}건</th><td class="num" data-label="금액(원)">${won(sum(list))}</td><td colspan="2"></td></tr>`;
    $("#csv").disabled = !list.length;
  };
  $("#method").onchange = draw;
  $("#query").oninput = draw;
  $("#csv").onclick = () => {
    const rows = [["계약명", "계약 방법", "계약 업체", "금액(원)", "시작일", "종료일", "상태", "비고"],
      ...list.map((c) => [c.name, c.method, c.vendor, c.amount, c.start, c.end, contractStatus(c)[0], "시연용 예시 데이터"])];
    const csv = "\ufeff" + rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "계약현황_시연용.csv" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  draw();
}

/* ---------- 미니앱 ---------- */
function viewApps() {
  const apps = [
    ["계약 현황 대시보드", "계약 방법별 건수와 금액을 보고, 목록을 검색해 CSV로 내려받습니다.", "#/contracts"],
    ["업무인계인수서 앱", "별지 제12호서식 형식의 문서를 작성하고 전자결재 흐름을 시연합니다.", "#/handover/form"],
    ["문서 검색·일괄 수정 도구", "여러 문서에서 같은 단어를 찾아 미리 본 뒤 한 번에 바꿉니다.", "#/apps/docs"],
    ["인수인계 체크리스트", "업무별 확인사항을 표시하면 진행률에 바로 반영됩니다.", "#/apps/checklist"]
  ];
  main.innerHTML = head("Quick 스페이스·미니앱", "인수인계에 자주 쓰는 도구 4종입니다.")
    + `<ul class="apps">${apps.map(([n, d, u]) => `<li><div><h2>${n}</h2><p>${d}</p></div><a class="btn" href="${u}" aria-label="${n} 열기">열기</a></li>`).join("")}</ul>`;
}

function viewChecklist() {
  main.innerHTML = `<a class="back" href="#/apps">미니앱 목록</a>`
    + head("인수인계 체크리스트", "표시한 내용은 이 브라우저에 저장되고 진행률에 반영됩니다.", `<button class="btn" id="resetChecks" type="button">처음 상태로 되돌리기</button>`)
    + DATA.handovers.map((h) => `<fieldset class="checks" data-id="${h.id}"><legend><span class="legend-row"><strong>${esc(h.name)}</strong><span class="slot">${progress(percent(h), h.name)}</span></span></legend>
      ${h.checks.map((c, i) => `<label><input type="checkbox" data-i="${i}" ${isDone(h, i) ? "checked" : ""}><span>${esc(c.text)}</span></label>`).join("")}</fieldset>`).join("");
  $$(".checks").forEach((box) => {
    const h = DATA.handovers.find((x) => x.id === Number(box.dataset.id));
    box.onchange = (e) => {
      state.checks[`${h.id}-${e.target.dataset.i}`] = e.target.checked;
      save();
      $(".slot", box).innerHTML = progress(percent(h), h.name);
    };
  });
  $("#resetChecks").onclick = () => {
    if (!confirm("체크리스트를 처음 상태로 되돌릴까요?")) return;
    state.checks = {};
    save();
    viewChecklist();
    toast("체크리스트를 되돌렸습니다.");
  };
}

let docs = DATA.documents.map((d) => ({ ...d }));
let docsBefore = null;
function viewDocs() {
  main.innerHTML = `<a class="back" href="#/apps">미니앱 목록</a>`
    + head("문서 검색·일괄 수정", `예시 문서 ${docs.length}건에서 단어를 찾아 바꿉니다. 새로고침하면 원래 내용으로 돌아갑니다.`)
    + `<div class="filters"><label class="field grow">찾을 단어<input id="find" value="홍길동" autocomplete="off"></label><label class="field grow">바꿀 단어<input id="to" placeholder="예: 김예시" autocomplete="off"></label></div>
    <div class="tool-row"><p id="count" role="status"></p><div class="actions"><button class="btn" id="undo" type="button">수정 취소</button><button class="btn primary" id="apply" type="button">선택한 문서 수정</button></div></div>
    <div class="doc-list" id="docList"></div>`;
  const find = $("#find"), to = $("#to");
  const skipped = new Set();

  const paint = (text) => {
    const q = find.value;
    if (!q.trim()) return esc(text);
    const hit = to.value ? `<del>${esc(q)}</del><ins>${esc(to.value)}</ins>` : `<mark>${esc(q)}</mark>`;
    return text.split(q).map(esc).join(hit);
  };
  const targets = () => {
    const q = find.value;
    return q.trim() ? docs.map((d, i) => ({ i, n: d.title.split(q).length + d.body.split(q).length - 2 })).filter((x) => x.n) : [];
  };
  const summary = () => {
    const chosen = targets().filter((x) => !skipped.has(x.i));
    $("#count").textContent = find.value.trim()
      ? `문서 ${targets().length}건에서 찾음, ${chosen.length}건 선택(${chosen.reduce((s, x) => s + x.n, 0)}곳)`
      : `전체 문서 ${docs.length}건`;
    $("#apply").disabled = !chosen.length || !to.value || to.value === find.value;
    $("#undo").disabled = !docsBefore;
  };
  const draw = () => {
    const searching = find.value.trim();
    const shown = searching ? targets() : docs.map((_, i) => ({ i }));
    $("#docList").innerHTML = shown.map(({ i }) => `<div class="doc">${searching ? `<input type="checkbox" id="doc${i}" data-i="${i}" ${skipped.has(i) ? "" : "checked"}>` : ""}<div><label ${searching ? `for="doc${i}"` : ""}>${paint(docs[i].title)}</label><p>${paint(docs[i].body)}</p></div></div>`).join("")
      || `<p class="empty">찾는 단어가 들어 있는 문서가 없습니다.</p>`;
    summary();
  };
  find.oninput = () => { skipped.clear(); draw(); };
  to.oninput = draw;
  $("#docList").onchange = (e) => {
    const i = Number(e.target.dataset.i);
    if (e.target.checked) skipped.delete(i); else skipped.add(i);
    summary();
  };
  $("#apply").onclick = () => {
    const chosen = targets().filter((x) => !skipped.has(x.i));
    docsBefore = { list: docs.map((d) => ({ ...d })), find: find.value, to: to.value };
    chosen.forEach(({ i }) => {
      docs[i] = { title: docs[i].title.replaceAll(find.value, () => to.value), body: docs[i].body.replaceAll(find.value, () => to.value) };
    });
    find.value = to.value;
    to.value = "";
    skipped.clear();
    draw();
    $("#undo").focus();
    toast(`문서 ${chosen.length}건을 수정했습니다.`);
  };
  $("#undo").onclick = () => {
    docs = docsBefore.list;
    find.value = docsBefore.find;
    to.value = docsBefore.to;
    skipped.clear();
    docsBefore = null;
    draw();
    find.focus();
    toast("마지막 수정을 취소했습니다.");
  };
  draw();
}

/* ---------- 화면 전환 ---------- */
function route(first) {
  const [page = "home", sub, id] = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const views = {
    home: viewHome,
    handover: sub === "form" ? () => viewForm(id) : viewHandover,
    contracts: viewContracts,
    apps: { docs: viewDocs, checklist: viewChecklist }[sub] || viewApps
  };
  const name = Object.hasOwn(views, page) ? page : "home";
  views[name]();
  $$("[data-nav]").forEach((a) => {
    if (a.dataset.nav === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  document.title = `${$("h1", main).textContent} | 케이워터기술(주) 경영사무 인수인계 시연`;
  if (first !== true) {
    window.scrollTo(0, 0);
    $("h1", main).focus({ preventScroll: true });
  }
}
$("#skip").onclick = (e) => { e.preventDefault(); main.focus(); };
window.addEventListener("hashchange", route);

/* ---------- 업무 AI 도우미(로컬 규칙 기반) ---------- */
const CHIPS = ["인수인계 진행 상황", "만료 임박 계약", "계약 합계", "남은 할 일", "인계인수서 작성 방법"];
const bullet = (items) => `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;
const link = (url, text) => `<a href="${url}">${text}</a>`;

function methodAnswer(m) {
  const list = DATA.contracts.filter((c) => c.method === m);
  return `${m}은 ${list.length}건, ${eok(sum(list))}억 원입니다. ${link("#/contracts", "계약 목록 보기")}`;
}

function answer(question) {
  const q = question.toLowerCase().replace(/\s+/g, "");
  const has = (...words) => words.some((w) => q.includes(w));

  const contract = DATA.contracts.find((c) => q.includes(c.name.toLowerCase().replace(/\s+/g, "")));
  if (contract) return `<strong>${esc(contract.name)}</strong>${bullet([`${contract.method}, ${esc(contract.vendor)}`, `${won(contract.amount)}원`, `${dot(contract.start)} ~ ${dot(contract.end)}`, contractStatus(contract)[0]])}`;

  if (has("만료", "임박", "갱신")) {
    const list = soonContracts();
    return `60일 안에 만료되는 계약은 ${list.length}건입니다.${bullet(list.map((c) => `${esc(c.name)}: ${dot(c.end)}`))}${link("#/contracts", "계약 현황 보기")}`;
  }
  const method = METHODS.find((m) => q.includes(m.slice(0, 2)));
  if (method) return methodAnswer(method);

  if (has("인계인수서", "인수인계서", "인계서", "인수서", "서식", "별지", "결재", "상신")) {
    return `업무를 고르면 예시 내용이 채워집니다.${bullet(["내용을 확인하고 수정합니다.", "‘결재 상신’을 누릅니다.", "인수자와 입회자 확인을 차례로 처리합니다.", "인쇄하거나 PDF로 저장합니다."])}${link("#/handover/form", "인계인수서 열기")}`;
  }
  if (has("남은", "할일", "미완료", "미결", "체크")) {
    const rest = DATA.handovers.flatMap((h) => h.checks.filter((_, i) => !isDone(h, i)).map((c) => `${esc(h.name)}: ${esc(c.text)}`));
    return rest.length ? `남은 확인사항은 ${rest.length}건입니다.${bullet(rest.slice(0, 5))}${rest.length > 5 ? `이 밖에 ${rest.length - 5}건이 더 있습니다. ` : ""}${link("#/apps/checklist", "체크리스트 열기")}` : "남은 확인사항이 없습니다.";
  }

  const topics = { 1: ["구매"], 2: ["급여", "보험", "연말정산"], 3: ["차량", "자산", "비품"], 4: ["기록물", "직인", "보존"], 5: ["시설", "사무실", "출입카드"] };
  const item = DATA.handovers.find((h) => q.includes(h.name.replace(/\s+/g, "")) || has(...(topics[h.id] || [])));
  if (item) return `<strong>${esc(item.name)}</strong>${bullet([`진행률 ${percent(item)}%, ${handoverStatus(item)[0]}`, `완료 예정일 ${dot(item.due)}`, `현안: ${esc(item.form.issue)}`])}${link(`#/handover/form/${item.id}`, "인계인수서 보기")}`;

  if (has("문서", "검색", "일괄", "바꾸", "수정")) return `문서 도구에서 단어를 찾아 미리 본 뒤 한 번에 바꿀 수 있습니다. ${link("#/apps/docs", "문서 도구 열기")}`;
  if (has("계약", "합계", "금액", "얼마")) {
    return `공개 계약은 ${DATA.contracts.length}건, 합계 ${eok(sum(DATA.contracts))}억 원입니다.${bullet(METHODS.map((m) => { const l = DATA.contracts.filter((c) => c.method === m); return `${m}: ${l.length}건, ${eok(sum(l))}억 원`; }))}${link("#/contracts", "계약 현황 보기")}`;
  }
  if (has("인수인계", "진행", "현황", "상황")) return `전체 진행률은 ${totalPercent()}%입니다.${bullet(DATA.handovers.map((h) => `${esc(h.name)}: ${percent(h)}%`))}${link("#/handover", "인수인계 보기")}`;
  if (has("미니앱", "도구", "퀵", "quick")) return `미니앱은 4종입니다. ${link("#/apps", "미니앱 보기")}`;
  if (has("안녕", "반가")) return "안녕하세요. 인수인계, 계약, 인계인수서에 대해 물어보세요.";
  return "준비된 답변이 없는 질문입니다. 이 도우미는 인수인계, 계약, 인계인수서, 문서 도구에 관한 질문에만 답합니다. 아래 추천 질문을 눌러 보세요.";
}

const chat = $("#chat"), log = $("#chatLog"), openBtn = $("#chatOpen");
function say(html, me) {
  const el = document.createElement("div");
  el.className = me ? "msg me" : "msg";
  el.innerHTML = html;
  log.append(el);
  if (me) log.scrollTop = log.scrollHeight;
  else log.scrollTop = el.offsetTop - log.offsetTop - 60;
}
function ask(text) {
  say(esc(text), true);
  say(answer(text));
}
function toggleChat(open) {
  chat.hidden = !open;
  openBtn.hidden = open;
  openBtn.setAttribute("aria-expanded", String(open));
  if (open && !log.children.length) say("안녕하세요. 인수인계와 계약 현황을 안내합니다. 아래 추천 질문을 누르거나 직접 물어보세요.");
  (open ? $("#chatInput") : openBtn).focus();
}
$("#chips").innerHTML = CHIPS.map((c) => `<button type="button">${c}</button>`).join("");
$("#chips").onclick = (e) => { if (e.target.matches("button")) ask(e.target.textContent); };
$("#chatForm").onsubmit = (e) => {
  e.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  ask(text);
};
openBtn.onclick = () => toggleChat(true);
$("#chatClose").onclick = () => toggleChat(false);
chat.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.isComposing) toggleChat(false); });
// 좁은 화면에서는 도우미가 전체를 덮으므로 답변의 링크를 누르면 닫는다.
log.addEventListener("click", (e) => {
  if (e.target.matches("a") && window.matchMedia("(max-width: 820px)").matches) toggleChat(false);
});

route(true);
