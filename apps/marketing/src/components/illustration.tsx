/** Original vector illustrations; conceptual examples, not screenshots of shipped software. */
export function Illustration({
  kind = "model",
  dark = false,
}: {
  kind?: string;
  dark?: boolean;
}) {
  return (
    <div className={`illustration ${dark ? "dark" : ""}`}>
      <svg
        viewBox="0 0 400 270"
        role="img"
        aria-label={`${kind} concept illustration`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g stroke="currentColor" strokeWidth="1.1">
          {kind === "model" || kind === "connect" ? (
            <>
              <path
                d="M115 90H180Q200 90 200 110V180H285M115 180H200M200 110H285"
                strokeDasharray="3 5"
              />
              <rect x="55" y="65" width="70" height="50" rx="4" />
              <rect x="55" y="155" width="70" height="50" rx="4" />
              <rect x="275" y="85" width="70" height="50" rx="4" />
              <rect x="275" y="155" width="70" height="50" rx="4" />
              <circle cx="200" cy="135" r="10" fill="currentColor" />
              <path d="M76 90h28M76 180h28M295 110h28M295 180h28" />
            </>
          ) : kind === "verify" ? (
            <>
              <circle cx="200" cy="135" r="80" strokeDasharray="3 5" />
              <circle cx="200" cy="135" r="29" />
              <path d="m187 134 10 11 18-22" />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <circle
                  key={i}
                  cx={200 + 80 * Math.cos((i * Math.PI) / 3)}
                  cy={135 + 80 * Math.sin((i * Math.PI) / 3)}
                  r="6"
                  fill={
                    i === 0
                      ? "currentColor"
                      : dark
                        ? "var(--inverse-background)"
                        : "var(--secondary)"
                  }
                />
              ))}
            </>
          ) : kind === "ownership" ? (
            <>
              <rect
                x="85"
                y="52"
                width="230"
                height="166"
                rx="4"
                strokeDasharray="4 5"
              />
              <rect x="135" y="92" width="130" height="85" rx="4" />
              <path d="M158 113h84M158 130h55M158 148h72" />
              <circle
                cx="315"
                cy="52"
                r="18"
                fill={dark ? "var(--inverse-background)" : "var(--secondary)"}
              />
              <path d="m307 52 6 6 10-12" />
            </>
          ) : kind === "release" ? (
            <>
              <path
                d="M85 190h230M110 190v-45h65v45M225 190V95h65v95M143 122v-44h114"
                strokeDasharray="4 5"
              />
              <circle cx="257" cy="78" r="25" />
              <path d="m246 78 8 8 14-17M125 162h34M240 115h35M240 132h35" />
            </>
          ) : (
            <>
              <rect x="85" y="65" width="230" height="145" rx="5" />
              <path d="M85 95h230M110 125l12 10-12 10M139 145h50M110 175h125" />
              <circle cx="103" cy="80" r="2" />
              <circle cx="114" cy="80" r="2" />
              <circle cx="125" cy="80" r="2" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
// @forge:code
// id: render_product_illustrations
// name: Render Product Illustrations
// description: Render original vector product illustrations explicitly distinguished from shipped
//   screenshots.
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
