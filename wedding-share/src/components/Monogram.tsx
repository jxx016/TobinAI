export function Monogram({ names }: { names: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="monogram" src="/monogram.webp" alt={names || "John & Agnes"} />
  );
}
