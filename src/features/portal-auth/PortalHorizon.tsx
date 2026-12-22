import { useId } from "react";

// The sweep of the foreground rows follows the institution's four green furrows.
// Keep the moonless sky and the disk separate so the sun stays round in portrait.
export function PortalHorizon() {
  const id = useId();
  return (
    <div className="portal-horizon" aria-hidden="true">
      <div className="portal-horizon__sun" />
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        fill="none"
        focusable="false"
      >
        <defs>
          <linearGradient id={id + "ridge"} x2="0" y2="1">
            <stop stopColor="#632d23" />
            <stop offset="1" stopColor="#1b3340" />
          </linearGradient>
          <linearGradient id={id + "field"} x1=".5" y1="0" x2=".44" y2="1">
            <stop stopColor="#98723a" />
            <stop offset=".2" stopColor="#316058" />
            <stop offset="1" stopColor="#062839" />
          </linearGradient>
          <linearGradient id={id + "row"} x1=".4" y1=".05" x2=".6" y2="1">
            <stop stopColor="#ce9847" />
            <stop offset=".1" stopColor="#437461" />
            <stop offset=".65" stopColor="#124b48" />
            <stop offset="1" stopColor="#083043" />
          </linearGradient>
          <radialGradient id={id + "flare"}>
            <stop stopColor="#fff7ab" />
            <stop offset=".19" stopColor="#ffc352" stopOpacity=".82" />
            <stop offset=".54" stopColor="#ed8933" stopOpacity=".36" />
            <stop offset="1" stopColor="#ed8933" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id + "gold"}>
            <stop stopColor="#f9c121" stopOpacity="0" />
            <stop offset=".65" stopColor="#ffc251" />
            <stop offset="1" stopColor="#fffad9" />
          </linearGradient>
          <g id={id + "trees"} fill="#183541">
            <path d="M0 0V-4Q1-7 4-7Q6-13 12-9Q18-8 17-3L23-4Q20-8 25-10Q27-18 35-12Q40-12 42-6Q48-8 51-4Q51-11 59-9Q66-13 68-5L76-3Q81-10 86-4V0Z" />
          </g>
        </defs>
        <g fill="#ffca83" opacity=".34">
          <path d="M9 80Q202 87 301 111L136 91Z M123 95L341 120L220 109Z M641 130L839 133L726 135Z" />
          <path d="M1033 111Q1161 84 1439 50L1278 74Z M1091 104L1359 76L1173 100Z M1151 96L1294 87L1207 98Z" />
        </g>
        <path
          d="M0 106Q113 105 184 128T437 141T763 150T1114 107T1440 94V420H0Z"
          fill="#7f5148"
          opacity=".55"
        />
        <path
          d="M0 135Q81 116 209 146T456 152Q610 131 729 154T1073 143T1440 117V420H0Z"
          fill={"url(#" + id + "ridge)"}
        />
        <path
          d="M0 142Q242 189 561 168T963 157Q1290 166 1440 137V420H0Z"
          fill={"url(#" + id + "field)"}
        />
        <path
          d="M0 195C316 135 607 240 1124 164Q1270 141 1440 155V420H0Z"
          fill="#193e45"
        />
        <g opacity=".94">
          <use
            href={"#" + id + "trees"}
            transform="translate(165 188) scale(1.5)"
          />
          <use href={"#" + id + "trees"} transform="translate(294 190)" />
          <use
            href={"#" + id + "trees"}
            transform="translate(1048 176) scale(.8)"
          />
          <use
            href={"#" + id + "trees"}
            transform="translate(1185 159) scale(1.6)"
          />
        </g>
        <path
          d="M0 222C467 230 803 147 1440 155V420H0Z"
          fill={"url(#" + id + "row)"}
        />
        <path
          fill="#082738"
          d="M0 237Q293 224 469 198Q245 241 0 264ZM0 291Q344 212 600 188Q255 236 0 320ZM0 363Q235 242 700 177Q272 249 0 420ZM128 420Q348 246 774 170Q447 237 222 420ZM358 420Q500 249 836 166Q557 252 463 420ZM618 420Q668 240 889 163Q727 241 728 420ZM903 420Q849 254 955 159Q896 232 1022 420ZM1184 420Q992 261 1037 157Q1017 248 1339 420ZM1440 369Q1166 239 1129 155Q1197 238 1440 311ZM1440 282Q1289 223 1215 155Q1310 219 1440 246ZM1440 219L1315 155L1440 194Z"
        />
        <g
          className="portal-horizon__harvester"
          transform="translate(1087 155)"
          fill="#112839"
        >
          {/* The harvester on the right ridge echoes the closing Alvorada frame. */}
          <path d="M-12-32H36L45-23 33-19 29-7H11L2-2H-19L-26-20H-8ZM-18-33H39L34-39H-12Z" />
          <path d="M-19-12-58-1H-16ZM14-29 8-33 62-51 69-49 70-44 62-46Z" />
          <path d="M-23-18H-10L-8-9H-19Z" fill="#d78839" />
          <circle cx="-12" cy="-2" r="10" />
          <circle cx="24" cy="-2" r="7" />
          <path
            stroke="#112839"
            strokeWidth="3"
            d="M-59-1L-65-10M-59-1L-56-12M-59-1L-47-10M-66-10H-38L-23-4"
          />
          <path stroke="#f3ad58" strokeWidth="1.4" d="M-18-33H39M-27-20H-9" />
        </g>
        <path
          d="M0 237Q293 224 469 198M0 363Q235 242 700 177M358 420Q500 249 836 166M1184 420Q992 261 1037 157M1440 369Q1166 239 1129 155"
          stroke="#f8c161"
          strokeOpacity=".24"
          strokeWidth="1.5"
        />
        <path
          className="portal-horizon__trail"
          d="M889 163Q668 240 618 420"
          pathLength="1"
          stroke={"url(#" + id + "gold)"}
          strokeWidth="2"
        />
        <ellipse
          className="portal-horizon__dawn"
          cx="913"
          cy="155"
          rx="415"
          ry="112"
          fill={"url(#" + id + "flare)"}
        />
        <path
          d="M715 158Q905 148 1081 157Q906 153 715 158Z"
          fill="#fff6b3"
          opacity=".85"
        />
      </svg>
    </div>
  );
}
