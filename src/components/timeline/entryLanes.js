// Lanes for overlapping Entries. A multiple-choice Dimension lets Entries
// overlap in time; each is drawn in its own lane across the time axis, side by
// side (edit-entry flow, "Multiple-choice Dimensions"), so each can be seen and
// clicked wherever it is. Entries that overlap nothing keep the whole row (or
// column), exactly as on a single-choice Dimension. Pure: no DOM.

// Entries that touch (one ends where the next starts) do not overlap.
const overlaps = (a, b) =>
  a.startOffsetMins < b.endOffsetMins && b.startOffsetMins < a.endOffsetMins;

// -> Map of entry id -> { lane, laneCount }. Entries that overlap, directly or
// through a chain of others, share one cluster; the cluster has as many lanes
// as the most Entries that are on at once, and each Entry takes the first lane
// that is free when it starts (earlier start first, then the earlier id).
export function assignLanes(entries) {
  const sorted = [...entries].sort((a, b) => a.startOffsetMins - b.startOffsetMins || a.id - b.id);
  const result = new Map();
  let cluster = [];
  let clusterEnd = -Infinity;

  const closeCluster = () => {
    const laneCount = cluster.reduce((count, { lane }) => Math.max(count, lane + 1), 1);
    cluster.forEach(({ entry, lane }) => result.set(entry.id, { lane, laneCount }));
    cluster = [];
  };

  for (const entry of sorted) {
    if (cluster.length > 0 && entry.startOffsetMins >= clusterEnd) {
      closeCluster();
      clusterEnd = -Infinity;
    }
    const taken = new Set(
      cluster.filter((placed) => overlaps(placed.entry, entry)).map((placed) => placed.lane)
    );
    let lane = 0;
    while (taken.has(lane)) {
      lane++;
    }
    cluster.push({ entry, lane });
    clusterEnd = Math.max(clusterEnd, entry.endOffsetMins);
  }
  if (cluster.length > 0) {
    closeCluster();
  }
  return result;
}

// the part of the cross-axis box `crossBox` ({ start, size }) that an Entry's
// lane takes; no lane (or one lane) is the whole box
export function laneBox(crossBox, placement) {
  if (!placement || placement.laneCount <= 1) {
    return crossBox;
  }
  const size = crossBox.size / placement.laneCount;
  return { start: crossBox.start + placement.lane * size, size };
}
