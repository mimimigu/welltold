import type { EngineInterface } from 'claude-code'

import { openLink } from './register'
import type { Kit } from './register'
import type { Entry, Log, More, Page } from '../types'
import { tx } from './lang'
import type { Halt } from './text'

/** 完整版在这里接上事项页和洞察。免费版没有，同样的名字，什么都不做。 */
export const parsePage = (_file: string, _path: string): Page | null => null
export const haltNow = (_more: More): Halt => ''
export const isPaging = (_matter: string) => false
export const nowOf = (_log: Log, _matter: string, _mine: readonly Entry[]) => ''
export async function loadMore(_$: EngineInterface): Promise<More> {
  return {}
}
export async function startMore(_$: EngineInterface) {}
export async function relistPages(_$: EngineInterface, _base: string) {}
export async function writePage(_$: EngineInterface, _matter: string): Promise<string> {
  return ''
}
export function soonMore(_$: EngineInterface) {}
export function drawTopic(_$: EngineInterface, _kit: Kit, _mine: readonly Entry[], _talk: Entry | undefined) {
  return { what: '', isWritten: false, lead: null, parts: null }
}
export async function drawMoreTab(_$: EngineInterface, { Box }: Kit) {
  return <Box />
}

const HOME = 'https://welltold.mimimigu.com'
/** 设置页最上面的一行：说清这是哪一份，完整版在哪。 */
export function drawAccount($: EngineInterface, kit: Kit) {
  const { frame, Box, say, drawQuiet } = kit
  return (
    <Box {...frame} gap={0.6}>
      {say(tx('这是免费版。完整版会把每件事写成一页来龙去脉，还多一个“洞察”。', 'This is the free edition. The full edition also writes up the story behind each topic and adds Insights.'))}
      <Box flexDirection="row">{drawQuiet('home', tx('看看完整版', 'See the full edition'), () => openLink($, HOME), 'right')}</Box>
    </Box>
  )
}
