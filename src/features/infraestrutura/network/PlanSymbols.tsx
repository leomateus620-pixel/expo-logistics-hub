import { HYDROLOGICAL_PRESENTATION_PALETTE as palette } from "@/features/commercial-map/data/hydrologicalPresentation";

export function PlanSymbols({ id }: { id: string }) {
  return (
    <defs>
      <g
        id={id + "hydrant"}
        stroke="#fff"
        strokeWidth=".32"
        fill={palette.nodes.HYDRANT.top}
      >
        <path d="M-1.4 1.9H1.4M-.95 1.8v-3.05a1 1 0 0 1 1.9 0V1.8M-1.35-1.1h2.7M-1 .5h-1v-1h1M1-.5h1v1H1" />
        <circle r=".46" fill={palette.nodes.HYDRANT.body} />
      </g>
      <g id={id + "well"}>
        <circle r="1.95" fill="#0c3450" stroke="#e2f5ff" strokeWidth=".4" />
        <circle
          r="1"
          fill="#8eeaff"
          stroke={palette.nodes.WELL.ring}
          strokeWidth=".25"
        />
      </g>
      <g
        id={id + "reservoir"}
        stroke="#eaf8ff"
        strokeWidth=".31"
        fill={palette.nodes.RESERVOIR.body}
      >
        <path d="M-1.7-1.25Q0-2.5 1.7-1.25V.7Q0 1.7-1.7.7ZM-1 1v1m2-1v1" />
        <path d="M-1.7-1.25Q0-.25 1.7-1.25" fill="none" />
      </g>
      <g
        id={id + "irrigation"}
        stroke="#83edd6"
        strokeWidth=".3"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M0 1V0m0-.4-.7-.9m.7.9.7-.9M0-.85v-1" />
        <circle r=".45" fill="#0c5364" />
      </g>
      <path
        id={id + "supply"}
        d="M0-1.8 1.8 0 0 1.8-1.8 0Z"
        fill={palette.nodes.SUPPLY_ENTRY.body}
        stroke="#e8f7fb"
        strokeWidth=".42"
      />
      <circle
        id={id + "tap"}
        r=".67"
        fill="#83dbff"
        stroke="#0a344e"
        strokeWidth=".2"
      />
      <path
        id={id + "valve"}
        d="M-1 1V-1l2 2v-2Z"
        fill={palette.nodes.VALVE.body}
        stroke="#fff0ce"
        strokeWidth=".19"
      />
      <circle
        id={id + "connection"}
        r=".46"
        fill="#eaf7ff"
        stroke="#034c73"
        strokeWidth=".16"
      />
      <circle id={id + "other"} r=".8" fill="#e4edf2" />
      <g id={id + "legacy"} stroke="#d8dbe7" strokeWidth=".38" fill="#556074">
        <path d="M0 -1.65 1.65 0 0 1.65 -1.65 0Z" />
        <circle r=".35" fill="#fff" />
      </g>
      <g id={id + "transformer"}>
        <circle r="2.14" fill="#ffdc88" stroke="#092343" strokeWidth=".35" />
        <path d="M.3-1.6-1 .15h.82L-.35 1.6 1-.2H.13Z" fill="#153458" />
      </g>
      <g
        id={id + "pole"}
        stroke="#ade3ff"
        strokeWidth=".29"
        strokeLinecap="round"
      >
        <path d="M-.71-.48H.71M0-.9V.75M-.47.75H.47" />
      </g>
    </defs>
  );
}
