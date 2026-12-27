// Рисунки к урокам: фигура на клетках или график на осях
export default function Fig({ fig }) {
  return fig.poly ? <Poly pts={fig.poly} /> : <Plot kind={fig.plot[0]} k={fig.plot.slice(1)} />;
}

const C = 24;

function Grid({ w, h }) {
  const lines = [];
  for (let x = 0; x <= w; x++) lines.push(<line key={"x" + x} x1={x * C} y1="0" x2={x * C} y2={h * C} />);
  for (let y = 0; y <= h; y++) lines.push(<line key={"y" + y} x1="0" y1={y * C} x2={w * C} y2={y * C} />);
  return <g stroke="#B9C7E2" strokeWidth="1">{lines}</g>;
}

function Poly({ pts }) {
  const w = Math.max(...pts.map((p) => p[0])) + 1, h = Math.max(...pts.map((p) => p[1])) + 1;
  return (
    <svg className="fig" viewBox={`-1 -1 ${w * C + 2} ${h * C + 2}`} role="img" aria-label={`Фигура на клетчатой бумаге, вершины: ${pts.map((p) => p.join(" и ")).join(", ")}`}>
      <Grid w={w} h={h} />
      <polygon points={pts.map(([x, y]) => `${x * C},${(h - y) * C}`).join(" ")} fill="#1F3FB4" fillOpacity=".1" stroke="#1F3FB4" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

const F = {
  line: ([k, b]) => (x) => k * x + b,
  quad: ([a, b, c]) => (x) => a * x * x + b * x + c,
  hyper: ([k]) => (x) => k / x,
};
const R = 5;

function Plot({ kind, k }) {
  const f = F[kind](k);
  const px = (x) => (x + R) * C, py = (y) => (R - y) * C;
  // Гипербола состоит из двух ветвей, остальные графики из одной
  const parts = (kind === "hyper" ? [[-R, -0.1], [0.1, R]] : [[-R, R]]).map(([from, to]) => {
    const pts = [];
    for (let i = 0; i <= 200; i++) {
      const x = from + ((to - from) * i) / 200, y = f(x);
      if (Math.abs(y) <= R + 1) pts.push(`${px(x).toFixed(1)},${py(y).toFixed(1)}`);
    }
    return pts.join(" ");
  });
  const S = 2 * R * C;
  return (
    <svg className="fig" viewBox={`-1 -1 ${S + 2} ${S + 2}`} role="img" aria-label="График функции на координатной плоскости">
      <Grid w={2 * R} h={2 * R} />
      <g stroke="#23262E" strokeWidth="1.8" fill="none">
        <path d={`M0 ${S / 2}H${S - 2}m-7 -4l7 4l-7 4`} />
        <path d={`M${S / 2} ${S}V2m-4 7l4 -7l4 7`} />
      </g>
      <g fontSize="13" fontWeight="700" fill="#23262E">
        <text x={S - 12} y={S / 2 + 17}>x</text>
        <text x={S / 2 - 15} y="13">y</text>
        <text x={px(1) - 4} y={S / 2 + 15}>1</text>
        <text x={S / 2 - 13} y={py(1) + 5}>1</text>
        <text x={S / 2 - 12} y={S / 2 + 15}>0</text>
      </g>
      <svg x="0" y="0" width={S} height={S} overflow="hidden">
        {parts.map((p, i) => <polyline key={i} points={p} fill="none" stroke="#D7263D" strokeWidth="2.8" strokeLinejoin="round" />)}
      </svg>
    </svg>
  );
}
