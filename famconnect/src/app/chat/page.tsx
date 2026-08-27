'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { useSocket } from '@/lib/socket-client';
import { useWebRTC } from '@/lib/webrtc';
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

  const { isConnected, onlineUsers, emit, on, off } = useSocket({
    token: typeof window !== 'undefined' ? localStorage.getItem('auth_token') || '' : '',
  });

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

  // Fetch initial data
  useEffect(() => {
    if (user) {
      fetchContacts();
      fetchGroups();
      fetchCalls();
    }
  }, [user]);

  // Socket event listeners
  useEffect(() => {
    if (!on) return;

    on('message:receive', (message: Message) => {
      setMessages((prev) => [...prev, message]);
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

  const handleSendMessage = (content: string, type: string = 'text', fileUrl?: string, fileName?: string, fileSize?: number) => {
    if (!chatTarget || !content) return;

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

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="h-screen flex animated-bg">
      {/* Sidebar */}
      <div className="w-80 glass border-r border-white/10 flex flex-col">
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
            <button
              onClick={logout}
              className="p-2 text-gray-400 hover:text-white hover:bg-gray-700/50 rounded-xl transition-colors"
              title="Logout"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-700/50">
          <button
            onClick={() => setActiveView('contacts')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'contacts'
                ? 'text-indigo-400 border-b-2 border-indigo-400'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            👥 Contacts
          </button>
          <button
            onClick={() => setActiveView('groups')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'groups'
                ? 'text-indigo-400 border-b-2 border-indigo-400'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            👨‍👩‍👧‍👦 Groups
          </button>
          <button
            onClick={() => setActiveView('calls')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeView === 'calls'
                ? 'text-indigo-400 border-b-2 border-indigo-400'
                : 'text-gray-400 hover:text-white'
            }`}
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
      <div className="flex-1 flex flex-col">
        {chatTarget ? (
          <ChatArea
            target={chatTarget}
            messages={messages}
            onSendMessage={handleSendMessage}
            onBack={() => setChatTarget(null)}
            onCall={handleStartCall}
            user={user}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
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
          <div key={call.id} className="bg-gray-700/30 rounded-xl p-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                call.type === 'video' ? 'bg-purple-500/20' : 'bg-green-500/20'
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
