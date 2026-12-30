package expo.modules.classguard

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ClassGuardModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ClassGuard")

    AsyncFunction("getState") {
      GuardEngine.state(context)
    }

    AsyncFunction("applyPlan") { plan: String ->
      GuardEngine.applyPlan(context, plan)
      true
    }

    AsyncFunction("openDndSettings") { ->
      val i = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(i)
      true
    }

    AsyncFunction("openNotificationSettings") { ->
      val i = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(i)
      true
    }

    AsyncFunction("openBatterySettings") { ->
      try {
        val i = Intent(
          Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
          Uri.parse("package:${context.packageName}")
        )
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(i)
      } catch (t: Throwable) {
        val i = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(i)
      }
      true
    }

    AsyncFunction("requestNotificationPermission") { ->
      if (Build.VERSION.SDK_INT < 33) return@AsyncFunction false
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
      if (granted == PackageManager.PERMISSION_GRANTED) return@AsyncFunction false
      ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4102)
      true
    }
  }
}
