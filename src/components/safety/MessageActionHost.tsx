import { useEffect, useRef } from 'react';
import type { MessageUserAction } from '../chat/MessageList';
import { useUserSafety } from './useUserSafety';

export interface MessageActionRequest {
  /** Changes for every request so React remounts the host. */
  key: string;
  action: MessageUserAction;
  userId: string;
  userName: string;
  messageId?: string;
  messagePreview?: string;
}

/**
 * Runs one block / mute / report action for the sender of a message and owns its dialogs.
 * Mount it with `key={request.key}`; the action starts once on mount.
 */
export default function MessageActionHost({ request }: { request: MessageActionRequest }) {
  const safety = useUserSafety({ userId: request.userId, userName: request.userName });
  const started = useRef(false);
  const latest = useRef(safety);
  useEffect(() => { latest.current = safety; });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = latest.current;
    if (request.action === 'report') s.openReport(request.messageId ? { id: request.messageId, preview: request.messagePreview } : undefined);
    else if (request.action === 'block') s.requestBlock();
    else void s.toggleMute();
  }, [request]);

  return <>{safety.dialogs}</>;
}
