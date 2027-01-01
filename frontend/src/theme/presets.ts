export type ThemePreset = Readonly<{
  id: string
  label: string
  description: string
  accent: string
  fill: string
  tint: string
  background: string
  onFill: string
  available: boolean
}>

// Палитры для превью. Недоступные темы пока не применяются к приложению.
export const themePresets: readonly ThemePreset[] = [
  {
    id: 'anime',
    label: 'Аниме',
    description: 'Мятные оттенки',
    accent: '#287368',
    fill: '#A4DFD5',
    tint: '#E5F9F0',
    background: '#F4F6F7',
    onFill: '#194B44',
    available: true,
  },
  {
    id: 'ink',
    label: 'Чернила',
    description: 'Чернильно-сиреневые оттенки',
    accent: '#62518D',
    fill: '#DCD2F4',
    tint: '#F1EBFA',
    background: '#F5F5FA',
    onFill: '#3F3464',
    available: false,
  },
  {
    id: 'sky',
    label: 'Небо',
    description: 'Небесно-голубые оттенки',
    accent: '#285B92',
    fill: '#C4DAF4',
    tint: '#EAF2FD',
    background: '#F3F6FB',
    onFill: '#183E6C',
    available: false,
  },
  {
    id: 'warm-leaf',
    label: 'Тёплый лист',
    description: 'Тёплые терракотовые оттенки',
    accent: '#8B4F35',
    fill: '#F4D6BD',
    tint: '#FFF1E7',
    background: '#F7F5F0',
    onFill: '#663B29',
    available: false,
  },
]
