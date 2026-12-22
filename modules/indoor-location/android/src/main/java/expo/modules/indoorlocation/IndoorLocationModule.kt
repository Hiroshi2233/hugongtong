package expo.modules.indoorlocation

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * 无 Google Play Services 依赖的定位兜底。
 *
 * Android 的 NETWORK_PROVIDER 由系统/厂商网络定位服务维护，室内可直接利用
 * 蜂窝基站和 WLAN 指纹得到城市级甚至街区级坐标；GPS_PROVIDER 有信号时仍然
 * 提供高精度结果。这里并行请求两个提供者，并同时考虑最近一次已知位置。
 */
class IndoorLocationModule : Module() {
  private val context: Context
    get() = appContext.reactContext
      ?: throw IllegalStateException("React context is not available")

  override fun definition() = ModuleDefinition {
    Name("IndoorLocation")

    AsyncFunction("getBestLocation") Coroutine { timeoutMs: Int ->
      val manager =
        context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
          ?: return@Coroutine null
      if (!hasLocationPermission()) {
        throw SecurityException("Location permission is not granted")
      }

      val providers = buildList {
        if (manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
          add(LocationManager.NETWORK_PROVIDER)
        }
        if (manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
          add(LocationManager.GPS_PROVIDER)
        }
      }
      if (providers.isEmpty()) return@Coroutine null

      var best = lastKnownBest(manager, providers)
      if (best != null && best.hasAccuracy() && best.accuracy <= 35f &&
        System.currentTimeMillis() - best.time < 60_000
      ) {
        Log.d(TAG, "using fresh last known fix from ${best.provider}")
        return@Coroutine best.toBridgeMap()
      }

      val timeout = timeoutMs.coerceIn(3_000, 20_000).toLong()
      suspendCancellableCoroutine<Map<String, Any?>?> { continuation ->
        val handler = Handler(Looper.getMainLooper())
        var finished = false
        var finishAction: (() -> Unit)? = null

        val listener = object : LocationListener {
          override fun onLocationChanged(location: Location) {
            if (location.hasAccuracy() &&
              (best == null ||
                best?.hasAccuracy() != true ||
                location.accuracy < best!!.accuracy)
            ) {
              best = location
            }
            Log.d(
              TAG,
              "fix ${location.provider} acc=${location.accuracy} " +
                "age=${System.currentTimeMillis() - location.time}ms",
            )
            val current = best
            if (current != null && current.hasAccuracy() && current.accuracy <= 35f) {
              finishAction?.invoke()
            }
          }
        }

        finishAction = {
          if (!finished) {
            finished = true
            handler.removeCallbacksAndMessages(null)
            try {
              manager.removeUpdates(listener)
            } catch (_: SecurityException) {
            }
            if (continuation.isActive) {
              continuation.resume(best?.toBridgeMap())
            }
          }
        }
        val finish = finishAction!!

        providers.forEach { provider ->
          try {
            manager.requestLocationUpdates(
              provider,
              0L,
              0f,
              listener,
              Looper.getMainLooper(),
            )
          } catch (error: Exception) {
            Log.w(TAG, "requestLocationUpdates($provider) failed: ${error.message}")
          }
        }
        handler.postDelayed({ finish() }, timeout)
        continuation.invokeOnCancellation {
          if (!finished) {
            finished = true
            handler.removeCallbacksAndMessages(null)
            try {
              manager.removeUpdates(listener)
            } catch (_: SecurityException) {
            }
          }
        }
      }
    }
  }

  private fun hasLocationPermission(): Boolean {
    val fine = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_FINE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_COARSE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
    return fine || coarse
  }

  private fun lastKnownBest(
    manager: LocationManager,
    providers: List<String>,
  ): Location? {
    var best: Location? = null
    val allProviders = (providers + LocationManager.PASSIVE_PROVIDER).distinct()
    for (provider in allProviders) {
      val location = try {
        manager.getLastKnownLocation(provider)
      } catch (_: Exception) {
        null
      } ?: continue
      if (System.currentTimeMillis() - location.time > 60 * 60 * 1000) continue
      if (best == null || score(location) < score(best!!)) {
        best = location
      }
    }
    return best
  }

  private fun score(location: Location): Double {
    val accuracy = if (location.hasAccuracy()) location.accuracy.toDouble() else 100_000.0
    val ageSeconds =
      (System.currentTimeMillis() - location.time).coerceAtLeast(0) / 1000.0
    return accuracy + ageSeconds * 2.0
  }

  private fun Location.toBridgeMap(): Map<String, Any?> = mapOf(
    "latitude" to latitude,
    "longitude" to longitude,
    "accuracy" to if (hasAccuracy()) accuracy.toDouble() else null,
    "timestamp" to time.toDouble(),
    "provider" to provider,
  )

  companion object {
    private const val TAG = "IndoorLocation"
  }
}