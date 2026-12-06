package com.crestsolutions.field

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.crestsolutions.field.notifications.NotificationRouter
import com.crestsolutions.field.ui.theme.CRESTFieldTheme

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    handleNotificationIntent(intent)

    enableEdgeToEdge()
    setContent {
      CRESTFieldTheme {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
          MainNavigation()
        }
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleNotificationIntent(intent)
  }

  override fun onResume() {
    super.onResume()
    NotificationRouter.triggerSync()
  }

  private fun handleNotificationIntent(intent: Intent?) {
    val url = intent?.getStringExtra("url")
    val targetUid = intent?.getStringExtra("targetUid")
    if (!url.isNullOrBlank() || !targetUid.isNullOrBlank()) {
      NotificationRouter.open(url, null, targetUid)
      intent?.removeExtra("url")
      intent?.removeExtra("targetUid")
    }
  }
}
