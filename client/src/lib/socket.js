import { io } from 'socket.io-client';

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(
  /\/$/,
  ''
);

/**
 * Creates an authenticated Socket.io client matching server handshake auth.
 */
export const createCallSocket = (token) => {
  const endpoint = SOCKET_URL || window.location.origin;
  return io(endpoint, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: true,
  });
};
