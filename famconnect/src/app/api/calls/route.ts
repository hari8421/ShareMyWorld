import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { getAuthUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const calls = dbHelpers.getRecentCalls(authUser.userId);
    return NextResponse.json({ calls });
  } catch (error) {
    console.error('Get calls error:', error);
    return NextResponse.json({ error: 'Failed to get calls' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { receiverId, groupId, type } = await request.json();

    if (!receiverId && !groupId) {
      return NextResponse.json({ error: 'Receiver ID or Group ID is required' }, { status: 400 });
    }

    const call = dbHelpers.createCall(
      authUser.userId,
      receiverId || null,
      groupId || null,
      type || 'voice'
    );

    return NextResponse.json({ call }, { status: 201 });
  } catch (error) {
    console.error('Create call error:', error);
    return NextResponse.json({ error: 'Failed to create call' }, { status: 500 });
  }
}
