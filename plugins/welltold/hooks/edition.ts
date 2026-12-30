import type { More } from '../types'

/**
 * 这一份是哪个版本，只在这个文件和 more.tsx 里分，别的代码和完整版一样。
 * 这里是免费版：速记、日记、周记、用量卡片、事项列表和每件事的速记清单。
 */
export const isFullEdition = false
export const NO_MORE: More = {}
/** 完整版在三个页签后面还接着别的，免费版没有。 */
export const MORE_TABS = [] as const
export const MORE_PAGES = [] as const
export const MORE_DRAFTS = [] as const
export const MORE_FILES = [] as const
