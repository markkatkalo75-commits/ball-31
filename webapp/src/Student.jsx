// Иллюстрация для заставки: школьник держит бланк ОГЭ с оценкой 31/31
export default function Student() {
  return (
    <svg className="student" viewBox="0 0 320 360" role="img" aria-label="Школьник держит работу ОГЭ, проверенную на 31 балл из 31">
      {/* тело */}
      <path d="M78 360c4-70 34-112 82-112s78 42 82 112z" fill="#2E4A9E" />
      <path d="M138 250l22 30 22-30" fill="none" stroke="#F7F9FD" strokeWidth="6" strokeLinejoin="round" />
      {/* шея и голова */}
      <rect x="146" y="200" width="28" height="40" rx="10" fill="#F2C9A6" />
      <ellipse cx="160" cy="160" rx="54" ry="60" fill="#F7D5B5" />
      {/* волосы */}
      <path d="M104 150c-6-52 30-82 62-80 40 2 62 30 52 74-10-22-30-34-56-30-26 4-40 20-58 36z" fill="#3B2A22" />
      {/* лицо */}
      <circle cx="140" cy="164" r="5.5" fill="#23262E" />
      <circle cx="182" cy="164" r="5.5" fill="#23262E" />
      <path d="M140 192c12 12 30 12 42 0" fill="none" stroke="#23262E" strokeWidth="4.5" strokeLinecap="round" />
      <ellipse cx="124" cy="184" rx="9" ry="5" fill="#F4A3A3" opacity=".7" />
      <ellipse cx="198" cy="184" rx="9" ry="5" fill="#F4A3A3" opacity=".7" />
      {/* бланк */}
      <g transform="rotate(-6 160 290)">
        <rect x="70" y="214" width="180" height="140" rx="4" fill="#FFFFFF" stroke="#C9D6EA" strokeWidth="2" />
        <text x="86" y="242" className="sheet-head">ОГЭ · Математика</text>
        {[262, 280, 298, 316, 334].map((y) => (
          <line key={y} x1="86" y1={y} x2={y > 290 ? 150 : 180} y2={y} stroke="#9FB3D9" strokeWidth="3" strokeLinecap="round" />
        ))}
        <ellipse cx="192" cy="300" rx="38" ry="30" fill="none" stroke="#D7263D" strokeWidth="4" />
        <text x="192" y="296" textAnchor="middle" className="sheet-mark">31/31</text>
        <text x="192" y="322" textAnchor="middle" className="sheet-five">5</text>
      </g>
      {/* руки */}
      <ellipse cx="72" cy="318" rx="16" ry="14" fill="#F2C9A6" />
      <ellipse cx="250" cy="236" rx="16" ry="14" fill="#F2C9A6" />
    </svg>
  );
}
