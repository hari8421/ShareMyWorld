import Database from 'better-sqlite3';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';

let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (_db) return _db;

  const DB_PATH = path.join(process.cwd(), 'data', 'famconnect.db');
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');

  _db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar_color TEXT DEFAULT '#4F46E5',
    pin TEXT NOT NULL,
    is_online INTEGER DEFAULT 0,
    last_seen TEXT DEFAULT (datetime('now')),
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    nickname TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (contact_id) REFERENCES users(id),
    UNIQUE(user_id, contact_id)
  );

  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    avatar_color TEXT DEFAULT '#10B981',
    created_by TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS group_members (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT DEFAULT 'member',
    joined_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (group_id) REFERENCES groups(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE(group_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL,
    receiver_id TEXT,
    group_id TEXT,
    content TEXT,
    type TEXT DEFAULT 'text',
    file_url TEXT,
    file_name TEXT,
    file_size INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (sender_id) REFERENCES users(id),
    FOREIGN KEY (receiver_id) REFERENCES users(id),
    FOREIGN KEY (group_id) REFERENCES groups(id)
  );

  CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY,
    caller_id TEXT NOT NULL,
    receiver_id TEXT,
    group_id TEXT,
    type TEXT DEFAULT 'voice',
    status TEXT DEFAULT 'pending',
    started_at TEXT DEFAULT (datetime('now')),
    ended_at TEXT,
    FOREIGN KEY (caller_id) REFERENCES users(id),
    FOREIGN KEY (receiver_id) REFERENCES users(id),
    FOREIGN KEY (group_id) REFERENCES groups(id)
  );

  CREATE TABLE IF NOT EXISTS message_reads (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    read_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (message_id) REFERENCES messages(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE(message_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
  CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id);
  CREATE INDEX IF NOT EXISTS idx_messages_group ON messages(group_id);
  CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
  CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
  CREATE INDEX IF NOT EXISTS idx_message_reads_message ON message_reads(message_id);

  CREATE TABLE IF NOT EXISTS public_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    public_key TEXT NOT NULL,
    key_fingerprint TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

  return _db;
}

const db = getDb();

// Helper functions
export const dbHelpers = {
  // User operations
  createUser: (name: string, pin: string) => {
    const id = uuidv4();
    const colors = ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];
    db.prepare('INSERT INTO users (id, name, pin, avatar_color) VALUES (?, ?, ?, ?)').run(id, name, pin, avatarColor);
    return { id, name, avatar_color: avatarColor };
  },

  getUserByPin: (pin: string) => {
    return db.prepare('SELECT * FROM users WHERE pin = ?').get(pin) as any;
  },

  getUserById: (id: string) => {
    return db.prepare('SELECT id, name, avatar_color, is_online, last_seen FROM users WHERE id = ?').get(id) as any;
  },

  getAllUsers: () => {
    return db.prepare('SELECT id, name, avatar_color, is_online, last_seen FROM users').all() as any[];
  },

  updateUserStatus: (id: string, isOnline: boolean) => {
    db.prepare('UPDATE users SET is_online = ?, last_seen = datetime(\'now\') WHERE id = ?').run(isOnline ? 1 : 0, id);
  },

  // Contact operations
  addContact: (userId: string, contactId: string, nickname?: string) => {
    const id = uuidv4();
    db.prepare('INSERT OR IGNORE INTO contacts (id, user_id, contact_id, nickname) VALUES (?, ?, ?, ?)').run(id, userId, contactId, nickname || null);
    return id;
  },

  getContacts: (userId: string) => {
    return db.prepare(`
      SELECT c.*, u.name, u.avatar_color, u.is_online, u.last_seen 
      FROM contacts c 
      JOIN users u ON c.contact_id = u.id 
      WHERE c.user_id = ?
    `).all(userId) as any[];
  },

  removeContact: (userId: string, contactId: string) => {
    db.prepare('DELETE FROM contacts WHERE user_id = ? AND contact_id = ?').run(userId, contactId);
  },

  // Message operations
  sendMessage: (senderId: string, receiverId: string | null, groupId: string | null, content: string, type: string = 'text', fileUrl?: string, fileName?: string, fileSize?: number) => {
    const id = uuidv4();
    db.prepare('INSERT INTO messages (id, sender_id, receiver_id, group_id, content, type, file_url, file_name, file_size) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, senderId, receiverId, groupId, content, type, fileUrl || null, fileName || null, fileSize || null);
    return { id, sender_id: senderId, receiver_id: receiverId, group_id: groupId, content, type, file_url: fileUrl, file_name: fileName, file_size: fileSize, created_at: new Date().toISOString() };
  },

  getMessages: (userId: string, contactId: string, limit: number = 50) => {
    const messages = db.prepare(`
      SELECT m.*, u.name as sender_name, u.avatar_color as sender_avatar
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE (m.sender_id = ? AND m.receiver_id = ?)
         OR (m.sender_id = ? AND m.receiver_id = ?)
      ORDER BY m.created_at DESC
      LIMIT ?
    `).all(userId, contactId, contactId, userId, limit) as any[];

    // Add read status for each message
    return messages.map((msg) => {
      if (msg.sender_id === userId) {
        // Check if the receiver read our message
        const read = db.prepare('SELECT 1 FROM message_reads WHERE message_id = ? AND user_id = ?').get(msg.id, contactId);
        return { ...msg, delivery_status: read ? 'read' : 'delivered' };
      }
      return msg;
    });
  },

  getGroupMessages: (groupId: string, limit: number = 50) => {
    return db.prepare(`
      SELECT m.*, u.name as sender_name, u.avatar_color as sender_avatar
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE m.group_id = ?
      ORDER BY m.created_at DESC
      LIMIT ?
    `).all(groupId, limit) as any[];
  },

  // Group operations
  createGroup: (name: string, createdBy: string, description?: string) => {
    const id = uuidv4();
    const colors = ['#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];
    db.prepare('INSERT INTO groups (id, name, description, avatar_color, created_by) VALUES (?, ?, ?, ?, ?)').run(id, name, description || null, avatarColor, createdBy);
    db.prepare('INSERT INTO group_members (id, group_id, user_id, role) VALUES (?, ?, ?, ?)').run(uuidv4(), id, createdBy, 'admin');
    return { id, name, avatar_color: avatarColor };
  },

  addGroupMember: (groupId: string, userId: string, role: string = 'member') => {
    const id = uuidv4();
    db.prepare('INSERT OR IGNORE INTO group_members (id, group_id, user_id, role) VALUES (?, ?, ?, ?)').run(id, groupId, userId, role);
  },

  removeGroupMember: (groupId: string, userId: string) => {
    db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(groupId, userId);
  },

  getGroupMembers: (groupId: string) => {
    return db.prepare(`
      SELECT gm.*, u.name, u.avatar_color, u.is_online
      FROM group_members gm
      JOIN users u ON gm.user_id = u.id
      WHERE gm.group_id = ?
    `).all(groupId) as any[];
  },

  getUserGroups: (userId: string) => {
    return db.prepare(`
      SELECT g.*, gm.role
      FROM groups g
      JOIN group_members gm ON g.id = gm.group_id
      WHERE gm.user_id = ?
    `).all(userId) as any[];
  },

  // Call operations
  createCall: (callerId: string, receiverId: string | null, groupId: string | null, type: string) => {
    const id = uuidv4();
    db.prepare('INSERT INTO calls (id, caller_id, receiver_id, group_id, type, status) VALUES (?, ?, ?, ?, ?, ?)').run(id, callerId, receiverId, groupId, type, 'ringing');
    return { id, caller_id: callerId, receiver_id: receiverId, group_id: groupId, type };
  },

  updateCallStatus: (callId: string, status: string) => {
    if (status === 'ended') {
      db.prepare('UPDATE calls SET status = ?, ended_at = datetime(\'now\') WHERE id = ?').run(status, callId);
    } else {
      db.prepare('UPDATE calls SET status = ? WHERE id = ?').run(status, callId);
    }
  },

  getRecentCalls: (userId: string, limit: number = 20) => {
    return db.prepare(`
      SELECT c.*, u1.name as caller_name, u2.name as receiver_name
      FROM calls c
      LEFT JOIN users u1 ON c.caller_id = u1.id
      LEFT JOIN users u2 ON c.receiver_id = u2.id
      WHERE c.caller_id = ? OR c.receiver_id = ?
      ORDER BY c.started_at DESC
      LIMIT ?
    `).all(userId, userId, limit) as any[];
  },

  // Read receipt operations
  markMessageAsRead: (messageId: string, userId: string) => {
    db.prepare('INSERT OR IGNORE INTO message_reads (id, message_id, user_id) VALUES (?, ?, ?)').run(uuidv4(), messageId, userId);
  },

  markMessagesAsRead: (messageIds: string[], userId: string) => {
    const stmt = db.prepare('INSERT OR IGNORE INTO message_reads (id, message_id, user_id) VALUES (?, ?, ?)');
    const insertMany = db.transaction((ids: string[]) => {
      for (const id of ids) {
        stmt.run(uuidv4(), id, userId);
      }
    });
    insertMany(messageIds);
  },

  getMessageReadStatus: (messageIds: string[]) => {
    if (messageIds.length === 0) return [];
    const placeholders = messageIds.map(() => '?').join(',');
    return db.prepare(`
      SELECT message_id, user_id, read_at
      FROM message_reads
      WHERE message_id IN (${placeholders})
    `).all(...messageIds) as any[];
  },

  getUnreadCount: (senderId: string, receiverId: string) => {
    return db.prepare(`
      SELECT COUNT(*) as count
      FROM messages m
      LEFT JOIN message_reads mr ON m.id = mr.message_id AND mr.user_id = ?
      WHERE m.sender_id = ? AND m.receiver_id = ? AND mr.id IS NULL
    `).get(receiverId, senderId, receiverId) as any;
  },

  getUnreadGroupCount: (senderId: string, groupId: string) => {
    return db.prepare(`
      SELECT COUNT(*) as count
      FROM messages m
      LEFT JOIN message_reads mr ON m.id = mr.message_id AND mr.user_id = ?
      WHERE m.sender_id = ? AND m.group_id = ? AND mr.id IS NULL
    `).get(senderId, senderId, groupId) as any;
  },

  // Public key operations (E2E encryption)
  storePublicKey: (userId: string, publicKey: string, fingerprint?: string) => {
    db.prepare(`
      INSERT INTO public_keys (id, user_id, public_key, key_fingerprint, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET public_key = ?, key_fingerprint = ?, updated_at = datetime('now')
    `).run(uuidv4(), userId, publicKey, fingerprint || null, publicKey, fingerprint || null);
  },

  getPublicKey: (userId: string) => {
    return db.prepare('SELECT * FROM public_keys WHERE user_id = ?').get(userId) as any;
  },

  getPublicKeysForUsers: (userIds: string[]) => {
    if (userIds.length === 0) return [];
    const placeholders = userIds.map(() => '?').join(',');
    return db.prepare(`
      SELECT * FROM public_keys WHERE user_id IN (${placeholders})
    `).all(...userIds) as any[];
  }
};

export default db;
