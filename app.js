// =====================================================================
// WIRED Media & Arts — Command Center
// Firebase-backed static site. Fill in firebaseConfig below with YOUR
// own Firebase project's config (see README.md for step-by-step setup).
// =====================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ----------------- 1. FIREBASE CONFIG (wired-mna-tracker project) -----------------
const firebaseConfig = {
  apiKey: "AIzaSyDFbIZO7azrC1cZPyQry5niWLvwTtYkliU",
  authDomain: "wired-mna-tracker.firebaseapp.com",
  projectId: "wired-mna-tracker",
  storageBucket: "wired-mna-tracker.firebasestorage.app",
  messagingSenderId: "919488993589",
  appId: "1:919488993589:web:1f9516f7fa646bd621147c",
};
// ------------------------------------------------------------------

const statusEl = document.getElementById("connStatus");
let db;
try {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  statusEl.textContent = "connected";
} catch (e) {
  statusEl.textContent = "not connected — check firebaseConfig in app.js";
  console.error(e);
}

// ===================== small helpers =====================
const $ = (sel) => document.querySelector(sel);
const $all = (sel) => Array.from(document.querySelectorAll(sel));
const pad2 = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fromISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const monthKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

function showModal(html, onMount) {
  const backdrop = $("#modalBackdrop");
  const modal = $("#modal");
  // Every modal gets this corner ✕ automatically — clicking outside the
  // modal no longer closes it (accidental clicks were losing in-progress
  // form input), so this is the one always-available way to dismiss.
  modal.innerHTML = `<button type="button" class="modal-x" title="Close">✕</button>${html}`;
  modal.querySelector(".modal-x").addEventListener("click", closeModal);
  backdrop.classList.add("open");
  if (onMount) onMount(modal);
}
function closeModal() {
  $("#modalBackdrop").classList.remove("open");
  $("#modal").innerHTML = "";
}
// Clicking outside the modal (on the dark backdrop) no longer closes it —
// accidental clicks while filling a form were closing it and losing input.
// Use the Cancel/Close button or the ✕ to dismiss instead.

// Styled replacement for the browser's native confirm() box. Uses its own
// standalone overlay (not the shared #modalBackdrop) so it can safely pop up
// on top of an already-open modal (e.g. deleting an event row from inside
// the "edit day" modal) without clobbering that modal's content.
function confirmDialog(message, { okText = "Delete", cancelText = "Cancel", danger = true } = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-backdrop open";
    overlay.style.zIndex = "999";
    overlay.innerHTML = `
      <div class="modal" style="max-width:360px;">
        <p style="margin:0 0 20px; font-size:14px; line-height:1.4;">${message}</p>
        <div class="modal-actions">
          <button class="btn-secondary" id="cdCancel" type="button">${cancelText}</button>
          <button class="btn-primary" id="cdOk" type="button" style="${danger ? "background:#c0392b;" : ""}">${okText}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const cleanup = (result) => { overlay.remove(); resolve(result); };
    overlay.querySelector("#cdCancel").addEventListener("click", () => cleanup(false));
    overlay.querySelector("#cdOk").addEventListener("click", () => cleanup(true));
    overlay.addEventListener("click", (e) => { if (e.target === overlay) cleanup(false); });
  });
}

// ===================== tab navigation =====================
$all(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    $all(".tab-btn").forEach((b) => b.classList.remove("active"));
    $all(".view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    $(`#view-${btn.dataset.view}`).classList.add("active");
  });
});

// ===================== shared settings (cached) =====================
const state = {
  teamRoster: [],
  taskRoles: [],
  segments: [],
  campuses: [],
  seasonStart: "2026-01-04",
  weeks: [],
  events: [],
  monthDoc: { theme: "", verse: "" },
};

function listenSettings() {
  onSnapshot(doc(db, "settings", "teamRoster"), (snap) => {
    state.teamRoster = snap.exists() ? snap.data().names || [] : [];
    renderChipList("teamList", state.teamRoster, "teamRoster", "names");
  });
  onSnapshot(doc(db, "settings", "taskRoles"), (snap) => {
    state.taskRoles = snap.exists() ? snap.data().roles || [] : [];
    renderChipList("roleList", state.taskRoles, "taskRoles", "roles");
  });
  onSnapshot(doc(db, "settings", "segments"), (snap) => {
    state.segments = snap.exists() ? snap.data().names || [] : [];
    renderChipList("segList", state.segments, "segments", "names");
  });
  onSnapshot(doc(db, "settings", "campuses"), (snap) => {
    state.campuses = snap.exists() ? snap.data().names || [] : [];
    renderChipList("campusList", state.campuses, "campuses", "names");
  });
  onSnapshot(doc(db, "settings", "general"), (snap) => {
    state.seasonStart = snap.exists() ? snap.data().seasonStart || state.seasonStart : state.seasonStart;
    $("#seasonStart").value = state.seasonStart;
  });
}

function alphaSort(arr) {
  return [...arr].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function renderChipList(elId, items, settingsDocId, fieldName) {
  const el = document.getElementById(elId);
  el.innerHTML = "";
  alphaSort(items).forEach((item) => {
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.innerHTML = `<span>${item}</span><button title="remove">✕</button>`;
    chip.querySelector("button").addEventListener("click", async () => {
      // Remove by value (not index) since the list is displayed sorted,
      // not in its underlying stored order.
      const next = items.filter((x) => x !== item);
      await setDoc(doc(db, "settings", settingsDocId), { [fieldName]: next }, { merge: true });
    });
    el.appendChild(chip);
  });
}

async function addSettingItem(settingsDocId, fieldName, current, value) {
  if (!value.trim()) return;
  const next = [...current, value.trim()];
  await setDoc(doc(db, "settings", settingsDocId), { [fieldName]: next }, { merge: true });
}

$("#teamForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#teamNameInput");
  await addSettingItem("teamRoster", "names", state.teamRoster, input.value);
  input.value = "";
});
$("#roleForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#roleNameInput");
  await addSettingItem("taskRoles", "roles", state.taskRoles, input.value);
  input.value = "";
});
$("#segForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#segNameInput");
  await addSettingItem("segments", "names", state.segments, input.value);
  input.value = "";
});
$("#campusForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#campusNameInput");
  await addSettingItem("campuses", "names", state.campuses, input.value);
  input.value = "";
});

$("#seasonStart").addEventListener("change", async (e) => {
  await setDoc(doc(db, "settings", "general"), { seasonStart: e.target.value }, { merge: true });
});

function nameOptions(selected) {
  return alphaSort(state.teamRoster).map((n) => `<option value="${n}" ${n === selected ? "selected" : ""}>${n}</option>`).join("");
}
function roleOptions(selected) {
  // Task Roles keep their stored (Settings) order, not alphabetical — that
  // order is what determines the default row sequence for a new week.
  return state.taskRoles.map((r) => `<option value="${r}" ${r === selected ? "selected" : ""}>${r}</option>`).join("");
}
function segmentOptions(selected) {
  return state.segments.map((s) => `<option value="${s}" ${s === selected ? "selected" : ""}>${s}</option>`).join("");
}
function campusOptions(selected) {
  return alphaSort(state.campuses).map((c) => `<option value="${c}" ${c === selected ? "selected" : ""}>${c}</option>`).join("");
}

// ===================== CALENDAR VIEW =====================
let currentMonth = new Date();
currentMonth.setDate(1);

function renderCalendar() {
  $("#calMonthLabel").textContent = currentMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  $("#calTheme").textContent = state.monthDoc.theme || "(no theme set)";
  $("#calVerse").textContent = state.monthDoc.verse || "";

  const grid = $("#calendarGrid");
  grid.innerHTML = "";
  const dows = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  dows.forEach((d) => {
    const cell = document.createElement("div");
    cell.className = "cal-dow";
    cell.textContent = d;
    grid.appendChild(cell);
  });

  const firstOfMonth = new Date(currentMonth);
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7; // 0=Mon
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(gridStart.getDate() - mondayOffset);

  // 5 rows (35 cells) if the month + leading days fit, otherwise 6 rows (42)
  const totalCells = mondayOffset + daysInMonth(currentMonth) <= 35 ? 35 : 42;

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(gridStart);
    d.setDate(d.getDate() + i);
    const iso = toISO(d);
    const outOfMonth = d.getMonth() !== currentMonth.getMonth();
    const cell = document.createElement("div");
    cell.className = "cal-day" + (outOfMonth ? " out-of-month" : "");
    const dayEvents = state.events.filter((e) => e.date === iso);
    const dueItems = prodItems.filter((p) => {
      if (p.status === "Approved" || p.status === "Completed") return false;
      if (!p.airDate) return false;
      const produceBy = toISO(new Date(fromISO(p.airDate).getTime() - (p.leadDays || 0) * 86400000));
      return produceBy === iso;
    });
    cell.innerHTML = `<div class="daynum">${d.getDate()}</div>${dayEvents.map((e) => `<div class="evt">${e.text}</div>`).join("")}${dueItems.map((p) => `<div class="evt prod-due">${p.taskName || "(task)"}${p.assignedTo ? " — " + p.assignedTo : ""}</div>`).join("")}`;
    cell.addEventListener("click", () => openEventModal(iso));
    grid.appendChild(cell);
  }
}
function daysInMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

$("#prevMonth").addEventListener("click", () => { currentMonth.setMonth(currentMonth.getMonth() - 1); loadMonth(); });
$("#nextMonth").addEventListener("click", () => { currentMonth.setMonth(currentMonth.getMonth() + 1); loadMonth(); });

let unsubEvents = null;
function loadMonth() {
  const key = monthKey(currentMonth);
  getDoc(doc(db, "months", key)).then((snap) => {
    state.monthDoc = snap.exists() ? snap.data() : { theme: "", verse: "" };
    renderCalendar();
  });
  if (unsubEvents) unsubEvents();
  // simple approach: listen to all events, filter client-side to the visible range
  unsubEvents = onSnapshot(collection(db, "events"), (snap) => {
    state.events = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderCalendar();
  });
}

$("#editMonthBtn").addEventListener("click", () => {
  showModal(`
    <h2>Edit theme &amp; verse — ${currentMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
    <label>Theme</label>
    <input id="mTheme" value="${state.monthDoc.theme || ""}">
    <label>Verse</label>
    <textarea id="mVerse">${state.monthDoc.verse || ""}</textarea>
    <div class="modal-actions">
      <button class="btn-secondary" id="mCancel" type="button">Cancel</button>
      <button class="btn-primary" id="mSave" type="button">Save</button>
    </div>
  `, (modal) => {
    modal.querySelector("#mCancel").addEventListener("click", closeModal);
    modal.querySelector("#mSave").addEventListener("click", async () => {
      const key = monthKey(currentMonth);
      await setDoc(doc(db, "months", key), {
        theme: modal.querySelector("#mTheme").value,
        verse: modal.querySelector("#mVerse").value,
      });
      closeModal();
      loadMonth();
    });
  });
});

function eventRowHTML(e) {
  return `
    <div class="role-row event-row" data-id="${e.id}" style="grid-template-columns: 1fr auto auto;">
      <input type="text" class="eRowText" value="${(e.text || "").replace(/"/g, "&quot;")}">
      <button type="button" class="btn-secondary eRowSave">Save</button>
      <button type="button" class="eRowDel" title="Delete">✕</button>
    </div>
  `;
}

function openEventModal(iso) {
  // Multiple events can exist on the same day, so this shows them all as
  // editable rows, plus a field to add another — rather than a single
  // edit-or-create form for just one event.
  const dayEvents = state.events.filter((e) => e.date === iso);

  showModal(`
    <h2>${iso}</h2>
    <div id="eventRows">${dayEvents.map(eventRowHTML).join("")}</div>
    <label>Add new event</label>
    <div style="display:flex; gap:6px;">
      <input id="eNewText" placeholder="e.g. Fellowship Night" style="flex:1;">
      <button class="btn-secondary" id="eAddBtn" type="button">Add</button>
    </div>
    <div class="modal-actions">
      <span></span>
      <button class="btn-secondary" id="eCancel" type="button">Close</button>
    </div>
  `, (modal) => {
    function bindRows() {
      modal.querySelectorAll(".event-row").forEach((row) => {
        const id = row.dataset.id;
        const input = row.querySelector(".eRowText");
        row.querySelector(".eRowSave").onclick = async () => {
          const text = input.value.trim();
          if (!text) return;
          await updateDoc(doc(db, "events", id), { text });
        };
        row.querySelector(".eRowDel").onclick = async () => {
          if (!(await confirmDialog("Delete this event?"))) return;
          await deleteDoc(doc(db, "events", id));
          row.remove();
        };
      });
    }
    bindRows();

    modal.querySelector("#eCancel").addEventListener("click", closeModal);
    modal.querySelector("#eAddBtn").addEventListener("click", async () => {
      const input = modal.querySelector("#eNewText");
      const text = input.value.trim();
      if (!text) return;
      const ref = await addDoc(collection(db, "events"), { date: iso, text });
      input.value = "";
      const container = modal.querySelector("#eventRows");
      container.insertAdjacentHTML("beforeend", eventRowHTML({ id: ref.id, text }));
      bindRows();
    });
  });
}
$("#addEventBtn").addEventListener("click", () => openEventModal(toISO(new Date())));

// ===================== WEEKLY ROSTER VIEW =====================
function weekDateDisplay(wk) {
  const start = fromISO(state.seasonStart);
  const d = new Date(start);
  d.setDate(d.getDate() + (wk - 1) * 7);
  return toISO(d);
}

let rosterMonth = new Date();
rosterMonth.setDate(1);
let rosterShowAll = false;

function renderRoster() {
  $("#rosterMonthLabel").textContent = rosterShowAll
    ? "All weeks"
    : rosterMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  $("#rosterShowAllBtn").textContent = rosterShowAll ? "Show by month" : "Show all weeks";
  $("#rosterPrevMonth").style.visibility = rosterShowAll ? "hidden" : "visible";
  $("#rosterNextMonth").style.visibility = rosterShowAll ? "hidden" : "visible";

  const list = $("#rosterList");
  list.innerHTML = "";
  let sorted = [...state.weeks].sort((a, b) => a.wk - b.wk);
  if (!rosterShowAll) {
    sorted = sorted.filter((w) => {
      const d = fromISO(w.date || weekDateDisplay(w.wk));
      return d.getFullYear() === rosterMonth.getFullYear() && d.getMonth() === rosterMonth.getMonth();
    });
  }
  if (sorted.length === 0) {
    list.innerHTML = `<p class="muted">No weeks ${rosterShowAll ? "yet" : "in this month"}.</p>`;
    return;
  }
  sorted.forEach((w) => {
    const card = document.createElement("div");
    card.className = "week-card " + (w.wk % 2 === 1 ? "odd" : "even");
    const dateStr = w.date || weekDateDisplay(w.wk);
    const tasks = w.tasks || [];
    card.innerHTML = `
      <div class="week-head">
        <span>WK ${w.wk}</span><span>${dateStr}</span>
        <div class="week-actions">
          <button data-act="edit">Edit</button>
          <button data-act="del">Delete</button>
        </div>
      </div>
      <div class="seg-block">
        ${(w.segments || []).map((seg) => `
          <div class="seg-title">${seg.segment || "(segment)"}</div>
          <div class="seg-topic">${seg.topic || ""}</div>
        `).join("")}
      </div>
      <div class="seg-block">
        <table class="task-table">
          <thead><tr><th>Task</th><th>Person In-Charge</th><th>Assistant PIC</th></tr></thead>
          <tbody>
            ${tasks.map((t, ti) => `
              <tr><td>${t.role}</td><td>${t.pic || ""}</td><td>${t.assistant || ""}</td></tr>
              ${(t.checklist || []).length ? `
                <tr class="checklist-row"><td colspan="3">
                  <div class="checklist-view">
                    ${t.checklist.map((c, ci) => `
                      <label class="checklist-item ${c.done ? "done" : ""}">
                        <input type="checkbox" data-ti="${ti}" data-ci="${ci}" ${c.done ? "checked" : ""}>
                        ${c.text || "(untitled item)"}
                      </label>
                    `).join("")}
                  </div>
                </td></tr>
              ` : ""}
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
    card.querySelectorAll(".checklist-view input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", async () => {
        const ti = Number(cb.dataset.ti);
        const ci = Number(cb.dataset.ci);
        const newTasks = JSON.parse(JSON.stringify(w.tasks || []));
        newTasks[ti].checklist[ci].done = cb.checked;
        await updateDoc(doc(db, "weeks", w.id), { tasks: newTasks });
      });
    });
    card.querySelector('[data-act="edit"]').addEventListener("click", () => openWeekModal(w));
    card.querySelector('[data-act="del"]').addEventListener("click", async () => {
      if (await confirmDialog(`Delete Week ${w.wk}?`)) await deleteDoc(doc(db, "weeks", w.id));
    });
    list.appendChild(card);
  });
}

function emptyTask(role = "") {
  return { role, pic: "", assistant: "", checklist: [] };
}
function emptyChecklistItem() {
  return { text: "", done: false };
}
function emptySegment() {
  // A segment is just "what's being covered this Sunday" (name + topic).
  // The task roster (who's doing what) is shared across the whole week,
  // not duplicated per segment — see weekTasksHTML / week-level `tasks`.
  return { segment: state.segments[0] || "", topic: "" };
}

function segmentFormHTML(seg, segIdx) {
  return `
    <div class="seg-edit" data-seg="${segIdx}" style="border:1px solid #eee;border-radius:8px;padding:10px;margin-bottom:10px;">
      <label>Segment</label>
      <select class="segSelect">${segmentOptions(seg.segment)}</select>
      <label>Topic</label>
      <input type="text" class="segTopic" value="${(seg.topic || "").replace(/"/g, "&quot;")}">
      <button type="button" class="btn-secondary removeSeg" style="margin-top:8px;color:#c0392b;">Remove segment</button>
    </div>
  `;
}
function taskRowHTML(t, ti, total) {
  const checklist = t.checklist || [];
  return `
    <div class="role-row" data-task="${ti}">
      <select class="taskRole">${roleOptions(t.role)}</select>
      <select class="taskPic"><option value="">—</option>${nameOptions(t.pic)}</select>
      <select class="taskAssist"><option value="">—</option>${nameOptions(t.assistant)}</select>
      <div class="row-btns">
        <button type="button" class="moveTaskUp" ${ti === 0 ? "disabled" : ""} title="Move up">▲</button>
        <button type="button" class="moveTaskDown" ${ti === total - 1 ? "disabled" : ""} title="Move down">▼</button>
        <button type="button" class="delTaskRow" title="Remove">✕</button>
      </div>
    </div>
    <div class="task-checklist-edit" data-task="${ti}">
      <div class="checklist-edit-items">
        ${checklist.map((c, ci) => `
          <div class="checklist-edit-row" data-ci="${ci}">
            <input type="text" class="clItemText" value="${(c.text || "").replace(/"/g, "&quot;")}" placeholder="e.g. Song Lyrics slide">
            <div class="row-btns">
              <button type="button" class="moveChecklistUp" ${ci === 0 ? "disabled" : ""} title="Move up">▲</button>
              <button type="button" class="moveChecklistDown" ${ci === checklist.length - 1 ? "disabled" : ""} title="Move down">▼</button>
              <button type="button" class="delChecklistItem" title="Remove">✕</button>
            </div>
          </div>
        `).join("")}
      </div>
      <button type="button" class="addChecklistItem">+ checklist item</button>
    </div>
  `;
}

function weekTasksHTML(tasks) {
  return `
    <label>Tasks for this Sunday (shared across all segments above)</label>
    <div class="role-row-header">
      <span>Task / Role</span><span>Person In-Charge</span><span>Assistant PIC</span><span></span>
    </div>
    <div id="weekTaskRows">${tasks.map((t, ti) => taskRowHTML(t, ti, tasks.length)).join("")}</div>
    <button type="button" class="btn-secondary" id="addWeekTaskBtn" style="margin-top:4px;">+ Add task row</button>
  `;
}

function openWeekModal(existing) {
  const w = existing ? JSON.parse(JSON.stringify(existing)) : {
    wk: state.weeks.length ? Math.max(...state.weeks.map((x) => x.wk)) + 1 : 1,
    date: "",
    segments: [emptySegment()],
    tasks: state.taskRoles.map((r) => emptyTask(r)),
  };
  if (!w.date) w.date = weekDateDisplay(w.wk);
  if (!w.tasks) w.tasks = state.taskRoles.map((r) => emptyTask(r)); // older docs saved before this change

  showModal(`
    <h2>${existing ? `Edit Week ${w.wk}` : "Add Week"}</h2>
    <label>Week #</label>
    <input type="number" id="wWk" value="${w.wk}" min="1">
    <label>Date</label>
    <input type="date" id="wDate" value="${w.date}">
    <label>Segments covered this Sunday</label>
    <div id="segsContainer">${w.segments.map((s, i) => segmentFormHTML(s, i)).join("")}</div>
    <button type="button" class="btn-secondary" id="addSegBtn">+ Add segment</button>
    <div id="weekTasksContainer">${weekTasksHTML(w.tasks)}</div>
    <div class="modal-actions">
      <button class="btn-secondary" id="wCancel" type="button">Cancel</button>
      <button class="btn-primary" id="wSave" type="button">Save week</button>
    </div>
  `, (modal) => {
    let segments = w.segments;
    let tasks = w.tasks;

    function rebindSegButtons(segEl, segIdx) {
      segEl.querySelector(".removeSeg").onclick = () => {
        syncSegmentsFromDOM();
        segments.splice(segIdx, 1);
        renderSegments();
      };
    }

    function syncSegmentsFromDOM() {
      modal.querySelectorAll(".seg-edit").forEach((segEl, segIdx) => {
        if (!segments[segIdx]) return;
        segments[segIdx].segment = segEl.querySelector(".segSelect").value;
        segments[segIdx].topic = segEl.querySelector(".segTopic").value;
      });
    }

    function renderSegments() {
      const container = modal.querySelector("#segsContainer");
      container.innerHTML = segments.map((s, i) => segmentFormHTML(s, i)).join("");
      container.querySelectorAll(".seg-edit").forEach((segEl, i) => rebindSegButtons(segEl, i));
    }

    function syncTasksFromDOM() {
      modal.querySelectorAll("#weekTaskRows .role-row").forEach((rowEl, ti) => {
        if (!tasks[ti]) return;
        const oldChecklist = tasks[ti].checklist || [];
        tasks[ti] = {
          role: rowEl.querySelector(".taskRole").value,
          pic: rowEl.querySelector(".taskPic").value,
          assistant: rowEl.querySelector(".taskAssist").value,
          checklist: oldChecklist,
        };
        const checklistEl = rowEl.nextElementSibling; // the matching .task-checklist-edit
        if (checklistEl && checklistEl.classList.contains("task-checklist-edit")) {
          checklistEl.querySelectorAll(".checklist-edit-row").forEach((rowEl2, ci) => {
            if (!tasks[ti].checklist[ci]) return;
            tasks[ti].checklist[ci].text = rowEl2.querySelector(".clItemText").value;
          });
        }
      });
    }

    function renderTasks() {
      const rows = modal.querySelector("#weekTaskRows");
      rows.innerHTML = tasks.map((t, ti) => taskRowHTML(t, ti, tasks.length)).join("");
      bindTaskRowButtons();
    }

    function swap(arr, i, j) {
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }

    function bindTaskRowButtons() {
      modal.querySelectorAll("#weekTaskRows .delTaskRow").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const row = e.target.closest(".role-row");
        const ti = Number(row.dataset.task);
        tasks.splice(ti, 1);
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .moveTaskUp").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".role-row").dataset.task);
        if (ti > 0) swap(tasks, ti, ti - 1);
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .moveTaskDown").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".role-row").dataset.task);
        if (ti < tasks.length - 1) swap(tasks, ti, ti + 1);
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .addChecklistItem").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".task-checklist-edit").dataset.task);
        tasks[ti].checklist = tasks[ti].checklist || [];
        tasks[ti].checklist.push(emptyChecklistItem());
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .delChecklistItem").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".task-checklist-edit").dataset.task);
        const ci = Number(e.target.closest(".checklist-edit-row").dataset.ci);
        tasks[ti].checklist.splice(ci, 1);
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .moveChecklistUp").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".task-checklist-edit").dataset.task);
        const ci = Number(e.target.closest(".checklist-edit-row").dataset.ci);
        if (ci > 0) swap(tasks[ti].checklist, ci, ci - 1);
        renderTasks();
      });
      modal.querySelectorAll("#weekTaskRows .moveChecklistDown").forEach((b) => b.onclick = (e) => {
        syncTasksFromDOM();
        const ti = Number(e.target.closest(".task-checklist-edit").dataset.task);
        const ci = Number(e.target.closest(".checklist-edit-row").dataset.ci);
        if (ci < tasks[ti].checklist.length - 1) swap(tasks[ti].checklist, ci, ci + 1);
        renderTasks();
      });
    }

    modal.querySelectorAll(".seg-edit").forEach((segEl, i) => rebindSegButtons(segEl, i));
    bindTaskRowButtons();

    modal.querySelector("#addSegBtn").addEventListener("click", () => {
      syncSegmentsFromDOM();
      segments.push(emptySegment());
      renderSegments();
    });

    modal.querySelector("#addWeekTaskBtn").addEventListener("click", () => {
      syncTasksFromDOM();
      tasks.push(emptyTask());
      renderTasks();
    });

    modal.querySelector("#wCancel").addEventListener("click", closeModal);
    modal.querySelector("#wSave").addEventListener("click", async () => {
      syncSegmentsFromDOM();
      syncTasksFromDOM();
      const payload = {
        wk: Number(modal.querySelector("#wWk").value),
        date: modal.querySelector("#wDate").value,
        segments,
        tasks,
      };
      if (existing) {
        await updateDoc(doc(db, "weeks", existing.id), payload);
      } else {
        await addDoc(collection(db, "weeks"), payload);
      }
      closeModal();
    });
  });
}
$("#addWeekBtn").addEventListener("click", () => openWeekModal(null));
$("#rosterPrevMonth").addEventListener("click", () => {
  rosterMonth.setMonth(rosterMonth.getMonth() - 1);
  renderRoster();
});
$("#rosterNextMonth").addEventListener("click", () => {
  rosterMonth.setMonth(rosterMonth.getMonth() + 1);
  renderRoster();
});
$("#rosterShowAllBtn").addEventListener("click", () => {
  rosterShowAll = !rosterShowAll;
  renderRoster();
});

let rosterMonthAutoSet = false;
function listenRoster() {
  onSnapshot(collection(db, "weeks"), (snap) => {
    state.weeks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // The first time weeks load, jump the month view to wherever your actual
    // weeks are (closest to today) instead of defaulting to today's real
    // calendar month, which is often empty and confusing ("No weeks here").
    if (!rosterMonthAutoSet && state.weeks.length) {
      rosterMonthAutoSet = true;
      const today = new Date();
      const withDates = state.weeks.map((w) => fromISO(w.date || weekDateDisplay(w.wk)));
      const upcoming = withDates.filter((d) => d >= today).sort((a, b) => a - b)[0];
      const closest = upcoming || withDates.sort((a, b) => b - a)[0];
      if (closest) {
        rosterMonth = new Date(closest.getFullYear(), closest.getMonth(), 1);
      }
    }
    renderRoster();
  });
}

// ===================== PRODUCTION SCHEDULE VIEW =====================
const PROD_STATUSES = ["Not Started", "In Progress", "For Review", "For Revision", "Approved", "Completed"];
const PROD_PRIORITIES = ["Low", "Medium", "High"];
let prodItems = [];
function renderProduction() {
  const body = $("#prodBody");
  body.innerHTML = "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  prodItems.forEach((p) => {
    const produceBy = p.airDate ? toISO(new Date(fromISO(p.airDate).getTime() - (p.leadDays || 0) * 86400000)) : "";
    const statusClass = "status-" + (p.status || "Not Started").replace(/\s/g, "-");
    const isDone = p.status === "Approved" || p.status === "Completed";
    let daysLeft = null;
    if (produceBy) {
      daysLeft = Math.round((fromISO(produceBy) - today) / 86400000);
    }
    const dueSoon = !isDone && daysLeft !== null && daysLeft <= 7;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${p.taskName || ""}</td>
      <td>${p.segment || ""}${p.topic ? " — " + p.topic : ""}</td>
      <td>${p.campus || ""}</td>
      <td>${p.assignedTo || ""}</td>
      <td>${p.airDate || ""}</td>
      <td>${p.leadDays ?? ""}</td>
      <td class="${dueSoon ? "deadline-soon" : ""}">${produceBy}${dueSoon ? (daysLeft < 0 ? " (overdue)" : ` (${daysLeft}d left)`) : ""}</td>
      <td>${p.priority || ""}</td>
      <td><span class="status-pill ${statusClass}">${p.status || "Not Started"}</span></td>
      <td>${p.driveLink ? `<a href="${p.driveLink}" target="_blank" rel="noopener">Link</a>` : ""}</td>
      <td>${p.notes || ""}</td>
      <td class="row-actions"><button class="btn-secondary" data-act="edit">Edit</button><button class="btn-secondary danger" data-act="del">Del</button></td>
    `;
    tr.querySelector('[data-act="edit"]').addEventListener("click", () => openProdModal(p));
    tr.querySelector('[data-act="del"]').addEventListener("click", async () => {
      if (await confirmDialog("Delete this item?")) await deleteDoc(doc(db, "production", p.id));
    });
    body.appendChild(tr);
  });
}
function openProdModal(existing) {
  const p = existing || {
    taskName: "", segment: "", topic: "", campus: "", assignedTo: "", airDate: toISO(new Date()),
    leadDays: 7, priority: "Medium", status: "Not Started", driveLink: "", notes: "",
  };
  showModal(`
    <h2>${existing ? "Edit" : "Add"} production item</h2>
    <label>Task name</label>
    <input id="pName" value="${(p.taskName || "").replace(/"/g, "&quot;")}" placeholder="e.g. Weekly service art card">
    <label>Related segment</label>
    <select id="pSeg">${segmentOptions(p.segment)}</select>
    <label>Related event / topic</label>
    <input id="pTopic" value="${(p.topic || "").replace(/"/g, "&quot;")}">
    <label>Assigned campus</label>
    <select id="pCampus"><option value="">—</option>${campusOptions(p.campus)}</select>
    <label>Assigned person</label>
    <input id="pAssigned" value="${(p.assignedTo || "").replace(/"/g, "&quot;")}" placeholder="Type a name">
    <label>Air date (when it's needed)</label>
    <input type="date" id="pAir" value="${p.airDate}">
    <label>Lead time (days before air date)</label>
    <input type="number" id="pLead" value="${p.leadDays}">
    <label>Priority</label>
    <select id="pPriority">
      ${PROD_PRIORITIES.map((s) => `<option ${s === p.priority ? "selected" : ""}>${s}</option>`).join("")}
    </select>
    <label>Status</label>
    <select id="pStatus">
      ${PROD_STATUSES.map((s) => `<option ${s === p.status ? "selected" : ""}>${s}</option>`).join("")}
    </select>
    <label>Google Drive link (output)</label>
    <input id="pDrive" value="${(p.driveLink || "").replace(/"/g, "&quot;")}" placeholder="https://drive.google.com/...">
    <label>Remarks / notes</label>
    <textarea id="pNotes">${p.notes || ""}</textarea>
    <div class="modal-actions">
      <button class="btn-secondary" id="pCancel" type="button">Cancel</button>
      <button class="btn-primary" id="pSave" type="button">Save</button>
    </div>
  `, (modal) => {
    modal.querySelector("#pCancel").addEventListener("click", closeModal);
    modal.querySelector("#pSave").addEventListener("click", async () => {
      const payload = {
        taskName: modal.querySelector("#pName").value,
        segment: modal.querySelector("#pSeg").value,
        topic: modal.querySelector("#pTopic").value,
        campus: modal.querySelector("#pCampus").value,
        assignedTo: modal.querySelector("#pAssigned").value,
        airDate: modal.querySelector("#pAir").value,
        leadDays: Number(modal.querySelector("#pLead").value),
        priority: modal.querySelector("#pPriority").value,
        status: modal.querySelector("#pStatus").value,
        driveLink: modal.querySelector("#pDrive").value,
        notes: modal.querySelector("#pNotes").value,
      };
      if (existing) {
        await updateDoc(doc(db, "production", existing.id), payload);
      } else {
        await addDoc(collection(db, "production"), payload);
      }
      closeModal();
    });
  });
}
$("#addProdBtn").addEventListener("click", () => openProdModal(null));

function listenProduction() {
  onSnapshot(collection(db, "production"), (snap) => {
    prodItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderProduction();
    renderCalendar(); // production deadlines also show up on the Master Calendar
  });
}

// ===================== boot =====================
if (db) {
  listenSettings();
  listenRoster();
  listenProduction();
  loadMonth();
}
