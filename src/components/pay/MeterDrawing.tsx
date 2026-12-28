/** The front of the meter, showing where its number is. The label follows what is typed. */
export function MeterDrawing({ number }: { number: string }) {
  const label = number.trim().toUpperCase().slice(0, 16) || 'PWR-HYD-1002';
  return (
    <svg
      viewBox="0 0 320 360"
      role="img"
      aria-label="A smart meter. Its number is printed on the label below the screen."
      className="mx-auto hidden w-full max-w-[320px] md:block"
    >
      <rect x="20" y="8" width="280" height="300" rx="22" fill="#E9EFEA" />
      <rect x="20" y="8" width="280" height="300" rx="22" fill="none" stroke="#B9C8BF" strokeWidth="3" />
      <circle cx="42" cy="30" r="5" fill="#9DB0A5" />
      <circle cx="278" cy="30" r="5" fill="#9DB0A5" />
      <rect x="48" y="46" width="224" height="112" rx="10" fill="#0A1F18" />
      <rect x="56" y="54" width="208" height="96" rx="5" fill="#C8DDB4" />
      <g fill="#0A1F18" className="meter-digits" fontWeight="700">
        <text x="68" y="76" fontSize="12">THIS MONTH</text>
        <text x="252" y="110" fontSize="32" textAnchor="end">142.4</text>
        <text x="252" y="138" fontSize="14" textAnchor="end">units</text>
        <text x="68" y="138" fontSize="14">Live cost ₹</text>
      </g>
      <rect x="48" y="178" width="224" height="58" rx="6" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="4" />
      <text x="160" y="198" fontSize="12" textAnchor="middle" fill="#475569" fontWeight="600">
        METER NUMBER
      </text>
      <text
        x="160"
        y="223"
        fontSize="20"
        textAnchor="middle"
        fill="#0A1F18"
        fontWeight="700"
        className="meter-digits"
      >
        {label}
      </text>
      <circle cx="62" cy="268" r="6" fill="#10B981" />
      <text x="76" y="273" fontSize="14" fill="#334155" fontWeight="600">Power</text>
      <circle cx="150" cy="268" r="6" fill="#EF4444" />
      <text x="164" y="273" fontSize="14" fill="#334155" fontWeight="600">Pulse</text>
      <rect x="44" y="308" width="232" height="34" rx="6" fill="#0A1F18" />
      {[82, 134, 186, 238].map((x) => (
        <g key={x}>
          <circle cx={x} cy="325" r="9" fill="#E8C77A" />
          <rect x={x - 6} y="323.5" width="12" height="3" fill="#6B5522" />
        </g>
      ))}
    </svg>
  );
}
