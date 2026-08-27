import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { getAuthUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const users = dbHelpers.getAllUsers();
    
    // Filter out the current user
    const filteredUsers = users.filter(u => u.id !== authUser.userId);
    
    return NextResponse.json({ users: filteredUsers });
  } catch (error) {
    console.error('Get users error:', error);
    return NextResponse.json({ error: 'Failed to get users' }, { status: 500 });
  }
}
