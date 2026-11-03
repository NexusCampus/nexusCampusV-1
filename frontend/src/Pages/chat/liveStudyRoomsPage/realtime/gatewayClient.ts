import type { Presence } from '../api/types';

export const GATEWAY_URL: string = import.meta.env.VITE_GATEWAY_URL ?? 'ws://localhost:3001/gateway';
// behind nginx the gateway shares the page's host: "/gateway" becomes ws(s)://<page host>/gateway
export const socketUrl = (url: string) => new URL(url, location.href.replace(/^http/, 'ws')).href;

export type GatewayEvent = { op: number; t?: string; d?: any };
export type GatewayStatus = 'connecting' | 'ready' | 'reconnecting' | 'closed' | 'unauthorized';
type EventHandler = (data: any) => void;

export class GatewayClient {
    private socket: WebSocket | null = null;
    private heartbeat: ReturnType<typeof setInterval> | undefined;
    private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    private reconnectAttempt = 0;
    private readonly handlers = new Map<string, Set<EventHandler>>();
    private readonly statusHandlers = new Set<(status: GatewayStatus) => void>();
    private tag = '';

    on(event: string, handler: EventHandler) {
        const handlers = this.handlers.get(event) ?? new Set<EventHandler>();
        handlers.add(handler);
        this.handlers.set(event, handlers);
        return () => { handlers.delete(handler); };
    }
    onStatus(handler: (status: GatewayStatus) => void) { this.statusHandlers.add(handler); return () => { this.statusHandlers.delete(handler); }; }
    connect(tag: string) { this.tag = tag; this.reconnectAttempt = 0; this.setStatus('connecting'); this.open(); }
    disconnect() { this.stop(); this.setStatus('closed'); }
    sendPresence(status: Exclude<Presence, 'offline'>) { this.send({ op: 3, d: { status } }); }
    sendTyping(channelId: string) { this.send({ op: 8, d: { channel_id: channelId } }); }
    acknowledge(channelId: string, messageId: string) { this.send({ op: 11, d: { channel_id: channelId, last_message_id: messageId } }); }

    private open() {
        this.stop();
        const socket = new WebSocket(socketUrl(GATEWAY_URL));
        this.socket = socket;
        socket.onmessage = event => {
            if (this.socket !== socket) return;   // a socket stop() already let go of
            try { this.handleMessage(JSON.parse(String(event.data)) as GatewayEvent); }
            catch { socket.close(4002, 'decode error'); }
        };
        socket.onclose = event => {
            if (this.socket !== socket) return;   // closed on purpose by stop()
            this.socket = null;
            this.clearTimers();
            // 4004 = the tag is not known: retrying cannot help
            if (event.code === 4004) this.setStatus('unauthorized');
            else this.scheduleReconnect();
        };
    }

    private handleMessage(frame: GatewayEvent) {
        if (frame.op === 10) {
            this.heartbeat = setInterval(() => this.send({ op: 1 }), Number(frame.d?.heartbeat_interval ?? 41250));
            this.send({ op: 2, d: { user_tag_id: this.tag } });
            return;
        }
        if (frame.op !== 0 || !frame.t) return;
        // every READY, also after a reconnect, so the page can fetch what it missed
        if (frame.t === 'READY') { this.reconnectAttempt = 0; this.setStatus('ready'); }
        if (frame.t === 'MESSAGE_CREATE' && frame.d?.id) this.acknowledge(String(frame.d.channelId), String(frame.d.id));
        this.handlers.get(frame.t)?.forEach(handler => handler(frame.d));
    }
    private send(frame: { op: number; d?: unknown }) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(frame)); }
    // detach first, so the close below is not taken for a dropped connection;
    // a socket still connecting is closed once open (closing it earlier logs a browser error)
    private stop() {
        this.clearTimers();
        const socket = this.socket;
        this.socket = null;
        if (socket?.readyState === WebSocket.CONNECTING) socket.onopen = () => socket.close(1000, 'client closed');
        else socket?.close(1000, 'client closed');
    }
    private scheduleReconnect() { this.setStatus('reconnecting'); const delay = Math.min(1000 * 2 ** this.reconnectAttempt++, 15000); this.reconnectTimer = setTimeout(() => this.open(), delay); }
    private clearTimers() { clearInterval(this.heartbeat); clearTimeout(this.reconnectTimer); }
    private setStatus(status: GatewayStatus) { this.statusHandlers.forEach(handler => handler(status)); }
}
