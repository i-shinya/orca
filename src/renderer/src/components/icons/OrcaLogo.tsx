import logo from '../../../../../resources/logo.svg'
import forkBadge from '../../../../../resources/icon-source/fork-badge.svg'

// Fork mark: call sites invert the white logo for light mode, which would also
// invert a baked-in badge, so the badge is overlaid and keeps its amber color.
export function OrcaLogo({
  className,
  alt = ''
}: {
  className?: string
  alt?: string
}): React.JSX.Element {
  return (
    <span className="relative inline-flex shrink-0">
      <img src={logo} alt={alt} aria-hidden={alt === '' ? true : undefined} className={className} />
      <img
        src={forkBadge}
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-[14%] -bottom-[20%] aspect-square h-[64%] w-auto"
      />
    </span>
  )
}
