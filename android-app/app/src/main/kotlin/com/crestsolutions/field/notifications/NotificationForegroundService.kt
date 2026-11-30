package com.crestsolutions.field.notifications

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.crestsolutions.field.MainActivity
import com.crestsolutions.field.R
import com.crestsolutions.field.data.CrestApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class NotificationForegroundService : Service() {

    companion object {
        private const val STATUS_CHANNEL_ID = "crest_field_service_status"
        private const val STATUS_NOTIFICATION_ID = 90021
        private const val POLL_INTERVAL_MS = 15_000L

        fun start(context: Context) {
            val intent = Intent(context, NotificationForegroundService::class.java)
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, NotificationForegroundService::class.java)
            runCatching { context.stopService(intent) }
        }
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var pollJob: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureStatusChannel()
        CrestNotificationHelper.ensureChannel(this)
        acquireLocks()
    }

    private fun acquireLocks() {
        runCatching {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CRESTField::AlertWakeLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        }
        runCatching {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                @Suppress("DEPRECATION")
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wm.createWifiLock(mode, "CRESTField::AlertWifiLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        }
    }

    private fun releaseLocks() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        runCatching {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        }
        wakeLock = null
        wifiLock = null
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            this.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val statusNotification = NotificationCompat.Builder(this, STATUS_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("CREST Field Active")
            .setContentText("Listening for real-time alerts")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pendingIntent)
            .build()

        runCatching {
            val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            } else {
                0
            }
            ServiceCompat.startForeground(this, STATUS_NOTIFICATION_ID, statusNotification, serviceType)
        }

        startPollingLoop()
        return START_STICKY
    }

    private fun startPollingLoop() {
        if (pollJob?.isActive == true) return
        val api = CrestApiClient(applicationContext)

        pollJob = serviceScope.launch {
            while (isActive) {
                val userId = api.savedUserId
                if (userId.isNullOrBlank()) {
                    stopSelf()
                    break
                }

                runCatching {
                    val list = api.getNotifications(userId).getOrNull().orEmpty()
                    list.filter { !it.read }.take(5).forEach { notif ->
                        if (!CrestNotificationHelper.hasShown(applicationContext, notif.id)) {
                            CrestNotificationHelper.showNotification(
                                context = applicationContext,
                                notificationKey = notif.id,
                                title = notif.title,
                                body = notif.body
                            )
                            CrestNotificationHelper.markShown(applicationContext, notif.id)
                        }
                    }
                }

                delay(POLL_INTERVAL_MS)
            }
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        scheduleSelfRestart()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        pollJob?.cancel()
        serviceScope.cancel()
        releaseLocks()
        scheduleSelfRestart()
        super.onDestroy()
    }

    private fun scheduleSelfRestart() {
        val api = CrestApiClient(applicationContext)
        if (api.savedUserId.isNullOrBlank()) return
        CrestNotificationHelper.scheduleNextAlarmPoll(applicationContext, 15_000L)
    }

    private fun ensureStatusChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                STATUS_CHANNEL_ID,
                "CREST Background Connection",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps CREST Field connected for instant alerts when app is closed"
                setShowBadge(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }
}
