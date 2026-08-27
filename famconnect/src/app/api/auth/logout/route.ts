import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { getAuthUser, clearAuthCookie } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (authUser) {
      // Update offline status
      dbHelpers.updateUserStatus(authUser.userId, false);
    }

    const response = NextResponse.json({ success: true });
    const cookieHeader = clearAuthCookie();
    response.headers.set('Set-Cookie', cookieHeader['Set-Cookie']);
    
    return response;
  } catch (error) {
    console.error('Logout error:', error);
    return NextResponse.json({ error: 'Failed to logout' }, { status: 500 });
  }
}
