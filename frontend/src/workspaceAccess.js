export const can = (org, key) => org?.role === "owner" ||
  (org?.role === "admin" && org.permissions?.includes(key));
export const billing = org => can(org, "invoices") || can(org, "payments");

export function canOpen(org, path) {
  if (/^\/(quotations|engagements)/.test(path)) return can(org, "quotations");
  if (path === "/invoices") return billing(org) || can(org, "analytics");
  if (path.startsWith("/invoices/")) return /\/(new|edit)$/.test(path) ? can(org, "invoices") : billing(org);
  if (org?.role === "member") {
    return !/^\/(activity|cases\/(new|stages)|clients\/new|(clients|tasks)\/[^/]+\/edit)\/?$/.test(path);
  }
  return true;
}

export const showTab = (org, tab) => {
  if (tab === "Quotations") return can(org, "quotations");
  if (tab === "Invoices") return billing(org);
  return true;
};
