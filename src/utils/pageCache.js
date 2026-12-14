// Shared zero-latency in-memory SWR cache across pages (Dashboard, Task Edit, Weekly Meeting, Production)
export const portalCardCache = new Map(); // id -> listing summary
export const meetingSheetCache = new Map(); // sheetName -> listings[]
export const schedulesSheetCache = new Map(); // sheetName -> schedules[]

export function seedPortalCards(listings = []) {
  for (const item of listings) {
    if (item && item.id) {
      portalCardCache.set(String(item.id), item);
    }
  }
}

export function getPortalSnapshot() {
  const obj = {};
  portalCardCache.forEach((v, k) => {
    obj[k] = v;
  });
  return obj;
}
