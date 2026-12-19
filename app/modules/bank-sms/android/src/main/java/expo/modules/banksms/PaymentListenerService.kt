package expo.modules.banksms

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Keeps payment notifications from UPI and bank apps, so Paisa Daily can add
 * spends that never get a bank SMS (UPI Lite, wallets, banks that skip SMS).
 * Only notifications from the apps below that mention a rupee amount are kept.
 * Nothing leaves the phone.
 */
class PaymentListenerService : NotificationListenerService() {
  companion object {
    private const val PREFS = "paisa_payment_notifs"
    private const val KEY = "items"
    private const val MAX = 400

    /** Set while the app is running, so new payments show up straight away. */
    @Volatile
    var onPayment: ((Map<String, Any>) -> Unit)? = null

    val APPS: Map<String, String> = mapOf(
      "com.google.android.apps.nbu.paisa.user" to "Google Pay",
      "com.phonepe.app" to "PhonePe",
      "net.one97.paytm" to "Paytm",
      "in.org.npci.upiapp" to "BHIM",
      "in.amazon.mShop.android.shopping" to "Amazon Pay",
      "com.dreamplug.androidapp" to "CRED",
      "com.mobikwik_new" to "MobiKwik",
      "com.myairtelapp" to "Airtel",
      "money.super.payments" to "super.money",
      "com.snapwork.hdfc" to "HDFC Bank",
      "com.csam.icici.bank.imobile" to "ICICI Bank",
      "com.sbi.lotusintouch" to "SBI YONO",
      "com.axis.mobile" to "Axis Bank",
      "com.msf.kbank.mobile" to "Kotak",
      "com.bankofbaroda.mconnect" to "Bank of Baroda",
      "com.idfcfirstbank.optimus" to "IDFC FIRST",
      "com.fampay.in" to "FamPay",
      "com.slice" to "slice",
      "com.jupiter.money" to "Jupiter",
      "com.navi.android" to "Navi"
    )

    private val MONEY = Regex("""(₹|rs\.?|inr)\s*[0-9]""", RegexOption.IGNORE_CASE)

    @Synchronized
    fun read(context: Context, sinceMs: Long): List<Map<String, Any>> {
      val arr = load(context)
      val out = mutableListOf<Map<String, Any>>()
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        if (o.getLong("date") > sinceMs) out.add(toMap(o))
      }
      return out
    }

    /** Returns false when the same text from the same app was already kept in the last 10 minutes. */
    @Synchronized
    private fun append(context: Context, o: JSONObject): Boolean {
      val arr = load(context)
      // The same notification is often posted again when it updates; keep one copy.
      for (i in 0 until arr.length()) {
        val x = arr.getJSONObject(i)
        if (x.getString("app") == o.getString("app") && x.getString("body") == o.getString("body") &&
          Math.abs(x.getLong("date") - o.getLong("date")) < 10 * 60_000L) return false
      }
      arr.put(o)
      val trimmed = JSONArray()
      val start = maxOf(0, arr.length() - MAX)
      for (i in start until arr.length()) trimmed.put(arr.get(i))
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, trimmed.toString()).apply()
      return true
    }

    private fun load(context: Context): JSONArray =
      try {
        JSONArray(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"))
      } catch (_: Exception) {
        JSONArray()
      }

    private fun toMap(o: JSONObject): Map<String, Any> =
      mapOf(
        "address" to o.getString("app"),
        "body" to o.getString("body"),
        "date" to o.getLong("date").toDouble(),
        "kind" to o.optString("kind", "app")
      )

    /** Saves a payment screen read by PaymentScreenService, and tells the app if it's running. */
    fun saveScreen(context: Context, app: String, body: String, date: Long) {
      val o = JSONObject().put("app", app).put("body", body).put("date", date).put("kind", "screen")
      if (append(context, o)) onPayment?.invoke(toMap(o))
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val n = sbn ?: return
    val app = APPS[n.packageName] ?: return
    val notification = n.notification ?: return
    if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
    val body = listOf(title, text).filter { it.isNotBlank() }.joinToString(". ")
    if (!MONEY.containsMatchIn(body)) return
    val o = JSONObject().put("app", app).put("body", body).put("date", n.postTime)
    if (append(applicationContext, o)) onPayment?.invoke(toMap(o))
  }
}
