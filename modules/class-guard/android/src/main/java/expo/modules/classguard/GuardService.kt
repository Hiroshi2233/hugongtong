package expo.modules.classguard

import android.app.Service
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationManagerCompat

class GuardService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val heartbeat = object : Runnable {
    override fun run() {
      val plan = GuardStore.loadPlan(this@GuardService)
      if (!plan.enabled) {
        stopSelf()
        return
      }
      try {
        GuardEngine.tick(this@GuardService)
      } catch (t: Throwable) {
        Log.w(GuardEngine.TAG, "tick failed: ${t.message}")
      }
      try {
        NotificationManagerCompat.from(this@GuardService)
          .notify(GuardEngine.NOTIF_GUARD, GuardEngine.buildGuardNotification(this@GuardService, plan))
      } catch (_: Throwable) {}
      handler.postDelayed(this, INTERVAL)
    }
  }

  override fun onCreate() {
    super.onCreate()
    isRunning = true
    GuardEngine.ensureChannels(this)
    try {
      startForeground(GuardEngine.NOTIF_GUARD, GuardEngine.buildGuardNotification(this, GuardStore.loadPlan(this)))
    } catch (t: Throwable) {
      Log.w(GuardEngine.TAG, "startForeground: ${t.message}")
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    handler.removeCallbacks(heartbeat)
    handler.post(heartbeat)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(heartbeat)
    isRunning = false
    GuardEngine.restoreRinger(this)
    try { NotificationManagerCompat.from(this).cancel(GuardEngine.NOTIF_GUARD) } catch (_: Throwable) {}
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    @Volatile
    var isRunning: Boolean = false
    const val INTERVAL = 20_000L
  }
}
