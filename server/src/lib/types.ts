export type Layout = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  static?: boolean;
};

export type DashboardSettings = {
    showTotalProjects?: boolean;
    showClients?: boolean;
    showOverdueTasks?: boolean;
    showOpenTickets?: boolean;
    showHoursLogged?: boolean;
    showRecentActivity?: boolean;
    showUpcomingSchedule?: boolean;
    showActiveProjects?: boolean;
    showAllTickets?: boolean;
    showRecentRequests?: boolean;
    showLiveFeed?: boolean;
    uiScale?: number;
    layouts?: {
      [breakpoint: string]: Layout[];
    };
    layouts_1?: {
      [breakpoint: string]: Layout[];
    };
    layouts_2?: {
      [breakpoint: string]: Layout[];
    };
    activeLayout?: 'layout_1' | 'layout_2';
    groupTaskHistoryColumns?: {
        time: boolean;
        hoursLogged: boolean;
        totalHoursRequired: boolean;
        totalQtyDone: boolean;
        users: boolean;
    };
    projectColumns?: {
        members: boolean;
        category: boolean;
        client: boolean;
        createdAt: boolean;
        startDate: boolean;
        workScopes: boolean;
        tasks: boolean;
    };
    amcColumns?: {
        amcType: boolean;
        siteType: boolean;
        mccId: boolean;
        ppmLevel: boolean;
        status: boolean;
        entityStatus: boolean;
        createdAt: boolean;
    };
    siteDetailsCameraColumns?: {
        level: boolean;
        drawingNumber: boolean;
        brand: boolean;
        model: boolean;
        ipAddress: boolean;
        nvr: boolean;
        frameRate: boolean;
        bitrate: boolean;
        encoding: boolean;
        resolution: boolean;
        location: boolean;
        username: boolean;
        password: boolean;
    };
    siteDetailsNvrColumns?: {
        totalChannels: boolean;
        model: boolean;
        firmwareVersion: boolean;
        username: boolean;
        password: boolean;
        ipAddress: boolean;
    };
    siteDetailsOtherDeviceColumns?: {
        brand: boolean;
        model: boolean;
        firmware: boolean;
    };
    troubleshootingColumns?: {
        client: boolean;
        project: boolean;
        assignedTo: boolean;
        members: boolean;
        time: boolean;
        duration: boolean;
        supportType: boolean;
        status: boolean;
        createdAt: boolean;
    };
    meetingColumns?: {
        client: boolean;
        meetingType: boolean;
        locationLink: boolean;
        rescheduledTo: boolean;
        status: boolean;
        createdAt: boolean;
    };
    generalTaskColumns?: {
        client: boolean;
        project: boolean;
        members: boolean;
        taskDate: boolean;
        dueDate: boolean;
        createdAt: boolean;
        priority: boolean;
        status: boolean;
    };
    siteDetailsColumns?: {
        clientName: boolean;
        projectName: boolean;
        siteType: boolean;
        entityStatus: boolean;
        address: boolean;
        createdAt: boolean;
        verificationStatus: boolean;
    };
    inspectionColumns?: {
        siteName: boolean;
        date: boolean;
        inspectors: boolean;
        status: boolean;
        type: boolean;
    };
};

export type TaskStatus = 'To-do' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';
export type UserRole =
  | 'admin'
  | 'hr'
  | 'manager'
  | 'supervisor'
  | 'project staff'
  | 'storekeeper'
  | 'sales'
  | 'client'
  | 'office-staff';
export type UserStatus = 'active' | 'disabled' | 'inactive';
export type UserDutyStatus = 'on-duty' | 'on-vacation';
export type ProjectRole = 'owner' | 'lead' | 'editor' | 'viewer';
export type UserGender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';
export type UserJobType = 'Full-time' | 'Part-time' | 'Contract' | 'Resigned' | 'Terminated';
export type UserJobTitle = 'Project Manager' | 'Engineer' | 'Designer' | 'Technician' | 'Accountant' | 'Supervisor';

export type WorkLogUser = {
    uid: string;
    displayName: string;
};

export type LoggedTaskStatus = 'Complete' | 'Incomplete';

export type WorkLog = {
    id: string;
    groupWorkLogId?: string;
    date: string;
    timeIn: string;
    timeOut: string;
    hours: number;
    quantityDone: number | null;
    logStatus?: LoggedTaskStatus;
    description?: string | null;
    users: WorkLogUser[];
};

export type LoggedTask = {
    taskId: string;
    workScopeId: string;
    quantityDone: number;
    logStatus?: LoggedTaskStatus;
    showAgainInList?: boolean;
    hasNote?: boolean;
    note?: string;
};

export type GroupWorkLog = {
    id: string;
    date: string;
    timeIn: string;
    timeOut: string;
    hours: number;
    users: WorkLogUser[];
    loggedTasks: LoggedTask[];
    createdByUid?: string;
};

export type Task = {
  id: string;
  name: string;
  status: TaskStatus | 'Deleted';
  priority: TaskPriority;
  dueDate: string;
  startDate?: string | null;
  loggedHours?: number;
  minutesPerQty: number;
  quantity?: number | null;
  quantityDone?: number | null;
  notes?: string | null;
  updatedAt?: string;
  workLogs?: WorkLog[];
};

export type TaskTemplate = {
  id: string;
  name: string;
  defaultMinutesPerQty?: number;
  workScopeTemplateName: string;
  createdAt: string;
};

export type WorkScope = {
  id: string;
  name: string;
  description: string;
  tasks: Task[];
};

export type WorkScopeTemplate = {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
};

export type ProjectSite = {
    id: string;
    name: string;
    description: string;
    workScopes: WorkScope[];
    groupWorkLogs?: GroupWorkLog[];
};

export type ProjectMember = {
  uid: string;
  email: string;
  displayName: string | null;
  role: ProjectRole;
};

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  startDate?: string;
  deadlineDate?: string;
  poNumber?: string;
  workScopes: WorkScope[];
  projectSites?: ProjectSite[];
  clientId: string;
  clientName: string;
  allowMultipleSites?: boolean;
  siteIds?: string[];
  members: ProjectMember[];
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
  groupWorkLogs?: GroupWorkLog[];
};

export type ClientStatus = 'Open' | 'Closed';

export type Client = {
  id: string;
  name: string;
  email?: string | null;
  companyName: string;
  clientRepresentative?: string | null;
  mobileNumber?: string | null;
  place?: string | null;
  emirates?: string | null;
  mapLocation?: string | null;
  amcType?: AMCType | null;
  mccId?: string | null;
  status: ClientStatus;
  createdAt: string;
};

export type SalesCompanySector = 'Education' | 'Hospitality' | 'Government' | 'Residential';

export type SalesCompany = {
  id: string;
  clientName: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  website?: string;
  sector?: SalesCompanySector;
  primaryContactName?: string;
  primaryContactDesignation?: string;
  primaryContactPhone?: string;
  primaryContactEmail?: string;
  secondaryContactName?: string;
  secondaryContactDesignation?: string;
  secondaryContactPhone?: string;
  secondaryContactEmail?: string;
  notes?: string;
  createdAt: string;
};

export type EnquiryStatus = 'New' | 'In Progress' | 'Qualified' | 'Lost';
export type EnquiryPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type Enquiry = {
  id: string;
  title: string;
  description?: string;
  prospectName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  assignedToUid?: string;
  assignedToName?: string;
  status: EnquiryStatus;
  priority: EnquiryPriority;
  notes?: string;
  createdAt: string;
};

export type FollowUpType = 'Call' | 'Email' | 'WhatsApp' | 'Meeting' | 'Visit' | 'Other';
export type FollowUpStatus = 'In Progress' | 'Awarded' | 'Cancelled';
export type FollowUpResponse = 'Positive' | 'Negative' | 'Neither';

export type FollowUp = {
  id: string;
  title: string;
  type: FollowUpType;
  status: FollowUpStatus;
  clientResponse?: FollowUpResponse;
  leadId?: string;
  leadName?: string;
  companyName?: string;
  enquiryId?: string;
  enquiryTitle?: string;
  assignedToUid: string;
  assignedToName: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type UserProfile = {
    uid: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    displayName: string | null;
    photoURL: string | null;
    signatureURL?: string | null;
    phoneNumber?: string | null;
    staffId?: string | null;
    emiratesId?: string | null;
    jobTitle?: UserJobTitle | null;
    dateOfBirth?: string | null;
    gender?: UserGender | null;
    jobType?: UserJobType | null;
    joinDate?: string | null;
    role: UserRole;
    status: UserStatus;
    dutyStatus?: UserDutyStatus;
    clientId?: string | null;
    clientIds?: string[] | null;
    projectIds?: string[] | null;
    dashboardSettings?: DashboardSettings;
    lastClearedActivityTimestamp?: string;
    lastLoginAt?: string;
    loginHistory?: string[];
    createdAt?: string;
    updatedAt?: string;
};

export type PointWeights = {
    id: string;
    isEnabled: boolean;
    calculationStartDate?: string | null;
    projectWork: number;
    troubleshooting: number;
    ppmVisit: number;
    inspection: number;
    generalTask: number;
    siteVisit: number;
    appUpdate: number;
    projectLead: number;
    updatedAt: string;
};

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  url?: string;
  read: boolean;
  createdAt: string;
};

export type AMCStatus = 'active' | 'expired' | 'cancelled';
export type AMCType = 'ADMCC' | 'SIRA' | 'NONE';
export type AMCEntityStatus = 'comply' | 'non comply';

export type PPMVisitStatus = 'Scheduled' | 'Completed' | 'Missed';
export type PPMVisitRole = 'owner' | 'editor' | 'viewer';

export type PPMVisitMember = {
  uid: string;
  displayName: string;
  role: PPMVisitRole;
};

export type PPMVisit = {
  id: string;
  scheduledDate: string;
  completionDate?: string;
  status: PPMVisitStatus;
  members?: PPMVisitMember[];
  reportId?: string;
  notes?: string;
};

export type AMC = {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  amcType: AMCType;
  siteType?: SiteDetailType;
  mccId?: string | null;
  totalCamera?: number | null;
  totalNVR?: number | null;
  startDate: string;
  endDate: string;
  contractValue: number;
  details?: string;
  status: AMCStatus;
  entityStatus?: AMCEntityStatus;
  ppmFrequency: number;
  ppmVisits?: PPMVisit[];
  memberUids?: string[];
  updatedByUid?: string;
};

export type InspectionItemStatus = 'OK' | 'Needs Repair' | 'Needs Replacement' | 'N/A';

export type InspectionItem = {
    id: string;
    category: string;
    item: string;
    status: InspectionItemStatus;
    comment?: string;
};

export type InspectionStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
export type InspectionResult = 'Complied' | 'Failed';
export type InspectionRole = 'owner' | 'editor' | 'viewer';

export type InspectionMember = {
  uid: string;
  displayName: string;
  role: InspectionRole;
};

export type Inspection = {
  id: string;
  title: string;
  siteId: string;
  siteName: string;
  clientId?: string;
  date: string;
  status: InspectionStatus;
  result?: InspectionResult;
  inspectionType?: AMCType;
  admccInspectorName?: string;
  admccInspectorMobile?: string;
  inspectors: InspectionMember[];
  inspectorUids?: string[];
  items: InspectionItem[];
  summary: string;
  createdAt: string;
  updatedAt: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
};

export type AppointmentStatus = 'attended' | 'unattended' | 'postponed';
export type AppointmentRole = 'owner' | 'editor' | 'viewer';

export type AppointmentMember = {
  uid: string;
  displayName: string;
  role: AppointmentRole;
};

export type Appointment = {
  id: string;
  title: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  date: string;
  time: string;
  notes?: string;
  createdAt: string;
  status: AppointmentStatus;
  members: AppointmentMember[];
  memberUids: string[];
  rescheduledDate?: string;
  rescheduledTime?: string;
};

export type MeetingStatus = 'attended' | 'unattended' | 'postponed';
export type MeetingRole = 'owner' | 'editor' | 'viewer';
export type MeetingType = 'Online' | 'Offline';

export type MeetingMember = {
  uid: string;
  displayName: string;
  role: MeetingRole;
};

export type Meeting = {
  id: string;
  title: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  date: string;
  time: string;
  notes?: string;
  minutes?: string;
  createdAt: string;
  status: MeetingStatus;
  members: MeetingMember[];
  memberUids: string[];
  rescheduledDate?: string;
  rescheduledTime?: string;
  meetingType?: MeetingType;
  meetingLink?: string;
  mapLocation?: string;
  concernPerson?: string;
  contactNumber?: string;
  latitude?: number;
  longitude?: number;
};

export type SiteVisitStatus = 'planned' | 'completed' | 'cancelled';
export type SiteVisitRole = 'owner' | 'editor' | 'viewer';

export type SiteVisitMember = {
  uid: string;
  displayName: string;
  role: SiteVisitRole;
};

export type SiteVisit = {
  id: string;
  title: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  date: string;
  time: string;
  notes?: string;
  createdAt: string;
  status: SiteVisitStatus | 'Deleted';
  members: SiteVisitMember[];
  memberUids: string[];
  latitude?: number;
  longitude?: number;
  mapLocation?: string;
};

export type HandoverStatus = 'pending' | 'accepted' | 'declined' | 'acknowledged';

export type ProjectHandover = {
  id: string;
  projectId: string;
  projectName: string;
  clientId: string;
  clientName: string;
  status: HandoverStatus;
  representativeUid: string;
  representativeName: string;
  requestedAt: string;
};

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type TicketComment = {
  id: string;
  comment: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
};

export type TicketAssignee = {
  uid: string;
  displayName: string;
};

export type Ticket = {
  id: string;
  title: string;
  description: string;
  clientId: string;
  clientName: string;
  projectId?: string;
  projectName?: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  updatedAt: string;
  submittedByUid: string;
  submittedByName: string;
  assignedTo?: TicketAssignee[];
  assignedToUids?: string[];
  scheduledDate?: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
};

export type Schedule = {
  id: string;
  date: string;
  createdAt: string;
  createdBy: {
    uid: string;
    displayName: string;
  };
  assignments?: {
    projects?: Record<string, string[]>;
    ppmVisits?: Record<string, string[]>;
    meetings?: Record<string, string[]>;
    siteVisits?: Record<string, string[]>;
    tickets?: Record<string, string[]>;
    troubleshootings?: Record<string, string[]>;
    generalTasks?: Record<string, string[]>;
    inspections?: Record<string, string[]>;
    officeDuty?: Record<string, string[]>;
  };
  times?: {
    projects?: Record<string, string>;
    ppmVisits?: Record<string, string>;
    meetings?: Record<string, string>;
    siteVisits?: Record<string, string>;
    tickets?: Record<string, string>;
    troubleshootings?: Record<string, string>;
    generalTasks?: Record<string, string>;
    inspections?: Record<string, string>;
    officeDuty?: Record<string, string>;
  };
  notes?: {
    projects?: Record<string, string>;
    ppmVisits?: Record<string, string>;
    meetings?: Record<string, string>;
    siteVisits?: Record<string, string>;
    tickets?: Record<string, string>;
    troubleshootings?: Record<string, string>;
    generalTasks?: Record<string, string>;
    inspections?: Record<string, string>;
    officeDuty?: Record<string, string>;
  };
  offDayUids?: string[];
  dayInLieuUids?: string[];
  restDaySwapUids?: string[];
  offDayNote?: string;
};

export type CompanyBranch = {
  id: string;
  name: string;
  code?: string | null;
  city?: string | null;
  country?: string | null;
  poBox?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  manager?: string | null;
  tradeLicenseNo?: string | null;
  trnNumber?: string | null;
};

export type CompanyProfile = {
  id: string;
  name: string;
  tagline?: string | null;
  about?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  stampUrl?: string | null;
  address?: string | null;
  poBox?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  mobile?: string | null;
  email?: string | null;
  website?: string | null;
  tradeLicenseNo?: string | null;
  trnNumber?: string | null;
  mccLicenseNo?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  iban?: string | null;
  branches?: CompanyBranch[] | null;
};

export type TimeAttendance = {
  id: string;
  userId: string;
  checkInTime: string;
  checkOutTime?: string;
  date: string;
  checkInLatitude?: number;
  checkInLongitude?: number;
  checkOutLatitude?: number;
  checkOutLongitude?: number;
};

export type PurchaseRequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Ordered' | 'Completed';

export type PurchaseRequest = {
  id: string;
  title: string;
  description: string;
  projectId?: string;
  projectName?: string;
  status: PurchaseRequestStatus;
  requestedByUid: string;
  requestedByName: string;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseRequestComment = {
  id: string;
  comment: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
};
    
export type TroubleshootingStatus = 'Pending' | 'In Progress' | 'Resolved' | 'Cancelled';
export type TroubleshootingRole = 'owner' | 'editor' | 'viewer';
export type TroubleshootingSupportType = 'Online' | 'Onsite';

export type TroubleshootingMember = {
  uid: string;
  displayName: string;
  role: TroubleshootingRole;
};

export type Troubleshooting = {
  id: string;
  title: string;
  clientId?: string;
  clientName?: string;
  concernPerson?: string;
  contactNumber?: string;
  projectId?: string;
  projectName?: string;
  sessionDate?: string;
  date: string;
  timeIn: string;
  timeOut?: string;
  issueNotes?: string;
  resolvedSummary?: string;
  createdAt: string;
  updatedAt?: string;
  status: TroubleshootingStatus | 'Deleted';
  members: TroubleshootingMember[];
  memberUids: string[];
  assistanceUids?: string[];
  assistanceName?: string;
  assistanceUid?: string;
  supportType?: TroubleshootingSupportType;
  clientRepresentativeName?: string;
  clientSignature?: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
};

export type LeaveRequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Taken Back' | 'Taken Back (Lieu Pending)';

export type AttendanceRequestType =
  | 'Leave'
  | 'Missed Check-In'
  | 'Missed Check-Out'
  | 'Time Correction'
  | 'Off-Day Swap'
  | 'Overtime'
  | 'Half Day';

export type LeaveRequest = {
  id: string;
  userId: string;
  userName: string;
  requestType?: AttendanceRequestType | string;
  startDate: string;
  endDate: string;
  requestedTimeIn?: string | null;
  requestedTimeOut?: string | null;
  swapWithDate?: string | null;
  attendanceId?: string | null;
  reason: string;
  status: LeaveRequestStatus;
  reviewedByUid?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  adminNote?: string | null;
  requestedAt: string;
  updatedAt?: string;
};

export type LeaveRequestComment = {
  id: string;
  comment: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
};

export type LeaveDaySwap = {
  id: string;
  userId: string;
  userName: string;
  originalLeaveDate: string;
  swappedLeaveDate: string;
  reason?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
};

export type SiteDetailType = 'CCTV' | 'Networking' | 'Both';
export type VerificationStatus = 'Verified' | 'Unverified';
export type SiteOperationalStatus = 'Open' | 'Closed';

export type SiteAttachment = {
  id: string;
  name: string;
  url: string;
  type: string;
  size: number;
  createdAt: string;
};

export type SiteDetail = {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  projectId?: string;
  projectName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  mccId?: string;
  totalCameras?: number;
  totalNvrs?: number;
  siteType?: SiteDetailType;
  amcType?: AMCType;
  entityStatus?: AMCEntityStatus;
  verificationStatus?: VerificationStatus;
  operationalStatus?: SiteOperationalStatus;
  createdAt: string;
  attachments?: SiteAttachment[];
  workScopes?: WorkScope[];
  groupWorkLogs?: GroupWorkLog[];
};

export type Camera = {
  id: string;
  name: string;
  level?: string;
  drawingNumber?: string;
  brand?: string;
  model?: string;
  ipAddress: string;
  nvr?: string;
  frameRate?: number;
  bitrate?: number;
  encoding?: string;
  resolution?: string;
  location?: string;
  username?: string;
  password?: string;
  createdAt: string;
};

export type CameraBrand = {
  id: string;
  name: string;
  models: string[];
  createdAt: string;
};

export type HDD = {
  size: string;
  count: number;
};

export type NVR = {
  id: string;
  nvrNumber: string;
  totalChannels?: number;
  brand?: string;
  model?: string;
  firmwareVersion?: string;
  ipAddress: string;
  username?: string;
  password?: string;
  hdds?: HDD[];
  createdAt: string;
};

export type NVRBrand = {
  id: string;
  name: string;
  models: string[];
  createdAt: string;
};

export type OtherDeviceBrand = {
  id: string;
  name: string;
  models: string[];
  deviceType?: string;
  createdAt: string;
};

export type OtherDeviceType = {
  id: string;
  name: string;
  category: 'network' | 'other';
  createdAt: string;
};

export type OtherDevice = {
  id: string;
  device: string;
  brand?: string;
  quantity?: number;
  model?: string;
  firmware?: string;
  username?: string;
  password?: string;
  createdAt: string;
};

export type ToolTransferLog = {
  id: string;
  action: 'Issued' | 'Transferred' | 'Returned' | 'Updated';
  date: string;
  byUid?: string;
  byName: string;
  fromProjectName?: string | null;
  toProjectName?: string | null;
  fromStaffName?: string | null;
  toStaffName?: string | null;
  condition?: string | null;
  note?: string | null;
};

export type GeneralTool = {
  id: string;
  assetType: string;
  brand?: string | null;
  modelNumber?: string | null;
  serialNumber?: string | null;
  quantity?: number;
  description?: string | null;
  toolType?: 'general' | 'personal' | 'project';
  status?: 'Available' | 'In Use' | 'Maintenance' | 'Damaged' | string;
  condition?: 'Good' | 'Fair' | 'Needs Repair' | 'Damaged' | string;
  projectId?: string | null;
  projectName?: string | null;
  assignedToUid?: string | null;
  assignedToName?: string | null;
  assignedDate?: string | null;
  returnDate?: string | null;
  history?: ToolTransferLog[];
  createdAt: string;
};

export type GeneralTaskRole = 'owner' | 'editor' | 'viewer';

export type GeneralTaskMember = {
  uid: string;
  displayName: string;
  role: GeneralTaskRole;
};

export type GeneralTask = {
  id: string;
  title: string;
  description: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  status: TaskStatus | 'Deleted';
  priority: TaskPriority;
  taskDate?: string;
  dueDate: string;
  timeIn?: string;
  timeOut?: string;
  members: GeneralTaskMember[];
  memberUids: string[];
  assistance?: { uid: string; displayName: string; }[];
  assistanceUids?: string[];
  createdAt: string;
  updatedAt: string;
  createdByUid?: string;
  createdByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
};

export type PPMReport = {
  id: string;
  visitId: string;
  amcId: string;
  createdAt: string;
  items: InspectionItem[];
  summary?: string;
  clientRepresentativeName?: string;
  clientSignature?: string;
  createdByUid?: string;
};

export type SceneComplexity = 'Low' | 'Medium' | 'High';

export type CameraConfig = {
  id: string;
  cameraType: string;
  cameras: number | string;
  videoStandard: string;
  compression: string;
  bitrate: number | string;
  frameRate: number | string;
  resolution: string;
  sceneComplexity: SceneComplexity;
};

export type NvrConfig = {
  id: string;
  name: string;
  cameraConfigs: CameraConfig[];
  storageDays: number | string;
  totalStorageTB: number;
  usableStorageTB: number;
  availableStorage: number | string;
  calculatedDays: number;
  recordingHours: number | string;
};
