export interface UserSession {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
  photoURL?: string | null;
}

export interface SavedAccount {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  photoURL?: string | null;
  serverUrl: string;
  sessionCookie: string;
}

export interface UserProfileDetails {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  photoURL?: string | null;
  signatureURL?: string | null;
  phoneNumber: string;
  staffId: string;
  emiratesId: string;
  jobTitle: string;
  dateOfBirth: string;
  gender: string;
  jobType: string;
  joinDate: string;
  role: string;
  status: string;
  dutyStatus: string;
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

export interface AttendanceRequestItem {
  id: string;
  userId: string;
  userName: string;
  requestType: string;
  startDate: string;
  endDate: string;
  requestedTimeIn?: string | null;
  requestedTimeOut?: string | null;
  swapWithDate?: string | null;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedByName?: string | null;
  adminNote?: string | null;
  requestedAt: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  phoneNumber: string;
  jobTitle: string;
  role: string;
  status: string;
  dutyStatus: string;
  lastLoginAt?: string | null;
  lastPlatform?: string | null;
  lastDeviceModel?: string | null;
  lastOsVersion?: string | null;
  lastIp?: string | null;
}

export interface AdminLiveAttendanceItem {
  id: string;
  userId: string;
  userName: string;
  role: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string | null;
}

export interface AdminClientRecord {
  id: string;
  name: string;
  companyName: string;
  email: string;
  mobileNumber: string;
  emirates: string;
  amcType: string;
  status: string;
}

export interface AdminEnquiryRecord {
  id: string;
  title: string;
  prospectName: string;
  companyName: string;
  status: string;
  priority: string;
  assignedToName: string;
}

export interface AdminFollowUpRecord {
  id: string;
  title: string;
  type: string;
  status: string;
  companyName: string;
  assignedToName: string;
}

export interface AdminMeetingRecord {
  id: string;
  title: string;
  clientName: string;
  date: string;
  time: string;
  status: string;
  meetingType: string;
}

export interface AdminScheduleRecord {
  id: string;
  date: string;
  offCount: number;
}

export interface AdminTicketRecord {
  id: string;
  title: string;
  clientName: string;
  status: string;
  priority: string;
  submittedByName: string;
}

export interface AdminPurchaseRequestRecord {
  id: string;
  title: string;
  projectName: string;
  status: string;
  requestedByName: string;
}

export interface AdminMobileSummary {
  date: string;
  mobilePermissions?: {
    canCreateModules?: boolean;
    canManageUsers?: boolean;
  };
  users: AdminUserRecord[];
  liveAttendance: AdminLiveAttendanceItem[];
  notCheckedIn: AdminUserRecord[];
  todayScheduleConfigured: boolean;
  recentSchedules: AdminScheduleRecord[];
  clients: AdminClientRecord[];
  enquiries: AdminEnquiryRecord[];
  followUps: AdminFollowUpRecord[];
  meetings: AdminMeetingRecord[];
  salesCompaniesCount: number;
  tickets: AdminTicketRecord[];
  purchaseRequests: AdminPurchaseRequestRecord[];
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
  leadName?: string | null;
  leadPhotoUrl?: string | null;
  isScheduledToday?: boolean;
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
  siteId?: string;
  siteName: string;
  clientId?: string | null;
  date: string;
  status: string;
  result?: string | null;
  inspectionType?: string | null;
  admccInspectorName?: string | null;
  admccInspectorMobile?: string | null;
  summary: string;
  itemsCount: number;
}

export interface InspectionUpdatePayload {
  title: string;
  siteId?: string;
  siteName: string;
  clientId?: string | null;
  date: string;
  status: string;
  result: string | null;
  inspectionType: string;
  admccInspectorName: string;
  admccInspectorMobile: string;
  summary: string;
}

export interface AppNotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  url?: string | null;
  read: boolean;
  createdAt: string;
  accountName?: string;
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
  assistanceUids: string[];
  assistanceNames: string;
}

export interface DailyScheduleItem {
  category: string;
  itemId: string;
  title: string;
  subtitle: string;
  time?: string | null;
  note?: string | null;
  teammates: string;
  status?: string | null;
  isCompleted?: boolean;
}

export interface SpecialDayInfo {
  title: string;
  badge: string;
  emoji: string;
  message: string;
  isPublicHoliday?: boolean;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  priority: 'normal' | 'important' | 'urgent';
  targetRoles: string[];
  targetUserIds?: string[];
  targetUserNames?: string[];
  createdByName: string;
  createdByRole: string;
  notifiedCount: number;
  createdAt: string;
}

export interface AssignedAssetVerificationItem {
  assetId: string;
  assetType: 'tool' | 'vehicle';
  assetName: string;
  subtitle: string;
  serialOrPlate: string;
  currentCondition: string;
  verified: boolean;
  verificationStatus: 'Verified' | 'Damaged' | 'Missing';
  verifiedCondition: string;
  note: string;
}

export interface MonthlyAssetVerificationSummary {
  month: string;
  windowStartDate: string;
  deadlineDate: string;
  isVerificationWindow: boolean;
  daysUntilWindow: number;
  totalAssigned: number;
  verifiedCount: number;
  pendingCount: number;
  myAssets: AssignedAssetVerificationItem[];
}

export interface DailyScheduleSummary {
  date: string;
  isToday: boolean;
  dayStatus?: string | null;
  offDayNote?: string | null;
  specialDay?: SpecialDayInfo | null;
  items: DailyScheduleItem[];
}

export interface ToolTransferLog {
  id: string;
  action: string;
  date: string;
  byName: string;
  fromProjectName?: string | null;
  toProjectName?: string | null;
  fromStaffName?: string | null;
  toStaffName?: string | null;
  condition?: string | null;
  note?: string | null;
}

export interface ToolItem {
  id: string;
  assetType: string;
  brand?: string | null;
  modelNumber?: string | null;
  serialNumber?: string | null;
  quantity: number;
  status: string;
  condition: string;
  projectId?: string | null;
  projectName?: string | null;
  assignedToUid?: string | null;
  assignedToName?: string | null;
  assignedDate?: string | null;
  returnDate?: string | null;
  description?: string | null;
  history: ToolTransferLog[];
}

export interface ScheduleDraft {
  date: string;
  offDayUids: string[];
  dayInLieuUids: string[];
  restDaySwapUids: string[];
  offDayNote: string;
  assignments: Record<string, Record<string, string[]>>;
  times: Record<string, Record<string, string>>;
  notes: Record<string, Record<string, string>>;
  approvedLeaveUids: string[];
  isExisting: boolean;
}

export interface LeaveBalanceSummary {
  leaveBalanceDays: number;
  advanceLeaveDays: number;
  leavesTakenDays: number;
  holidaysWorkedCount: number;
  lieuPendingCount: number;
}

export interface SiteCameraItem {
  id: string;
  name: string;
  level?: string;
  drawingNumber?: string;
  brand?: string;
  model?: string;
  ipAddress?: string;
  nvr?: string;
  frameRate?: number;
  bitrate?: number;
  encoding?: string;
  resolution?: string;
  location?: string;
  username?: string;
  password?: string;
}

export interface SiteNvrHddItem {
  size: string;
  count: number;
}

export interface SiteNvrItem {
  id: string;
  nvrNumber: string;
  brand?: string;
  model?: string;
  firmwareVersion?: string;
  ipAddress?: string;
  totalChannels?: number;
  username?: string;
  password?: string;
  hdds?: SiteNvrHddItem[];
}

export interface SiteOtherDeviceItem {
  id: string;
  name: string;
  deviceType?: string;
  brand?: string;
  model?: string;
  quantity?: number;
  firmware?: string;
  ipAddress?: string;
  location?: string;
  username?: string;
  password?: string;
}

export interface SiteAttachmentItem {
  id: string;
  name: string;
  url: string;
  type?: string;
}

export interface SiteDetailItem {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  projectId?: string | null;
  projectName?: string | null;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  mccId?: string;
  totalCameras: number;
  totalNvrs: number;
  siteType?: string;
  amcType?: string;
  entityStatus?: string;
  verificationStatus: string;
  operationalStatus: string;
  cameras: SiteCameraItem[];
  nvrs: SiteNvrItem[];
  otherDevices: SiteOtherDeviceItem[];
  attachments?: SiteAttachmentItem[];
}
