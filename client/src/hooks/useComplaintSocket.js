import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

// In production VITE_API_URL is the backend ".../api" URL; strip "/api" to get
// the socket origin. In dev it's undefined and Vite proxies /socket.io to :5000.
const SOCKET_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
  : undefined;

/**
 * Subscribe to live status updates for one complaint. Calls onUpdate(payload)
 * whenever the server emits a change for it.
 */
export const useComplaintSocket = (complaintId, onUpdate) => {
  const cbRef = useRef(onUpdate);
  cbRef.current = onUpdate;

  useEffect(() => {
    if (!complaintId) return undefined;
    const socket = io(SOCKET_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => socket.emit('subscribe', complaintId));
    socket.on('complaint:update', (payload) => {
      if (payload && payload._id === complaintId) cbRef.current(payload);
    });

    return () => {
      socket.emit('unsubscribe', complaintId);
      socket.disconnect();
    };
  }, [complaintId]);
};
