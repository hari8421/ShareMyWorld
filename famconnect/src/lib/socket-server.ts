import { Server as SocketIOServer } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { dbHelpers } from './database';
import { verifyToken } from './auth';

interface UserSocket {
  userId: string;
  socketId: string;
}

const onlineUsers = new Map<string, string>(); // userId -> socketId

export function setupSocketServer(httpServer: HTTPServer) {
  const io = new SocketIOServer(httpServer, {
    path: '/api/socketio',
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error'));
    }

    const user = verifyToken(token);
    if (!user) {
      return next(new Error('Authentication error'));
    }

    socket.data.userId = user.userId;
    socket.data.userName = user.name;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    console.log(`User connected: ${userId}`);

    // Track online user
    onlineUsers.set(userId, socket.id);
    dbHelpers.updateUserStatus(userId, true);

    // Broadcast online status
    io.emit('user:online', { userId, online: true });

    // Handle joining personal room
    socket.join(`user:${userId}`);

    // Handle messaging
    socket.on('message:send', (data) => {
      const message = dbHelpers.sendMessage(
        userId,
        data.receiverId || null,
        data.groupId || null,
        data.content,
        data.type || 'text',
        data.fileUrl,
        data.fileName,
        data.fileSize
      );

      // Send to receiver
      if (data.receiverId) {
        const receiverSocketId = onlineUsers.get(data.receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('message:receive', {
            ...message,
            sender_name: socket.data.userName,
          });
        }
      }

      // Send to group members
      if (data.groupId) {
        const members = dbHelpers.getGroupMembers(data.groupId);
        members.forEach((member) => {
          if (member.user_id !== userId) {
            const memberSocketId = onlineUsers.get(member.user_id);
            if (memberSocketId) {
              io.to(memberSocketId).emit('message:receive', {
                ...message,
                sender_name: socket.data.userName,
              });
            }
          }
        });
      }

      // Send back to sender
      socket.emit('message:receive', {
        ...message,
        sender_name: socket.data.userName,
      });
    });

    // Handle typing indicators
    socket.on('typing:start', (data) => {
      if (data.receiverId) {
        const receiverSocketId = onlineUsers.get(data.receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('typing:start', {
            userId,
            userName: socket.data.userName,
          });
        }
      }
      if (data.groupId) {
        const members = dbHelpers.getGroupMembers(data.groupId);
        members.forEach((member) => {
          if (member.user_id !== userId) {
            const memberSocketId = onlineUsers.get(member.user_id);
            if (memberSocketId) {
              io.to(memberSocketId).emit('typing:start', {
                userId,
                groupId: data.groupId,
                userName: socket.data.userName,
              });
            }
          }
        });
      }
    });

    socket.on('typing:stop', (data) => {
      if (data.receiverId) {
        const receiverSocketId = onlineUsers.get(data.receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('typing:stop', {
            userId,
            userName: socket.data.userName,
          });
        }
      }
      if (data.groupId) {
        const members = dbHelpers.getGroupMembers(data.groupId);
        members.forEach((member) => {
          if (member.user_id !== userId) {
            const memberSocketId = onlineUsers.get(member.user_id);
            if (memberSocketId) {
              io.to(memberSocketId).emit('typing:stop', {
                userId,
                groupId: data.groupId,
                userName: socket.data.userName,
              });
            }
          }
        });
      }
    });

    // Handle call events
    socket.on('call:initiate', (data) => {
      const call = dbHelpers.createCall(userId, data.receiverId, null, data.type);
      
      const receiverSocketId = onlineUsers.get(data.receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('call:incoming', {
          ...call,
          caller_name: socket.data.userName,
        });
      }

      socket.emit('call:status', { callId: call.id, status: 'ringing' });
    });

    socket.on('call:accept', (data) => {
      dbHelpers.updateCallStatus(data.callId, 'active');
      socket.emit('call:status', { callId: data.callId, status: 'active' });
    });

    socket.on('call:decline', (data) => {
      dbHelpers.updateCallStatus(data.callId, 'ended');
      socket.emit('call:status', { callId: data.callId, status: 'ended' });
    });

    socket.on('call:end', (data) => {
      dbHelpers.updateCallStatus(data.callId, 'ended');
      socket.emit('call:status', { callId: data.callId, status: 'ended' });
    });

    // WebRTC signaling
    socket.on('webrtc:offer', (data) => {
      const receiverSocketId = onlineUsers.get(data.receiverId || '');
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('webrtc:offer', {
          callId: data.callId,
          offer: data.offer,
          callerId: userId,
        });
      }
    });

    socket.on('webrtc:answer', (data) => {
      const receiverSocketId = onlineUsers.get(data.callerId || '');
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('webrtc:answer', {
          callId: data.callId,
          answer: data.answer,
        });
      }
    });

    socket.on('webrtc:ice-candidate', (data) => {
      const targetId = data.targetUserId;
      const targetSocketId = onlineUsers.get(targetId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('webrtc:ice-candidate', {
          callId: data.callId,
          candidate: data.candidate,
        });
      }
    });

    // Handle E2E key exchange
    socket.on('keys:upload', (data) => {
      const { publicKey, fingerprint } = data;
      if (publicKey) {
        dbHelpers.storePublicKey(userId, JSON.stringify(publicKey), fingerprint);
        console.log(`E2E public key uploaded for user ${userId}`);
      }
    });

    socket.on('keys:request', (data) => {
      const { targetUserId } = data;
      const keyRecord = dbHelpers.getPublicKey(targetUserId);
      if (keyRecord) {
        socket.emit('keys:receive', {
          userId: targetUserId,
          publicKey: JSON.parse(keyRecord.public_key),
          fingerprint: keyRecord.key_fingerprint,
        });
      } else {
        socket.emit('keys:not_found', { userId: targetUserId });
      }
    });

    socket.on('keys:request:batch', (data) => {
      const { userIds } = data;
      if (userIds && Array.isArray(userIds)) {
        const keys = dbHelpers.getPublicKeysForUsers(userIds);
        const keyMap = keys.map((k: any) => ({
          userId: k.user_id,
          publicKey: JSON.parse(k.public_key),
          fingerprint: k.key_fingerprint,
        }));
        socket.emit('keys:receive:batch', { keys: keyMap });
      }
    });

    // Handle encrypted messages
    socket.on('message:send:encrypted', (data) => {
      // Store the encrypted content as-is (server cannot read it)
      const message = dbHelpers.sendMessage(
        userId,
        data.receiverId || null,
        data.groupId || null,
        data.encryptedContent, // Already encrypted
        data.type || 'text',
        data.fileUrl,
        data.fileName,
        data.fileSize
      );

      // Tag message as encrypted
      const taggedMessage = { ...message, encrypted: true, encryptedKey: data.encryptedKey };

      // Send to receiver
      if (data.receiverId) {
        const receiverSocketId = onlineUsers.get(data.receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('message:receive', {
            ...taggedMessage,
            sender_name: socket.data.userName,
          });
        }
      }

      // Send to group members (each gets the same encrypted content)
      if (data.groupId) {
        const members = dbHelpers.getGroupMembers(data.groupId);
        members.forEach((member) => {
          if (member.user_id !== userId) {
            const memberSocketId = onlineUsers.get(member.user_id);
            if (memberSocketId) {
              io.to(memberSocketId).emit('message:receive', {
                ...taggedMessage,
                sender_name: socket.data.userName,
              });
            }
          }
        });
      }

      // Send back to sender
      socket.emit('message:receive', {
        ...taggedMessage,
        sender_name: socket.data.userName,
      });
    });

    // Handle read receipts
    socket.on('message:read', (data) => {
      const { messageIds, senderId } = data;
      if (messageIds && messageIds.length > 0) {
        dbHelpers.markMessagesAsRead(messageIds, userId);
        // Notify the original sender that messages were read
        const senderSocketId = onlineUsers.get(senderId);
        if (senderSocketId) {
          io.to(senderSocketId).emit('message:read:ack', {
            readBy: userId,
            readByName: socket.data.userName,
            messageIds,
          });
        }
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${userId}`);
      onlineUsers.delete(userId);
      dbHelpers.updateUserStatus(userId, false);
      io.emit('user:online', { userId, online: false });
    });
  });

  return io;
}
