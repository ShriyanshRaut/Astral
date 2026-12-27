export function shortcutAction(event) {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.target?.closest?.("input,textarea,select,[contenteditable]")) return null;
  if (event.key === "?") return "guide";
  if (event.shiftKey) return null;
  return event.key === "/" ? "search" : event.key === "n" ? "compose" : null;
}

export const pageSize = 30;
export function missionPage(items, requestedPage) {
  const pages = Math.max(1,Math.ceil(items.length/pageSize));
  const page = Math.max(1,Math.min(requestedPage,pages));
  const start = (page-1)*pageSize;
  return {page,pages,items:items.slice(start,start+pageSize)};
}
