(() => {
  const types = {site:"Site operating expense", other:"Other project expense"};
  const money = value => officeDatabase.money(value / 100);

  function range(mode, from, to, now = new Date()) {
    if (mode === "all") return {label:"All Time"};
    if (mode === "custom") {
      if (!from || !to || from > to) return null;
    } else {
      const [year, localMonth] = officeDates.localParts(now).date.split("-").map(Number);
      const month = localMonth - (mode === "last" ? 2 : 1);
      from = new Date(Date.UTC(year, month, 1)).toISOString().slice(0,10);
      to = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0,10);
    }
    return {from, to, label:officeDates.format(from) + " - " + officeDates.format(to)};
  }

  function filter(rows, period) {
    if (!period) return [];
    return period.from ? rows.filter(row => row.date >= period.from && row.date <= period.to) : rows;
  }

  function total(rows) {
    return rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  }

  function typeName(row) {
    return row.project ? types[row.expenseType] || "Unclassified" : "Office";
  }

  function hasReceipt(row) {
    return officeDatabase.supportingFiles(row).length > 0;
  }

  function totals(rows, projectScope) {
    const projectRows = rows.filter(row => row.project);
    return [
      ["Total recorded expenditure", total(rows)],
      ...(projectScope || projectRows.length ? [
        ["Site operating expenses", total(projectRows.filter(row => row.expenseType === "site"))],
        ["Other project expenses", total(projectRows.filter(row => row.expenseType === "other"))],
        ...(projectRows.some(row => typeName(row) === "Unclassified")
          ? [["Unclassified project expenses", total(projectRows.filter(row => typeName(row) === "Unclassified"))]] : [])
      ] : []),
      ["Without receipts · included in total", total(rows.filter(row => !hasReceipt(row)))]
    ];
  }

  function attach(root, onChange, reportData) {
    root.innerHTML = '<div class="period-controls"><div class="period-controls" role="group" aria-label="Expense period">' +
      '<button type="button" class="tab" data-period="this">This Month</button>' +
      '<button type="button" class="tab" data-period="last">Last Month</button>' +
      '<button type="button" class="tab" data-period="all" aria-pressed="true">All Time</button>' +
      '<button type="button" class="tab" data-period="custom">Custom Dates</button></div>' +
      '<div class="period-controls period-dates" hidden>' +
      '<label>From <input type="date"></label><label>To <input type="date"></label></div>' +
      '<button type="button" class="secondary-button compile-expenses">Compile Report</button></div><p class="detail period-error" role="status"></p>';
    let mode = "all";
    const [from, to] = root.querySelectorAll("input");
    const dates = root.querySelector(".period-dates");
    const message = root.querySelector(".period-error");
    const compile = root.querySelector(".compile-expenses");
    const getPeriod = () => range(mode, from.value, to.value);
    const buttons = [...root.querySelectorAll("[data-period]")];
    const update = () => {
      dates.hidden = mode !== "custom";
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.period === mode));
      const period = getPeriod();
      message.textContent = period ? "" : "Choose a start and end date in order.";
      compile.disabled = !period;
      onChange();
    };
    for (const button of buttons) button.addEventListener("click", () => { mode = button.dataset.period; update(); });
    for (const input of [from, to]) input.addEventListener("change", update);
    compile.addEventListener("click", () => {
      const period = getPeriod();
      if (period) showReport({...reportData(), period});
    });
    return getPeriod;
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function table(rows, areaName) {
    const list = element("table");
    const head = list.createTHead().insertRow();
    for (const title of ["Expense date", "Description", "Area", "Expense type", "Receipt", "Amount"]) {
      const column = element("th", title);
      column.scope = "col";
      head.append(column);
    }
    const body = list.createTBody();
    for (const row of rows) {
      const line = body.insertRow();
      for (const value of [officeDates.format(row.date), row.description, areaName(row), typeName(row), hasReceipt(row) ? "Attached" : "No receipt", officeDatabase.money(row.amount)]) {
        line.insertCell().textContent = value;
      }
    }
    if (!rows.length) {
      const empty = body.insertRow().insertCell();
      empty.colSpan = 6;
      empty.textContent = "No recorded expenses in this period.";
    }
    return list;
  }

  function summary(rows, projectScope) {
    const list = element("dl");
    list.className = "expense-summary";
    for (const [label, value] of totals(rows, projectScope)) {
      const group = element("div");
      group.append(element("dt", label), element("dd", money(value)));
      list.append(group);
    }
    return list;
  }

  function reportFilename(period, projectName, now = new Date()) {
    const date = officeDates.localParts(now).date;
    const dateLabel = period.from && period.to !== period.from ? period.from + " to " + period.to : period.from || date;
    const project = (projectName || "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "");
    return ["Expenditure", dateLabel, project].filter(Boolean).join(" - ");
  }

  function showReport({rows, scope, projectScope, projectName, period, areaName}) {
    const filename = reportFilename(period, projectName);
    const dialog = element("dialog");
    dialog.className = "wide-form expense-report";
    const controls = element("div");
    controls.className = "period-controls";
    const print = element("button", "Print / Save as PDF");
    const close = element("button", "Close");
    for (const button of [print, close]) button.className = "secondary-button";
    controls.append(print, close);
    const report = element("article");
    const ledger = element("div");
    ledger.className = "table-wrap";
    ledger.append(table(rows, areaName));
    const heading = element("h2", "Expenditure Report");
    heading.id = "expense-report-heading";
    dialog.setAttribute("aria-labelledby", heading.id);
    report.append(heading, element("p", scope + " · " + period.label), summary(rows, projectScope), ledger);
    dialog.append(controls, report);
    document.body.append(dialog);
    close.onclick = () => dialog.close();
    print.onclick = () => {
      const preview = window.open("", "_blank", "popup");
      if (!preview) { print.textContent = "Allow pop-ups to print"; return; }
      preview.document.title = filename;
      const style = preview.document.createElement("style");
      style.textContent = "body{font:14px system-ui;margin:24px;color:#142f49}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #ccc;padding:8px}dl{display:flex;flex-wrap:wrap;gap:20px}dd{margin:0;font-weight:700}thead{display:table-header-group}tr{break-inside:avoid}";
      preview.document.head.append(style);
      preview.document.body.append(preview.document.importNode(report, true));
      preview.print();
    };
    dialog.addEventListener("close", () => dialog.remove(), {once:true});
    dialog.showModal();
  }

  window.officeExpensePeriods = {attach, filter, typeName, hasReceipt, total, table, summary};
})();
