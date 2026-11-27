import React, { useState, useEffect, useRef, useMemo } from "react";

const INITIAL_BUILDINGS = [
  { id: "b1", name: "Office Block A", x: 255, y: 75, w: 72, h: 135, active: true, color: "#334155" },
  { id: "b2", name: "City Mall B", x: 405, y: 165, w: 80, h: 145, active: true, color: "#1e293b" },
  { id: "b3", name: "Apartment C", x: 555, y: 80, w: 68, h: 125, active: true, color: "#334155" },
];

const INITIAL_USER_POS = { x: 710, y: 215 };
const TOWER = { x: 90, y: 205 };

const SPEED_MODES = [
  { label: "Standing Still", val: 0 },
  { label: "Walking", val: 5 },
  { label: "Driving", val: 60 },
];

function lineIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  const segIntersectsSeg = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
      (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  };
  return (
    segIntersectsSeg(x1, y1, x2, y2, rx, ry, rx + rw, ry) ||
    segIntersectsSeg(x1, y1, x2, y2, rx + rw, ry, rx + rw, ry + rh) ||
    segIntersectsSeg(x1, y1, x2, y2, rx + rw, ry + rh, rx, ry + rh) ||
    segIntersectsSeg(x1, y1, x2, y2, rx, ry + rh, rx, ry)
  );
}

export default function App() {
  const [buildings, setBuildings] = useState(INITIAL_BUILDINGS);
  const [userPos, setUserPos] = useState(INITIAL_USER_POS);
  const [speedKmh, setSpeedKmh] = useState(5);
  const [dragging, setDragging] = useState(null);
  const [tick, setTick] = useState(0);
  const svgRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 10000), 60);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (speedKmh === 0 || dragging?.type === "user") return;
    const step = speedKmh === 60 ? 0.09 : 0.025;
    const phase = tick * step;
    setUserPos({
      x: Math.min(755, Math.max(620, 705 + Math.cos(phase) * (speedKmh === 60 ? 42 : 14))),
      y: Math.min(325, Math.max(85, 210 + Math.sin(phase * 1.3) * (speedKmh === 60 ? 75 : 22))),
    });
  }, [tick, speedKmh, dragging]);

  const handlePointerDown = (e, target) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = 820 / rect.width;
    const scaleY = 390 / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    setDragging({
      ...target,
      offsetX: px - target.x,
      offsetY: py - target.y,
    });
  };

  const handlePointerMove = (e) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = 820 / rect.width;
    const scaleY = 390 / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;

    if (dragging.type === "user") {
      setUserPos({
        x: Math.min(775, Math.max(180, px - dragging.offsetX)),
        y: Math.min(345, Math.max(55, py - dragging.offsetY)),
      });
    } else if (dragging.type === "building") {
      setBuildings((prev) =>
        prev.map((b) =>
          b.id === dragging.id
            ? {
                ...b,
                x: Math.min(720 - b.w, Math.max(165, px - dragging.offsetX)),
                y: Math.min(365 - b.h, Math.max(30, py - dragging.offsetY)),
              }
            : b
        )
      );
    }
  };

  const handlePointerUp = () => setDragging(null);

  const toggleBuilding = (id) => {
    setBuildings((prev) => prev.map((b) => (b.id === id ? { ...b, active: !b.active } : b)));
  };

  const resetEnvironment = () => {
    setBuildings(INITIAL_BUILDINGS);
    setUserPos(INITIAL_USER_POS);
    setSpeedKmh(5);
  };

  const activeBuildings = useMemo(() => buildings.filter((b) => b.active), [buildings]);

  const blockingBuildings = useMemo(
    () =>
      activeBuildings.filter((b) =>
        lineIntersectsRect(TOWER.x, TOWER.y - 35, userPos.x, userPos.y, b.x, b.y, b.w, b.h)
      ),
    [activeBuildings, userPos]
  );

  const isBlocked = blockingBuildings.length > 0;

  const reflectionPaths = useMemo(
    () =>
      activeBuildings.map((b, idx) => ({
        id: b.id,
        bounceX: b.x + b.w / 2,
        bounceY: idx % 2 === 0 ? b.y : b.y + b.h,
      })),
    [activeBuildings]
  );

  const currentSpeedLabel =
    SPEED_MODES.find((m) => m.val === speedKmh)?.label || "Walking";

  return (
    <div className="sim-root">
      <style>{`
        .sim-root {
          min-height: 100vh;
          background: #0b1120;
          color: #e2e8f0;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          padding: 24px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .card {
          width: 100%;
          max-width: 980px;
          background: #111827;
          border: 1px solid #1e293b;
          border-radius: 14px;
          padding: 20px;
        }
        .card-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 12px;
          flex-wrap: wrap;
          gap: 10px;
        }
        .card-title {
          font-size: 1.15rem;
          font-weight: 700;
          color: #f1f5f9;
          margin: 0;
        }
        .card-subtitle {
          font-size: 0.84rem;
          color: #94a3b8;
          margin: 4px 0 0;
        }
        .legend-row {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 12px;
          font-size: 0.8rem;
          color: #cbd5e1;
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .legend-line {
          width: 22px;
          height: 3px;
          border-radius: 2px;
        }
        .canvas-wrap {
          background: #090d16;
          border: 1px solid #1e293b;
          border-radius: 10px;
          overflow: hidden;
          user-select: none;
        }
        .controls-bar {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 14px;
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid #1e293b;
        }
        .control-group label {
          display: flex;
          justify-content: space-between;
          font-size: 0.8rem;
          color: #94a3b8;
          margin-bottom: 6px;
        }
        .btn-row {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .mini-btn {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          padding: 6px 11px;
          border-radius: 6px;
          font-size: 0.78rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .mini-btn:hover {
          border-color: #38bdf8;
        }
        .mini-btn.active {
          background: #0ea5e9;
          border-color: #38bdf8;
          color: #ffffff;
          font-weight: 600;
        }
      `}</style>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">How Phone Signals Travel Through a City</h2>
            <p className="card-subtitle">
              Drag any building or your phone on the map to see how signals get blocked and bounce off walls
            </p>
          </div>
          <span
            style={{
              fontSize: "0.8rem",
              padding: "5px 12px",
              borderRadius: "99px",
              fontWeight: 600,
              background: isBlocked ? "rgba(239,68,68,0.18)" : "rgba(16,185,129,0.18)",
              color: isBlocked ? "#f87171" : "#34d399",
              border: `1px solid ${isBlocked ? "#ef4444" : "#10b981"}`,
            }}
          >
            {isBlocked ? "Direct Signal Blocked (Relying on Echoes)" : "Clear Direct Path to Phone"}
          </span>
        </div>

        <div className="legend-row">
          <div className="legend-item">
            <span className="legend-line" style={{ background: "#10b981" }} />
            <span>Direct Signal (Fast & Clear)</span>
          </div>
          <div className="legend-item">
            <span className="legend-line" style={{ borderTop: "3px dashed #ef4444", height: 0 }} />
            <span>Blocked by Building</span>
          </div>
          <div className="legend-item">
            <span className="legend-line" style={{ borderTop: "3px dashed #f59e0b", height: 0 }} />
            <span>Bounced Signal (Wall Echoes)</span>
          </div>
        </div>

        <div className="canvas-wrap">
          <svg
            ref={svgRef}
            viewBox="0 0 820 390"
            width="100%"
            height="auto"
            style={{ display: "block", cursor: dragging ? "grabbing" : "default" }}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
          >
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="820" height="390" fill="url(#grid)" />

            {[1, 2, 3].map((ring) => {
              const r = ((tick * 3 + ring * 55) % 175) + 15;
              const opacity = Math.max(0, 0.42 - r / 420);
              return (
                <circle
                  key={ring}
                  cx={TOWER.x}
                  cy={TOWER.y - 35}
                  r={r}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeOpacity={opacity}
                />
              );
            })}

            {reflectionPaths.map((refPath) => (
              <g key={refPath.id}>
                <polyline
                  points={`${TOWER.x},${TOWER.y - 35} ${refPath.bounceX},${refPath.bounceY} ${userPos.x},${userPos.y}`}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                  strokeDasharray="6 6"
                  strokeDashoffset={-tick * 1.6}
                  strokeOpacity="0.8"
                />
                <circle cx={refPath.bounceX} cy={refPath.bounceY} r="4" fill="#fbbf24" />
              </g>
            ))}

            <line
              x1={TOWER.x}
              y1={TOWER.y - 35}
              x2={userPos.x}
              y2={userPos.y}
              stroke={isBlocked ? "#ef4444" : "#10b981"}
              strokeWidth={isBlocked ? "2.2" : "3"}
              strokeDasharray={isBlocked ? "8 6" : "12 4"}
              strokeDashoffset={-tick * 2}
            />

            {isBlocked && (
              <g
                transform={`translate(${(TOWER.x + userPos.x) / 2 - 58}, ${
                  (TOWER.y - 35 + userPos.y) / 2 - 12
                })`}
              >
                <rect width="116" height="22" rx="5" fill="#7f1d1d" stroke="#ef4444" />
                <text x="58" y="15" textAnchor="middle" fill="#fecaca" fontSize="10" fontWeight="700">
                  SIGNAL BLOCKED
                </text>
              </g>
            )}

            {buildings.map((b) => {
              const isBlockingThis = blockingBuildings.some((bb) => bb.id === b.id);
              return (
                <g
                  key={b.id}
                  transform={`translate(${b.x}, ${b.y})`}
                  style={{ cursor: "grab", opacity: b.active ? 1 : 0.25 }}
                  onPointerDown={(e) => handlePointerDown(e, { type: "building", id: b.id, x: b.x, y: b.y })}
                >
                  <rect
                    width={b.w}
                    height={b.h}
                    rx="6"
                    fill={b.color}
                    stroke={isBlockingThis ? "#ef4444" : "#475569"}
                    strokeWidth={isBlockingThis ? "2.5" : "1.5"}
                  />
                  <text x={b.w / 2} y={b.h / 2 - 4} textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="600">
                    {b.name}
                  </text>
                  <text x={b.w / 2} y={b.h / 2 + 10} textAnchor="middle" fill="#94a3b8" fontSize="9">
                    {b.active ? "Drag to move" : "Hidden"}
                  </text>
                </g>
              );
            })}

            <g transform={`translate(${TOWER.x}, ${TOWER.y})`}>
              <polygon points="-18,85 18,85 4,-35 -4,-35" fill="#334155" stroke="#64748b" strokeWidth="1.5" />
              <circle cx="0" cy="-35" r="7" fill="#38bdf8" />
              <text x="0" y="103" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="700">
                Cell Tower
              </text>
              <text x="0" y="116" textAnchor="middle" fill="#94a3b8" fontSize="9">
                Sends Wireless Waves
              </text>
            </g>

            <g
              transform={`translate(${userPos.x}, ${userPos.y})`}
              style={{ cursor: "grab" }}
              onPointerDown={(e) => handlePointerDown(e, { type: "user", x: userPos.x, y: userPos.y })}
            >
              <circle r="22" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1.5" />
              <rect x="-9" y="-14" width="18" height="28" rx="4" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
              <circle cx="0" cy="9" r="1.8" fill="#38bdf8" />
              <text x="0" y="34" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="700">
                Your Phone
              </text>
              <text x="0" y="46" textAnchor="middle" fill="#38bdf8" fontSize="9">
                {currentSpeedLabel}
              </text>
            </g>
          </svg>
        </div>

        <div className="controls-bar">
          <div className="control-group">
            <label>
              <span>How Fast You Are Moving</span>
              <strong>{currentSpeedLabel}</strong>
            </label>
            <div className="btn-row">
              {SPEED_MODES.map((m) => (
                <button
                  key={m.val}
                  className={`mini-btn ${speedKmh === m.val ? "active" : ""}`}
                  onClick={() => setSpeedKmh(m.val)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <label>
              <span>Buildings in the Way</span>
              <span>{activeBuildings.length} of 3 Shown</span>
            </label>
            <div className="btn-row">
              {buildings.map((b) => (
                <button
                  key={b.id}
                  className={`mini-btn ${b.active ? "active" : ""}`}
                  onClick={() => toggleBuilding(b.id)}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <label>
              <span>Start Over</span>
              <span>Restore default map</span>
            </label>
            <div className="btn-row">
              <button className="mini-btn" onClick={resetEnvironment}>
                Reset Map
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}