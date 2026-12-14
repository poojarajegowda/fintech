export const caseRequestConfig = (organizationId) => ({
  headers: { "X-Organization-Id": String(organizationId) },
  params: { organization: String(organizationId) },
});

export const caseWorkspaceUrl = (organizationId, path = "") =>
  `/cases${path}?organization=${encodeURIComponent(organizationId)}`;

export const caseDisplayName = (record) =>
  [record?.assigned_first_name, record?.assigned_last_name].filter(Boolean).join(" ") || record?.assigned_employee || "Team member";

export const formatCaseDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

export const formatCaseStatus = (status) => ({
  ACTIVE: "Active", ON_HOLD: "On hold", CLOSED: "Closed", ARCHIVED: "Archived",
}[status] || status || "Unknown");
