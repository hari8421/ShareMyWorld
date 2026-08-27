import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { generateToken, setAuthCookie } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { name, pin } = await request.json();

    if (!name || !pin) {
      return NextResponse.json({ error: 'Name and PIN are required' }, { status: 400 });
    }

    if (pin.length < 4) {
      return NextResponse.json({ error: 'PIN must be at least 4 digits' }, { status: 400 });
    }

    // Check if PIN already exists
    const existingUser = dbHelpers.getUserByPin(pin);
    if (existingUser) {
      return NextResponse.json({ error: 'This PIN is already taken' }, { status: 409 });
    }

    // Create user
    const user = dbHelpers.createUser(name, pin);
    
    // Generate token
    const token = generateToken({ userId: user.id, name: user.name });
    
    const response = NextResponse.json({ user, token }, { status: 201 });
    const cookieHeader = setAuthCookie(token);
    response.headers.set('Set-Cookie', cookieHeader['Set-Cookie']);
    
    return response;
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Failed to register' }, { status: 500 });
  }
}
