package expo.modules.classguard

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat

class GuardActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != GuardEngine.ACTION_SKIP) return
    val key = intent.getStringExtra("key") ?: return
    val id = intent.getIntExtra("id", 0)
    val prefs = GuardStore.prefs(context)
    val skipped = HashSet(prefs.getStringSet(GuardStore.KEY_SKIPPED, emptySet()) ?: emptySet())
    skipped.add(key)
    prefs.edit().putStringSet(GuardStore.KEY_SKIPPED, skipped).apply()
    try { NotificationManagerCompat.from(context).cancel(id) } catch (_: Throwable) {}
  }
}

class GuardBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED &&
      action != Intent.ACTION_MY_PACKAGE_REPLACED &&
      action != "android.intent.action.QUICKBOOT_POWERON") return
    val plan = GuardStore.loadPlan(context)
    if (plan.enabled) GuardEngine.startGuardService(context)
  }
}
