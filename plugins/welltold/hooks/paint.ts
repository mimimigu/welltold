/**
 * 侧边栏的亮和暗。平时跟着 Claude 走，什么都不用管；本人指定了亮或者暗，就把元素表包一层：
 * 主题色名换成写死的颜色，没写颜色的字补上颜色，桌面版自己画的按钮和 Markdown 改成用我们的颜色画。
 * 只换侧边栏这一格，不碰 Claude 窗口别处的颜色。
 */
export type Look = 'auto' | 'light' | 'dark'

export const INKS = {
  light: { ground: '#ffffff', text: '#24221f', dim: '#726d65', edge: 'rgba(128,120,108,.4)', names: { text: '#24221f', claude: '#bd5a37', promptBorder: '#d8d4cb' } },
  dark: { ground: '#242422', text: '#eae7e0', dim: '#a6a198', edge: 'rgba(160,152,140,.45)', names: { text: '#eae7e0', claude: '#d97757', promptBorder: '#4b4944' } },
} as const

/** 侧边栏的底色；跟着 Claude 走时没有。 */
export const groundOf = (look: Look) => (look === 'auto' ? undefined : INKS[look].ground)

type Props = Record<string, any>
type Make = (props: Props) => any

/** 归纳里用得到的几样写法：小标题、列表、加粗、代码、链接（只留字）。 */
const inline = (text: string, Text: Make): unknown[] =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]*\))/).flatMap((part): unknown[] => {
    if (part === '') return []
    if (/^\*\*.+\*\*$/.test(part)) return [Text({ weight: 'semibold', children: part.slice(2, -2) })]
    if (/^`.+`$/.test(part)) return [Text({ mono: true, children: part.slice(1, -1) })]
    return [/^\[([^\]]+)\]\(/.exec(part)?.[1] ?? part]
  })
const markdown = (text: string, Box: Make, Text: Make) =>
  Box({
    flexDirection: 'column',
    gap: 0.6,
    children: text.split(/\n{2,}/).map(block =>
      Box({
        flexDirection: 'column',
        children: block.split('\n').filter(l => l.trim() !== '').map(line => {
          const [, head] = /^#+\s+(.*)$/.exec(line) ?? []
          const [, item] = /^\s*[-*]\s+(.*)$/.exec(line) ?? []
          const text = Text({ ...(head === undefined ? {} : { weight: 'semibold' }), children: inline(head ?? item ?? line, Text) })
          // 列表项折行以后，和第一行的字对齐
          return item === undefined ? text : Box({ flexDirection: 'row', alignItems: 'flex-start', gap: 0.8, children: [Text({ children: '•' }), Box({ flexGrow: 1, flexShrink: 1, width: 0, children: text })] })
        }),
      }),
    ),
  })

export const paint = <T extends object>(els: T, look: Look): T => {
  if (look === 'auto') return els
  const table = els as Record<string, Make>
  const make = (name: string): Make => table[name] as Make
  const ink = INKS[look]
  const colorOf = (c: unknown) => (typeof c === 'string' && c in ink.names ? ink.names[c as keyof typeof ink.names] : c)
  const Text: Make = ({ dimColor, color, ...rest }) => make('Text')({ ...rest, color: color !== undefined ? colorOf(color) : dimColor === true ? ink.dim : ink.text })
  const Box: Make = props => {
    const named = Object.fromEntries(['backgroundColor', 'borderColor'].flatMap(k => (props[k] === undefined ? [] : [[k, colorOf(props[k])]])))
    return make('Box')({ ...props, ...named })
  }
  // 只有字的按钮，桌面版会照 Claude 的主题画；换成我们自己画的一块。里面什么都没放时，传进来的是空数组
  const Button: Make = ({ dimColor, ...props }) =>
    [props['children'] ?? []].flat().length > 0 ? make('Button')(props) : make('Button')({
      ...props,
      plain: true,
      children: Box({
        ...(props['plain'] === true ? {} : { borderStyle: 'round', borderColor: ink.edge, paddingX: 1.1, paddingY: 0.25 }),
        children: Text({ dimColor, children: String(props['label'] ?? '') }),
      }),
    })
  const Markdown: Make = ({ text }) => markdown(String(text ?? ''), Box, Text)
  return { ...els, Text, Box, Button, Markdown } as T
}
