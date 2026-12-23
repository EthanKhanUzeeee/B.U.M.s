import { BaseIcon } from './Icons'
import { ICON_DRAWINGS, resolveIconKey } from './item-icons'

type ItemIconProps = {
  value: string | undefined
  className?: string
}

export function ItemIcon({ value, className = 'h-5 w-5' }: ItemIconProps) {
  const key = resolveIconKey(value)
  return (
    <BaseIcon className={className} data-icon={key}>
      {ICON_DRAWINGS[key]}
    </BaseIcon>
  )
}
