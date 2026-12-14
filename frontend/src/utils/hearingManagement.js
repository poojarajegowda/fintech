export const hearingStatusLabel = (status, overdue = false) => overdue ? "Overdue" : ({
  SCHEDULED: "Scheduled", COMPLETED: "Completed", ADJOURNED: "Adjourned", CANCELLED: "Cancelled",
}[status] || status || "Unknown");

export const isOverdueHearing = (hearing) => hearing?.status === "SCHEDULED" && new Date(hearing.hearing_datetime) < new Date();

export const dateKeyInTimezone = (value, timezone = "Asia/Kolkata") => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, partValue]));
  return `${values.year}-${values.month}-${values.day}`;
};

export const formatHearingDate = (value, timezone = "Asia/Kolkata", options = {}) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const hasDateParts = ["weekday", "year", "month", "day", "era"].some((key) => Object.hasOwn(options, key));
  return new Intl.DateTimeFormat(undefined, { timeZone: timezone, ...(hasDateParts ? {} : { dateStyle: "medium" }), ...options }).format(date);
};

export const formatHearingTime = (value, timezone = "Asia/Kolkata") => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(date);
};

export const toOrgDateTimeInput = (value, timezone = "Asia/Kolkata") => {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, partValue]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
};

export const fromOrgDateTimeInput = (value, timezone = "Asia/Kolkata") => {
  if (!value) return "";
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
    const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, partValue]));
    guess += target - Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute));
  }
  return new Date(guess).toISOString();
};

export const formatDisplayName = (record) => [record?.assigned_first_name, record?.assigned_last_name].filter(Boolean).join(" ") || record?.assigned_email || "Team member";
