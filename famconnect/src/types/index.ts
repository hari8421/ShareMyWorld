export interface User {
  id: string;
  name: string;
  avatar_color: string;
  is_online: boolean;
  last_seen: string;
}

export interface Contact {
  id: string;
  user_id: string;
  contact_id: string;
  nickname: string | null;
  name: string;
  avatar_color: string;
  is_online: boolean;
  last_seen: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  group_id: string | null;
  content: string | null;
  type: 'text' | 'file' | 'image' | 'audio' | 'video';
  file_url: string | null;
  file_name: string | null;
  file_size: number | null;
  created_at: string;
  sender_name?: string;
  sender_avatar?: string;
  read_by?: string[];
  delivery_status?: 'sent' | 'delivered' | 'read';
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  avatar_color: string;
  created_by: string;
  created_at: string;
  role?: 'admin' | 'member';
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: 'admin' | 'member';
  joined_at: string;
  name: string;
  avatar_color: string;
  is_online: boolean;
}

export interface Call {
  id: string;
  caller_id: string;
  receiver_id: string | null;
  group_id: string | null;
  type: 'voice' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined';
  started_at: string;
  ended_at: string | null;
  caller_name?: string;
  receiver_name?: string;
}

export interface SocketEvents {
  // Client events
  'user:online': (userId: string) => void;
  'user:offline': (userId: string) => void;
  'message:send': (data: { receiverId?: string; groupId?: string; content: string; type?: string; fileUrl?: string; fileName?: string; fileSize?: number }) => void;
  'message:receive': (message: Message) => void;
  'typing:start': (data: { receiverId?: string; groupId?: string }) => void;
  'typing:stop': (data: { receiverId?: string; groupId?: string }) => void;
  'call:initiate': (data: { receiverId: string; type: 'voice' | 'video' }) => void;
  'call:accept': (data: { callId: string }) => void;
  'call:decline': (data: { callId: string }) => void;
  'call:end': (data: { callId: string }) => void;
  'call:incoming': (call: Call & { caller_name: string }) => void;
  'call:status': (data: { callId: string; status: string }) => void;
  'webrtc:offer': (data: { callId: string; offer: RTCSessionDescriptionInit }) => void;
  'webrtc:answer': (data: { callId: string; answer: RTCSessionDescriptionInit }) => void;
  'webrtc:ice-candidate': (data: { callId: string; candidate: RTCIceCandidateInit }) => void;
}
