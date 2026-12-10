(() => {
  "use strict";

  const BADGES = [
    "Scope Creep", "CSS Boss Fight", "2 AM Epiphany", "Dependency Hell", "Shiny New Framework", "Day Job Ate It",
    "Auth Rabbit Hole", "Perfectionism Spiral", "Naming Things", "Missing Co-Founder", "Deploy Dread", "Market Got There First",
  ];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const STEP_LABELS = ["Saturday morning", "Saturday night", "Sunday"];
  const LOADING_LINES = [
    "Reading the commit history…",
    "Dusting off the README…",
    "Consulting the night shift…",
    "Measuring the scope creep…",
    "Drafting your revival weekend…",
    "Engraving the plaque…",
  ];
  const PAGE = 24;

  // Static, trusted SVG icons.
  const ICON = {
    clock: '<svg class="clock" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.2 1.6M4.5 5.5 7 3.2M19.5 5.5 17 3.2M7 20.5l-1.2 1.3M17 20.5l1.2 1.3"/></svg>',
    share: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    moon: '<svg width="56" height="56" viewBox="0 0 32 32" aria-hidden="true"><path d="M20.5 4.5a12 12 0 1 0 7 19.8A10 10 0 0 1 20.5 4.5Z" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M22 9h5l-5 5h5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const grid = $("#grid");
  const chips = $("#chips");
  const moreBtn = $("#more");
  const form = $("#checkin");
  const dialog = $("#detail");
  const dialogBody = $("#detail-body");
  const toastEl = $("#toast");

  const state = {
    items: [],
    badge: null,
    offset: 0,
    hasMore: false,
    stats: { totalProjects: 0, totalVotes: 0, badges: Object.fromEntries(BADGES.map((b) => [b, 0])) },
    pendingVotes: new Map(),
    loadToken: 0,
  };

  /** Tiny DOM builder: user content always goes through textContent. */
  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v; // only used with trusted ICON constants
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const tone = (badge) => String(Math.max(0, BADGES.indexOf(badge)) % 4);
  const pad = (n) => String(n).padStart(3, "0");
  const fmt = (n) => new Intl.NumberFormat("en-US").format(n);

  function gauge(score, size = 44) {
    const r = size / 2 - 4;
    const c = 2 * Math.PI * r;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "gauge");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.setAttribute("aria-hidden", "true");
    const mk = (cls, extra = {}) => {
      const el = document.createElementNS(ns, "circle");
      el.setAttribute("class", cls);
      el.setAttribute("cx", size / 2);
      el.setAttribute("cy", size / 2);
      el.setAttribute("r", r);
      for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v);
      return el;
    };
    const val = mk("val", { "stroke-dasharray": c, "stroke-dashoffset": c });
    svg.append(mk("track"), val);
    requestAnimationFrame(() => requestAnimationFrame(() => val.setAttribute("stroke-dashoffset", c * (1 - score / 100))));
    return svg;
  }

  function metaLine(p) {
    const parts = [];
    parts.push(p.builderName ? `by ${p.builderName}` : "by an anonymous builder");
    parts.push(p.snoozedMonth ? `snoozed ${MONTHS[p.snoozedMonth - 1]} '26` : "snoozed in '26");
    if (p.stack) parts.push(p.stack);
    return h("p", { class: "meta mono" }, parts.map((t) => h("span", {}, t)));
  }

  function voteButton(p) {
    const btn = h(
      "button",
      {
        class: "vote",
        type: "button",
        "aria-pressed": String(!!p.hasVoted),
        "data-vote": p.id,
        "aria-label": `${p.hasVoted ? "Remove your wake-up vote for" : "Vote to wake up"} ${p.title} in 2027`,
        onclick: () => toggleVote(p.id),
      },
      h("span", { html: ICON.clock, style: "display:contents" }),
      h("span", { class: "vlabel" }, "Wake up in '27"),
      h("span", { class: "vcount" }, fmt(p.votes)),
    );
    return btn;
  }

  function shareUrl(p) {
    const u = new URL(location.href);
    u.search = `?p=${p.id}`;
    u.hash = "";
    return u.toString();
  }

  async function share(p) {
    const url = shareUrl(p);
    const text = `${p.title} is resting in the SnoozeRepo '26 Hall of Snoozed Side Projects. Help it wake up in 2027.`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: `SnoozeRepo '26 · ${p.title}`, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast("Link copied. Go rally some wake-up votes.");
    } catch (err) {
      if (err && err.name === "AbortError") return;
      toast("Couldn't copy the link automatically.", true);
    }
  }

  function card(p, i) {
    const featured = i === 0 && !state.badge && state.items.length >= 3 && p.votes > 0;
    return h(
      "article",
      { class: `card${featured ? " featured" : ""}`, style: `--i:${i % PAGE}`, "data-id": p.id },
      h(
        "div",
        { class: "card-top" },
        h("span", { class: "stamp", "data-tone": tone(p.badge) }, p.badge),
        h("span", { class: "placard-no mono" }, featured ? h("span", { class: "crown" }, "Most likely to wake · ") : null, `No. ${pad(p.id)}`),
      ),
      h("h3", { class: "card-title" }, h("button", { type: "button", onclick: () => openDetail(p.id) }, p.title)),
      metaLine(p),
      h("p", { class: "tribute" }, p.tribute),
      h("p", { class: "tip" }, h("b", {}, "MVP"), h("span", {}, p.revivalTip)),
      h(
        "div",
        { class: "card-foot" },
        h(
          "div",
          { class: "score", title: "Revival Score: how ready this project is to wake up" },
          gauge(p.revivalScore),
          h("div", { class: "score-text" }, h("b", {}, p.revivalScore), h("span", {}, "Revival")),
        ),
        h(
          "div",
          { class: "actions" },
          h("button", { class: "icon-btn", type: "button", "aria-label": `Copy share link for ${p.title}`, title: "Copy share link", html: ICON.share, onclick: () => share(p) }),
          voteButton(p),
        ),
      ),
    );
  }

  function emptyState() {
    const filtered = !!state.badge;
    return h(
      "div",
      { class: "empty-state" },
      h("span", { html: ICON.moon }),
      h("h3", {}, filtered ? `No "${state.badge}" projects yet` : "The Hall is quiet tonight"),
      h(
        "p",
        {},
        filtered
          ? "Nobody has been stamped with this badge so far. Maybe your project is the one."
          : "No projects have checked in yet. Be the first builder to give a 2026 side project the rest it deserves.",
      ),
      h(
        "button",
        {
          class: "btn-ghost",
          type: "button",
          onclick: () => {
            if (filtered) return setBadge(null);
            form.scrollIntoView({ behavior: "smooth", block: "start" });
            form.querySelector("input[name=title]").focus({ preventScroll: true });
          },
        },
        filtered ? "Show every badge" : "Check in the first project",
      ),
    );
  }

  function renderGrid() {
    grid.setAttribute("aria-busy", "false");
    grid.replaceChildren(...(state.items.length ? state.items.map(card) : [emptyState()]));
    moreBtn.hidden = !state.hasMore;
  }

  function renderSkeletons(n = 6) {
    grid.setAttribute("aria-busy", "true");
    const tpl = $("#tpl-skeleton");
    grid.replaceChildren(...Array.from({ length: n }, () => tpl.content.cloneNode(true)));
  }

  function renderChips() {
    const { badges, totalProjects } = state.stats;
    const sorted = [...BADGES].sort((a, b) => (badges[b] || 0) - (badges[a] || 0));
    const chip = (label, value, n) =>
      h(
        "button",
        {
          class: `chip${value && !n ? " empty" : ""}`,
          type: "button",
          role: "listitem",
          "aria-pressed": String(state.badge === value),
          onclick: () => setBadge(value),
        },
        label,
        h("span", { class: "n" }, fmt(n || 0)),
      );
    chips.replaceChildren(chip("All snoozes", null, totalProjects), ...sorted.map((b) => chip(b, b, badges[b])));
  }

  function renderStats() {
    const { totalProjects, totalVotes, badges } = state.stats;
    $("#stat-projects").textContent = fmt(totalProjects);
    $("#stat-votes").textContent = fmt(totalVotes);
    const top = Object.entries(badges).sort((a, b) => b[1] - a[1])[0];
    $("#stat-badge").textContent = top && top[1] > 0 ? top[0] : "To be decided";
    $("#ticket-no").textContent = `No. ${pad(totalProjects + 1)}`;
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: { Accept: "application/json", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...opts.headers },
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function load({ append = false } = {}) {
    const token = ++state.loadToken;
    if (!append) renderSkeletons();
    moreBtn.disabled = true;
    const params = new URLSearchParams({ limit: String(PAGE), offset: String(append ? state.offset : 0) });
    if (state.badge) params.set("badge", state.badge);
    try {
      const data = await api(`/api/projects?${params}`);
      if (token !== state.loadToken) return;
      state.items = append ? dedupe([...state.items, ...data.items]) : data.items;
      state.hasMore = data.hasMore;
      state.offset = data.nextOffset ?? state.items.length;
      if (data.stats) {
        state.stats = data.stats;
        renderStats();
        renderChips();
      }
      renderGrid();
    } catch (err) {
      if (token !== state.loadToken) return;
      grid.setAttribute("aria-busy", "false");
      grid.replaceChildren(
        h("div", { class: "empty-state" },
          h("h3", {}, "The archive is stuck"),
          h("p", {}, "We couldn't reach the Hall just now. Check your connection and try again."),
          h("button", { class: "btn-ghost", type: "button", onclick: () => load() }, "Try again")),
      );
    } finally {
      moreBtn.disabled = false;
    }
  }

  const dedupe = (list) => [...new Map(list.map((p) => [p.id, p])).values()];

  function setBadge(badge) {
    if (state.badge === badge) badge = null;
    state.badge = badge;
    renderChips();
    load();
  }

  // ---------- Voting (optimistic) ----------
  function findProject(id) {
    return state.items.find((p) => p.id === id) || (state.detail && state.detail.id === id ? state.detail : null);
  }

  function paintVote(id, project) {
    document.querySelectorAll(`[data-vote="${id}"]`).forEach((btn) => {
      btn.setAttribute("aria-pressed", String(project.hasVoted));
      btn.setAttribute("aria-label", `${project.hasVoted ? "Remove your wake-up vote for" : "Vote to wake up"} ${project.title} in 2027`);
      const count = btn.querySelector(".vcount");
      count.textContent = fmt(project.votes);
      count.classList.remove("bump");
      void count.offsetWidth;
      count.classList.add("bump");
    });
  }

  function applyVote(id, hasVoted, votes) {
    for (const p of [state.items.find((x) => x.id === id), state.detail && state.detail.id === id ? state.detail : null]) {
      if (!p) continue;
      p.hasVoted = hasVoted;
      p.votes = votes;
    }
  }

  async function toggleVote(id) {
    const p = findProject(id);
    if (!p) return;
    const prev = { hasVoted: p.hasVoted, votes: p.votes, total: state.stats.totalVotes };
    const next = !p.hasVoted;

    // Optimistic update: respond instantly, reconcile with the server after.
    applyVote(id, next, Math.max(0, p.votes + (next ? 1 : -1)));
    state.stats.totalVotes = Math.max(0, state.stats.totalVotes + (next ? 1 : -1));
    renderStats();
    paintVote(id, p);
    if (next) {
      document.querySelectorAll(`[data-vote="${id}"]`).forEach((b) => {
        b.classList.remove("ring");
        void b.offsetWidth;
        b.classList.add("ring");
      });
    }

    // Serialize requests per project so rapid clicks resolve in order.
    const chain = (state.pendingVotes.get(id) || Promise.resolve()).then(async () => {
      try {
        const res = await api(`/api/projects/${id}/vote`, { method: next ? "POST" : "DELETE" });
        const latest = findProject(id);
        // Only reconcile if the user hasn't toggled again since.
        if (latest && latest.hasVoted === res.hasVoted) {
          applyVote(id, res.hasVoted, res.votes);
          paintVote(id, latest);
        }
      } catch (err) {
        applyVote(id, prev.hasVoted, prev.votes);
        state.stats.totalVotes = prev.total;
        renderStats();
        const latest = findProject(id);
        if (latest) paintVote(id, latest);
        toast(err.status === 429 ? err.message : "That vote didn't stick. Please try again.", true);
      }
    });
    state.pendingVotes.set(id, chain);
  }

  // ---------- Detail / reveal dialog ----------
  function detailView(p, { reveal = false } = {}) {
    const close = h("button", { class: "icon-btn close", type: "button", "aria-label": "Close", html: ICON.close, onclick: () => dialog.close() });
    const scoreBox = h("div", { class: "big-score" }, gauge(p.revivalScore, 96), h("b", {}, p.revivalScore), h("span", {}, "Revival score"));
    return [
      close,
      reveal ? h("p", { class: "reveal-kicker mono" }, `Checked in as No. ${pad(p.id)} · the curator has spoken`) : null,
      h(
        "div",
        { class: "detail-grid" },
        h(
          "div",
          {},
          h("span", { class: "stamp", "data-tone": tone(p.badge) }, p.badge),
          h("h2", { id: "detail-title" }, p.title),
          metaLine(p),
          h("p", { class: "tribute" }, p.tribute),
        ),
        scoreBox,
      ),
      h("p", { class: "section-label" }, "2027 Revival Blueprint"),
      h("p", { class: "tip" }, h("b", {}, "MVP"), h("span", {}, p.revivalTip)),
      h("ol", { class: "blueprint", style: "margin-top:.6rem" },
        (p.blueprint || []).map((step, i) => h("li", {}, h("b", {}, STEP_LABELS[i] || `Step ${i + 1}`), h("span", {}, step)))),
      h("p", { class: "section-label" }, "From the builder"),
      h("div", { class: "origin" },
        h("div", {}, h("h4", {}, "What it does"), h("p", {}, p.description)),
        h("div", {}, h("h4", {}, "Why it got snoozed"), h("p", {}, p.snoozeReason))),
      h(
        "div",
        { class: "detail-foot" },
        h("span", { class: "curated mono" }, p.aiCurated ? "Curated by Claude via Netlify AI Gateway" : "Curated by the backup night clerk"),
        h("div", { class: "actions" },
          h("button", { class: "btn-ghost", type: "button", onclick: () => share(p) }, "Copy share link"),
          voteButton(p)),
      ),
    ];
  }

  function showDialog(p, opts) {
    state.detail = state.items.find((x) => x.id === p.id) || p;
    dialogBody.replaceChildren(...detailView(state.detail, opts).filter(Boolean));
    if (!dialog.open) dialog.showModal();
    const u = new URL(location.href);
    u.searchParams.set("p", p.id);
    history.replaceState(null, "", u);
  }

  async function openDetail(id) {
    const local = state.items.find((p) => p.id === id);
    if (local) return showDialog(local);
    try {
      const { item } = await api(`/api/projects/${id}`);
      showDialog(item);
    } catch {
      toast("That project couldn't be found in the Hall.", true);
      clearParam();
    }
  }

  function clearParam() {
    const u = new URL(location.href);
    u.searchParams.delete("p");
    history.replaceState(null, "", u);
  }

  dialog.addEventListener("close", () => { state.detail = null; clearParam(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  // ---------- Submission ----------
  const submitBtn = form.querySelector("button[type=submit]");
  let loadingTimer = null;

  function setLoading(on) {
    submitBtn.disabled = on;
    submitBtn.classList.toggle("loading", on);
    submitBtn.setAttribute("aria-busy", String(on));
    clearInterval(loadingTimer);
    if (on) {
      let i = 0;
      const line = $("#loading-line");
      line.textContent = LOADING_LINES[0];
      loadingTimer = setInterval(() => { i = (i + 1) % LOADING_LINES.length; line.textContent = LOADING_LINES[i]; }, 1100);
    }
  }

  function showErrors(errors = {}) {
    form.querySelectorAll(".err").forEach((el) => {
      const key = el.dataset.for;
      el.textContent = errors[key] || "";
      const field = el.closest(".field");
      if (field) field.classList.toggle("invalid", !!errors[key]);
    });
  }

  function clientValidate(data) {
    const e = {};
    if (data.title.trim().length < 2) e.title = "Give it a name, even a working title.";
    if (data.description.trim().length < 15) e.description = "Tell us a little more (at least 15 characters).";
    if (data.snoozeReason.trim().length < 5) e.snoozeReason = "What made it hit snooze? A few words will do.";
    return e;
  }

  form.addEventListener("input", (e) => {
    const el = e.target;
    const counter = form.querySelector(`[data-count="${el.name}"]`);
    if (counter) {
      const max = Number(el.getAttribute("maxlength"));
      counter.textContent = `${el.value.length}/${max}`;
      counter.classList.toggle("near", el.value.length > max * 0.9);
    }
    const field = el.closest(".field");
    if (field && field.classList.contains("invalid")) {
      field.classList.remove("invalid");
      const err = field.querySelector(".err");
      if (err) err.textContent = "";
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitBtn.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    const errors = clientValidate(data);
    showErrors(errors);
    if (Object.keys(errors).length) {
      form.querySelector(".field.invalid input, .field.invalid textarea")?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await api("/api/projects", { method: "POST", body: JSON.stringify(data) });
      if (!res.item) { toast("Thanks for checking in."); form.reset(); return; }
      const p = res.item;

      form.reset();
      form.querySelectorAll("[data-count]").forEach((c) => (c.textContent = `0/${c.textContent.split("/")[1]}`));

      state.stats.totalProjects += 1;
      state.stats.badges[p.badge] = (state.stats.badges[p.badge] || 0) + 1;
      renderStats();
      renderChips();
      if (!state.badge || state.badge === p.badge) {
        // New entries have 0 votes, so they sort after voted projects; surface it near the top anyway for this visitor.
        state.items = dedupe([p, ...state.items]);
        renderGrid();
        grid.querySelector(`[data-id="${p.id}"]`)?.classList.add("fresh");
      }
      showDialog(p, { reveal: true });
    } catch (err) {
      if (err.status === 422 && err.data && err.data.fields) showErrors(err.data.fields);
      else showErrors({ form: err.message || "Something went wrong. Please try again." });
    } finally {
      setLoading(false);
    }
  });

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg, bad = false) {
    toastEl.textContent = msg;
    toastEl.classList.toggle("bad", bad);
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
  }

  moreBtn.addEventListener("click", () => load({ append: true }));

  // ---------- Boot ----------
  renderChips();
  load().then(() => {
    const id = Number(new URLSearchParams(location.search).get("p"));
    if (Number.isInteger(id) && id > 0) openDetail(id);
  });
})();
