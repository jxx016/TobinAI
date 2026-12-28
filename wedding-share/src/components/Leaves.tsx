export function Leaves() {
  const floral = (
    // Decorative corner art; keep the file small and cached.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/floral-corner.webp" alt="" />
  );

  return (
    <>
      <span className="leaf tl">{floral}</span>
      <span className="leaf tr">{floral}</span>
      <span className="leaf bl">{floral}</span>
      <span className="leaf br">{floral}</span>
    </>
  );
}
