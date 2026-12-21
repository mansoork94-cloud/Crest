package com.crestsolutions.field.data

import android.content.Context
import android.os.Build
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.LocalDate

class CrestApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("crest_field_prefs", Context.MODE_PRIVATE)

    var baseUrl: String
        get() {
            val raw = prefs.getString("base_url", DEFAULT_BASE_URL) ?: DEFAULT_BASE_URL
            var normalized = raw.replace("\\s+".toRegex(), "").trimEnd('/')
            if (normalized.isNotEmpty() && !normalized.startsWith("http://") && !normalized.startsWith("https://")) {
                normalized = "http://$normalized"
            }
            return if (normalized.isEmpty()) DEFAULT_BASE_URL else normalized
        }
        set(value) {
            var normalized = value.replace("\\s+".toRegex(), "").trimEnd('/')
            if (normalized.isNotEmpty() && !normalized.startsWith("http://") && !normalized.startsWith("https://")) {
                normalized = "http://$normalized"
            }
            prefs.edit().putString("base_url", if (normalized.isEmpty()) DEFAULT_BASE_URL else normalized).apply()
        }

    private var sessionCookie: String?
        get() = prefs.getString("session_cookie", null)
        set(value) {
            prefs.edit().putString("session_cookie", value).apply()
        }

    var savedUserId: String?
        get() = prefs.getString("saved_user_id", null)
        set(value) {
            prefs.edit().putString("saved_user_id", value).apply()
        }

    fun hasSavedSession(): Boolean = !sessionCookie.isNullOrBlank()

    fun getCachedActiveUser(): UserSession? {
        val cookie = sessionCookie
        if (cookie.isNullOrBlank()) return null
        val accounts = getSavedAccounts()
        val match = accounts.firstOrNull { it.uid == savedUserId }
            ?: accounts.firstOrNull { it.sessionCookie == cookie }
            ?: accounts.firstOrNull()
            ?: return null
        return UserSession(
            uid = match.uid,
            email = match.email,
            displayName = match.displayName,
            role = match.role,
            status = "active",
            photoURL = match.photoURL
        )
    }

    fun getSavedAccounts(): List<SavedAccount> {
        val raw = prefs.getString("saved_accounts_json", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            val list = mutableListOf<SavedAccount>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val uid = o.optString("uid", "")
                val cookie = o.optString("sessionCookie", "")
                if (uid.isBlank() || cookie.isBlank()) continue
                list.add(
                    SavedAccount(
                        uid = uid,
                        email = o.optString("email", ""),
                        displayName = o.optString("displayName", ""),
                        role = o.optString("role", "project staff"),
                        photoURL = o.optString("photoURL").takeIf { it.isNotBlank() && it != "null" },
                        serverUrl = o.optString("serverUrl", DEFAULT_BASE_URL).ifBlank { DEFAULT_BASE_URL },
                        sessionCookie = cookie
                    )
                )
            }
            list
        }.getOrDefault(emptyList())
    }

    private fun persistSavedAccounts(accounts: List<SavedAccount>) {
        val arr = JSONArray()
        accounts.forEach { acc ->
            arr.put(
                JSONObject().apply {
                    put("uid", acc.uid)
                    put("email", acc.email)
                    put("displayName", acc.displayName)
                    put("role", acc.role)
                    put("photoURL", acc.photoURL ?: JSONObject.NULL)
                    put("serverUrl", acc.serverUrl)
                    put("sessionCookie", acc.sessionCookie)
                }
            )
        }
        prefs.edit().putString("saved_accounts_json", arr.toString()).apply()
    }

    fun upsertSavedAccount(user: UserSession) {
        val cookie = sessionCookie ?: return
        if (cookie.isBlank()) return
        val current = getSavedAccounts().toMutableList()
        val entry = SavedAccount(
            uid = user.uid,
            email = user.email,
            displayName = user.displayName,
            role = user.role,
            photoURL = user.photoURL,
            serverUrl = baseUrl,
            sessionCookie = cookie
        )
        val idx = current.indexOfFirst { it.uid == user.uid }
        if (idx >= 0) current[idx] = entry else current.add(0, entry)
        persistSavedAccounts(current)
    }

    fun removeSavedAccount(uid: String) {
        val updated = getSavedAccounts().filterNot { it.uid == uid }
        persistSavedAccounts(updated)
    }

    suspend fun switchAccount(account: SavedAccount): Result<UserSession> = ioResult {
        val prevUrl = baseUrl
        val prevCookie = sessionCookie
        val prevUserId = savedUserId

        baseUrl = account.serverUrl.ifBlank { DEFAULT_BASE_URL }
        sessionCookie = account.sessionCookie
        savedUserId = account.uid

        val liveUser = checkSession()
        if (liveUser == null) {
            baseUrl = prevUrl
            sessionCookie = prevCookie
            savedUserId = prevUserId
            throw Exception("Session expired for ${account.email}. Please sign in again.")
        }
        upsertSavedAccount(liveUser)
        liveUser
    }

    companion object {
        const val DEFAULT_BASE_URL = "https://crestapi.infratechme.com"
    }

    private data class HttpResponse(val code: Int, val body: String)

    private suspend inline fun <T> ioResult(crossinline block: suspend () -> T): Result<T> =
        withContext(Dispatchers.IO) { runCatching { block() } }

    private suspend fun request(
        method: String,
        path: String,
        jsonBody: JSONObject? = null,
        overrideBaseUrl: String? = null,
        overrideCookie: String? = null
    ): HttpResponse = withContext(Dispatchers.IO) {
        val targetBase = (overrideBaseUrl ?: baseUrl).trimEnd('/')
        val effectiveCookie = overrideCookie ?: sessionCookie
        val url = URL("${targetBase}${path}")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            useCaches = false
            defaultUseCaches = false
            connectTimeout = 20_000
            readTimeout = 30_000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-cache, no-store, must-revalidate")
            setRequestProperty("Pragma", "no-cache")
            setRequestProperty("Connection", "close")
            effectiveCookie?.let { setRequestProperty("Cookie", it) }
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }

        try {
            if (jsonBody != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(jsonBody.toString())
                    writer.flush()
                }
            }

            // Capture crest_session cookie only for the active primary session
            if (overrideCookie == null) {
                val setCookies = conn.headerFields["Set-Cookie"] ?: conn.headerFields["set-cookie"]
                setCookies?.forEach { header ->
                    val tokenPart = header.split(";").firstOrNull()?.trim()
                    if (tokenPart != null && tokenPart.startsWith("crest_session=")) {
                        sessionCookie = tokenPart
                    }
                }
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.let {
                BufferedReader(InputStreamReader(it, Charsets.UTF_8)).use { reader -> reader.readText() }
            } ?: ""
            HttpResponse(code, body)
        } finally {
            conn.disconnect()
        }
    }

    suspend fun login(email: String, password: String): Result<UserSession> = ioResult {
        val deviceModel = listOf(Build.MANUFACTURER, Build.MODEL)
            .map { it.orEmpty().trim() }
            .filter { it.isNotEmpty() }
            .distinct()
            .joinToString(" ")
            .replaceFirstChar { it.uppercase() }
        val deviceInfo = JSONObject().apply {
            put("platform", "Android")
            put("deviceModel", deviceModel.ifBlank { "Android Device" })
            put("osVersion", "Android ${Build.VERSION.RELEASE ?: ""}".trim())
            put("appVersion", "4.8")
        }
        val payload = JSONObject().apply {
            put("email", email.trim())
            put("password", password)
            put("deviceInfo", deviceInfo)
        }
        val res = request("POST", "/api/auth/login", payload)
        val json = JSONObject(res.body.ifBlank { "{}" })
        if (res.code !in 200..299) {
            throw Exception(json.optString("error", "Login failed (HTTP ${res.code})"))
        }
        val user = json.optJSONObject("user") ?: throw Exception("Invalid login response")
        val parsed = parseUser(user)
        savedUserId = parsed.uid
        upsertSavedAccount(parsed)
        parsed
    }

    suspend fun signup(
        firstName: String,
        lastName: String,
        email: String,
        phoneNumber: String,
        password: String
    ): Result<String> = ioResult {
        val payload = JSONObject().apply {
            put("firstName", firstName.trim())
            put("lastName", lastName.trim())
            put("email", email.trim().lowercase())
            put("phoneNumber", phoneNumber.trim())
            put("password", password)
        }
        val res = request("POST", "/api/auth/signup", payload)
        val json = ioResult { JSONObject(res.body) }.getOrNull()
        if (res.code !in 200..299) {
            val err = json?.optString("error")?.takeIf { it.isNotBlank() }
            throw Exception(err ?: "Sign up failed (${res.code})")
        }
        json?.optString("message")?.takeIf { it.isNotBlank() }
            ?: "Account created! Pending administrator approval."
    }

    suspend fun checkSession(): UserSession? = withContext(Dispatchers.IO) {
        if (sessionCookie.isNullOrBlank()) return@withContext null
        runCatching {
            val res = request("GET", "/api/auth/me")
            if (res.code !in 200..299) return@runCatching null
            val json = JSONObject(res.body.ifBlank { "{}" })
            val user = json.optJSONObject("user") ?: return@runCatching null
            val parsed = parseUser(user)
            savedUserId = parsed.uid
            upsertSavedAccount(parsed)
            parsed
        }.getOrNull()
    }

    suspend fun logout(fcmToken: String? = null) = withContext(Dispatchers.IO) {
        val currentUid = savedUserId
        val payload = if (!fcmToken.isNullOrBlank()) JSONObject().put("fcmToken", fcmToken) else null
        runCatching { request("POST", "/api/auth/logout", payload) }
        if (!currentUid.isNullOrBlank()) {
            removeSavedAccount(currentUid)
        }
        sessionCookie = null
        savedUserId = null
    }

    suspend fun getAttendances(userId: String): Result<List<AttendanceRecord>> = ioResult {
        val res = request("GET", "/api/db/timeAttendance")
        if (res.code !in 200..299) throw Exception("Failed to load attendance (${res.code})")
        val arr = extractDataArray(res.body)
        val list = mutableListOf<AttendanceRecord>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val uid = o.optString("userId", "")
            if (uid != userId) continue
            list.add(
                AttendanceRecord(
                    id = o.optString("id"),
                    userId = uid,
                    date = o.optString("date"),
                    checkInTime = o.optString("checkInTime"),
                    checkOutTime = o.optString("checkOutTime").takeIf { it.isNotBlank() && it != "null" },
                    checkInLatitude = o.optDouble("checkInLatitude").takeIf { !it.isNaN() },
                    checkInLongitude = o.optDouble("checkInLongitude").takeIf { !it.isNaN() },
                    checkOutLatitude = o.optDouble("checkOutLatitude").takeIf { !it.isNaN() },
                    checkOutLongitude = o.optDouble("checkOutLongitude").takeIf { !it.isNaN() }
                )
            )
        }
        list.sortedByDescending { it.checkInTime }
    }

    suspend fun checkIn(userId: String, lat: Double?, lng: Double?): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("userId", userId)
            put("date", LocalDate.now().toString())
            put("checkInTime", Instant.now().toString())
            if (lat != null) put("checkInLatitude", lat)
            if (lng != null) put("checkInLongitude", lng)
        }
        val res = request("POST", "/api/db/timeAttendance", payload)
        if (res.code !in 200..299) {
            val serverError = ioResult { JSONObject(res.body).optString("error") }
                .getOrNull()
                ?.takeIf { it.isNotBlank() }
            throw Exception(serverError ?: "Check-in failed (${res.code})")
        }
    }

    suspend fun checkOut(recordId: String, lat: Double?, lng: Double?): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("checkOutTime", Instant.now().toString())
            if (lat != null) put("checkOutLatitude", lat)
            if (lng != null) put("checkOutLongitude", lng)
        }
        val res = request("PATCH", "/api/db/timeAttendance/$recordId", payload)
        if (res.code !in 200..299) {
            val serverError = ioResult { JSONObject(res.body).optString("error") }
                .getOrNull()
                ?.takeIf { it.isNotBlank() }
            throw Exception(serverError ?: "Check-out failed (${res.code})")
        }
    }

    suspend fun getProjects(userId: String, userRole: String = ""): Result<List<ProjectItem>> = ioResult {
        val res = request("GET", "/api/db/projects")
        if (res.code !in 200..299) throw Exception("Failed to load projects (${res.code})")
        val arr = extractDataArray(res.body)
        val isPrivileged = isPrivilegedRole(userRole)
        val projects = mutableListOf<ProjectItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue

            val assignedUids = collectAssignedUids(o)
            val projectSitesArr = o.optJSONArray("projectSites") ?: JSONArray()
            for (sIdx in 0 until projectSitesArr.length()) {
                val site = projectSitesArr.optJSONObject(sIdx) ?: continue
                assignedUids.addAll(collectAssignedUids(site))
            }

            if (!isPrivileged && !assignedUids.contains(userId)) continue

            val scopesArr = o.optJSONArray("workScopes") ?: JSONArray()
            val scopes = mutableListOf<ProjectWorkScope>()
            var totalTasks = 0
            var doneTasks = 0
            var totalQty = 0
            var doneQty = 0

            fun parseScopesArray(arrToParse: JSONArray, sitePrefix: String? = null) {
                for (s in 0 until arrToParse.length()) {
                    val ws = arrToParse.optJSONObject(s) ?: continue
                    val tasksArr = ws.optJSONArray("tasks") ?: JSONArray()
                    val tasks = mutableListOf<ProjectTaskItem>()
                    for (t in 0 until tasksArr.length()) {
                        val tk = tasksArr.optJSONObject(t) ?: continue
                        val status = tk.optString("status", "To-do")
                        val qty = if (tk.isNull("quantity")) null else tk.optInt("quantity")
                        val qDone = if (tk.isNull("quantityDone")) null else tk.optInt("quantityDone")
                        totalTasks++
                        if (status.equals("Done", ignoreCase = true)) doneTasks++
                        if (qty != null && qty > 0) {
                            totalQty += qty
                            doneQty += (qDone ?: 0)
                        }
                        tasks.add(
                            ProjectTaskItem(
                                id = tk.optString("id"),
                                name = tk.optString("name"),
                                status = status,
                                priority = tk.optString("priority", "Medium"),
                                quantity = qty,
                                quantityDone = qDone,
                                dueDate = tk.optString("dueDate", "")
                            )
                        )
                    }
                    val rawName = ws.optString("name")
                    val displayName = if (!sitePrefix.isNullOrBlank()) "$sitePrefix • $rawName" else rawName
                    scopes.add(
                        ProjectWorkScope(
                            id = ws.optString("id"),
                            name = displayName,
                            description = ws.optString("description", ""),
                            tasks = tasks
                        )
                    )
                }
            }

            parseScopesArray(scopesArr)
            if (scopes.isEmpty()) {
                for (sIdx in 0 until projectSitesArr.length()) {
                    val site = projectSitesArr.optJSONObject(sIdx) ?: continue
                    val siteName = site.optString("name", "")
                    val siteScopes = site.optJSONArray("workScopes") ?: continue
                    parseScopesArray(siteScopes, siteName.takeIf { it.isNotBlank() })
                }
            }

            val taskNameById = scopes.flatMap { it.tasks }.associate { it.id to it.name }

            val groupLogsArr = o.optJSONArray("groupWorkLogs") ?: JSONArray()
            val groupLogs = mutableListOf<GroupWorkLogItem>()
            for (g in 0 until groupLogsArr.length()) {
                val gl = groupLogsArr.optJSONObject(g) ?: continue
                val usersArr = gl.optJSONArray("users") ?: JSONArray()
                val userNames = (0 until usersArr.length()).mapNotNull { idx ->
                    usersArr.optJSONObject(idx)?.optString("displayName")?.takeIf { it.isNotBlank() }
                }.joinToString(", ")
                val loggedTasksArr = gl.optJSONArray("loggedTasks") ?: JSONArray()
                val taskNames = (0 until loggedTasksArr.length()).mapNotNull { idx ->
                    val lt = loggedTasksArr.optJSONObject(idx) ?: return@mapNotNull null
                    val resolvedName = lt.optString("taskName").takeIf { it.isNotBlank() }
                        ?: taskNameById[lt.optString("taskId")]
                        ?: lt.optString("description").takeIf { it.isNotBlank() }
                    val qty = lt.optInt("quantityDone", 0)
                    when {
                        !resolvedName.isNullOrBlank() && qty > 0 -> "$resolvedName (x$qty)"
                        !resolvedName.isNullOrBlank() -> resolvedName
                        else -> null
                    }
                }.joinToString(", ")

                groupLogs.add(
                    GroupWorkLogItem(
                        id = gl.optString("id"),
                        date = gl.optString("date"),
                        timeIn = gl.optString("timeIn"),
                        timeOut = gl.optString("timeOut"),
                        hours = gl.optDouble("hours", 0.0),
                        usersSummary = userNames.ifBlank { "Field Team" },
                        taskSummary = taskNames.ifBlank { "Field work logged" }
                    )
                )
            }

            val progress = when {
                totalQty > 0 -> ((doneQty.toDouble() / totalQty.toDouble()) * 100.0).toInt().coerceIn(0, 100)
                totalTasks > 0 -> ((doneTasks.toDouble() / totalTasks.toDouble()) * 100.0).toInt().coerceIn(0, 100)
                else -> 0
            }

            var leadName: String? = null
            var leadPhotoUrl: String? = null
            val membersArr = o.optJSONArray("members") ?: run {
                val raw = o.optString("members", "")
                if (raw.startsWith("[")) runCatching { JSONArray(raw) }.getOrNull() else null
            }
            if (membersArr != null) {
                for (mIdx in 0 until membersArr.length()) {
                    val mObj = membersArr.optJSONObject(mIdx) ?: continue
                    if (mObj.optString("role").equals("lead", ignoreCase = true)) {
                        leadName = mObj.optString("displayName").takeIf { it.isNotBlank() && it != "null" }
                            ?: mObj.optString("email").takeIf { it.isNotBlank() && it != "null" }
                        leadPhotoUrl = mObj.optString("photoURL").takeIf { it.isNotBlank() && it != "null" }
                        break
                    }
                }
            }

            projects.add(
                ProjectItem(
                    id = o.optString("id"),
                    name = o.optString("name"),
                    clientName = o.optString("clientName", ""),
                    category = o.optString("category", "General"),
                    description = o.optString("description", ""),
                    startDate = o.optString("startDate").takeIf { it.isNotBlank() && it != "null" },
                    workScopes = scopes,
                    groupWorkLogs = groupLogs.sortedByDescending { it.date },
                    progressPercent = progress,
                    leadName = leadName,
                    leadPhotoUrl = leadPhotoUrl,
                    isScheduledToday = o.optBoolean("isScheduledToday", false)
                )
            )
        }
        projects
    }

    suspend fun logProjectWork(
        projectId: String,
        date: String,
        timeIn: String,
        timeOut: String,
        hours: Double,
        selectedStaff: List<StaffUser>,
        loggedTasks: List<DailyTaskLogEntry>,
        user: UserSession
    ): Result<Unit> = ioResult {
        val getRes = request("GET", "/api/db/projects/$projectId")
        if (getRes.code !in 200..299) throw Exception("Failed to load project")
        val existingObj = JSONObject(getRes.body.ifBlank { "{}" }).let { it.optJSONObject("data") ?: it }
        val existingLogs = existingObj.optJSONArray("groupWorkLogs") ?: JSONArray()
        val existingScopes = existingObj.optJSONArray("workScopes") ?: JSONArray()

        val staffList = if (selectedStaff.isNotEmpty()) {
            selectedStaff
        } else {
            listOf(StaffUser(user.uid, user.displayName, user.email, user.role))
        }

        // Duplicate check matching web GroupTaskForm (same date + exact same team)
        val incomingUidsKey = staffList.map { it.uid }.sorted().joinToString(",")
        for (i in 0 until existingLogs.length()) {
            val logObj = existingLogs.optJSONObject(i) ?: continue
            if (logObj.optString("date") == date) {
                val uArr = logObj.optJSONArray("users") ?: JSONArray()
                val existingUidsKey = (0 until uArr.length()).mapNotNull { idx ->
                    val uo = uArr.optJSONObject(idx)
                    uo?.optString("uid")?.takeIf { it.isNotBlank() } ?: uo?.optString("id")?.takeIf { it.isNotBlank() }
                }.sorted().joinToString(",")
                if (existingUidsKey == incomingUidsKey) {
                    throw Exception("A work log already exists for this team on $date.")
                }
            }
        }

        val groupLogId = "gwl-${System.currentTimeMillis()}"
        val usersJson = JSONArray().apply {
            staffList.forEach { st ->
                put(
                    JSONObject().apply {
                        put("uid", st.uid)
                        put("displayName", st.displayName)
                    }
                )
            }
        }

        val loggedTasksJson = JSONArray()
        loggedTasks.forEach { entry ->
            loggedTasksJson.put(
                JSONObject().apply {
                    put("taskId", entry.taskId)
                    put("workScopeId", entry.workScopeId)
                    put("quantityDone", entry.quantityDone)
                    put("logStatus", entry.logStatus.ifBlank { "Complete" })
                    put("showAgainInList", entry.showAgainInList)
                    if (!entry.note.isNullOrBlank()) {
                        put("note", entry.note.trim())
                    }
                }
            )
        }

        // Update workScopes tasks (workLogs, loggedHours, quantityDone, startDate, status)
        loggedTasks.forEachIndexed { idx, entry ->
            for (s in 0 until existingScopes.length()) {
                val ws = existingScopes.optJSONObject(s) ?: continue
                if (ws.optString("id") != entry.workScopeId) continue
                val tasksArr = ws.optJSONArray("tasks") ?: continue
                for (t in 0 until tasksArr.length()) {
                    val task = tasksArr.optJSONObject(t) ?: continue
                    if (task.optString("id") != entry.taskId) continue

                    val workLogsArr = task.optJSONArray("workLogs") ?: JSONArray().also { task.put("workLogs", it) }
                    val newWorkLog = JSONObject().apply {
                        put("id", "wl-${System.currentTimeMillis()}-$idx")
                        put("groupWorkLogId", groupLogId)
                        put("date", date)
                        put("timeIn", timeIn)
                        put("timeOut", timeOut)
                        put("hours", hours)
                        put("quantityDone", entry.quantityDone)
                        put("logStatus", entry.logStatus.ifBlank { "Complete" })
                        put("users", JSONArray(usersJson.toString()))
                        put("description", entry.note?.takeIf { it.isNotBlank() } ?: "From group log on $date")
                    }
                    workLogsArr.put(newWorkLog)

                    var totalLoggedHours = 0.0
                    var totalCompleteQty = 0
                    for (w in 0 until workLogsArr.length()) {
                        val wl = workLogsArr.optJSONObject(w) ?: continue
                        totalLoggedHours += wl.optDouble("hours", 0.0)
                        if (wl.optString("logStatus", "Complete").equals("Complete", ignoreCase = true)) {
                            totalCompleteQty += wl.optInt("quantityDone", 0)
                        }
                    }
                    task.put("loggedHours", totalLoggedHours)
                    task.put("quantityDone", totalCompleteQty)

                    if (task.optString("startDate", "").isBlank() && workLogsArr.length() > 0) {
                        task.put("startDate", date)
                    }
                    val totalQty = if (task.isNull("quantity")) null else task.optInt("quantity")
                    val currentStatus = task.optString("status", "To-do")
                    if (totalQty != null && totalCompleteQty >= totalQty) {
                        task.put("status", "Done")
                    } else if ((totalCompleteQty > 0 || workLogsArr.length() > 0) && currentStatus.equals("To-do", ignoreCase = true)) {
                        task.put("status", "In Progress")
                    }
                }
            }
        }

        val newLog = JSONObject().apply {
            put("id", groupLogId)
            put("date", date)
            put("timeIn", timeIn)
            put("timeOut", timeOut)
            put("hours", hours)
            put("createdByUid", user.uid)
            put("users", usersJson)
            put("loggedTasks", loggedTasksJson)
        }

        val updatedLogs = JSONArray()
        for (i in 0 until existingLogs.length()) {
            updatedLogs.put(existingLogs.get(i))
        }
        updatedLogs.put(newLog)

        val payload = JSONObject().apply {
            put("workScopes", existingScopes)
            put("groupWorkLogs", updatedLogs)
        }
        val patchRes = request("PATCH", "/api/db/projects/$projectId", payload)
        if (patchRes.code !in 200..299) throw Exception("Failed to save daily task log (${patchRes.code})")
    }

    suspend fun getSiteVisits(userId: String, userRole: String = ""): Result<List<SiteVisitItem>> = ioResult {
        val res = request("GET", "/api/db/siteVisits")
        if (res.code !in 200..299) throw Exception("Failed to load site visits (${res.code})")
        val arr = extractDataArray(res.body)
        val isPrivileged = isPrivilegedRole(userRole)
        val visits = mutableListOf<SiteVisitItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (!isPrivileged && !collectAssignedUids(o).contains(userId)) continue
            visits.add(
                SiteVisitItem(
                    id = o.optString("id"),
                    title = o.optString("title"),
                    clientName = o.optString("clientName").takeIf { it.isNotBlank() && it != "null" },
                    projectName = o.optString("projectName").takeIf { it.isNotBlank() && it != "null" },
                    date = o.optString("date"),
                    time = o.optString("time"),
                    status = o.optString("status", "planned"),
                    notes = o.optString("notes").takeIf { it.isNotBlank() && it != "null" },
                    mapLocation = o.optString("mapLocation").takeIf { it.isNotBlank() && it != "null" },
                    latitude = o.optDouble("latitude").takeIf { !it.isNaN() },
                    longitude = o.optDouble("longitude").takeIf { !it.isNaN() }
                )
            )
        }
        visits.sortedByDescending { it.date }
    }

    suspend fun updateSiteVisitStatus(visitId: String, status: String): Result<Unit> = ioResult {
        val payload = JSONObject().put("status", status)
        val res = request("PATCH", "/api/db/siteVisits/$visitId", payload)
        if (res.code !in 200..299) throw Exception("Failed to update site visit (${res.code})")
    }

    suspend fun updateSiteVisit(
        visitId: String,
        status: String? = null,
        notes: String? = null,
        mapLocation: String? = null
    ): Result<Unit> = ioResult {
        val payload = JSONObject()
        if (status != null) payload.put("status", status)
        if (notes != null) payload.put("notes", notes)
        if (mapLocation != null) payload.put("mapLocation", mapLocation)
        val res = request("PATCH", "/api/db/siteVisits/$visitId", payload)
        if (res.code !in 200..299) throw Exception("Failed to update site visit (${res.code})")
    }

    suspend fun getInspections(userId: String, userRole: String = ""): Result<List<InspectionItemData>> = ioResult {
        val res = request("GET", "/api/db/inspections")
        if (res.code !in 200..299) throw Exception("Failed to load inspections (${res.code})")
        val arr = extractDataArray(res.body)
        val isPrivileged = isPrivilegedRole(userRole)
        val list = mutableListOf<InspectionItemData>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (!isPrivileged && !collectAssignedUids(o).contains(userId)) continue
            val itemsArr = o.optJSONArray("items")
            list.add(
                InspectionItemData(
                    id = o.optString("id"),
                    title = o.optString("title"),
                    siteId = o.optString("siteId", ""),
                    siteName = o.optString("siteName", ""),
                    clientId = o.optString("clientId").takeIf { it.isNotBlank() && it != "null" },
                    date = o.optString("date", ""),
                    status = o.optString("status", "Scheduled"),
                    result = o.optString("result").takeIf { it.isNotBlank() && it != "null" },
                    inspectionType = o.optString("inspectionType").takeIf { it.isNotBlank() && it != "null" },
                    admccInspectorName = o.optString("admccInspectorName").takeIf { it.isNotBlank() && it != "null" },
                    admccInspectorMobile = o.optString("admccInspectorMobile").takeIf { it.isNotBlank() && it != "null" },
                    summary = o.optString("summary", ""),
                    itemsCount = itemsArr?.length() ?: 0
                )
            )
        }
        list.sortedByDescending { it.date }
    }

    suspend fun updateInspection(
        inspectionId: String,
        updates: InspectionUpdatePayload
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("title", updates.title)
            put("siteId", updates.siteId.ifBlank { updates.title })
            put("siteName", updates.siteName.ifBlank { updates.title })
            if (!updates.clientId.isNullOrBlank()) put("clientId", updates.clientId)
            put("date", updates.date)
            put("status", updates.status)
            if (updates.status.equals("Completed", ignoreCase = true) && !updates.result.isNullOrBlank()) {
                put("result", updates.result)
            } else {
                put("result", JSONObject.NULL)
            }
            put("inspectionType", updates.inspectionType)
            put("admccInspectorName", updates.admccInspectorName)
            put("admccInspectorMobile", updates.admccInspectorMobile)
            put("summary", updates.summary)
        }
        val res = request("PATCH", "/api/db/inspections/$inspectionId", payload)
        if (res.code !in 200..299) throw Exception("Failed to update inspection (${res.code})")
    }

    suspend fun getSiteDetails(): Result<List<SiteDetailItem>> = ioResult {
        val res = request("GET", "/api/db/siteDetails")
        if (res.code !in 200..299) throw Exception("Failed to load site details (${res.code})")
        val arr = extractDataArray(res.body)
        val list = mutableListOf<SiteDetailItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val camsArr = o.optJSONArray("cameras")
            val cameras = mutableListOf<SiteCameraItem>()
            if (camsArr != null) {
                for (c in 0 until camsArr.length()) {
                    val co = camsArr.optJSONObject(c) ?: continue
                    cameras.add(
                        SiteCameraItem(
                            id = co.optString("id"),
                            name = co.optString("name", "Camera"),
                            level = co.optString("level", "").takeIf { it != "null" } ?: "",
                            drawingNumber = co.optString("drawingNumber", "").takeIf { it != "null" } ?: "",
                            brand = co.optString("brand", "").takeIf { it != "null" } ?: "",
                            model = co.optString("model", "").takeIf { it != "null" } ?: "",
                            ipAddress = co.optString("ipAddress", "").takeIf { it != "null" } ?: "",
                            nvr = co.optString("nvr", "").takeIf { it != "null" } ?: "",
                            frameRate = if (co.has("frameRate") && !co.isNull("frameRate")) co.optInt("frameRate") else null,
                            bitrate = if (co.has("bitrate") && !co.isNull("bitrate")) co.optInt("bitrate") else null,
                            encoding = co.optString("encoding", "").takeIf { it != "null" } ?: "",
                            resolution = co.optString("resolution", "").takeIf { it != "null" } ?: "",
                            location = co.optString("location", "").takeIf { it != "null" } ?: "",
                            username = co.optString("username", "").takeIf { it != "null" } ?: "",
                            password = co.optString("password", "").takeIf { it != "null" } ?: ""
                        )
                    )
                }
            }
            val nvrsArr = o.optJSONArray("nvrs")
            val nvrs = mutableListOf<SiteNvrItem>()
            if (nvrsArr != null) {
                for (n in 0 until nvrsArr.length()) {
                    val no = nvrsArr.optJSONObject(n) ?: continue
                    val hddsArr = no.optJSONArray("hdds")
                    val hdds = mutableListOf<com.crestsolutions.field.data.SiteNvrHddItem>()
                    if (hddsArr != null) {
                        for (h in 0 until hddsArr.length()) {
                            val ho = hddsArr.optJSONObject(h) ?: continue
                            hdds.add(
                                com.crestsolutions.field.data.SiteNvrHddItem(
                                    size = ho.optString("size", ""),
                                    count = ho.optInt("count", 1)
                                )
                            )
                        }
                    }
                    nvrs.add(
                        SiteNvrItem(
                            id = no.optString("id"),
                            nvrNumber = no.optString("nvrNumber", "NVR"),
                            brand = no.optString("brand", "").takeIf { it != "null" } ?: "",
                            model = no.optString("model", "").takeIf { it != "null" } ?: "",
                            firmwareVersion = no.optString("firmwareVersion", "").takeIf { it != "null" } ?: "",
                            ipAddress = no.optString("ipAddress", "").takeIf { it != "null" } ?: "",
                            totalChannels = if (no.has("totalChannels") && !no.isNull("totalChannels")) no.optInt("totalChannels") else null,
                            username = no.optString("username", "").takeIf { it != "null" } ?: "",
                            password = no.optString("password", "").takeIf { it != "null" } ?: "",
                            hdds = hdds
                        )
                    )
                }
            }
            val otherArr = o.optJSONArray("otherDevices")
            val otherDevices = mutableListOf<SiteOtherDeviceItem>()
            if (otherArr != null) {
                for (d in 0 until otherArr.length()) {
                    val od = otherArr.optJSONObject(d) ?: continue
                    otherDevices.add(
                        SiteOtherDeviceItem(
                            id = od.optString("id"),
                            name = od.optString("device", od.optString("name", od.optString("deviceName", "Device"))),
                            deviceType = od.optString("deviceType", "").takeIf { it != "null" } ?: "",
                            brand = od.optString("brand", "").takeIf { it != "null" } ?: "",
                            model = od.optString("model", "").takeIf { it != "null" } ?: "",
                            quantity = if (od.has("quantity") && !od.isNull("quantity")) od.optInt("quantity") else null,
                            firmware = od.optString("firmware", "").takeIf { it != "null" } ?: "",
                            ipAddress = od.optString("ipAddress", "").takeIf { it != "null" } ?: "",
                            location = od.optString("location", "").takeIf { it != "null" } ?: "",
                            username = od.optString("username", "").takeIf { it != "null" } ?: "",
                            password = od.optString("password", "").takeIf { it != "null" } ?: ""
                        )
                    )
                }
            }
            val attArr = o.optJSONArray("attachments")
            val attachments = mutableListOf<com.crestsolutions.field.data.SiteAttachmentItem>()
            if (attArr != null) {
                for (a in 0 until attArr.length()) {
                    val ao = attArr.optJSONObject(a) ?: continue
                    val url = ao.optString("url", "")
                    if (url.isNotBlank()) {
                        attachments.add(
                            com.crestsolutions.field.data.SiteAttachmentItem(
                                id = ao.optString("id"),
                                name = ao.optString("name", "Attachment"),
                                url = url,
                                type = ao.optString("type", "")
                            )
                        )
                    }
                }
            }
            list.add(
                SiteDetailItem(
                    id = o.optString("id"),
                    name = o.optString("name", "Site"),
                    clientId = o.optString("clientId", ""),
                    clientName = o.optString("clientName", ""),
                    projectId = o.optString("projectId").takeIf { it.isNotBlank() && it != "null" },
                    projectName = o.optString("projectName").takeIf { it.isNotBlank() && it != "null" },
                    address = o.optString("address", "").takeIf { it != "null" } ?: "",
                    latitude = if (o.has("latitude") && !o.isNull("latitude")) o.optDouble("latitude") else null,
                    longitude = if (o.has("longitude") && !o.isNull("longitude")) o.optDouble("longitude") else null,
                    contactPerson = o.optString("contactPerson", "").takeIf { it != "null" } ?: "",
                    contactPhone = o.optString("contactPhone", "").takeIf { it != "null" } ?: "",
                    notes = o.optString("notes", "").takeIf { it != "null" } ?: "",
                    mccId = o.optString("mccId", "").takeIf { it != "null" } ?: "",
                    totalCameras = o.optInt("totalCameras", cameras.size),
                    totalNvrs = o.optInt("totalNvrs", nvrs.size),
                    siteType = o.optString("siteType", "").takeIf { it != "null" } ?: "",
                    amcType = o.optString("amcType", "").takeIf { it != "null" } ?: "",
                    entityStatus = o.optString("entityStatus", "").takeIf { it != "null" } ?: "",
                    verificationStatus = o.optString("verificationStatus", "Unverified").takeIf { it.isNotBlank() && it != "null" } ?: "Unverified",
                    operationalStatus = o.optString("operationalStatus", "Open").takeIf { it.isNotBlank() && it != "null" } ?: "Open",
                    cameras = cameras,
                    nvrs = nvrs,
                    otherDevices = otherDevices,
                    attachments = attachments
                )
            )
        }
        list.sortedBy { it.name.lowercase() }
    }

    suspend fun updateSiteDetail(
        siteId: String,
        verificationStatus: String,
        operationalStatus: String,
        notes: String
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("verificationStatus", verificationStatus)
            put("operationalStatus", operationalStatus)
            put("notes", notes)
        }
        val res = request("PATCH", "/api/db/siteDetails/$siteId", payload)
        if (res.code !in 200..299) throw Exception("Failed to update site details (${res.code})")
    }

    suspend fun updateSiteDeviceCredentials(
        siteId: String,
        subcollection: String,
        deviceId: String,
        username: String,
        password: String
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("username", username)
            put("password", password)
        }
        val res = request("PATCH", "/api/db/siteDetails/$siteId/$subcollection/$deviceId", payload)
        if (res.code !in 200..299) throw Exception("Failed to update credentials (${res.code})")
    }

    suspend fun saveSiteDevice(
        siteId: String,
        subcollection: String,
        deviceId: String?,
        payload: JSONObject
    ): Result<Unit> = ioResult {
        val res = if (deviceId.isNullOrBlank()) {
            request("POST", "/api/db/siteDetails/$siteId/$subcollection", payload)
        } else {
            request("PATCH", "/api/db/siteDetails/$siteId/$subcollection/$deviceId", payload)
        }
        if (res.code !in 200..299) {
            throw Exception("Failed to save device (${res.code})")
        }
    }

    suspend fun getNotifications(userId: String): Result<List<AppNotificationItem>> = ioResult {
        val res = request("GET", "/api/db/appNotifications")
        if (res.code !in 200..299) throw Exception("Failed to load notifications (${res.code})")
        val arr = extractDataArray(res.body)
        val list = mutableListOf<AppNotificationItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val uid = o.optString("userId", "")
            if (uid != userId) continue
            list.add(
                AppNotificationItem(
                    id = o.optString("id"),
                    userId = uid,
                    title = o.optString("title", "CREST Update"),
                    body = o.optString("body", ""),
                    url = o.optString("url").takeIf { it.isNotBlank() && it != "null" },
                    read = o.optBoolean("read", false),
                    createdAt = o.optString("createdAt", "")
                )
            )
        }
        list.sortedByDescending { it.createdAt }
    }

    suspend fun getNotificationsForAccounts(
        accounts: List<SavedAccount>,
        activeUser: UserSession
    ): Result<List<AppNotificationItem>> = ioResult {
        val nameByUid = mutableMapOf<String, String>()
        nameByUid[activeUser.uid] = activeUser.displayName.ifBlank { activeUser.email }
        accounts.forEach { acc ->
            nameByUid[acc.uid] = acc.displayName.ifBlank { acc.email }
        }

        val resultsById = LinkedHashMap<String, AppNotificationItem>()
        val targetServers = mutableListOf<Pair<String, String?>>()
        val activeBase = baseUrl.trimEnd('/')
        targetServers.add(activeBase to null)
        accounts.forEach { acc ->
            val accBase = acc.serverUrl.ifBlank { DEFAULT_BASE_URL }.trimEnd('/')
            if (targetServers.none { it.first.equals(accBase, ignoreCase = true) }) {
                targetServers.add(accBase to acc.sessionCookie)
            }
        }

        val activeUids = nameByUid.keys
        for ((srvUrl, cookieOverride) in targetServers) {
            val res = ioResult {
                request("GET", "/api/db/appNotifications", null, srvUrl, cookieOverride)
            }.getOrNull() ?: continue
            if (res.code !in 200..299) continue
            val arr = extractDataArray(res.body)
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val uid = o.optString("userId", "")
                if (!activeUids.contains(uid)) continue
                val id = o.optString("id")
                if (id.isBlank()) continue
                resultsById[id] = AppNotificationItem(
                    id = id,
                    userId = uid,
                    title = o.optString("title", "CREST Update"),
                    body = o.optString("body", ""),
                    url = o.optString("url").takeIf { it.isNotBlank() && it != "null" },
                    read = o.optBoolean("read", false),
                    createdAt = o.optString("createdAt", ""),
                    accountName = nameByUid[uid] ?: ""
                )
            }
        }
        resultsById.values.sortedByDescending { it.createdAt }
    }

    suspend fun markNotificationRead(
        notificationId: String,
        targetAccount: SavedAccount? = null
    ): Result<Unit> = ioResult {
        val payload = JSONObject().put("read", true)
        val res = request(
            method = "PATCH",
            path = "/api/db/appNotifications/$notificationId",
            jsonBody = payload,
            overrideBaseUrl = targetAccount?.serverUrl?.takeIf { it.isNotBlank() },
            overrideCookie = targetAccount?.sessionCookie?.takeIf { it.isNotBlank() }
        )
        if (res.code !in 200..299) throw Exception("Failed to update notification (${res.code})")
    }

    suspend fun clearNotifications(): Result<Unit> = ioResult {
        val res = request("DELETE", "/api/notifications/clear")
        if (res.code !in 200..299) throw Exception("Failed to clear notifications (${res.code})")
    }

    suspend fun clearNotificationsForAccounts(accounts: List<SavedAccount>): Result<Unit> = ioResult {
        val activeRes = request("DELETE", "/api/notifications/clear")
        if (activeRes.code !in 200..299) {
            throw Exception("Failed to clear notifications (${activeRes.code})")
        }
        val activeUid = savedUserId
        for (acc in accounts) {
            if (acc.uid == activeUid || acc.sessionCookie.isBlank()) continue
            runCatching {
                request(
                    method = "DELETE",
                    path = "/api/notifications/clear",
                    jsonBody = null,
                    overrideBaseUrl = acc.serverUrl.ifBlank { DEFAULT_BASE_URL },
                    overrideCookie = acc.sessionCookie
                )
            }
        }
    }

    suspend fun registerFcmToken(
        fcmToken: String,
        keepOtherAccounts: Boolean = true,
        overrideBaseUrl: String? = null,
        overrideCookie: String? = null
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("fcmToken", fcmToken)
            put("keepOtherAccounts", keepOtherAccounts)
        }
        val res = request("POST", "/api/push/register", payload, overrideBaseUrl, overrideCookie)
        if (res.code !in 200..299) throw Exception("Failed to register FCM token (${res.code})")
    }

    suspend fun unregisterFcmTokenForAccount(
        fcmToken: String,
        targetBaseUrl: String,
        targetCookie: String
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("fcmToken", fcmToken)
            put("remove", true)
        }
        val res = request(
            method = "POST",
            path = "/api/push/register",
            jsonBody = payload,
            overrideBaseUrl = targetBaseUrl.ifBlank { DEFAULT_BASE_URL },
            overrideCookie = targetCookie
        )
        if (res.code !in 200..299) throw Exception("Failed to unregister FCM token (${res.code})")
    }

    suspend fun registerFcmTokenForAllSavedAccounts(fcmToken: String) = withContext(Dispatchers.IO) {
        val accounts = getSavedAccounts()
        val activeCookie = sessionCookie
        val activeUid = savedUserId

        for (acc in accounts) {
            if (acc.sessionCookie.isBlank()) continue
            runCatching {
                registerFcmToken(
                    fcmToken = fcmToken,
                    keepOtherAccounts = true,
                    overrideBaseUrl = acc.serverUrl.ifBlank { DEFAULT_BASE_URL },
                    overrideCookie = acc.sessionCookie
                )
            }
        }

        if (!activeCookie.isNullOrBlank() && accounts.none { it.uid == activeUid }) {
            runCatching {
                registerFcmToken(fcmToken = fcmToken, keepOtherAccounts = true)
            }
        }
    }

    suspend fun getGeneralTasks(userId: String, userRole: String): Result<List<GeneralTaskItem>> = ioResult {
        val res = request("GET", "/api/db/generalTasks")
        if (res.code !in 200..299) throw Exception("Failed to load general tasks (${res.code})")
        val arr = extractDataArray(res.body)
        val isAdminOrManager = isPrivilegedRole(userRole)

        val list = mutableListOf<GeneralTaskItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val assignedUids = collectAssignedUids(o)
            val membersArr = o.optJSONArray("members") ?: JSONArray()
            val names = mutableListOf<String>()
            for (idx in 0 until membersArr.length()) {
                val m = membersArr.optJSONObject(idx) ?: continue
                m.optString("displayName").takeIf { it.isNotBlank() && it != "null" }?.let { names.add(it) }
            }
            val assistanceList = mutableListOf<String>()
            val assistUidsArr = o.optJSONArray("assistanceUids") ?: JSONArray()
            for (idx in 0 until assistUidsArr.length()) {
                assistUidsArr.optString(idx).takeIf { it.isNotBlank() && it != "null" }?.let {
                    if (!assistanceList.contains(it)) assistanceList.add(it)
                }
            }
            val assistArr = o.optJSONArray("assistance") ?: JSONArray()
            for (idx in 0 until assistArr.length()) {
                val a = assistArr.optJSONObject(idx) ?: continue
                a.optString("uid").takeIf { it.isNotBlank() && it != "null" }?.let {
                    if (!assistanceList.contains(it)) assistanceList.add(it)
                }
            }

            if (!isAdminOrManager && !assignedUids.contains(userId)) continue

            list.add(
                GeneralTaskItem(
                    id = o.optString("id"),
                    title = o.optString("title").ifBlank { o.optString("name", "General Task") },
                    description = o.optString("description", ""),
                    clientName = o.optString("clientName").takeIf { it.isNotBlank() && it != "null" },
                    projectName = o.optString("projectName").takeIf { it.isNotBlank() && it != "null" },
                    status = o.optString("status", "To-do"),
                    priority = o.optString("priority", "Medium"),
                    taskDate = o.optString("taskDate", ""),
                    dueDate = o.optString("dueDate", ""),
                    timeIn = o.optString("timeIn", ""),
                    timeOut = o.optString("timeOut").takeIf { it.isNotBlank() && it != "null" },
                    assignedNames = names.joinToString(", "),
                    assistanceUids = assistanceList
                )
            )
        }
        list.sortedByDescending { it.dueDate.ifBlank { it.taskDate } }
    }

    suspend fun updateGeneralTask(
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        description: String,
        assistanceStaff: List<StaffUser>,
        user: UserSession
    ): Result<Unit> = ioResult {
        val assistUids = JSONArray(assistanceStaff.map { it.uid })
        val assistObjs = JSONArray().apply {
            assistanceStaff.forEach { st ->
                put(JSONObject().apply {
                    put("uid", st.uid)
                    put("displayName", st.displayName)
                })
            }
        }
        val payload = JSONObject().apply {
            put("status", status)
            put("timeIn", timeIn)
            put("timeOut", timeOut ?: "")
            put("description", description)
            put("assistanceUids", assistUids)
            put("assistance", assistObjs)
            put("updatedByUid", user.uid)
            put("updatedByName", user.displayName)
            put("updatedAt", Instant.now().toString())
        }
        val res = request("PATCH", "/api/db/generalTasks/$id", payload)
        if (res.code !in 200..299) throw Exception("Failed to update general task (${res.code})")
    }

    suspend fun getAmcs(userId: String, userRole: String): Result<List<AmcItem>> = ioResult {
        val res = request("GET", "/api/db/amcs")
        if (res.code !in 200..299) throw Exception("Failed to load AMCs (${res.code})")
        val arr = extractDataArray(res.body)
        val isAdminOrManager = userRole.equals("admin", true) ||
            userRole.equals("administrator", true) ||
            userRole.equals("manager", true)

        val list = mutableListOf<AmcItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue

            val assignedUids = mutableSetOf<String>()
            val memberUidsArr = o.optJSONArray("memberUids") ?: JSONArray()
            for (idx in 0 until memberUidsArr.length()) {
                memberUidsArr.optString(idx).takeIf { it.isNotBlank() && it != "null" }?.let { assignedUids.add(it) }
            }
            val membersArr = o.optJSONArray("members") ?: JSONArray()
            for (idx in 0 until membersArr.length()) {
                val m = membersArr.optJSONObject(idx) ?: continue
                m.optString("uid").takeIf { it.isNotBlank() && it != "null" }?.let { assignedUids.add(it) }
                m.optString("id").takeIf { it.isNotBlank() && it != "null" }?.let { assignedUids.add(it) }
            }

            val visitsArr = o.optJSONArray("ppmVisits") ?: JSONArray()
            val visits = mutableListOf<PpmVisitItem>()
            for (vIdx in 0 until visitsArr.length()) {
                val v = visitsArr.optJSONObject(vIdx) ?: continue
                val vMembersArr = v.optJSONArray("members") ?: JSONArray()
                val vTechUidsArr = v.optJSONArray("technicianUids") ?: JSONArray()
                val vNames = mutableListOf<String>()
                val visitUids = mutableSetOf<String>()
                for (mIdx in 0 until vMembersArr.length()) {
                    val m = vMembersArr.optJSONObject(mIdx) ?: continue
                    m.optString("uid").takeIf { it.isNotBlank() && it != "null" }?.let {
                        assignedUids.add(it)
                        visitUids.add(it)
                    }
                    m.optString("displayName").takeIf { it.isNotBlank() && it != "null" }?.let { vNames.add(it) }
                }
                for (tIdx in 0 until vTechUidsArr.length()) {
                    vTechUidsArr.optString(tIdx).takeIf { it.isNotBlank() && it != "null" }?.let {
                        assignedUids.add(it)
                        visitUids.add(it)
                    }
                }
                visits.add(
                    PpmVisitItem(
                        id = v.optString("id").ifBlank { "ppm-$vIdx" },
                        scheduledDate = v.optString("scheduledDate", ""),
                        completionDate = v.optString("completionDate").takeIf { it.isNotBlank() && it != "null" }
                            ?: v.optString("completedAt").takeIf { it.isNotBlank() && it != "null" },
                        status = v.optString("status", "Scheduled"),
                        notes = v.optString("notes").takeIf { it.isNotBlank() && it != "null" },
                        assignedNames = vNames.joinToString(", "),
                        isAssignedToMe = visitUids.contains(userId)
                    )
                )
            }

            if (!isAdminOrManager && !assignedUids.contains(userId)) continue
            val visibleVisits = if (isAdminOrManager) visits else visits.filter { it.isAssignedToMe }

            list.add(
                AmcItem(
                    id = o.optString("id"),
                    name = o.optString("name").ifBlank { o.optString("clientName", "AMC Contract") },
                    clientName = o.optString("clientName", ""),
                    amcType = o.optString("amcType", "AMC"),
                    siteType = o.optString("siteType").takeIf { it.isNotBlank() && it != "null" },
                    mccId = o.optString("mccId").takeIf { it.isNotBlank() && it != "null" },
                    startDate = o.optString("startDate", ""),
                    endDate = o.optString("endDate", ""),
                    status = o.optString("status", "Active"),
                    ppmFrequency = o.optInt("ppmFrequency", visibleVisits.size),
                    totalCamera = if (o.isNull("totalCamera")) null else o.optInt("totalCamera"),
                    totalNVR = if (o.isNull("totalNVR")) null else o.optInt("totalNVR"),
                    ppmVisits = visibleVisits.sortedBy { it.scheduledDate }
                )
            )
        }
        list.sortedByDescending { it.startDate }
    }

    suspend fun updatePpmVisit(
        amcId: String,
        visitId: String,
        status: String,
        notes: String,
        userId: String
    ): Result<Unit> = ioResult {
        val getRes = request("GET", "/api/db/amcs/$amcId")
        if (getRes.code !in 200..299) throw Exception("Failed to load AMC (${getRes.code})")
        val existingObj = JSONObject(getRes.body.ifBlank { "{}" }).let { it.optJSONObject("data") ?: it }
        val visitsArr = existingObj.optJSONArray("ppmVisits") ?: JSONArray()

        val todayStr = LocalDate.now().toString()
        val nowIso = Instant.now().toString()

        for (i in 0 until visitsArr.length()) {
            val v = visitsArr.optJSONObject(i) ?: continue
            val vid = v.optString("id").ifBlank { "ppm-$i" }
            if (vid == visitId) {
                v.put("status", status)
                v.put("notes", notes)
                if (status.equals("Completed", ignoreCase = true)) {
                    if (v.optString("completionDate", "").isBlank()) {
                        v.put("completionDate", todayStr)
                    }
                    if (v.optString("completedAt", "").isBlank()) {
                        v.put("completedAt", nowIso)
                    }
                }
                break
            }
        }

        val payload = JSONObject().apply {
            put("ppmVisits", visitsArr)
            put("updatedByUid", userId)
            put("updatedAt", nowIso)
        }
        val patchRes = request("PATCH", "/api/db/amcs/$amcId", payload)
        if (patchRes.code !in 200..299) throw Exception("Failed to update PPM visit (${patchRes.code})")
    }

    suspend fun getCompanyProfile(): Result<CompanyProfileInfo> = ioResult {
        val res = request("GET", "/api/db/companyProfile/main")
        if (res.code !in 200..299) throw Exception("Failed to load company profile (${res.code})")
        val root = JSONObject(res.body.ifBlank { "{}" })
        val obj = root.optJSONObject("data") ?: root
        val name = obj.optString("name").takeIf { it.isNotBlank() && it != "null" } ?: "CREST"
        val logoUrl = obj.optString("logoUrl").takeIf { it.isNotBlank() && it != "null" }
            ?: obj.optString("logo").takeIf { it.isNotBlank() && it != "null" }
        CompanyProfileInfo(name = name, logoUrl = logoUrl)
    }

    suspend fun getMyDailySchedule(): Result<DailyScheduleSummary> = ioResult {
        val res = request("GET", "/api/schedule/my-daily")
        if (res.code !in 200..299) throw Exception("Failed to load daily schedule (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        val arr = obj.optJSONArray("items") ?: JSONArray()
        val entries = mutableListOf<DailyScheduleEntry>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            entries.add(
                DailyScheduleEntry(
                    category = item.optString("category", "Task"),
                    itemId = item.optString("itemId", ""),
                    title = item.optString("title", "Scheduled Item"),
                    subtitle = item.optString("subtitle", ""),
                    time = item.optString("time").takeIf { it.isNotBlank() && it != "null" },
                    note = item.optString("note").takeIf { it.isNotBlank() && it != "null" },
                    teammates = item.optString("teammates", ""),
                    status = item.optString("status").takeIf { it.isNotBlank() && it != "null" },
                    isCompleted = item.optBoolean("isCompleted", false)
                )
            )
        }
        val sdObj = obj.optJSONObject("specialDay")
        val specialDay = sdObj?.let {
            val sdTitle = it.optString("title", "").trim()
            if (sdTitle.isNotEmpty()) {
                SpecialDayInfo(
                    title = sdTitle,
                    badge = it.optString("badge", "SPECIAL DAY"),
                    emoji = it.optString("emoji", "🎉"),
                    message = it.optString("message", ""),
                    isPublicHoliday = it.optBoolean("isPublicHoliday", false)
                )
            } else null
        }
        DailyScheduleSummary(
            date = obj.optString("date", ""),
            isToday = obj.optBoolean("isToday", true),
            dayStatus = obj.optString("dayStatus").takeIf { it.isNotBlank() && it != "null" },
            offDayNote = obj.optString("offDayNote").takeIf { it.isNotBlank() && it != "null" },
            specialDay = specialDay,
            items = entries
        )
    }

    suspend fun getAnnouncements(): Result<List<AnnouncementItem>> = ioResult {
        val res = request("GET", "/api/announcements?limit=20")
        if (res.code !in 200..299) throw Exception("Failed to load announcements (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        val arr = obj.optJSONArray("announcements") ?: JSONArray()
        val list = mutableListOf<AnnouncementItem>()
        for (i in 0 until arr.length()) {
            val a = arr.optJSONObject(i) ?: continue
            val rolesArr = a.optJSONArray("targetRoles") ?: JSONArray()
            val roles = mutableListOf<String>()
            for (r in 0 until rolesArr.length()) {
                val rv = rolesArr.optString(r, "").trim()
                if (rv.isNotEmpty()) roles.add(rv)
            }
            list.add(
                AnnouncementItem(
                    id = a.optString("id", ""),
                    title = a.optString("title", ""),
                    message = a.optString("message", ""),
                    priority = a.optString("priority", "normal"),
                    targetRoles = roles.ifEmpty { listOf("all") },
                    targetUserIds = (0 until (a.optJSONArray("targetUserIds")?.length() ?: 0))
                        .mapNotNull { idx -> a.optJSONArray("targetUserIds")?.optString(idx)?.takeIf { it.isNotBlank() } },
                    targetUserNames = (0 until (a.optJSONArray("targetUserNames")?.length() ?: 0))
                        .mapNotNull { idx -> a.optJSONArray("targetUserNames")?.optString(idx)?.takeIf { it.isNotBlank() } },
                    createdByName = a.optString("createdByName", "Management"),
                    createdByRole = a.optString("createdByRole", "admin"),
                    notifiedCount = a.optInt("notifiedCount", 0),
                    createdAt = a.optString("createdAt", "")
                )
            )
        }
        list
    }

    suspend fun publishAnnouncement(
        title: String,
        message: String,
        priority: String,
        targetRoles: List<String>,
        targetUserIds: List<String> = emptyList()
    ): Result<Int> = ioResult {
        val payload = JSONObject().apply {
            put("title", title.trim())
            put("message", message.trim())
            put("priority", priority)
            put("targetRoles", JSONArray(targetRoles.ifEmpty { listOf("all") }))
            if (targetUserIds.isNotEmpty()) {
                put("targetUserIds", JSONArray(targetUserIds))
            }
        }
        val res = request("POST", "/api/announcements", payload)
        if (res.code !in 200..299) {
            val serverError = ioResult { JSONObject(res.body).optString("error") }
                .getOrNull()
                ?.takeIf { it.isNotBlank() }
            throw Exception(serverError ?: "Failed to publish announcement (${res.code})")
        }
        runCatching { JSONObject(res.body).optInt("notifiedCount", 0) }.getOrDefault(0)
    }

    suspend fun deleteAnnouncement(id: String): Result<Unit> = ioResult {
        val res = request("DELETE", "/api/announcements?id=$id")
        if (res.code !in 200..299) throw Exception("Failed to delete announcement (${res.code})")
    }

    suspend fun getMyAssetVerification(): Result<MonthlyAssetVerificationSummary> = ioResult {
        val res = request("GET", "/api/assets/verification")
        if (res.code !in 200..299) throw Exception("Failed to load asset verification (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        val win = obj.optJSONObject("window") ?: JSONObject()
        val arr = obj.optJSONArray("myAssets") ?: JSONArray()
        val items = mutableListOf<AssignedAssetVerificationItem>()
        for (i in 0 until arr.length()) {
            val a = arr.optJSONObject(i) ?: continue
            val v = a.optJSONObject("verification")
            items.add(
                AssignedAssetVerificationItem(
                    assetId = a.optString("assetId", ""),
                    assetType = a.optString("assetType", "tool"),
                    assetName = a.optString("assetName", "Asset"),
                    subtitle = a.optString("subtitle", ""),
                    serialOrPlate = a.optString("serialOrPlate", ""),
                    currentCondition = a.optString("currentCondition", "Good"),
                    verified = a.optBoolean("verified", false),
                    verificationStatus = v?.optString("verificationStatus", "Verified") ?: "Verified",
                    verifiedCondition = v?.optString("condition", a.optString("currentCondition", "Good")) ?: "Good",
                    note = v?.optString("note", "") ?: ""
                )
            )
        }
        MonthlyAssetVerificationSummary(
            month = win.optString("month", ""),
            windowStartDate = win.optString("windowStartDate", ""),
            deadlineDate = win.optString("deadlineDate", ""),
            isVerificationWindow = win.optBoolean("isVerificationWindow", false),
            daysUntilWindow = win.optInt("daysUntilWindow", 0),
            totalAssigned = obj.optInt("totalAssigned", items.size),
            verifiedCount = obj.optInt("verifiedCount", 0),
            pendingCount = obj.optInt("pendingCount", 0),
            myAssets = items
        )
    }

    suspend fun submitAssetVerification(
        month: String,
        items: List<AssignedAssetVerificationItem>
    ): Result<Int> = ioResult {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("assetId", item.assetId)
                    put("assetType", item.assetType)
                    put("verificationStatus", item.verificationStatus)
                    put("condition", item.verifiedCondition)
                    put("note", item.note)
                }
            )
        }
        val payload = JSONObject().apply {
            if (month.isNotBlank()) put("month", month)
            put("items", arr)
        }
        val res = request("POST", "/api/assets/verification", payload)
        if (res.code !in 200..299) {
            val serverError = ioResult { JSONObject(res.body).optString("error") }
                .getOrNull()
                ?.takeIf { it.isNotBlank() }
            throw Exception(serverError ?: "Asset verification failed (${res.code})")
        }
        runCatching { JSONObject(res.body).optInt("verifiedCount", items.size) }.getOrDefault(items.size)
    }

    suspend fun getMyLeaveBalance(): Result<LeaveBalanceSummary> = ioResult {
        val res = request("GET", "/api/leave/my-balance")
        if (res.code !in 200..299) throw Exception("Failed to load leave balance (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        LeaveBalanceSummary(
            leaveBalanceDays = obj.optInt("leaveBalanceDays", 0),
            advanceLeaveDays = obj.optInt("advanceLeaveDays", 0),
            leavesTakenDays = obj.optInt("leavesTakenDays", 0),
            holidaysWorkedCount = obj.optInt("holidaysWorkedCount", 0),
            lieuPendingCount = obj.optInt("lieuPendingCount", 0)
        )
    }

    suspend fun getMyPoints(): Result<UserPointsSummary> = ioResult {
        val res = request("GET", "/api/points")
        if (res.code !in 200..299) throw Exception("Failed to load points (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        UserPointsSummary(
            isEnabled = obj.optBoolean("isEnabled", true),
            overallPoints = obj.optInt("overallPoints", 0),
            monthlyPoints = obj.optInt("monthlyPoints", 0)
        )
    }

    suspend fun getStaffUsers(): Result<List<StaffUser>> = ioResult {
        val res = request("GET", "/api/db/users")
        if (res.code !in 200..299) throw Exception("Failed to load staff (${res.code})")
        val arr = extractDataArray(res.body)
        val list = mutableListOf<StaffUser>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val role = o.optString("role", "").trim()
            val status = o.optString("status", "").trim()
            val jobType = o.optString("jobType", "").trim()
            val dutyStatus = o.optString("dutyStatus", "").trim()
            if (!status.equals("active", ignoreCase = true)) continue
            if (jobType.equals("Resigned", ignoreCase = true) || jobType.equals("Terminated", ignoreCase = true)) continue
            if (dutyStatus.equals("on-vacation", ignoreCase = true)) continue
            if (role.equals("client", ignoreCase = true)) continue
            val uid = o.optString("uid").takeIf { it.isNotBlank() && it != "null" }
                ?: o.optString("id").takeIf { it.isNotBlank() && it != "null" }
                ?: continue
            val email = o.optString("email", "")
            val displayName = o.optString("displayName").takeIf { it.isNotBlank() && it != "null" }
                ?: email.ifBlank { uid }
            val photoUrl = o.optString("photoURL").takeIf { it.isNotBlank() && it != "null" }
            list.add(
                StaffUser(
                    uid = uid,
                    displayName = displayName,
                    email = email,
                    role = role,
                    photoURL = photoUrl
                )
            )
        }
        list.sortedBy { it.displayName.lowercase() }
    }

    suspend fun getTroubleshooting(userId: String, userRole: String = ""): Result<List<TroubleshootingItem>> = ioResult {
        val res = request("GET", "/api/db/troubleshooting")
        if (res.code !in 200..299) throw Exception("Failed to load troubleshooting (${res.code})")
        val arr = extractDataArray(res.body)
        val isPrivileged = isPrivilegedRole(userRole)
        val list = mutableListOf<TroubleshootingItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val membersArr = o.optJSONArray("members") ?: JSONArray()
            val assistanceUidsArr = o.optJSONArray("assistanceUids") ?: JSONArray()
            val assistanceUid = o.optString("assistanceUid", "")

            val assignedUids = collectAssignedUids(o)
            val assistanceList = mutableListOf<String>()
            for (idx in 0 until assistanceUidsArr.length()) {
                assistanceUidsArr.optString(idx).takeIf { it.isNotBlank() && it != "null" }?.let {
                    if (!assistanceList.contains(it)) assistanceList.add(it)
                }
            }
            if (assistanceUid.isNotBlank() && assistanceUid != "null") {
                if (!assistanceList.contains(assistanceUid)) assistanceList.add(assistanceUid)
            }

            if (!isPrivileged && !assignedUids.contains(userId)) continue

            val memberNames = (0 until membersArr.length()).mapNotNull { idx ->
                membersArr.optJSONObject(idx)?.optString("displayName")?.takeIf { it.isNotBlank() }
            }.joinToString(", ")

            list.add(
                TroubleshootingItem(
                    id = o.optString("id"),
                    title = o.optString("title"),
                    clientName = o.optString("clientName").takeIf { it.isNotBlank() && it != "null" },
                    projectName = o.optString("projectName").takeIf { it.isNotBlank() && it != "null" },
                    concernPerson = o.optString("concernPerson").takeIf { it.isNotBlank() && it != "null" },
                    contactNumber = o.optString("contactNumber").takeIf { it.isNotBlank() && it != "null" },
                    sessionDate = o.optString("sessionDate").takeIf { it.isNotBlank() && it != "null" } ?: o.optString("date", ""),
                    date = o.optString("date", ""),
                    timeIn = o.optString("timeIn", ""),
                    timeOut = o.optString("timeOut").takeIf { it.isNotBlank() && it != "null" },
                    status = o.optString("status", "Pending"),
                    supportType = o.optString("supportType").takeIf { it.isNotBlank() && it != "null" },
                    issueNotes = o.optString("issueNotes").takeIf { it.isNotBlank() && it != "null" },
                    resolvedSummary = o.optString("resolvedSummary").takeIf { it.isNotBlank() && it != "null" },
                    assignedNames = memberNames,
                    assistanceUids = assistanceList
                )
            )
        }
        list.sortedByDescending { it.sessionDate.ifBlank { it.date } }
    }

    suspend fun updateTroubleshooting(
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        resolvedSummary: String,
        assistanceUids: List<String>
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("status", status)
            put("timeIn", timeIn)
            put("timeOut", timeOut ?: "")
            put("resolvedSummary", resolvedSummary)
            put("assistanceUids", JSONArray(assistanceUids))
        }
        val res = request("PATCH", "/api/db/troubleshooting/$id", payload)
        if (res.code !in 200..299) throw Exception("Failed to update troubleshooting (${res.code})")
    }

    suspend fun remindTroubleshooting(troubleshootingId: String? = null): Result<Pair<Int, Int>> = ioResult {
        val payload = JSONObject().apply {
            if (!troubleshootingId.isNullOrBlank()) put("troubleshootingId", troubleshootingId)
        }
        val res = request("POST", "/api/troubleshooting/remind", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to send reminder (${res.code})")
        }
        val obj = ioResult { JSONObject(res.body) }.getOrNull()
        val notified = obj?.optInt("notifiedUsers", 0) ?: 0
        val unresolved = obj?.optInt("unresolvedCount", 0) ?: 0
        Pair(notified, unresolved)
    }

    suspend fun remindModule(module: String, itemId: String? = null): Result<Pair<Int, Int>> = ioResult {
        val payload = JSONObject().apply {
            put("module", module)
            if (!itemId.isNullOrBlank()) put("itemId", itemId)
        }
        val res = request("POST", "/api/reminders/send", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to send reminder (${res.code})")
        }
        val obj = ioResult { JSONObject(res.body) }.getOrNull()
        val notified = obj?.optInt("notifiedUsers", 0) ?: 0
        val unresolved = obj?.optInt("unresolvedCount", 0) ?: 0
        Pair(notified, unresolved)
    }

    suspend fun getMyProfile(): Result<UserProfileDetails> = ioResult {
        val res = request("GET", "/api/profile")
        if (res.code !in 200..299) throw Exception("Failed to load profile (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" }).optJSONObject("profile")
            ?: throw Exception("Profile data unavailable")
        parseUserProfile(obj)
    }

    suspend fun updateMyProfile(
        firstName: String,
        lastName: String,
        phoneNumber: String,
        emiratesId: String,
        dateOfBirth: String,
        gender: String
    ): Result<UserProfileDetails> = ioResult {
        val payload = JSONObject().apply {
            put("firstName", firstName)
            put("lastName", lastName)
            put("phoneNumber", phoneNumber)
            put("emiratesId", emiratesId)
            put("dateOfBirth", dateOfBirth)
            put("gender", gender)
        }
        val res = request("PATCH", "/api/profile", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to save profile (${res.code})")
        }
        val obj = JSONObject(res.body.ifBlank { "{}" }).optJSONObject("profile")
            ?: throw Exception("Profile response missing")
        parseUserProfile(obj)
    }

    suspend fun changePassword(currentPassword: String, newPassword: String): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("currentPassword", currentPassword)
            put("newPassword", newPassword)
        }
        val res = request("POST", "/api/auth/change-password", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to change password (${res.code})")
        }
    }

    suspend fun updateProfilePhoto(photoDataUri: String): Result<UserProfileDetails> = ioResult {
        val payload = JSONObject().apply {
            put("photoURL", photoDataUri)
        }
        val res = request("PATCH", "/api/profile", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to upload photo (${res.code})")
        }
        val obj = JSONObject(res.body.ifBlank { "{}" }).optJSONObject("profile")
            ?: throw Exception("Profile response missing")
        parseUserProfile(obj)
    }

    suspend fun getTools(
        userId: String,
        role: String,
        assignedProjectIds: Set<String>
    ): Result<List<ToolItem>> = ioResult {
        val res = request("GET", "/api/db/generalTools")
        if (res.code !in 200..299) throw Exception("Failed to load tools (${res.code})")
        val arr = extractDataArray(res.body)
        val isPrivileged = role.lowercase() in setOf("admin", "manager", "office-staff")
        val list = mutableListOf<ToolItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val projId = o.optString("projectId").takeIf { it.isNotBlank() && it != "null" }
            val staffUid = o.optString("assignedToUid").takeIf { it.isNotBlank() && it != "null" }
            if (!isPrivileged && staffUid != userId && (projId == null || !assignedProjectIds.contains(projId))) {
                continue
            }
            val rawStatus = o.optString("status").takeIf { it.isNotBlank() && it != "null" }
            val status = rawStatus ?: if (projId != null || staffUid != null) "In Use" else "Available"
            val historyArr = o.optJSONArray("history")?.toString() ?: "[]"
            list.add(
                ToolItem(
                    id = o.optString("id"),
                    assetType = o.optString("assetType", "Tool"),
                    brand = o.optString("brand").takeIf { it.isNotBlank() && it != "null" },
                    modelNumber = o.optString("modelNumber").takeIf { it.isNotBlank() && it != "null" },
                    serialNumber = o.optString("serialNumber").takeIf { it.isNotBlank() && it != "null" },
                    quantity = o.optInt("quantity", 1).coerceAtLeast(1),
                    status = status,
                    condition = o.optString("condition").takeIf { it.isNotBlank() && it != "null" } ?: "Good",
                    projectId = projId,
                    projectName = o.optString("projectName").takeIf { it.isNotBlank() && it != "null" },
                    assignedToUid = staffUid,
                    assignedToName = o.optString("assignedToName").takeIf { it.isNotBlank() && it != "null" },
                    assignedDate = o.optString("assignedDate").takeIf { it.isNotBlank() && it != "null" },
                    returnDate = o.optString("returnDate").takeIf { it.isNotBlank() && it != "null" },
                    description = o.optString("description").takeIf { it.isNotBlank() && it != "null" },
                    historyJson = historyArr
                )
            )
        }
        list
    }

    suspend fun updateToolAllocation(
        tool: ToolItem,
        projectId: String?,
        projectName: String?,
        staffUid: String?,
        staffName: String?,
        condition: String,
        note: String,
        isReturn: Boolean,
        actorName: String
    ): Result<Unit> = ioResult {
        val nowIso = java.time.Instant.now().toString()
        val today = java.time.LocalDate.now().toString()
        val prevHistory = ioResult { JSONArray(tool.historyJson) }.getOrElse { JSONArray() }
        val newEntry = JSONObject().apply {
            put("id", "log-${System.currentTimeMillis()}")
            put("action", if (isReturn) "Returned" else if (tool.projectId != null || tool.assignedToUid != null) "Transferred" else "Issued")
            put("date", nowIso)
            put("byName", actorName)
            put("fromProjectName", tool.projectName ?: JSONObject.NULL)
            put("toProjectName", if (isReturn) "Main Store" else (projectName ?: JSONObject.NULL))
            put("fromStaffName", tool.assignedToName ?: JSONObject.NULL)
            put("toStaffName", if (isReturn) JSONObject.NULL else (staffName ?: JSONObject.NULL))
            put("condition", condition)
            put("note", note.trim().ifBlank { null } ?: JSONObject.NULL)
        }
        val combinedHistory = JSONArray().apply {
            put(newEntry)
            for (i in 0 until minOf(prevHistory.length(), 29)) {
                put(prevHistory.get(i))
            }
        }
        val nextStatus = when {
            condition.equals("Damaged", true) -> "Damaged"
            condition.equals("Needs Repair", true) -> "Maintenance"
            isReturn -> "Available"
            else -> "In Use"
        }
        val payload = JSONObject().apply {
            put("projectId", if (isReturn) JSONObject.NULL else (projectId ?: JSONObject.NULL))
            put("projectName", if (isReturn) JSONObject.NULL else (projectName ?: JSONObject.NULL))
            put("assignedToUid", if (isReturn) JSONObject.NULL else (staffUid ?: JSONObject.NULL))
            put("assignedToName", if (isReturn) JSONObject.NULL else (staffName ?: JSONObject.NULL))
            put("toolType", if (isReturn) "general" else if (projectId != null) "project" else "personal")
            put("status", nextStatus)
            put("condition", condition)
            if (isReturn) {
                put("returnDate", today)
            } else {
                put("assignedDate", today)
            }
            put("history", combinedHistory)
        }
        val res = request("PATCH", "/api/db/generalTools/${tool.id}", payload)
        if (res.code !in 200..299) throw Exception("Failed to update tool (${res.code})")
    }

    suspend fun getAttendanceRequests(): Result<Pair<List<AttendanceRequestItem>, Boolean>> = ioResult {
        val res = request("GET", "/api/attendance/requests?scope=auto")
        if (res.code !in 200..299) throw Exception("Failed to load requests (${res.code})")
        val obj = JSONObject(res.body.ifBlank { "{}" })
        val arr = obj.optJSONArray("data") ?: JSONArray()
        val canApprove = obj.optBoolean("canApprove", false)
        val list = mutableListOf<AttendanceRequestItem>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            list.add(
                AttendanceRequestItem(
                    id = o.optString("id"),
                    userId = o.optString("userId"),
                    userName = o.optString("userName", "Staff"),
                    requestType = o.optString("requestType", "Leave").ifBlank { "Leave" },
                    startDate = o.optString("startDate"),
                    endDate = o.optString("endDate"),
                    requestedTimeIn = o.optString("requestedTimeIn").takeIf { it.isNotBlank() && it != "null" },
                    requestedTimeOut = o.optString("requestedTimeOut").takeIf { it.isNotBlank() && it != "null" },
                    swapWithDate = o.optString("swapWithDate").takeIf { it.isNotBlank() && it != "null" },
                    reason = o.optString("reason"),
                    status = o.optString("status", "Pending"),
                    reviewedByName = o.optString("reviewedByName").takeIf { it.isNotBlank() && it != "null" },
                    adminNote = o.optString("adminNote").takeIf { it.isNotBlank() && it != "null" },
                    requestedAt = o.optString("requestedAt", "")
                )
            )
        }
        Pair(list, canApprove)
    }

    suspend fun submitAttendanceRequest(
        requestType: String,
        startDate: String,
        endDate: String,
        requestedTimeIn: String?,
        requestedTimeOut: String?,
        swapWithDate: String?,
        reason: String
    ): Result<Int> = ioResult {
        val payload = JSONObject().apply {
            put("requestType", requestType)
            put("startDate", startDate)
            put("endDate", endDate)
            if (!requestedTimeIn.isNullOrBlank()) put("requestedTimeIn", requestedTimeIn)
            if (!requestedTimeOut.isNullOrBlank()) put("requestedTimeOut", requestedTimeOut)
            if (!swapWithDate.isNullOrBlank()) put("swapWithDate", swapWithDate)
            put("reason", reason)
        }
        val res = request("POST", "/api/attendance/requests", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to submit request (${res.code})")
        }
        runCatching { JSONObject(res.body).optInt("notifiedAdmins", 0) }.getOrDefault(0)
    }

    suspend fun reviewAttendanceRequest(
        requestId: String,
        status: String,
        adminNote: String? = null
    ): Result<Unit> = ioResult {
        val payload = JSONObject().apply {
            put("status", status)
            if (!adminNote.isNullOrBlank()) put("adminNote", adminNote)
        }
        val res = request("PATCH", "/api/attendance/requests/$requestId", payload)
        if (res.code !in 200..299) {
            val err = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(err?.takeIf { it.isNotBlank() } ?: "Failed to update request (${res.code})")
        }
    }

    suspend fun getAdminMobileSummary(): Result<AdminMobileSummary> = ioResult {
        val res = request("GET", "/api/admin/mobile-summary")
        if (res.code !in 200..299) throw Exception("Failed to load admin summary (${res.code})")
        val o = JSONObject(res.body.ifBlank { "{}" })

        fun parseUsers(arr: JSONArray?): List<AdminUserRecord> {
            if (arr == null) return emptyList()
            return (0 until arr.length()).mapNotNull { i ->
                val u = arr.optJSONObject(i) ?: return@mapNotNull null
                AdminUserRecord(
                    uid = u.optString("uid"),
                    email = u.optString("email"),
                    displayName = u.optString("displayName", u.optString("email")),
                    phoneNumber = u.optString("phoneNumber", ""),
                    staffId = u.optString("staffId", ""),
                    branch = u.optString("branch", ""),
                    jobTitle = u.optString("jobTitle", ""),
                    role = u.optString("role", "project staff"),
                    status = u.optString("status", "active"),
                    dutyStatus = u.optString("dutyStatus", "on-duty"),
                    lastLoginAt = u.optString("lastLoginAt").takeIf { it.isNotBlank() && it != "null" },
                    lastPlatform = u.optString("lastPlatform").takeIf { it.isNotBlank() && it != "null" },
                    lastDeviceModel = u.optString("lastDeviceModel").takeIf { it.isNotBlank() && it != "null" },
                    lastOsVersion = u.optString("lastOsVersion").takeIf { it.isNotBlank() && it != "null" },
                    lastIp = u.optString("lastIp").takeIf { it.isNotBlank() && it != "null" }
                )
            }
        }

        val liveArr = o.optJSONArray("liveAttendance") ?: JSONArray()
        val liveList = (0 until liveArr.length()).mapNotNull { i ->
            val a = liveArr.optJSONObject(i) ?: return@mapNotNull null
            AdminLiveAttendanceItem(
                id = a.optString("id"),
                userId = a.optString("userId"),
                userName = a.optString("userName", "Staff"),
                role = a.optString("role", ""),
                date = a.optString("date", ""),
                checkInTime = a.optString("checkInTime", ""),
                checkOutTime = a.optString("checkOutTime").takeIf { it.isNotBlank() && it != "null" }
            )
        }

        val schedArr = o.optJSONArray("recentSchedules") ?: JSONArray()
        val schedList = (0 until schedArr.length()).mapNotNull { i ->
            val s = schedArr.optJSONObject(i) ?: return@mapNotNull null
            AdminScheduleRecord(
                id = s.optString("id"),
                date = s.optString("date"),
                offCount = s.optInt("offCount", 0)
            )
        }

        val clientsArr = o.optJSONArray("clients") ?: JSONArray()
        val clientsList = (0 until clientsArr.length()).mapNotNull { i ->
            val c = clientsArr.optJSONObject(i) ?: return@mapNotNull null
            AdminClientRecord(
                id = c.optString("id"),
                name = c.optString("name"),
                companyName = c.optString("companyName"),
                mobileNumber = c.optString("mobileNumber", ""),
                emirates = c.optString("emirates", ""),
                amcType = c.optString("amcType", ""),
                status = c.optString("status", "Open")
            )
        }

        val enqArr = o.optJSONArray("enquiries") ?: JSONArray()
        val enqList = (0 until enqArr.length()).mapNotNull { i ->
            val e = enqArr.optJSONObject(i) ?: return@mapNotNull null
            AdminEnquiryRecord(
                id = e.optString("id"),
                title = e.optString("title"),
                prospectName = e.optString("prospectName"),
                companyName = e.optString("companyName", ""),
                status = e.optString("status", "New"),
                priority = e.optString("priority", "Medium")
            )
        }

        val meetArr = o.optJSONArray("meetings") ?: JSONArray()
        val meetList = (0 until meetArr.length()).mapNotNull { i ->
            val m = meetArr.optJSONObject(i) ?: return@mapNotNull null
            AdminMeetingRecord(
                id = m.optString("id"),
                title = m.optString("title"),
                clientName = m.optString("clientName", ""),
                date = m.optString("date", ""),
                time = m.optString("time", ""),
                status = m.optString("status", ""),
                meetingType = m.optString("meetingType", "Offline")
            )
        }

        val tktArr = o.optJSONArray("tickets") ?: JSONArray()
        val tktList = (0 until tktArr.length()).mapNotNull { i ->
            val t = tktArr.optJSONObject(i) ?: return@mapNotNull null
            AdminTicketRecord(
                id = t.optString("id"),
                title = t.optString("title"),
                clientName = t.optString("clientName", ""),
                status = t.optString("status", "Open"),
                priority = t.optString("priority", "Medium")
            )
        }

        val prArr = o.optJSONArray("purchaseRequests") ?: JSONArray()
        val prList = (0 until prArr.length()).mapNotNull { i ->
            val pr = prArr.optJSONObject(i) ?: return@mapNotNull null
            AdminPurchaseRequestRecord(
                id = pr.optString("id"),
                title = pr.optString("title"),
                projectName = pr.optString("projectName", ""),
                status = pr.optString("status", "Pending"),
                requestedByName = pr.optString("requestedByName", "")
            )
        }

        val branchesArr = o.optJSONArray("branches") ?: JSONArray()
        val branchesList = (0 until branchesArr.length()).mapNotNull { i ->
            branchesArr.optString(i).takeIf { it.isNotBlank() && it != "null" }
        }

        AdminMobileSummary(
            date = o.optString("date", ""),
            branches = branchesList,
            users = parseUsers(o.optJSONArray("users")),
            liveAttendance = liveList,
            notCheckedIn = parseUsers(o.optJSONArray("notCheckedIn")),
            todayScheduleConfigured = o.optBoolean("todayScheduleConfigured", false),
            recentSchedules = schedList,
            clients = clientsList,
            enquiries = enqList,
            followUpsCount = o.optJSONArray("followUps")?.length() ?: 0,
            meetings = meetList,
            salesCompaniesCount = o.optInt("salesCompaniesCount", 0),
            tickets = tktList,
            purchaseRequests = prList,
            canCreateModules = o.optJSONObject("mobilePermissions")?.optBoolean("canCreateModules", true) ?: true,
            canManageUsers = o.optJSONObject("mobilePermissions")?.optBoolean("canManageUsers", false) ?: false
        )
    }

    suspend fun broadcastSchedulePush(date: String): Result<Int> = ioResult {
        val payload = JSONObject().apply { put("date", date) }
        val res = request("POST", "/api/schedule/notify", payload)
        if (res.code !in 200..299) throw Exception("Failed to notify schedule (${res.code})")
        runCatching { JSONObject(res.body).optInt("notifiedCount", 0) }.getOrDefault(0)
    }

    suspend fun getScheduleDraft(date: String): Result<ScheduleDraft> = ioResult {
        val targetDate = date.trim().take(10)
        var isExisting = false
        var offDayUids = listOf<String>()
        var dayInLieuUids = listOf<String>()
        var restDaySwapUids = listOf<String>()
        var offDayNote = ""
        val assignments = mutableMapOf<String, Map<String, List<String>>>()
        val times = mutableMapOf<String, Map<String, String>>()
        val notes = mutableMapOf<String, Map<String, String>>()

        val schedRes = request("GET", "/api/db/schedules/$targetDate")
        if (schedRes.code in 200..299) {
            val dataObj = ioResult { JSONObject(schedRes.body).optJSONObject("data") }.getOrNull()
            if (dataObj != null) {
                isExisting = true
                offDayUids = parseStringList(dataObj.opt("offDayUids"))
                dayInLieuUids = parseStringList(dataObj.opt("dayInLieuUids"))
                restDaySwapUids = parseStringList(dataObj.opt("restDaySwapUids"))
                offDayNote = dataObj.optString("offDayNote", "").takeIf { it != "null" } ?: ""

                val assignObj = parseJsonObject(dataObj.opt("assignments"))
                assignObj?.keys()?.forEach { cat ->
                    val catObj = assignObj.optJSONObject(cat) ?: return@forEach
                    val catMap = mutableMapOf<String, List<String>>()
                    catObj.keys().forEach { entityId ->
                        catMap[entityId] = parseStringList(catObj.opt(entityId))
                    }
                    assignments[cat] = catMap
                }

                val timesObj = parseJsonObject(dataObj.opt("times"))
                timesObj?.keys()?.forEach { cat ->
                    val catObj = timesObj.optJSONObject(cat) ?: return@forEach
                    val catMap = mutableMapOf<String, String>()
                    catObj.keys().forEach { entityId ->
                        val v = catObj.optString(entityId, "").takeIf { it != "null" } ?: ""
                        if (v.isNotBlank()) catMap[entityId] = v
                    }
                    times[cat] = catMap
                }

                val notesObj = parseJsonObject(dataObj.opt("notes"))
                notesObj?.keys()?.forEach { cat ->
                    val catObj = notesObj.optJSONObject(cat) ?: return@forEach
                    val catMap = mutableMapOf<String, String>()
                    catObj.keys().forEach { entityId ->
                        val v = catObj.optString(entityId, "").takeIf { it != "null" } ?: ""
                        if (v.isNotBlank()) catMap[entityId] = v
                    }
                    notes[cat] = catMap
                }
            }
        }

        // Also fetch approved leave requests covering targetDate
        val approvedLeaveUidSet = linkedSetOf<String>()
        val leaveRes = request("GET", "/api/attendance/requests?scope=all&status=Approved")
        if (leaveRes.code in 200..299) {
            val arr = ioResult { JSONObject(leaveRes.body).optJSONArray("data") }.getOrNull()
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val reqType = o.optString("requestType", "Leave").trim()
                    if (!reqType.equals("Leave", ignoreCase = true) && reqType.isNotBlank()) continue
                    val start = o.optString("startDate", "").trim().take(10)
                    val end = o.optString("endDate", start).trim().take(10).ifBlank { start }
                    val uid = o.optString("userId", "").trim()
                    if (uid.isNotBlank() && start.isNotBlank() && targetDate >= start && targetDate <= end) {
                        approvedLeaveUidSet.add(uid)
                    }
                }
            }
        }

        ScheduleDraft(
            date = targetDate,
            offDayUids = (offDayUids + approvedLeaveUidSet).distinct(),
            dayInLieuUids = dayInLieuUids,
            restDaySwapUids = restDaySwapUids,
            offDayNote = offDayNote,
            assignments = assignments,
            times = times,
            notes = notes,
            approvedLeaveUids = approvedLeaveUidSet.toList(),
            isExisting = isExisting
        )
    }

    suspend fun saveScheduleDraft(
        draft: ScheduleDraft,
        createdByUid: String,
        createdByName: String,
        notifyStaff: Boolean
    ): Result<Int?> = ioResult {
        val targetDate = draft.date.trim().take(10)
        val mergedOff = (draft.offDayUids + draft.approvedLeaveUids).distinct()

        val assignJson = JSONObject()
        draft.assignments.forEach { (cat, catMap) ->
            val catObj = JSONObject()
            catMap.forEach { (entityId, uids) ->
                catObj.put(entityId, JSONArray(uids.filter { it !in mergedOff }))
            }
            assignJson.put(cat, catObj)
        }

        val timesJson = JSONObject()
        draft.times.forEach { (cat, catMap) ->
            val catObj = JSONObject()
            catMap.forEach { (entityId, t) ->
                if (t.isNotBlank()) catObj.put(entityId, t)
            }
            timesJson.put(cat, catObj)
        }

        val notesJson = JSONObject()
        draft.notes.forEach { (cat, catMap) ->
            val catObj = JSONObject()
            catMap.forEach { (entityId, n) ->
                if (n.isNotBlank()) catObj.put(entityId, n)
            }
            notesJson.put(cat, catObj)
        }

        val payload = JSONObject().apply {
            put("date", targetDate)
            put("offDayUids", JSONArray(mergedOff))
            put("dayInLieuUids", JSONArray(draft.dayInLieuUids))
            put("restDaySwapUids", JSONArray(draft.restDaySwapUids))
            put("offDayNote", draft.offDayNote)
            put("assignments", assignJson)
            put("times", timesJson)
            put("notes", notesJson)
            put("createdBy", JSONObject().apply {
                put("uid", createdByUid)
                put("displayName", createdByName)
            })
            put("updatedAt", java.time.Instant.now().toString())
        }

        val res = request("PATCH", "/api/db/schedules/$targetDate", payload)
        if (res.code !in 200..299) {
            throw Exception("Failed to save schedule (${res.code})")
        }

        if (notifyStaff) {
            broadcastSchedulePush(targetDate).getOrNull()
        } else {
            null
        }
    }

    private fun parseJsonObject(raw: Any?): JSONObject? = when (raw) {
        is JSONObject -> raw
        is String -> runCatching { JSONObject(raw) }.getOrNull()
        else -> null
    }

    private fun parseStringList(raw: Any?): List<String> {
        val arr = when (raw) {
            is JSONArray -> raw
            is String -> runCatching { JSONArray(raw) }.getOrNull()
            else -> null
        } ?: return emptyList()
        val out = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val s = arr.optString(i, "").trim()
            if (s.isNotBlank() && s != "null") out.add(s)
        }
        return out
    }

    suspend fun sendCheckInReminderPush(userIds: List<String>): Result<Int> = ioResult {
        val payload = JSONObject().apply {
            put("action", "remind-checkin")
            put("userIds", JSONArray(userIds))
        }
        val res = request("POST", "/api/attendance/manual", payload)
        if (res.code !in 200..299) throw Exception("Failed to send reminder (${res.code})")
        runCatching { JSONObject(res.body).optInt("remindedCount", userIds.size) }.getOrDefault(userIds.size)
    }

    suspend fun toggleUserStatus(uid: String, nextStatus: String): Result<Unit> = ioResult {
        val payload = JSONObject().apply { put("status", nextStatus) }
        val res = request("PATCH", "/api/db/users/$uid", payload)
        if (res.code !in 200..299) throw Exception("Failed to update user (${res.code})")
    }

    suspend fun createAdminUser(
        firstName: String,
        lastName: String,
        email: String,
        password: String,
        role: String,
        phoneNumber: String,
        status: String,
        staffId: String = "",
        branch: String = ""
    ): Result<Unit> = ioResult {
        val fullName = listOf(firstName.trim(), lastName.trim()).filter { it.isNotEmpty() }.joinToString(" ")
        val payload = JSONObject().apply {
            put("firstName", firstName.trim())
            put("lastName", lastName.trim())
            put("displayName", fullName)
            put("email", email.trim().lowercase())
            put("password", password.trim())
            put("role", role)
            put("phoneNumber", phoneNumber.trim())
            put("status", status)
            if (staffId.isNotBlank()) put("staffId", staffId.trim())
            if (branch.isNotBlank()) put("branch", branch.trim())
        }
        val res = request("POST", "/api/admin/users", payload)
        if (res.code !in 200..299) {
            val errMsg = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(errMsg?.takeIf { it.isNotBlank() } ?: "Failed to create user (${res.code})")
        }
    }

    suspend fun updateAdminUser(
        uid: String,
        firstName: String,
        lastName: String,
        role: String,
        phoneNumber: String,
        status: String,
        newPassword: String?,
        staffId: String = "",
        branch: String = ""
    ): Result<Unit> = ioResult {
        val fullName = listOf(firstName.trim(), lastName.trim()).filter { it.isNotEmpty() }.joinToString(" ")
        val payload = JSONObject().apply {
            put("uid", uid)
            put("firstName", firstName.trim())
            put("lastName", lastName.trim())
            put("displayName", fullName)
            put("role", role)
            put("phoneNumber", phoneNumber.trim())
            put("status", status)
            put("staffId", staffId.trim())
            put("branch", branch.trim())
            if (!newPassword.isNullOrBlank()) put("password", newPassword.trim())
        }
        val res = request("PATCH", "/api/admin/users", payload)
        if (res.code !in 200..299) {
            val errMsg = ioResult { JSONObject(res.body).optString("error") }.getOrNull()
            throw Exception(errMsg?.takeIf { it.isNotBlank() } ?: "Failed to update user (${res.code})")
        }
    }

    suspend fun createTroubleshooting(
        title: String,
        date: String,
        clientName: String,
        projectName: String,
        concernPerson: String,
        contactNumber: String,
        supportType: String,
        status: String,
        issueNotes: String,
        assignedStaff: List<StaffUser>,
        createdByUid: String,
        createdByName: String
    ): Result<Unit> = ioResult {
        val nowIso = Instant.now().toString()
        val membersArr = JSONArray()
        val memberUidsArr = JSONArray()
        assignedStaff.forEach { s ->
            memberUidsArr.put(s.uid)
            membersArr.put(JSONObject().apply {
                put("uid", s.uid)
                put("displayName", s.displayName.ifBlank { s.email })
                put("role", "member")
            })
        }
        val payload = JSONObject().apply {
            put("title", title.trim())
            put("date", date.trim())
            put("sessionDate", date.trim())
            if (clientName.isNotBlank()) put("clientName", clientName.trim())
            if (projectName.isNotBlank()) put("projectName", projectName.trim())
            if (concernPerson.isNotBlank()) put("concernPerson", concernPerson.trim())
            if (contactNumber.isNotBlank()) put("contactNumber", contactNumber.trim())
            put("supportType", supportType.ifBlank { "Onsite" })
            put("status", status.ifBlank { "Pending" })
            put("issueNotes", issueNotes.trim())
            put("members", membersArr)
            put("memberUids", memberUidsArr)
            put("createdByUid", createdByUid)
            put("createdByName", createdByName)
            put("createdAt", nowIso)
            put("updatedAt", nowIso)
        }
        val res = request("POST", "/api/db/troubleshooting", payload)
        if (res.code !in 200..299) throw Exception("Failed to create troubleshooting (${res.code})")
    }

    suspend fun createGeneralTask(
        title: String,
        dueDate: String,
        priority: String,
        status: String,
        description: String,
        timeIn: String,
        timeOut: String?,
        assignedStaff: List<StaffUser>,
        assistanceStaff: List<StaffUser>,
        createdByUid: String,
        createdByName: String
    ): Result<Unit> = ioResult {
        val nowIso = Instant.now().toString()
        val assignedArr = JSONArray()
        val assignedUidsArr = JSONArray()
        assignedStaff.forEach { s ->
            assignedUidsArr.put(s.uid)
            assignedArr.put(JSONObject().apply {
                put("uid", s.uid)
                put("displayName", s.displayName.ifBlank { s.email })
            })
        }
        val assistArr = JSONArray()
        val assistUidsArr = JSONArray()
        assistanceStaff.forEach { s ->
            assistUidsArr.put(s.uid)
            assistArr.put(JSONObject().apply {
                put("uid", s.uid)
                put("displayName", s.displayName.ifBlank { s.email })
            })
        }
        val payload = JSONObject().apply {
            put("title", title.trim())
            put("taskDate", dueDate.trim())
            put("dueDate", dueDate.trim())
            put("priority", priority.ifBlank { "Medium" })
            put("status", status.ifBlank { "To-do" })
            put("description", description.trim())
            if (timeIn.isNotBlank()) put("timeIn", timeIn.trim())
            if (!timeOut.isNullOrBlank()) put("timeOut", timeOut.trim())
            put("assignedTo", assignedArr)
            put("assignedToUids", assignedUidsArr)
            put("assistance", assistArr)
            put("assistanceUids", assistUidsArr)
            put("createdByUid", createdByUid)
            put("createdByName", createdByName)
            put("createdAt", nowIso)
            put("updatedAt", nowIso)
        }
        val res = request("POST", "/api/db/generalTasks", payload)
        if (res.code !in 200..299) throw Exception("Failed to create general task (${res.code})")
    }

    suspend fun createSiteVisit(
        title: String,
        date: String,
        time: String,
        clientName: String,
        status: String,
        notes: String,
        assignedStaff: List<StaffUser>,
        createdByUid: String,
        createdByName: String
    ): Result<Unit> = ioResult {
        val nowIso = Instant.now().toString()
        val membersArr = JSONArray()
        val memberUidsArr = JSONArray()
        assignedStaff.forEach { s ->
            memberUidsArr.put(s.uid)
            membersArr.put(JSONObject().apply {
                put("uid", s.uid)
                put("displayName", s.displayName.ifBlank { s.email })
                put("role", "member")
            })
        }
        val payload = JSONObject().apply {
            put("title", title.trim())
            put("date", date.trim())
            if (time.isNotBlank()) put("time", time.trim())
            if (clientName.isNotBlank()) put("clientName", clientName.trim())
            put("status", status.ifBlank { "planned" })
            put("notes", notes.trim())
            put("members", membersArr)
            put("memberUids", memberUidsArr)
            put("createdByUid", createdByUid)
            put("createdByName", createdByName)
            put("createdAt", nowIso)
            put("updatedAt", nowIso)
        }
        val res = request("POST", "/api/db/site-visits", payload)
        if (res.code !in 200..299) throw Exception("Failed to create site visit (${res.code})")
    }

    suspend fun createInspection(
        title: String,
        siteName: String,
        inspectionType: String,
        date: String,
        status: String,
        admccInspectorName: String,
        admccInspectorMobile: String,
        summary: String,
        inspectors: List<StaffUser>,
        createdByUid: String,
        createdByName: String
    ): Result<Unit> = ioResult {
        val nowIso = Instant.now().toString()
        val inspArr = JSONArray()
        val inspUidsArr = JSONArray()
        inspectors.forEach { s ->
            inspUidsArr.put(s.uid)
            inspArr.put(JSONObject().apply {
                put("uid", s.uid)
                put("displayName", s.displayName.ifBlank { s.email })
            })
        }
        val payload = JSONObject().apply {
            put("title", title.trim())
            put("siteName", siteName.trim())
            put("inspectionType", inspectionType.ifBlank { "ADMCC" })
            put("date", date.trim())
            put("status", status.ifBlank { "Scheduled" })
            if (admccInspectorName.isNotBlank()) put("admccInspectorName", admccInspectorName.trim())
            if (admccInspectorMobile.isNotBlank()) put("admccInspectorMobile", admccInspectorMobile.trim())
            put("summary", summary.trim())
            put("inspectors", inspArr)
            put("inspectorUids", inspUidsArr)
            put("createdByUid", createdByUid)
            put("createdByName", createdByName)
            put("createdAt", nowIso)
            put("updatedAt", nowIso)
        }
        val res = request("POST", "/api/db/inspections", payload)
        if (res.code !in 200..299) throw Exception("Failed to create inspection (${res.code})")
    }

    private fun parseUserProfile(o: JSONObject): UserProfileDetails = UserProfileDetails(
        uid = o.optString("uid", ""),
        email = o.optString("email", ""),
        firstName = o.optString("firstName", ""),
        lastName = o.optString("lastName", ""),
        displayName = o.optString("displayName", o.optString("email", "")),
        photoURL = o.optString("photoURL").takeIf { it.isNotBlank() && it != "null" },
        phoneNumber = o.optString("phoneNumber", ""),
        staffId = o.optString("staffId", ""),
        emiratesId = o.optString("emiratesId", ""),
        jobTitle = o.optString("jobTitle", ""),
        dateOfBirth = o.optString("dateOfBirth", ""),
        gender = o.optString("gender", ""),
        joinDate = o.optString("joinDate", ""),
        role = o.optString("role", "project staff"),
        status = o.optString("status", "active"),
        dutyStatus = o.optString("dutyStatus", "on-duty")
    )

    private fun parseUser(user: JSONObject): UserSession = UserSession(
        uid = user.optString("uid"),
        email = user.optString("email"),
        displayName = user.optString("displayName", user.optString("email")),
        role = user.optString("role", "project staff"),
        status = user.optString("status", "active"),
        photoURL = user.optString("photoURL").takeIf { it.isNotBlank() && it != "null" }
    )

    private fun isPrivilegedRole(role: String?): Boolean {
        val r = role?.trim()?.lowercase() ?: return false
        return r == "admin" || r == "administrator" || r == "manager"
    }

    private fun collectAssignedUids(o: JSONObject): MutableSet<String> {
        val uids = mutableSetOf<String>()
        val arrayFields = listOf(
            "memberUids", "members",
            "inspectorUids", "inspectors",
            "assistanceUids", "assistance",
            "assignedToUids", "assignedTo",
            "technicianUids"
        )
        for (field in arrayFields) {
            val raw = o.opt(field) ?: continue
            val arr = when (raw) {
                is JSONArray -> raw
                is String -> runCatching {
                    if (raw.trim().startsWith("[")) JSONArray(raw.trim()) else null
                }.getOrNull()
                else -> null
            } ?: continue
            for (idx in 0 until arr.length()) {
                val item = arr.opt(idx) ?: continue
                when (item) {
                    is String -> item.takeIf { it.isNotBlank() && it != "null" }?.let { uids.add(it) }
                    is JSONObject -> {
                        listOf("uid", "id", "userId").forEach { key ->
                            item.optString(key).takeIf { it.isNotBlank() && it != "null" }?.let { uids.add(it) }
                        }
                    }
                }
            }
        }
        val scalarFields = listOf("assignedToUid", "assistanceUid", "inspectorUid", "requestedByUid", "submittedByUid", "userId")
        for (field in scalarFields) {
            o.optString(field).takeIf { it.isNotBlank() && it != "null" }?.let { uids.add(it) }
        }
        return uids
    }

    private fun extractDataArray(body: String): JSONArray {
        val trimmed = body.trim()
        if (trimmed.startsWith("[")) return JSONArray(trimmed)
        val obj = JSONObject(trimmed.ifBlank { "{}" })
        return obj.optJSONArray("data") ?: JSONArray()
    }
}
