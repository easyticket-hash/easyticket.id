const JAKARTA_CITIES = ["jakarta", "bandung", "surabaya", "semarang", "yogyakarta", "jogja", "medan", "palembang", "lampung", "solo", "malang", "bogor", "bekasi", "tangerang"];
const PAPUA_CITIES = ["jayapura", "papua", "sorong", "manokwari", "merauke", "timika"];

export function destinationTimeZone(city: string) {
  const normalized = city.toLocaleLowerCase("id-ID");
  if (PAPUA_CITIES.some((name) => normalized.includes(name))) return "Asia/Jayapura";
  if (JAKARTA_CITIES.some((name) => normalized.includes(name))) return "Asia/Jakarta";
  return "Asia/Makassar";
}

export function localDateInZone(timeZone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
