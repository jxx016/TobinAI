export function Leaves() {
  return (
    <>
      <span className="leaf tr">
        {/* Decorative corner art; keep the file small and cached. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/floral-corner.webp" alt="" />
      </span>
      <span className="leaf bl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/floral-corner-bl.webp" alt="" />
      </span>
    </>
  );
}
