// A coworker can claim its next stop before finishing the walk to its current one.
export function occupiesSpot(people, spot, side, except) {
  const near = (p) => p && p.distanceTo(spot) < 0.35;
  return people.some((a) => a !== except && a.side === side && (
    near(a.pos) || near(a.path?.at(-1)) ||
    (!a.exiting && (near(a.claim) || (!a.sub && near(a.home))))
  ));
}
