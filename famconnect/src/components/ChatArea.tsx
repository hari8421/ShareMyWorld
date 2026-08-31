'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Message } from '@/types';
import { useTheme } from '@/components/ThemeProvider';

interface ChatAreaProps {
  target: { type: 'contact' | 'group'; id: string };
  messages: Message[];
  onSendMessage: (content: string, type?: string, fileUrl?: string, fileName?: string, fileSize?: number) => void;
  onBack: () => void;
  onCall: (receiverId: string, type: 'voice' | 'video') => void;
  user: any;
  typingUsers?: { userId: string; userName: string }[];
  onTypingStart?: () => void;
  onTypingStop?: () => void;
}

export function ChatArea({ target, messages, onSendMessage, onBack, onCall, user, typingUsers = [], onTypingStart, onTypingStop }: ChatAreaProps) {
  const { theme } = useTheme();
  const [input, setInput] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef = useRef(false);

  const emojis = ['😊', '😂', '❤️', '👍', '🎉', '👋', '🔥', '💯', '✨', '💕', '🙌', '😎'];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleInputChange = useCallback((value: string) => {
    setInput(value);

    // Emit typing start
    if (value.trim() && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingStart?.();
    }

    // Reset typing timer
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    // Emit typing stop after 2 seconds of inactivity
    if (value.trim()) {
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        onTypingStop?.();
      }, 2000);
    } else {
      isTypingRef.current = false;
      onTypingStop?.();
    }
  }, [onTypingStart, onTypingStop]);

  const handleSend = () => {
    if (input.trim()) {
      onSendMessage(input.trim());
      setInput('');
      // Stop typing
      isTypingRef.current = false;
      onTypingStop?.();
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        onSendMessage(
          `📎 ${file.name}`,
          'file',
          data.url,
          file.name,
          file.size
        );
      }
    } catch (error) {
      console.error('Upload failed:', error);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleEmojiClick = (emoji: string) => {
    setInput((prev) => prev + emoji);
    setShowEmoji(false);
  };

  // Format typing text
  const typingText = (() => {
    if (typingUsers.length === 0) return null;
    if (typingUsers.length === 1) return `${typingUsers[0].userName} is typing`;
    if (typingUsers.length === 2) return `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing`;
    return `${typingUsers[0].userName} and ${typingUsers.length - 1} others are typing`;
  })();

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div className="flex items-center justify-between p-4" style={{ borderBottom: '1px solid var(--border-primary)', background: 'var(--bg-card)' }}>
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="md:hidden p-2 hover:opacity-80 rounded-xl transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h2 className="font-semibold text-white">
              {target.type === 'contact' ? 'Chat' : 'Group Chat'}
            </h2>
            <p className="text-xs flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
              <svg className="w-3 h-3 text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
              </svg>
              End-to-end encrypted
            </p>
          </div>
        </div>          {target.type === 'contact' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => onCall(target.id, 'voice')}
              className="p-2 text-blue-400 rounded-xl transition-colors"
              title="Voice Call"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            </button>
            <button
              onClick={() => onCall(target.id, 'video')}
              className="p-2 text-purple-400 rounded-xl transition-colors"
              title="Video Call"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="text-center py-8" style={{ color: 'var(--text-tertiary)' }}>
            <p>No messages yet. Start the conversation!</p>
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              isOwn={message.sender_id === user.id}
            />
          ))
        )}

        {/* Typing Indicator */}
        {typingText && (
          <div className="flex items-center gap-2 px-1">
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md px-4 py-2" style={{ background: 'var(--bg-card)' }}>
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{typingText}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4" style={{ borderTop: '1px solid var(--border-primary)', background: 'var(--bg-card)' }}>
        <div className="flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2 hover:opacity-80 rounded-xl transition-colors"
            title="Attach File"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowEmoji(!showEmoji)}
              className="p-2 hover:opacity-80 rounded-xl transition-colors"
              title="Add Emoji"
            >
              😊
            </button>
            {showEmoji && (
              <div className="absolute bottom-12 left-0 rounded-xl p-2 shadow-xl grid grid-cols-4 gap-2" style={{ background: 'var(--bg-surface)' }}>
                {emojis.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => handleEmojiClick(emoji)}
                    className="p-2 rounded-lg transition-colors text-xl"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
          />

          <input
            type="text"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            className="flex-1 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)' }}
          />

          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="p-3 bg-blue-600 text-white rounded-xl hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

function ReadReceiptIcon({ status }: { status?: 'sent' | 'delivered' | 'read' }) {
  if (!status || status === 'sent') {
    // Single checkmark - sent
    return (
      <svg className="w-4 h-4 text-gray-400 inline-block ml-1" viewBox="0 0 16 16" fill="currentColor">
        <path d="M13.485 3.515a.5.5 0 0 1 0 .707l-7 7a.5.5 0 0 1-.707 0l-3.5-3.5a.5.5 0 1 1 .707-.707L6 9.793l6.643-6.643a.5.5 0 0 1 .707.707z" />
      </svg>
    );
  }
  if (status === 'delivered') {
    // Double checkmark - delivered (gray)
    return (
      <svg className="w-4 h-4 text-gray-400 inline-block ml-1" viewBox="0 0 16 16" fill="currentColor">
        <path d="M12.485 3.515a.5.5 0 0 1 0 .707l-5 5a.5.5 0 0 1-.707 0l-2-2a.5.5 0 1 1 .707-.707L6.793 8.207l4.643-4.643a.5.5 0 0 1 .707-.707z" />
        <path d="M15.485 3.515a.5.5 0 0 1 0 .707l-5 5a.5.5 0 0 1-.707 0l-.354-.353a.5.5 0 1 1 .707-.707l.147.147 4.643-4.643a.5.5 0 0 1 .707-.707z" />
      </svg>
    );
  }
  // Read - double checkmark (blue)
  return (
    <svg className="w-4 h-4 text-blue-400 inline-block ml-1" viewBox="0 0 16 16" fill="currentColor">
      <path d="M12.485 3.515a.5.5 0 0 1 0 .707l-5 5a.5.5 0 0 1-.707 0l-2-2a.5.5 0 1 1 .707-.707L6.793 8.207l4.643-4.643a.5.5 0 0 1 .707-.707z" />
      <path d="M15.485 3.515a.5.5 0 0 1 0 .707l-5 5a.5.5 0 0 1-.707 0l-.354-.353a.5.5 0 1 1 .707-.707l.147.147 4.643-4.643a.5.5 0 0 1 .707-.707z" />
    </svg>
  );
}

function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  const isFile = message.type === 'file' || message.file_url;

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[70%] ${isOwn ? 'order-2' : ''}`}>
        {!isOwn && (
          <div className="flex items-center gap-2 mb-1">
            <div
              className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white"
              style={{ backgroundColor: message.sender_avatar || '#6B7280' }}
            >
              {message.sender_name?.charAt(0).toUpperCase() || '?'}
            </div>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{message.sender_name}</span>
          </div>
        )}          <div
          className={`rounded-2xl px-4 py-2 ${
            isOwn
              ? 'bg-blue-600 text-white rounded-br-md'
              : 'rounded-bl-md'
          }`}
          style={!isOwn ? { background: 'var(--bg-card)', color: 'var(--text-primary)' } : undefined}
        >
          {(message as any).encrypted && (
            <div className="flex items-center gap-1 mb-1">
              <svg className="w-3 h-3 opacity-50" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
              </svg>
              <span className="text-[9px] opacity-50">Encrypted</span>
            </div>
          )}
          {isFile && message.file_url ? (
            <div className="space-y-2">
              {message.file_name && (
                <div className="flex items-center gap-2">
                  <span className="text-lg">📎</span>
                  <a
                    href={message.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-blue-300"
                  >
                    {message.file_name}
                  </a>
                </div>
              )}
              {message.content && <p>{message.content}</p>}
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          )}
          <div className="flex items-center justify-end gap-0.5 mt-1">
            <p className="text-[10px] opacity-60">
              {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
            {isOwn && <ReadReceiptIcon status={message.delivery_status} />}
          </div>
        </div>
      </div>
    </div>
  );
}
