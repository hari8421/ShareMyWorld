'use client';

import { Contact } from '@/types';

interface ContactListProps {
  contacts: Contact[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onlineUsers: Set<string>;
}

export function ContactList({ contacts, selectedId, onSelect, onAdd, onlineUsers }: ContactListProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3">
        <button
          onClick={onAdd}
          className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-indigo-600/20 text-indigo-400 rounded-xl hover:bg-indigo-600/30 transition-colors"
        >
          <span>+</span>
          <span>Add Contact</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {contacts.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <div className="text-4xl mb-2">👥</div>
            <p className="text-sm">No contacts yet</p>
            <p className="text-xs">Add family members to start chatting</p>
          </div>
        ) : (
          contacts.map((contact) => {
            const isOnline = onlineUsers.has(contact.contact_id);
            return (
              <button
                key={contact.id}
                onClick={() => onSelect(contact.contact_id)}
                className={`w-full flex items-center gap-3 p-3 hover:bg-gray-700/30 transition-colors ${
                  selectedId === contact.contact_id ? 'bg-gray-700/50' : ''
                }`}
              >
                <div className="relative">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-white"
                    style={{ backgroundColor: contact.avatar_color }}
                  >
                    {contact.name.charAt(0).toUpperCase()}
                  </div>
                  <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-gray-800 ${
                    isOnline ? 'bg-green-500' : 'bg-gray-500'
                  }`} />
                </div>
                <div className="flex-1 text-left">
                  <p className="font-medium text-white">{contact.nickname || contact.name}</p>
                  <p className="text-xs text-gray-400">
                    {isOnline ? '🟢 Online' : 'Last seen: ' + new Date(contact.last_seen).toLocaleDateString()}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
