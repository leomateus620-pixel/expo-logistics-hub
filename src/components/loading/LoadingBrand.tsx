import { useId } from "react";

// Compact vector rendition of public/alvorada/fenasoja-symbol-official.png.
// Its gaps and four planted rows stay legible even before assets can be decoded.
function LoadingSymbol() {
  const id = useId();
  const green = "url(#" + id + "field)";
  return (
    <svg viewBox="0 0 360 360" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id + "sky"} x1=".1" y1="1" x2=".8" y2=".2">
          <stop stopColor="#009ce3" />
          <stop offset="1" stopColor="#62dffc" />
        </linearGradient>
        <radialGradient id={id + "sun"} cx=".57" cy=".86" r=".88">
          <stop stopColor="#fff883" />
          <stop offset="1" stopColor="#ffdb00" />
        </radialGradient>
        <linearGradient id={id + "field"} x1=".35" y1="1" x2=".65" y2="0">
          <stop stopColor="#00723e" />
          <stop offset=".57" stopColor="#20a13f" />
          <stop offset="1" stopColor="#a5cf20" />
        </linearGradient>
        <linearGradient id={id + "amber"} x2=".5" y2="1">
          <stop stopColor="#ffc312" />
          <stop offset="1" stopColor="#db6b00" />
        </linearGradient>
      </defs>
      <path
        fill={"url(#" + id + "sky)"}
        d="M24 134A164 164 0 0 1 316 94Q161 46 24 134Z"
      />
      <path
        fill={"url(#" + id + "amber)"}
        d="M22 151Q65 120 109 108Q85 136 82 174Q50 181 20 193Q14 186 22 151M231 91Q284 95 327 113Q346 153 340 193Q309 180 278 174Q276 118 231 91"
      />
      <path
        fill={"url(#" + id + "sun)"}
        d="M97 171A84 84 0 0 1 264 171Q178 157 97 171"
      />
      <path
        fill={green}
        d="M20 210Q78 184 145 178Q76 218 61 289Q29 256 20 210M76 300Q92 214 171 177Q198 175 223 177Q128 228 132 333Q100 322 76 300M151 337Q143 239 239 180L284 188Q207 243 210 336Q180 343 151 337M229 332Q226 249 299 193Q322 199 340 210Q318 301 229 332"
      />
    </svg>
  );
}

export function LoadingBrand() {
  return (
    <span className="loading-brand">
      <LoadingSymbol />
      <span>FENASOJA</span>
      <b>2028</b>
    </span>
  );
}
