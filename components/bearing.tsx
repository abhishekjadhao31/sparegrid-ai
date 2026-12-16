export function Bearing() {
  return (
    <figure className="blueprint relative rounded-2xl border border-teal-200/20 p-5 text-teal-200">
      <figcaption className="label flex justify-between">
        <span>Demo part / 01</span>
        <span>6205-2RS</span>
      </figcaption>
      <svg
        viewBox="0 0 420 310"
        aria-label="Illustrative ball bearing cross section"
        role="img"
      >
        <defs>
          <linearGradient id="steel" x2="1" y2="1">
            {[
              "#528193",
              "#efffff",
              "#6395a7",
              "#16384b",
              "#bdebeb",
              "#426078",
            ].map((c, i) => (
              <stop key={c} offset={i / 5} stopColor={c} />
            ))}
          </linearGradient>
          <radialGradient id="ball" cx=".32" cy=".25" r=".8">
            <stop stopColor="white" />
            <stop offset=".55" stopColor="#86b9c5" />
            <stop offset="1" stopColor="#0a2034" />
          </radialGradient>
        </defs>
        <g transform="translate(210 155)" stroke="currentColor" fill="none">
          <circle r="147" strokeDasharray="1 5" />
          <path
            d="M-200 0H200 M0 -155V155"
            strokeDasharray="6 4"
            opacity=".5"
          />
          <circle r="92" stroke="#061727" strokeWidth="72" />
          {[119, 65].map((r) => (
            <circle key={r} r={r} stroke="url(#steel)" strokeWidth="20" />
          ))}
          {[55, 75, 109, 129].map((r) => (
            <circle key={r} r={r} />
          ))}
          {Array.from({ length: 14 }, (_, i) => (
            <circle
              key={i}
              transform={`rotate(${(360 * i) / 14})`}
              cx="92"
              r="16"
              fill="url(#ball)"
            />
          ))}
          <path d="M70 -71L145 -123H197 M-61 67L-145 123H-197" />
          <circle cx="70" cy="-71" r="4" fill="orange" />
        </g>
      </svg>
      <div className="flex items-center justify-between text-sm">
        <strong className="text-white">Ball bearing</strong>
        <span className="text-amber-300">2 local leads</span>
      </div>
    </figure>
  );
}
