import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import { sendFcmPushToUser } from '@/lib/fcm';
import { notifyAdminsOnUserModuleChange } from '@/lib/admin-update-notifications';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string; subcollection: string[] }> }
) {
  try {
    const { collection, id, subcollection } = await params;
    if (subcollection.length % 2 === 1) {
      // Odd number e.g. ['nvrs'] -> List of items in subcollection
      const path = `${collection}/${id}/${subcollection.join('/')}`;
      const items = await DataService.getCollection(path);
      return NextResponse.json({ data: items });
    } else {
      // Even number e.g. ['nvrs', 'nvr123'] -> Single document
      const collectionPath = `${collection}/${id}/${subcollection.slice(0, -1).join('/')}`;
      const docId = subcollection[subcollection.length - 1];
      const item = await DataService.getDoc(collectionPath, docId);
      return NextResponse.json({ data: item });
    }
  } catch (error: any) {
    console.error(`Error fetching subcollection:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string; subcollection: string[] }> }
) {
  try {
    const { collection, id, subcollection } = await params;
    const path = `${collection}/${id}/${subcollection.join('/')}`;
    const body = await request.json();
    const created = await DataService.createDoc(path, body);
    if (collection.toLowerCase() === 'users' && subcollection[0]?.toLowerCase() === 'notifications') {
      sendFcmPushToUser(id, body.title || 'CREST Update', body.body || '', body.url).catch(() => {});
    } else if (created && request.headers.get('x-skip-notifications') !== 'true') {
      notifyAdminsOnUserModuleChange({
        collection,
        action: 'created',
        recordId: id,
        record: created || body,
        patchBody: body,
      }).catch(() => {});
    }
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error: any) {
    console.error(`Error creating document in ${collection}/${id}/${subcollection}:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string; subcollection: string[] }> }
) {
  try {
    const { collection, id, subcollection } = await params;
    const collectionPath = `${collection}/${id}/${subcollection.slice(0, -1).join('/')}`;
    const docId = subcollection[subcollection.length - 1];
    const body = await request.json();
    const updated = await DataService.updateDoc(collectionPath, docId, body);
    if (updated && request.headers.get('x-skip-notifications') !== 'true') {
      notifyAdminsOnUserModuleChange({
        collection,
        action: 'updated',
        recordId: id,
        record: updated,
        patchBody: body,
      }).catch(() => {});
    }
    return NextResponse.json({ data: updated });
  } catch (error: any) {
    console.error(`Error updating document in subcollection:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string; subcollection: string[] }> }
) {
  try {
    const { collection, id, subcollection } = await params;
    const collectionPath = `${collection}/${id}/${subcollection.slice(0, -1).join('/')}`;
    const docId = subcollection[subcollection.length - 1];
    await DataService.deleteDoc(collectionPath, docId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error(`Error deleting document in subcollection:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
