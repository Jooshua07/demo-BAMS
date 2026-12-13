(() => {
  const timeZone = "Africa/Lusaka";
  const local = new Intl.DateTimeFormat("sv-SE", {timeZone, dateStyle:"short", timeStyle:"short"});
  const dateOnly = new Intl.DateTimeFormat("en-GB", {timeZone:"UTC", day:"numeric", month:"short", year:"numeric"});
  const full = new Intl.DateTimeFormat("en-GB", {timeZone, dateStyle:"full"});
  function localParts(now = new Date()) {
    const parts = Object.fromEntries(local.formatToParts(now).map(part => [part.type,part.value]));
    return {date:parts.year + "-" + parts.month + "-" + parts.day, time:parts.hour + ":" + parts.minute};
  }
  function format(value, fallback = "—") {
    if (!value) return fallback;
    const date = new Date(value);
    if (!Number.isFinite(+date)) return fallback;
    return dateOnly.format(/^\d{4}-\d{2}-\d{2}$/.test(value) ? date : new Date(localParts(date).date));
  }
  function days(due, now = new Date()) {
    if (!due) return null;
    const diff = (Date.parse(due) - Date.parse(localParts(now).date)) / 86400000;
    return Number.isFinite(diff) ? diff : null;
  }
  function expiry(due, now) {
    const remaining = days(due, now);
    if (remaining === null) return "No expiry date";
    if (remaining < 0) return "Overdue";
    if (remaining === 0) return "Due Today";
    return remaining <= 30 ? "Due Soon" : "Valid";
  }
  function relative(due, now) {
    const remaining = days(due, now);
    if (remaining === null) return "No due date";
    if (!remaining) return "Due today";
    const count = Math.abs(remaining);
    const label = count + (count === 1 ? " day" : " days");
    return remaining < 0 ? label + " overdue" : "Due in " + label;
  }
  window.officeDates = {localParts, format, full:now => full.format(now || new Date()), days, expiry, relative};
})();
