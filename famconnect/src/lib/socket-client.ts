'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseSocketOptions {
  token: string;
}

export function useSocket({ token }: UseSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [typingUsers, setTypingUsers] = useState<Map<string, { userId: string; userName: string }>>(new Map());
  const typingTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  useEffect(() => {
    if (!token) return;

    const socket = io('http://localhost:3001', {
      auth: { token },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('user:online', (data: { userId: string; online: boolean }) => {
      setOnlineUsers((prev) => {
        const newSet = new Set(prev);
        if (data.online) {
          newSet.add(data.userId);
        } else {
          newSet.delete(data.userId);
        }
        return newSet;
      });
    });

    // Typing indicator listeners
    socket.on('typing:start', (data: { userId: string; userName: string }) => {
      setTypingUsers((prev) => {
        const newMap = new Map(prev);
        newMap.set(data.userId, { userId: data.userId, userName: data.userName });
        return newMap;
      });

      // Auto-clear after 3 seconds
      const existingTimer = typingTimersRef.current.get(data.userId);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        setTypingUsers((prev) => {
          const newMap = new Map(prev);
          newMap.delete(data.userId);
          return newMap;
        });
        typingTimersRef.current.delete(data.userId);
      }, 3000);
      typingTimersRef.current.set(data.userId, timer);
    });

    socket.on('typing:stop', (data: { userId: string }) => {
      setTypingUsers((prev) => {
        const newMap = new Map(prev);
        newMap.delete(data.userId);
        return newMap;
      });
      const timer = typingTimersRef.current.get(data.userId);
      if (timer) {
        clearTimeout(timer);
        typingTimersRef.current.delete(data.userId);
      }
    });

    return () => {
      // Clear all timers
      typingTimersRef.current.forEach((timer) => clearTimeout(timer));
      typingTimersRef.current.clear();
      socket.disconnect();
    };
  }, [token]);

  const emit = useCallback((event: string, data?: any) => {
    if (socketRef.current) {
      socketRef.current.emit(event, data);
    }
  }, []);

  const on = useCallback((event: string, callback: (...args: any[]) => void) => {
    if (socketRef.current) {
      socketRef.current.on(event, callback);
    }
  }, []);

  const off = useCallback((event: string, callback?: (...args: any[]) => void) => {
    if (socketRef.current) {
      socketRef.current.off(event, callback);
    }
  }, []);

  const emitTypingStart = useCallback((target: { receiverId?: string; groupId?: string }) => {
    emit('typing:start', target);
  }, [emit]);

  const emitTypingStop = useCallback((target: { receiverId?: string; groupId?: string }) => {
    emit('typing:stop', target);
  }, [emit]);

  const emitMessagesRead = useCallback((messageIds: string[], senderId: string) => {
    emit('message:read', { messageIds, senderId });
  }, [emit]);

  // E2E encryption key exchange
  const uploadPublicKey = useCallback((publicKey: JsonWebKey, fingerprint: string) => {
    emit('keys:upload', { publicKey, fingerprint });
  }, [emit]);

  const requestPublicKey = useCallback((targetUserId: string) => {
    emit('keys:request', { targetUserId });
  }, [emit]);

  const requestPublicKeysBatch = useCallback((userIds: string[]) => {
    emit('keys:request:batch', { userIds });
  }, [emit]);

  const sendEncryptedMessage = useCallback((data: {
    receiverId?: string;
    groupId?: string;
    encryptedContent: string;
    encryptedKey: string;
    type?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
  }) => {
    emit('message:send:encrypted', data);
  }, [emit]);

  return {
    socket: socketRef.current,
    isConnected,
    onlineUsers,
    typingUsers,
    emit,
    on,
    off,
    emitTypingStart,
    emitTypingStop,
    emitMessagesRead,
    uploadPublicKey,
    requestPublicKey,
    requestPublicKeysBatch,
    sendEncryptedMessage,
  };
}
