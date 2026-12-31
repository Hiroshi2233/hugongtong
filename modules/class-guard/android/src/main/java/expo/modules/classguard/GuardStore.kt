package expo.modules.classguard

import android.content.Context
import android.content.SharedPreferences

object GuardStore {
  private const val FILE = "hgt_class_guard"
  const val KEY_PLAN = "plan"
  const val KEY_ORIG = "origRinger"
  const val KEY_MUTED = "mutedKey"
  const val KEY_OVERRIDE = "overrideKey"
  const val KEY_REMINDED = "reminded"
  const val KEY_SKIPPED = "skipped"
  const val KEY_DAY = "day"

  fun prefs(ctx: Context): SharedPreferences =
    ctx.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun savePlan(ctx: Context, raw: String) {
    prefs(ctx).edit().putString(KEY_PLAN, raw).apply()
  }

  fun loadPlan(ctx: Context): GuardPlan = GuardPlan.parse(prefs(ctx).getString(KEY_PLAN, null))
}
