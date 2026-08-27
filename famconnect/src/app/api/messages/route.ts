import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { getAuthUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const contactId = searchParams.get('contactId');
    const groupId = searchParams.get('groupId');

    if (!contactId && !groupId) {
      return NextResponse.json({ error: 'Contact ID or Group ID is required' }, { status: 400 });
    }

    let messages;
    if (contactId) {
      messages = dbHelpers.getMessages(authUser.userId, contactId);
    } else {
      messages = dbHelpers.getGroupMessages(groupId!);
    }

    return NextResponse.json({ messages });
  } catch (error) {
    console.error('Get messages error:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { receiverId, groupId, content, type, fileUrl, fileName, fileSize } = await request.json();

    if (!receiverId && !groupId) {
      return NextResponse.json({ error: 'Receiver ID or Group ID is required' }, { status: 400 });
    }

    if (!content && !fileUrl) {
      return NextResponse.json({ error: 'Content or file is required' }, { status: 400 });
    }

    const message = dbHelpers.sendMessage(
      authUser.userId,
      receiverId || null,
      groupId || null,
      content || '',
      type || 'text',
      fileUrl,
      fileName,
      fileSize
    );

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}
