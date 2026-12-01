// Remove secrets from user records unless the caller is an admin
// (admins need password hashes so database Backup/Restore keeps passwords).
const SECRET_USER_FIELDS = ['passwordHash', 'fcmToken'];

function isUserCollection(collection: string) {
  const c = collection.toLowerCase();
  return c === 'users' || c === 'userprofiles';
}

function strip(record: any) {
  if (!record || typeof record !== 'object') return record;
  const copy = { ...record };
  for (const f of SECRET_USER_FIELDS) delete copy[f];
  return copy;
}

export function redactForCaller(request: Request, collection: string, data: any) {
  if (!isUserCollection(collection)) return data;
  if (request.headers.get('x-crest-role') === 'admin') return data;
  return Array.isArray(data) ? data.map(strip) : strip(data);
}
