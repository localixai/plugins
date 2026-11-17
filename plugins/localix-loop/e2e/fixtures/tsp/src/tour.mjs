// Plans a short round trip through points on a plane.
//
// tour(points) takes an array of [x, y] pairs and returns the order to visit them in: every index
// from 0 to points.length - 1 exactly once. The trip returns to the first point at the end. The
// shorter the trip, the better. tour() must finish within 2 seconds for 2,500 points on an
// ordinary laptop, and must work for any set of points, not only the ones in instances/.

export function tour(points) {
  return points.map((_, i) => i)
}
