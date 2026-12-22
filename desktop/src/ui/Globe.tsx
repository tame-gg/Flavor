import globe from "../globe.webp";

const routes = [
  "M139 189 Q165 89 236 112",
  "M236 112 Q292 -22 406 87",
  "M406 87 Q476 5 548 63",
  "M406 87 Q483 56 504 154",
  "M236 112 Q300 92 328 190",
  "M328 190 Q414 99 504 154",
];

export function Globe() {
  return (
    <svg className="globe" viewBox="0 0 600 244" fill="none" aria-hidden="true">
      <image href={globe} width="600" height="244" />
      {routes.map((d, i) => (
        <g key={d} stroke="white" strokeLinecap="round">
          <path d={d} strokeOpacity=".6" />
          <path d={d} className="signal" pathLength="100" strokeWidth="2" style={{ animationDelay: `${-i * 0.8}s` }} />
        </g>
      ))}
      {[
        [236, 112],
        [406, 87],
        [504, 154],
        [328, 190],
        [548, 63],
        [139, 189],
      ].map(([x, y], i) => (
        <g key={x} fill="white">
          <circle
            className="beacon"
            cx={x}
            cy={y}
            r="7"
            fill="none"
            stroke="white"
            style={{ animationDelay: `${-i * 0.8}s` }}
          />
          <circle cx={x} cy={y} r="9" fillOpacity=".17" stroke="white" strokeOpacity=".55" />
          <circle cx={x} cy={y} r="4" />
        </g>
      ))}
    </svg>
  );
}
