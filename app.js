const STORAGE_KEY = "study-proof-club-state";
const todayIso = new Date().toISOString().slice(0, 10);
const cloudConfig = window.STUDY_PROOF_CONFIG || {};
const hasCloudConfig = Boolean(cloudConfig.supabaseUrl && cloudConfig.supabaseAnonKey && cloudConfig.groupId);
const noteTimers = new Map();

let db = null;
let cloudEnabled = false;
let state = loadState();

const els = {
  activeDate: document.querySelector("#active-date"),
  memberForm: document.querySelector("#member-form"),
  memberName: document.querySelector("#member-name"),
  fineAmount: document.querySelector("#fine-amount"),
  seedDemo: document.querySelector("#seed-demo"),
  proofCount: document.querySelector("#today-proof-count"),
  restCount: document.querySelector("#today-rest-count"),
  fineTotal: document.querySelector("#today-fine-total"),
  restLeader: document.querySelector("#rest-leader"),
  memberCount: document.querySelector("#member-count"),
  monthLabel: document.querySelector("#month-label"),
  weekLabel: document.querySelector("#week-label"),
  proofList: document.querySelector("#proof-list"),
  restList: document.querySelector("#rest-list"),
  missingList: document.querySelector("#missing-list"),
  board: document.querySelector("#member-board"),
  monthlyList: document.querySelector("#monthly-list"),
  emptyState: document.querySelector("#empty-state"),
  template: document.querySelector("#member-card-template"),
};

els.activeDate.value = state.activeDate || todayIso;
els.fineAmount.value = state.fineAmount;

els.activeDate.addEventListener("change", async () => {
  state.activeDate = els.activeDate.value || todayIso;
  await saveAndRender();
});

els.fineAmount.addEventListener("input", async () => {
  state.fineAmount = Math.max(0, Number(els.fineAmount.value || 0));
  await saveAndRender(false);
});

els.memberForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = els.memberName.value.trim();

  if (!name) return;
  if (state.members.some((member) => member.name === name)) {
    els.memberName.select();
    return;
  }

  if (cloudEnabled) {
    const { error } = await db.from("members").insert({
      group_id: cloudConfig.groupId,
      name,
    });
    if (error) return showError(error.message);
    els.memberName.value = "";
    await loadCloudData();
    render();
    return;
  }

  state.members.push({ id: crypto.randomUUID(), name });
  els.memberName.value = "";
  await saveAndRender();
});

els.seedDemo.addEventListener("click", async () => {
  const demoNames = ["민지", "서준", "하린", "도윤"];
  const existing = new Set(state.members.map((member) => member.name));

  if (cloudEnabled) {
    const rows = demoNames
      .filter((name) => !existing.has(name))
      .map((name) => ({ group_id: cloudConfig.groupId, name }));
    if (!rows.length) return;

    const { error } = await db.from("members").insert(rows);
    if (error) return showError(error.message);
    await loadCloudData();
    render();
    return;
  }

  demoNames.forEach((name) => {
    if (!existing.has(name)) {
      state.members.push({ id: crypto.randomUUID(), name });
    }
  });

  await saveAndRender();
});

init();

async function init() {
  if (hasCloudConfig && window.supabase?.createClient) {
    db = window.supabase.createClient(cloudConfig.supabaseUrl, cloudConfig.supabaseAnonKey);
    cloudEnabled = true;
    await loadCloudData();
  }

  render();
}

function loadState() {
  const fallback = {
    activeDate: todayIso,
    fineAmount: 5000,
    members: [],
    records: {},
  };

  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return fallback;
  }
}

async function saveAndRender(reloadCloud = true) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  if (cloudEnabled && reloadCloud) {
    await loadCloudData();
  }

  render();
}

async function loadCloudData() {
  const month = state.activeDate.slice(0, 7);
  const weekRange = getWeekRange(state.activeDate);
  const monthStart = `${month}-01`;
  const monthEnd = getMonthEnd(month);
  const rangeStart = monthStart < weekRange.start ? monthStart : weekRange.start;
  const rangeEnd = monthEnd > weekRange.end ? monthEnd : weekRange.end;

  const { data: members, error: membersError } = await db
    .from("members")
    .select("id, name")
    .eq("group_id", cloudConfig.groupId)
    .order("created_at", { ascending: true });

  if (membersError) return showError(membersError.message);

  const { data: records, error: recordsError } = await db
    .from("records")
    .select("member_id, record_date, status, note, photo_url")
    .eq("group_id", cloudConfig.groupId)
    .gte("record_date", rangeStart)
    .lte("record_date", rangeEnd);

  if (recordsError) return showError(recordsError.message);

  state.members = members || [];
  state.records = {};

  (records || []).forEach((record) => {
    state.records[record.record_date] ??= {};
    state.records[record.record_date][record.member_id] = {
      status: record.status,
      note: record.note || "",
      photo: record.photo_url || "",
    };
  });
}

function getDayRecord(memberId, date = state.activeDate) {
  state.records[date] ??= {};
  state.records[date][memberId] ??= { status: "missing", note: "", photo: "" };
  return state.records[date][memberId];
}

async function setStatus(memberId, status, patch = {}) {
  const record = getDayRecord(memberId);
  const nextRecord = {
    ...record,
    ...patch,
    status,
  };

  state.records[state.activeDate][memberId] = nextRecord;

  if (cloudEnabled) {
    const { error } = await db.from("records").upsert(
      {
        group_id: cloudConfig.groupId,
        member_id: memberId,
        record_date: state.activeDate,
        status: nextRecord.status,
        note: nextRecord.note || "",
        photo_url: nextRecord.photo || "",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "group_id,member_id,record_date" },
    );

    if (error) return showError(error.message);
  }

  await saveAndRender();
}

async function trySetRest(memberId) {
  const record = getDayRecord(memberId);
  if (record.status === "rest") return;

  const usedDate = getRestDateInWeek(memberId, state.activeDate);
  if (usedDate) {
    alert(`이번 주 휴식은 이미 ${formatShortDate(usedDate)}에 사용했습니다.`);
    return;
  }

  await setStatus(memberId, "rest", { photo: "" });
}

async function removeMember(memberId) {
  if (cloudEnabled) {
    const { error } = await db
      .from("members")
      .delete()
      .eq("group_id", cloudConfig.groupId)
      .eq("id", memberId);
    if (error) return showError(error.message);
    await loadCloudData();
    render();
    return;
  }

  state.members = state.members.filter((member) => member.id !== memberId);
  Object.values(state.records).forEach((day) => {
    delete day[memberId];
  });
  await saveAndRender();
}

function render() {
  const activeMonth = state.activeDate.slice(0, 7);
  const weekRange = getWeekRange(state.activeDate);
  const dayRecords = state.records[state.activeDate] || {};
  const monthlyStats = getMonthlyStats(activeMonth);
  const proofMembers = getMembersByStatus(dayRecords, "proof");
  const restMembers = getMembersByStatus(dayRecords, "rest");
  const missingMembers = state.members.filter((member) => {
    const status = dayRecords[member.id]?.status || "missing";
    return status === "missing";
  });
  const leaders = getRestLeaders(monthlyStats);

  els.proofCount.textContent = `${proofMembers.length}명`;
  els.restCount.textContent = `${restMembers.length}명`;
  els.fineTotal.textContent = formatWon(missingMembers.length * state.fineAmount);
  els.restLeader.textContent = leaders.length ? leaders.map((leader) => leader.name).join(", ") : "-";
  els.memberCount.textContent = `${state.members.length}명`;
  els.monthLabel.textContent = activeMonth.replace("-", ".");
  els.weekLabel.textContent = `${formatShortDate(weekRange.start)} - ${formatShortDate(weekRange.end)} 휴식 1회 제한`;
  els.emptyState.hidden = state.members.length > 0;

  renderStatusList(els.proofList, proofMembers, "인증한 사람이 없습니다.");
  renderStatusList(els.restList, restMembers, "휴식 중인 사람이 없습니다.");
  renderStatusList(els.missingList, missingMembers, "모두 인증 또는 휴식 완료");
  renderMembers();
  renderMonthly(monthlyStats, leaders);
}

function renderStatusList(list, members, emptyText) {
  list.replaceChildren();

  if (!members.length) {
    const item = document.createElement("li");
    item.className = "muted-item";
    item.textContent = emptyText;
    list.append(item);
    return;
  }

  members.forEach((member) => {
    const item = document.createElement("li");
    item.textContent = member.name;
    list.append(item);
  });
}

function renderMembers() {
  els.board.replaceChildren();

  state.members.forEach((member) => {
    const record = getDayRecord(member.id);
    const card = els.template.content.firstElementChild.cloneNode(true);
    const status = getStatusCopy(record.status);
    const photoSlot = card.querySelector(".photo-slot");
    const preview = card.querySelector(".proof-preview");
    const restButton = card.querySelector(".rest-button");
    const usedRestDate = record.status === "rest" ? "" : getRestDateInWeek(member.id, state.activeDate);

    card.classList.add(`is-${record.status}`);
    card.querySelector(".member-name").textContent = member.name;
    card.querySelector(".member-status").textContent = usedRestDate
      ? `${status} · 이번 주 휴식 사용: ${formatShortDate(usedRestDate)}`
      : status;
    card.querySelector(".study-note").value = record.note || "";

    if (record.photo) {
      preview.src = record.photo;
      photoSlot.classList.add("has-image");
    }

    if (usedRestDate) {
      restButton.disabled = true;
      restButton.title = `이번 주 휴식은 ${formatShortDate(usedRestDate)}에 이미 사용했습니다.`;
    }

    card.querySelector(".remove-member").addEventListener("click", () => removeMember(member.id));
    restButton.addEventListener("click", () => trySetRest(member.id));
    card.querySelector(".clear-button").addEventListener("click", () => setStatus(member.id, "missing", { photo: "", note: "" }));
    card.querySelector(".study-note").addEventListener("input", (event) => {
      getDayRecord(member.id).note = event.target.value;
      scheduleNoteSave(member.id);
    });
    card.querySelector(".proof-input").addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      if (cloudEnabled) {
        const photoUrl = await uploadProofPhoto(member.id, file);
        if (photoUrl) await setStatus(member.id, "proof", { photo: photoUrl });
        return;
      }

      const reader = new FileReader();
      reader.addEventListener("load", async () => {
        await setStatus(member.id, "proof", { photo: reader.result });
      });
      reader.readAsDataURL(file);
    });

    els.board.append(card);
  });
}

function renderMonthly(stats, leaders) {
  els.monthlyList.replaceChildren();
  const leaderIds = new Set(leaders.map((leader) => leader.id));

  if (!state.members.length) {
    els.monthlyList.innerHTML = '<p class="empty-state">정산할 친구가 없습니다.</p>';
    return;
  }

  state.members.forEach((member) => {
    const stat = stats[member.id] || { proof: 0, rest: 0, missing: 0 };
    const row = document.createElement("article");
    row.className = "monthly-row";
    row.innerHTML = `
      <strong>${member.name}</strong>
      <span class="fine">${formatWon(stat.missing * state.fineAmount)}</span>
      <div class="monthly-meta">
        <span class="badge proof">인증 ${stat.proof}일</span>
        <span class="badge rest">휴식 ${stat.rest}일</span>
        <span class="badge missing">미인증 ${stat.missing}일</span>
        ${leaderIds.has(member.id) ? '<span class="badge leader">휴식 최다</span>' : ""}
      </div>
    `;
    els.monthlyList.append(row);
  });
}

function scheduleNoteSave(memberId) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  if (!cloudEnabled) return;

  clearTimeout(noteTimers.get(memberId));
  noteTimers.set(
    memberId,
    setTimeout(() => {
      const record = getDayRecord(memberId);
      setStatus(memberId, record.status, { note: record.note });
    }, 500),
  );
}

async function uploadProofPhoto(memberId, file) {
  const bucket = cloudConfig.photoBucket || "proof-photos";
  const extension = file.name.split(".").pop() || "jpg";
  const path = `${cloudConfig.groupId}/${memberId}/${state.activeDate}-${Date.now()}.${extension}`;
  const { error } = await db.storage.from(bucket).upload(path, file, { upsert: true });

  if (error) {
    showError(error.message);
    return "";
  }

  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

function getMembersByStatus(records, targetStatus) {
  return state.members.filter((member) => records[member.id]?.status === targetStatus);
}

function getMonthlyStats(month) {
  const stats = Object.fromEntries(
    state.members.map((member) => [member.id, { proof: 0, rest: 0, missing: 0 }]),
  );

  Object.entries(state.records)
    .filter(([date]) => date.startsWith(month))
    .forEach(([, records]) => {
      state.members.forEach((member) => {
        const status = records[member.id]?.status || "missing";
        stats[member.id][status] += 1;
      });
    });

  return stats;
}

function getRestLeaders(stats) {
  const maxRest = Math.max(0, ...Object.values(stats).map((stat) => stat.rest));
  if (!maxRest) return [];

  return state.members.filter((member) => stats[member.id]?.rest === maxRest);
}

function getRestDateInWeek(memberId, date) {
  const weekRange = getWeekRange(date);

  return Object.entries(state.records).find(([recordDate, records]) => {
    return (
      recordDate !== date &&
      recordDate >= weekRange.start &&
      recordDate <= weekRange.end &&
      records[memberId]?.status === "rest"
    );
  })?.[0];
}

function getWeekRange(date) {
  const target = parseLocalDate(date);
  const day = target.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(target);
  start.setDate(target.getDate() + mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  return {
    start: toIsoDate(start),
    end: toIsoDate(end),
  };
}

function getMonthEnd(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return toIsoDate(new Date(year, monthNumber, 0));
}

function parseLocalDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getStatusCopy(status) {
  const statusMap = {
    proof: "인증 완료",
    rest: "휴식 중",
    missing: "미인증 - 벌금 대상",
  };
  return statusMap[status] || statusMap.missing;
}

function formatShortDate(date) {
  return date.slice(5).replace("-", ".");
}

function formatWon(amount) {
  return new Intl.NumberFormat("ko-KR", {
    style: "currency",
    currency: "KRW",
    maximumFractionDigits: 0,
  }).format(amount);
}

function showError(message) {
  alert(`처리 중 문제가 생겼습니다: ${message}`);
}
