export const istDate = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(d) : "—");
export const istDateTime = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d) : "—";
export const telHref = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length >= 10 ? `tel:+91${d.slice(-10)}` : null;
};
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Customer";
