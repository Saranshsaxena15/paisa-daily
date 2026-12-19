package expo.modules.banksms

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Reads the "payment successful" screen in UPI and bank apps, so a payment is
 * tracked even when no SMS or notification is sent. It only receives events
 * from the apps listed in res/xml/payment_screen_service.xml, skips password
 * fields, and keeps text only when it looks like one completed payment.
 * Nothing leaves the phone.
 */
class PaymentScreenService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private var scheduled = false

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val pkg = event?.packageName?.toString() ?: return
    if (!PaymentListenerService.APPS.containsKey(pkg) || scheduled) return
    // Screens fire many events while they draw. Look once, after they settle.
    scheduled = true
    handler.postDelayed({
      scheduled = false
      scan(pkg)
    }, SETTLE_MS)
  }

  override fun onInterrupt() {}

  private fun scan(pkg: String) {
    val app = PaymentListenerService.APPS[pkg] ?: return
    val root = try {
      rootInActiveWindow
    } catch (_: Exception) {
      null
    } ?: return
    if (root.packageName?.toString() != pkg) return
    val lines = mutableListOf<String>()
    collect(root, lines, 0)
    val body = lines.joinToString("\n").take(MAX_CHARS)
    if (!SUCCESS.containsMatchIn(body)) return
    // A history list shows many amounts; a receipt shows one or two.
    if (MONEY.findAll(body).map { it.value.replace(" ", "") }.distinct().count() !in 1..MAX_AMOUNTS) return
    PaymentListenerService.saveScreen(applicationContext, app, body, System.currentTimeMillis())
  }

  private fun collect(node: AccessibilityNodeInfo, out: MutableList<String>, depth: Int) {
    if (depth > MAX_DEPTH || out.size >= MAX_LINES || node.isPassword) return
    if (node.isVisibleToUser) {
      val text = node.text?.toString()?.trim().orEmpty()
      val desc = node.contentDescription?.toString()?.trim().orEmpty()
      if (text.isNotEmpty()) out.add(text)
      if (desc.isNotEmpty() && desc != text) out.add(desc)
    }
    for (i in 0 until node.childCount) {
      val child = node.getChild(i) ?: continue
      collect(child, out, depth + 1)
    }
  }

  companion object {
    private const val SETTLE_MS = 900L
    private const val MAX_CHARS = 1500
    private const val MAX_LINES = 120
    private const val MAX_DEPTH = 40
    private const val MAX_AMOUNTS = 2
    private val MONEY = Regex("""(₹|\brs\.?|\binr)\s*[0-9][0-9,]*(\.[0-9]{1,2})?""", RegexOption.IGNORE_CASE)
    private val SUCCESS = Regex(
      """(payment|transaction|transfer)\s+(was\s+)?(successful|success|complete|completed)|paid\s+successfully|sent\s+successfully|money\s+sent|\bpaid\s+to\b|\bsent\s+to\b""",
      RegexOption.IGNORE_CASE
    )
  }
}
