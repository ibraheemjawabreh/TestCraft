'use client'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
export function FilterSelect({
  label,
  name,
  value,
  options,
  ar,
  onChange,
}: {
  label: string
  name?: string
  value?: string
  options: Record<string, string>
  ar: boolean
  onChange?: (value: string) => void
}) {
  return (
    <Select
      dir={ar ? 'rtl' : 'ltr'}
      name={name}
      defaultValue={value && Object.hasOwn(options, value) ? value : Object.keys(options)[0]}
      onValueChange={onChange}
    >
      <SelectTrigger aria-label={label} className="w-auto min-w-32 gap-2">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="z-[70]">
        {Object.entries(options).map(([v, text]) => (
          <SelectItem key={v} value={v}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
