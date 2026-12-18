package com.crestsolutions.field.data

data class UserSession(
    val uid: String,
    val email: String,
    val displayName: String,
    val role: String,
    val status: String,
    val photoURL: String? = null
)

data class SavedAccount(
    val uid: String,
    val email: String,
    val displayName: String,
    val role: String,
    val photoURL: String? = null,
    val serverUrl: String = "",
    val sessionCookie: String = ""
)

data class UserProfileDetails(
    val uid: String,
    val email: String,
    val firstName: String = "",
    val lastName: String = "",
    val displayName: String = "",
    val photoURL: String? = null,
    val phoneNumber: String = "",
    val staffId: String = "",
    val emiratesId: String = "",
    val jobTitle: String = "",
    val dateOfBirth: String = "",
    val gender: String = "",
    val joinDate: String = "",
    val role: String = "project staff",
    val status: String = "active",
    val dutyStatus: String = "on-duty"
)

data class ToolItem(
    val id: String,
    val assetType: String,
    val brand: String? = null,
    val modelNumber: String? = null,
    val serialNumber: String? = null,
    val quantity: Int = 1,
    val status: String = "Available",
    val condition: String = "Good",
    val projectId: String? = null,
    val projectName: String? = null,
    val assignedToUid: String? = null,
    val assignedToName: String? = null,
    val assignedDate: String? = null,
    val returnDate: String? = null,
    val description: String? = null,
    val historyJson: String = "[]"
)

data class CompanyProfileInfo(
    val name: String = "CREST",
    val logoUrl: String? = null
)

data class AttendanceRecord(
    val id: String,
    val userId: String,
    val date: String,
    val checkInTime: String,
    val checkOutTime: String?,
    val checkInLatitude: Double?,
    val checkInLongitude: Double?,
    val checkOutLatitude: Double?,
    val checkOutLongitude: Double?
)

data class ProjectTaskItem(
    val id: String,
    val name: String,
    val status: String,
    val priority: String,
    val quantity: Int?,
    val quantityDone: Int?,
    val dueDate: String
)

data class ProjectWorkScope(
    val id: String,
    val name: String,
    val description: String,
    val tasks: List<ProjectTaskItem>
)

data class GroupWorkLogItem(
    val id: String,
    val date: String,
    val timeIn: String,
    val timeOut: String,
    val hours: Double,
    val usersSummary: String,
    val taskSummary: String
)

data class DailyTaskLogEntry(
    val workScopeId: String,
    val taskId: String,
    val quantityDone: Int,
    val logStatus: String = "Complete",
    val showAgainInList: Boolean = false,
    val note: String? = null
)

data class ProjectItem(
    val id: String,
    val name: String,
    val clientName: String,
    val category: String,
    val description: String,
    val startDate: String?,
    val workScopes: List<ProjectWorkScope>,
    val groupWorkLogs: List<GroupWorkLogItem>,
    val progressPercent: Int,
    val leadName: String? = null,
    val leadPhotoUrl: String? = null,
    val isScheduledToday: Boolean = false
)

data class SiteVisitItem(
    val id: String,
    val title: String,
    val clientName: String?,
    val projectName: String?,
    val date: String,
    val time: String,
    val status: String,
    val notes: String?,
    val mapLocation: String?,
    val latitude: Double?,
    val longitude: Double?
)

data class InspectionItemData(
    val id: String,
    val title: String,
    val siteId: String = "",
    val siteName: String,
    val clientId: String? = null,
    val date: String,
    val status: String,
    val result: String?,
    val inspectionType: String?,
    val admccInspectorName: String?,
    val admccInspectorMobile: String?,
    val summary: String,
    val itemsCount: Int
)

data class InspectionUpdatePayload(
    val title: String,
    val siteId: String,
    val siteName: String,
    val clientId: String?,
    val date: String,
    val status: String,
    val result: String?,
    val inspectionType: String,
    val admccInspectorName: String,
    val admccInspectorMobile: String,
    val summary: String
)

data class AppNotificationItem(
    val id: String,
    val userId: String,
    val title: String,
    val body: String,
    val url: String?,
    val read: Boolean,
    val createdAt: String,
    val accountName: String = ""
)

data class StaffUser(
    val uid: String,
    val displayName: String,
    val email: String,
    val role: String,
    val photoURL: String? = null
)

data class UserPointsSummary(
    val isEnabled: Boolean = true,
    val overallPoints: Int = 0,
    val monthlyPoints: Int = 0
)

data class DailyScheduleEntry(
    val category: String,
    val itemId: String,
    val title: String,
    val subtitle: String,
    val time: String?,
    val note: String?,
    val teammates: String,
    val status: String? = null,
    val isCompleted: Boolean = false
)

data class SpecialDayInfo(
    val title: String,
    val badge: String,
    val emoji: String,
    val message: String,
    val isPublicHoliday: Boolean = false
)

data class AnnouncementItem(
    val id: String,
    val title: String,
    val message: String,
    val priority: String = "normal",
    val targetRoles: List<String> = listOf("all"),
    val targetUserIds: List<String> = emptyList(),
    val targetUserNames: List<String> = emptyList(),
    val createdByName: String = "",
    val createdByRole: String = "",
    val notifiedCount: Int = 0,
    val createdAt: String = ""
)

data class AssignedAssetVerificationItem(
    val assetId: String,
    val assetType: String = "tool",
    val assetName: String = "",
    val subtitle: String = "",
    val serialOrPlate: String = "",
    val currentCondition: String = "Good",
    val verified: Boolean = false,
    val verificationStatus: String = "Verified",
    val verifiedCondition: String = "Good",
    val note: String = ""
)

data class MonthlyAssetVerificationSummary(
    val month: String = "",
    val windowStartDate: String = "",
    val deadlineDate: String = "",
    val isVerificationWindow: Boolean = false,
    val daysUntilWindow: Int = 0,
    val totalAssigned: Int = 0,
    val verifiedCount: Int = 0,
    val pendingCount: Int = 0,
    val myAssets: List<AssignedAssetVerificationItem> = emptyList()
)

data class DailyScheduleSummary(
    val date: String = "",
    val isToday: Boolean = true,
    val dayStatus: String? = null,
    val offDayNote: String? = null,
    val specialDay: SpecialDayInfo? = null,
    val items: List<DailyScheduleEntry> = emptyList()
)

data class PpmVisitItem(
    val id: String,
    val scheduledDate: String,
    val completionDate: String?,
    val status: String,
    val notes: String?,
    val assignedNames: String,
    val isAssignedToMe: Boolean = false
)

data class AmcItem(
    val id: String,
    val name: String,
    val clientName: String,
    val amcType: String,
    val siteType: String?,
    val mccId: String?,
    val startDate: String,
    val endDate: String,
    val status: String,
    val ppmFrequency: Int,
    val totalCamera: Int?,
    val totalNVR: Int?,
    val ppmVisits: List<PpmVisitItem>
)

data class GeneralTaskItem(
    val id: String,
    val title: String,
    val description: String,
    val clientName: String?,
    val projectName: String?,
    val status: String,
    val priority: String,
    val taskDate: String,
    val dueDate: String,
    val timeIn: String,
    val timeOut: String?,
    val assignedNames: String,
    val assistanceUids: List<String> = emptyList()
)

data class TroubleshootingItem(
    val id: String,
    val title: String,
    val clientName: String?,
    val projectName: String?,
    val concernPerson: String?,
    val contactNumber: String?,
    val sessionDate: String,
    val date: String,
    val timeIn: String,
    val timeOut: String?,
    val status: String,
    val supportType: String?,
    val issueNotes: String?,
    val resolvedSummary: String?,
    val assignedNames: String,
    val assistanceUids: List<String> = emptyList()
)

data class AttendanceRequestItem(
    val id: String,
    val userId: String,
    val userName: String,
    val requestType: String,
    val startDate: String,
    val endDate: String,
    val requestedTimeIn: String? = null,
    val requestedTimeOut: String? = null,
    val swapWithDate: String? = null,
    val reason: String,
    val status: String,
    val reviewedByName: String? = null,
    val adminNote: String? = null,
    val requestedAt: String = ""
)

data class AdminUserRecord(
    val uid: String,
    val email: String,
    val displayName: String,
    val phoneNumber: String = "",
    val staffId: String = "",
    val branch: String = "",
    val jobTitle: String = "",
    val role: String = "project staff",
    val status: String = "active",
    val dutyStatus: String = "on-duty",
    val lastLoginAt: String? = null,
    val lastPlatform: String? = null,
    val lastDeviceModel: String? = null,
    val lastOsVersion: String? = null,
    val lastIp: String? = null
)

data class AdminLiveAttendanceItem(
    val id: String,
    val userId: String,
    val userName: String,
    val role: String = "",
    val date: String = "",
    val checkInTime: String = "",
    val checkOutTime: String? = null
)

data class AdminClientRecord(
    val id: String,
    val name: String,
    val companyName: String,
    val mobileNumber: String = "",
    val emirates: String = "",
    val amcType: String = "",
    val status: String = "Open"
)

data class AdminEnquiryRecord(
    val id: String,
    val title: String,
    val prospectName: String,
    val companyName: String = "",
    val status: String = "New",
    val priority: String = "Medium"
)

data class AdminMeetingRecord(
    val id: String,
    val title: String,
    val clientName: String = "",
    val date: String = "",
    val time: String = "",
    val status: String = "",
    val meetingType: String = "Offline"
)

data class AdminScheduleRecord(
    val id: String,
    val date: String,
    val offCount: Int = 0
)

data class AdminTicketRecord(
    val id: String,
    val title: String,
    val clientName: String,
    val status: String,
    val priority: String
)

data class AdminPurchaseRequestRecord(
    val id: String,
    val title: String,
    val projectName: String = "",
    val status: String,
    val requestedByName: String
)

data class AdminMobileSummary(
    val date: String = "",
    val branches: List<String> = emptyList(),
    val users: List<AdminUserRecord> = emptyList(),
    val liveAttendance: List<AdminLiveAttendanceItem> = emptyList(),
    val notCheckedIn: List<AdminUserRecord> = emptyList(),
    val todayScheduleConfigured: Boolean = false,
    val recentSchedules: List<AdminScheduleRecord> = emptyList(),
    val clients: List<AdminClientRecord> = emptyList(),
    val enquiries: List<AdminEnquiryRecord> = emptyList(),
    val followUpsCount: Int = 0,
    val meetings: List<AdminMeetingRecord> = emptyList(),
    val salesCompaniesCount: Int = 0,
    val tickets: List<AdminTicketRecord> = emptyList(),
    val purchaseRequests: List<AdminPurchaseRequestRecord> = emptyList(),
    val canCreateModules: Boolean = true,
    val canManageUsers: Boolean = false
)

data class ScheduleDraft(
    val date: String = "",
    val offDayUids: List<String> = emptyList(),
    val dayInLieuUids: List<String> = emptyList(),
    val restDaySwapUids: List<String> = emptyList(),
    val offDayNote: String = "",
    val assignments: Map<String, Map<String, List<String>>> = emptyMap(),
    val times: Map<String, Map<String, String>> = emptyMap(),
    val notes: Map<String, Map<String, String>> = emptyMap(),
    val approvedLeaveUids: List<String> = emptyList(),
    val isExisting: Boolean = false
)

data class LeaveBalanceSummary(
    val leaveBalanceDays: Int = 0,
    val advanceLeaveDays: Int = 0,
    val leavesTakenDays: Int = 0,
    val holidaysWorkedCount: Int = 0,
    val lieuPendingCount: Int = 0
)

data class SiteCameraItem(
    val id: String = "",
    val name: String = "",
    val level: String = "",
    val drawingNumber: String = "",
    val brand: String = "",
    val model: String = "",
    val ipAddress: String = "",
    val nvr: String = "",
    val frameRate: Int? = null,
    val bitrate: Int? = null,
    val encoding: String = "",
    val resolution: String = "",
    val location: String = "",
    val username: String = "",
    val password: String = ""
)

data class SiteNvrHddItem(
    val size: String = "",
    val count: Int = 1
)

data class SiteNvrItem(
    val id: String = "",
    val nvrNumber: String = "",
    val brand: String = "",
    val model: String = "",
    val firmwareVersion: String = "",
    val ipAddress: String = "",
    val totalChannels: Int? = null,
    val username: String = "",
    val password: String = "",
    val hdds: List<SiteNvrHddItem> = emptyList()
)

data class SiteOtherDeviceItem(
    val id: String = "",
    val name: String = "",
    val deviceType: String = "",
    val brand: String = "",
    val model: String = "",
    val quantity: Int? = null,
    val firmware: String = "",
    val ipAddress: String = "",
    val location: String = "",
    val username: String = "",
    val password: String = ""
)

data class SiteAttachmentItem(
    val id: String = "",
    val name: String = "",
    val url: String = "",
    val type: String = ""
)

data class SiteDetailItem(
    val id: String = "",
    val name: String = "",
    val clientId: String = "",
    val clientName: String = "",
    val projectId: String? = null,
    val projectName: String? = null,
    val address: String = "",
    val latitude: Double? = null,
    val longitude: Double? = null,
    val contactPerson: String = "",
    val contactPhone: String = "",
    val notes: String = "",
    val mccId: String = "",
    val totalCameras: Int = 0,
    val totalNvrs: Int = 0,
    val siteType: String = "",
    val amcType: String = "",
    val entityStatus: String = "",
    val verificationStatus: String = "Unverified",
    val operationalStatus: String = "Open",
    val cameras: List<SiteCameraItem> = emptyList(),
    val nvrs: List<SiteNvrItem> = emptyList(),
    val otherDevices: List<SiteOtherDeviceItem> = emptyList(),
    val attachments: List<SiteAttachmentItem> = emptyList()
)
