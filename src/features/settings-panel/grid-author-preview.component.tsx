/** Live SVG preview of recipe layers with per-op opacity. */
export function GridAuthorPreview({
  layers,
}: {
  layers: readonly { d: string; opacity: number }[]
}) {
  return (
    <div className="bg-chip border-line flex min-h-[min(42vh,380px)] flex-1 items-center justify-center rounded-md border p-2 lg:h-full lg:min-h-0">
      <svg viewBox="0 0 240 240" className="text-muted h-full max-h-full w-full" aria-hidden>
        <rect
          x={0}
          y={0}
          width={240}
          height={240}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
        />
        {layers.map((layer, i) =>
          layer.d ? (
            <path
              key={i}
              d={layer.d}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              opacity={layer.opacity}
            />
          ) : null,
        )}
      </svg>
    </div>
  )
}
