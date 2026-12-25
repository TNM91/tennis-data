export const chatReportReasons = ['youth_safety', 'harassment', 'spam', 'inappropriate', 'other'] as const
export type ChatReportReason = typeof chatReportReasons[number]
export function isChatReportReason(value: unknown): value is ChatReportReason {
  return chatReportReasons.some(reason => reason === value)
}
