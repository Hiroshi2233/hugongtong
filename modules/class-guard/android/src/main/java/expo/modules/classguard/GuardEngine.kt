package expo.modules.classguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object GuardEngine {
  const val TAG = "ClassGuard"
  const val CHANNEL_GUARD = "hgt_class_guard"
  const val CHANNEL_REMIND = "hgt_class_remind"
  const val NOTIF_GUARD = 4101
  const val NOTIF_OVERRIDE = 4102
  const val ACTION_SKIP = "expo.modules.classguard.SKIP"

  fun ensureChannels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
    if (nm.getNotificationChannel(CHANNEL_GUARD) == null) {
      val c = NotificationChannel(CHANNEL_GUARD, "上课静音守护", NotificationManager.IMPORTANCE_LOW)
      c.description = "上课静音的守护服务常驻通知"
      c.setShowBadge(false)
      c.enableVibration(false)
      c.setSound(null, null)
      nm.createNotificationChannel(c)
    }
    if (nm.getNotificationChannel(CHANNEL_REMIND) == null) {
      val c = NotificationChannel(CHANNEL_REMIND, "上课前提醒", NotificationManager.IMPORTANCE_HIGH)
      c.description = "上课前的提醒通知"
      c.enableVibration(true)
      nm.createNotificationChannel(c)
    }
  }

  fun dndGranted(ctx: Context): Boolean {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
    return nm.isNotificationPolicyAccessGranted
  }

  fun state(ctx: Context): Map<String, Any> {
    val dnd = dndGranted(ctx)
    val notifyOk = try { NotificationManagerCompat.from(ctx).areNotificationsEnabled() } catch (_: Throwable) { false }
    val battery = try {
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager
      pm?.isIgnoringBatteryOptimizations(ctx.packageName) ?: false
    } catch (_: Throwable) { false }
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val plan = GuardStore.loadPlan(ctx)
    return mapOf(
      "dnd" to dnd,
      "notify" to notifyOk,
      "battery" to battery,
      "ringerMode" to (am?.ringerMode ?: -1),
      "running" to GuardService.isRunning,
      "enabled" to plan.enabled
    )
  }

  fun applyPlan(ctx: Context, raw: String) {
    GuardStore.savePlan(ctx, raw)
    val plan = GuardStore.loadPlan(ctx)
    if (plan.enabled) {
      ensureChannels(ctx)
      startGuardService(ctx)
      tick(ctx)
    } else {
      stopGuardService(ctx)
      restoreRinger(ctx)
      try { NotificationManagerCompat.from(ctx).cancel(NOTIF_GUARD) } catch (_: Throwable) {}
    }
  }

  fun startGuardService(ctx: Context) {
    try {
      val i = Intent(ctx, GuardService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
    } catch (t: Throwable) {
      Log.w(TAG, "startGuardService: ${t.message}")
    }
  }

  fun stopGuardService(ctx: Context) {
    try { ctx.stopService(Intent(ctx, GuardService::class.java)) } catch (_: Throwable) {}
  }

  private fun dayKey(now: Long): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))

  @Synchronized
  fun tick(ctx: Context) {
    val prefs = GuardStore.prefs(ctx)
    val plan = GuardStore.loadPlan(ctx)
    val now = System.currentTimeMillis()
    val today = dayKey(now)

    if (prefs.getString(GuardStore.KEY_DAY, "") != today) {
      prefs.edit()
        .putString(GuardStore.KEY_DAY, today)
        .putStringSet(GuardStore.KEY_REMINDED, HashSet())
        .putStringSet(GuardStore.KEY_SKIPPED, HashSet())
        .putString(GuardStore.KEY_OVERRIDE, "")
        .apply()
    }

    if (!plan.enabled || plan.pausedDate == today) {
      restoreRinger(ctx)
      return
    }

    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    var muted = prefs.getString(GuardStore.KEY_MUTED, "") ?: ""
    var override = prefs.getString(GuardStore.KEY_OVERRIDE, "") ?: ""
    val cur = plan.events.firstOrNull { it.s <= now && now < it.e }

    // 上课中被用户手动改回响铃：尊重，这节课不再抢
    if (muted.isNotEmpty()) {
      if (am.ringerMode != AudioManager.RINGER_MODE_VIBRATE) {
        prefs.edit().putString(GuardStore.KEY_OVERRIDE, muted).putString(GuardStore.KEY_MUTED, "").apply()
        override = muted
        muted = ""
        postOverrideNote(ctx)
      } else if (cur == null || cur.k != muted) {
        restoreRinger(ctx)
        muted = ""
      }
    }

    if (override.isNotEmpty() && (cur == null || cur.k != override)) {
      prefs.edit().putString(GuardStore.KEY_OVERRIDE, "").apply()
      override = ""
    }

    if (plan.silent && cur != null && muted.isEmpty() && override != cur.k) {
      if (am.ringerMode == AudioManager.RINGER_MODE_VIBRATE) {
        prefs.edit()
          .putInt(GuardStore.KEY_ORIG, AudioManager.RINGER_MODE_VIBRATE)
          .putString(GuardStore.KEY_MUTED, cur.k)
          .apply()
        muted = cur.k
      } else if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || dndGranted(ctx)) {
        val orig = am.ringerMode
        try {
          am.ringerMode = AudioManager.RINGER_MODE_VIBRATE
          if (am.ringerMode == AudioManager.RINGER_MODE_VIBRATE) {
            prefs.edit()
              .putInt(GuardStore.KEY_ORIG, orig)
              .putString(GuardStore.KEY_MUTED, cur.k)
              .apply()
            muted = cur.k
          }
        } catch (t: Throwable) {
          Log.w(TAG, "mute: ${t.message}")
        }
      }
    }

    if (plan.remind) remind(ctx, plan, now)
  }

  @Synchronized
  fun restoreRinger(ctx: Context) {
    val prefs = GuardStore.prefs(ctx)
    val muted = prefs.getString(GuardStore.KEY_MUTED, "") ?: ""
    if (muted.isEmpty()) return
    val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val orig = prefs.getInt(GuardStore.KEY_ORIG, AudioManager.RINGER_MODE_NORMAL)
    if (am != null) {
      try {
        if (am.ringerMode == AudioManager.RINGER_MODE_VIBRATE) am.ringerMode = orig
      } catch (t: Throwable) {
        Log.w(TAG, "restore: ${t.message}")
      }
    }
    prefs.edit().putString(GuardStore.KEY_MUTED, "").apply()
  }

  fun buildGuardNotification(ctx: Context, plan: GuardPlan): Notification {
    val prefs = GuardStore.prefs(ctx)
    val now = System.currentTimeMillis()
    val mutedKey = prefs.getString(GuardStore.KEY_MUTED, "") ?: ""
    val mutedEvent = plan.events.firstOrNull { it.k == mutedKey }
    val text: String = when {
      mutedEvent != null -> "静音中 · ${mutedEvent.em} 恢复铃声"
      else -> {
        val next = plan.events.firstOrNull { it.s > now }
        if (next != null) {
          val room = if (next.r.isNotBlank()) " · ${next.r}" else ""
          "下一场 ${next.hm} · ${next.t}$room"
        } else {
          "今天没有课了"
        }
      }
    }
    val b = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
      .setSmallIcon(R.drawable.ic_class_guard)
      .setContentTitle("上课静音守护中")
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    launchAppIntent(ctx)?.let { b.setContentIntent(it) }
    return b.build()
  }

  private fun launchAppIntent(ctx: Context): PendingIntent? {
    val intent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      ctx, 0, intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun remindId(key: String): Int {
    val h = key.hashCode() and 0x7fffffff
    return 500000 + (h % 400000)
  }

  private fun postRemind(ctx: Context, ev: GuardEvent, leadMin: Int, id: Int) {
    try {
      val skip = Intent(ctx, GuardActionReceiver::class.java)
        .setAction(ACTION_SKIP)
        .putExtra("key", ev.k)
        .putExtra("id", id)
      val skipPi = PendingIntent.getBroadcast(
        ctx, 7000 + (ev.k.hashCode() and 1023), skip,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val body = listOf("$leadMin 分钟后上课", ev.p, ev.r).filter { it.isNotBlank() }.joinToString(" · ")
      val b = NotificationCompat.Builder(ctx, CHANNEL_REMIND)
        .setSmallIcon(R.drawable.ic_class_guard)
        .setContentTitle("${ev.t} · ${ev.hm} 上课")
        .setContentText(body)
        .setCategory(NotificationCompat.CATEGORY_REMINDER)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setDefaults(NotificationCompat.DEFAULT_ALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .addAction(0, "今天没有这节课", skipPi)
      launchAppIntent(ctx)?.let { b.setContentIntent(it) }
      NotificationManagerCompat.from(ctx).notify(id, b.build())
    } catch (t: Throwable) {
      Log.w(TAG, "remind: ${t.message}")
    }
  }

  private fun remind(ctx: Context, plan: GuardPlan, now: Long) {
    val prefs = GuardStore.prefs(ctx)
    val reminded = HashSet(prefs.getStringSet(GuardStore.KEY_REMINDED, emptySet()) ?: emptySet())
    val skipped = prefs.getStringSet(GuardStore.KEY_SKIPPED, emptySet()) ?: emptySet()
    val leadMs = plan.leadMin.coerceIn(0, 180) * 60_000L
    var changed = false
    for (ev in plan.events) {
      if (!ev.remind) continue
      if (reminded.contains(ev.k) || skipped.contains(ev.k)) continue
      if (now < ev.s - leadMs || now >= ev.s) continue
      postRemind(ctx, ev, plan.leadMin, remindId(ev.k))
      reminded.add(ev.k)
      changed = true
    }
    if (changed) prefs.edit().putStringSet(GuardStore.KEY_REMINDED, reminded).apply()
  }

  private fun postOverrideNote(ctx: Context) {
    try {
      val b = NotificationCompat.Builder(ctx, CHANNEL_GUARD)
        .setSmallIcon(R.drawable.ic_class_guard)
        .setContentTitle("铃声已由你改回")
        .setContentText("尊重你的选择，下节课会再切回振动")
        .setAutoCancel(true)
        .setOnlyAlertOnce(true)
      launchAppIntent(ctx)?.let { b.setContentIntent(it) }
      NotificationManagerCompat.from(ctx).notify(NOTIF_OVERRIDE, b.build())
    } catch (_: Throwable) {}
  }
}
