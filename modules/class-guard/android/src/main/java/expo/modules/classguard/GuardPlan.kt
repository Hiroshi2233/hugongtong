package expo.modules.classguard

import org.json.JSONObject

data class GuardEvent(
  val k: String,
  val s: Long,
  val e: Long,
  val t: String,
  val r: String,
  val p: String,
  val hm: String,
  val em: String,
  val half: String,
  val remind: Boolean
)

data class GuardPlan(
  val enabled: Boolean = false,
  val silent: Boolean = false,
  val remind: Boolean = false,
  val leadMin: Int = 10,
  val firstOnly: Boolean = false,
  val pausedDate: String = "",
  val events: List<GuardEvent> = emptyList()
) {
  companion object {
    fun parse(raw: String?): GuardPlan {
      if (raw.isNullOrBlank()) return GuardPlan()
      return try {
        val o = JSONObject(raw)
        val arr = o.optJSONArray("events")
        val events = ArrayList<GuardEvent>()
        if (arr != null) {
          for (i in 0 until arr.length()) {
            val e = arr.optJSONObject(i) ?: continue
            val k = e.optString("k")
            val s = e.optLong("s", 0L)
            val en = e.optLong("e", 0L)
            if (k.isEmpty() || s <= 0L || en <= s) continue
            events.add(
              GuardEvent(
                k = k,
                s = s,
                e = en,
                t = e.optString("t"),
                r = e.optString("r"),
                p = e.optString("p"),
                hm = e.optString("hm"),
                em = e.optString("em"),
                half = e.optString("half"),
                remind = e.optBoolean("remind", false)
              )
            )
          }
        }
        GuardPlan(
          enabled = o.optBoolean("enabled", false),
          silent = o.optBoolean("silent", false),
          remind = o.optBoolean("remind", false),
          leadMin = o.optInt("leadMin", 10),
          firstOnly = o.optBoolean("firstOnly", false),
          pausedDate = o.optString("pausedDate", ""),
          events = events
        )
      } catch (t: Throwable) {
        GuardPlan()
      }
    }
  }
}
