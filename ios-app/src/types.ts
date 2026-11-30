export interface UserSession {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
  photoURL?: string | null;
}

export interface CompanyProfileInfo {
  name: string;
  logoUrl?: string | null;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string | null;
  checkInLatitude?: number | null;
  checkInLongitude?: number | null;
  checkOutLatitude?: number | null;
  checkOutLongitude?: number | null;
}

export interface ProjectTaskItem {
  id: string;
  name: string;
  status: string;
  priority: string;
  quantity?: number | null;
  quantityDone?: number | null;
  dueDate: string;
}

export interface ProjectWorkScope {
  id: string;
  name: string;
  description: string;
  tasks: ProjectTaskItem[];
}

export interface GroupWorkLogItem {
  id: string;
  date: string;
  timeIn: string;
  timeOut: string;
  hours: number;
  usersSummary: string;
  taskSummary: string;
}

export interface DailyTaskLogEntry {
  workScopeId: string;
  taskId: string;
  quantityDone: number;
  logStatus: string;
  showAgainInList: boolean;
  note?: string | null;
}

export interface ProjectItem {
  id: string;
  name: string;
  clientName: string;
  category: string;
  description: string;
  startDate?: string | null;
  workScopes: ProjectWorkScope[];
  groupWorkLogs: GroupWorkLogItem[];
  progressPercent: number;
}

export interface SiteVisitItem {
  id: string;
  title: string;
  clientName?: string | null;
  projectName?: string | null;
  date: string;
  time: string;
  status: string;
  notes?: string | null;
  mapLocation?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface InspectionItemData {
  id: string;
  title: string;
  siteName: string;
  date: string;
  status: string;
  result?: string | null;
  inspectionType?: string | null;
  admccInspectorName?: string | null;
  admccInspectorMobile?: string | null;
  summary: string;
  itemsCount: number;
}

export interface AppNotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  url?: string | null;
  read: boolean;
  createdAt: string;
}

export interface StaffUser {
  uid: string;
  displayName: string;
  email: string;
  role: string;
  photoURL?: string | null;
}

export interface TroubleshootingItem {
  id: string;
  title: string;
  clientName?: string | null;
  projectName?: string | null;
  concernPerson?: string | null;
  contactNumber?: string | null;
  date: string;
  timeIn: string;
  timeOut?: string | null;
  issueNotes?: string | null;
  resolvedSummary?: string | null;
  status: string;
  supportType?: string | null;
  assistanceUids: string[];
  assistanceNames: string;
}

export interface UserPointsSummary {
  totalPoints: number;
  monthlyPoints: number;
  isEnabled: boolean;
}

export interface PpmVisitItem {
  id: string;
  scheduledDate: string;
  status: string;
  notes?: string | null;
  technicianNames: string;
  isAssignedToMe: boolean;
}

export interface AmcItem {
  id: string;
  name: string;
  clientName: string;
  amcType: string;
  siteType?: string | null;
  mccId?: string | null;
  startDate: string;
  endDate: string;
  status: string;
  ppmVisits: PpmVisitItem[];
}

export interface GeneralTaskItem {
  id: string;
  title: string;
  description: string;
  clientName?: string | null;
  projectName?: string | null;
  status: string;
  priority: string;
  taskDate?: string | null;
  dueDate: string;
  timeIn?: string | null;
  timeOut?: string | null;
}

export interface DailyScheduleItem {
  category: string;
  itemId: string;
  title: string;
  subtitle: string;
  time?: string | null;
  note?: string | null;
  teammates: string;
}

export interface DailyScheduleSummary {
  date: string;
  isToday: boolean;
  dayStatus?: string | null;
  offDayNote?: string | null;
  items: DailyScheduleItem[];
}
