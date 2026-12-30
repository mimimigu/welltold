import type { EngineInterface } from 'claude-code'

import { wx } from './lang'
import type { Said, Slip, WeekAsk } from './writer'
import { tellBrief, tellWeek } from './writer'

/**
 * 谁来写日记、事项页、周记和洞察：就在这台电脑上，请用户自己的 Claude 写。
 * 走的是 Claude Code 给插件的接口 $.model.complete：请求由 Claude Code 用当前会话的登录发出，这里拿不到、也不去碰登录凭证。
 * 不联系 welltold 的服务器。
 */
/**
 * 请一个不带会话上下文的模型写一份东西。写到字数上限断在半句上的不要，让它写短一点再来；没回答也再试一次。
 * patience 是最多等多久，isThinking 是让它先想再写。$ 传到别的文件，引擎只认 function 写的函数。
 */
export async function compose($: EngineInterface, model: string, prompt: string, most: number, patience = 180_000, isThinking = false): Promise<Said> {
  let why = ''
  let extra = ''
  for (let i = 0; i < 2; i++) {
    const r = await $.model.complete({ model, prompt: `${prompt}${extra}`, maxTokens: most, timeoutMs: patience, ...(isThinking ? { thinking: true, effort: 'medium' as const } : {}) })
    if (r.isAnswered && (r.usage.output_tokens ?? 0) < most) return { text: r.text, why: '' }
    why = r.isAnswered ? wx('写得太长，断在半句上', 'the text was too long and got cut off') : wx(`模型没有回答（${r.reason}）`, `the model did not answer (${r.reason})`)
    // 没回答的，原样再问一次；写太长的才让它写短
    extra = r.isAnswered ? wx('\n\n【上次没写完】写得太长，断在半句上了。这次只留最要紧的，写短一半，重新输出整份。', '\n\n[The last version was cut off] It was too long and stopped mid-sentence. Keep only what matters most, make it half as long, and output the whole thing again.') : ''
  }
  return { text: '', why }
}

export function penBrief($: EngineInterface, model: string, day: string, entries: readonly Slip[]) {
  return tellBrief((rules, given, most) => compose($, model, `${rules}\n${given}`, most), day, entries)
}
export function penWeek($: EngineInterface, model: string, given: WeekAsk) {
  return tellWeek((rules, material, most) => compose($, model, `${rules}\n${material}`, most), given)
}
