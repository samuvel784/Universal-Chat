export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface Identity {
  id: string;
  name: string;
  avatarColor: string;
}

export interface OnlineUser {
  id: string;
  name: string;
  avatarColor: string;
  status?: string;
  lastActive?: number;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarColor: string;
  text: string;
  createdAt: number;
  status: MessageStatus;
  replyToId?: string;
  system?: boolean;
  reactions?: Record<string, string[]>;
  editedAt?: number;
  seenBy?: string[];
  conversationId?: string;
}

