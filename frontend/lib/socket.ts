'use client';

import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const url = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000';
    const token = typeof window !== 'undefined' ? window.localStorage.getItem('thinksync.token') : null;
    socket = io(url, {
      transports: ['websocket'],
      auth: token ? { token } : undefined,
      autoConnect: true,
    });
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
