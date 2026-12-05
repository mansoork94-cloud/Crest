import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { DataService } from '@/services/data-service';

export interface ParsedNvrImport {
  nvrNumber: string;
  ipAddress: string;
  brand?: string;
  model?: string;
  totalChannels?: number | null;
  firmwareVersion?: string;
  username?: string;
  password?: string;
  hdds?: Array<{ size: string; count: number }>;
}

export interface ParsedCameraImport {
  name: string;
  ipAddress: string;
  nvr?: string;
  brand?: string;
  model?: string;
  level?: string;
  drawingNumber?: string;
  location?: string;
  resolution?: string;
  encoding?: string;
  frameRate?: number | null;
  bitrate?: number | null;
  username?: string;
  password?: string;
}

export interface ParsedOtherDeviceImport {
  device: string;
  brand?: string;
  model?: string;
  quantity?: number | null;
  firmware?: string;
  username?: string;
  password?: string;
}

export interface ParsedSiteImport {
  name: string;
  clientName: string;
  projectName?: string;
  mccId?: string;
  siteType?: 'CCTV' | 'Networking' | 'Both' | string;
  amcType?: string;
  entityStatus?: string;
  verificationStatus?: string;
  operationalStatus?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  nvrs: ParsedNvrImport[];
  cameras: ParsedCameraImport[];
  otherDevices: ParsedOtherDeviceImport[];
}

async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  let user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user && payload.email) {
    user = await db.user.findUnique({ where: { email: payload.email } });
  }
  if (!user || user.status === 'inactive' || user.status === 'disabled') return null;
  return user;
}

function normKey(s: any): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function strVal(v: any): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function numVal(v: any): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function pick(row: Record<string, any>, keys: string[]): string {
  const normalizedMap: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    normalizedMap[normKey(k)] = v;
  }
  for (const k of keys) {
    const val = normalizedMap[normKey(k)];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseHdds(raw: string): Array<{ size: string; count: number }> {
  if (!raw) return [];
  return raw
    .split(/[,;]+/)
    .map((part) => {
      const m = part.trim().match(/^(.+?)\s*[x×*]\s*(\d+)$/i);
      if (m) return { size: m[1].trim(), count: Number(m[2]) || 1 };
      return { size: part.trim(), count: 1 };
    })
    .filter((h) => h.size);
}

function parseCameraFromRow(row: Record<string, any>, fallbackIndex: number): ParsedCameraImport | null {
  const name = pick(row, ['name', 'cameraName', 'cam']);
  const ip = pick(row, ['ipAddress', 'ip']);
  if (!name && !ip) return null;
  return {
    name: name || `CAM-${fallbackIndex}`,
    ipAddress: ip || '0.0.0.0',
    nvr: pick(row, ['nvr', 'nvrNumber']),
    brand: pick(row, ['brand']),
    model: pick(row, ['model']),
    level: pick(row, ['level', 'floor']),
    drawingNumber: pick(row, ['drawingNumber', 'drawingNo']),
    location: pick(row, ['location', 'area']),
    resolution: pick(row, ['resolution']),
    encoding: pick(row, ['encoding', 'codec']),
    frameRate: numVal(pick(row, ['frameRate', 'fps'])),
    bitrate: numVal(pick(row, ['bitrate'])),
    username: pick(row, ['username', 'user']),
    password: pick(row, ['password', 'pass']),
  };
}

function parseExcelCamerasOnly(buffer: Buffer): ParsedCameraImport[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) return [];
  const camSheet =
    sheetNames.find((s) => normKey(s).includes('camera') || normKey(s).includes('cam')) ||
    sheetNames[0];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[camSheet], { defval: '' });
  const cameras: ParsedCameraImport[] = [];
  for (const row of rows) {
    const cam = parseCameraFromRow(row, cameras.length + 1);
    if (cam) cameras.push(cam);
  }
  return cameras;
}

function normalizeSiteType(raw: string): 'CCTV' | 'Networking' | 'Both' {
  const v = raw.toLowerCase();
  if (v.includes('both')) return 'Both';
  if (v.includes('net')) return 'Networking';
  return 'CCTV';
}

function parseExcelWorkbook(buffer: Buffer, fileName: string): ParsedSiteImport[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) return [];

  const getRows = (name: string) =>
    XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[name], { defval: '' });

  const findSheet = (candidates: string[]) =>
    sheetNames.find((s) => candidates.some((c) => normKey(s).includes(c)));

  const sitesSheet = findSheet(['sites', 'sitedetail', 'siteinfo']) || sheetNames[0];
  const nvrSheet = findSheet(['nvr']);
  const camSheet = findSheet(['camera', 'cam']);
  const devSheet = findSheet(['otherdevice', 'device']);

  const siteMap = new Map<string, ParsedSiteImport>();
  const ensureSite = (name: string, seedRow?: Record<string, any>): ParsedSiteImport => {
    const key = name.trim().toLowerCase();
    const existing = siteMap.get(key);
    if (existing) return existing;
    const row = seedRow || {};
    const site: ParsedSiteImport = {
      name: name.trim(),
      clientName: pick(row, ['clientName', 'client', 'customer', 'company']),
      projectName: pick(row, ['projectName', 'project']),
      mccId: pick(row, ['mccId', 'mcc', 'mccNumber']),
      siteType: normalizeSiteType(pick(row, ['siteType', 'type', 'systemType']) || 'CCTV'),
      amcType: pick(row, ['amcType', 'amc']),
      entityStatus: pick(row, ['entityStatus', 'entity']),
      verificationStatus: pick(row, ['verificationStatus', 'verified']) || 'Unverified',
      operationalStatus: pick(row, ['operationalStatus', 'status']) || 'Open',
      address: pick(row, ['address', 'location', 'siteAddress']),
      latitude: numVal(pick(row, ['latitude', 'lat'])),
      longitude: numVal(pick(row, ['longitude', 'lng', 'lon'])),
      contactPerson: pick(row, ['contactPerson', 'contactName', 'contact']),
      contactPhone: pick(row, ['contactPhone', 'phone', 'mobile', 'tel']),
      notes: pick(row, ['notes', 'remarks', 'description']),
      nvrs: [],
      cameras: [],
      otherDevices: [],
    };
    siteMap.set(key, site);
    return site;
  };

  const fallbackName = fileName.replace(/\.[^.]+$/, '').trim() || 'Imported Site';

  for (const row of getRows(sitesSheet)) {
    const siteName = pick(row, ['siteName', 'name', 'site', 'locationName']) || fallbackName;
    if (!siteName) continue;
    const site = ensureSite(siteName, row);

    // Also support single-sheet inline NVR columns (e.g., NVR IP / NVR Username / NVR Password)
    const inlineNvrIp = pick(row, ['nvrIp', 'nvrIpAddress', 'ipAddress', 'ip']);
    const inlineNvrUser = pick(row, ['nvrUsername', 'nvrUser', 'username']);
    const inlineNvrPass = pick(row, ['nvrPassword', 'nvrPass', 'password']);
    const inlineNvrNum = pick(row, ['nvrNumber', 'nvrName', 'nvr']);
    if (inlineNvrIp || inlineNvrNum || inlineNvrUser || inlineNvrPass) {
      site.nvrs.push({
        nvrNumber: inlineNvrNum || `NVR-${site.nvrs.length + 1}`,
        ipAddress: inlineNvrIp || '0.0.0.0',
        brand: pick(row, ['nvrBrand', 'brand']),
        model: pick(row, ['nvrModel', 'model']),
        totalChannels: numVal(pick(row, ['totalChannels', 'channels'])),
        firmwareVersion: pick(row, ['firmwareVersion', 'firmware']),
        username: inlineNvrUser,
        password: inlineNvrPass,
        hdds: parseHdds(pick(row, ['hdds', 'hdd'])),
      });
    }
  }

  const resolveTargetSite = (row: Record<string, any>): ParsedSiteImport => {
    const rowSite = pick(row, ['siteName', 'site', 'siteDetail']);
    if (rowSite) return ensureSite(rowSite, row);
    const first = Array.from(siteMap.values())[0];
    if (first) return first;
    return ensureSite(fallbackName);
  };

  if (nvrSheet && nvrSheet !== sitesSheet) {
    for (const row of getRows(nvrSheet)) {
      const ip = pick(row, ['ipAddress', 'ip', 'nvrIp']);
      const num = pick(row, ['nvrNumber', 'nvrName', 'name', 'nvr']);
      if (!ip && !num) continue;
      const site = resolveTargetSite(row);
      site.nvrs.push({
        nvrNumber: num || `NVR-${site.nvrs.length + 1}`,
        ipAddress: ip || '0.0.0.0',
        brand: pick(row, ['brand']),
        model: pick(row, ['model']),
        totalChannels: numVal(pick(row, ['totalChannels', 'channels'])),
        firmwareVersion: pick(row, ['firmwareVersion', 'firmware']),
        username: pick(row, ['username', 'user']),
        password: pick(row, ['password', 'pass']),
        hdds: parseHdds(pick(row, ['hdds', 'hdd'])),
      });
    }
  }

  if (camSheet && camSheet !== sitesSheet) {
    for (const row of getRows(camSheet)) {
      const site = resolveTargetSite(row);
      const cam = parseCameraFromRow(row, site.cameras.length + 1);
      if (cam) site.cameras.push(cam);
    }
  }

  if (devSheet && devSheet !== sitesSheet) {
    for (const row of getRows(devSheet)) {
      const device = pick(row, ['device', 'name', 'deviceName', 'type']);
      if (!device) continue;
      const site = resolveTargetSite(row);
      site.otherDevices.push({
        device,
        brand: pick(row, ['brand']),
        model: pick(row, ['model']),
        quantity: numVal(pick(row, ['quantity', 'qty'])),
        firmware: pick(row, ['firmware', 'firmwareVersion']),
        username: pick(row, ['username', 'user']),
        password: pick(row, ['password', 'pass']),
      });
    }
  }

  return Array.from(siteMap.values());
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractHtmlTables(html: string): string[][][] {
  const tables: string[][][] = [];
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) || [];
  for (const t of tableMatches) {
    const rows: string[][] = [];
    const trMatches = t.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    for (const tr of trMatches) {
      const cells: string[] = [];
      const tdMatches = tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || [];
      for (const td of tdMatches) {
        cells.push(stripHtml(td));
      }
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

async function parseWordDocument(buffer: Buffer, fileName: string): Promise<ParsedSiteImport[]> {
  const [{ value: html }, { value: rawText }] = await Promise.all([
    mammoth.convertToHtml({ buffer }),
    mammoth.extractRawText({ buffer }),
  ]);

  const fallbackName = fileName.replace(/\.[^.]+$/, '').trim() || 'Imported Word Site';
  const site: ParsedSiteImport = {
    name: fallbackName,
    clientName: '',
    siteType: 'CCTV',
    verificationStatus: 'Unverified',
    operationalStatus: 'Open',
    nvrs: [],
    cameras: [],
    otherDevices: [],
  };

  // 1. Parse key:value lines from raw text
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^([^:]{2,40}):\s*(.+)$/);
    if (!m) continue;
    const k = normKey(m[1]);
    const v = m[2].trim();
    if (!v) continue;
    if (k === 'sitename' || k === 'site') site.name = v;
    else if (k === 'client' || k === 'clientname' || k === 'customer') site.clientName = v;
    else if (k === 'project' || k === 'projectname') site.projectName = v;
    else if (k === 'mccid' || k === 'mcc') site.mccId = v;
    else if (k === 'sitetype' || k === 'type') site.siteType = normalizeSiteType(v);
    else if (k === 'amctype' || k === 'amc') site.amcType = v;
    else if (k === 'address' || k === 'location') site.address = v;
    else if (k === 'contactperson' || k === 'contact') site.contactPerson = v;
    else if (k === 'contactphone' || k === 'phone' || k === 'mobile') site.contactPhone = v;
    else if (k === 'notes' || k === 'remarks') site.notes = v;
    else if (k === 'nvrip' || k === 'nvripaddress') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: v });
      else site.nvrs[0].ipAddress = v;
    } else if (k === 'nvrusername' || k === 'nvruser') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: '0.0.0.0', username: v });
      else site.nvrs[0].username = v;
    } else if (k === 'nvrpassword' || k === 'nvrpass') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: '0.0.0.0', password: v });
      else site.nvrs[0].password = v;
    }
  }

  // 2. Parse Word tables
  const tables = extractHtmlTables(html);
  for (const rows of tables) {
    if (rows.length < 2) continue;
    const headerNorms = rows[0].map(normKey);

    // Check if 2-column Key-Value site table
    const looksLikeKv =
      rows[0].length === 2 &&
      !headerNorms.some((h) => h.includes('ip') || h.includes('password') || h.includes('camera'));
    if (looksLikeKv) {
      for (const [rawK, rawV] of rows) {
        const k = normKey(rawK);
        const v = strVal(rawV);
        if (!v) continue;
        if (k === 'sitename' || k === 'site') site.name = v;
        else if (k === 'client' || k === 'clientname') site.clientName = v;
        else if (k === 'project' || k === 'projectname') site.projectName = v;
        else if (k === 'mccid' || k === 'mcc') site.mccId = v;
        else if (k === 'sitetype') site.siteType = normalizeSiteType(v);
        else if (k === 'amctype' || k === 'amc') site.amcType = v;
        else if (k === 'address') site.address = v;
        else if (k === 'contactperson' || k === 'contact') site.contactPerson = v;
        else if (k === 'contactphone' || k === 'phone' || k === 'mobile') site.contactPhone = v;
        else if (k === 'notes' || k === 'remarks') site.notes = v;
      }
      continue;
    }

    const toObjects = () =>
      rows.slice(1).map((cells) => {
        const obj: Record<string, string> = {};
        rows[0].forEach((h, idx) => {
          obj[h || `col${idx}`] = cells[idx] || '';
        });
        return obj;
      });

    const isNvrTable = headerNorms.some((h) => h.includes('nvr') || h.includes('channel') || h.includes('hdd'));
    const isCamTable = headerNorms.some((h) => h.includes('camera') || h.includes('cam') || h.includes('resolution'));
    const isDevTable = headerNorms.some((h) => h.includes('device') || h.includes('switch') || h.includes('firmware'));

    if (isNvrTable && !isCamTable) {
      for (const obj of toObjects()) {
        const ip = pick(obj, ['ipAddress', 'ip', 'nvrIp']);
        const num = pick(obj, ['nvrNumber', 'nvr', 'name']);
        if (!ip && !num) continue;
        site.nvrs.push({
          nvrNumber: num || `NVR-${site.nvrs.length + 1}`,
          ipAddress: ip || '0.0.0.0',
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          totalChannels: numVal(pick(obj, ['totalChannels', 'channels'])),
          firmwareVersion: pick(obj, ['firmwareVersion', 'firmware']),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
          hdds: parseHdds(pick(obj, ['hdds', 'hdd'])),
        });
      }
    } else if (isCamTable) {
      for (const obj of toObjects()) {
        const name = pick(obj, ['name', 'cameraName', 'cam']);
        const ip = pick(obj, ['ipAddress', 'ip']);
        if (!name && !ip) continue;
        site.cameras.push({
          name: name || `CAM-${site.cameras.length + 1}`,
          ipAddress: ip || '0.0.0.0',
          nvr: pick(obj, ['nvr', 'nvrNumber']),
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          level: pick(obj, ['level', 'floor']),
          drawingNumber: pick(obj, ['drawingNumber', 'drawingNo']),
          location: pick(obj, ['location', 'area']),
          resolution: pick(obj, ['resolution']),
          encoding: pick(obj, ['encoding', 'codec']),
          frameRate: numVal(pick(obj, ['frameRate', 'fps'])),
          bitrate: numVal(pick(obj, ['bitrate'])),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
        });
      }
    } else if (isDevTable) {
      for (const obj of toObjects()) {
        const device = pick(obj, ['device', 'name', 'deviceName']);
        if (!device) continue;
        site.otherDevices.push({
          device,
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          quantity: numVal(pick(obj, ['quantity', 'qty'])),
          firmware: pick(obj, ['firmware', 'firmwareVersion']),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
        });
      }
    }
  }

  return [site];
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const template = searchParams.get('template');
  if (template === 'cameras-xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Name': 'CAM-01 Entrance',
          'IP Address': '192.168.1.101',
          'Level': 'Ground',
          'Drawing Number': 'DWG-01',
          'Brand': 'Hikvision',
          'Model': 'DS-2CD2143G2-I',
          'NVR': 'NVR-1',
          'Frame Rate': 25,
          'Bitrate': 4096,
          'Encoding': 'H.265',
          'Resolution': '4MP',
          'Location': 'Main Lobby',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'Cameras'
    );
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="crest-cameras-template.xlsx"',
      },
    });
  }
  if (template === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Client Name': 'Example Client LLC',
          'Project Name': 'CCTV Upgrade',
          'MCC ID': 'MCC-1042',
          'Site Type': 'CCTV',
          'AMC Type': 'Comprehensive',
          'Address': 'Abu Dhabi, UAE',
          'Contact Person': 'Ahmed Ali',
          'Contact Phone': '+971501234567',
          'Notes': 'Main gate security room',
        },
      ]),
      'Sites'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'NVR Number': 'NVR-1',
          'IP Address': '192.168.1.10',
          'Brand': 'Hikvision',
          'Model': 'DS-7732NI-K4',
          'Channels': 32,
          'Firmware': 'V4.71',
          'HDDs': '4TB x 2',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'NVRs'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Camera Name': 'CAM-01 Entrance',
          'IP Address': '192.168.1.101',
          'NVR': 'NVR-1',
          'Brand': 'Hikvision',
          'Model': 'DS-2CD2143G2-I',
          'Level': 'Ground',
          'Drawing No': 'DWG-01',
          'Location': 'Main Lobby',
          'Resolution': '4MP',
          'Encoding': 'H.265',
          'FPS': 25,
          'Bitrate': 4096,
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'Cameras'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Device': '24-Port PoE Switch',
          'Brand': 'Cisco',
          'Model': 'CBS250-24P',
          'Qty': 1,
          'Firmware': '3.3.0',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'Other Devices'
    );
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="crest-site-details-template.xlsx"',
      },
    });
  }
  const reqUrl = new URL(request.url);
  if (reqUrl.searchParams.get('template') === 'nvrs-xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'NVR Number': 'NVR01',
          'IP Address': '192.168.1.100',
          'Brand': 'Hikvision',
          'Model': 'DS-7732NI-K4',
          'Total Channels': 32,
          'Firmware Version': 'V4.71.005',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
          'HDDs': '8TB x 4',
        },
        {
          'NVR Number': 'NVR02',
          'IP Address': '192.168.1.101',
          'Brand': 'Hikvision',
          'Model': 'DS-7716NI-K4',
          'Total Channels': 16,
          'Firmware Version': 'V4.71.005',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
          'HDDs': '4TB x 2',
        },
      ]),
      'NVRs'
    );
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="crest-nvrs-template.xlsx"',
      },
    });
  }
  return NextResponse.json({ ok: true });
}

function sheetRowsWithSmartHeader(sheet: XLSX.WorkSheet): Record<string, any>[] {
  const direct = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
  if (direct.length > 0) {
    const firstKeys = Object.keys(direct[0] || {}).map((k) => normKey(k));
    const hasUsefulHeader = firstKeys.some((k) =>
      ['ip', 'ipaddress', 'name', 'cameraname', 'camera', 'nvr', 'nvrnumber', 'nvrno', 'brand', 'model', 'host'].some((h) =>
        k.includes(h)
      )
    );
    if (hasUsefulHeader) return direct;
  }

  const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const cells = (matrix[i] || []).map((c) => normKey(c)).filter(Boolean);
    const hits = cells.filter((c) =>
      ['ip', 'ipaddress', 'name', 'camera', 'nvr', 'brand', 'model', 'host', 'resolution', 'channel', 'hdd', 'location'].some((k) =>
        c.includes(k)
      )
    ).length;
    if (hits >= 2) {
      headerRowIdx = i;
      break;
    }
  }
  if (headerRowIdx < 0) return direct;

  const headers = (matrix[headerRowIdx] || []).map((h, idx) => strVal(h) || `Col_${idx + 1}`);
  const out: Record<string, any>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    const obj: Record<string, any> = {};
    let nonEmpty = false;
    for (let c = 0; c < headers.length; c++) {
      const val = strVal(rowArr[c]);
      if (val) nonEmpty = true;
      obj[headers[c]] = val;
    }
    if (nonEmpty) out.push(obj);
  }
  return out;
}

function parseNvrStandaloneRow(row: Record<string, any>, fallbackIndex: number): ParsedNvrImport | null {
  const nvrNumber = pick(row, [
    'NVR Number', 'NVR No', 'NVR', 'NVR Name', 'Recorder', 'Device Name', 'Name', 'Unit', 'No',
  ]);
  const ipAddress = pick(row, [
    'IP Address', 'IP', 'NVR IP', 'Host', 'Host IP', 'IP Addr', 'Address',
  ]);
  if (!nvrNumber && !ipAddress) return null;
  if (normKey(nvrNumber) === 'total' || normKey(ipAddress) === 'total') return null;

  const brand = pick(row, ['Brand', 'Make', 'Manufacturer']);
  const model = pick(row, ['Model', 'Model No', 'Model Number', 'Part No']);
  const chStr = pick(row, [
    'Total Channels', 'Channels', 'Channel', 'Ch', 'Max Channels', 'Camera Capacity', 'Total Cameras', 'Cameras',
  ]);
  const firmwareVersion = pick(row, ['Firmware Version', 'Firmware', 'FW', 'Version']);
  const username = pick(row, ['Username', 'User Name', 'User', 'Login']);
  const password = pick(row, ['Password', 'Pass', 'Pwd']);
  const hddStr = pick(row, ['HDDs', 'HDD', 'Storage', 'Hard Disk', 'Disk', 'Capacity', 'Storage Capacity']);

  return {
    nvrNumber: nvrNumber || `NVR${String(fallbackIndex).padStart(2, '0')}`,
    ipAddress: ipAddress || '0.0.0.0',
    ...(brand ? { brand } : {}),
    ...(model ? { model } : {}),
    totalChannels: numVal(chStr),
    ...(firmwareVersion ? { firmwareVersion } : {}),
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
    hdds: parseHdds(hddStr),
  };
}

function parseCameraStandaloneRow(row: Record<string, any>, fallbackIndex: number): ParsedCameraImport | null {
  const name = pick(row, [
    'Camera Name', 'Name', 'Cam Name', 'Cam', 'Camera', 'Camera No', 'Channel', 'Ch', 'Tag', 'ID',
  ]);
  const ipAddress = pick(row, [
    'IP Address', 'IP', 'Camera IP', 'Host', 'Host IP', 'IP Addr',
  ]);
  if (!name && !ipAddress) return null;
  if (normKey(name) === 'total' || normKey(ipAddress) === 'total') return null;

  const nvr = pick(row, ['NVR', 'NVR Number', 'NVR No', 'Recorder', 'Assigned NVR']);
  const brand = pick(row, ['Brand', 'Make', 'Manufacturer']);
  const model = pick(row, ['Model', 'Model No', 'Model Number', 'Part No']);
  const level = pick(row, ['Level', 'Floor', 'Zone', 'Area']);
  const drawingNumber = pick(row, ['Drawing Number', 'Drawing No', 'Drawing', 'DWG', 'Dwg No']);
  const location = pick(row, ['Location', 'Position', 'Area Description', 'Description', 'Place']);
  const resolution = pick(row, ['Resolution', 'Res', 'MP', 'Megapixel']);
  const encoding = pick(row, ['Encoding', 'Codec', 'Compression', 'Video Codec']);
  const fpsStr = pick(row, ['Frame Rate', 'FPS', 'FrameRate']);
  const brStr = pick(row, ['Bitrate', 'Bit Rate', 'Kbps']);
  const username = pick(row, ['Username', 'User Name', 'User', 'Login']);
  const password = pick(row, ['Password', 'Pass', 'Pwd']);

  return {
    name: name || `CAM-${String(fallbackIndex).padStart(3, '0')}`,
    ipAddress: ipAddress || '0.0.0.0',
    ...(nvr ? { nvr } : {}),
    ...(brand ? { brand } : {}),
    ...(model ? { model } : {}),
    ...(level ? { level } : {}),
    ...(drawingNumber ? { drawingNumber } : {}),
    ...(location ? { location } : {}),
    ...(resolution ? { resolution } : {}),
    ...(encoding ? { encoding } : {}),
    frameRate: numVal(fpsStr),
    bitrate: numVal(brStr),
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
  };
}

function parseExcelNvrsWithFallback(buffer: Buffer): ParsedNvrImport[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const prioritized = [
    ...wb.SheetNames.filter((s) => /nvr|recorder/i.test(s)),
    ...wb.SheetNames.filter((s) => !/nvr|recorder|camera/i.test(s)),
    ...wb.SheetNames.filter((s) => /camera/i.test(s)),
  ];
  const nvrs: ParsedNvrImport[] = [];
  for (const sheetName of prioritized) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const rows = sheetRowsWithSmartHeader(sheet);
    for (const row of rows) {
      const parsed = parseNvrStandaloneRow(row, nvrs.length + 1);
      if (parsed) nvrs.push(parsed);
    }
    if (nvrs.length > 0 && /nvr|recorder/i.test(sheetName)) break;
  }
  return nvrs;
}

function parseExcelCamerasWithFallback(buffer: Buffer): ParsedCameraImport[] {
  const primary = parseExcelCamerasOnly(buffer);
  if (primary.length > 0) return primary;

  const wb = XLSX.read(buffer, { type: 'buffer' });
  const prioritized = [
    ...wb.SheetNames.filter((s) => /camera|cam/i.test(s)),
    ...wb.SheetNames.filter((s) => !/camera|cam|nvr|other/i.test(s)),
  ];
  const cameras: ParsedCameraImport[] = [];
  for (const sheetName of prioritized) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const rows = sheetRowsWithSmartHeader(sheet);
    for (const row of rows) {
      const parsed = parseCameraStandaloneRow(row, cameras.length + 1);
      if (parsed) cameras.push(parsed);
    }
    if (cameras.length > 0) break;
  }
  return cameras;
}

function decodeHtmlText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function extractWordTablesObjects(buffer: Buffer): Promise<Record<string, string>[][]> {
  const { value: html } = await mammoth.convertToHtml({ buffer });
  const tables: Record<string, string>[][] = [];
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) || [];

  for (const tableHtml of tableMatches) {
    const trMatches = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const matrix: string[][] = trMatches.map((tr) => {
      const cellMatches = tr.match(/<(?:th|td)[\s\S]*?<\/(?:th|td)>/gi) || [];
      return cellMatches.map((cell) => decodeHtmlText(cell));
    });
    if (matrix.length < 2) continue;

    // Check if 2-column key-value spec table
    if (matrix[0].length === 2 && matrix.some((r) => /ip|nvr|brand|model|username|password/i.test(r[0] || ''))) {
      const hasMultiHeader = matrix[0].some((c) => /^(nvr|camera|name|ip)/i.test(c)) && matrix[0].every((c) => !c.includes(':'));
      if (!hasMultiHeader) {
        const kv: Record<string, string> = {};
        for (const row of matrix) {
          if (row[0]) kv[row[0].replace(/:$/, '').trim()] = row[1] || '';
        }
        tables.push([kv]);
        continue;
      }
    }

    const headers = matrix[0].map((h, idx) => h || `Col_${idx + 1}`);
    const objs: Record<string, string>[] = [];
    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r];
      if (!row || row.every((c) => !c)) continue;
      const obj: Record<string, string> = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = row[c] || '';
      }
      objs.push(obj);
    }
    if (objs.length > 0) tables.push(objs);
  }
  return tables;
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
      }
      const lower = file.name.toLowerCase();
      const mode = strVal(formData.get('mode'));
      const buffer = Buffer.from(await file.arrayBuffer());

      if (lower.endsWith('.doc')) {
        return NextResponse.json(
          { error: 'Legacy .doc format is not supported. Please save as .docx or .xlsx.' },
          { status: 400 }
        );
      }

      const isExcel = lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv');
      const isWord = lower.endsWith('.docx');
      if (!isExcel && !isWord) {
        return NextResponse.json(
          { error: 'Unsupported file type. Please upload .xlsx, .xls, .csv, or .docx.' },
          { status: 400 }
        );
      }

      if (mode === 'cameras') {
        let cameras: ParsedCameraImport[] = [];
        if (isExcel) {
          cameras = parseExcelCamerasWithFallback(buffer);
        } else {
          const parsedSites = await parseWordDocument(buffer, file.name);
          cameras = parsedSites.flatMap((s) => s.cameras || []);
          if (cameras.length === 0) {
            const tables = await extractWordTablesObjects(buffer);
            for (const rows of tables) {
              for (const row of rows) {
                const keys = Object.keys(row).map((k) => normKey(k));
                const looksLikeNvrTable = keys.some((k) => k === 'hdd' || k === 'hdds' || k === 'totalchannels' || k === 'nvrnumber');
                if (looksLikeNvrTable) continue;
                const parsed = parseCameraStandaloneRow(row, cameras.length + 1);
                if (parsed) cameras.push(parsed);
              }
            }
          }
        }
        return NextResponse.json({ cameras });
      }

      if (mode === 'nvrs') {
        let nvrs: ParsedNvrImport[] = [];
        if (isExcel) {
          nvrs = parseExcelNvrsWithFallback(buffer);
        } else {
          const parsedSites = await parseWordDocument(buffer, file.name);
          nvrs = parsedSites.flatMap((s) => s.nvrs || []);
          if (nvrs.length === 0) {
            const tables = await extractWordTablesObjects(buffer);
            for (const rows of tables) {
              for (const row of rows) {
                const parsed = parseNvrStandaloneRow(row, nvrs.length + 1);
                if (parsed) nvrs.push(parsed);
              }
            }
          }
        }
        return NextResponse.json({ nvrs });
      }

      let sites: ParsedSiteImport[] = [];
      if (isExcel) {
        sites = parseExcelWorkbook(buffer, file.name);
      } else {
        sites = await parseWordDocument(buffer, file.name);
      }

      return NextResponse.json({ sites });
    }

    const body = await request.json();
    if (body?.action !== 'commit' || !Array.isArray(body?.sites)) {
      return NextResponse.json({ error: 'Invalid import payload' }, { status: 400 });
    }

    const targetSiteDetailId = strVal(body.targetSiteDetailId);
    if (targetSiteDetailId) {
      const existingSite = await db.siteDetail.findUnique({
        where: { id: targetSiteDetailId },
        include: { cameras: true, nvrs: true, otherDevices: true },
      });
      if (!existingSite) {
        return NextResponse.json({ error: 'Target site detail not found' }, { status: 404 });
      }

      const rawNvrs = (body.sites as ParsedSiteImport[]).flatMap((s) => s.nvrs || []);
      const rawCams = (body.sites as ParsedSiteImport[]).flatMap((s) => s.cameras || []);
      const combinedDevs = (body.sites as ParsedSiteImport[]).flatMap((s) => s.otherDevices || []);
      const firstSite = (body.sites as ParsedSiteImport[])[0];

      const seenNvrNames = new Set(existingSite.nvrs.map((n) => (n.nvrNumber || '').trim().toLowerCase()).filter(Boolean));
      const seenNvrIps = new Set(existingSite.nvrs.map((n) => (n.ipAddress || '').trim().toLowerCase()).filter((ip) => ip && ip !== '0.0.0.0'));
      const combinedNvrs = rawNvrs.filter((nvr) => {
        const num = (nvr.nvrNumber || '').trim().toLowerCase();
        const ip = (nvr.ipAddress || '').trim().toLowerCase();
        if ((num && seenNvrNames.has(num)) || (ip && ip !== '0.0.0.0' && seenNvrIps.has(ip))) {
          return false;
        }
        if (num) seenNvrNames.add(num);
        if (ip && ip !== '0.0.0.0') seenNvrIps.add(ip);
        return true;
      });

      const seenCamNames = new Set(existingSite.cameras.map((c) => (c.name || '').trim().toLowerCase()).filter(Boolean));
      const seenCamIps = new Set(existingSite.cameras.map((c) => (c.ipAddress || '').trim().toLowerCase()).filter((ip) => ip && ip !== '0.0.0.0'));
      const combinedCams = rawCams.filter((cam) => {
        const nm = (cam.name || '').trim().toLowerCase();
        const ip = (cam.ipAddress || '').trim().toLowerCase();
        if ((nm && seenCamNames.has(nm)) || (ip && ip !== '0.0.0.0' && seenCamIps.has(ip))) {
          return false;
        }
        if (nm) seenCamNames.add(nm);
        if (ip && ip !== '0.0.0.0') seenCamIps.add(ip);
        return true;
      });

      if (combinedNvrs.length > 0) {
        await db.nVR.createMany({
          data: combinedNvrs.map((nvr) => ({
            siteDetailId: existingSite.id,
            nvrNumber: nvr.nvrNumber || 'NVR01',
            ipAddress: nvr.ipAddress || '0.0.0.0',
            brand: nvr.brand || null,
            model: nvr.model || null,
            totalChannels: nvr.totalChannels ?? null,
            firmwareVersion: nvr.firmwareVersion || null,
            username: nvr.username || null,
            password: nvr.password || null,
            hdds: nvr.hdds && nvr.hdds.length > 0 ? JSON.stringify(nvr.hdds) : null,
          })),
        });
      }

      if (combinedCams.length > 0) {
        await db.camera.createMany({
          data: combinedCams.map((cam) => ({
            siteDetailId: existingSite.id,
            name: cam.name || 'Camera',
            ipAddress: cam.ipAddress || '0.0.0.0',
            nvr: cam.nvr || null,
            brand: cam.brand || null,
            model: cam.model || null,
            level: cam.level || null,
            drawingNumber: cam.drawingNumber || null,
            location: cam.location || null,
            resolution: cam.resolution || null,
            encoding: cam.encoding || null,
            frameRate: cam.frameRate ?? null,
            bitrate: cam.bitrate ?? null,
            username: cam.username || null,
            password: cam.password || null,
          })),
        });
      }

      if (combinedDevs.length > 0) {
        await db.otherDevice.createMany({
          data: combinedDevs.map((dev) => ({
            siteDetailId: existingSite.id,
            device: dev.device || 'Device',
            brand: dev.brand || null,
            model: dev.model || null,
            quantity: dev.quantity ?? null,
            firmware: dev.firmware || null,
            username: dev.username || null,
            password: dev.password || null,
          })),
        });
      }

      await db.siteDetail.update({
        where: { id: existingSite.id },
        data: {
          address: existingSite.address || firstSite?.address || null,
          mccId: existingSite.mccId || firstSite?.mccId || null,
          contactPerson: existingSite.contactPerson || firstSite?.contactPerson || null,
          contactPhone: existingSite.contactPhone || firstSite?.contactPhone || null,
          notes: existingSite.notes || firstSite?.notes || null,
          totalCameras: existingSite.cameras.length + combinedCams.length,
          totalNvrs: existingSite.nvrs.length + combinedNvrs.length,
        },
      });

      DataService.invalidateCache('siteDetails');
      DataService.invalidateCache(`siteDetails/${existingSite.id}/cameras`);
      DataService.invalidateCache(`siteDetails/${existingSite.id}/nvrs`);
      DataService.invalidateCache(`siteDetails/${existingSite.id}/otherDevices`);

      return NextResponse.json({
        success: true,
        createdCount: 1,
        importedNvrs: combinedNvrs.length,
        importedCameras: combinedCams.length,
        importedDevices: combinedDevs.length,
      });
    }

    const allClients = await db.client.findMany();
    const defaultClientId = strVal(body.defaultClientId);
    const defaultClientName = strVal(body.defaultClientName);

    let createdCount = 0;
    for (const rawSite of body.sites as ParsedSiteImport[]) {
      const siteName = strVal(rawSite.name);
      if (!siteName) continue;

      const matchedClient =
        allClients.find(
          (c) => c.name.trim().toLowerCase() === strVal(rawSite.clientName).toLowerCase()
        ) ||
        allClients.find((c) => c.id === defaultClientId) ||
        allClients[0];

      const clientId = matchedClient?.id || defaultClientId || 'imported-client';
      const clientName =
        strVal(rawSite.clientName) || matchedClient?.name || defaultClientName || 'Imported Client';

      const createdSite = await db.siteDetail.create({
        data: {
          name: siteName,
          clientId,
          clientName,
          projectName: rawSite.projectName || null,
          mccId: rawSite.mccId || null,
          siteType: rawSite.siteType || 'CCTV',
          amcType: rawSite.amcType || null,
          entityStatus: rawSite.entityStatus || null,
          verificationStatus: rawSite.verificationStatus || 'Unverified',
          operationalStatus: rawSite.operationalStatus || 'Open',
          address: rawSite.address || null,
          latitude: rawSite.latitude ?? null,
          longitude: rawSite.longitude ?? null,
          contactPerson: rawSite.contactPerson || null,
          contactPhone: rawSite.contactPhone || null,
          notes: rawSite.notes || null,
          totalCameras: rawSite.cameras?.length || 0,
          totalNvrs: rawSite.nvrs?.length || 0,
        },
      });

      if ((rawSite.nvrs || []).length > 0) {
        await db.nVR.createMany({
          data: (rawSite.nvrs || []).map((nvr) => ({
            siteDetailId: createdSite.id,
            nvrNumber: nvr.nvrNumber || 'NVR01',
            ipAddress: nvr.ipAddress || '0.0.0.0',
            brand: nvr.brand || null,
            model: nvr.model || null,
            totalChannels: nvr.totalChannels ?? null,
            firmwareVersion: nvr.firmwareVersion || null,
            username: nvr.username || null,
            password: nvr.password || null,
            hdds: nvr.hdds && nvr.hdds.length > 0 ? JSON.stringify(nvr.hdds) : null,
          })),
        });
      }

      if ((rawSite.cameras || []).length > 0) {
        await db.camera.createMany({
          data: (rawSite.cameras || []).map((cam) => ({
            siteDetailId: createdSite.id,
            name: cam.name || 'Camera',
            ipAddress: cam.ipAddress || '0.0.0.0',
            nvr: cam.nvr || null,
            brand: cam.brand || null,
            model: cam.model || null,
            level: cam.level || null,
            drawingNumber: cam.drawingNumber || null,
            location: cam.location || null,
            resolution: cam.resolution || null,
            encoding: cam.encoding || null,
            frameRate: cam.frameRate ?? null,
            bitrate: cam.bitrate ?? null,
            username: cam.username || null,
            password: cam.password || null,
          })),
        });
      }

      if ((rawSite.otherDevices || []).length > 0) {
        await db.otherDevice.createMany({
          data: (rawSite.otherDevices || []).map((dev) => ({
            siteDetailId: createdSite.id,
            device: dev.device || 'Device',
            brand: dev.brand || null,
            model: dev.model || null,
            quantity: dev.quantity ?? null,
            firmware: dev.firmware || null,
            username: dev.username || null,
            password: dev.password || null,
          })),
        });
      }

      createdCount++;
    }

    DataService.invalidateCache('siteDetails');

    return NextResponse.json({ success: true, createdCount });
  } catch (error: any) {
    console.error('[SiteDetails Import] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to import site details' },
      { status: 500 }
    );
  }
}
