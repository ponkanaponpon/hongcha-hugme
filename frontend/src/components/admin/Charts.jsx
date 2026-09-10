/**
 * กราฟเขียนเป็น SVG เองทั้งหมด ไม่พึ่งไลบรารีภายนอก
 * ใช้ viewBox + preserveAspectRatio="none" ไม่ได้ เพราะจะทำให้ตัวหนังสือยืด
 * จึงคำนวณพิกัดจากขนาดคงที่แล้วให้ SVG ย่อขยายตามกรอบด้วย width:100%
 */

const AXIS = "#E2DBD0";
const LINE = "#486851";
const FILL = "rgba(72, 104, 81, 0.14)";

/** จัดรูปตัวเลขให้อ่านง่ายบนแกน เช่น 12000 -> 12k */
function compact(value) {
  if (Math.abs(value) >= 1000) return `${Math.round(value / 100) / 10}k`;
  return String(value);
}

/**
 * กราฟเส้นแนวโน้มยอดขาย
 * points: [{ date, revenue, orderCount }]
 */
export function SalesTrendChart({ points, formatDate, emptyLabel }) {
  const width = 720;
  const height = 240;
  const padding = { top: 16, right: 16, bottom: 32, left: 52 };

  if (!points || points.length === 0) {
    return <p className="text-content-muted text-sm text-center py-12">{emptyLabel}</p>;
  }

  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const maxRevenue = Math.max(...points.map((p) => p.revenue), 1);

  // จุดเดียวจะหารด้วยศูนย์ ให้วางไว้กลางกราฟแทน
  const xFor = (index) =>
    points.length === 1
      ? padding.left + innerWidth / 2
      : padding.left + (index / (points.length - 1)) * innerWidth;
  const yFor = (value) => padding.top + innerHeight - (value / maxRevenue) * innerHeight;

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(p.revenue)}`).join(" ");
  const areaPath = `${linePath} L ${xFor(points.length - 1)} ${padding.top + innerHeight} L ${xFor(0)} ${
    padding.top + innerHeight
  } Z`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1];
  // แสดงป้ายแกน x ไม่เกิน 6 อัน ไม่งั้นทับกันตอนช่วงเวลายาว
  const labelStep = Math.max(1, Math.ceil(points.length / 6));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img">
      {gridLines.map((ratio) => {
        const y = padding.top + innerHeight * (1 - ratio);
        return (
          <g key={ratio}>
            <line x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke={AXIS} strokeWidth="1" />
            <text x={padding.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#767069">
              {compact(Math.round(maxRevenue * ratio))}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill={FILL} />
      <path d={linePath} fill="none" stroke={LINE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {points.map((p, i) => (
        <circle key={p.date} cx={xFor(i)} cy={yFor(p.revenue)} r="3.5" fill={LINE}>
          <title>{`${formatDate(p.date)} — ฿${p.revenue.toLocaleString()} (${p.orderCount})`}</title>
        </circle>
      ))}

      {points.map((p, i) =>
        i % labelStep === 0 || i === points.length - 1 ? (
          <text
            key={`label-${p.date}`}
            x={xFor(i)}
            y={height - 10}
            textAnchor="middle"
            fontSize="11"
            fill="#767069"
          >
            {formatDate(p.date)}
          </text>
        ) : null
      )}
    </svg>
  );
}

const CATEGORY_COLORS = ["#486851", "#7A543E", "#E6A740", "#C04A26", "#8FA98A", "#B08968"];

/**
 * กราฟวงแหวนสัดส่วนหมวดหมู่ พร้อมคำอธิบายด้านข้าง
 * categories: [{ category, revenue, share }]
 */
export function CategoryDonutChart({ categories, emptyLabel }) {
  const size = 180;
  const radius = 70;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  if (!categories || categories.length === 0) {
    return <p className="text-content-muted text-sm text-center py-12">{emptyLabel}</p>;
  }

  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-40 h-40 shrink-0 -rotate-90" role="img">
        {categories.map((cat, index) => {
          const length = (cat.share / 100) * circumference;
          const dash = `${length} ${circumference - length}`;
          const element = (
            <circle
              key={cat.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
              strokeWidth={strokeWidth}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
            >
              <title>{`${cat.category} — ฿${cat.revenue.toLocaleString()} (${cat.share}%)`}</title>
            </circle>
          );
          offset += length;
          return element;
        })}
      </svg>

      <ul className="flex-1 w-full flex flex-col gap-2 list-none m-0 p-0">
        {categories.map((cat, index) => (
          <li key={cat.category} className="flex items-center gap-2.5 text-sm">
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}
            />
            <span className="flex-1 text-content-primary truncate">{cat.category}</span>
            <span className="text-content-muted text-xs whitespace-nowrap">
              ฿{cat.revenue.toLocaleString()} · {cat.share}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
