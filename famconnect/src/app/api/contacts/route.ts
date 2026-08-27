import { NextRequest, NextResponse } from 'next/server';
import { dbHelpers } from '@/lib/database';
import { getAuthUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const contacts = dbHelpers.getContacts(authUser.userId);
    return NextResponse.json({ contacts });
  } catch (error) {
    console.error('Get contacts error:', error);
    return NextResponse.json({ error: 'Failed to get contacts' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { contactId, nickname } = await request.json();

    if (!contactId) {
      return NextResponse.json({ error: 'Contact ID is required' }, { status: 400 });
    }

    // Check if contact exists
    const contactUser = dbHelpers.getUserById(contactId);
    if (!contactUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Can't add yourself
    if (contactId === authUser.userId) {
      return NextResponse.json({ error: 'Cannot add yourself as a contact' }, { status: 400 });
    }

    // Add contact
    const contact = dbHelpers.addContact(authUser.userId, contactId, nickname);
    
    return NextResponse.json({ contact }, { status: 201 });
  } catch (error) {
    console.error('Add contact error:', error);
    return NextResponse.json({ error: 'Failed to add contact' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authUser = await getAuthUser();
    
    if (!authUser) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { contactId } = await request.json();

    if (!contactId) {
      return NextResponse.json({ error: 'Contact ID is required' }, { status: 400 });
    }

    dbHelpers.removeContact(authUser.userId, contactId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Remove contact error:', error);
    return NextResponse.json({ error: 'Failed to remove contact' }, { status: 500 });
  }
}
