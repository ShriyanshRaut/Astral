import { useEffect, useMemo, useRef, useState } from "react";
import { moveMission, sortMissions } from "./missionList";

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

export function useMissionOrder(owner, date, tasks, cloud) {
  const key = "astral-order:" + owner + ":";
  const [localSort, setSort] = useState(() => {
    const value = read(key + "sort");
    return ["manual", "priority", "time"].includes(value) ? value : "newest";
  });
  const [orders, setOrders] = useState({});
  const [warning, setWarning] = useState("");
  const [announcement, announce] = useState("");
  const sort=cloud.values.sort ?? localSort;
  const remote=cloud.values["order:"+date];
  const {save:publish,status}=cloud;
  useEffect(()=>{
    if (status!=="Synced" || !publish) return;
    if (!cloud.values.sort) publish("sort",localSort);
    const ids = orders[date] ?? read(key + date);
    if (!remote && Array.isArray(ids) && ids.length && ids.every(id=>typeof id==="string"))
      publish("order:"+date,ids);
  },[status,publish,cloud.values.sort,localSort,remote,orders,date,key]);
  const day = useMemo(() => {
    const ids = remote ?? orders[date] ?? read(key + date);
    return sortMissions(tasks, sort, Array.isArray(ids) ? ids : []);
  }, [tasks, sort, date, orders, key, remote]);

  function save(name, value) {
    try { localStorage.setItem(key + name, JSON.stringify(value)); }
    catch { setWarning("This order is temporary because browser storage is unavailable."); }
  }
  function choose(value) {
    setSort(value);
    save("sort", value);
    cloud.save?.("sort",value);
  }
  function move(matches, id, target, after) {
    const result = moveMission(day, matches, id, target, after);
    if (!result) return;
    setOrders(previous => ({ ...previous, [date]: result.ids }));
    save(date, result.ids);
    cloud.save?.("order:"+date,result.ids);
    choose("manual");
    announce(`Moved to position ${result.to + 1} of ${matches.length}.`);
    return result.to;
  }
  return { day, sort, choose, move, warning, announcement };
}

export function useMissionDrag(view, matches, move) {
  const drag = useRef(null);
  function clearMarker() {
    const current = drag.current;
    if (current?.marker) {
      delete current.marker.dataset.insert;
      current.marker = null;
    }
  }
  function end() {
    clearMarker();
    if (drag.current) delete drag.current.row.dataset.dragging;
    drag.current = null;
  }
  function locate(event) {
    const current = drag.current;
    if (!current || current.view !== view) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rows = event.currentTarget.querySelectorAll("[data-mission]");
    let row, after;
    for (const candidate of rows) {
      const rect = candidate.getBoundingClientRect();
      row = candidate;
      after = event.clientY >= rect.top + rect.height / 2;
      if (!after) break;
    }
    if (!row) return;
    clearMarker();
    if (row === current.row || (after ? row.nextElementSibling : row.previousElementSibling) === current.row) return;
    current.marker = row;
    row.dataset.insert = after ? "after" : "before";
    return { id: current.id, target: row.dataset.mission, after };
  }
  const list = {
    onDragOver: locate,
    onDragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) clearMarker();
    },
    onDrop(event) {
      const drop = locate(event);
      end();
      if (drop) move(drop.id, drop.target, drop.after);
    },
    onDragEnd: end,
  };
  function handle(id) {
    return {
      draggable: true,
      onDragStart(event) {
        const row = event.currentTarget.closest("[data-mission]");
        drag.current = { id, row, view };
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", "Astral mission");
        event.dataTransfer.setDragImage(row, 20, 24);
        row.dataset.dragging = "true";
      },
      onKeyDown(event) {
        if (!["ArrowUp","ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const down = event.key === "ArrowDown";
        const index = matches.findIndex(task => task.id === id);
        const target = matches[index + (down ? 1 : -1)];
        if (target) move(id, target.id, down);
      },
    };
  }
  return { list, handle };
}
