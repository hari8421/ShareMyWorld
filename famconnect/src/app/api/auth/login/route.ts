import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { generateToken, setAuthCookie } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { pin } = await request.json();

    if (!pin) {
      return NextResponse.json({ error: 'PIN is required' }, { status: 400 });
    }

    // Find user by PIN
    const user = dbHelpers.getUserByPin(pin);
    if (!user) {
      return NextResponse.json({ error: 'Invalid PIN' }, { status: 401 });
    }

    // Update online status
    dbHelpers.updateUserStatus(user.id, true);

    // Generate token
    const token = generateToken({ userId: user.id, name: user.name });
    
    const response = NextResponse.json({ 
      user: { id: user.id, name: user.name, avatar_color: user.avatar_color },
      token 
    });
    
    const cookieHeader = setAuthCookie(token);
    response.headers.set('Set-Cookie', cookieHeader['Set-Cookie']);
    
    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Failed to login' }, { status: 500 });
  }
}
