import { NextResponse } from 'next/server';
import { DataService } from '@/services/data-service';
import {
  isAssignmentTrackedCollection,
  notifyAssignmentsOnUpdate,
} from '@/lib/assignment-notifications';
import {
  isPointsTrackedCollection,
  notifyPointsAchievedOnUpdate,
} from '@/lib/points-notifications';
import { notifyAdminsOnUserModuleChange } from '@/lib/admin-update-notifications';
import { syncScheduleAssignmentsToModules } from '@/lib/schedule-assignment-sync';
import { syncUserToBranchDevices } from '@/lib/zkteco-adms';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  let collectionName = '';
  let docId = '';
  try {
    const { collection, id } = await params;
    collectionName = collection;
    docId = id;
    const item = await DataService.getDoc(collection, id);
    if (!item) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }
    return NextResponse.json({ data: item });
  } catch (error: any) {
    console.error(`Error fetching document ${docId} in ${collectionName}:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  let collectionName = '';
  let docId = '';
  try {
    const { collection, id } = await params;
    collectionName = collection;
    docId = id;
    const body = await request.json();
    const shouldFetchPrevious =
      isAssignmentTrackedCollection(collection) || isPointsTrackedCollection(collection);
    const previousDoc = shouldFetchPrevious ? await DataService.getDoc(collection, id) : null;

    const updated = await DataService.updateDoc(collection, id, body);

    const lowerCol = collection.toLowerCase();
    let zktecoQueued = 0;
    if (updated && (lowerCol === 'users' || lowerCol === 'userprofiles')) {
      zktecoQueued = await syncUserToBranchDevices(updated as any).catch(() => 0);
    }

    if (updated && lowerCol === 'schedules' && (body?.assignments || (updated as any)?.assignments)) {
      await syncScheduleAssignmentsToModules(body?.assignments || (updated as any)?.assignments).catch(() => {});
    }

    if (updated && isAssignmentTrackedCollection(collection)) {
      notifyAssignmentsOnUpdate(collection, previousDoc, updated).catch(() => {});
    }

    if (updated && isPointsTrackedCollection(collection)) {
      notifyPointsAchievedOnUpdate(collection, previousDoc, updated).catch(() => {});
    }

    if (updated && request.headers.get('x-skip-notifications') !== 'true') {
      notifyAdminsOnUserModuleChange({
        collection,
        action: 'updated',
        recordId: id,
        record: updated,
        patchBody: body,
        previous: previousDoc,
      }).catch(() => {});
    }

    return NextResponse.json({ data: updated, zktecoQueued });
  } catch (error: any) {
    console.error(`Error updating document ${docId} in ${collectionName}:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ collection: string; id: string }> }
) {
  return PATCH(request, context);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  let collectionName = '';
  let docId = '';
  try {
    const { collection, id } = await params;
    collectionName = collection;
    docId = id;
    await DataService.deleteDoc(collection, id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error(`Error deleting document ${docId} in ${collectionName}:`, error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
