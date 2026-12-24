export function Leaves() {
  const leaf = (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <g fill="none" stroke="#6d7a52" strokeWidth="1.6">
        <path d="M18 102c18-28 28-46 30-78" />
        <path d="M48 28c10 2 18 10 20 20-12 0-20-8-20-20z" fill="#8b9770" stroke="none" />
        <path d="M42 46c12 1 20 10 21 21-13-1-21-9-21-21z" fill="#7d8a62" stroke="none" />
        <path d="M36 66c12 2 19 11 19 22-12-1-20-10-19-22z" fill="#8b9770" stroke="none" />
        <path d="M28 86c10 3 16 11 16 21-11-1-17-10-16-21z" fill="#738056" stroke="none" />
        <path d="M50 40c-8 8-10 18-6 28" />
        <path d="M44 60c-8 7-10 16-6 25" />
      </g>
    </svg>
  );

  return (
    <>
      <span className="leaf tl">{leaf}</span>
      <span className="leaf tr">{leaf}</span>
      <span className="leaf bl">{leaf}</span>
      <span className="leaf br">{leaf}</span>
    </>
  );
}
