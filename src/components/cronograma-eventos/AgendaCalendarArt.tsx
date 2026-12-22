import { useId } from "react";

/** The blank gold day connects to the same rail used by the timeline. */
export function AgendaCalendarArt() {
  const id = useId();
  return (
    <svg
      className="agenda-calendar-art"
      viewBox="0 0 420 220"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id + "cover"} x1="0" y1=".2" x2="1" y2="1">
          <stop stopColor="#294fa8" />
          <stop offset="1" stopColor="#121d85" />
        </linearGradient>
        <linearGradient id={id + "gold"} x2=".5" y2="1">
          <stop stopColor="#ffe47c" />
          <stop offset="1" stopColor="#efaa0b" />
        </linearGradient>
        <radialGradient id={id + "shade"}>
          <stop stopColor="#253786" stopOpacity=".2" />
          <stop offset="1" stopColor="#253786" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        fill={"url(#" + id + "shade)"}
        cx="143"
        cy="188"
        rx="140"
        ry="20"
      />
      <g strokeWidth="2.2" stroke="#304d97">
        <rect x="55" y="48" width="160" height="140" rx="22" fill="#ccdaee" />
        <rect x="55" y="43" width="160" height="140" rx="22" fill="#eaf1ff" />
        <rect x="55" y="38" width="160" height="140" rx="22" fill="#fff" />
        <path
          fill={"url(#" + id + "cover)"}
          d="M55 77V60Q55 38 77 38H193Q215 38 215 60V77Z"
        />
      </g>
      <path
        d="M58 75Q84 53 128 67T211 58M64 76Q90 58 128 70T212 63M79 76Q96 64 125 73T212 67"
        stroke="#82baff"
        strokeWidth="1.3"
        opacity=".48"
      />
      <g fill="#081952" stroke="#4868bd" strokeWidth="1.4">
        <circle cx="96" cy="53" r="9" />
        <circle cx="175" cy="53" r="9" />
      </g>
      <g className="agenda-calendar-art__rings">
        <path d="M96 26V54M175 26V54" stroke="#132759" strokeWidth="13" />
        <path d="M96 26V54M175 26V54" stroke="#cfddf8" strokeWidth="9" />
        <path d="M94 26V52M173 26V52" stroke="#fff" strokeWidth="2.6" />
      </g>
      <g fill="#d7e4f7">
        <rect x="80" y="94" width="23" height="21" rx="5" />
        <rect x="123" y="94" width="23" height="21" rx="5" />
        <rect x="166" y="94" width="23" height="21" rx="5" />
        <rect x="80" y="132" width="23" height="21" rx="5" />
        <rect x="123" y="132" width="23" height="21" rx="5" />
      </g>
      <rect
        className="agenda-calendar-art__day"
        x="163"
        y="129"
        width="29"
        height="26"
        rx="7"
        fill={"url(#" + id + "gold)"}
        stroke="#dd9909"
        strokeWidth="1.5"
      />
      <path
        d="M161 162C199 159 249 178 249 140V54"
        stroke="#eabb50"
        strokeWidth="2.6"
      />
      <path
        className="agenda-calendar-art__trace"
        d="M161 162C199 159 249 178 249 140V54"
        pathLength="1"
        stroke="#ffa700"
        strokeWidth="3.2"
      />
      <g fill="#fff" strokeWidth="3">
        <circle cx="249" cy="54" r="6" stroke="#e7a00c" />
        <circle cx="249" cy="100" r="5" stroke="#3153a4" />
        <circle cx="249" cy="144" r="5" stroke="#089d7e" />
      </g>
      <g className="agenda-calendar-art__entries" strokeWidth="8">
        <path d="M272 52H370M272 67H338" stroke="#233f88" />
        <path d="M272 98H348M272 113H320" stroke="#6282b8" />
        <path d="M272 142H360M272 157H340" stroke="#94aed3" />
      </g>
    </svg>
  );
}
