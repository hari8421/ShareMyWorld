'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/components/ThemeProvider';
import { useSocket } from '@/lib/socket-client';
import { useWebRTC } from '@/lib/webrtc';
import { generateKeyPair, encryptMessage, decryptMessage, hasE2EKeys, getKeyFingerprint } from '@/lib/crypto';
import { Message, Contact, Group, Call } from '@/types';
import { ContactList } from '@/components/ContactList';
import { ChatArea } from '@/components/ChatArea';
import { GroupList } from '@/components/GroupList';
import { CallModal } from '@/components/CallModal';
import { CreateGroupModal } from '@/components/CreateGroupModal';
import { AddContactModal } from '@/components/AddContactModal';

type ChatView = 'contacts' | 'groups' | 'calls';
type ChatTarget = { type: 'contact'; id: string } | { type: 'group'; id: string } | null;

export default function ChatPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [activeView, setActiveView] = useState<ChatView>('contacts');
  const [chatTarget, setChatTarget] = useState<ChatTarget>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [incomingCall, setIncomingCall] = useState<any>(null);

  const { isConnected, onlineUsers, typingUsers, emit, on, off, emitTypingStart, emitTypingStop, emitMessagesRead, uploadPublicKey, requestPublicKey, sendEncryptedMessage } = useSocket({
    token: typeof window !== 'undefined' ? localStorage.getItem('auth_token') || '' : '',
  });

  // E2E encryption state
  const [e2eReady, setE2eReady] = useState(false);
  const [e2eKeys, setE2eKeys] = useState<Map<string, JsonWebKey>>(new Map()); // userId -> publicKey
  const [e2eInitializing, setE2eInitializing] = useState(false);

  const webrtc = useWebRTC({
    socket: { emit },
    userId: user?.id || '',
  });

  // Redirect if not logged in
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/');
    }
  }, [authLoading, user, router]);

  // Initialize E2E keys on first load
  useEffect(() => {
    if (!user || e2eInitializing) return;

    const initE2E = async () => {
      setE2eInitializing(true);
      try {
        const hasKeys = await hasE2EKeys(user.id);
        if (!hasKeys) {
          // Generate new key pair
          const { publicKeyJwk, hasPrivateKey } = await generateKeyPair(user.id);
          const fingerprint = await getKeyFingerprint(publicKeyJwk);
          // Upload public key to server
          uploadPublicKey(publicKeyJwk, fingerprint);
          console.log('E2E keys generated and uploaded');
        } else {
          // Keys exist, just notify server we're ready
          console.log('E2E keys already exist');
        }
        setE2eReady(true);
      } catch (error) {
        console.error('E2E key initialization failed:', error);
        // Continue without encryption as fallback
        setE2eReady(true);
      } finally {
        setE2eInitializing(false);
      }
    };

    initE2E();
  }, [user, e2eInitializing, uploadPublicKey]);

  // Fetch initial data
  useEffect(() => {
    if (user) {
      fetchContacts();
      fetchGroups();
      fetchCalls();
    }
  }, [user]);

  // Filter typing users for current chat
  const currentTypingUsers = useCallback(() => {
    if (!chatTarget || !user) return [];

    const result: { userId: string; userName: string }[] = [];
    typingUsers.forEach((typingUser) => {
      if (typingUser.userId === user.id) return; // Don't show own typing
      result.push(typingUser);
    });
    return result;
  }, [typingUsers, chatTarget, user])();

  // Mark messages as read when chat is opened
  useEffect(() => {
    if (!chatTarget || !user || messages.length === 0) return;

    // Find unread messages from others that need to be marked as read
    const unreadIds = messages
      .filter((m) => m.sender_id !== user.id && (!m.read_by || !m.read_by.includes(user.id)))
      .map((m) => m.id);

    if (unreadIds.length > 0) {
      // Get unique sender IDs
      const senderIds = [...new Set(
        messages
          .filter((m) => unreadIds.includes(m.id))
          .map((m) => m.sender_id)
      )];

      // Emit read receipt for each sender
      senderIds.forEach((senderId) => {
        const senderMsgIds = messages
          .filter((m) => m.sender_id === senderId && unreadIds.includes(m.id))
          .map((m) => m.id);
        emitMessagesRead(senderMsgIds, senderId);
      });

      // Update local message state to mark as read
      setMessages((prev) =>
        prev.map((m) =>
          unreadIds.includes(m.id)
            ? { ...m, delivery_status: 'read' as const }
            : m
        )
      );
    }
  }, [messages, chatTarget, user, emitMessagesRead]);

  // E2E key exchange listeners
  useEffect(() => {
    if (!on) return;

    on('keys:receive', (data: { userId: string; publicKey: JsonWebKey; fingerprint: string }) => {
      setE2eKeys((prev) => {
        const newMap = new Map(prev);
        newMap.set(data.userId, data.publicKey);
        return newMap;
      });
    });

    on('keys:receive:batch', (data: { keys: { userId: string; publicKey: JsonWebKey; fingerprint: string }[] }) => {
      setE2eKeys((prev) => {
        const newMap = new Map(prev);
        data.keys.forEach((k) => newMap.set(k.userId, k.publicKey));
        return newMap;
      });
    });

    on('keys:not_found', (data: { userId: string }) => {
      console.log(`No E2E key found for user ${data.userId}`);
    });

    return () => {
      off('keys:receive');
      off('keys:receive:batch');
      off('keys:not_found');
    };
  }, [on, off]);

  // Request public keys when contacts change
  useEffect(() => {
    if (!e2eReady || contacts.length === 0 || !requestPublicKey) return;
    const contactIds = contacts.map((c) => c.contact_id);
    // Request keys we don't have yet
    const missing = contactIds.filter((id) => !e2eKeys.has(id));
    if (missing.length > 0) {
      missing.forEach((id) => requestPublicKey(id));
    }
  }, [e2eReady, contacts, e2eKeys, requestPublicKey]);

  // Socket event listeners
  useEffect(() => {
    if (!on) return;

    on('message:receive', async (message: any) => {
      let enrichedMessage: any = {
        ...message,
        delivery_status: 'delivered' as const,
      };

      // Decrypt if encrypted
      if (message.encrypted && message.encryptedContent && message.encryptedKey && user) {
        try {
          // Try decrypting with our private key
          const decrypted = await decryptMessage(message.encryptedContent, message.encryptedKey, user.id);
          enrichedMessage = { ...enrichedMessage, content: decrypted, encrypted: true };
        } catch (error) {
          console.error('Decryption failed:', error);
          enrichedMessage = { ...enrichedMessage, content: '🔒 [Encrypted message - unable to decrypt]' };
        }
      }

      setMessages((prev) => [...prev, enrichedMessage]);
    });

    on('message:read:ack', (data: { readBy: string; readByName: string; messageIds: string[] }) => {
      // Update delivery status for our sent messages to 'read'
      setMessages((prev) =>
        prev.map((m) =>
          data.messageIds.includes(m.id)
            ? { ...m, delivery_status: 'read' as const }
            : m
        )
      );
    });

    on('call:incoming', (call: any) => {
      setIncomingCall(call);
    });

    on('call:status', (data: { callId: string; status: string }) => {
      if (data.status === 'ended') {
        setIncomingCall(null);
        webrtc.endCall();
      }
    });

    on('webrtc:offer', async (data: any) => {
      setIncomingCall({ ...data, type: 'incoming' });
    });

    on('webrtc:answer', async (data: any) => {
      await webrtc.handleAnswer(data.answer);
    });

    on('webrtc:ice-candidate', async (data: any) => {
      await webrtc.handleIceCandidate(data.candidate);
    });

    return () => {
      off('message:receive');
      off('message:read:ack');
      off('call:incoming');
      off('call:status');
      off('webrtc:offer');
      off('webrtc:answer');
      off('webrtc:ice-candidate');
    };
  }, [on, off, webrtc]);

  const fetchContacts = async () => {
    try {
      const response = await fetch('/api/contacts');
      const data = await response.json();
      setContacts(data.contacts);
    } catch (error) {
      console.error('Failed to fetch contacts:', error);
    }
  };

  const fetchGroups = async () => {
    try {
      const response = await fetch('/api/groups');
      const data = await response.json();
      setGroups(data.groups);
    } catch (error) {
      console.error('Failed to fetch groups:', error);
    }
  };

  const fetchCalls = async () => {
    try {
      const response = await fetch('/api/calls');
      const data = await response.json();
      setCalls(data.calls);
    } catch (error) {
      console.error('Failed to fetch calls:', error);
    }
  };

  const handleSelectChat = (target: ChatTarget) => {
    setChatTarget(target);
    setMessages([]);
  };

  const handleSendMessage = async (content: string, type: string = 'text', fileUrl?: string, fileName?: string, fileSize?: number) => {
    if (!chatTarget || !content) return;

    // Try E2E encryption for text messages
    if (type === 'text' && e2eReady) {
      try {
        let recipientPublicKey: JsonWebKey | undefined;

        if (chatTarget.type === 'contact') {
          recipientPublicKey = e2eKeys.get(chatTarget.id);
        } else {
          // For group messages, we encrypt with each member's key
          // For simplicity, send encrypted with the first available key
          // In production, you'd encrypt separately for each member
          recipientPublicKey = e2eKeys.values().next().value;
        }

        if (recipientPublicKey) {
          const { encryptedContent, encryptedKey } = await encryptMessage(content, recipientPublicKey);
          sendEncryptedMessage({
            ...(chatTarget.type === 'contact' ? { receiverId: chatTarget.id } : { groupId: chatTarget.id }),
            encryptedContent,
            encryptedKey,
            type,
            fileUrl,
            fileName,
            fileSize,
          });
          return;
        }
      } catch (error) {
        console.error('E2E encryption failed, falling back to plaintext:', error);
      }
    }

    // Fallback: send plaintext
    const data = {
      content,
      type,
      fileUrl,
      fileName,
      fileSize,
      ...(chatTarget.type === 'contact' ? { receiverId: chatTarget.id } : { groupId: chatTarget.id }),
    };

    emit('message:send', data);
  };

  const handleStartCall = async (receiverId: string, type: 'voice' | 'video') => {
    emit('call:initiate', { receiverId, type });
    await webrtc.startCall(receiverId, type);
  };

  const handleAcceptCall = async () => {
    if (incomingCall) {
      emit('call:accept', { callId: incomingCall.id });
      await webrtc.answerCall(incomingCall.offer, incomingCall.callerId, incomingCall.type);
      setIncomingCall(null);
    }
  };

  const handleDeclineCall = () => {
    if (incomingCall) {
      emit('call:decline', { callId: incomingCall.id });
      setIncomingCall(null);
    }
  };

  const handleEndCall = () => {
    emit('call:end', { callId: incomingCall?.id });
    webrtc.endCall();
    setIncomingCall(null);
  };

  const handleCreateGroup = async (name: string, memberIds: string[]) => {
    try {
      const response = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, memberIds }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setGroups((prev) => [...prev, data.group]);
        setShowCreateGroup(false);
      }
    } catch (error) {
      console.error('Failed to create group:', error);
    }
  };

  const handleAddContact = async (contactId: string) => {
    try {
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId }),
      });
      
      if (response.ok) {
        await fetchContacts();
        setShowAddContact(false);
      }
    } catch (error) {
      console.error('Failed to add contact:', error);
    }
  };

  // Typing handlers for ChatArea
  const handleTypingStart = useCallback(() => {
    if (!chatTarget) return;
    if (chatTarget.type === 'contact') {
      emitTypingStart({ receiverId: chatTarget.id });
    } else {
      emitTypingStart({ groupId: chatTarget.id });
    }
  }, [chatTarget, emitTypingStart]);

  const handleTypingStop = useCallback(() => {
    if (!chatTarget) return;
    if (chatTarget.type === 'contact') {
      emitTypingStop({ receiverId: chatTarget.id });
    } else {
      emitTypingStop({ groupId: chatTarget.id });
    }
  }, [chatTarget, emitTypingStop]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="h-screen flex animated-bg">
      {/* Sidebar */}
      <div className="w-80 glass flex flex-col" style={{ borderColor: 'var(--border-primary)' }}>
        {/* Header */}
        <div className="p-4 border-b border-gray-700/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white"
                style={{ backgroundColor: user.avatar_color }}
              >
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="font-semibold text-white">{user.name}</h2>
                <p className="text-xs text-gray-400">{isConnected ? '🟢 Online' : '🔴 Offline'}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className="p-2 rounded-xl transition-colors"
                style={{ color: 'var(--text-secondary)' }}
                title="Toggle Theme"
              >
                {theme === 'dark' ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>
              <button
                onClick={logout}
                className="p-2 rounded-xl transition-colors"
                style={{ color: 'var(--text-secondary)' }}
                title="Logout"
              >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex" style={{ borderBottom: '1px solid var(--border-primary)' }}>
          <button
            onClick={() => setActiveView('contacts')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'contacts'
                ? 'text-blue-400 border-b-2 border-blue-400'
                : 'hover:text-white'
            }`}
            style={activeView !== 'contacts' ? { color: 'var(--text-secondary)' } : undefined}
          >
            👥 Contacts
          </button>
          <button
            onClick={() => setActiveView('groups')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'groups'
                ? 'text-blue-400 border-b-2 border-blue-400'
                : 'hover:text-white'
            }`}
            style={activeView !== 'groups' ? { color: 'var(--text-secondary)' } : undefined}
          >
            👨‍👩‍👧‍👦 Groups
          </button>
          <button
            onClick={() => setActiveView('calls')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'calls'
                ? 'text-blue-400 border-b-2 border-blue-400'
                : 'hover:text-white'
            }`}
            style={activeView !== 'calls' ? { color: 'var(--text-secondary)' } : undefined}
          >
            📞 Calls
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {activeView === 'contacts' && (
            <ContactList
              contacts={contacts}
              selectedId={chatTarget?.type === 'contact' ? chatTarget.id : undefined}
              onSelect={(id) => handleSelectChat({ type: 'contact', id })}
              onAdd={() => setShowAddContact(true)}
              onlineUsers={onlineUsers}
            />
          )}
          {activeView === 'groups' && (
            <GroupList
              groups={groups}
              selectedId={chatTarget?.type === 'group' ? chatTarget.id : undefined}
              onSelect={(id) => handleSelectChat({ type: 'group', id })}
              onCreate={() => setShowCreateGroup(true)}
            />
          )}
          {activeView === 'calls' && (
            <CallList calls={calls} />
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col" style={{ background: 'var(--bg-primary)' }}>
        {chatTarget ? (
          <ChatArea
            target={chatTarget}
            messages={messages}
            onSendMessage={handleSendMessage}
            onBack={() => setChatTarget(null)}
            onCall={handleStartCall}
            user={user}
            typingUsers={currentTypingUsers}
            onTypingStart={handleTypingStart}
            onTypingStop={handleTypingStop}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center" style={{ color: 'var(--text-tertiary)' }}>
            <div className="text-center">
              <div className="text-6xl mb-4">🏠</div>
              <h2 className="text-2xl font-bold text-white mb-2">Welcome to FamConnect</h2>
              <p className="text-gray-400">Select a contact or group to start chatting</p>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showCreateGroup && (
        <CreateGroupModal
          contacts={contacts}
          onClose={() => setShowCreateGroup(false)}
          onCreate={handleCreateGroup}
        />
      )}
      {showAddContact && (
        <AddContactModal
          onClose={() => setShowAddContact(false)}
          onAdd={handleAddContact}
        />
      )}
      {incomingCall && (
        <CallModal
          call={incomingCall}
          onAccept={handleAcceptCall}
          onDecline={handleDeclineCall}
          onEnd={handleEndCall}
          localStream={webrtc.localStream}
          remoteStream={webrtc.remoteStream}
          screenStream={webrtc.screenStream}
          isCallActive={webrtc.isCallActive}
          callType={webrtc.callType}
          isScreenSharing={webrtc.isScreenSharing}
          isScreenControlEnabled={webrtc.isScreenControlEnabled}
          isRemoteControlling={webrtc.isRemoteControlling}
          remoteCursor={webrtc.remoteCursor}
          annotations={webrtc.annotations}
          isAnnotating={webrtc.isAnnotating}
          annotationColor={webrtc.annotationColor}
          onToggleAudio={webrtc.toggleAudio}
          onToggleVideo={webrtc.toggleVideo}
          onShareScreen={webrtc.shareScreen}
          onStopScreenShare={webrtc.stopScreenShare}
          onEnableScreenControl={webrtc.enableScreenControl}
          onDisableScreenControl={webrtc.disableScreenControl}
          onGrantRemoteControl={webrtc.grantRemoteControl}
          onRevokeRemoteControl={webrtc.revokeRemoteControl}
          onMouseMove={webrtc.sendMouseMove}
          onMouseClick={webrtc.sendMouseClick}
          onKeyPress={webrtc.sendKeyPress}
          onStartAnnotation={webrtc.startAnnotation}
          onStopAnnotation={webrtc.stopAnnotation}
          onAddAnnotation={webrtc.addAnnotation}
          onClearAnnotations={webrtc.clearAnnotations}
          onSetAnnotationColor={webrtc.setAnnotationColor}
        />
      )}
    </div>
  );
}

function CallList({ calls }: { calls: Call[] }) {
  return (
    <div className="p-4 space-y-2">
      {calls.length === 0 ? (
        <p className="text-center text-gray-500 py-8">No calls yet</p>
      ) : (
        calls.map((call) => (
          <div key={call.id} className="rounded-xl p-3" style={{ background: 'var(--bg-card)' }}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                call.type === 'video' ? 'bg-purple-500/20' : 'bg-blue-500/20'
              }`}>
                <span>{call.type === 'video' ? '📹' : '📞'}</span>
              </div>
              <div className="flex-1">
                <p className="font-medium text-white">
                  {call.caller_id === call.receiver_id ? 'Self' : call.caller_name || 'Unknown'}
                </p>
                <p className="text-xs text-gray-400">
                  {call.status === 'ended' ? 'Ended' : call.status} • {new Date(call.started_at).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
