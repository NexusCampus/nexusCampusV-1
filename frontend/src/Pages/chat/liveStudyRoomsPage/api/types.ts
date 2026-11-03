// Shapes of BACKEND-CONTRACT.md. Ids are strings, dates ISO strings.

export type User = {
    id: string;
    username: string;
    avatarUrl: string | null;
    roleTitle: string | null;
    currentActivity: string | null;
};

export type Presence = 'online' | 'idle' | 'dnd' | 'offline';

export type Collective = {
    id: string;
    name: string;
    iconUrl: string | null;
    ownerId: string;
    memberCount: number;
    maxMembers: number;
};

export type Room = {
    id: string;
    collectiveId: string;
    name: string;
    topic: string | null;
    type: 'TEXT' | 'VOICE';
};

export type Member = User & { status: Presence };

export type Attachment = { id: string; name: string; size: number; type: string; url: string };

export type Reaction = { emoji: string; userIds: string[] };

export type Message = {
    id: string;
    channelId: string;
    senderId: string;
    senderName: string;
    avatarUrl: string | null;
    message: string;
    createdAt: string;
    editedAt: string | null;
    attachments: Attachment[];
    replyTo: { id: string; senderName: string; message: string } | null;
    reactions: Reaction[];
};

export type Contact = User & {
    status: Presence;
    channelId: string;
    lastMessage: string | null;
    lastMessageAt: string | null;
    unreadCount: number;
};

export type MessagePage = { items: Message[]; hasMore: boolean };

export type DmPage = MessagePage & { channelId: string };

export type Ok = { ok: true };
