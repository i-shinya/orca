import type { LucideProps } from 'lucide-react'
import { OrcaLogo } from '@/components/icons/OrcaLogo'
import { cn } from '@/lib/class-names'

export function OrcaLogoSettingsIcon({ className }: LucideProps): React.JSX.Element {
  return <OrcaLogo className={cn('object-contain invert dark:invert-0', className)} />
}
