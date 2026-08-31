'use client';

import { Group } from '@/types';

interface GroupListProps {
  groups: Group[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
}

export function GroupList({ groups, selectedId, onSelect, onCreate }: GroupListProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3">
        <button
          onClick={onCreate}
          className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-blue-600/20 text-blue-400 rounded-xl hover:bg-blue-600/30 transition-colors"
        >
          <span>+</span>
          <span>Create Group</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {groups.length === 0 ? (
          <div className="text-center py-8" style={{ color: 'var(--text-tertiary)' }}>
            <div className="text-4xl mb-2">👨‍👩‍👧‍👦</div>
            <p className="text-sm">No groups yet</p>
            <p className="text-xs">Create a group for family conversations</p>
          </div>
        ) : (
          groups.map((group) => (              <button
              key={group.id}
              onClick={() => onSelect(group.id)}
              className={`w-full flex items-center gap-3 p-3 transition-colors`}
              style={{ background: selectedId === group.id ? 'var(--bg-card-hover)' : undefined }}
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-white"
                style={{ backgroundColor: group.avatar_color }}
              >
                {group.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 text-left">
                <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{group.name}</p>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {group.description || 'No description'}
                </p>
              </div>
              {group.role === 'admin' && (
                <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-1 rounded-lg">
                  Admin
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
