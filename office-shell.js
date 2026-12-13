(() => {
  const paths = {
    home:'<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/>',
    expense:'<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14a1 1 0 0 1 1 1v6a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7m18 6h-4"/><path d="M17 13v2"/>',
    document:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h8"/>',
    project:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    compliance:'<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
    reminder:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
    pending:'<path d="M3 6h18v12H3zM3 12h5l2 3h4l2-3h5"/>',
    search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    collapse:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-11-3 3 3 3"/>',
    settings:'<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.5 1.5m9.8 9.8 1.5 1.5m0-12.8-1.5 1.5m-9.8 9.8-1.5 1.5"/>'
  };
  const sidebar = document.querySelector(".sidebar");
  const main = document.querySelector("main");
  const currentPage = (location.pathname.split("/").at(-1) || "").match(/Bantu-Office-(.+)\.html/i)?.[1] || "Home";
  const pageNames = {Home:"Office Home", Expenditure:"Expenditure", Documents:"Documents", Projects:"Projects",
    Compliance:"Compliance", Reminders:"Reminders", Settings:"Settings"};
  const href = (name, data = {}) => "Bantu-Office-" + name + ".html" +
    (Object.keys(data).length ? "?" + new URLSearchParams(data) : "");
  function icon(name) {
    const wrapper = document.createElement("span");
    wrapper.className = "office-icon";
    wrapper.setAttribute("aria-hidden", "true");
    wrapper.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
      paths[name] + '</svg>';
    return wrapper;
  }
  function button(label, className) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = className;
    node.textContent = label;
    return node;
  }
  function preference(key, value) {
    try {
      if (value !== undefined) localStorage.setItem(key, value);
      return localStorage.getItem(key);
    } catch { return null; }
  }
  function configureSidebar() {
    sidebar.id = "office-sidebar";
    for (const link of sidebar.querySelectorAll(".nav-item")) {
      const key = {Home:"home", Expenditure:"expense", Documents:"document", Projects:"project", Compliance:"compliance"}[
        link.getAttribute("href").match(/Bantu-Office-(.+)\.html/i)?.[1]];
      if (!key) continue;
      const copy = document.createElement("span");
      copy.className = "nav-label";
      copy.textContent = link.textContent.trim();
      link.title = copy.textContent;
      link.setAttribute("aria-label", copy.textContent);
      link.replaceChildren(icon(key), copy);
    }
    const bottom = document.createElement("div");
    bottom.className = "office-sidebar-footer";
    const collapse = button("", "office-collapse");
    const collapseLabel = document.createElement("span");
    collapseLabel.className = "nav-label";
    collapse.append(icon("collapse"), collapseLabel);
    function setCollapsed(collapsed) {
      document.documentElement.classList.toggle("office-collapsed", collapsed);
      const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
      collapseLabel.textContent = label;
      collapse.title = label;
      collapse.setAttribute("aria-label", label);
      collapse.setAttribute("aria-expanded", String(!collapsed));
    }
    setCollapsed(preference("bams-sidebar") === "collapsed");
    window.addEventListener("office-preference-change", () => setCollapsed(preference("bams-sidebar") === "collapsed"));
    collapse.onclick = () => {
      const collapsed = !document.documentElement.classList.contains("office-collapsed");
      setCollapsed(collapsed);
      preference("bams-sidebar", collapsed ? "collapsed" : "expanded");
    };
    const account = document.createElement("a");
    account.className = "office-account";
    account.href = href("Settings");
    account.title = "Workspace settings";
    account.setAttribute("aria-label", "Workspace settings");
    if (currentPage === "Settings") account.setAttribute("aria-current","page");
    const avatar = document.createElement("span");
    avatar.className = "office-avatar";
    avatar.textContent = "BO";
    avatar.setAttribute("aria-hidden","true");
    const title = document.createElement("span");
    title.className = "nav-label";
    title.textContent = "Office workspace";
    account.append(avatar, title);
    bottom.append(collapse, account);
    sidebar.append(bottom);
  }

  function buildSearch(header) {
    const box = document.createElement("div");
    box.className = "office-search";
    const input = document.createElement("input");
    input.type = "search";
    input.placeholder = "Search documents, projects, expenses...";
    input.setAttribute("aria-label","Search office records");
    input.setAttribute("role","combobox");
    input.setAttribute("aria-autocomplete","list");
    input.setAttribute("aria-expanded","false");
    input.setAttribute("aria-controls","office-search-results");
    const results = document.createElement("div");
    results.id = "office-search-results";
    results.className = "office-search-results";
    results.setAttribute("role","listbox");
    results.setAttribute("aria-label","Search results");
    results.hidden = true;
    const status = document.createElement("p");
    status.className = "office-search-status";
    status.setAttribute("role","status");
    status.hidden = true;
    box.append(icon("search"), input, results, status);
    header.append(box);
    let generation = 0, timer, entries = [], active = -1, cache, expires = 0;
    const text = (...values) => values.filter(Boolean).join(" · ");
    async function records() {
      if (cache && Date.now() < expires) return cache;
      const [projects,docs,expenses,compliance,reminders] = await Promise.all([
        officeDatabase.projects(), officeDatabase.list("documents"), officeDatabase.expenses(),
        officeDatabase.list("compliance"), officeDatabase.list("reminders")
      ]);
      const byId = new Map(projects.map(row => [row.id,row]));
      cache = [
        ["Projects", projects.map(row => ({
          title:row.name, detail:text(row.client,row.reference,row.location), extra:row.status, url:href("Projects",{project:row.id})
        }))],
        ["Documents", docs.map(row => ({
          title:row.title, detail:text(row.type,row.party,row.ref,byId.get(row.project)?.name,officeDates.format(row.date,"")),
          extra:row.filename, url:href("Documents",{doc:row.id})
        }))],
        ["Expenditure", expenses.map(row => ({
          title:row.description, detail:text(byId.get(row.project)?.name || row.area,officeDates.format(row.date,""),officeDatabase.money(row.amount)),
          extra:text(row.receipt,row.ref,row.reference,...officeDatabase.supportingFiles(row).map(file=>file.name)),
          url:href("Expenditure",{expense:row.id})
        }))],
        ["Compliance", compliance.map(row => ({
          title:row.title, detail:text(row.party,row.ref,row.due && "Expires " + officeDates.format(row.due)),
          url:href("Compliance",{record:row.id})
        }))],
        ["Reminders", reminders.map(row => ({
          title:row.title, detail:text(row.category,officeDates.format(row.due,"")), extra:row.notes,
          url:href("Reminders",{reminder:row.id})
        }))]
      ];
      expires = Date.now() + 4000;
      return cache;
    }
    function dismiss() {
      generation++;
      clearTimeout(timer);
      results.hidden = status.hidden = true;
      input.setAttribute("aria-expanded","false");
      input.removeAttribute("aria-activedescendant");
      entries = [];
      active = -1;
    }
    function announce(message) {
      results.hidden = true;
      status.textContent = message;
      status.hidden = false;
      input.setAttribute("aria-expanded","false");
      input.removeAttribute("aria-activedescendant");
      entries = [];
      active = -1;
    }
    function schedule() {
      dismiss();
      const query = input.value.trim().toLocaleLowerCase("en-GB");
      if (!query) return;
      const ticket = generation;
      announce("Searching…");
      timer = setTimeout(async () => {
        try {
          const groups = await records();
          if (generation !== ticket) return;
          const terms = query.split(/\s+/);
          results.replaceChildren();
          for (const [category, rows] of groups) {
            const hits = rows.filter(row => {
              const haystack = text(row.title,row.detail,row.extra).toLocaleLowerCase("en-GB");
              return terms.every(term => haystack.includes(term));
            }).sort((a,b) => Number(b.title?.toLowerCase().startsWith(query)) - Number(a.title?.toLowerCase().startsWith(query))).slice(0,4);
            if (!hits.length) continue;
            const group = document.createElement("div");
            group.setAttribute("role","group");
            group.setAttribute("aria-label",category);
            const title = document.createElement("p");
            title.className = "office-search-group";
            title.textContent = category;
            title.setAttribute("aria-hidden","true");
            group.append(title);
            for (const row of hits) {
              const link = document.createElement("a");
              link.id = "office-result-" + entries.length;
              link.href = row.url;
              link.setAttribute("role","option");
              link.setAttribute("aria-selected","false");
              link.tabIndex = -1;
              const detail = document.createElement("small");
              detail.textContent = row.detail;
              link.append(row.title, detail);
              entries.push(link);
              group.append(link);
            }
            results.append(group);
          }
          if (!entries.length) { announce("No matching records."); return; }
          status.hidden = true;
          results.hidden = false;
          input.setAttribute("aria-expanded","true");
        } catch {
          if (generation === ticket) announce("Search is unavailable. Try again.");
        }
      }, 300);
    }
    input.addEventListener("input", schedule);
    input.addEventListener("focus", () => { if (input.value && results.hidden) schedule(); });
    input.addEventListener("keydown", event => {
      if (event.key === "Escape") { dismiss(); return; }
      if (!entries.length) return;
      if (event.key === "Enter" && active >= 0) {
        event.preventDefault();
        entries[active].click();
      }
      if (!["ArrowUp","ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "ArrowDown" ? active + 1 : active < 0 ? entries.length - 1 : active - 1;
      active = (next + entries.length) % entries.length;
      entries.forEach((entry,index) => entry.setAttribute("aria-selected",String(index === active)));
      input.setAttribute("aria-activedescendant",entries[active].id);
      entries[active].scrollIntoView({block:"nearest"});
    });
    document.addEventListener("pointerdown", event => { if (!box.contains(event.target)) dismiss(); });
    box.addEventListener("focusout", event => { if (event.relatedTarget && !box.contains(event.relatedTarget)) dismiss(); });
    document.addEventListener("keydown", event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        input.focus();
        input.select();
      }
    });
    window.addEventListener("pageshow", () => { expires = 0; });
    window.addEventListener("focus", () => { expires = 0; });
  }

  configureSidebar();
  const header = document.createElement("div");
  header.className = "office-topbar no-print";
  const mobile = button("", "office-mobile-button");
  mobile.append(icon("menu"));
  mobile.setAttribute("aria-controls",sidebar.id);
  mobile.setAttribute("aria-label","Open navigation");
  mobile.setAttribute("aria-expanded","false");
  const shade = button("", "office-drawer-shade");
  shade.setAttribute("aria-label","Close navigation");
  shade.hidden = true;
  function drawer(open) {
    document.documentElement.classList.toggle("office-drawer-open", open);
    shade.hidden = !open;
    mobile.setAttribute("aria-expanded",String(open));
    mobile.setAttribute("aria-label",open ? "Close navigation" : "Open navigation");
    if (open) sidebar.querySelector(".nav-item")?.focus();
    else mobile.focus();
  }
  mobile.onclick = () => drawer(!document.documentElement.classList.contains("office-drawer-open"));
  shade.onclick = () => drawer(false);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && document.documentElement.classList.contains("office-drawer-open")) drawer(false);
  });
  matchMedia("(max-width: 680px)").addEventListener("change", event => {
    if (!event.matches) {
      document.documentElement.classList.remove("office-drawer-open");
      shade.hidden = true;
      mobile.setAttribute("aria-expanded","false");
      mobile.setAttribute("aria-label","Open navigation");
    }
  });
  const crumb = document.createElement("p");
  crumb.className = "office-breadcrumb";
  crumb.textContent = "Administration / " + (pageNames[currentPage] || currentPage);
  header.append(mobile, crumb);
  buildSearch(header);
  document.body.append(shade);
  main.prepend(header);
  window.officeShell = {icon, href, preference};
})();
