export const clientRequestConfig = (organizationId) => ({
  headers: { "X-Organization-Id": String(organizationId) },
});

export const clientWorkspaceUrl = (organizationId, path = "") =>
  `/clients${path}?organization=${encodeURIComponent(organizationId)}`;

export const formatClientDate = (value, includeTime = false) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, includeTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" });
};
