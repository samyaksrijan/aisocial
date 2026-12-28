import type { Fixture, Plan } from "../server/mission";

const nodes: Record<string, { x: number; y: number; name: string }> = {
  W: { x: 91, y: 151, name: "Warehouse" },
  H: { x: 291, y: 116, name: "Hub" },
  N: { x: 502, y: 41, name: "North" },
  E: { x: 502, y: 154, name: "East" },
  S: { x: 502, y: 252, name: "South" },
};
export function MapView({ fixture, plan }: { fixture: Fixture; plan?: Plan }) {
  return (
    <svg
      className="map"
      viewBox="0 0 620 304"
      role="img"
      aria-label="Road network from warehouse to three shelters. Red dashed roads are blocked."
    >
      {fixture.roads.map(({ a, b, open, minutes }) => {
        const from = nodes[a],
          to = nodes[b];
        const x = (from.x + to.x) / 2;
        const direct = a === "W" && b === "N";
        const y = direct ? 42 : (from.y + to.y) / 2;
        const active = plan?.routes.some(
          (r) =>
            r.kits > 0 &&
            r.path.some(
              (node, index) =>
                (node === a && r.path[index + 1] === b) ||
                (node === b && r.path[index + 1] === a),
            ),
        );
        return (
          <g
            key={a + b}
            className={!open ? "blocked" : active ? "active" : "road"}
          >
            {direct ? (
              <path d="M91 151 Q225 -24 502 41" fill="none" />
            ) : (
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
            )}
            <g transform={`translate(${x} ${y})`}>
              <rect
                x={open ? -31 : -56}
                y="-13"
                width={open ? 62 : 112}
                height="26"
                rx="7"
              />
              <text y="5" textAnchor="middle">
                {minutes} min{open ? "" : " · Blocked"}
              </text>
            </g>
          </g>
        );
      })}
      {Object.entries(nodes).map(([id, { x, y, name }]) => {
        const route = plan?.routes.find((r) => r.id === id);
        const source = fixture.reports.find((r) => r.id === id);
        const quantity = source?.message.match(/(\d+) kits/)?.[1];
        return (
          <g
            key={id}
            transform={`translate(${x} ${y})`}
            className={id === "W" ? "warehouse" : "node"}
          >
            <circle r="24" className="halo" />
            <circle r="17" />
            <text y="5" textAnchor="middle" className="letter">
              {id}
            </text>
            <text
              x={source ? 30 : 0}
              y={source ? -3 : 42}
              textAnchor={source ? "start" : "middle"}
            >
              {name}
            </text>
            <text
              className="qty"
              x={source ? 30 : 0}
              y={source ? 16 : 61}
              textAnchor={source ? "start" : "middle"}
            >
              {id === "W"
                ? fixture.stock + " kits"
                : source
                  ? route
                    ? route.kits + " / " + quantity + " kits"
                    : quantity + " requested"
                  : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
