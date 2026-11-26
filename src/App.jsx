import React, { useState, useEffect, useRef, useMemo } from "react";

const INITIAL_BUILDINGS = [
  { id: "b1", name: "City Tower A", x: 255, y: 75, w: 68, h: 135, active: true, color: "#334155" },
  { id: "b2", name: "Metro Plaza B", x: 405, y: 165, w: 78, h: 145, active: true, color: "#1e293b" },
  { id: "b3", name: "Tech Hub C", x: 555, y: 80, w: 64, h: 125, active: true, color: "#334155" },
];

const TOWER = { x: 90, y: 205 };

const RECEIVERS = {
  LS: {
    id: "LS",
    name: "LS Receiver",
    tag: "Basic Baseline",
    complexity: "Low (O(N))",
    latency: "0.4 ms",
    summary: "Divides received pilot signals directly without filtering noise or multipath echoes.",
  },
  LMMSE: {
    id: "LMMSE",
    name: "LMMSE Receiver",
    tag: "Classical Math",
    complexity: "High (O(N³))",
    latency: "3.8 ms",
    summary: "Uses covariance matrix inversion to suppress noise, but struggles with rapid movement.",
  },
  MLP: {
    id: "MLP",
    name: "MLP Neural Net",
    tag: "Proposed AI Model",
    complexity: "Low Inference",
    latency: "0.9 ms",
    summary: "Trained neural network that learns non-linear building reflections and Doppler shifts.",
  },
};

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

function computeBER(rxType, snrDb, isBlocked, speedKmh, activeBuildingCount) {
  const snrLinear = Math.pow(10, snrDb / 10);
  const blockagePenalty = isBlocked ? 6.5 : 0;
  const multipathPenalty = activeBuildingCount * 1.1;
  const dopplerPenalty = speedKmh === 60 ? 5.2 : speedKmh === 5 ? 1.0 : 0;

  let effectiveSnr = snrDb;
  if (rxType === "LS") {
    effectiveSnr = snrDb - blockagePenalty - multipathPenalty - dopplerPenalty;
  } else if (rxType === "LMMSE") {
    effectiveSnr = snrDb - blockagePenalty * 0.45 - multipathPenalty * 0.35 - dopplerPenalty * 0.85;
  } else {
    effectiveSnr = snrDb - blockagePenalty * 0.18 - multipathPenalty * 0.12 - dopplerPenalty * 0.22 + 1.8;
  }

  const effLin = Math.pow(10, effectiveSnr / 10);
  const rawBer = 0.5 * Math.exp(-0.55 * Math.max(0.05, effLin));
  const floor = rxType === "LS" && isBlocked ? 0.14 : rxType === "LMMSE" && speedKmh === 60 ? 0.045 : 0.00015;
  return Math.min(0.49, Math.max(floor, rawBer + (1 / (snrLinear + 40)) * 0.002));
}

export default function App() {
  const [buildings, setBuildings] = useState(INITIAL_BUILDINGS);
  const [userPos, setUserPos] = useState({ x: 710, y: 215 });
  const [selectedRx, setSelectedRx] = useState("MLP");
  const [snrDb, setSnrDb] = useState(14);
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
    setUserPos((prev) => ({
      x: Math.min(755, Math.max(620, 705 + Math.cos(phase) * (speedKmh === 60 ? 42 : 14))),
      y: Math.min(325, Math.max(85, 210 + Math.sin(phase * 1.3) * (speedKmh === 60 ? 75 : 22))),
    }));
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

  const activeBuildings = useMemo(() => buildings.filter((b) => b.active), [buildings]);

  const blockingBuildings = useMemo(
    () =>
      activeBuildings.filter((b) =>
        lineIntersectsRect(TOWER.x, TOWER.y - 35, userPos.x, userPos.y, b.x, b.y, b.w, b.h)
      ),
    [activeBuildings, userPos]
  );

  const isBlocked = blockingBuildings.length > 0;

  const reflectionPaths = useMemo(() => {
    return activeBuildings.map((b, idx) => {
      const bounceX = b.x + b.w / 2;
      const bounceY = idx % 2 === 0 ? b.y : b.y + b.h;
      return { id: b.id, name: b.name, bounceX, bounceY };
    });
  }, [activeBuildings]);

  const metrics = useMemo(() => {
    const ber = computeBER(selectedRx, snrDb, isBlocked, speedKmh, activeBuildings.length);
    const lsBer = computeBER("LS", snrDb, isBlocked, speedKmh, activeBuildings.length);
    const lmmseBer = computeBER("LMMSE", snrDb, isBlocked, speedKmh, activeBuildings.length);
    const mlpBer = computeBER("MLP", snrDb, isBlocked, speedKmh, activeBuildings.length);

    const integrity = Math.max(0, Math.min(100, (1 - ber * 2.1) * 100));
    const throughput = Math.max(2.4, 120 * (integrity / 100) * (selectedRx === "LMMSE" ? 0.91 : 1));
    return { ber, lsBer, lmmseBer, mlpBer, integrity, throughput };
  }, [selectedRx, snrDb, isBlocked, speedKmh, activeBuildings.length]);

  const packetBits = useMemo(() => {
    const total = 64;
    const errorCount = Math.min(total, Math.round(metrics.ber * total * 2.2));
    return Array.from({ length: total }, (_, i) => {
      const hash = ((i * 37 + Math.floor(tick / 4) * 13) % total);
      return hash >= errorCount;
    });
  }, [metrics.ber, tick]);

  const decodedMessage = useMemo(() => {
    const target = "5G-OFDM-HD-STREAM-OK";
    return target
      .split("")
      .map((ch, idx) => {
        const corrupted = ((idx * 19 + Math.floor(tick / 5)) % 100) < metrics.ber * 240;
        if (!corrupted) return ch;
        const noiseChars = "#@%?*&!";
        return noiseChars[(idx + tick) % noiseChars.length];
      })
      .join("");
  }, [metrics.ber, tick]);

  const constellationPoints = useMemo(() => {
    const centers = [
      { x: -1, y: -1 },
      { x: -1, y: 1 },
      { x: 1, y: -1 },
      { x: 1, y: 1 },
    ];
    const spread = Math.min(0.85, Math.sqrt(metrics.ber) * 1.65 + 0.05);
    return Array.from({ length: 36 }, (_, i) => {
      const c = centers[i % 4];
      const angle = i * 2.39996 + tick * 0.08;
      const radius = ((i % 7) / 7) * spread;
      return {
        x: c.x + Math.cos(angle) * radius,
        y: c.y + Math.sin(angle) * radius,
      };
    });
  }, [metrics.ber, tick]);

  const narratorText = useMemo(() => {
    const obstacleStatus = isBlocked
      ? `Direct Line-of-Sight is BLOCKED by ${blockingBuildings.map((b) => b.name).join(" & ")}. Your phone only receives delayed rooftop/wall echoes.`
      : activeBuildings.length > 0
      ? `Direct Line-of-Sight is CLEAR, while ${activeBuildings.length} nearby building(s) create background multipath echoes.`
      : `Open-field environment with unobstructed Line-of-Sight and minimal echo interference.`;

    const rxBehavior =
      selectedRx === "LS"
        ? "The basic LS receiver mistakes building echoes for real data, causing heavy pixelation and bit errors."
        : selectedRx === "LMMSE"
        ? speedKmh === 60
          ? "LMMSE suppresses static noise, but high-speed movement (60 km/h) outpaces its matrix math."
          : "LMMSE cleans up static echoes well, though at high computational cost."
        : "The MLP Neural Network recognizes urban echo patterns and Doppler shift in real time, keeping your stream crisp.";

    return `${obstacleStatus} ${rxBehavior}`;
  }, [isBlocked, blockingBuildings, activeBuildings.length, selectedRx, speedKmh]);

  const berCurvePaths = useMemo(() => {
    const snrPoints = [0, 5, 10, 15, 20, 25];
    const mapX = (s) => 45 + (s / 25) * 285;
    const mapY = (ber) => {
      const logVal = Math.log10(Math.max(1e-4, Math.min(0.5, ber)));
      const norm = (logVal - -0.3) / (-4 - -0.3);
      return 20 + Math.max(0, Math.min(1, norm)) * 125;
    };

    const buildPath = (rx) =>
      snrPoints
        .map((s, i) => {
          const b = computeBER(rx, s, isBlocked, speedKmh, activeBuildings.length);
          return `${i === 0 ? "M" : "L"} ${mapX(s).toFixed(1)} ${mapY(b).toFixed(1)}`;
        })
        .join(" ");

    return {
      LS: buildPath("LS"),
      LMMSE: buildPath("LMMSE"),
      MLP: buildPath("MLP"),
      markerX: mapX(snrDb),
      markerY: mapY(metrics.ber),
    };
  }, [isBlocked, speedKmh, activeBuildings.length, snrDb, metrics.ber]);

  return (
    <div className="sim-root">
      <style>{`
        .sim-root {
          min-height: 100vh;
          background: #0b1120;
          color: #e2e8f0;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          padding: 20px;
          box-sizing: border-box;
        }
        .sim-container {
          max-width: 1280px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .sim-header {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          background: #111827;
          border: 1px solid #1e293b;
          border-radius: 12px;
          padding: 16px 20px;
        }
        .sim-title {
          margin: 0;
          font-size: 1.25rem;
          font-weight: 700;
          color: #f8fafc;
        }
        .sim-subtitle {
          margin: 4px 0 0;
          font-size: 0.85rem;
          color: #94a3b8;
        }
        .rx-tabs {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .rx-tab {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          padding: 8px 14px;
          border-radius: 8px;
          cursor: pointer;
          text-align: left;
          transition: all 0.15s ease;
        }
        .rx-tab:hover {
          border-color: #38bdf8;
        }
        .rx-tab.active {
          background: #0284c7;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .rx-tab-name {
          display: block;
          font-weight: 600;
          font-size: 0.88rem;
        }
        .rx-tab-tag {
          display: block;
          font-size: 0.72rem;
          opacity: 0.85;
        }
        .narrator-banner {
          background: #0f172a;
          border-left: 4px solid #38bdf8;
          border-top: 1px solid #1e293b;
          border-right: 1px solid #1e293b;
          border-bottom: 1px solid #1e293b;
          border-radius: 8px;
          padding: 12px 16px;
          font-size: 0.9rem;
          line-height: 1.45;
          color: #e2e8f0;
        }
        .main-grid {
          display: grid;
          grid-template-columns: 1.65fr 1fr;
          gap: 16px;
        }
        @media (max-width: 980px) {
          .main-grid {
            grid-template-columns: 1fr;
          }
        }
        .card {
          background: #111827;
          border: 1px solid #1e293b;
          border-radius: 12px;
          padding: 16px;
        }
        .card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
          flex-wrap: wrap;
          gap: 8px;
        }
        .card-title {
          font-size: 0.95rem;
          font-weight: 600;
          color: #f1f5f9;
          margin: 0;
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
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 12px;
          margin-top: 12px;
          padding-top: 12px;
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
          padding: 5px 10px;
          border-radius: 6px;
          font-size: 0.78rem;
          cursor: pointer;
        }
        .mini-btn.active {
          background: #0ea5e9;
          border-color: #38bdf8;
          color: #fff;
          font-weight: 600;
        }
        .phone-shell {
          background: #090d16;
          border: 2px solid #334155;
          border-radius: 22px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .phone-notch {
          width: 90px;
          height: 6px;
          background: #1e293b;
          border-radius: 99px;
          margin: 0 auto 4px;
        }
        .stream-box {
          background: #111827;
          border: 1px solid #1e293b;
          border-radius: 10px;
          padding: 10px 12px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.88rem;
          letter-spacing: 0.04em;
          text-align: center;
        }
        .bit-grid {
          display: grid;
          grid-template-columns: repeat(16, 1fr);
          gap: 3px;
        }
        .bit-cell {
          height: 10px;
          border-radius: 2px;
          transition: background 0.15s ease;
        }
        .metrics-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
        }
        @media (max-width: 820px) {
          .metrics-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        .metric-card {
          background: #111827;
          border: 1px solid #1e293b;
          border-radius: 10px;
          padding: 12px 14px;
        }
        .metric-label {
          font-size: 0.76rem;
          color: #94a3b8;
        }
        .metric-value {
          font-size: 1.25rem;
          font-weight: 700;
          color: #f8fafc;
          margin: 4px 0 2px;
        }
        .metric-sub {
          font-size: 0.74rem;
          color: #64748b;
        }
        .bottom-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }
        @media (max-width: 820px) {
          .bottom-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="sim-container">
        <header className="sim-header">
          <div>
            <h1 className="sim-title">ML-Enhanced 4G/5G OFDM Wireless Simulator</h1>
            <p className="sim-subtitle">
              Drag buildings or the mobile user to see how neural networks recover blocked & reflected signals
            </p>
          </div>
          <div className="rx-tabs">
            {Object.values(RECEIVERS).map((rx) => (
              <button
                key={rx.id}
                className={`rx-tab ${selectedRx === rx.id ? "active" : ""}`}
                onClick={() => setSelectedRx(rx.id)}
              >
                <span className="rx-tab-name">{rx.name}</span>
                <span className="rx-tab-tag">{rx.tag}</span>
              </button>
            ))}
          </div>
        </header>

        <div className="narrator-banner">
          <strong>Live Signal Explanation: </strong>
          {narratorText}
        </div>

        <div className="main-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Urban Ray-Tracing Environment (Interactive)</h2>
              <span
                style={{
                  fontSize: "0.78rem",
                  padding: "3px 10px",
                  borderRadius: "99px",
                  fontWeight: 600,
                  background: isBlocked ? "rgba(239,68,68,0.18)" : "rgba(16,185,129,0.18)",
                  color: isBlocked ? "#f87171" : "#34d399",
                  border: `1px solid ${isBlocked ? "#ef4444" : "#10b981"}`,
                }}
              >
                {isBlocked ? "NLOS: Direct Path Obstructed" : "LOS: Direct Path Clear"}
              </span>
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
                      strokeWidth="1.6"
                      strokeDasharray="6 6"
                      strokeDashoffset={-tick * 1.6}
                      strokeOpacity="0.75"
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
                    transform={`translate(${(TOWER.x + userPos.x) / 2 - 64}, ${
                      (TOWER.y - 35 + userPos.y) / 2 - 12
                    })`}
                  >
                    <rect width="128" height="22" rx="5" fill="#7f1d1d" stroke="#ef4444" />
                    <text x="64" y="15" textAnchor="middle" fill="#fecaca" fontSize="10" fontWeight="700">
                      BLOCKED BY BUILDING
                    </text>
                  </g>
                )}

                {buildings.map((b) => {
                  const isBlockingThis = blockingBuildings.some((bb) => bb.id === b.id);
                  return (
                    <g
                      key={b.id}
                      transform={`translate(${b.x}, ${b.y})`}
                      style={{ cursor: "grab", opacity: b.active ? 1 : 0.28 }}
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
                        {b.active ? "Drag me" : "Disabled"}
                      </text>
                    </g>
                  );
                })}

                <g transform={`translate(${TOWER.x}, ${TOWER.y})`}>
                  <polygon points="-18,85 18,85 4,-35 -4,-35" fill="#334155" stroke="#64748b" strokeWidth="1.5" />
                  <circle cx="0" cy="-35" r="7" fill="#38bdf8" />
                  <text x="0" y="103" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="700">
                    5G Base Station
                  </text>
                  <text x="0" y="116" textAnchor="middle" fill="#94a3b8" fontSize="9">
                    OFDM Transmitter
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
                    Mobile User
                  </text>
                  <text x="0" y="46" textAnchor="middle" fill="#38bdf8" fontSize="9">
                    {speedKmh} km/h ({selectedRx})
                  </text>
                </g>
              </svg>
            </div>

            <div className="controls-bar">
              <div className="control-group">
                <label>
                  <span>Signal Strength (Eb/N0)</span>
                  <strong>{snrDb} dB</strong>
                </label>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={snrDb}
                  onChange={(e) => setSnrDb(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>

              <div className="control-group">
                <label>
                  <span>User Mobility (Doppler)</span>
                  <strong>{speedKmh} km/h</strong>
                </label>
                <div className="btn-row">
                  {[
                    { label: "Static (0)", val: 0 },
                    { label: "Walk (5)", val: 5 },
                    { label: "Drive (60)", val: 60 },
                  ].map((m) => (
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
                  <span>Toggle Obstacle Buildings</span>
                  <span>{activeBuildings.length}/3 Active</span>
                </label>
                <div className="btn-row">
                  {buildings.map((b) => (
                    <button
                      key={b.id}
                      className={`mini-btn ${b.active ? "active" : ""}`}
                      onClick={() => toggleBuilding(b.id)}
                    >
                      {b.name.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Mobile User End Receiver</h2>
              <span style={{ fontSize: "0.78rem", color: "#38bdf8", fontWeight: 600 }}>
                {RECEIVERS[selectedRx].name}
              </span>
            </div>

            <div className="phone-shell">
              <div className="phone-notch" />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.76rem", color: "#94a3b8" }}>
                <span>5G-NR OFDM Link</span>
                <span style={{ color: metrics.integrity > 88 ? "#34d399" : "#f87171", fontWeight: 600 }}>
                  {metrics.integrity > 92
                    ? "4K HD Smooth"
                    : metrics.integrity > 75
                    ? "720p Minor Glitch"
                    : "Severe Packet Loss"}
                </span>
              </div>

              <div className="stream-box">
                <div style={{ fontSize: "0.7rem", color: "#64748b", marginBottom: "4px" }}>
                  DECODED DATA PAYLOAD
                </div>
                <div style={{ color: metrics.integrity > 88 ? "#34d399" : "#fbbf24", fontWeight: 700 }}>
                  {decodedMessage}
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "6px" }}>
                  <span>64-Subcarrier OFDM Frame</span>
                  <span>{metrics.integrity.toFixed(1)}% Intact</span>
                </div>
                <div className="bit-grid">
                  {packetBits.map((ok, idx) => (
                    <div
                      key={idx}
                      className="bit-cell"
                      style={{ background: ok ? "#10b981" : "#ef4444" }}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#111827", padding: "10px", borderRadius: "10px", border: "1px solid #1e293b" }}>
                <svg width="96" height="96" viewBox="-1.6 -1.6 3.2 3.2" style={{ background: "#090d16", borderRadius: "8px", flexShrink: 0 }}>
                  <line x1="-1.5" y1="0" x2="1.5" y2="0" stroke="#334155" strokeWidth="0.04" />
                  <line x1="0" y1="-1.5" x2="0" y2="1.5" stroke="#334155" strokeWidth="0.04" />
                  {constellationPoints.map((pt, i) => (
                    <circle key={i} cx={pt.x} cy={pt.y} r="0.08" fill="#38bdf8" opacity="0.85" />
                  ))}
                </svg>
                <div style={{ fontSize: "0.78rem", color: "#cbd5e1", lineHeight: 1.4 }}>
                  <strong style={{ display: "block", color: "#f8fafc", marginBottom: "3px" }}>
                    QPSK Signal Clarity
                  </strong>
                  Tight dots mean clean symbol recovery. Scattered clouds mean building reflections are corrupting data.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-label">Bit Error Rate (BER)</div>
            <div className="metric-value" style={{ color: metrics.ber < 0.01 ? "#34d399" : "#f87171" }}>
              {metrics.ber < 0.001 ? metrics.ber.toExponential(2) : `${(metrics.ber * 100).toFixed(2)}%`}
            </div>
            <div className="metric-sub">Lower is better (fewer corrupted bits)</div>
          </div>

          <div className="metric-card">
            <div className="metric-label">Effective Throughput</div>
            <div className="metric-value">{metrics.throughput.toFixed(1)} Mbps</div>
            <div className="metric-sub">Usable error-free data speed</div>
          </div>

          <div className="metric-card">
            <div className="metric-label">Processing Latency</div>
            <div className="metric-value">{RECEIVERS[selectedRx].latency}</div>
            <div className="metric-sub">Complexity: {RECEIVERS[selectedRx].complexity}</div>
          </div>

          <div className="metric-card">
            <div className="metric-label">AI Advantage vs LS</div>
            <div className="metric-value" style={{ color: "#38bdf8" }}>
              {(metrics.lsBer / Math.max(1e-5, metrics.mlpBer)).toFixed(1)}x
            </div>
            <div className="metric-sub">Error reduction factor with MLP</div>
          </div>
        </div>

        <div className="bottom-grid">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">BER vs. Signal Strength (Eb/N0) Curve</h2>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Log Scale (Lower = Better)</span>
            </div>
            <svg viewBox="0 0 350 170" width="100%" height="auto" style={{ background: "#090d16", borderRadius: "8px" }}>
              <line x1="45" y1="20" x2="45" y2="145" stroke="#334155" strokeWidth="1" />
              <line x1="45" y1="145" x2="330" y2="145" stroke="#334155" strokeWidth="1" />
              <text x="12" y="26" fill="#64748b" fontSize="9">10⁻¹</text>
              <text x="12" y="85" fill="#64748b" fontSize="9">10⁻²</text>
              <text x="12" y="144" fill="#64748b" fontSize="9">10⁻⁴</text>
              <text x="45" y="160" fill="#64748b" fontSize="9">0 dB</text>
              <text x="180" y="160" fill="#64748b" fontSize="9">12 dB</text>
              <text x="310" y="160" fill="#64748b" fontSize="9">25 dB</text>

              <path d={berCurvePaths.LS} fill="none" stroke="#f87171" strokeWidth="2" />
              <path d={berCurvePaths.LMMSE} fill="none" stroke="#fbbf24" strokeWidth="2" />
              <path d={berCurvePaths.MLP} fill="none" stroke="#34d399" strokeWidth="2.5" />

              <circle
                cx={berCurvePaths.markerX}
                cy={berCurvePaths.markerY}
                r="5"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </svg>
            <div style={{ display: "flex", gap: "16px", fontSize: "0.78rem", marginTop: "8px", color: "#cbd5e1" }}>
              <span><strong style={{ color: "#f87171" }}>—</strong> LS Baseline</span>
              <span><strong style={{ color: "#fbbf24" }}>—</strong> LMMSE Math</span>
              <span><strong style={{ color: "#34d399" }}>—</strong> MLP Neural Net</span>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">How It Works (Plain-English Guide)</h2>
            </div>
            <div style={{ fontSize: "0.84rem", color: "#cbd5e1", lineHeight: 1.55, display: "flex", flexDirection: "column", gap: "8px" }}>
              <div>
                <strong style={{ color: "#38bdf8" }}>1. The Problem (Urban Echoes):</strong> In cities, 5G waves bounce off buildings and arrive at your phone at slightly different times, overlapping and scrambling the data.
              </div>
              <div>
                <strong style={{ color: "#fbbf24" }}>2. Traditional Receivers (LS / LMMSE):</strong> Simple receivers fail when buildings block the tower, while mathematical receivers require heavy matrix inversions on every frame.
              </div>
              <div>
                <strong style={{ color: "#34d399" }}>3. Our ML Solution (MLP Receiver):</strong> We train a lightweight Multi-Layer Perceptron on realistic urban channels so the phone instantly predicts and removes building reflections.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}