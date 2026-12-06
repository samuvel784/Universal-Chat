import type { Message } from '../types';

/** Converts a message row from the REST API or a realtime payload into the UI's Message shape. */
export function mapServerMessage(m: Record<string, unknown>, status: Message['status'] = 'sent'): Message {
  const conv = (m.conversation_id as string | null | undefined) ?? (m.conversationId as string | undefined) ?? undefined;
  return {
    id: m.id as string,
    senderId: (m.sender_id as string) || (m.senderId as string),
    senderName: (m.sender_name as string) || (m.senderName as string) || 'User',
    senderAvatarColor: (m.sender_avatar_color as string) || (m.senderAvatarColor as string) || '#6366F1',
    senderAvatarUrl: (m.sender_avatar_url as string) || (m.senderAvatarUrl as string) || undefined,
    text: String(m.text ?? ''),
    createdAt: Number(m.created_at) || Number(m.createdAt) || Date.now(),
    status,
    replyToId: ((m.reply_to_id as string | null) || (m.replyToId as string | undefined)) ?? undefined,
    conversationId: conv || undefined,
    reactions: (m.reactions as Record<string, string[]> | undefined) && Object.keys(m.reactions as object).length > 0 ? (m.reactions as Record<string, string[]>) : undefined,
    editedAt: m.edited_at == null ? (m.editedAt as number | undefined) : Number(m.edited_at),
  };
}
