import type { SceneKind } from "./profile-config";

// Original vector scenery. Replace this renderer to swap the art without changing
// progression, avatar files or the day/night selection in profile-config.ts.
function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0v85" stroke="#816453" strokeWidth="7" />
      <path d="M0 40L-19 18M0 50l24-24" stroke="#816453" strokeWidth="4" />
      <circle cx="-14" cy="4" r="24" fill="var(--foliage)" />
      <circle cx="15" cy="-4" r="29" fill="var(--foliage)" />
      <circle cx="0" cy="-22" r="25" fill="var(--foliage-light)" />
    </g>
  );
}
function Roof({ y, wide = false }: { y: number; wide?: boolean }) {
  return (
    <g transform={`translate(200 ${y})`}>
      <path
        d={
          wide
            ? "M-175 5Q-125 15-90-12H90Q125 15 175 5L153 28H-153Z"
            : "M-140 5Q-105 15-75-12H75Q105 15 140 5L120 28H-120Z"
        }
        fill="var(--roof)"
      />
      <path
        d="M-95 1H95M-110 12H110"
        stroke="var(--roof-edge)"
        strokeWidth="3"
      />
    </g>
  );
}
function Skyline() {
  return (
    <g fill="var(--skyline)">
      <path d="M0 300V230H26V210H52V250H85V225H112V270H155V240H177V280H214V220H246V264H279V235H308V265H339V213H368V246H400V335H0Z" />
      <path
        d="M276 235v-92h8v92M272 167h16v13h-16M280 143v-26"
        stroke="var(--skyline)"
        strokeWidth="3"
      />
    </g>
  );
}
function Shop({ snack }: { snack: boolean }) {
  return (
    <>
      <path d="M-20 305L75 285H325L420 305V490H-20Z" fill="var(--wall)" />
      <path
        d="M-20 305L75 279H325L420 305"
        fill="none"
        stroke="var(--roof)"
        strokeWidth="16"
      />
      <rect
        x="22"
        y="333"
        width="356"
        height="32"
        rx="4"
        fill={snack ? "#356b65" : "#995e48"}
      />
      <text
        x="200"
        y="355"
        textAnchor="middle"
        fill="#fff4d8"
        fontSize="16"
        letterSpacing="4"
      >
        {snack ? "편의점 · 24" : "광장시장"}
      </text>
      {[30, 308].map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="385"
            width="62"
            height="92"
            rx="3"
            fill="var(--glass)"
          />
          <path
            d={`M${x + 31} 385v92M${x} 426h62`}
            stroke="var(--roof-edge)"
            strokeWidth="3"
          />
          {snack &&
            [398, 418, 442].map((y) => (
              <g key={y}>
                <path
                  d={`M${x + 4} ${y + 12}h54`}
                  stroke="var(--roof-edge)"
                  strokeWidth="3"
                />
                <rect
                  x={x + 8}
                  y={y}
                  width="10"
                  height="10"
                  rx="2"
                  fill="#d29367"
                />
                <rect
                  x={x + 26}
                  y={y}
                  width="15"
                  height="10"
                  rx="2"
                  fill="#6b9381"
                />
              </g>
            ))}
        </g>
      ))}
      {!snack && (
        <g>
          <path d="M20 367v20h80v-20M300 367v20h80v-20" fill="#c97757" />
          <circle cx="24" cy="402" r="13" fill="#e6af70" />
          <circle cx="376" cy="402" r="13" fill="#e6af70" />
          <path d="M24 385v-18M376 385v-18" stroke="#704e42" strokeWidth="2" />
        </g>
      )}
    </>
  );
}

export function KoreanScene({
  kind,
  prestige,
}: {
  kind: SceneKind;
  prestige: boolean;
}) {
  return (
    <div className="korean-scene" aria-hidden="true">
      <svg viewBox="0 0 400 650" preserveAspectRatio="xMidYMax slice">
        <circle
          className="scene-sun"
          cx="322"
          cy="140"
          r="28"
          fill="var(--sun)"
        />
        <g className="scene-stars" fill="#ffe3ad">
          <circle cx="61" cy="128" r="1.7" />
          <circle cx="240" cy="95" r="1.7" />
          <circle cx="142" cy="175" r="1.5" />
          <circle cx="362" cy="212" r="1.4" />
        </g>
        <path
          d="M-40 315Q45 199 130 285Q210 196 275 254Q350 201 440 302V410H-40Z"
          fill="var(--mountain)"
        />
        <Skyline />
        {kind === "culture" ? (
          <>
            <rect x="56" y="330" width="288" height="154" fill="var(--wall)" />
            <path
              d="M78 337v147M133 337v147M267 337v147M322 337v147"
              stroke="#98604d"
              strokeWidth="9"
            />
            <path d="M93 363h214v111H93Z" fill="var(--glass)" />
            <path
              d="M93 396h214M93 430h214M120 363v111M282 363v111"
              stroke="var(--roof-edge)"
              strokeWidth="5"
            />
            <Roof y={310} wide />
            <Roof y={279} />
          </>
        ) : kind === "snack" || kind === "gastronomie" ? (
          <Shop snack={kind === "snack"} />
        ) : (
          <>
            <path
              d="M-20 346L84 317V485H-20ZM322 330l98 21v134H322Z"
              fill="var(--wall)"
            />
            <path
              d="M-15 338L88 307M318 318l104 24"
              fill="none"
              stroke="var(--roof)"
              strokeWidth="14"
            />
            {[
              [-5, 365],
              [45, 349],
              [335, 353],
              [376, 365],
            ].map(([x, y]) => (
              <rect
                key={x}
                x={x}
                y={y}
                width="28"
                height="49"
                rx="2"
                fill="var(--glass)"
              />
            ))}
            <path
              d="M-10 435H80M330 432h85"
              stroke="var(--roof-edge)"
              strokeWidth="6"
            />
            {kind === "arrival" ? (
              <g>
                <rect
                  x="24"
                  y="262"
                  width="78"
                  height="33"
                  rx="5"
                  fill="#3e7268"
                />
                <text
                  x="63"
                  y="284"
                  textAnchor="middle"
                  fill="#fff7de"
                  fontSize="14"
                >
                  서울 SEOUL
                </text>
                <path d="M63 295v49" stroke="#6e8275" strokeWidth="5" />
              </g>
            ) : (
              <g>
                <rect
                  x="315"
                  y="283"
                  width="62"
                  height="33"
                  rx="6"
                  fill="#3e7268"
                />
                <text
                  x="346"
                  y="305"
                  textAnchor="middle"
                  fill="#fff7de"
                  fontSize="13"
                >
                  지하철
                </text>
                <path d="M346 316v42" stroke="#6e8275" strokeWidth="5" />
              </g>
            )}
          </>
        )}
        <path d="M0 480Q200 458 400 480V650H0Z" fill="var(--ground)" />
        <g stroke="var(--paving)" strokeWidth="1" opacity=".55">
          <path d="M0 513H400M0 560H400M0 623H400M155 480L78 650M245 480l77 170M200 480v170" />
        </g>
        <path
          d="M0 480h83M316 480h84"
          stroke="var(--roof-edge)"
          strokeWidth="5"
        />
        <Tree x={16} y={390} scale={0.85} />
        <Tree x={386} y={391} scale={0.85} />
        {prestige && (
          <g className="prestige-garden">
            <Tree x={53} y={414} scale={0.62} />
            <Tree x={345} y={414} scale={0.62} />
            <path
              d="M18 505v-55M382 505v-55"
              stroke="#806450"
              strokeWidth="4"
            />
            <circle cx="18" cy="450" r="10" fill="#efc281" />
            <circle cx="382" cy="450" r="10" fill="#efc281" />
            <path
              d="M0 575Q45 550 65 583M337 583q20-33 63-8"
              fill="none"
              stroke="var(--foliage)"
              strokeWidth="15"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
