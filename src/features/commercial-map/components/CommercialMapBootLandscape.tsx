import { useId, useState } from "react";

interface Props {
  done: boolean[];
  current: number;
  highlight: boolean;
}

// A single path per field. These curves are decorative and independent of the 3D scene.
const west = Array.from(
  { length: 18 },
  (_, n) =>
    `M-30 ${215 + n * 9}C${239 + n * 8} ${156 + n * 16} 490 ${284 + n * 2} 795 265`,
).join("");
const east = Array.from(
  { length: 26 },
  (_, n) =>
    `M1630 ${175 + n * 11}C${1307 - n * 2} ${116 + n * 14} ${1111 + n * 14} ${242 + n * 10} ${845 + n * 16} ${288 + n * 11}`,
).join("");
const foreground = Array.from(
  { length: 16 },
  (_, n) =>
    `M${814 + n * 3} 270C${994 + n * 11} ${335 - n * 4} ${753 + n * 33} ${378 + n * 4} ${378 + n * 86} 500`,
).join("");

export function CommercialMapBootLandscape({
  done,
  current,
  highlight,
}: Props) {
  const prefix = useId();
  const ref = (name: string) => "#" + prefix + name;
  const paint = (name: string) => "url(" + ref(name) + ")";
  const [data, structure, prepared, controls] = done;
  // A second mount with cached marks starts in the settled pose.
  const [fresh] = useState(() => !done.some(Boolean));
  const [x, y] = [
    [800, 270],
    [615, 360],
    [1076, 257],
    [800, 270],
  ][current];

  return (
    <div
      className="boot-landscape"
      data-arrival={fresh || undefined}
      aria-hidden="true"
    >
      <svg
        className="boot-landscape__field"
        viewBox="0 0 1600 500"
        preserveAspectRatio="none"
        fill="none"
        focusable="false"
      >
        <defs>
          <linearGradient id={prefix + "ridge"} x2=".1" y2="1">
            <stop stopColor="#095267" />
            <stop offset="1" stopColor="#051831" />
          </linearGradient>
          <linearGradient id={prefix + "land"} x2="0" y2="1">
            <stop stopColor="#18877c" />
            <stop offset=".42" stopColor="#07515c" />
            <stop offset="1" stopColor="#051927" />
          </linearGradient>
          <linearGradient id={prefix + "rows"} x2=".2" y2="1">
            <stop stopColor="#c4ffb4" />
            <stop offset=".32" stopColor="#5ce6b8" />
            <stop offset="1" stopColor="#1d787e" />
          </linearGradient>
          <linearGradient id={prefix + "gold"}>
            <stop stopColor="#e99521" />
            <stop offset=".55" stopColor="#ffdc78" />
            <stop offset=".91" stopColor="#ffb72b" />
            <stop offset="1" stopColor="#fffce0" />
          </linearGradient>
          <linearGradient id={prefix + "fade"} x2="0" y2="1">
            <stop offset=".48" stopColor="#041222" stopOpacity="0" />
            <stop offset=".74" stopColor="#041222" stopOpacity=".25" />
            <stop offset=".96" stopColor="#041222" />
          </linearGradient>
          <radialGradient id={prefix + "dawn"}>
            <stop stopColor="#fff7bf" />
            <stop offset=".15" stopColor="#ffc33b" stopOpacity=".79" />
            <stop offset=".48" stopColor="#ed8621" stopOpacity=".39" />
            <stop offset="1" stopColor="#db751a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={prefix + "light"}>
            <stop stopColor="#ffffd5" />
            <stop offset=".1" stopColor="#ffe687" />
            <stop offset=".36" stopColor="#ffbb17" stopOpacity=".52" />
            <stop offset="1" stopColor="#ff8a00" stopOpacity="0" />
          </radialGradient>
          <path
            id={prefix + "trail"}
            pathLength="1"
            d="M105 478C313 314 994 400 800 270"
          />
          <g id={prefix + "point"}>
            <ellipse rx="46" ry="20" fill={paint("light")} />
            <ellipse
              rx="7"
              ry="4"
              stroke="#ffdc78"
              strokeWidth="2"
              fill="#072634"
            />
            <ellipse rx="3.5" ry="2" fill="#fffadc" />
          </g>
          <path
            id={prefix + "crest"}
            d="M-12 113C318 308 411 108 806 257C1073 296 1341 63 1612 125"
          />
          <path
            id={prefix + "contour"}
            d="M-60 106C239 17 363 143 523 121S597 36 552-8S429-69 511-150"
          />
        </defs>

        <g stroke="#57a5bb" opacity=".13" strokeWidth="1.15">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <use
              key={n}
              href={ref("contour")}
              transform={
                "translate(" + (-n * 20 - 180) + " " + (n * 12 - 5) + ")"
              }
            />
          ))}
          <g transform="translate(1770 85) scale(-.87 .78)">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <use
                key={n}
                href={ref("contour")}
                transform={"translate(" + n * 19 + " " + -n * 13 + ")"}
              />
            ))}
          </g>
        </g>
        <path
          d="M0 171C261 291 396 137 686 242S1180 137 1600 104V500H0Z"
          fill={paint("ridge")}
        />
        <g stroke="#50b7b0" strokeWidth="1.2" opacity=".46">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <use
              key={n}
              href={ref("crest")}
              transform={"translate(0 " + n * 5 + ")"}
            />
          ))}
        </g>
        <ellipse
          className="boot-landscape__sun"
          cx="800"
          cy="252"
          rx="438"
          ry="83"
          fill={paint("dawn")}
          opacity={prepared ? 1 : 0.62}
        />
        <path
          d="M0 212C291 143 512 284 800 262S1191 206 1600 175V500H0Z"
          fill={paint("land")}
        />
        <path
          d="M0 212C291 143 512 284 800 262S1191 206 1600 175"
          stroke="#9beecc"
          strokeWidth="2"
        />
        <g
          className="boot-landscape__rows"
          stroke={paint("rows")}
          strokeWidth="1.5"
          opacity={structure ? 0.88 : 0.53}
        >
          <path d={west} />
        </g>
        <path
          d="M1600 175Q1368 127 1036 239T331 331Q121 320 0 397V500H1600Z"
          fill="#062f43"
        />
        <g
          className="boot-landscape__rows"
          stroke={paint("rows")}
          opacity={prepared ? 0.98 : 0.6}
          strokeWidth="2.4"
        >
          <path d={east} />
        </g>
        <path
          d="M0 375C196 305 507 391 775 270C1145 278 1118 440 1600 440V500H0Z"
          fill="#062635"
        />
        <g
          className="boot-landscape__rows"
          stroke={paint("rows")}
          opacity={structure ? 0.9 : 0.58}
          strokeWidth="1.65"
        >
          <path d={foreground} />
        </g>
        <g stroke="#b1fff1" strokeWidth="1.3" opacity={data ? 0.65 : 0.35}>
          <path d="M800 271Q491 282 331 222T0 249M800 270C952 309 1020 251 1170 248S1434 343 1600 274" />
        </g>
        <g
          fill="#072439"
          stroke="#ffe294"
          strokeWidth="2"
          opacity={data ? 1 : 0.74}
        >
          <ellipse cx="491" cy="258" rx="6" ry="4" />
          <ellipse cx="1076" cy="257" rx="6" ry="4" />
        </g>
        <g strokeLinecap="round">
          <use
            href={ref("trail")}
            stroke="#ff9919"
            strokeWidth="30"
            opacity=".1"
          />
          <use
            href={ref("trail")}
            stroke="#ffac24"
            strokeWidth="14"
            opacity=".21"
          />
          <use href={ref("trail")} stroke={paint("gold")} strokeWidth="5" />
          <use href={ref("trail")} stroke="#fff6a6" strokeWidth="1.6" />
          <use
            className="boot-landscape__trace"
            href={ref("trail")}
            stroke="#fffbee"
            strokeWidth="6"
          />
          <use
            className="boot-landscape__trace boot-landscape__spark"
            href={ref("trail")}
            stroke="#fff9ae"
            strokeWidth="13"
          />
        </g>
        <use href={ref("point")} x="615" y="360" />
        <ellipse cx="800" cy="269" rx="172" ry="30" fill={paint("light")} />
        <g stroke="#ffdc79" strokeWidth="1.8">
          <ellipse cx="800" cy="270" rx="64" ry="11" opacity=".86" />
          <ellipse
            cx="800"
            cy="270"
            rx="107"
            ry="19"
            opacity={controls ? 1 : 0.36}
          />
          <ellipse
            className="boot-landscape__echo"
            cx="800"
            cy="270"
            rx="138"
            ry="25"
          />
        </g>
        {highlight && (
          <ellipse
            className="commercial-map-boot__beacon"
            cx={x}
            cy={y}
            rx="69"
            ry="34"
            fill={paint("light")}
          />
        )}
        <path d="M0 -1H1600V510H0Z" fill={paint("fade")} />
      </svg>
    </div>
  );
}
