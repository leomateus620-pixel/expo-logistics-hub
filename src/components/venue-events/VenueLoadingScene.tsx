import { useId } from "react";
import { AgendaWordmark } from "@/components/brand/AgendaWordmark";
import { LoadingScene } from "@/components/loading/LoadingScene";
import { getVenueWorkspace, isVenueWorkspaceId } from "./venueWorkspaces";

function VenueElevation({ venue }: { venue?: string }) {
  const id = useId();
  const roof = "M48 109Q135 22 240 22T432 109";
  return (
    <svg
      viewBox="0 0 480 242"
      data-venue={venue}
      focusable="false"
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id + "blue"} x2="0" y2="1">
          <stop stopColor="#5482ba" stopOpacity=".68" />
          <stop offset="1" stopColor="#183757" stopOpacity=".28" />
        </linearGradient>
        <linearGradient id={id + "gold"} x2="0" y2="1">
          <stop stopColor="#e49225" />
          <stop offset=".64" stopColor="#ffdc68" />
          <stop offset="1" stopColor="#fff8ca" />
        </linearGradient>
        <linearGradient id={id + "floor"} x2="0" y2="1">
          <stop stopColor="#ffd468" stopOpacity=".64" />
          <stop offset="1" stopColor="#e59a3f" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + "light"}>
          <stop stopColor="#ffcc56" stopOpacity=".62" />
          <stop offset="1" stopColor="#ffac48" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx="240"
        cy="155"
        rx="208"
        ry="87"
        fill={"url(#" + id + "light)"}
        opacity=".32"
      />
      <g stroke="#5384ae" strokeWidth="1.25" opacity=".56">
        <path d="M40 186H5L47 172H79M440 186H475L433 172H401M23 169V121M457 169V121" />
        <path d="M7 120Q23 109 39 120M441 120Q457 109 473 120" />
      </g>
      <path d="M9 121H37M443 121H471" stroke="#ffdf98" strokeWidth="2" />
      <path d="M48 109Q135 22 240 22T432 109Z" fill={"url(#" + id + "blue)"} />
      <g stroke="#8eb5db" strokeWidth="1.4">
        <path
          d="M62 109Q140 32 240 32T418 109M111 109Q166 32 240 32T369 109M179 109Q206 32 240 32T301 109M240 32V109"
          opacity=".6"
        />
        <path d="M83 109V185H397V109M99 109V185M381 109V185M132 114V184M348 114V184" />
        <path
          d="M98 137H131M349 137H382M98 149H131M349 149H382M115 149V185M365 149V185"
          opacity=".6"
        />
        <path
          d="M46 109H434L424 116H56ZM71 185H409L423 192H57Z"
          fill="#244e78"
        />
        <path d="M13 192H467M53 200H427M101 208H379" opacity=".5" />
      </g>
      <path d={roof} stroke="#e9ba59" strokeWidth="2" />
      <path
        className="venue-elevation__arch"
        d={roof}
        stroke="#ffe499"
        pathLength="1"
        strokeWidth="3.2"
      />
      <path
        d="M89 118H126V182H89ZM354 118H391V182H354Z"
        fill={"url(#" + id + "gold)"}
        opacity=".22"
      />
      <path
        d="M149 185V148H331V185M171 148V185M309 148V185"
        stroke="#9bbadd"
        strokeWidth="2"
      />
      <path
        d="M155 127H325L348 141H132Z"
        fill="#436489"
        stroke="#bed8ef"
        strokeWidth="1.8"
      />
      <path d="M132 141H348V147H132Z" fill="#142e4b" stroke="#b8cbe6" />
      <path
        className="venue-elevation__table"
        d="M132 141H348M145 168H199M281 168H335M151 169V184M193 169V184M287 169V184M329 169V184"
        stroke="#ffe19a"
        strokeWidth="2.7"
      />
      <path
        d="M216 186V166A24 24 0 0 1 264 166V186Z"
        fill={"url(#" + id + "gold)"}
        stroke="#ffedaf"
        strokeWidth="2"
      />
      <path d="M240 145V186" stroke="#915226" strokeWidth="1.6" />
      <g className="venue-elevation__door">
        <ellipse
          cx="240"
          cy="183"
          rx="97"
          ry="62"
          fill={"url(#" + id + "light)"}
        />
        <path d="M217 186H263L303 240H177Z" fill={"url(#" + id + "floor)"} />
      </g>
      <path d="M204 186H276" stroke="#fff3ba" strokeWidth="3" />
    </svg>
  );
}

interface Props {
  label: string;
  venueSlug?: string;
  querying?: boolean;
}

export function VenueLoadingScene({
  label,
  venueSlug,
  querying = false,
}: Props) {
  const venue = isVenueWorkspaceId(venueSlug)
    ? getVenueWorkspace(venueSlug)
    : null;
  return (
    <LoadingScene
      scene={querying ? "program" : "venue"}
      title={<AgendaWordmark variant="venue" scale="display" />}
      message={label}
      settled={querying}
      detail={
        venue
          ? `${venue.shortLabel} · Acesso conforme as permissões da organização.`
          : "Acesso conforme as permissões da organização."
      }
    >
      <VenueElevation venue={venue?.id} />
    </LoadingScene>
  );
}
